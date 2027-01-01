import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Answer, Native } from "@/lib/native";

const request = vi.hoisted(() => vi.fn<Native["request"]>());
vi.mock("@/lib/native", () => ({ native: { request } }));
const { api, ApiError, OfflineError } = await import("@/lib/api");

const answer = (status: number, data: unknown) => request.mockResolvedValue({ status, data } satisfies Answer);

beforeEach(() => request.mockReset());

describe("requests from the Android app", () => {
  it("go out through the phone, as JSON", async () => {
    answer(200, { ok: true });
    await expect(api("POST", "/sync", { records: [], note: null })).resolves.toEqual({ ok: true });
    expect(request).toHaveBeenCalledWith("POST", "/api/sync", '{"records":[],"note":null}');
    await api("GET", "/auth/me");
    expect(request).toHaveBeenLastCalledWith("GET", "/api/auth/me", undefined);
  });
  it("pass on what the server refused", async () => {
    answer(401, { code: "unauthenticated", error: "Sign in to continue", fields: { email: "No" } });
    const error = await api("GET", "/sync").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: "unauthenticated", message: "Sign in to continue", fields: { email: "No" } });
  });
  it("count as offline without an answer, or with one that is not from the app", async () => {
    request.mockRejectedValue(new Error("Unable to resolve host"));
    await expect(api("GET", "/sync")).rejects.toBeInstanceOf(OfflineError);
    answer(200, null);
    await expect(api("GET", "/sync")).rejects.toBeInstanceOf(OfflineError);
    answer(502, null);
    await expect(api("GET", "/sync")).rejects.toBeInstanceOf(OfflineError);
  });
});
