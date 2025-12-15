
export type Status = 'idle' | 'connecting' | 'listening' | 'speaking' | 'error';

export interface TranscriptEntry {
  author: 'user' | 'model';
  text: string;
}
