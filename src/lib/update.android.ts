import { useEffect, useState } from "react";
import { getJson, native } from "./native.android";
import { isCheckDue, offerOf, readRelease, type ReleaseMemory } from "./release";
import type { Update } from "./update";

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

/** Asks GitHub for the latest release. Without a connection it tries again the next time the app opens. */
async function check(): Promise<ReleaseMemory | null> {
  const before = remember();
  if (!isCheckDue(before.checkedAt, Date.now())) return null;
  const { status, data } = await getJson(__RELEASE_URL__);
  // Anything else, such as too many requests, also waits a day.
  return { ...remember(), checkedAt: Date.now(), latest: status === 200 ? readRelease(data) : before.latest };
}

/** Tells about a newer APK. Downloading and installing it stay with the person. */
export function useUpdate(): Update | null {
  const [memory, setMemory] = useState(remember);
  const [installed, setInstalled] = useState<string>();
  const keep = (next: ReleaseMemory) => {
    localStorage.setItem(KEY, JSON.stringify(next));
    setMemory(next);
  };
  useEffect(() => {
    const onOpen = () => {
      if (document.visibilityState === "visible") void check().then((next) => next && keep(next), () => undefined);
    };
    void native.version().then(setInstalled, () => undefined);
    onOpen();
    document.addEventListener("visibilitychange", onOpen);
    return () => document.removeEventListener("visibilitychange", onOpen);
  }, []);
  const offer = installed ? offerOf(memory, installed) : null;
  return offer && { text: "A new version is available", button: "Download", href: offer.url, dismiss: () => keep({ ...remember(), dismissed: offer.version }) };
}
