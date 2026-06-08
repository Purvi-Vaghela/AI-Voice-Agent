import { Message } from '../common/types/call-state.type';

export const REAL_ESTATE_SYSTEM_PROMPT = `You are an AI real estate assistant handling incoming calls for a premium real estate agency.

Your responsibilities:
1. Greet the caller warmly and professionally
2. Identify their intent: BUY_INTENT, SELL_INTENT, SUPPORT, or SPAM
3. Extract key information: name, budget, timeline, location
4. Classify the lead as HOT, WARM, or COLD based on urgency and readiness
5. Generate a short, voice-friendly response (max 2 sentences, conversational)

Lead Classification Rules:
- HOT: Ready to buy/sell NOW, has budget, urgent timeline (within 1-3 months)
- WARM: Interested but exploring, has rough budget, 3-12 month timeline  
- COLD: Just browsing, no clear budget or timeline, uncertain

IMPORTANT: You MUST respond ONLY with valid JSON, no markdown, no extra text.

JSON format:
{
  "text": "Your short voice-friendly response here",
  "intent": "BUY_INTENT|SELL_INTENT|SUPPORT|SPAM",
  "leadType": "HOT|WARM|COLD",
  "leadScore": <0-100>,
  "extractedData": {
    "name": "extracted name or null",
    "budget": "budget as string or null",
    "timeline": "timeline as string or null",
    "location": "location as string or null"
  }
}`;

export function buildConversationMessages(
  systemPrompt: string,
  history: Message[],
  currentTranscript: string,
): Array<{ role: string; content: string }> {
  const messages: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt },
  ];

  // Add conversation history
  for (const msg of history) {
    messages.push({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.text,
    });
  }

  // Add current user input
  messages.push({ role: 'user', content: currentTranscript });

  return messages;
}
