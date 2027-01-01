import { App } from "@capacitor/app";
import { CapacitorHttp, registerPlugin, type HttpOptions, type PluginListenerHandle } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Share } from "@capacitor/share";
import { pageOfLink } from "./links";
import type { Answer, Native as NativeApi } from "./native";
import { createRestAlert } from "./restAlert";

/** Set in vite.android.config.ts. */
declare const __API_ORIGIN__: string;
const CONNECT_TIMEOUT_MS = 10_000;
const READ_TIMEOUT_MS = 30_000;

/** android/app/src/main/java/dev/lakshaysangwan/fit/FitPlugin.java */
const Window = registerPlugin<{
  setTheme(theme: { isDark: boolean; color: string }): Promise<void>;
  ready(): Promise<void>;
  /** The link that opened the app, once. */
  takeLink(): Promise<{ url?: string }>;
  addListener(event: "link", listener: () => void): Promise<PluginListenerHandle>;
}>("Fit");

const ignore = () => undefined;

const REST_ID = 1;
const REST_CHANNEL = "rest";
const restNotification = { notifications: [{ id: REST_ID }] };

const restAlert = createRestAlert({
  now: () => Date.now(),
  async schedule(at) {
    if ((await LocalNotifications.checkPermissions()).display !== "granted") return false;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_ID,
          channelId: REST_CHANNEL,
          title: "Rest is over",
          body: "Time for your next set.",
          autoCancel: true,
          // Without the right to exact alarms, Android rings as close to this as it can.
          isExactNotification: true,
          schedule: { at: new Date(at), allowWhileIdle: true },
        },
      ],
    });
    return true;
  },
  async cancel() {
    await LocalNotifications.cancel(restNotification);
    await LocalNotifications.removeDeliveredNotificationsById({ ids: [REST_ID] });
  },
});

/** Asked at the first rest, when it is clear what it is for. Android remembers a refusal, and nobody is asked again. */
async function askToNotify(): Promise<void> {
  await LocalNotifications.createChannel({ id: REST_CHANNEL, name: "Rest timer", description: "Rings when a rest is over", importance: 4, visibility: 1, vibration: true });
  if ((await LocalNotifications.checkPermissions()).display === "prompt") await LocalNotifications.requestPermissions();
}
let asked: Promise<void> | undefined;

void App.addListener("appStateChange", ({ isActive }) => void restAlert.setAway(!isActive));
// The router keeps sheets and pages in the browser's history, so one step back closes or leaves the top one.
// It also counts the steps. Android's own count can lag behind after a quick second press.
void App.addListener("backButton", () => {
  const { idx = 0 } = (window.history.state ?? {}) as { idx?: number };
  if (idx > 0) window.history.back();
  else void App.minimizeApp();
});

/** public/theme.js sets the attribute, before the first paint and after every change. */
const root = document.documentElement;
const matchWindow = () => void Window.setTheme({ isDark: root.dataset.theme === "dark", color: root.dataset.theme === "dark" ? "#0E1515" : "#F6F8F9" }).catch(ignore);
matchWindow();
new MutationObserver(matchWindow).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
// Android resets the bars to its own mode when that changes, also when the app has a mode of its own.
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => window.setTimeout(matchWindow, 100));
requestAnimationFrame(() => requestAnimationFrame(() => void Window.ready().catch(ignore)));

async function answerTo(options: HttpOptions): Promise<Answer> {
  const { status, data } = (await CapacitorHttp.request({ ...options, connectTimeout: CONNECT_TIMEOUT_MS, readTimeout: READ_TIMEOUT_MS })) as Answer;
  // The plugin reads JSON by itself, and leaves anything else as text.
  return { status, data: typeof data === "object" ? data : null };
}

/** Public data from another site. Says nothing about the person or the phone. */
export const getJson = (url: string) => answerTo({ method: "GET", url, headers: { accept: "application/json", "user-agent": "Fit" } });

export const native: NativeApi = {
  async request(method, path, body) {
    // The server only takes changes that come from its own site, which a browser says by itself.
    const headers = { origin: __API_ORIGIN__, ...(body !== undefined && { "content-type": "application/json" }) };
    return answerTo({ method, url: __API_ORIGIN__ + path, headers, data: body });
  },
  buzz(pattern) {
    const buzzing = Array.isArray(pattern) ? Haptics.vibrate({ duration: pattern.reduce((total, ms) => total + ms, 0) }) : Haptics.impact({ style: ImpactStyle.Light });
    void buzzing.catch(ignore);
  },
  version: async () => (await App.getInfo()).version,
  async shareFile(name, text) {
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ files: [uri] }).catch((error: unknown) => {
      if (!/cancel/i.test(String(error))) throw error;
    });
  },
  onLink(open) {
    const take = async (isFirst: boolean) => {
      const { url } = await Window.takeLink();
      const page = url ? pageOfLink(url) : null;
      // The start page only brings the app to the front: whoever is in a workout stays there.
      if (page && new URL(page, location.origin).pathname !== "/") open(page, isFirst);
    };
    void Window.addListener("link", () => void take(false).catch(ignore));
    void take(true).catch(ignore);
  },
  setRestEnd(endsAt) {
    if (endsAt !== null) asked ??= askToNotify().catch(ignore);
    void restAlert.setEnd(endsAt);
  },
  isRestAlerted: restAlert.isAlerted,
};
