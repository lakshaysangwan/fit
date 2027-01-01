import BackIcon from "@mui/icons-material/ArrowBackRounded";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useContext, useId, type ReactNode } from "react";
import { Link } from "react-router";
import { useBackLink, useTitle } from "@/lib/hooks";
import { WIDE } from "@/theme";
import { PANE_GAP, PaneContext } from "./ListDetail";
import { PlateBars } from "./PlateBars";

const NOTHING_YET = ["todo", "todo", "todo", "todo", "todo"] as const;

interface Props {
  title: string;
  subtitle?: ReactNode;
  /** Where the back arrow goes when the page was opened directly; otherwise it goes one step back. Left out on the main tabs. */
  back?: string;
  action?: ReactNode;
  /** Ignored side by side in a `ListDetail`, where a page fills its column. */
  maxWidth?: number;
  children: ReactNode;
}

/**
 * The frame of a screen. Cards placed straight into it are 12px apart; put a `Section` around what belongs together.
 * AppShell moves the focus to the title, so that a screen reader announces the new page.
 */
export function Page({ title, subtitle, back, action, maxWidth = 720, children }: Props) {
  const pane = useContext(PaneContext);
  // With its detail open, the list is no longer what the page is about: the detail has the h1 and names the tab.
  const isSecondary = pane === "listBesideDetail";
  useTitle(isSecondary ? null : title);
  return (
    <Box sx={{ width: "100%", maxWidth: pane ? { xs: maxWidth, [WIDE]: "none" } : maxWidth, mx: "auto", px: { xs: 2, [WIDE]: pane ? `${PANE_GAP / 2}px` : 3 }, pt: { xs: 2, [WIDE]: 3.5 }, pb: 4 }}>
      <Box component="header" sx={{ display: "flex", alignItems: "flex-start", gap: 1, minHeight: 56, mb: { xs: 2, [WIDE]: 2.5 } }}>
        {back && <BackArrow fallback={back} isHiddenOnWide={pane === "detail"} />}
        {/* The padding puts the first line of the title level with the 48px buttons beside it. */}
        <Box sx={{ flex: 1, minWidth: 0, pt: 0.75 }}>
          <Typography variant="h1" component={isSecondary ? "h2" : "h1"} sx={{ overflowWrap: "anywhere" }}>
            {title}
          </Typography>
          {subtitle && <Typography variant="body2" sx={{ mt: 0.5, color: "text.secondary" }}>{subtitle}</Typography>}
        </Box>
        {action}
      </Box>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "minmax(0, 1fr)" }}>{children}</Box>
    </Box>
  );
}

function BackArrow({ fallback, isHiddenOnWide }: { fallback: string; isHiddenOnWide: boolean }) {
  return (
    <IconButton component={Link} {...useBackLink(fallback)} aria-label="Back" sx={{ ml: -1.5, display: isHiddenOnWide ? { [WIDE]: "none" } : undefined }}>
      <BackIcon />
    </IconButton>
  );
}

/** A friendly blank page that says what will be here and how to get it. */
export function EmptyState({ title, action, children }: { title: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <Box sx={{ display: "grid", justifyItems: "center", gap: 1, py: 8, px: 3, textAlign: "center", color: "text.secondary" }}>
      <PlateBars bars={NOTHING_YET} />
      <Typography variant="h2" sx={{ mt: 1, color: "text.primary" }}>
        {title}
      </Typography>
      {children}
      {action && <Box sx={{ mt: 2 }}>{action}</Box>}
    </Box>
  );
}

/** The label of what follows it straight inside a `Page`. The margins make 24px above and 8px below out of the page's 12px gap. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return <Label sx={{ mt: 1.5, mb: -0.5 }}>{children}</Label>;
}

/** A labelled part of a page, such as a `Group` or a few cards. Works anywhere, not only straight inside a `Page`. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <Box component="section" aria-labelledby={id} sx={{ "&:not(:first-child)": { mt: 1.5 } }}>
      <Label id={id} sx={{ mb: 1 }}>
        {title}
      </Label>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "minmax(0, 1fr)" }}>{children}</Box>
    </Box>
  );
}

function Label({ id, sx, children }: { id?: string; sx: { mt?: number; mb: number }; children: ReactNode }) {
  return (
    <Typography id={id} variant="body2" component="h2" sx={{ ...sx, fontWeight: 600, lineHeight: 1.4, color: "text.secondary" }}>
      {children}
    </Typography>
  );
}
