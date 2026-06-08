import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';
import {
  CallState,
  CallStatus,
  ExtractedData,
  IntentType,
  LeadType,
  Message,
} from '../common/types/call-state.type';
import { formatTimestamp } from '../common/utils/call-id.util';

const MAX_MESSAGES = 10;

@Injectable()
export class RedisService {
  private readonly logger = new Logger(RedisService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  // ─── Session Management ───────────────────────────────────────────────────

  async createCallSession(callId: string, metadata: Partial<CallState>): Promise<CallState> {
    const now = formatTimestamp();
    const state: CallState = {
      callId,
      status: 'INITIATED',
      intent: 'UNKNOWN',
      leadType: 'UNQUALIFIED',
      leadScore: 0,
      extractedData: {},
      createdAt: now,
      updatedAt: now,
      ...metadata,
    };

    await this.redis.set(`call:${callId}:state`, JSON.stringify(state));
    await this.redis.sadd('calls:all', callId);
    this.logger.log(`Session created for callId: ${callId}`);
    return state;
  }

  async getCallSession(callId: string): Promise<CallState | null> {
    const data = await this.redis.get(`call:${callId}:state`);
    if (!data) return null;
    return JSON.parse(data) as CallState;
  }

  async updateCallState(callId: string, updates: Partial<CallState>): Promise<CallState | null> {
    const current = await this.getCallSession(callId);
    if (!current) {
      this.logger.warn(`Call session not found: ${callId}`);
      return null;
    }
    const updated: CallState = {
      ...current,
      ...updates,
      updatedAt: formatTimestamp(),
    };
    await this.redis.set(`call:${callId}:state`, JSON.stringify(updated));
    return updated;
  }

  async updateCallStatus(callId: string, status: CallStatus): Promise<void> {
    await this.updateCallState(callId, { status });
  }

  async updateLeadInfo(
    callId: string,
    leadType: LeadType,
    leadScore: number,
    intent: IntentType,
    extractedData: ExtractedData,
  ): Promise<void> {
    await this.updateCallState(callId, { leadType, leadScore, intent, extractedData });
    await this.redis.set(`call:${callId}:leadScore`, leadScore.toString());
  }

  async endCallSession(callId: string): Promise<void> {
    await this.updateCallStatus(callId, 'COMPLETED');
    this.logger.log(`Call session ended: ${callId}`);
  }

  // ─── Message Memory ───────────────────────────────────────────────────────

  async addMessage(callId: string, message: Message): Promise<void> {
    const key = `call:${callId}:messages`;
    await this.redis.lpush(key, JSON.stringify(message));
    // Keep only last MAX_MESSAGES
    await this.redis.ltrim(key, 0, MAX_MESSAGES - 1);
  }

  async getMessages(callId: string, limit: number = MAX_MESSAGES): Promise<Message[]> {
    const key = `call:${callId}:messages`;
    const raw = await this.redis.lrange(key, 0, limit - 1);
    // Redis LPUSH puts newest first, so we reverse for chronological order
    return raw.map((r) => JSON.parse(r) as Message).reverse();
  }

  // ─── Dashboard / Listing ──────────────────────────────────────────────────

  async getAllCallIds(): Promise<string[]> {
    return this.redis.smembers('calls:all');
  }

  async getAllCallSessions(): Promise<CallState[]> {
    const ids = await this.getAllCallIds();
    const sessions = await Promise.all(ids.map((id) => this.getCallSession(id)));
    return sessions
      .filter(Boolean)
      .sort(
        (a, b) => new Date(b!.createdAt).getTime() - new Date(a!.createdAt).getTime(),
      ) as CallState[];
  }

  async getLeadScore(callId: string): Promise<number> {
    const score = await this.redis.get(`call:${callId}:leadScore`);
    return score ? parseInt(score, 10) : 0;
  }

  async deleteCallSession(callId: string): Promise<void> {
    await this.redis.del(`call:${callId}:state`);
    await this.redis.del(`call:${callId}:messages`);
    await this.redis.del(`call:${callId}:leadScore`);
    await this.redis.srem('calls:all', callId);
  }

  // ─── Health Check ─────────────────────────────────────────────────────────

  async ping(): Promise<boolean> {
    try {
      const result = await this.redis.ping();
      return result === 'PONG';
    } catch {
      return false;
    }
  }
}
