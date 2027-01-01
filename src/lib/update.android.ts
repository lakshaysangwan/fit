import { useEffect, useState, useSyncExternalStore } from "react";
import { getJson, native } from "./native.android";
import { isCheckDue, offerOf, readRelease, type ReleaseMemory } from "./release";
import type { CheckResult, Update } from "./update";

/** Set in vite.android.config.ts. */
declare const __RELEASE_URL__: string;
const KEY = "fit.update";
const NOTHING: ReleaseMemory = { checkedAt: 0, latest: null, dismissed: null };

function remember(): ReleaseMemory {
  try {
    return { ...NOTHING, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<ReleaseMemory>) };
  } catch {
    return NOTHING;
  }
}

let memory = remember();
const listeners = new Set<() => void>();
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function keep(next: ReleaseMemory): void {
  memory = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

/** Asks GitHub for the latest release, and rejects without a connection. Then it tries again the next time the app opens. */
async function ask(): Promise<boolean> {
  const { status, data } = await getJson(__RELEASE_URL__);
  const isAnswered = status === 200;
  // Anything else, such as too many requests, waits as long as an answer would.
  keep({ ...memory, checkedAt: Date.now(), latest: isAnswered ? readRelease(data) : memory.latest });
  return isAnswered;
}

/** For the button in Settings. Someone who asks also wants to hear about a version whose notice was closed. */
export const checkForUpdate = async (): Promise<CheckResult> => {
  try {
    if (!(await ask())) return "failed";
    keep({ ...memory, dismissed: null });
    return offerOf(memory, await native.version()) ? "newer" : "newest";
  } catch {
    return "failed";
  }
};

/** Tells about a newer APK. Downloading and installing it stay with the person. */
export function useUpdate(): Update | null {
  const known = useSyncExternalStore(subscribe, () => memory);
  const [installed, setInstalled] = useState<string>();
  useEffect(() => {
    const onOpen = () => {
      if (document.visibilityState === "visible" && isCheckDue(memory.checkedAt, Date.now())) void ask().catch(() => undefined);
    };
    void native.version().then(setInstalled, () => undefined);
    onOpen();
    document.addEventListener("visibilitychange", onOpen);
    return () => document.removeEventListener("visibilitychange", onOpen);
  }, []);
  const offer = installed ? offerOf(known, installed) : null;
  return offer && { text: "A new version is available", button: "Download", href: offer.url, dismiss: () => keep({ ...memory, dismissed: offer.version }) };
}
