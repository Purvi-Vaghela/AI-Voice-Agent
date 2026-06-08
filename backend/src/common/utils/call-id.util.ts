import { v4 as uuidv4 } from 'uuid';

export function generateCallId(): string {
  return `call_${uuidv4().replace(/-/g, '').substring(0, 12)}`;
}

export function formatTimestamp(): string {
  return new Date().toISOString();
}
