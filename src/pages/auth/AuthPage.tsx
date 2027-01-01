import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useEffect, useRef, type ReactNode } from "react";
import { APP_NAME } from "@shared/app";
import { Figure } from "@/components/Figure";
import { PlateBars } from "@/components/PlateBars";
import { useTitle } from "@/lib/hooks";
import { WIDE } from "@/theme";

const GUTTER = "16px";

/** Everything outside the app itself: what the app is on one side, one thing to do on the other. */
export function AuthPage({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  useTitle(title);
  const heading = useRef<HTMLHeadingElement>(null);
  // These screens replace each other, which would leave a keyboard or screen reader with nothing in focus.
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [title]);
  return (
    <Box
      sx={{
        minHeight: "100dvh",
        display: "grid",
        gridTemplateColumns: { xs: "minmax(0, 1fr)", [WIDE]: "minmax(0, 1fr) minmax(0, 1fr)" },
        alignContent: { xs: "start", [WIDE]: "stretch" },
        gap: 3,
        p: GUTTER,
        pt: `max(${GUTTER}, env(safe-area-inset-top))`,
        pb: `max(${GUTTER}, env(safe-area-inset-bottom))`,
      }}
    >
      <BrandPanel />
      <Box component="main" sx={{ width: "100%", maxWidth: 420, mx: "auto", alignSelf: "center", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 }}>
        <Box sx={{ mb: 0.5 }}>
          {/* Doubled, to win over the ring every other title gets: here the focus also lands on it when the page opens. */}
          <Typography ref={heading} variant="h1" tabIndex={-1} sx={{ "&&:focus-visible": { outline: "none" } }}>
            {title}
          </Typography>
          {intro && <Typography sx={{ mt: 1, color: "text.secondary", overflowWrap: "anywhere" }}>{intro}</Typography>}
        </Box>
        {children}
      </Box>
    </Box>
  );
}

const TAGLINE = "Every set and run, remembered.";

/**
 * Shows what the app is for instead of describing it. Low on a phone, so the form starts above the fold. A green card in
 * both modes, so what is inside takes the dark colours.
 */
function BrandPanel() {
  const isWide = useMediaQuery((theme) => theme.breakpoints.up(WIDE));
  return (
    <Box
      component="header"
      data-theme="dark"
      sx={{
        display: "grid",
        alignContent: "space-between",
        gap: { xs: 1.5, [WIDE]: 4 },
        p: { xs: 2.5, [WIDE]: 6 },
        borderRadius: 7,
        bgcolor: "hero.main",
        color: "hero.contrastText",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
        <Box component="img" src="/icon.svg" alt="" sx={{ width: { xs: 40, [WIDE]: 48 }, height: { xs: 40, [WIDE]: 48 } }} />
        <Box>
          <Typography variant="h2" component="p">
            {APP_NAME}
          </Typography>
          {!isWide && <Typography variant="body2">{TAGLINE}</Typography>}
        </Box>
      </Box>
      <SampleSet size={isWide ? "numeralXL" : "numeralL"} />
      {isWide && (
        <Typography variant="display" component="p">
          {TAGLINE}
        </Typography>
      )}
    </Box>
  );
}

/** Only a picture of the app, so it is left out for screen readers. */
function SampleSet({ size }: { size: "numeralXL" | "numeralL" }) {
  return (
    <Box aria-hidden sx={{ display: "flex", flexDirection: { [WIDE]: "column" }, flexWrap: { xs: "wrap", [WIDE]: "nowrap" }, alignItems: { xs: "flex-end", [WIDE]: "flex-start" }, justifyContent: "space-between", columnGap: 2, rowGap: 1 }}>
      <Figure label="Bench press" value="72.5 kg × 8" size={size} quiet="hero.secondary" />
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, color: "record.text", fontWeight: 600 }}>
        <PlateBars bars={["done", "done", "record"]} />
        New record
      </Box>
    </Box>
  );
}
