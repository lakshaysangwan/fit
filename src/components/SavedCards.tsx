import TrophyIcon from "@mui/icons-material/EmojiEventsRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Typography from "@mui/material/Typography";
import { Link } from "react-router";
import type { Workout } from "@shared/schemas";
import { workoutFigures } from "@/lib/figures";
import { useStore } from "@/lib/store";
import { sessionsFrom, totalsOf, type RecordSet } from "@/lib/totals";
import { formatMeasure, MEASURES, type Saved } from "@/lib/training";
import { WIDE } from "@/theme";
import { Figure } from "./Figure";

const BUTTON_WIDTH = 200;

/** What someone sees right after finishing: what they did, and each record they broke. */
export function SavedCards({ workout, records }: { workout: Saved<Workout>; records: RecordSet[] }) {
  const { exerciseOf, settings } = useStore();
  const figures = workoutFigures(totalsOf(sessionsFrom([workout], exerciseOf)), settings);
  return (
    <>
      <Card sx={{ p: 3, borderRadius: 7, bgcolor: "hero.main", color: "hero.contrastText" }}>
        <Typography variant="h2">Workout saved</Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 3, rowGap: 1.5, mt: 2 }}>
          {figures.map(({ label, value }) => (
            <Figure key={label} label={label} value={value} quiet="hero.secondary" />
          ))}
        </Box>
        <Button size="large" component={Link} to="/" sx={{ width: { xs: "100%", [WIDE]: "auto" }, minWidth: BUTTON_WIDTH, mt: 3, bgcolor: "hero.button", color: "hero.onButton", "&:hover": { bgcolor: "hero.button" } }}>
          Done
        </Button>
      </Card>
      {records.length > 0 && (
        <Box component="ul" aria-label="New records" sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, m: 0, p: 0, listStyle: "none" }}>
          {records.map((record) => (
            <RecordCard key={record.exerciseId + record.measure} record={record} isOnly={records.length === 1} />
          ))}
        </Box>
      )}
    </>
  );
}

function RecordCard({ record: { exerciseId, measure, value }, isOnly }: { record: RecordSet; isOnly: boolean }) {
  const { exerciseOf, settings } = useStore();
  return (
    <Card component="li" sx={{ flex: "1 1 min(100%, 9.5rem)", p: 2, bgcolor: "record.main", color: "record.contrastText" }}>
      <Typography variant="body2" sx={{ display: "flex", alignItems: "center", gap: 0.75, fontWeight: 600 }}>
        <TrophyIcon fontSize="small" />
        New record
      </Typography>
      {/* One record gets the whole width. Several stand side by side, so the workout itself stays in sight. */}
      <Box sx={{ my: 0.5 }}>
        <Figure value={formatMeasure(value, measure, settings)} size={isOnly ? "numeralXL" : "numeralM"} quiet="inherit" />
      </Box>
      <Typography variant="h3" component="p">
        {exerciseOf(exerciseId).name}
      </Typography>
      <Typography variant="body2">{MEASURES[measure].label}</Typography>
    </Card>
  );
}
