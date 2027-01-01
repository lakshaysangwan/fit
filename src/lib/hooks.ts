import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { APP_NAME } from "@shared/app";

const SHEET_PARAM = "sheet";

/** The names of the open sheets, the top one last. */
const sheetsIn = (search: string) => new URLSearchParams(search).getAll(SHEET_PARAM);
function withSheets(search: string, names: string[]): string {
  const params = new URLSearchParams(search);
  params.delete(SHEET_PARAM);
  names.forEach((name) => params.append(SHEET_PARAM, name));
  return `?${params}`;
}

/** What the router keeps with each step of the history: its place, and the state given to `navigate`. */
const historyStep = () => window.history.state as { idx?: number; usr?: { sheets?: number } | null } | null;
/** How many sheets were opened by a step forward, and can be closed by a step back. None after opening a link to a sheet. */
const pushedSheets = () => historyStep()?.usr?.sheets ?? 0;

/** The browser answers a step back within a few frames. Without an answer, later sheets must still open. */
const STEP_BACK_MAX_MS = 1_000;
function stepBack(go: () => void): Promise<void> {
  return new Promise((resolve) => {
    window.addEventListener("popstate", () => resolve(), { once: true });
    window.setTimeout(resolve, STEP_BACK_MAX_MS);
    go();
  });
}

/**
 * Opening and closing change the browser's history, and a step back takes a moment. So they happen one after the other,
 * even when a menu item closes its menu and opens a sheet in the same tap.
 */
let lastStep: Promise<unknown> = Promise.resolve();
const inTurn = (step: () => Promise<void>) => void (lastStep = lastStep.then(step).catch(console.error));

/**
 * A dialog or sheet that lives in the address, so the phone's back button or back swipe closes it instead of leaving
 * the page. Sheets can be opened on top of each other; back closes the top one first. To go from one to another, call
 * `hide()` on the first and `show()` on the second.
 */
export function useSheet(name: string): { open: boolean; show(): void; hide(): void } {
  const navigate = useNavigate();
  const isOpen = sheetsIn(useLocation().search).includes(name);
  // Both read the address itself, because the one from the last render is out of date while the browser steps back.
  const open = useCallback(async () => {
    const { search } = window.location;
    const names = sheetsIn(search);
    if (names.includes(name)) return;
    await navigate(withSheets(search, [...names, name]), { state: { ...historyStep()?.usr, sheets: pushedSheets() + 1 } });
  }, [name, navigate]);
  const close = useCallback(async () => {
    const { search } = window.location;
    const names = sheetsIn(search);
    const place = names.indexOf(name);
    if (place === -1) return;
    // Closing a sheet also closes what was opened from it.
    const steps = names.length - place;
    if (pushedSheets() >= steps) await stepBack(() => void navigate(-steps));
    else await navigate(withSheets(search, names.slice(0, place)), { replace: true, state: { ...historyStep()?.usr, sheets: 0 } });
  }, [name, navigate]);
  return { open: isOpen, show: useCallback(() => inTurn(open), [open]), hide: useCallback(() => inTurn(close), [close]) };
}

/** A menu that the back button closes, like a sheet. `name` must be unique on the page. */
export function useMenu(name: string) {
  const { open, show, hide } = useSheet(name);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // After a reload the address still has the menu, but there is no button left to attach it to.
  const isLost = open && !anchor;
  useEffect(() => {
    if (isLost) hide();
  }, [isLost, hide]);
  const showAt = (event: MouseEvent<HTMLElement>) => {
    setAnchor(event.currentTarget);
    show();
  };
  return { anchor, open: open && anchor !== null, show: showAt, hide };
}

/** False on the first page of this visit, where a step back would leave the app. */
const canGoBack = () => (historyStep()?.idx ?? 0) > 0;

/** One step back, like the phone's back button, or to `fallback` when this page was opened directly. */
export function useGoBack(fallback: string): () => void {
  const navigate = useNavigate();
  return useCallback(() => void (canGoBack() ? navigate(-1) : navigate(fallback, { replace: true })), [fallback, navigate]);
}

/** Props for a back arrow. It stays a real link, so it can still be opened in a new tab. */
export function useBackLink(fallback: string): { to: string; onClick(event: MouseEvent): void } {
  const goBack = useGoBack(fallback);
  const onClick = (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    goBack();
  };
  return { to: fallback, onClick };
}

/** The current time, refreshed every `everyMs` while the component is on screen. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, everyMs);
    // Phones pause timers in the background, so catch up at once on return.
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [everyMs]);
  return now;
}

/** Keeps the screen on during a workout, so nobody unlocks a phone with chalky hands between sets. */
export function useWakeLock(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      // Refused on low battery; the workout works the same without it.
      const next = await navigator.wakeLock?.request("screen").catch(() => undefined);
      if (stopped) void next?.release();
      else lock = next;
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);
}

/** Names the browser tab. Null leaves it to another page on the screen. */
export function useTitle(title: string | null): void {
  useEffect(() => {
    if (title !== null) document.title = `${title} · ${APP_NAME}`;
  }, [title]);
}
