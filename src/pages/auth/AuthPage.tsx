import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, type ReactNode } from "react";
import { APP_NAME } from "@shared/app";
import { useTitle } from "@/lib/hooks";
import { WIDE } from "@/theme";

/** Keep authentication in the same place as people move between steps. */
export function AuthPage({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  useTitle(title);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [title]);
  return (
    <Box
      sx={{
        minHeight: "100dvh",
        display: "grid",
        gridTemplateColumns: { xs: "minmax(0, 1fr)", [WIDE]: "minmax(0, 1.1fr) minmax(0, 1fr)" },
        alignContent: { xs: "start", [WIDE]: "stretch" },
        bgcolor: "background.paper",
        p: { [WIDE]: 2.5 },
      }}
    >
      <BrandPanel />
      <Box
        component="main"
        sx={{
          width: "100%",
          maxWidth: 480,
          mx: "auto",
          px: { xs: 3, sm: 5 },
          pt: { xs: 4, [WIDE]: 6 },
          pb: "max(24px, env(safe-area-inset-bottom))",
          alignSelf: "center",
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr)",
          gap: 1.5,
          "& > .MuiButton-text": { justifySelf: "center" },
        }}
      >
        <Box sx={{ mb: 2 }}>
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

function BrandPanel() {
  return (
    <Box
      component="header"
      sx={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        minHeight: { xs: "clamp(116px, 24dvh, 240px)", [WIDE]: 540 },
        gap: 4,
        px: { xs: 3, [WIDE]: "4vw" },
        pt: { xs: "max(24px, env(safe-area-inset-top))", [WIDE]: "4vw" },
        pb: { xs: 3, [WIDE]: "4vw" },
        borderRadius: { [WIDE]: 5 },
        bgcolor: "#081c16",
        color: "#fff",
        backgroundImage: "linear-gradient(180deg, rgba(4,17,12,.48), transparent 40%, transparent 50%, rgba(3,17,12,.94)), url(/training.webp)",
        backgroundSize: "cover",
        backgroundPosition: "50% 53%",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, fontSize: "1.875rem", fontWeight: 800, letterSpacing: "-0.045em" }}>
        <Box component="img" src="/icon.svg" alt="" width={40} height={40} />
        {APP_NAME}
      </Box>
      <Box sx={{ display: { xs: "none", [WIDE]: "block" } }}>
        <Typography component="p" sx={{ fontSize: "clamp(2.5rem, 4.6vw, 5rem)", lineHeight: 1.02, fontWeight: 750, letterSpacing: "-0.055em" }}>
          Pick up where<br />you left off.
        </Typography>
        <Typography sx={{ mt: 2, maxWidth: "36ch", fontSize: "1.125rem", color: "#e2eee8" }}>
          Fit remembers your weights, reps and runs, even when you train offline.
        </Typography>
      </Box>
    </Box>
  );
}
