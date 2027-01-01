import Box from "@mui/material/Box";
import type { ReactNode } from "react";

const OUTER = "20px";
const INNER = "4px";

/**
 * A list where every row is a surface of its own, with a hairline of page between them. Give it `<li>` rows. A button
 * that fills a row should use `borderRadius: "inherit"`, so its focus ring and press colour follow the corners.
 */
export function Group({ label, ordered = false, children }: { label?: string; ordered?: boolean; children: ReactNode }) {
  return (
    <Box
      component={ordered ? "ol" : "ul"}
      aria-label={label}
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        gap: "2px",
        listStyle: "none",
        m: 0,
        p: 0,
        "& > li": { bgcolor: "background.paper", borderRadius: INNER },
        "& > li:first-of-type": { borderTopLeftRadius: OUTER, borderTopRightRadius: OUTER },
        "& > li:last-of-type": { borderBottomLeftRadius: OUTER, borderBottomRightRadius: OUTER },
      }}
    >
      {children}
    </Box>
  );
}
