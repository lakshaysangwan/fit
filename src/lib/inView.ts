import { useEffect, type RefObject } from "react";

/** Kept free around the current row, in px: above it for the name of its exercise, below it for the edge of the panel. */
const ABOVE = 72;
const BELOW = 12;

function bringIntoView(list: HTMLElement, isSmooth: boolean): void {
  const row = list.querySelector("[aria-current]")?.getBoundingClientRect();
  if (!row) return;
  const area = list.getBoundingClientRect();
  const hiddenAbove = row.top - ABOVE - area.top;
  const hiddenBelow = row.bottom + BELOW - area.bottom;
  // In a very low list the row itself matters more than the name above it.
  const by = hiddenAbove < 0 ? hiddenAbove : hiddenBelow > 0 ? Math.max(Math.min(hiddenBelow, hiddenAbove), row.bottom - area.bottom) : 0;
  const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (by) list.scrollBy({ top: by, behavior: isSmooth && !isCalm ? "smooth" : "auto" });
}

/** Scrolls a list to its current row, when that changes and when the list gets smaller, as it does when a keyboard opens. */
export function useCurrentInView(list: RefObject<HTMLElement | null>, current: string | null): void {
  useEffect(() => {
    const element = list.current!;
    bringIntoView(element, true);
    let height = element.clientHeight;
    const observer = new ResizeObserver(() => {
      if (element.clientHeight === height) return;
      height = element.clientHeight;
      bringIntoView(element, false);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [list, current]);
}
