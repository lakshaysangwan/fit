import type { CapacitorConfig } from "@capacitor/cli";
import { APP_NAME } from "./shared/app.ts";

const config: CapacitorConfig = {
  appId: "dev.lakshaysangwan.fit",
  appName: APP_NAME,
  webDir: "android/web",
  plugins: {
    // The page leaves room for the bars itself (viewport-fit=cover in index.html).
    SystemBars: { initialViewportFitValueHint: "cover" },
    LocalNotifications: { smallIcon: "ic_rest", iconColor: "#0E6B45" },
  },
};
export default config;
