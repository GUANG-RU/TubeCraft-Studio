export interface SeoTitleOption {
  title: string;
  strategy: string;
  characterCount: number;
}

export interface SeoDescriptionResult {
  hookLines: string;
  summary: string;
  chaptersPlaceholder: string;
  hashtags: string[];
  fullText: string;
}

export interface SeoSocialPosts {
  threads: string;
  facebook: string;
}

export interface SeoGenerationResult {
  titles: SeoTitleOption[];
  description: SeoDescriptionResult;
  socialPosts: SeoSocialPosts;
}

export interface SeoFormInput {
  topic: string;
  audienceStyle: string;
  keywords: string;
}

export interface VoiceTranscriptMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isFinal: boolean;
  timestamp: string;
}

export type VoiceOption = 'Zephyr' | 'Puck' | 'Kore' | 'Charon' | 'Fenrir';
