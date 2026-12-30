// Single source of truth for AI model identifiers — keep in sync with backend/story/generate.ts AIModel type
export type AIModel =
  | 'claude-sonnet-4-6'
  | 'gpt-5.4'
  | 'gpt-5.4-mini'
  | 'gemini-3-flash-preview'
  | 'gemini-3-pro-preview'
  | 'gemini-3.1-pro-preview'
  | 'minimax-m2.7';

export type AIProvider = 'native' | 'openrouter';

export type OpenRouterStoryModel =
  | 'moonshotai/kimi-k2.6'
  | 'aion-labs/aion-3.5-mini'
  | '~moonshotai/kimi-latest'
  | 'aion-labs/aion-3.5'
  | 'moonshotai/kimi-k2.5'
  | 'minimax/minimax-m2.7'
  | 'minimax/minimax-m3'
  | 'qwen/qwen3.6-flash'
  | 'z-ai/glm-5.2'
  | 'z-ai/glm-5.3'
  | 'z-ai/glm-5.3-flash'
  | 'qwen/qwen3.8-flash'
  | 'qwen/qwen3.8-max-0902'
  | 'deepseek/deepseek-v4.1-flash'
  | 'xiaomi/mimo-v2.6-pro'
  | 'qwen/qwen3.7-max'
  | 'qwen/qwen3.7-plus'
  | 'deepseek/deepseek-v4-pro'
  | 'deepseek/deepseek-v4-flash'
  | 'x-ai/grok-4.5'
  | 'google/gemini-3.6-flash'
  | 'x-ai/grok-4.3'
  | 'openrouter/owl-alpha'
  | 'google/gemini-3.5-flash'
  | '~google/gemini-pro-latest'
  | '~google/gemini-flash-latest'
  | '~anthropic/claude-sonnet-latest'
  | '~openai/gpt-mini-latest'
  | 'qwen/qwen3.6-max-preview'
  | 'openai/gpt-6-luna'
  | 'openai/gpt-6.1-sol'
  | 'openai/gpt-6-sol'
  | 'moonshotai/kimi-k3'
  | 'openai/gpt-5.6-luna'
  | 'openai/gpt-5.6-terra';

export const DEFAULT_OPENROUTER_STORY_MODEL: OpenRouterStoryModel = 'moonshotai/kimi-k2.6';
/** Writer the Bilderbuch-Modus starts with (half of gpt-5.6-luna's price, newer generation). */
export const STORYBOOK_OPENROUTER_STORY_MODEL: OpenRouterStoryModel = 'openai/gpt-6.1-sol';

export interface StoryConfig {
  imageStyle?: import('../../backend/ai/image-style').StoryImageStyleId;
  genre: string;
  style: string;
  ageGroup: string;
  moral?: string;
  avatars?: Avatar[];
  characters?: Character[];
  avatarIds?: string[];
  aiProvider?: AIProvider;
  openRouterModel?: string;
  contentType?: 'standard' | 'character_life';
  characterId?: string;
  /** Which writer produced the story; 'character-series-v1' marks a Figurenserie episode. */
  storybookEngine?: string;
  characterSeriesId?: string;
  /** Language the story was written in (de | en | fr | es | it | nl | ru). */
  language?: string;
}

export interface Avatar {
  id: string;
  name: string;
  imageUrl?: string;
  description?: string;
  physicalTraits?: {
    characterType?: string;
    appearance?: string;
  };
  visualProfile?: Record<string, unknown>;
  narrativeProfile?: {
    dominantPersonality?: string;
    traits?: string[];
    quirk?: string;
    catchphrase?: string;
    backstory?: string;
  };
}

export interface Character {
  id: string;
  name: string;
  imageUrl?: string;
  role?: string;
  archetype?: string;
  visualProfile?: {
    description?: string;
    species?: string;
    colorPalette?: string[];
  };
  emotionalNature?: {
    dominant?: string;
    secondary?: string[];
  };
  physicalDescription?: string;
  backstory?: string;
  dominantPersonality?: string;
  secondaryTraits?: string[];
  personalityKeywords?: string[];
  catchphrase?: string;
  quirk?: string;
}

export interface Chapter {
  id: string;
  title: string;
  content: string;
  ttsText?: string;
  imageUrl?: string;
  scenicImageUrl?: string;
  scenicImagePrompt?: string;
  /** Chapter books: one to three pictures, each after a paragraph (0-based). */
  images?: Array<{ url: string; afterParagraph: number }>;
  order: number;
}

export interface AdminGenerationMetricRow {
  key: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  totalCostUSD: number;
}

export interface AdminGenerationMetricsData {
  version: 1;
  currency: 'USD';
  calculatedAt: string;
  tokens: { input: number; cachedInput: number; output: number; total: number };
  costs: {
    cachedInputUSD: number;
    inputUSD: number;
    outputUSD: number;
    storyUSD: number;
    imagesUSD: number;
    totalUSD: number;
    imageCredits: number;
  };
  calls: { llm: number; images: number };
  durationMs: number;
  imageCostEstimated: boolean;
  stages: AdminGenerationMetricRow[];
  models: AdminGenerationMetricRow[];
}
export interface Story {
  id: string;
  userId: string;
  title: string;
  summary: string;
  description?: string;
  config: StoryConfig;
  chapters?: Chapter[];
  pages?: Chapter[];
  coverImageUrl?: string;
  estimatedReadingTime?: number;
  status: 'generating' | 'complete' | 'error';
  isPublic: boolean;
  avatarDevelopments?: any[];
  avatarParticipants?: Avatar[];
  /** Reading state of the active child profile (the story list and story.get send it). */
  profileState?: {
    profileId: string;
    isFavorite: boolean;
    progressPct: number;
    completionState: 'not_started' | 'in_progress' | 'completed';
    lastPositionSec?: number;
    lastPlayedAt?: string;
  };
  metadata?: {
    tokensUsed?: {
      prompt: number;
      completion: number;
      total: number;
    };
    model?: string;
    processingTime?: number;
    imagesGenerated?: number;
    developerMode?: boolean;
    releaseReady?: boolean;
    characterSeriesArt?: { state: 'complete' | 'partial'; missingChapters: number[]; coverMissing: boolean; approved: number; planned: number };
    /** The painter; `openrouter:…` = Runware refused and the second way drew the pictures (backend/ai/image-fallback.ts). */
    imageModel?: string;
    /** Pictures drawn later for a story that had none (backend/story/story-pictures-api.ts). */
    pictureRedraw?: { state: 'drawing' | 'done' | 'failed'; count: number; pictures?: number };
    /** Figurenserie episode: the list sends `{ id, episode }`; story.get the full episode log under `log`. */
    characterSeries?: { id: string; episode?: number; log?: { episode?: number } };
    status?: "ok" | "quality_gate_failed";
    imagesSkippedDueToQualityGate?: boolean;
    qualityGatePassed?: boolean;
    qualityGateFailureReason?: string;
    returnedWithQualityGateWarnings?: boolean;
    hardIssueList?: string[];
    devModeStages?: Array<{
      stage: string;
      usage?: { prompt: number; completion: number; total: number };
      modelUsed?: string;
      modelRole?: 'support' | 'selected-story';
      durationMs?: number;
      score?: number;
    }>;
    adminGenerationMetrics?: AdminGenerationMetricsData;
    totalCost?: {
      text: number;
      images: number;
      total: number;
    };
    /** Chapter books (chapter-book-v1): progress while the job writes, recaps for "Was bisher geschah". */
    book?: ChapterBookInfo;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ChapterBookInfo {
  format: 'chapter-book';
  chaptersPlanned: number;
  chaptersReady: number;
  /** writing = more chapters are on their way; stalled = the job stopped (admin can re-queue). */
  state: 'writing' | 'complete' | 'stalled';
  form?: 'mystery' | 'journey' | 'funny' | 'cozy';
  recaps?: Array<{ chapter: number; recap: string }>;
  /** Ideas for the next volume, only once the book is complete. */
  teasers?: string[];
  /** Pictures still being painted for chapters whose text is already out; the reader keeps their place free. */
  pendingPictures?: Array<{ chapter: number; afterParagraph: number }>;
}
