import manifest from "../android/app/src/main/AndroidManifest.xml?raw";
import plugin from "../android/app/src/main/java/dev/lakshaysangwan/fit/FitPlugin.java?raw";
import config from "../wrangler.jsonc?raw";
import deletion from "../delete-account.html?raw";
import privacy from "../privacy.html?raw";
import welcome from "../welcome.html?raw";
import { describe, expect, it } from "vitest";
import { OWNER_NAME, SITE_ORIGIN, SUPPORT_EMAIL } from "@shared/app";
import { DELETE_PATH, PRIVACY_PATH, PUBLIC_PAGES, WELCOME_PATH } from "@shared/pages";
import { pageOfLink } from "@/lib/links";
import { fillPage } from "../scripts/site";

describe("the public pages", () => {
  it("have every word filled in", () => {
    for (const page of [welcome, privacy, deletion]) expect(fillPage(page)).not.toMatch(/\{\{|\}\}/);
    expect(() => fillPage("{{OWNR}}")).toThrow("OWNR");
  });
  it("say who is responsible and how to reach them", () => {
    for (const page of [privacy, deletion]) {
      expect(fillPage(page)).toContain(OWNER_NAME);
      expect(fillPage(page)).toContain(`mailto:${SUPPORT_EMAIL}`);
    }
  });
  it("may be found by search engines", () => {
    for (const page of [welcome, privacy, deletion]) expect(page).not.toContain("noindex");
  });
  it("reach the Worker, which knows their files", () => {
    for (const path of ["/", ...Object.keys(PUBLIC_PAGES)]) expect(config).toContain(`"${path}"`);
  });
  it("open in the browser from the Android app, and never in the app", () => {
    for (const path of [PRIVACY_PATH, DELETE_PATH]) {
      expect(plugin).toContain(`"${path}".equals(url.getPath())`);
      expect(manifest).not.toContain(path);
      expect(pageOfLink(SITE_ORIGIN + path)).toBeNull();
    }
    expect(pageOfLink(SITE_ORIGIN + WELCOME_PATH)).toBeNull();
    expect(plugin).toContain(`"${new URL(SITE_ORIGIN).host}".equals(url.getHost())`);
  });
});
