// Serves the production build with a fresh local database, for the browser tests. Playwright starts and stops it.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, openSync, rmSync, writeFileSync } from "node:fs";
import { E2E_LOG, E2E_ORIGIN, E2E_PORT, E2E_STATE_DIR } from "../e2e/env.ts";
import { fromRoot, ROOT } from "./root.ts";

const runTool = fromRoot("scripts/run.ts");
function run(...args: string[]): void {
  const { status } = spawnSync(process.execPath, [runTool, ...args], { cwd: ROOT, stdio: "inherit" });
  if (status !== 0) process.exit(status ?? 1);
}

rmSync(fromRoot(E2E_STATE_DIR), { recursive: true, force: true });
run("vite", "build");
// Only for this local copy of the build; `wrangler deploy` never uploads .dev.vars.
writeFileSync(fromRoot("dist/fit/.dev.vars"), `ENVIRONMENT=development\nAPP_ORIGIN=${E2E_ORIGIN}\n`);
run("wrangler", "d1", "migrations", "apply", "fit", "--local", "--persist-to", E2E_STATE_DIR);

mkdirSync(fromRoot(".wrangler"), { recursive: true });
const log = openSync(fromRoot(E2E_LOG), "w");
const server = spawn(process.execPath, [fromRoot("node_modules/vite/bin/vite.js"), "preview", "--port", String(E2E_PORT), "--strictPort", "--host", "localhost"], {
  cwd: ROOT,
  stdio: ["ignore", log, log],
  env: { ...process.env, FIT_PERSIST_DIR: E2E_STATE_DIR },
});
const stop = () => server.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);
server.on("exit", (code) => process.exit(code ?? 0));
