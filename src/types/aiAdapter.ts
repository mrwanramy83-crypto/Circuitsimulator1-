export type UniversalAiProvider =
  | 'gemini'
  | 'github_models'
  | 'groq'
  | 'openrouter'
  | 'ollama'
  | 'offline';

export interface UniversalAiConfig {
  provider: UniversalAiProvider;
  modelName: string;
  customEndpoint?: string;
  externalToken?: string;
}

export interface AgentQuestionOption {
  id: string;
  labelEn: string;
  labelAr: string;
  hintEn?: string;
  hintAr?: string;
  recommended?: boolean;
  promptSuffix: string;
}

export interface AgentClarifyingQuestion {
  titleEn: string;
  titleAr: string;
  questionEn: string;
  questionAr: string;
  options: AgentQuestionOption[];
}

export interface TutorChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  providerUsed?: UniversalAiProvider;
  agentQuestion?: AgentClarifyingQuestion;
  suggestedCircuit?: {
    summary: string;
    components: Array<Record<string, unknown>>;
    wires: Array<Record<string, unknown>>;
  };
  suggestedMcadPrompt?: string;
  sources?: Array<{ title: string; uri: string }>;
}

export const DEFAULT_AI_ADAPTER_CONFIG: UniversalAiConfig = {
  provider: 'gemini',
  modelName: 'gemini-4-hydrogen',
  customEndpoint: 'http://localhost:11434/api/chat',
};

const AI_ADAPTER_STORAGE_KEY = 'circuitforge_universal_ai_config_v1';

export function loadAiAdapterConfig(): UniversalAiConfig {
  if (typeof window === 'undefined') return DEFAULT_AI_ADAPTER_CONFIG;
  try {
    const raw = window.localStorage.getItem(AI_ADAPTER_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_ADAPTER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<UniversalAiConfig>;
    return {
      ...DEFAULT_AI_ADAPTER_CONFIG,
      ...parsed,
    };
  } catch {
    return DEFAULT_AI_ADAPTER_CONFIG;
  }
}

export function saveAiAdapterConfig(cfg: UniversalAiConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AI_ADAPTER_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}
