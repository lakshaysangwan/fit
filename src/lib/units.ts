import type { Settings } from "@shared/schemas";

export type WeightUnit = Settings["weightUnit"];
export type DistanceUnit = Settings["distanceUnit"];

const GRAMS_PER: Record<WeightUnit, number> = { kg: 1_000, lb: 453.59237 };
const METRES_PER: Record<DistanceUnit, number> = { km: 1_000, mi: 1_609.344 };

const round2 = (value: number) => Math.round(value * 100) / 100;

export const toGrams = (value: number, unit: WeightUnit) => Math.round(value * GRAMS_PER[unit]);
export const fromGrams = (grams: number, unit: WeightUnit) => round2(grams / GRAMS_PER[unit]);
export const toMetres = (value: number, unit: DistanceUnit) => Math.round(value * METRES_PER[unit]);
export const fromMetres = (metres: number, unit: DistanceUnit) => round2(metres / METRES_PER[unit]);

/** The smallest jump most gyms can load: a pair of 1.25 kg or 2.5 lb plates. */
export const WEIGHT_STEP: Record<WeightUnit, number> = { kg: 2.5, lb: 5 };
/** An empty Olympic bar. */
export const BAR_WEIGHT: Record<WeightUnit, number> = { kg: 20, lb: 45 };

const pad = (n: number) => String(n).padStart(2, "0");

/** 95 → "1:35", 3725 → "1:02:05". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(s / 3_600);
  const minutes = Math.floor((s % 3_600) / 60);
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(s % 60)}` : `${minutes}:${pad(s % 60)}`;
}

/** For whole workouts, where seconds are noise: "45 min", "1 h 5 min". */
export function formatMinutes(ms: number): string {
  const total = Math.max(1, Math.round(ms / 60_000));
  if (total < 60) return `${total} min`;
  return total % 60 ? `${Math.floor(total / 60)} h ${total % 60} min` : `${total / 60} h`;
}

/** For estimates, where decimals would claim more than anyone knows. */
export const formatRoughWeight = (grams: number, unit: WeightUnit) => `${Math.round(grams / GRAMS_PER[unit]).toLocaleString()} ${unit}`;
export const formatWeight = (grams: number, unit: WeightUnit) => `${fromGrams(grams, unit).toLocaleString()} ${unit}`;
export const formatDistance = (metres: number, unit: DistanceUnit) => `${fromMetres(metres, unit).toLocaleString()} ${unit}`;

/** Speeds are stored in metres per hour. */
export const formatSpeed = (metresPerHour: number, unit: DistanceUnit) =>
  `${(metresPerHour / METRES_PER[unit]).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${unit === "km" ? "km/h" : "mph"}`;

/** Seconds per kilometre or mile. */
export const paceOf = (metres: number, seconds: number, unit: DistanceUnit) => seconds / (metres / METRES_PER[unit]);

/** Most of the world trains in kg and km; the US in lb and miles. */
export function unitsForLocale(locale: string): Pick<Settings, "weightUnit" | "distanceUnit"> {
  return /-US$/i.test(locale) ? { weightUnit: "lb", distanceUnit: "mi" } : { weightUnit: "kg", distanceUnit: "km" };
}
