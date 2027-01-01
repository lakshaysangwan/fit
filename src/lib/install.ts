import { useSyncExternalStore } from "react";
import { native } from "@/lib/native";
import { isInstalled, isIos } from "./platform";

interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Chrome offers installation once, early, often before any screen is ready for it; kept here until someone asks.
let offer: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
function update(next: InstallPromptEvent | null): void {
  offer = next;
  listeners.forEach((listener) => listener());
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  update(event as InstallPromptEvent);
});
window.addEventListener("appinstalled", () => update(null));

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInstall(): { installed: boolean; install: (() => Promise<void>) | null } {
  const event = useSyncExternalStore(subscribe, () => offer);
  const install = async () => {
    await event?.prompt();
    update(null);
  };
  return { installed: isInstalled(), install: event ? install : null };
}

/** Settings only shows installation help on devices that can use it. */
export function useInstallHelp() {
  const { installed, install } = useInstall();
  if (native || installed) return null;
  if (install) return { text: "Opens full screen, and works without a connection.", install };
  if (isIos) return { text: "In Safari, tap Share, then Add to Home Screen. It opens full screen, and works without a connection.", install: null };
  return null;
}
