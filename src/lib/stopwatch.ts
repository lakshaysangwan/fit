import { useEffect, useState } from "react";
import { remembered } from "./remembered";

/** A day: whoever comes back later than that forgot to stop it. */
const MAX_S = 86_400;
const REFRESH_MS = 200;

/** Which set is being timed. It remembers when it began instead of counting, so a locked phone does not slow it down. */
const running = remembered<{ key: string; startedAt: number } | null>("fit.stopwatch", null);

const secondsSince = (startedAt: number) => Math.min(MAX_S, Math.max(0, Math.floor((Date.now() - startedAt) / 1_000)));

export interface Stopwatch {
  /** Null while it is not running. */
  elapsedS: number | null;
  start(): void;
  /** Stops and gives the time. */
  stop(): number;
}

export function useStopwatch(key: string): Stopwatch {
  const current = running.use();
  const startedAt = current?.key === key ? current.startedAt : null;
  const [elapsedS, setElapsedS] = useState(() => (startedAt === null ? 0 : secondsSince(startedAt)));
  useEffect(() => {
    if (startedAt === null) return;
    const tick = () => setElapsedS(secondsSince(startedAt));
    const timer = window.setInterval(tick, REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [startedAt]);
  return {
    elapsedS: startedAt === null ? null : elapsedS,
    start() {
      setElapsedS(0);
      running.set({ key, startedAt: Date.now() });
    },
    stop() {
      running.set(null);
      return startedAt === null ? 0 : secondsSince(startedAt);
    },
  };
}
