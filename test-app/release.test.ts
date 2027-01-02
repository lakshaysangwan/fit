import { describe, expect, it } from "vitest";
import { isNewer, parseVersion } from "@shared/version";
import { isCheckDue, offerOf, readRelease } from "@/lib/release";
import { readAppVersion, readOptions, requireHigher } from "../scripts/releasePlan";

describe("versions", () => {
  it("are compared as numbers", () => {
    expect(isNewer("2.0.10", "2.0.9")).toBe(true);
    expect(isNewer("v10.0.0", "9.9.9")).toBe(true);
    expect(isNewer("2.1.0", "2.0.9")).toBe(true);
    expect(isNewer("2.0.0", "2.0.0")).toBe(false);
    expect(isNewer("1.9.9", "2.0.0")).toBe(false);
  });
  it("are only three whole numbers", () => {
    expect(parseVersion("v2.0.1")).toEqual([2, 0, 1]);
    for (const text of ["2.0", "2.0.0-beta", "latest", "", "2.0.0.1", " 2.0.0"]) {
      expect(parseVersion(text)).toBeNull();
      expect(isNewer(text, "1.0.0")).toBe(false);
    }
  });
});

describe("the latest release on GitHub", () => {
  const answer = { tag_name: "v2.1.0", draft: false, prerelease: false, html_url: "https://example.com/", assets: [{ name: "Fit-2.1.0.apk" }, { name: "Fit.apk" }] };

  it("is read into a version and a download from GitHub, whatever address it names", () => {
    expect(readRelease(answer)).toEqual({ version: "2.1.0", url: "https://github.com/lakshaysangwan/fit/releases/download/v2.1.0/Fit.apk" });
  });
  it.each([
    ["a draft", { ...answer, draft: true }],
    ["a prerelease", { ...answer, prerelease: true }],
    ["an unusual version", { ...answer, tag_name: "v2.1.0-rc.1" }],
    ["a tag that is a path", { ...answer, tag_name: "../../../evil" }],
    ["a release without an app", { ...answer, assets: [{ name: "notes.txt" }, null] }],
    ["an error", { message: "API rate limit exceeded" }],
    ["nothing", null],
  ])("ignores %s", (_name, body) => expect(readRelease(body)).toBeNull());

  it("is looked up once an hour, also after the clock was set back", () => {
    const now = 10 * 3_600_000;
    expect(isCheckDue(0, now)).toBe(true);
    expect(isCheckDue(now - 3_599_999, now)).toBe(false);
    expect(isCheckDue(now - 3_600_000, now)).toBe(true);
    expect(isCheckDue(now + 1, now)).toBe(true);
  });
  it("is offered until it is installed or closed, and the next one is offered again", () => {
    const latest = readRelease(answer);
    expect(offerOf({ checkedAt: 0, latest, dismissed: null }, "2.0.0")).toBe(latest);
    expect(offerOf({ checkedAt: 0, latest, dismissed: null }, "2.1.0")).toBeNull();
    expect(offerOf({ checkedAt: 0, latest, dismissed: "2.1.0" }, "2.0.0")).toBeNull();
    expect(offerOf({ checkedAt: 0, latest, dismissed: "2.0.5" }, "2.0.0")).toBe(latest);
    expect(offerOf({ checkedAt: 0, latest: null, dismissed: null }, "2.0.0")).toBeNull();
  });
});

describe("the release command", () => {
  it("publishes only when it is told to, with notes for the app", () => {
    expect(readOptions([])).toEqual({ publish: false, web: true, android: true, allowDirty: false, notes: null });
    expect(readOptions(["--publish", "--notes", "a.md"])).toMatchObject({ publish: true, notes: "a.md" });
    expect(readOptions(["--web-only", "--publish"])).toMatchObject({ web: true, android: false });
    for (const args of [["--publish"], ["--publsh"], ["--notes"], ["--web-only", "--android-only"], ["--web-only", "--publish", "--allow-dirty"]]) expect(() => readOptions(args)).toThrow();
  });
  it("reads the version, and wants the name and the code to go up", () => {
    const last = readAppVersion("  versionCode 2\n  versionName '1.0.1'\n");
    expect(last).toEqual({ name: "1.0.1", code: 2 });
    expect(() => readAppVersion("versionCode 2\nversionName '1.0'")).toThrow();
    expect(() => requireHigher({ name: "2.0.0", code: 3 }, last)).not.toThrow();
    expect(() => requireHigher({ name: "2.0.0", code: 2 }, last)).toThrow();
    expect(() => requireHigher({ name: "1.0.1", code: 3 }, last)).toThrow();
  });
});
