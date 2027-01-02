import { DAYS_IN_WEEK } from "@shared/plan";
import { startOfWeek } from "./training";
import { isDayFull, type Days, type Place, type Session, type Week } from "./week";

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SHORT_DAY_LETTERS = 3;
export const dayName = (day: number) => DAY_NAMES[day] ?? "";
export const shortDayName = (day: number) => dayName(day).slice(0, SHORT_DAY_LETTERS);

type NameOf = (routineId: string) => string;

/** "A", "A and B", "A, B and C". */
const list = new Intl.ListFormat("en-GB", { type: "conjunction" });
export const listNames = (names: string[]) => list.format(names);
const unique = (names: string[]) => [...new Set(names)];

/** The date of a weekday in the week that holds `now`. Counts days, not hours, so clock changes do no harm. */
export function dateOfDay(day: number, now: number): Date {
  const date = startOfWeek(now);
  date.setDate(date.getDate() + day);
  return date;
}

const dayAndMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
export const formatDate = (date: Date) => dayAndMonth.format(date);

/** "4 to 10 January", or "28 December to 3 January". */
export function weekRange(now: number): string {
  const [from, to] = [dateOfDay(0, now), dateOfDay(DAYS_IN_WEEK - 1, now)];
  return `${from.getMonth() === to.getMonth() ? from.getDate() : formatDate(from)} to ${formatDate(to)}`;
}

/** "today", "tomorrow", or the day's name. */
export function whenText(day: number, today: number): string {
  if (day === today) return "today";
  return day === today + 1 ? "tomorrow" : dayName(day);
}

/** When the next session is. A day of next week always gets its name, except when that is tomorrow. */
export function nextText({ day, nextWeek }: { day: number; nextWeek: boolean }, today: number): string {
  const text = whenText(nextWeek ? day + DAYS_IN_WEEK : day, today);
  if (text) return text === "tomorrow" ? text : `on ${text}`;
  return day >= today ? `on ${dayName(day)} next week` : `on ${dayName(day)}`;
}

/** "Monday, Wednesday and Friday". */
export const daysInWords = (days: readonly unknown[][]) => listNames(days.flatMap((items, day) => (items.length ? [dayName(day)] : [])));

/** More names than this make a sentence nobody reads. */
const MAX_NAMES = 3;

/** "Push and Pull are still open from Monday and Tuesday." */
export function stillOpenText(open: Session[], nameOf: NameOf): string {
  const names = unique(open.map((s) => nameOf(s.routineId)));
  const subject = names.length > MAX_NAMES ? `${open.length} sessions are` : `${listNames(names)} ${names.length === 1 ? "is" : "are"}`;
  return `${subject} still open from ${listNames(unique(open.map((s) => dayName(s.day))))}.`;
}

/** What is on a day, for choosing where to move something: "has Pull", "rest day" or "full, has Pull, Push…". */
export function dayText(days: Days, day: number, nameOf: NameOf): string {
  const names = (days[day] ?? []).map(nameOf);
  if (!names.length) return "rest day";
  return isDayFull(days, day) ? `full, has ${listNames(names)}` : `has ${listNames(names)}`;
}

/** Why a routine cannot go on a day: "Push is already on Monday. You can add it to another day." */
export const alreadyOnText = (name: string, day: number, verb: "add" | "move") => `${name} is already on ${dayName(day)}. You can ${verb} it to another day.`;

/** "Push moved to Thursday. Thursday now has Pull and Push." */
export function movedText(days: Days, { day, index }: Place, nameOf: NameOf): string {
  const ids = days[day] ?? [];
  const name = nameOf(ids[index] ?? "");
  const all = ids.length > 1 ? ` ${dayName(day)} now has ${listNames(ids.map(nameOf))}.` : "";
  return `${name} moved to ${dayName(day)}.${all}`;
}

const COUNTS = ["none", "one", "two", "three", "four", "five", "six"];

/** "3 days left for 4 sessions. Keep three of them." */
export function tooManyText({ sessions, tooMany, daysLeft }: { sessions: number; tooMany: number; daysLeft: number }): string {
  const fits = sessions - tooMany;
  const choose = `Keep ${COUNTS[fits] ?? fits} of them.`;
  // Days that take two sessions would make the first wording wrong.
  if (fits !== daysLeft) return `Only ${fits} of ${sessions} sessions still fit this week. ${choose}`;
  return `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left for ${sessions} sessions. ${choose}`;
}

/** For what still has no day after the choice. It happens when that routine was already done today, as it cannot go there again. */
export function noDayLeftText(leftovers: Session[], nameOf: (routineId: string) => string): string {
  const names = unique(leftovers.map((s) => nameOf(s.routineId)));
  return `There is no day left for ${listNames(names)} either, so ${leftovers.length === 1 ? "it is" : "they are"} left out too.`;
}

/** Where a session was, when catching up moves it: "was Monday". Empty when it stays where it is. */
export const wasText = ({ session, to }: { session: Session; to: number }, { today }: Pick<Week, "today">) =>
  session.day === to ? "" : `was ${session.day === today ? "today" : dayName(session.day)}`;
