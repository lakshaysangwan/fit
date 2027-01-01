// Draws the app icons from public/icon.svg. Run again after changing it: node scripts/make-icons.ts
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { fromRoot } from "./root.ts";

const svg = readFileSync(fromRoot("public/icon.svg"), "utf8");
/** Android cuts its own shape and iOS rounds the corners itself, so those icons need the colour right to the edge. */
const fullBleed = svg.replace(/ rx="116"/, "");
const ICONS = [
  { file: "icon-192.png", size: 192, art: svg },
  { file: "icon-512.png", size: 512, art: svg },
  { file: "icon-maskable-512.png", size: 512, art: fullBleed },
  { file: "apple-touch-icon.png", size: 180, art: fullBleed },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, art } of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${art}`);
  writeFileSync(fromRoot(`public/${file}`), await page.screenshot({ omitBackground: true }));
}
await browser.close();
console.log(`${ICONS.length} icons written`);
