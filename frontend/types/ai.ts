export type AIProviderId =
  | "openai"
  | "anthropic"
  | "azure_openai"
  | "google_gemini"
  | "openai_compatible"
  | "augment";
export type ConnectionStatus = "untested" | "connected" | "failed";

export interface AIModelInfo {
  id: string;
  name: string;
  description: string;
  context_window: number | null;
}

export interface UserAIConnection {
  provider: AIProviderId;
  provider_label: string;
  effective_base_url: string;
  api_key_masked: string;
  status: ConnectionStatus;
  status_message: string;
  models: AIModelInfo[];
  last_tested_at: string | null;
  updated_at: string;
}

export interface UserAIConnectionInput {
  provider: AIProviderId | "auto";
  api_key: string;
  base_url?: string;
  api_version?: string;
}

export interface AIUsageSummary {
  window_hours: number;
  since: string;
  requests: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  last_used_at: string | null;
  by_model: { provider: AIProviderId; model: string; requests: number; total_tokens: number }[];
}

export interface PhaseTopic {
  id: number;
  domain: string;
  methodology: string;
  phase: string;
  text: string;
  created_at: string;
}
