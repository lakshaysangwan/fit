import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { fromRoot, ROOT } from "./scripts/root.ts";

const alias = { "@": fromRoot("./src"), "@shared": fromRoot("./shared") };
const migrations = await readD1Migrations(fromRoot("./migrations"));

export default defineConfig({
  root: ROOT,
  test: {
    silent: "passed-only",
    projects: [
      {
        // The real API inside workerd, with a local D1 and the real rate limiters.
        root: ROOT,
        resolve: { alias },
        plugins: [
          cloudflareTest({
            wrangler: { configPath: "./wrangler.jsonc" },
            miniflare: {
              bindings: {
                TEST_MIGRATIONS: migrations,
                ENVIRONMENT: "test",
                APP_ORIGIN: "https://fit.test",
                RESEND_API_KEY: "test-key",
                SIGNUP_CODE: "letmein",
              },
            },
          }),
        ],
        test: { name: "workers", include: ["test/**/*.test.ts"], setupFiles: ["./test/setup.ts"] },
      },
      {
        root: ROOT,
        resolve: { alias },
        test: { name: "unit", include: ["test-app/**/*.test.ts"], environment: "node" },
      },
    ],
  },
});
