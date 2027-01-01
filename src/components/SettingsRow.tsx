import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

/** One line of a section: what it is on the left, what to do with it on the right, or below when there is no room. */
export function Row({ label, labelId, hint, children }: { label: string; labelId?: string; hint?: string; children?: ReactNode }) {
  return (
    <Box component="li" sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 2, rowGap: 1, px: 2, py: 1.5, minHeight: 72 }}>
      <Box sx={{ flex: "999 1 7.5rem", minWidth: 0 }}>
        <Typography id={labelId} variant="h3" component="p" sx={{ overflowWrap: "anywhere" }}>
          {label}
        </Typography>
        {hint && (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {hint}
          </Typography>
        )}
      </Box>
      {children}
    </Box>
  );
}
