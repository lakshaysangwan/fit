import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { formatDay } from "@/lib/dates";
import type { Units } from "@/lib/figures";
import { bestPoint, bestStats, pointsOf, type Stat } from "@/lib/stats";
import type { Session } from "@/lib/totals";
import { Group } from "./Group";
import { Section } from "./Page";
import { RowLink } from "./RowLink";

interface Props {
  stats: Stat[];
  /** Everything ever done, newest first. */
  ever: Session[];
  units: Units;
}

/** The best of all time, whatever period is chosen above. Each row opens the workout it comes from. */
export function RecordList({ stats, ever, units }: Props) {
  const rows = bestStats(stats).flatMap((stat) => {
    const best = bestPoint(pointsOf(ever, stat), stat);
    return best ? [{ stat, best }] : [];
  });
  if (!rows.length) return null;
  return (
    <Section title="Best of all time">
      <Group>
        {rows.map(({ stat, best }) => (
          <RowLink key={stat.id} to={`/history/${best.workoutId}`}>
            <Box sx={{ flex: "1 1 9rem", minWidth: 0 }}>
              <Typography variant="h3" component="p">
                {stat.label}
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                {formatDay(best.at)}
              </Typography>
            </Box>
            <Typography variant="numeralS" sx={{ ml: "auto", whiteSpace: "nowrap" }}>
              {stat.format(best.value, units)}
            </Typography>
          </RowLink>
        ))}
      </Group>
    </Section>
  );
}
