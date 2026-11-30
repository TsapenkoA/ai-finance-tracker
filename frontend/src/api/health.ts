import { apiRequest } from "./client";

export interface HealthResponse {
  status: "ok" | "unavailable";
  database: "ok" | "unavailable";
}

export function getHealth(signal?: AbortSignal) {
  return apiRequest<HealthResponse>("/health", { signal });
}
