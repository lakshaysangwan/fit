import Box from "@mui/material/Box";
import type { Theme } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { createContext, useLayoutEffect, type ReactNode } from "react";
import { Navigate, useLocation, useOutlet } from "react-router";
import { useScrollMemory } from "@/lib/scroll";
import { WIDE } from "@/theme";

/** Where a `Page` stands: a list on its own, a list with its detail open, or that detail. Null outside a `ListDetail`. */
export const PaneContext = createContext<"list" | "listBesideDetail" | "detail" | null>(null);

/** In px. Each pane has half the gap as its own padding, so that focus rings and scrollbars have room. */
const LIST_WIDTH = 360;
export const PANE_GAP = 24;
const MAX_WIDTH = 1600;

interface Props {
  list: ReactNode;
  /** Shown on a wide screen while nothing is open. Leave it out when the list is empty, so that the list gets all the room. */
  hint?: string;
  /** The path of the newest item. A wide screen opens it by itself, rather than leave most of the screen empty. */
  newest?: string;
}

/** On a phone, the list or the detail. On a wide screen, both side by side, each scrolling on its own. */
export function ListDetail({ list, hint, newest }: Props) {
  const detail = useOutlet();
  const { pathname } = useLocation();
  const isWide = useMediaQuery((theme: Theme) => theme.breakpoints.up(WIDE), { noSsr: true });
  const listPane = useScrollMemory<HTMLDivElement>("list", "list");
  const detailPane = useScrollMemory<HTMLDivElement>("detail", pathname);
  useLayoutEffect(() => showOpenRow(listPane.current!), [listPane, pathname]);

  const isSplit = !!(detail || newest || hint);
  return (
    <Box
      sx={{
        display: { [WIDE]: "grid" },
        gridTemplateColumns: { [WIDE]: isSplit ? `${LIST_WIDTH + PANE_GAP}px minmax(0, 1fr)` : "minmax(0, 1fr)" },
        height: { [WIDE]: "100%" },
        maxWidth: MAX_WIDTH,
        mx: "auto",
        px: { [WIDE]: 0.5 },
      }}
    >
      <Box ref={listPane} sx={{ display: { xs: detail ? "none" : "block", [WIDE]: "block" }, overflowY: { [WIDE]: "auto" } }}>
        <PaneContext value={detail ? "listBesideDetail" : "list"}>{list}</PaneContext>
      </Box>
      <Box ref={detailPane} sx={{ display: { xs: detail ? "block" : "none", [WIDE]: isSplit ? "block" : "none" }, overflowY: { [WIDE]: "auto" } }}>
        {detail ? <PaneContext value="detail">{detail}</PaneContext> : <Typography sx={{ display: "grid", placeItems: "center", height: "100%", color: "text.secondary" }}>{hint}</Typography>}
        {!detail && newest && isWide && <Navigate to={newest} replace state={{ openedByItself: true }} />}
      </Box>
    </Box>
  );
}

/** An item can be opened from elsewhere, with its row far down a long list. */
function showOpenRow(list: HTMLElement): void {
  const row = list.querySelector('[aria-current="page"]');
  if (!row) return;
  const { top, bottom } = row.getBoundingClientRect();
  const area = list.getBoundingClientRect();
  if (top < area.top || bottom > area.bottom) row.scrollIntoView({ block: "center" });
}
