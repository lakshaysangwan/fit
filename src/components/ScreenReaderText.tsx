import Box from "@mui/material/Box";
import type { ReactNode } from "react";

/** Read out by a screen reader, and seen by nobody. Put it in something with `position: relative`. */
export function ScreenReaderText({ children }: { children: ReactNode }) {
  return (
    <Box component="div" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>
      {children}
    </Box>
  );
}
