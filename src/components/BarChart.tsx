import Box from "@mui/material/Box";
import type { ChartData } from "@/lib/chart";
import { ChartFrame, ValueLabel } from "./ChartFrame";

const MAX_BAR_WIDTH = 24;

interface Props {
  label: string;
  data: ChartData;
  active: number | null;
  onActive(index: number | null): void;
}

/** One bar for each day, week, month or year. The highest carries its value; the others tell theirs when touched. */
export function BarChart({ label, data, active, onActive }: Props) {
  const { items } = data;
  const highest = items.reduce((best, item, i) => (item.value > items[best]!.value ? i : best), 0);
  return (
    <ChartFrame label={label} data={data} active={active} onActive={onActive}>
      <Box sx={{ display: "flex", alignItems: "flex-end", height: "100%" }}>
        {items.map(({ name, y }, i) => (
          <Box key={name} sx={{ flex: 1, minWidth: 0, height: "100%", display: "flex", alignItems: "flex-end", justifyContent: "center", px: "1px" }}>
            <Box
              sx={{
                width: "100%",
                maxWidth: MAX_BAR_WIDTH,
                height: `${y * 100}%`,
                borderRadius: "4px 4px 0 0",
                bgcolor: "chart.line",
                opacity: active === null || active === i ? 1 : 0.4,
                transition: "height 200ms, opacity 150ms",
              }}
            />
          </Box>
        ))}
      </Box>
      {active === null && (
        <ValueLabel x={items[highest]!.x} bottom={`calc(${items[highest]!.y * 100}% + 4px)`}>
          {items[highest]!.text}
        </ValueLabel>
      )}
    </ChartFrame>
  );
}
