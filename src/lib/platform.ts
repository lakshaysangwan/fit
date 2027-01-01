import { native } from "@/lib/native";

/** iPadOS calls itself a Mac, but no Mac has a touch screen. */
export const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/** Running from the home screen rather than in a browser tab. */
export const isInstalled = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** A short buzz where the phone supports it (Android). A pattern is for something worth noticing across the room. */
export function buzz(pattern: number | number[] = 12): void {
  if (native) native.buzz(pattern);
  else navigator.vibrate?.(pattern);
}
