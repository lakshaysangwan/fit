import Box from "@mui/material/Box";

/** Words that only a screen reader reads out, each time they change. */
export function Announcement({ children }: { children: string }) {
  return (
    <Box role="status" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>
      {children}
    </Box>
  );
}
