import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { RAIL_EXPANDED, RAIL_WIDTH, WIDE } from "@/theme";

interface Options {
  /** For an Undo that makes no sense on another page. Other ones stay until their time is up. */
  onlyHere?: boolean;
}
interface Notice extends Options {
  shownAt: number;
  message: string;
  undo?: () => void;
  isOpen: boolean;
}
type Notify = (message: string, undo?: () => void, options?: Options) => void;

interface NotifyValue {
  notify: Notify;
  /** Tells the message that another page is on screen now. */
  pageChanged(): void;
  clear(): void;
}

const NotifyContext = createContext<NotifyValue | null>(null);
const SHOW_MS = 4_000;
/** Undo gets longer, because it takes a moment to notice a mistake. */
const SHOW_UNDO_MS = 8_000;
/** A message this new comes from the same tap as the change of page, so it is about what just happened. */
const SAME_TAP_MS = 500;
const HEADER_GAP = 8;

const closed = (notice: Notice | null) => notice && { ...notice, isOpen: false };
const staysAfterLeaving = ({ shownAt, undo, onlyHere }: Notice) => Date.now() - shownAt < SAME_TAP_MS || (!!undo && !onlyHere);

/** Where the header of the page on screen ends, in px, when that page is scrolled to the top. */
function headerEnd(): number {
  const header = [...document.querySelectorAll<HTMLElement>("main header")].find((el) => el.offsetParent !== null);
  return header ? header.getBoundingClientRect().bottom + header.closest("main")!.scrollTop : 0;
}

/**
 * One short message at a time, with Undo when something was removed. On a phone it hangs just below the page's header,
 * clear of the buttons there and of the log button at the bottom. On a wide screen it is in the bottom left corner.
 */
export function NotifyProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [top, setTop] = useState(0);
  const value = useMemo<NotifyValue>(
    () => ({
      notify: (message, undo, options) => {
        setTop(headerEnd());
        setNotice({ ...options, shownAt: Date.now(), message, undo, isOpen: true });
      },
      pageChanged: () => {
        setTop(headerEnd());
        setNotice((current) => (current && staysAfterLeaving(current) ? current : closed(current)));
      },
      clear: () => setNotice(closed),
    }),
    [],
  );
  const close = useCallback(() => setNotice(closed), []);
  const undo = () => {
    notice?.undo?.();
    close();
  };
  return (
    <NotifyContext value={value}>
      {children}
      {/* Always there, because a screen reader only announces what appears inside a region it already knows. */}
      <Box role="status">
        <Snackbar
          key={notice?.shownAt}
          open={notice?.isOpen ?? false}
          autoHideDuration={notice?.undo ? SHOW_UNDO_MS : SHOW_MS}
          onClose={(_, reason) => reason !== "clickaway" && close()}
          message={notice?.message}
          action={
            notice?.undo && (
              <Button color="inherit" onClick={undo}>
                Undo
              </Button>
            )
          }
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          // The content is an "alert" by default, which would interrupt whatever is being read.
          slotProps={{ content: { role: "presentation" } }}
          sx={{
            // Under dialogs: a message is about the page, and would cover the top of a full-screen one.
            zIndex: "appBar",
            top: { xs: `calc(max(env(safe-area-inset-top), ${top}px) + ${HEADER_GAP}px)`, [WIDE]: "auto" },
            bottom: { [WIDE]: 24 },
            left: { xs: 16, sm: "50%", [WIDE]: 96 + 16 },
            [RAIL_EXPANDED]: { left: RAIL_WIDTH + 16 },
            right: { xs: 16, sm: "auto" },
            transform: { [WIDE]: "none" },
          }}
        />
      </Box>
    </NotifyContext>
  );
}

export function useNotifyContext(): NotifyValue {
  const value = useContext(NotifyContext);
  if (!value) throw new Error("useNotify needs NotifyProvider");
  return value;
}

export const useNotify = (): Notify => useNotifyContext().notify;
