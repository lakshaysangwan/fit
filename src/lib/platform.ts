/** iPadOS calls itself a Mac, but no Mac has a touch screen. */
export const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/** Running from the home screen rather than in a browser tab. */
export const isInstalled = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** A short buzz where the phone supports it (Android). */
export function buzz(pattern: number | number[] = 12): void {
  navigator.vibrate?.(pattern);
}
