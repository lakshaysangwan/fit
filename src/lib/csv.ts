import type { Exercise, Settings, Workout, WorkoutSet } from "@shared/schemas";
import { toFields } from "./dates";
import { newestFirst } from "./training";
import { fromGrams, fromMetres } from "./units";

/** Spreadsheets run cells that start with these as formulas, so they are defused with a leading apostrophe. */
const FORMULA_START = /^[=+\-@\t\r]/;

type Cell = string | number | null;

function cell(value: Cell): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function localDateTime(at: number): string {
  const { date, time } = toFields(at);
  return `${date} ${time}`;
}

const orNull = (value: number | null, convert: (value: number) => number) => (value === null ? null : convert(value));

const headings = ({ weightUnit, distanceUnit }: Settings) => [
  "Date",
  "Workout",
  "Exercise",
  "Set",
  `Weight (${weightUnit})`,
  `Added weight (${weightUnit})`,
  "Plates",
  "Reps",
  `Distance (${distanceUnit})`,
  "Seconds",
  `Top speed (${distanceUnit === "km" ? "km/h" : "mph"})`,
  "Notes",
];

/** The weight of a pull-up with a belt is not what was lifted, so it gets a column of its own. */
function numbers(set: WorkoutSet, { metric }: Exercise, { weightUnit, distanceUnit }: Settings): Cell[] {
  const weight = orNull(set.weightG, (grams) => fromGrams(grams, weightUnit));
  const isAdded = metric === "reps";
  const toUnit = (metres: number) => fromMetres(metres, distanceUnit);
  return [isAdded ? null : weight, isAdded ? weight : null, set.plates, set.reps, orNull(set.distanceM, toUnit), set.durationS, orNull(set.topSpeedMPerH, toUnit)];
}

/** One line per logged set, newest workout first. */
export function toCsv(workouts: Workout[], exerciseOf: (id: string) => Exercise, settings: Settings): string {
  const rows: Cell[][] = [headings(settings)];
  for (const workout of workouts.toSorted(newestFirst)) {
    for (const entry of workout.entries) {
      const exercise = exerciseOf(entry.exerciseId);
      const logged = entry.sets.filter((set) => set.doneAt !== null);
      logged.forEach((set, i) => rows.push([localDateTime(workout.startedAt), workout.name, exercise.name, i + 1, ...numbers(set, exercise, settings), workout.notes]));
    }
  }
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
