import { expect, it } from "vitest";
import { hasSessionCookie } from "../worker/lib/session";

const asked = (cookie?: string) => hasSessionCookie(new Request("https://fit.test/", { headers: cookie ? { cookie } : {} }));

it("tells someone with a session from everyone else", () => {
  expect(asked("__Host-fit_session=abc")).toBe(true);
  expect(asked("other=1; fit_session=abc")).toBe(true);
  expect(asked()).toBe(false);
  expect(asked("__Host-fit_session=")).toBe(false);
  expect(asked("not_fit_session=abc")).toBe(false);
  expect(asked("other=fit_session=abc")).toBe(false);
});
