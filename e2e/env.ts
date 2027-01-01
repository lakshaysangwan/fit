/** Shared by playwright.config.ts, scripts/e2e-server.ts and the specs. */
export const E2E_PORT = Number(process.env.E2E_PORT) || 4329;
export const E2E_ORIGIN = `http://localhost:${E2E_PORT}`;
/** A local database for browser tests only. Emptied at the start of every run. */
export const E2E_STATE_DIR = ".wrangler/e2e";
/** The server's output. In development, emails are printed there instead of being sent. */
export const E2E_LOG = ".wrangler/e2e-server.log";
