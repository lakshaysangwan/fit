import type { ApiErrorBody, ErrorCode } from "@shared/schemas";
import { native, type Answer } from "@/lib/native";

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

async function request(method: "GET" | "POST", path: string, body?: string): Promise<Answer> {
  const res = await fetch(path, { method, headers: body === undefined ? {} : { "content-type": "application/json" }, body });
  return { status: res.status, data: await res.json().catch(() => null) };
}

export async function api<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const send = native?.request ?? request;
  const { status, data } = await send(method, `/api${path}`, body === undefined ? undefined : JSON.stringify(body)).catch(() => {
    throw new OfflineError();
  });
  if (status >= 200 && status < 300 && data !== null) return data as T;
  const error = data as ApiErrorBody | null;
  // No JSON means something in between answered (a captive portal or a proxy), not the app.
  if (!error?.code) throw new OfflineError();
  throw new ApiError(status, error.code, error.error, error.fields);
}
