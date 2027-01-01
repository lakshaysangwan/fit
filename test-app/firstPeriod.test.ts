import { describe, expect, it } from "vitest";
import { periodLabel, periodOf, stepPeriod, type PeriodChoice } from "@/lib/periods";
import { firstChoice, otherKind } from "@/lib/progress";

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date).getTime();
const TODAY = day(2027, 1, 2);
const LATEST = day(2026, 12, 20);
const shown = (choice: PeriodChoice, now = TODAY) => periodOf(choice, now, day(2026, 3, 1));
const label = (choice: PeriodChoice) => periodLabel(shown(choice));

describe("the period a screen opens on", () => {
  it("is the latest one with a workout in it", () => {
    expect(label(firstChoice("month", LATEST, TODAY))).toBe("December 2026");
    expect(label(firstChoice("year", LATEST, TODAY))).toBe("2026");
  });

  it("is today's, and follows the calendar, when that has a workout or there are none at all", () => {
    expect(firstChoice("month", day(2027, 1, 1), TODAY)).toEqual({ kind: "month", on: null });
    expect(firstChoice("month", null, TODAY)).toEqual({ kind: "month", on: null });
    expect(firstChoice("all", LATEST, TODAY)).toEqual({ kind: "all", on: null });
  });

  it("leads on to the current one", () => {
    expect(stepPeriod(shown(firstChoice("month", LATEST, TODAY)), 1, TODAY)).toEqual({ kind: "month", on: null });
  });
});

describe("changing from one kind of period to another", () => {
  it("goes to the latest workout while that is on screen", () => {
    const all = shown({ kind: "all", on: null });
    expect(label(otherKind("month", all, LATEST, TODAY))).toBe("December 2026");
    expect(shown(otherKind("week", shown({ kind: "month", on: LATEST }), LATEST, TODAY)).from).toBe(day(2026, 12, 14));
  });

  it("otherwise stays where the person went", () => {
    expect(otherKind("week", shown({ kind: "month", on: null }), LATEST, TODAY)).toEqual({ kind: "week", on: null });
    expect(otherKind("week", shown({ kind: "month", on: day(2026, 6, 10) }), LATEST, TODAY)).toEqual({ kind: "week", on: day(2026, 6, 1) });
  });
});
