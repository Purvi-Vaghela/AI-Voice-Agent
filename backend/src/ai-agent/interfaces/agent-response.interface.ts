import { ExtractedData, IntentType, LeadType } from '../../common/types/call-state.type';

export interface AgentResponse {
  text: string;
  intent: IntentType;
  leadType: LeadType;
  leadScore: number;
  extractedData: ExtractedData;
}
