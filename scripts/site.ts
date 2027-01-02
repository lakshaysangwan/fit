import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { APP_NAME, OWNER_NAME, POLICY_DATE, REPLY_DAYS, SITE_ORIGIN, SOURCE_URL, SUPPORT_EMAIL } from "../shared/app.ts";
import { PUBLIC_PAGES } from "../shared/pages.ts";
import { fromRoot } from "./root.ts";

const part = (name: string) => readFileSync(fromRoot(`src/site/${name}.html`), "utf8");

const WORDS: Record<string, string> = {
  APP: APP_NAME,
  SITE: SITE_ORIGIN,
  OWNER: OWNER_NAME,
  EMAIL: SUPPORT_EMAIL,
  DAYS: String(REPLY_DAYS),
  DATE: POLICY_DATE,
  SOURCE: SOURCE_URL,
  APK: `${SOURCE_URL}/releases/latest/download/Fit.apk`,
};

/** Puts the shared parts and facts into a public page. A name that means nothing stops the build. */
export function fillPage(html: string): string {
  const whole = html.replace("{{HEADER}}", () => part("header")).replace("{{FOOTER}}", () => part("footer"));
  return whole.replace(/\{\{(\w+)\}\}/g, (_all, name: string) => {
    const word = WORDS[name];
    if (word === undefined) throw new Error(`No such word for the public pages: ${name}`);
    return word;
  });
}

/** What search engines read: the public pages, and nothing of the app itself. */
const sitemap = () =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["/", "/privacy", "/delete-account"].map((path) => `  <url><loc>${SITE_ORIGIN}${path}</loc></url>`).join("\n")}\n</urlset>\n`;

/** The pages anyone can read without the app (welcome.html and the others beside index.html). */
export function publicPages(): Plugin {
  return {
    name: "public-pages",
    transformIndexHtml: { order: "pre", handler: (html, { path }) => (Object.values(PUBLIC_PAGES).includes(path) ? fillPage(html) : html) },
    generateBundle() {
      if (this.environment.name !== "client") return;
      this.emitFile({ type: "asset", fileName: "share.jpg", source: readFileSync(fromRoot("src/site/share.jpg")) });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n` });
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap() });
    },
  };
}
