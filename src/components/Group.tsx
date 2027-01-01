import Box from "@mui/material/Box";
import type { ReactNode } from "react";

/** One surface with inset dividers. Leave overflow visible for drag handles and keyboard focus. */
export function Group({ label, ordered = false, children }: { label?: string; ordered?: boolean; children: ReactNode }) {
  return (
    <Box
      component={ordered ? "ol" : "ul"}
      aria-label={label}
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        listStyle: "none",
        m: 0,
        p: 0,
        border: 1,
        borderColor: "divider",
        borderRadius: 4,
        bgcolor: "background.paper",
        "&:empty": { display: "none" },
        "& > li": { position: "relative", minWidth: 0 },
        "& > li + li::before": {
          content: '""',
          position: "absolute",
          insetInline: 16,
          top: 0,
          height: "1px",
          bgcolor: "divider",
          pointerEvents: "none",
        },
      }}
    >
      {children}
    </Box>
  );
}
