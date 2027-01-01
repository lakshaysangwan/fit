const dayOnly = (at: number) => new Date(at).setHours(0, 0, 0, 0);

const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
const shortDay = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const dayWithYear = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
const month = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const fullDay = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" });
const fullDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const shortMonth = new Intl.DateTimeFormat(undefined, { month: "short" });
const monthLetter = new Intl.DateTimeFormat(undefined, { month: "narrow" });
const shortMonthWithYear = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric" });
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export const formatTime = (at: number) => time.format(at);
export const formatMonth = (at: number) => month.format(at);
export const formatFullDay = (at: number) => fullDay.format(at);
export const formatFullDate = (at: number) => fullDate.format(at);
export const formatWeekday = (at: number) => weekday.format(at);
export const formatShortDay = (at: number) => shortDay.format(at);
export const formatShortMonth = (at: number) => shortMonth.format(at);
export const formatMonthLetter = (at: number) => monthLetter.format(at);
export const formatShortMonthWithYear = (at: number) => shortMonthWithYear.format(at);

/** Long enough ago that the day and month alone could mean this year or last. */
const NEEDS_YEAR_MS = 300 * 86_400_000;
const needsYear = (at: number, now: number) => now - at >= NEEDS_YEAR_MS;

export function formatDay(at: number, now = Date.now()): string {
  return needsYear(at, now) ? dayWithYear.format(at) : day.format(at);
}

/** "1–10 Dec". Both ends are part of it. */
export function formatSpan(first: number, last: number, now = Date.now()): string {
  if (needsYear(first, now)) return dayWithYear.formatRange(first, last);
  // `formatRange` would add both years to a week that runs into January.
  const isSameYear = new Date(first).getFullYear() === new Date(last).getFullYear();
  return isSameYear ? shortDay.formatRange(first, last) : `${shortDay.format(first)} – ${shortDay.format(last)}`;
}

/** "today", "yesterday", "5 days ago", then the date. */
export function formatAgo(at: number, now = Date.now()): string {
  const days = Math.round((dayOnly(now) - dayOnly(at)) / 86_400_000);
  if (days < 14) return relative.format(-days, "day");
  return formatDay(at, now);
}

/* ---------- Date and time fields ---------- */

const pad = (n: number) => String(n).padStart(2, "0");

/** The values of `<input type="date">` and `<input type="time">`, in local time. */
export function toFields(at: number): { date: string; time: string } {
  const d = new Date(at);
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

/** Null while either field is empty or not a real date. */
export function fromFields(date: string, clock: string): number | null {
  const at = new Date(`${date}T${clock}`).getTime();
  return date && clock && !Number.isNaN(at) ? at : null;
}
