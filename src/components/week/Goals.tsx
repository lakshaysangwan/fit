import CalendarIcon from "@mui/icons-material/CalendarMonthRounded";
import ChevronIcon from "@mui/icons-material/ChevronRightRounded";
import RunIcon from "@mui/icons-material/DirectionsRunRounded";
import FitnessIcon from "@mui/icons-material/FitnessCenterRounded";
import HomeIcon from "@mui/icons-material/HomeRounded";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import MixedIcon from "@mui/icons-material/SportsGymnasticsRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Typography from "@mui/material/Typography";
import { Link } from "react-router";
import { useStartWorkout } from "@/lib/start";
import { GOALS, WEEK_CHOICES, type Goal } from "@/lib/templates";
import { START_PATH, WEEK_PATH } from "./layout";

const ICONS = { weights: FitnessIcon, running: RunIcon, both: MixedIcon, home: HomeIcon };

/** Skip the choice of plans when there's only one to preview. */
function pathFor(goal: Goal): string {
  const [first, ...others] = WEEK_CHOICES.filter((choice) => choice.goal === goal);
  return others.length || !first ? `${START_PATH}?goal=${goal}` : `${START_PATH}/${first.id}`;
}

function GoalCard({ id, name, about }: (typeof GOALS)[number]) {
  const Icon = ICONS[id];
  return (
    <Card component="li">
      <CardActionArea
        component={Link}
        to={pathFor(id)}
        sx={{ display: "flex", alignItems: "center", gap: 1.75, height: "100%", p: { xs: 1.75, sm: 2.5 } }}
      >
        <Box sx={{ flexShrink: 0, display: "grid", placeItems: "center", width: 44, height: 44, borderRadius: 3, bgcolor: "tonal.main", color: "tonal.contrastText" }}>
          <Icon />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h3">{name}</Typography>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>{about}</Typography>
        </Box>
        <ChevronIcon sx={{ color: "text.secondary" }} />
      </CardActionArea>
    </Card>
  );
}

function FirstWorkout() {
  const { startEmpty, startRun } = useStartWorkout();
  return (
    <Box
      component="section"
      aria-labelledby="first-workout"
      sx={{
        bgcolor: "hero.main",
        color: "#fff",
        backgroundImage: "linear-gradient(90deg, #092e24 31%, rgba(9,46,36,.84) 46%, rgba(9,46,36,.04) 85%), url(/training.webp)",
        backgroundSize: "cover, 70% auto",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "right 55%",
        p: { xs: 2.5, sm: 4 },
        borderRadius: 4,
        mb: { xs: 1.5, sm: 2.5 },
      }}
    >
      <Typography id="first-workout" variant="h2" sx={{ fontSize: { sm: "1.875rem" } }}>Train now</Typography>
      <Typography sx={{ maxWidth: "25ch", my: 1 }}>Choose exercises as you go.</Typography>
      <Box sx={{ mt: 2.5, display: "flex", gap: 1, flexWrap: "wrap", "& .MuiButton-root": { px: { xs: 1.5, sm: 2.5 } } }}>
        <Button variant="contained" startIcon={<PlayIcon />} onClick={() => void startEmpty()} sx={{ bgcolor: "hero.button", color: "hero.onButton", "&:hover": { bgcolor: "#a0f3d2" } }}>
          Start workout
        </Button>
        <Button variant="outlined" startIcon={<RunIcon />} onClick={() => void startRun()} sx={{ bgcolor: "rgba(3,28,20,.6)", color: "white", borderColor: "rgba(255,255,255,.55)", "&:hover": { bgcolor: "hero.main" } }}>
          Log a run
        </Button>
      </Box>
    </Box>
  );
}

export function GoalQuestion({ onboarding = false }: { onboarding?: boolean }) {
  return (
    <>
      {onboarding && <FirstWorkout />}
      <Box>
        <Typography variant="h2">{onboarding ? "Plan your week" : "Choose a template"}</Typography>
        <Typography sx={{ color: "text.secondary", mt: 0.5 }}>Pick a template and adjust the days.</Typography>
      </Box>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" } }}>
        {GOALS.map((goal) => (
          <GoalCard key={goal.id} {...goal} />
        ))}
      </Box>
      <Button variant="outlined" startIcon={<CalendarIcon />} component={Link} to={`${WEEK_PATH}?scope=every`} sx={{ justifySelf: { sm: "start" }, mt: 0.5 }}>
        Build my own week
      </Button>
    </>
  );
}
