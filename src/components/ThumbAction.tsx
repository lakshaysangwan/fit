import useMediaQuery from "@mui/material/useMediaQuery";
import { createContext, useContext } from "react";

/**
 * A phone held upright, where the top of the page is out of reach for a thumb. In rem, because larger text needs more
 * room: on a short screen the button would take too much of what is left, so there it stays on its card.
 */
const UPRIGHT = "(max-width: 899.95px) and (min-height: 30rem)";

/** The place above the navigation. AppShell puts it there. */
export const ThumbSlot = createContext<HTMLElement | null>(null);

export const useIsUpright = (): boolean => useMediaQuery(UPRIGHT);

/** Where the main button of the page goes on a phone, through a portal. Null where it belongs on its card. */
export function useThumbSlot(): HTMLElement | null {
  const slot = useContext(ThumbSlot);
  return useIsUpright() ? slot : null;
}
