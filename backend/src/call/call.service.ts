import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
import { SttService } from '../stt/stt.service';
import { AiAgentService } from '../ai-agent/ai-agent.service';
import { TtsService } from '../tts/tts.service';
import { generateCallId, formatTimestamp } from '../common/utils/call-id.util';
import { CallState, Message } from '../common/types/call-state.type';
import { StartCallDto } from './dto/start-call.dto';
import * as path from 'path';
import * as fs from 'fs';

export interface CallStartResponse {
  callId: string;
  status: string;
  createdAt: string;
  message: string;
}

export interface AudioProcessResponse {
  callId: string;
  transcript: string;
  transcriptSource: string;
  agentResponse: string;
  intent: string;
  leadType: string;
  leadScore: number;
  extractedData: any;
  audioUrl: string;
  ttsSource: string;
}

export interface CallDetails {
  state: CallState;
  messages: Message[];
  leadScore: number;
}

@Injectable()
export class CallService {
  private readonly logger = new Logger(CallService.name);

  // Injected by the Gateway to enable WS emissions from the service
  private eventEmitter: ((event: string, payload: any) => void) | null = null;

  constructor(
    private readonly redisService: RedisService,
    private readonly sttService: SttService,
    private readonly aiAgentService: AiAgentService,
    private readonly ttsService: TtsService,
  ) {}

  registerEventEmitter(emitter: (event: string, payload: any) => void) {
    this.eventEmitter = emitter;
  }

  private emit(event: string, payload: any) {
    if (this.eventEmitter) {
      this.eventEmitter(event, payload);
    }
  }

  // ─── POST /call/start ────────────────────────────────────────────────────

  async startCall(dto: StartCallDto): Promise<CallStartResponse> {
    const callId = generateCallId();
    const now = formatTimestamp();

    await this.redisService.createCallSession(callId, {
      status: 'INITIATED',
      extractedData: {
        name: dto.callerName,
      },
    });

    this.logger.log(`📞 Call started: ${callId}`);

    this.emit('call.started', {
      callId,
      callerName: dto.callerName,
      timestamp: now,
    });

    return {
      callId,
      status: 'INITIATED',
      createdAt: now,
      message: 'Call session created. Upload audio to begin transcription.',
    };
  }

  // ─── POST /call/audio ────────────────────────────────────────────────────

  async processAudio(
    callId: string,
    file: Express.Multer.File,
  ): Promise<AudioProcessResponse> {
    // Validate session exists
    const session = await this.redisService.getCallSession(callId);
    if (!session) {
      throw new NotFoundException(`Call session ${callId} not found`);
    }

    const filePath = file.path;
    const filename = file.originalname;

    this.logger.log(`🎵 Processing audio for call ${callId}: ${filename}`);

    // ── Step 1: Update status → TRANSCRIBING ────────────────────────────
    await this.redisService.updateCallStatus(callId, 'TRANSCRIBING');
    this.emit('call.status', { callId, status: 'TRANSCRIBING' });

    // ── Step 2: STT ──────────────────────────────────────────────────────
    const sttResult = await this.sttService.transcribe(filePath);
    const transcript = sttResult.text;

    // Store user message
    const userMessage: Message = {
      role: 'user',
      text: transcript,
      timestamp: formatTimestamp(),
    };
    await this.redisService.addMessage(callId, userMessage);

    this.emit('stt.transcript', {
      callId,
      text: transcript,
      speaker: 'user',
      source: sttResult.source,
    });

    // ── Step 3: AI Processing ────────────────────────────────────────────
    await this.redisService.updateCallStatus(callId, 'PROCESSING');
    this.emit('call.status', { callId, status: 'PROCESSING' });

    const history = await this.redisService.getMessages(callId, 10);
    const agentResult = await this.aiAgentService.processConversation(
      callId,
      transcript,
      history,
    );

    // Store agent message
    const agentMessage: Message = {
      role: 'agent',
      text: agentResult.text,
      timestamp: formatTimestamp(),
    };
    await this.redisService.addMessage(callId, agentMessage);

    // Update lead info
    await this.redisService.updateLeadInfo(
      callId,
      agentResult.leadType,
      agentResult.leadScore,
      agentResult.intent,
      agentResult.extractedData,
    );

    this.emit('ai.response', {
      callId,
      text: agentResult.text,
      speaker: 'agent',
      intent: agentResult.intent,
      leadType: agentResult.leadType,
      leadScore: agentResult.leadScore,
      extractedData: agentResult.extractedData,
    });

    this.emit('lead.updated', {
      callId,
      intent: agentResult.intent,
      leadType: agentResult.leadType,
      leadScore: agentResult.leadScore,
    });

    // ── Step 4: TTS ──────────────────────────────────────────────────────
    await this.redisService.updateCallStatus(callId, 'RESPONDING');
    this.emit('call.status', { callId, status: 'RESPONDING' });

    const ttsResult = await this.ttsService.generateAudio(
      agentResult.text,
      agentResult.leadType,
      callId,
    );

    await this.redisService.updateCallState(callId, {
      responseAudioUrl: ttsResult.audioUrl,
      audioUrl: `/uploads/${path.basename(filePath)}`,
    });

    this.emit('tts.ready', {
      callId,
      audioUrl: ttsResult.audioUrl,
      text: agentResult.text,
    });

    // ── Step 5: Complete ─────────────────────────────────────────────────
    await this.redisService.updateCallStatus(callId, 'COMPLETED');
    this.emit('call.status', { callId, status: 'COMPLETED' });

    return {
      callId,
      transcript,
      transcriptSource: sttResult.source,
      agentResponse: agentResult.text,
      intent: agentResult.intent,
      leadType: agentResult.leadType,
      leadScore: agentResult.leadScore,
      extractedData: agentResult.extractedData,
      audioUrl: ttsResult.audioUrl,
      ttsSource: ttsResult.source,
    };
  }

  // ─── GET /call/:id ────────────────────────────────────────────────────────

  async getCallById(callId: string): Promise<CallDetails> {
    const state = await this.redisService.getCallSession(callId);
    if (!state) {
      throw new NotFoundException(`Call session ${callId} not found`);
    }
    const messages = await this.redisService.getMessages(callId);
    const leadScore = await this.redisService.getLeadScore(callId);
    return { state, messages, leadScore };
  }

  // ─── POST /call/respond ───────────────────────────────────────────────────

  async respondToText(
    callId: string,
    transcript: string,
  ): Promise<AudioProcessResponse> {
    const session = await this.redisService.getCallSession(callId);
    if (!session) {
      throw new NotFoundException(`Call session ${callId} not found`);
    }

    const userMessage: Message = {
      role: 'user',
      text: transcript,
      timestamp: formatTimestamp(),
    };
    await this.redisService.addMessage(callId, userMessage);

    this.emit('stt.transcript', {
      callId,
      text: transcript,
      speaker: 'user',
      source: 'manual',
    });

    const history = await this.redisService.getMessages(callId, 10);
    const agentResult = await this.aiAgentService.processConversation(
      callId,
      transcript,
      history,
    );

    const agentMessage: Message = {
      role: 'agent',
      text: agentResult.text,
      timestamp: formatTimestamp(),
    };
    await this.redisService.addMessage(callId, agentMessage);

    await this.redisService.updateLeadInfo(
      callId,
      agentResult.leadType,
      agentResult.leadScore,
      agentResult.intent,
      agentResult.extractedData,
    );

    this.emit('ai.response', {
      callId,
      text: agentResult.text,
      speaker: 'agent',
      intent: agentResult.intent,
      leadType: agentResult.leadType,
      leadScore: agentResult.leadScore,
      extractedData: agentResult.extractedData,
    });

    const ttsResult = await this.ttsService.generateAudio(
      agentResult.text,
      agentResult.leadType,
      callId,
    );

    this.emit('tts.ready', { callId, audioUrl: ttsResult.audioUrl });

    return {
      callId,
      transcript,
      transcriptSource: 'manual',
      agentResponse: agentResult.text,
      intent: agentResult.intent,
      leadType: agentResult.leadType,
      leadScore: agentResult.leadScore,
      extractedData: agentResult.extractedData,
      audioUrl: ttsResult.audioUrl,
      ttsSource: ttsResult.source,
    };
  }

  // ─── GET /call ──────────────────────────────────────────────────────────

  async getAllCalls() {
    return this.redisService.getAllCallSessions();
  }

  // ─── GET /call/leads ────────────────────────────────────────────────────

  async getLeadsByType() {
    const all = await this.redisService.getAllCallSessions();
    return {
      hot: all.filter((c) => c.leadType === 'HOT'),
      warm: all.filter((c) => c.leadType === 'WARM'),
      cold: all.filter((c) => c.leadType === 'COLD'),
      unqualified: all.filter((c) => c.leadType === 'UNQUALIFIED'),
      total: all.length,
    };
  }

  // ─── GET /call/:id/history ──────────────────────────────────────────────

  async getCallHistory(callId: string): Promise<Message[]> {
    const session = await this.redisService.getCallSession(callId);
    if (!session) {
      throw new NotFoundException(`Call session ${callId} not found`);
    }
    return this.redisService.getMessages(callId);
  }

  // ─── DELETE /call/:id ───────────────────────────────────────────────────

  async deleteCall(callId: string): Promise<{ message: string }> {
    const session = await this.redisService.getCallSession(callId);
    if (!session) {
      throw new NotFoundException(`Call session ${callId} not found`);
    }
    await this.redisService.deleteCallSession(callId);
    return { message: `Call ${callId} deleted successfully` };
  }

  // ─── GET /call/mock-audio/list ──────────────────────────────────────────

  getMockAudioList(): string[] {
    return this.ttsService.getMockIncomingAudioList();
  }

  // ─── GET /health ────────────────────────────────────────────────────────

  async getHealth() {
    const redisAlive = await this.redisService.ping();
    return {
      status: 'ok',
      timestamp: formatTimestamp(),
      redis: redisAlive ? 'connected' : 'disconnected',
      version: '1.0.0',
    };
  }
}
