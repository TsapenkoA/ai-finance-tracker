const baseUrl = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1"
).replace(/\/$/, "");

export class ApiError extends Error {
  readonly fields: { field: string; message: string }[];
  readonly code?: string;

  constructor(
    public readonly status: number,
    details?: {
      message?: string;
      code?: string;
      fields?: { field: string; message: string }[];
    },
  ) {
    super(details?.message || `Request failed (${status}). Please try again.`);
    this.fields = details?.fields ?? [];
    this.code = details?.code;
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "Could not connect. Please try again.";
}

function requireOnline() {
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    throw new ApiError(0, {
      message: "You’re offline. Nothing was saved. Reconnect and try again.",
    });
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  timeout = 10_000,
): Promise<T> {
  if (options.method && !["GET", "HEAD"].includes(options.method.toUpperCase()))
    requireOnline();
  const headers = new Headers(options.headers);
  if (options.method && !["GET", "HEAD"].includes(options.method.toUpperCase()))
    headers.set("X-Timezone-Offset", String(-new Date().getTimezoneOffset()));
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

export class RecoveredCreationError extends ApiError {
  constructor(public readonly transaction: unknown) {
    super(409, {
      message:
        "The earlier save succeeded. Review your changes before updating the saved transaction.",
    });
  }
}

export async function createOnce<T>(path: string, data: unknown): Promise<T> {
  requireOnline();
  const body = JSON.stringify(data);
  const storageKey = `fintrack-pending-create:${path}`;
  let pending = pendingCreates.get(path);
  try {
    pending ??= JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
  } catch {}
  if (
    !pending ||
    typeof pending.body !== "string" ||
    typeof pending.key !== "string"
  )
    pending = { body, key: crypto.randomUUID() };
  pendingCreates.set(path, pending);
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(pending));
  } catch {}
  function clear() {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
    pendingCreates.delete(path);
  }
  let result: T;
  try {
    result = await apiRequest<T>(path, {
      method: "POST",
      body: pending.body,
      headers: { "Idempotency-Key": pending.key },
    });
  } catch (error) {
    if (
      error instanceof ApiError &&
      [400, 401, 403, 404, 410, 422].includes(error.status)
    )
      clear();
    throw error;
  }
  clear();
  if (pending.body !== body) throw new RecoveredCreationError(result);
  return result;
}
