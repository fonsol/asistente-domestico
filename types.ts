import { GenerateContentResponse } from "@google/genai";

export enum ActiveTab {
  CHAT = 'CHAT',
  TODO = 'TODO',
  HISTORY = 'HISTORY',
  DESIGN = 'DESIGN',
  VISUALIZE = 'VISUALIZE',
  CONSULT = 'CONSULT',
  MEDIA = 'MEDIA',
  VEO = 'VEO',
  LOCAL = 'LOCAL',
  THREED = 'THREED'
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
  isAudio?: boolean;
}

export interface GardenPlan {
  title: string;
  description: string;
  steps: string[];
  plants: string[];
}

export interface GeneratedImage {
  url: string;
  prompt: string;
  mimeType: string;
}

export interface GroundingChunk {
  web?: { uri: string; title: string };
  maps?: { uri: string; title: string; placeAnswerSources?: any[] };
}