import Box from "@mui/material/Box";
import type { ChartData, ChartItem } from "@/lib/chart";
import { ChartFrame, ValueLabel } from "./ChartFrame";

const DOT = 10;
/** A record is larger as well as gold, because gold alone is hard to see on white. */
const RECORD_DOT = 14;
const LINE_WIDTH = 3;
const LABEL_GAP = 10;

interface Props {
  label: string;
  data: ChartData;
  active: number | null;
  onActive(index: number | null): void;
}

const at = ({ x, y }: Pick<ChartItem, "x" | "y">) => `${x * 100},${(1 - y) * 100}`;

/** One point for each workout. The record is gold and the last value is written beside its point. */
export function TrendChart({ label, data, active, onActive }: Props) {
  const { items, record } = data;
  const last = items.at(-1)!;
  // The label goes to the side of the last point that the line does not come from.
  const comesFromAbove = (items.at(-2)?.y ?? 0) > last.y;
  const line = items.map(at).join(" ");
  return (
    <ChartFrame label={label} data={data} active={active} onActive={onActive} inset={RECORD_DOT / 2}>
      <Box component="svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", color: "chart.line" }}>
        <polygon points={`${items[0]!.x * 100},100 ${line} ${last.x * 100},100`} fill="currentColor" fillOpacity={0.12} />
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth={LINE_WIDTH} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </Box>
      {active !== null && <Box sx={{ position: "absolute", insetBlock: 0, left: `${items[active]!.x * 100}%`, width: "1px", bgcolor: "text.secondary" }} />}
      <Dot item={last} />
      {record !== null && <Dot item={items[record]!} isRecord />}
      {active !== null && active !== record && <Dot item={items[active]!} />}
      {active === null && (
        <ValueLabel x={last.x} bottom={`calc(${last.y * 100}% ${comesFromAbove ? `- ${LABEL_GAP}px - 1.3em` : `+ ${LABEL_GAP}px`})`}>
          {last.text}
        </ValueLabel>
      )}
    </ChartFrame>
  );
}

function Dot({ item: { x, y }, isRecord = false }: { item: ChartItem; isRecord?: boolean }) {
  const size = isRecord ? RECORD_DOT : DOT;
  return (
    <Box
      sx={{
        position: "absolute",
        left: `${x * 100}%`,
        bottom: `${y * 100}%`,
        width: size,
        height: size,
        transform: "translate(-50%, 50%)",
        borderRadius: "50%",
        bgcolor: isRecord ? "record.main" : "chart.line",
        // A ring in the colour of the card keeps a dot apart from the line, and a dark one makes gold readable.
        boxShadow: (theme) => `0 0 0 2px ${isRecord ? theme.vars!.palette.record.text : theme.vars!.palette.background.paper}`,
      }}
    />
  );
}
