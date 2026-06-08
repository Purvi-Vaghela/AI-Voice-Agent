import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AgentResponse } from './interfaces/agent-response.interface';
import { REAL_ESTATE_SYSTEM_PROMPT, buildConversationMessages } from './ai-agent.prompts';
import { Message } from '../common/types/call-state.type';

@Injectable()
export class AiAgentService {
  private readonly logger = new Logger(AiAgentService.name);
  private openaiClient: any = null;
  private initPromise: Promise<void>;

  constructor(private readonly configService: ConfigService) {
    this.initPromise = this.initOpenAI();
  }

  private async initOpenAI(): Promise<void> {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (apiKey) {
      try {
        const { OpenAI } = await import('openai');
        const baseURL = this.configService.get<string>('OPENAI_BASE_URL');
        this.openaiClient = new OpenAI({
          apiKey,
          ...(baseURL ? { baseURL } : {}),
        });
        const provider = baseURL ? `OpenRouter (${baseURL})` : 'OpenAI';
        this.logger.log(`✅ AI Agent initialized via ${provider}`);
      } catch {
        this.logger.warn('⚠️ AI client init failed — no LLM available');
      }
    } else {
      this.logger.warn('⚠️ No OPENAI_API_KEY set — AI responses will be generic');
    }
  }

  async processConversation(
    callId: string,
    transcript: string,
    history: Message[],
  ): Promise<AgentResponse> {
    this.logger.log(`🧠 Processing conversation for call: ${callId}`);

    // Wait for client init to finish (guards against the async race on first call)
    await this.initPromise;

    if (this.openaiClient) {
      try {
        return await this.processWithOpenAI(transcript, history);
      } catch (err) {
        this.logger.error(`LLM call failed: ${err.message} — using generic fallback`);
      }
    }

    // Inline fallback — simple generic response when LLM is unavailable
    return this.genericFallback(transcript);
  }

  // Free models to try in order — rotates on 429 rate-limit errors
  private readonly FREE_MODELS = [
    'google/gemma-4-31b-it:free',           
    'meta-llama/llama-3.3-70b-instruct:free',
    'meta-llama/llama-3.2-3b-instruct:free',
    'nousresearch/hermes-3-llama-3.1-405b:free',
    'qwen/qwen3-coder:free',
    'deepseek/deepseek-r1:free',
    'deepseek/deepseek-chat-v3-0324:free',
  ];

  // Timeout per individual model call (ms) — short so 429s fail fast
  private readonly MODEL_TIMEOUT_MS = 12_000;
  // Max total time across all model retries (ms)
  private readonly TOTAL_TIMEOUT_MS = 45_000;

  private async processWithOpenAI(transcript: string, history: Message[]): Promise<AgentResponse> {
    const messages = buildConversationMessages(
      REAL_ESTATE_SYSTEM_PROMPT,
      history,
      transcript,
    );

    let lastError: Error = new Error('No models available');
    const deadline = Date.now() + this.TOTAL_TIMEOUT_MS;

    for (const model of this.FREE_MODELS) {
      // Bail out if total allowed time has already been spent
      if (Date.now() >= deadline) {
        this.logger.warn(`Total LLM timeout (${this.TOTAL_TIMEOUT_MS}ms) exceeded — using fallback`);
        break;
      }

      // Per-model abort controller
      const perModelMs = Math.min(this.MODEL_TIMEOUT_MS, deadline - Date.now());
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), perModelMs);

      try {
        this.logger.debug(`Trying model: ${model} (timeout: ${perModelMs}ms)`);
        const completion = await this.openaiClient.chat.completions.create(
          {
            model,
            messages,
            temperature: 0.7,
            max_tokens: 500,
          },
          { signal: controller.signal },
        );
        clearTimeout(timer);

        const raw = completion.choices[0]?.message?.content || '{}';
        this.logger.debug(`[${model}] raw: ${raw.substring(0, 200)}`);
        const parsed = this.extractJson(raw);

        return {
          text: parsed.text || 'Thank you for calling. Let me assist you.',
          intent: this.validateIntent(parsed.intent),
          leadType: this.validateLeadType(parsed.leadType),
          leadScore: Math.max(0, Math.min(100, parsed.leadScore || 50)),
          extractedData: {
            name: parsed.extractedData?.name || undefined,
            budget: parsed.extractedData?.budget || undefined,
            timeline: parsed.extractedData?.timeline || undefined,
            location: parsed.extractedData?.location || undefined,
          },
        };
      } catch (err) {
        clearTimeout(timer);
        lastError = err;

        const isTimeout = err.name === 'AbortError' || err.message?.includes('aborted');
        const is429 = err.message?.includes('429') || err.status === 429;

        if (isTimeout) {
          this.logger.warn(`Model ${model} timed out after ${perModelMs}ms, trying next...`);
          continue; // try next model
        }
        if (is429) {
          this.logger.warn(`Model ${model} rate-limited (429), trying next...`);
          continue; // try next model
        }
        throw err; // non-retryable error — propagate immediately
      }
    }

    throw lastError; // all models exhausted or timed out
  }

  /** Strip markdown fences and parse JSON safely — Gemma wraps output in ```json blocks */
  private extractJson(raw: string): any {
    try {
      // Remove ```json ... ``` or ``` ... ``` fences
      const cleaned = raw
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      return JSON.parse(cleaned);
    } catch {
      // Try finding a JSON object anywhere in the response
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        try { return JSON.parse(match[0]); } catch { /* fall through */ }
      }
      this.logger.warn(`Could not parse LLM JSON, raw: ${raw.substring(0, 300)}`);
      return {};
    }
  }

  /** Simple fallback used only if the LLM call fails */
  private genericFallback(transcript: string): AgentResponse {
    return {
      text: 'Thank you for calling. Our real estate team will get back to you shortly. Are you looking to buy or sell a property?',
      intent: 'UNKNOWN',
      leadType: 'UNQUALIFIED',
      leadScore: 20,
      extractedData: {},
    };
  }

  private validateIntent(intent: string): any {
    const valid = ['BUY_INTENT', 'SELL_INTENT', 'SUPPORT', 'SPAM', 'UNKNOWN'];
    return valid.includes(intent) ? intent : 'UNKNOWN';
  }

  private validateLeadType(leadType: string): any {
    const valid = ['HOT', 'WARM', 'COLD', 'UNQUALIFIED'];
    return valid.includes(leadType) ? leadType : 'UNQUALIFIED';
  }
}
