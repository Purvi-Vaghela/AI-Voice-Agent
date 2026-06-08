export type IntentType = 'BUY_INTENT' | 'SELL_INTENT' | 'SUPPORT' | 'SPAM' | 'UNKNOWN';
export type LeadType = 'HOT' | 'WARM' | 'COLD' | 'UNQUALIFIED';
export type CallStatus =
  | 'INITIATED'
  | 'TRANSCRIBING'
  | 'PROCESSING'
  | 'RESPONDING'
  | 'COMPLETED'
  | 'FAILED';

export interface Message {
  role: 'user' | 'agent';
  text: string;
  timestamp: string;
}

export interface ExtractedData {
  name?: string;
  budget?: string;
  timeline?: string;
  location?: string;
}

export interface CallState {
  callId: string;
  status: CallStatus;
  intent: IntentType;
  leadType: LeadType;
  leadScore: number;
  extractedData: ExtractedData;
  audioUrl?: string;
  responseAudioUrl?: string;
  createdAt: string;
  updatedAt: string;
}
