import { apiFetch } from "@/lib/api/client";
import type { AIUsageSummary, PhaseTopic, UserAIConnection, UserAIConnectionInput } from "@/types/ai";

export function getMyAIConnection() {
  return apiFetch<UserAIConnection>("/api/v1/me/ai-connection");
}

export function connectMyAIService(input: UserAIConnectionInput) {
  return apiFetch<UserAIConnection>("/api/v1/me/ai-connection", { method: "PUT", body: JSON.stringify(input) });
}

export function refreshMyAIConnection() {
  return apiFetch<UserAIConnection>("/api/v1/me/ai-connection", { method: "POST" });
}

export function disconnectMyAIService() {
  return apiFetch<void>("/api/v1/me/ai-connection", { method: "DELETE" });
}

export function getMyAIUsage() {
  return apiFetch<AIUsageSummary>("/api/v1/me/ai-usage");
}

export function listMyPhaseTopics(domain: string, methodology: string) {
  const query = new URLSearchParams({ domain, methodology });
  return apiFetch<PhaseTopic[]>(`/api/v1/me/phase-topics?${query}`);
}

export function addMyPhaseTopic(topic: Pick<PhaseTopic, "domain" | "methodology" | "phase" | "text">) {
  return apiFetch<PhaseTopic>("/api/v1/me/phase-topics", { method: "POST", body: JSON.stringify(topic) });
}

export function deleteMyPhaseTopic(id: number) {
  return apiFetch<void>(`/api/v1/me/phase-topics/${id}`, { method: "DELETE" });
}
