import TrophyIcon from "@mui/icons-material/EmojiEventsRounded";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import type { Settings } from "@shared/schemas";
import { useRest } from "@/lib/rest";
import { formatMeasure, MEASURES } from "@/lib/training";
import type { News } from "@/lib/workoutLog";
import { Announcement } from "./Announcement";
import { Figure } from "./Figure";
import { RestTimer } from "./RestTimer";

interface Props {
  news: News | null;
  settings: Settings;
  /** Where the panel cannot grow: news and the rest then take the place of the title. */
  isSwapped: boolean;
  /** What the log panel is about. */
  children: ReactNode;
}

/**
 * The top of the log panel: a new record for a moment or the rest while it lasts, above what is logged next. The rest is
 * when the next weight is set up, so its exercise and last numbers stay in view. The panel stands on the bottom of the
 * phone and grows upwards, so nothing under the thumb ever moves.
 */
export function LogTop({ news, settings, isSwapped, children }: Props) {
  const rest = useRest();
  const record = news && `New record, ${news.exercise}, ${MEASURES[news.record.measure].label}: ${formatMeasure(news.record.value, news.record.measure, settings)}`;
  const urgent = news ? <NewRecord news={news} settings={settings} /> : rest && <RestTimer rest={rest} />;
  return (
    <>
      <Announcement>{record ?? (rest?.isOver ? "Rest is over" : "")}</Announcement>
      {urgent && <Box sx={{ height: "3.5rem" }}>{urgent}</Box>}
      {!(urgent && isSwapped) && children}
    </>
  );
}

function NewRecord({ news: { record }, settings }: { news: News; settings: Settings }) {
  return (
    <Box aria-hidden sx={{ display: "flex", alignItems: "center", gap: 1.5, height: "100%", px: 2, borderRadius: 3, bgcolor: "record.main", color: "record.contrastText" }}>
      <TrophyIcon />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          New record
        </Typography>
        <Typography variant="body2" noWrap>
          {MEASURES[record.measure].label}
        </Typography>
      </Box>
      <Box sx={{ flexShrink: 0 }}>
        <Figure value={formatMeasure(record.value, record.measure, settings)} quiet="inherit" />
      </Box>
    </Box>
  );
}

/** What is being logged: the exercise, which set of it, and how it went last time. */
export function LogTitle({ name, place, detail }: { name: string; place?: string; detail: string }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", alignContent: "center", height: "3.5rem" }}>
      <Box sx={{ display: "flex", alignItems: "baseline", gap: 1.5 }}>
        <Typography variant="h3" component="h2" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {name}
        </Typography>
        {place && (
          <Typography variant="body2" sx={{ flexShrink: 0, fontWeight: 600 }}>
            {place}
          </Typography>
        )}
      </Box>
      <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
        {detail}
      </Typography>
    </Box>
  );
}
