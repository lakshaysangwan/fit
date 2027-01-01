import { useLayoutEffect, useRef, type RefObject } from "react";
import { NavigationType, useLocation, useNavigationType } from "react-router";

const STORAGE_KEY = "fit.scroll";

/** How far each scrolling area was scrolled, for every step of this tab's history. */
const positions = new Map<string, number>(readStored());
function readStored(): [string, number][] {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]") as [string, number][];
  } catch {
    return [];
  }
}
// Phones drop pages in the background and load them again later, with their history intact.
window.addEventListener("pagehide", () => sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...positions])));

/**
 * Puts a scrolling area back where it was when someone goes back, and at the top on a new page. `page` says what the
 * area shows: while that stays the same, as for a list beside its detail, the area is left alone. Returns the ref for
 * the area.
 */
export function useScrollMemory<T extends HTMLElement>(name: string, page: string): RefObject<T | null> {
  const area = useRef<T>(null);
  const isReturning = useNavigationType() === NavigationType.Pop;
  const id = `${useLocation().key}/${name}`;
  useLayoutEffect(() => {
    area.current!.scrollTop = (isReturning && positions.get(id)) || 0;
    // Only a new page moves the area. Opening a sheet also changes the address, and must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  useLayoutEffect(() => {
    const element = area.current!;
    const save = () => void positions.set(id, element.scrollTop);
    save();
    element.addEventListener("scroll", save, { passive: true });
    return () => element.removeEventListener("scroll", save);
  }, [id]);
  return area;
}
