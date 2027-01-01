import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { chartOf, type ChartData } from "@/lib/chart";
import type { Units } from "@/lib/figures";
import { inPeriod, periodInLine, periodLabel, periodOf } from "@/lib/periods";
import type { ChosenPeriod } from "@/lib/progress";
import { changeText, comparison, firstStat, notesFor, pointsOf, trendText, type Stat } from "@/lib/stats";
import { within, type Session } from "@/lib/totals";
import { BarChart } from "./BarChart";
import { Figure } from "./Figure";
import { ScreenReaderText } from "./ScreenReaderText";
import { TrendChart } from "./TrendChart";

/** Two beside each other on a phone. At most four, so that seven of them make two full rows. */
const TILE_COLUMNS = "repeat(auto-fit, minmax(min(100%, max(8.75rem, 22%)), 1fr))";
/** Keeps the height of a line that has nothing to say, so what is below stays put. */
const BLANK = "\u00a0";
const NO_VALUE = "–";

interface Props {
  stats: Stat[];
  /** Everything ever done that these figures are about, newest first. */
  ever: Session[];
  chosen: ChosenPeriod;
  units: Units;
  /** "workouts" or "runs", for when there are none. */
  what: string;
}

/** The figures of a period. Each tile picks what the chart above shows, and the big number is that of the chosen tile. */
export function StatsPanel({ stats, ever, chosen, units, what }: Props) {
  const { period, before } = chosen;
  const now = useMemo(() => within(ever, period), [ever, period]);
  const earlier = useMemo(() => (before ? within(ever, before.range) : []), [ever, before]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const stat = stats.find(({ id }) => id === chosenId) ?? firstStat(stats, now);
  const changes = new Map(stats.map((each) => [each.id, changeText(each, now, earlier, units)]));
  const isCompared = [...changes.values()].some((change) => change !== null);
  if (!stat) return null;
  if (!now.length) return <NothingHere ever={ever} chosen={chosen} what={what} />;
  return (
    <>
      <StatCard key={`${stat.id} ${period.kind} ${period.from}`} {...{ stat, ever, now, earlier, chosen, units }} />
      <Box role="group" aria-label="What the chart shows" sx={{ display: "grid", gap: 1, gridTemplateColumns: TILE_COLUMNS }}>
        {stats.map((each) => (
          <Tile key={each.id} stat={each} value={each.valueOf(now)} change={changes.get(each.id) ?? (isCompared ? BLANK : null)} units={units} isSelected={each === stat} onSelect={() => setChosenId(each.id)} />
        ))}
      </Box>
      {notesFor(stats, now, ever).map((note) => (
        <Typography key={note} variant="body2" sx={{ color: "text.secondary" }}>
          {note}
        </Typography>
      ))}
    </>
  );
}

/** In place of a row of zeros: a way to the last week, month or year with something in it. */
function NothingHere({ ever, chosen: { period, show }, what }: Pick<Props, "ever" | "chosen" | "what">) {
  const latest = ever.find(({ at }) => at < period.from);
  return (
    <Card sx={{ display: "grid", justifyItems: "start", gap: 1.5, p: 2 }}>
      <Typography sx={{ color: "text.secondary" }}>
        No {what} {inPeriod(period)}.
      </Typography>
      {latest && (
        <Button variant="contained" color="tonal" onClick={() => show(latest.at)}>
          Show {periodLabel(periodOf({ kind: period.kind, on: latest.at }, latest.at, null))}
        </Button>
      )}
    </Card>
  );
}

const textOf = (stat: Stat, value: number | null, units: Units) => (value === null ? NO_VALUE : stat.format(value, units));

interface StatCardProps extends Omit<Props, "stats" | "what"> {
  stat: Stat;
  now: Session[];
  earlier: Session[];
}

/** One figure, large, with its chart. While a bar or point is touched, the large number is the one of that day. */
function StatCard({ stat, ever, now, earlier, chosen: { period, before }, units }: StatCardProps) {
  const [active, setActive] = useState<number | null>(null);
  const data = useMemo(() => chartOf(stat, ever, period, units), [stat, ever, period, units]);
  const item = active === null ? undefined : data?.items[active];
  const compared = before && comparison(changeText(stat, now, earlier, units), before.label);
  const trend = useMemo(() => trendText(pointsOf(now, stat), stat, units), [now, stat, units]);
  const Chart = data?.kind === "line" ? TrendChart : BarChart;
  return (
    <Card sx={{ position: "relative", p: 2 }}>
      <Box aria-live="polite">
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {stat.label}, {item?.name ?? periodInLine(period)}
        </Typography>
        <Figure value={item?.text ?? textOf(stat, stat.valueOf(now), units)} size="numeralL" />
        {compared && (
          <Typography variant="body2" sx={{ mt: 0.5, color: "text.secondary" }}>
            {item ? BLANK : compared}
          </Typography>
        )}
        {trend && (
          // Hidden rather than taken out while a point is touched, so that the chart does not move under the finger.
          <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 600, visibility: item ? "hidden" : undefined }}>
            {trend}
          </Typography>
        )}
      </Box>
      {data ? (
        <>
          <Chart label={`Chart of ${stat.label.toLowerCase()}, ${periodInLine(period)}`} data={data} active={active} onActive={setActive} />
          <ChartTable caption={stat.label} data={data} />
          {data.record !== null && <RecordKey item={data.items[data.record]!} />}
        </>
      ) : (
        <Typography sx={{ color: "text.secondary" }}>
          {stat.missing ?? "Nothing to show"} {inPeriod(period)}.
        </Typography>
      )}
    </Card>
  );
}

/** Says what the gold point is, in words. */
function RecordKey({ item: { text, name } }: { item: ChartData["items"][number] }) {
  return (
    <Typography variant="body2" sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1.5, color: "text.secondary" }}>
      <Box component="span" sx={{ flexShrink: 0, width: 10, height: 10, borderRadius: "50%", bgcolor: "record.main", boxShadow: (theme) => `0 0 0 2px ${theme.vars!.palette.record.text}`, ml: "2px" }} />
      Your record: {text}, {name}
    </Typography>
  );
}

/** The same values for a screen reader. */
function ChartTable({ caption, data }: { caption: string; data: ChartData }) {
  return (
    <ScreenReaderText>
      <table>
        <caption>{caption}</caption>
        <tbody>
          {data.items.map(
            ({ name, value, text }, i) =>
              value > 0 && (
                <tr key={i}>
                  <th scope="row">{name}</th>
                  <td>{text}</td>
                </tr>
              ),
          )}
        </tbody>
      </table>
    </ScreenReaderText>
  );
}

interface TileProps {
  stat: Stat;
  value: number | null;
  change: string | null;
  units: Units;
  isSelected: boolean;
  onSelect(): void;
}

function Tile({ stat, value, change, units, isSelected, onSelect }: TileProps) {
  return (
    <CardActionArea
      aria-pressed={isSelected}
      onClick={onSelect}
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        justifyContent: "flex-start",
        px: 2,
        py: 1.5,
        borderRadius: 4,
        border: 1,
        borderColor: "divider",
        textAlign: "left",
        bgcolor: "background.paper",
        "&[aria-pressed=true]": { borderColor: "primary.main", boxShadow: (theme) => `inset 0 0 0 1px ${theme.vars!.palette.primary.main}` },
        // Seven figures side by side: large enough to lead, small enough for "12,450 kg" on a phone.
        "& .MuiTypography-numeralM": { fontSize: "1.5rem", letterSpacing: "-0.02em" },
      }}
    >
      {value === null && stat.missing ? (
        <>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {stat.label}
          </Typography>
          <Typography variant="h3" component="p" sx={{ lineHeight: "1.65rem", color: "text.secondary" }}>
            {stat.missing}
          </Typography>
        </>
      ) : (
        <Figure label={stat.label} value={textOf(stat, value, units)} />
      )}
      {change && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {change}
        </Typography>
      )}
    </CardActionArea>
  );
}
