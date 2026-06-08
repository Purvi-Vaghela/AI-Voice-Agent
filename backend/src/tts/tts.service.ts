import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import * as fs from 'fs';
import * as googleTTS from 'google-tts-api';
import { LeadType } from '../common/types/call-state.type';

export interface TtsResult {
  audioUrl: string;
  source: 'mock_file' | 'elevenlabs' | 'generated';
  text: string;
}

@Injectable()
export class TtsService {
  private readonly logger = new Logger(TtsService.name);
  private readonly mockAudioDir: string;
  private readonly responseDir: string;

  constructor(private readonly configService: ConfigService) {
    this.mockAudioDir = this.configService.get<string>('MOCK_AUDIO_DIR', './mock-audio');
    this.responseDir = path.join(this.mockAudioDir, 'responses');
  }

  async generateAudio(
    text: string,
    leadType: LeadType,
    callId: string,
  ): Promise<TtsResult> {
    this.logger.log(`🔊 Generating TTS for call ${callId}, leadType: ${leadType}`);

    // Strategy 1: ElevenLabs (if key available)
    const elevenLabsKey = this.configService.get<string>('ELEVENLABS_API_KEY');
    if (elevenLabsKey) {
      try {
        return await this.generateWithElevenLabs(text, callId, elevenLabsKey);
      } catch (err) {
        this.logger.error(`ElevenLabs failed: ${err.message}`);
      }
    }

    // Strategy 2: Google TTS API (free dynamic fallback)
    try {
      return await this.generateWithGoogleTTS(text, callId);
    } catch (err) {
      this.logger.error(`Google TTS failed: ${err.message}`);
    }

    // Strategy 3: Fallback — return generic mock
    return {
      audioUrl: `/mock-audio/responses/response-warm.mp3`,
      source: 'mock_file',
      text,
    };
  }

  private getMockResponseFile(leadType: LeadType): string | null {
    const fileMap: Record<LeadType, string> = {
      HOT: 'response-hot.mp3',
      WARM: 'response-warm.mp3',
      COLD: 'response-cold.mp3',
      UNQUALIFIED: 'response-cold.mp3',
    };

    const filename = fileMap[leadType];
    const filePath = path.join(this.responseDir, filename);

    if (fs.existsSync(filePath)) {
      return filePath;
    }

    // File doesn't exist yet — return URL anyway (files will be served if they exist)
    this.logger.warn(`Mock audio file not found: ${filePath} — returning URL anyway`);
    return filePath;
  }

  private async generateWithGoogleTTS(text: string, callId: string): Promise<TtsResult> {
    // google-tts-api splits automatically when using getAllAudioBase64
    const parts = await googleTTS.getAllAudioBase64(text, {
      lang: 'en',
      slow: false,
      host: 'https://translate.google.com',
      splitPunct: ',.?',
    });

    // Decode base64 parts and concatenate into a single MP3 buffer
    const buffers = parts.map((part) => Buffer.from(part.base64, 'base64'));
    const finalBuffer = Buffer.concat(buffers);

    const filename = `response-${callId}.mp3`;
    const outputPath = path.join(this.responseDir, filename);

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, finalBuffer);

    return {
      audioUrl: `/mock-audio/responses/${filename}`,
      source: 'generated', // This indicates it's dynamically generated
      text,
    };
  }

  private async generateWithElevenLabs(
    text: string,
    callId: string,
    apiKey: string,
  ): Promise<TtsResult> {
    const response = await fetch(
      'https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM',
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_monolingual_v1',
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`ElevenLabs API error: ${response.status}`);
    }

    const buffer = await response.arrayBuffer();
    const filename = `response-${callId}.mp3`;
    const outputPath = path.join(this.responseDir, filename);

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, Buffer.from(buffer));

    return {
      audioUrl: `/mock-audio/responses/${filename}`,
      source: 'elevenlabs',
      text,
    };
  }

  getMockIncomingAudioList(): string[] {
    try {
      return fs
        .readdirSync(this.mockAudioDir)
        .filter((f) => f.endsWith('.mp3') || f.endsWith('.wav'));
    } catch {
      return [];
    }
  }
}
