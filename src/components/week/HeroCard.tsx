import Button, { type ButtonProps } from "@mui/material/Button";
import Card from "@mui/material/Card";
import Typography from "@mui/material/Typography";
import type { ElementType, ReactNode } from "react";

/** Longer names than this get a smaller size, so they stay on one line of a phone. */
const SHORT_NAME = 12;

/** The one big card on Today that says what to do next. Never more than one at a time. */
export function HeroCard({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <Card component="section" aria-label={`${eyebrow}: ${title}`} sx={{ p: 3, borderRadius: 7, bgcolor: "hero.main", color: "hero.contrastText", display: "grid", gap: 2, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <div>
        <Typography sx={{ fontWeight: 500, color: "hero.secondary" }}>{eyebrow}</Typography>
        <Typography variant="display" sx={{ mt: 0.5, overflowWrap: "anywhere", ...(title.length > SHORT_NAME && { fontSize: "2rem", lineHeight: 1.1 }) }}>
          {title}
        </Typography>
      </div>
      {children}
    </Card>
  );
}

export function HeroButton<C extends ElementType = "button">(props: ButtonProps<C, { component?: C }>) {
  return (
    <Button
      fullWidth
      size="large"
      variant="contained"
      {...props}
      sx={{
        bgcolor: "hero.button",
        color: "hero.onButton",
        "&:hover": { bgcolor: "hero.button", filter: "brightness(1.06)" },
        "&.Mui-focusVisible": { outlineColor: (theme) => theme.vars!.palette.hero.contrastText },
      }}
    />
  );
}
