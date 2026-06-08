import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { toFile } from 'openai';

export interface TranscriptionResult {
  text: string;
  source: 'whisper_api' | 'generic_mock';
  confidence: number;
}

@Injectable()
export class SttService {
  private readonly logger = new Logger(SttService.name);
  private openaiClient: any = null;

  constructor(private readonly configService: ConfigService) {
    this.initOpenAI();
  }

  private async initOpenAI() {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (apiKey) {
      try {
        const { OpenAI } = await import('openai');
        this.openaiClient = new OpenAI({ apiKey });
        this.logger.log('✅ OpenAI Whisper STT initialized');
      } catch (err) {
        this.logger.warn('⚠️ OpenAI not available, falling back to mock STT');
      }
    } else {
      this.logger.log('ℹ️ No OPENAI_API_KEY set — using mock STT');
    }
  }

  async transcribe(filePath: string): Promise<TranscriptionResult> {
    const filename = path.basename(filePath);

    // Strategy 1: Whisper API (if OpenAI key is set and file exists)
    if (this.openaiClient && fs.existsSync(filePath)) {
      try {
        const result = await this.transcribeWithWhisper(filePath);
        this.logger.log(`🎙️ Whisper transcript: "${result}"`);
        return {
          text: result,
          source: 'whisper_api',
          confidence: 0.95,
        };
      } catch (err) {
        this.logger.error(`Whisper API failed: ${err.message}, falling back to generic mock`);
      }
    }

    // Strategy 2: Generic fallback mock
    const fallback = this.getGenericMock(filename);
    this.logger.log(`🔧 Generic mock transcript: "${fallback}"`);
    return {
      text: fallback,
      source: 'generic_mock',
      confidence: 0.5,
    };
  }

  private async transcribeWithWhisper(filePath: string): Promise<string> {
    // Use toFile() so the SDK sets the correct filename + MIME type
    const audioFile = await toFile(
      fs.createReadStream(filePath),
      path.basename(filePath),
    );

    // Abort if Whisper API takes longer than 15 seconds
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);

    try {
      const response = await this.openaiClient.audio.transcriptions.create(
        {
          file: audioFile,
          model: 'whisper-1',
          language: 'en',
        },
        { signal: controller.signal },
      );
      clearTimeout(timer);
      return response.text;
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError' || err.message?.includes('aborted')) {
        throw new Error('Whisper API timed out after 15s');
      }
      throw err;
    }
  }

  private getGenericMock(filename: string): string {
    // Try to infer intent from filename keywords
    const lower = filename.toLowerCase();
    if (lower.includes('buy') || lower.includes('purchase')) {
      return 'I am interested in buying a property. Can you help me find something in my budget?';
    }
    if (lower.includes('sell')) {
      return 'I would like to sell my property. Can you give me an estimate?';
    }
    if (lower.includes('support') || lower.includes('help')) {
      return 'I need help with my real estate inquiry.';
    }
    if (lower.includes('cold') || lower.includes('brows')) {
      return 'Just exploring, not sure yet. Maybe looking at options.';
    }
    // Default
    return 'Hello, I am calling about real estate services. I want to buy a house in Albany under 500k.';
  }
}
