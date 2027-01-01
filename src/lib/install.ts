import { useSyncExternalStore } from "react";
import { isInstalled } from "./platform";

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
