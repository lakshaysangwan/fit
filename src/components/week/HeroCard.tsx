import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useThumbSlot } from "@/components/ThumbAction";

interface Props {
  title: string;
  label: string;
  edit?: ReactNode;
  action?: ReactNode;
  /** The one thing to do next. On a phone its button goes down to the thumb. */
  isMain?: boolean;
  children?: ReactNode;
}

const wide = { "& > *": { width: "100%", overflowWrap: "anywhere" } } as const;

/** Keep the primary action in reach, also with the longest list of exercises. */
export function HeroCard({ title, label, edit, action, isMain = false, children }: Props) {
  const slot = useThumbSlot();
  const place = isMain ? slot : null;
  return (
    <Card component="section" aria-label={`${label}: ${title}`}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, p: { xs: 2, sm: 3 } }}>
        <Box sx={{ flex: "1 1 17rem", minWidth: 0, overflowWrap: "anywhere" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            <Typography variant="h2" sx={{ fontSize: { xs: "1.5rem", sm: "1.75rem" }, letterSpacing: "-0.03em" }}>
              {title}
            </Typography>
            {edit}
          </Box>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>{label}</Typography>
        </Box>
        {action && place && createPortal(<Box sx={wide}>{action}</Box>, place)}
        {action && !place && <Box sx={{ ...wide, width: { xs: "100%", sm: "auto" }, maxWidth: "100%" }}>{action}</Box>}
      </Box>
      {children}
    </Card>
  );
}
