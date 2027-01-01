import type { ApiErrorBody, ErrorCode } from "@shared/schemas";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** The server could not be reached. */
export class OfflineError extends Error {
  constructor() {
    super("You're offline. Check your connection and try again.");
    this.name = "OfflineError";
  }
}

export async function api<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new OfflineError();
  }
  const data: unknown = await res.json().catch(() => null);
  if (res.ok && data !== null) return data as T;
  const error = data as ApiErrorBody | null;
  // No JSON means something in between answered (a captive portal or a proxy), not the app.
  if (!error?.code) throw new OfflineError();
  throw new ApiError(res.status, error.code, error.error, error.fields);
}
