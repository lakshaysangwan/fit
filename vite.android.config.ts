import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { licences } from "./scripts/licences.ts";
import { fromRoot, ROOT } from "./scripts/root.ts";

const PRODUCTION = "https://fit.lakshaysangwan.dev";
const LATEST_RELEASE = "https://api.github.com/repos/lakshaysangwan/fit/releases/latest";

/** The security policy of public/_headers, for pages that come from the app itself. Requests go out natively, so the page needs none. */
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

/** The screens inside the Android app. `--mode debug` makes them talk to FIT_API_ORIGIN, and look for
 * updates at FIT_RELEASE_URL if that is set, for the debug app only. */
export default defineConfig(({ mode }) => {
  const isDebug = mode === "debug";
  const origin = isDebug ? process.env.FIT_API_ORIGIN : PRODUCTION;
  if (!origin) throw new Error("Set FIT_API_ORIGIN to the local server, for example http://127.0.0.1:4331");
  return {
    root: ROOT,
    resolve: {
      dedupe: ["react", "react-dom"],
      alias: [
        { find: "@/lib/native", replacement: fromRoot("src/lib/native.android.ts") },
        { find: "@/lib/update", replacement: fromRoot("src/lib/update.android.ts") },
        { find: "@shared", replacement: fromRoot("shared") },
        { find: "@", replacement: fromRoot("src") },
      ],
    },
    define: { __API_ORIGIN__: JSON.stringify(origin), __RELEASE_URL__: JSON.stringify((isDebug && process.env.FIT_RELEASE_URL) || LATEST_RELEASE) },
    build: { outDir: fromRoot(isDebug ? "android/web-debug/public" : "android/web"), emptyOutDir: true },
    plugins: [
      react(),
      licences("android"),
      {
        name: "security-policy",
        transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: POLICY }, injectTo: "head-prepend" }],
      },
    ],
  };
});
