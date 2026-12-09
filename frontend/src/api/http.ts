import type { components } from "./generated";

const baseUrl = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1").replace(
  /\/$/,
  "",
);
export class RequestError extends Error {
  constructor(
    public status: number,
    public details: Partial<components["schemas"]["ProblemResponse"]> = {},
  ) {
    super(details.message || "Could not connect. Please try again.");
  }
}
export const message = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

export async function request<T>(
  path: string,
  options: RequestInit = {},
  timeout = 15_000,
): Promise<T> {
  if (!navigator.onLine)
    throw new RequestError(0, { message: "You’re offline. Reconnect and try again." });
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (options.body) headers.set("Content-Type", "application/json");
  const timer = AbortSignal.timeout(timeout);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      signal: options.signal ? AbortSignal.any([options.signal, timer]) : timer,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new RequestError(0, {
      message: timer.aborted
        ? "The request timed out. Check the saved status before retrying a transaction."
        : "Could not connect. Reconnect and try again.",
    });
  }
  if (!response.ok)
    throw new RequestError(response.status, await response.json().catch(() => ({})));
  return response.status === 204 ? (undefined as T) : (response.json() as Promise<T>);
}
