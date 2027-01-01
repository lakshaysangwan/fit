// Runs a tool from node_modules with the working directory spelled the way Windows spells it (see scripts/root.ts).
// Usage: node scripts/run.ts <package> [args...], for example: node scripts/run.ts vitest run
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./root.ts";

const [name, ...args] = process.argv.slice(2);
if (!name) throw new Error("Say which tool to run");
const folder = join(ROOT, "node_modules", name);
const { bin } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as { bin: string | Record<string, string> };
// Some packages ship several programs (wrangler does), so prefer the one named like the package.
const file = typeof bin === "string" ? bin : (bin[name] ?? Object.values(bin)[0]!);
const child = spawn(process.execPath, [join(folder, file), ...args], { cwd: ROOT, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 1));
