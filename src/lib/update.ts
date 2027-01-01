import { useRegisterSW } from "virtual:pwa-register/react";

export interface Update {
  text: string;
  button: string;
  /** Where the button leads, when that is a page. */
  href?: string;
  onClick?(): void;
  dismiss?(): void;
}

/** What asking for a new version by hand found out. */
export type CheckResult = "newer" | "newest" | "failed";
/** Only in the Android app. The website finds its own new versions. */
export const checkForUpdate = null as (() => Promise<CheckResult>) | null;

const CHECK_EVERY_MS = 3_600_000;

/** A new version that is ready, or null. vite.android.config.ts puts update.android.ts in the place of this file. */
export function useUpdate(): Update | null {
  const {
    needRefresh: [isReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, registration) => {
      if (registration) window.setInterval(() => void registration.update().catch(() => undefined), CHECK_EVERY_MS);
    },
  });
  return isReady ? { text: "A new version is ready", button: "Update", onClick: () => void updateServiceWorker(true) } : null;
}
