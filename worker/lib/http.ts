import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { z } from "zod";
import type { ApiErrorBody, ErrorCode } from "@shared/schemas";

type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500 | 503;

const CODES: Record<ErrorStatus, ErrorCode> = {
  400: "validation",
  401: "unauthenticated",
  403: "forbidden",
  404: "not_found",
  409: "email_taken",
  413: "too_large",
  429: "rate_limited",
  500: "internal",
  503: "unavailable",
};

/** An exception whose response is the API's `{ error, code, fields? }` JSON. */
export function apiError(status: ErrorStatus, error: string, extra: Partial<ApiErrorBody> = {}): HTTPException {
  const body: ApiErrorBody = { error, code: CODES[status], ...extra };
  return new HTTPException(status, { message: error, res: Response.json(body, { status }) });
}

export function parseWith<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join(".")] ??= issue.message;
  throw apiError(400, Object.values(fields)[0] ?? "Check what you entered", { fields });
}

export async function readJson<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  const body: unknown = await c.req.json().catch(() => {
    throw apiError(400, "Send a JSON body");
  });
  return parseWith(schema, body);
}
