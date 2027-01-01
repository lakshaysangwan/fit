import { useEffect, useSyncExternalStore } from "react";

/** In rem, because larger text needs more room. Below this there is no room for the − and + buttons: a phone with its keyboard open, or one on its side. */
const SHORT_REM = 35;
/** Below this a keyboard is open on a small phone, and only what is needed to type a number and log it stays. */
const TINY_PX = 440;
/** Browser bars come and go by less than this. A keyboard is always taller. */
const KEYBOARD_MIN_PX = 120;

const layoutHeight = () => document.documentElement.clientHeight;
/** Zooming in also shows less of the page, but that is not a shorter screen. */
const visibleHeight = () => (window.visualViewport ? Math.round(window.visualViewport.height * window.visualViewport.scale) : layoutHeight());

function subscribe(onChange: () => void): () => void {
  const targets = [window, window.visualViewport];
  for (const target of targets) target?.addEventListener("resize", onChange);
  return () => {
    for (const target of targets) target?.removeEventListener("resize", onChange);
  };
}

const rootFontSize = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

export interface VisibleArea {
  /** The height left above the keyboard, on phones where the page does not shrink by itself. Null everywhere else. */
  aboveKeyboard: number | null;
  space: "full" | "short" | "tiny";
}

/** How much of the screen can be seen. Android makes the page shorter for the keyboard; iPhones slide it behind the keyboard. */
export function useVisibleArea(): VisibleArea {
  const visible = useSyncExternalStore(subscribe, visibleHeight);
  const isCovered = layoutHeight() - visible > KEYBOARD_MIN_PX;
  useEffect(() => {
    // An iPhone has already moved the page up to show the field. Everything fits now, so it can go back.
    if (isCovered) window.scrollTo(0, 0);
  }, [isCovered, visible]);
  const isShort = visible < SHORT_REM * rootFontSize();
  return { aboveKeyboard: isCovered ? visible : null, space: visible < TINY_PX ? "tiny" : isShort ? "short" : "full" };
}

/** Side by side on wide screens, and on a phone that lies on its side. */
export const SIDE_BY_SIDE = "@media (min-width: 900px), (min-width: 600px) and (max-height: 500px)";

/** Where a mouse is used there is a real keyboard too, so putting the cursor in a field does not cover half the screen. */
export const hasKeyboard = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
