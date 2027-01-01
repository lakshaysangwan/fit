const MAX_CHARS = 7;

/** Reads "62,5" and "62.5" alike. Anything that is not a number counts as empty. */
export function readNumber(text: string): number | null {
  const value = Number.parseFloat(text.replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

/**
 * What stays in a number field while typing. A whole number ends at the decimal point, so "8.5" becomes 8 and never 85.
 * The point itself stays visible, so the digits after it are not taken for part of the number.
 */
export function cleanNumber(text: string, hasDecimals: boolean): string {
  const clean = text.replace(/[^0-9.,]/g, "").slice(0, MAX_CHARS);
  return hasDecimals ? clean : clean.replace(/([.,]).*$/, "$1");
}

export type TimeUnit = "hours" | "minutes" | "seconds";
export type TimeTexts = Record<TimeUnit, string>;
export const SECONDS_IN: Record<TimeUnit, number> = { hours: 3_600, minutes: 60, seconds: 1 };

const pad = (value: number) => String(value).padStart(2, "0");

/** What to show in the boxes of a time field. Without an hours box, minutes simply go past 59. */
export function timeTexts(totalS: number | null, hasHours: boolean): TimeTexts {
  if (totalS === null) return { hours: "", minutes: "", seconds: "" };
  const hours = hasHours ? Math.floor(totalS / SECONDS_IN.hours) : 0;
  const minutes = Math.floor((totalS - hours * SECONDS_IN.hours) / SECONDS_IN.minutes);
  return { hours: hasHours ? String(hours) : "", minutes: hasHours ? pad(minutes) : String(minutes), seconds: pad(totalS % SECONDS_IN.minutes) };
}

/** The time in those boxes. 75 in the seconds box counts as 75 seconds, so it rolls into the minutes. */
export function readTime(texts: TimeTexts): number | null {
  const values = Object.entries(texts).map(([unit, text]) => ({ unit: unit as TimeUnit, value: readNumber(text) }));
  if (values.every(({ value }) => value === null)) return null;
  return values.reduce((sum, { unit, value }) => sum + Math.trunc(value ?? 0) * SECONDS_IN[unit], 0);
}
