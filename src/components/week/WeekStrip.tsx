import Box from "@mui/material/Box";
import { ScreenReaderText } from "@/components/ScreenReaderText";
import { daysInWords, shortDayName } from "@/lib/weekText";

/** A week at a glance: one box for each day, filled when there is training. */
export function WeekStrip({ days }: { days: readonly unknown[][] }) {
  return (
    <Box sx={{ position: "relative", maxWidth: 320 }}>
      <ScreenReaderText>{daysInWords(days)}</ScreenReaderText>
      <Box aria-hidden sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 0.5 }}>
        {days.map((items, day) => (
          <Box
            key={day}
            sx={{
              display: "grid",
              placeItems: "center",
              height: "2rem",
              borderRadius: 2,
              border: 1,
              fontSize: "0.8125rem",
              fontWeight: 600,
              ...(items.length ? { bgcolor: "primary.main", borderColor: "primary.main", color: "primary.contrastText" } : { borderColor: "divider", color: "text.secondary" }),
            }}
          >
            {shortDayName(day).charAt(0)}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
