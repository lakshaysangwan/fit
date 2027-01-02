import manifest from "../android/app/src/main/AndroidManifest.xml?raw";
import { describe, expect, it } from "vitest";
import { opensLinks } from "@/lib/installedApp";
import { pageOfLink, pageToOpen } from "@/lib/links";

const SITE = "https://fit.lakshaysangwan.dev";

describe("a link that opens the app", () => {
  it.each(["/verify#abc_-123", "/reset#abc", "/week", "/week/start?goal=weights", "/history/some-id", "/progress/Barbell_Squat", "/settings", "/routines/new", "/login"])("leads to the same page: %s", (page) => {
    expect(pageOfLink(SITE + page)).toBe(page);
  });
  it("to the sign-in page only brings the app to the front", () => {
    expect([pageToOpen(`${SITE}/login`), pageToOpen(`${SITE}/week`), pageToOpen(SITE)]).toEqual([null, "/week", null]);
  });

  it.each([
    "",
    "not a link",
    "javascript:alert(1)",
    "intent://fit.lakshaysangwan.dev/verify#Intent;end",
    "file:///data/data/dev.lakshaysangwan.fit/x",
    "http://fit.lakshaysangwan.dev/verify#abc",
    "https://fit.lakshaysangwan.dev.evil.com/verify#abc",
    "https://evil.com/verify#abc",
    "https://evil.com/https://fit.lakshaysangwan.dev/verify",
    "https://evil.com#@fit.lakshaysangwan.dev/verify",
    "https://fit.lakshaysangwan.dev@evil.com/verify",
    "https://evil.com@fit.lakshaysangwan.dev/verify",
    "https://fit.lakshaysangwan.dev:8443/verify",
    "https://www.fit.lakshaysangwan.dev/verify",
    SITE,
    `${SITE}/`,
    `${SITE}/?a=1`,
    `${SITE}/welcome`,
    `${SITE}/privacy`,
    `${SITE}/delete-account`,
    `${SITE}//evil.com/verify`,
    `${SITE}/\\evil.com`,
    `${SITE}/api/auth/me`,
    `${SITE}/week/../api/sync`,
    `${SITE}/.well-known/assetlinks.json`,
    `${SITE}/sw.js`,
    `${SITE}/verify/more`,
    `${SITE}/weekend`,
  ])("is ignored: %s", (link) => expect(pageOfLink(link)).toBeNull());

  it("is on Android's list exactly when it is on this one", () => {
    const exact = [...manifest.matchAll(/android:path="([^"]*)"/g)].map((match) => match[1]!);
    const starts = [...manifest.matchAll(/android:pathPrefix="([^"]*)"/g)].map((match) => match[1]!);
    expect(exact.length + starts.length).toBeGreaterThan(10);
    for (const path of [...exact, ...starts.map((start) => `${start}x`)]) expect(pageOfLink(SITE + path), path).not.toBeNull();
    const isListed = (path: string) => exact.includes(path) || starts.some((start) => path.startsWith(start));
    for (const path of ["/week", "/week/start", "/history/a", "/progress/a", "/routines/a", "/workout", "/settings", "/login", "/signup", "/check-email", "/forgot", "/verify", "/reset"]) expect(isListed(path), path).toBe(true);
    for (const path of ["", "/", "/welcome", "/privacy", "/delete-account", "/api/sync", "/.well-known/assetlinks.json", "/sw.js", "/assets/a.js"]) expect(isListed(path), path).toBe(false);
  });
});

describe("the website opens the app", () => {
  const app = { platform: "play", id: "dev.lakshaysangwan.fit", version: "2.1.0" };
  it("only when it is Fit, and new enough to take links", () => {
    expect(opensLinks([app])).toBe(true);
    expect(opensLinks([])).toBe(false);
    expect(opensLinks([{ ...app, version: "2.0.1" }])).toBe(false);
    expect(opensLinks([{ ...app, version: undefined }])).toBe(false);
    expect(opensLinks([{ ...app, id: "com.example" }])).toBe(false);
    expect(opensLinks([{ ...app, platform: "webapp" }])).toBe(false);
  });
});
