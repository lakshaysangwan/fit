import type { CapacitorConfig } from "@capacitor/cli";
import { APP_NAME } from "./shared/app.ts";

const config: CapacitorConfig = {
  appId: "dev.lakshaysangwan.fit",
  appName: APP_NAME,
  webDir: "android/web",
  server: {
    // The screens still come from the app, but under the website's address, so password managers offer the login saved
    // for it. Android keeps the app's data by address: changing this again would leave everyone's data behind.
    hostname: "fit.lakshaysangwan.dev",
    androidScheme: "https",
  },
  plugins: {
    // The page leaves room for the bars itself (viewport-fit=cover in index.html).
    SystemBars: { initialViewportFitValueHint: "cover" },
    LocalNotifications: { smallIcon: "ic_rest", iconColor: "#0E6B45" },
  },
};
export default config;
