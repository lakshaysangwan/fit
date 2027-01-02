import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, isAbsolute, join } from "node:path";
import type { Plugin } from "vite";
import { fromRoot } from "./root.ts";

interface Notice {
  name: string;
  version?: string;
  licence: string;
  text: string;
}

const read = (path: string) => readFileSync(path, "utf8").trimEnd();
const requireFromRoot = createRequire(fromRoot("package.json"));
const WORKBOX_RUNTIME = ["workbox-precaching", "workbox-routing"];
const CAPACITOR_NATIVE = ["android", "app", "filesystem", "haptics", "local-notifications", "share"];

function manifestOf(moduleId: string): string | undefined {
  const path = moduleId.split("?")[0]!;
  if (!isAbsolute(path) || !path.split(/[\\/]/).includes("node_modules")) return undefined;
  for (let folder = dirname(path); basename(folder) !== "node_modules"; folder = dirname(folder)) {
    if (folder === dirname(folder)) break;
    const manifest = join(folder, "package.json");
    if (existsSync(manifest)) {
      const { name, version } = JSON.parse(read(manifest)) as Partial<Notice>;
      if (name && version) return manifest;
    }
  }
  return undefined;
}

function readNotice(manifest: string): Notice {
  const { name, version, license } = JSON.parse(read(manifest)) as { name: string; version: string; license: string };
  const folder = dirname(manifest);
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((file) => file.isFile() && /^(?:licen[cs]es?|copying|notice|copyright)(?:[._-].*)?$/i.test(file.name))
    .map(({ name }) => name).sort();
  const archived = fromRoot(`docs/licences/${name.replaceAll("/", "-")}-${version}.txt`);
  const texts = files.map((file) => read(join(folder, file)));
  if (!texts.length && existsSync(archived)) texts.push(read(archived));
  if (!texts.length) throw new Error(`No licence notice was installed for ${name} ${version}`);
  return { name, version, licence: license, text: texts.join("\n\n") };
}

/** Workbox builds the service worker separately from Vite's application chunks. */
function collectWorkbox(manifest: string, manifests: Set<string>): void {
  if (manifests.has(manifest)) return;
  manifests.add(manifest);
  const { dependencies } = JSON.parse(read(manifest)) as { dependencies?: Record<string, string> };
  const resolve = createRequire(manifest);
  for (const name of Object.keys(dependencies ?? {})) collectWorkbox(resolve.resolve(`${name}/package.json`), manifests);
}

export function licences(platform: "website" | "android"): Plugin {
  const manifests = new Set<string>();
  return {
    name: "fit-licences",
    sharedDuringBuild: true,
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== "chunk") continue;
        for (const [id, rendered] of Object.entries(item.modules)) {
          if (!rendered.renderedLength) continue;
          const manifest = manifestOf(id);
          if (manifest) manifests.add(manifest);
        }
      }
      if (this.environment.name !== "client") return;
      if (platform === "website") {
        const requireWorkbox = createRequire(requireFromRoot.resolve("workbox-build/package.json"));
        for (const name of WORKBOX_RUNTIME) collectWorkbox(requireWorkbox.resolve(`${name}/package.json`), manifests);
      } else {
        for (const name of CAPACITOR_NATIVE) manifests.add(fromRoot(`node_modules/@capacitor/${name}/package.json`));
      }
      const packages = [...manifests].map(readNotice).sort((a, b) => a.name.localeCompare(b.name));
      const notices = [{ name: "Fit", licence: "AGPL-3.0-or-later", text: read(fromRoot("LICENSE")) }, ...packages];
      this.emitFile({ type: "asset", fileName: "fit-licences.js", source: `export default ${JSON.stringify(notices)};\n` });
    },
  };
}
