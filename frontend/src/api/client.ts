const baseUrl = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1"
).replace(/\/$/, "");

export class ApiError extends Error {
  readonly fields: { field: string; message: string }[];

  constructor(
    public readonly status: number,
    details?: {
      message?: string;
      fields?: { field: string; message: string }[];
    },
  ) {
    super(details?.message || `Request failed (${status}). Please try again.`);
    this.fields = details?.fields ?? [];
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "Could not connect. Please try again.";
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  timeout = 10_000,
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
    signal: options.signal
      ? AbortSignal.any([options.signal, AbortSignal.timeout(timeout)])
      : AbortSignal.timeout(timeout),
  });

  if (!response.ok) {
    const details = await response.json().catch(() => undefined);
    throw new ApiError(response.status, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

const pendingCreates = new Map<string, { body: string; key: string }>();

export async function createOnce<T>(path: string, data: unknown): Promise<T> {
  const body = JSON.stringify(data);
  const storageKey = `fintrack-pending-create:${path}`;
  let pending = pendingCreates.get(path);
  try {
    pending ??= JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
  } catch {}
  if (!pending || pending.body !== body)
    pending = { body, key: crypto.randomUUID() };
  pendingCreates.set(path, pending);
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(pending));
  } catch {}
  const result = await apiRequest<T>(path, {
    method: "POST",
    body,
    headers: { "Idempotency-Key": pending.key },
  });
  try {
    sessionStorage.removeItem(storageKey);
  } catch {}
  pendingCreates.delete(path);
  return result;
}
