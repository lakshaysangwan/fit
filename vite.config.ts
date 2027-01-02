import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { fromRoot, ROOT } from "./scripts/root.ts";
import { licences } from "./scripts/licences.ts";
import { publicPages } from "./scripts/site.ts";
import { APP_NAME } from "./shared/app.ts";

// The browser tests keep their local database in a folder of their own.
const persistDir = process.env.FIT_PERSIST_DIR;

export default defineConfig({
  root: ROOT,
  resolve: { dedupe: ["react", "react-dom"], alias: { "@": fromRoot("src"), "@shared": fromRoot("shared") } },
  environments: { client: { build: { rolldownOptions: { input: ["index.html", "welcome.html", "privacy.html", "delete-account.html"].map(fromRoot) } } } },
  plugins: [
    react(),
    publicPages(),
    licences("website"),
    cloudflare(persistDir ? { persistState: { path: persistDir } } : {}),
    VitePWA({
      // Ask first: reloading by itself could interrupt someone in the middle of a set.
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        id: "/",
        name: APP_NAME,
        short_name: APP_NAME,
        description: "Log your workouts and watch your progress.",
        display: "standalone",
        start_url: "/",
        scope: "/",
        // background.default from src/theme.ts.
        theme_color: "#F6F8F9",
        background_color: "#F6F8F9",
        categories: ["fitness", "health"],
        // Lets the website find out whether the Android app is installed (src/components/GetApp.tsx). "play" is the only name for Android.
        related_applications: [{ platform: "play", id: "dev.lakshaysangwan.fit", url: "https://github.com/lakshaysangwan/fit/releases/latest" }],
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Only the app itself is kept for offline use. API answers never enter this cache; data lives in IndexedDB.
        globPatterns: ["**/*.{js,css,html,svg,png,webp,webmanifest}"],
        // /privacy and the other public pages are found by their file name, before the fallback. Their pictures need a connection.
        globIgnores: ["assets/*-{light,dark}-*.webp"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
      },
    }),
  ],
});
