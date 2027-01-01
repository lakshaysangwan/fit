// Turns the public-domain free-exercise-db dataset into the small list the app ships.
// Usage: node scripts/build-exercises.ts <path to exercises.json from github.com/yuhonas/free-exercise-db>
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const sourceSchema = z.array(
  z.object({
    id: z.string().regex(/^[\w',()/-]{1,80}$/),
    name: z.string().min(1).max(80),
    category: z.string(),
    equipment: z.string().nullable(),
    force: z.string().nullable(),
    primaryMuscles: z.array(z.string()).min(1),
  }),
);
type Source = z.infer<typeof sourceSchema>[number];

/** The exercises most people look for, listed first and under the name they would use. */
const POPULAR: Record<string, string> = {
  Barbell_Squat: "Barbell Squat",
  "Barbell_Bench_Press_-_Medium_Grip": "Barbell Bench Press",
  Barbell_Deadlift: "Barbell Deadlift",
  Standing_Military_Press: "Overhead Press",
  Bent_Over_Barbell_Row: "Barbell Row",
  Pullups: "Pull-Up",
  "Chin-Up": "Chin-Up",
  Pushups: "Push-Up",
  "Dips_-_Triceps_Version": "Dip",
  Dumbbell_Bench_Press: "Dumbbell Bench Press",
  Incline_Dumbbell_Press: "Incline Dumbbell Press",
  Dumbbell_Shoulder_Press: "Dumbbell Shoulder Press",
  Side_Lateral_Raise: "Lateral Raise",
  Face_Pull: "Face Pull",
  "Wide-Grip_Lat_Pulldown": "Lat Pulldown",
  Seated_Cable_Rows: "Seated Cable Row",
  "One-Arm_Dumbbell_Row": "One-Arm Dumbbell Row",
  Dumbbell_Bicep_Curl: "Dumbbell Curl",
  Barbell_Curl: "Barbell Curl",
  Hammer_Curls: "Hammer Curl",
  Triceps_Pushdown: "Triceps Pushdown",
  Romanian_Deadlift: "Romanian Deadlift",
  Leg_Press: "Leg Press",
  Leg_Extensions: "Leg Extension",
  Lying_Leg_Curls: "Lying Leg Curl",
  Barbell_Hip_Thrust: "Hip Thrust",
  Goblet_Squat: "Goblet Squat",
  Dumbbell_Lunges: "Dumbbell Lunge",
  Standing_Calf_Raises: "Standing Calf Raise",
  Plank: "Plank",
  Hanging_Leg_Raise: "Hanging Leg Raise",
  Running_Outdoor: "Run (Outdoor)",
  Running_Treadmill: "Run (Treadmill)",
  Walking_Outdoor: "Walk (Outdoor)",
  Walking_Treadmill: "Walk (Treadmill)",
  Bicycling: "Cycling (Outdoor)",
  Bicycling_Stationary: "Cycling (Stationary)",
  Rowing_Stationary: "Rowing Machine",
  Elliptical_Trainer: "Elliptical",
  Swimming_Freestyle: "Swim (Freestyle)",
  Rope_Jumping: "Jump Rope",
  Hiking: "Hike",
};
/** Cardio that people time but do not measure in distance. */
const TIMED_CARDIO = new Set(["Burpees", "Butt_Kicks", "High_Knees", "Jumping_Jacks", "Rope_Jumping", "Shadow_Boxing", "Stairmaster", "Step_Mill"]);

function metricOf(source: Source): string {
  if (source.category === "cardio") return TIMED_CARDIO.has(source.id) ? "duration" : "distance_duration";
  if (source.category === "stretching") return "duration";
  const unloaded = source.equipment === "body only" || source.equipment === null;
  if (unloaded) return source.force === "static" ? "duration" : "reps";
  return "weight_reps";
}

const [input] = process.argv.slice(2);
if (!input) throw new Error("Pass the path to exercises.json");
const sources = sourceSchema.parse(JSON.parse(readFileSync(input, "utf8")));
const ids = new Set(sources.map((s) => s.id));
const missing = Object.keys(POPULAR).filter((id) => !ids.has(id));
if (missing.length) throw new Error(`Not in the dataset: ${missing.join(", ")}`);

const rank = new Map(Object.keys(POPULAR).map((id, i) => [id, i]));
const library = sources
  .map((s) => ({
    id: s.id,
    name: POPULAR[s.id] ?? s.name,
    metric: metricOf(s),
    muscle: s.category === "cardio" ? "cardio" : s.primaryMuscles[0]!,
    equipment: s.equipment ?? "none",
  }))
  .sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.name.localeCompare(b.name));

const target = fileURLToPath(new URL("../src/data/exercise-library.json", import.meta.url));
writeFileSync(target, `[\n${library.map((e) => JSON.stringify(e)).join(",\n")}\n]\n`);
console.log(`${library.length} exercises written`);
