import { afterEach, describe, expect, it, vi } from "vitest";
import { bucketsOf, hasEarlier, inPeriod, periodLabel, periodOf, rangeBefore, rangeLabel, stepPeriod, type PeriodKind } from "@/lib/periods";

const at = (year: number, month: number, day: number, hour = 0) => new Date(year, month - 1, day, hour).getTime();
const range = (from: number, to: number) => ({ from, to });
const current = (kind: PeriodKind, now: number, firstAt: number | null = null) => periodOf({ kind, on: null }, now, firstAt);

/** A Thursday. */
const NOW = at(2027, 3, 11, 18);

afterEach(() => vi.unstubAllEnvs());

describe("the chosen period", () => {
  it("covers whole days of the calendar, weeks from Monday", () => {
    expect(current("week", NOW)).toMatchObject(range(at(2027, 3, 8), at(2027, 3, 15)));
    expect(current("month", NOW)).toMatchObject(range(at(2027, 3, 1), at(2027, 4, 1)));
    expect(current("year", NOW)).toMatchObject(range(at(2027, 1, 1), at(2028, 1, 1)));
    expect(current("all", NOW, at(2025, 6, 3, 20))).toMatchObject(range(at(2025, 6, 3), at(2027, 3, 12)));
    expect(current("all", NOW)).toMatchObject(range(at(2027, 3, 11), at(2027, 3, 12)));
  });

  it("keeps Sunday in the week that began on Monday", () => {
    expect(current("week", at(2027, 3, 14, 23))).toMatchObject(range(at(2027, 3, 8), at(2027, 3, 15)));
  });

  it("steps back and forth, across years, and follows the calendar again once back at today", () => {
    const january = periodOf({ kind: "month", on: at(2027, 1, 20) }, NOW, null);
    expect(january).toMatchObject({ isCurrent: false, from: at(2027, 1, 1) });
    expect(stepPeriod(january, -1, NOW)).toEqual({ kind: "month", on: at(2026, 12, 1) });
    expect(stepPeriod(periodOf({ kind: "month", on: at(2027, 2, 1) }, NOW, null), 1, NOW)).toEqual({ kind: "month", on: null });
    expect(stepPeriod(current("week", NOW), -1, NOW)).toEqual({ kind: "week", on: at(2027, 3, 1) });
    expect(stepPeriod(current("year", NOW), -1, NOW)).toEqual({ kind: "year", on: at(2026, 1, 1) });
  });

  it("does not step back past the first workout", () => {
    const march = current("month", NOW);
    expect(hasEarlier(march, at(2027, 2, 28, 23))).toBe(true);
    expect(hasEarlier(march, at(2027, 3, 1, 7))).toBe(false);
    expect(hasEarlier(march, null)).toBe(false);
    expect(hasEarlier(current("all", NOW, at(2025, 1, 1)), at(2025, 1, 1))).toBe(false);
  });
});

describe("what a period is compared with", () => {
  it("is the whole period before, once the period is over", () => {
    const february = periodOf({ kind: "month", on: at(2027, 2, 10) }, NOW, null);
    expect(rangeBefore(february, NOW)).toEqual(range(at(2027, 1, 1), at(2027, 2, 1)));
    expect(rangeLabel(rangeBefore(february, NOW)!, february)).toBe(periodLabel(periodOf({ kind: "month", on: at(2027, 1, 1) }, NOW, null)));
  });

  it("is only the same days of it while the period is still running", () => {
    expect(rangeBefore(current("month", NOW), NOW)).toEqual(range(at(2027, 2, 1), at(2027, 2, 12)));
    expect(rangeBefore(current("week", NOW), NOW)).toEqual(range(at(2027, 3, 1), at(2027, 3, 5)));
    expect(rangeBefore(current("year", NOW), NOW)).toEqual(range(at(2026, 1, 1), at(2026, 3, 12)));
  });

  it("stops at the end of a shorter month", () => {
    const lastDay = at(2027, 3, 31, 9);
    expect(rangeBefore(current("month", lastDay), lastDay)).toEqual(range(at(2027, 2, 1), at(2027, 3, 1)));
    const leapDay = at(2028, 2, 29, 9);
    expect(rangeBefore(current("year", leapDay), leapDay)).toEqual(range(at(2027, 1, 1), at(2027, 3, 1)));
  });

  it("compares January with December of the year before", () => {
    const third = at(2027, 1, 3, 9);
    expect(rangeBefore(current("month", third), third)).toEqual(range(at(2026, 12, 1), at(2026, 12, 4)));
  });

  it.each<[PeriodKind, number, boolean]>([
    ["month", at(2027, 1, 2, 23), false],
    ["month", at(2027, 1, 3, 0), true],
    ["year", at(2027, 1, 13, 23), false],
    ["year", at(2027, 1, 14, 0), true],
    ["week", at(2027, 1, 4, 0), true],
  ])("waits until a running %s has a few days", (kind, now, isCompared) => expect(rangeBefore(current(kind, now), now) !== null).toBe(isCompared));

  it("is nothing for all time", () => {
    expect(rangeBefore(current("all", NOW), NOW)).toBeNull();
  });
});

describe("clock changes", () => {
  it.each([
    ["America/New_York", at(2027, 3, 17, 12), 23],
    ["Europe/London", at(2027, 11, 3, 12), 25],
  ])("keeps every day whole in %s", (zone) => {
    vi.stubEnv("TZ", zone);
    const isNewYork = zone === "America/New_York";
    // The week before this moment ends with a Sunday of 23 hours in New York, and one of 25 in London.
    const now = isNewYork ? at(2027, 3, 17, 12) : at(2027, 11, 3, 12);
    const changeDay = isNewYork ? [at(2027, 3, 14), at(2027, 3, 15)] : [at(2027, 10, 31), at(2027, 11, 1)];
    expect((changeDay[1]! - changeDay[0]!) / 3_600_000).toBe(isNewYork ? 23 : 25);

    const week = periodOf(stepPeriod(current("week", now), -1, now), now, null);
    expect(week.to).toBe(changeDay[1]);
    const { ranges } = bucketsOf(week);
    expect(ranges).toHaveLength(7);
    expect(ranges.at(-1)).toEqual(range(changeDay[0]!, changeDay[1]!));
    expect(ranges.every(({ from }) => new Date(from).getHours() === 0)).toBe(true);
  });

  it("copes with a day that has no midnight", () => {
    vi.stubEnv("TZ", "America/Santiago");
    const sunday = at(2026, 9, 6, 20);
    expect(new Date(at(2026, 9, 6)).getHours()).toBe(1);
    const { ranges } = bucketsOf(current("week", sunday));
    expect(ranges.map(({ from }) => new Date(from).getDate())).toEqual([31, 1, 2, 3, 4, 5, 6]);
    expect(ranges.at(-1)!.to).toBe(at(2026, 9, 7));
  });
});

describe("the bars of a chart", () => {
  it("are days in a week or month, months in a year", () => {
    expect(bucketsOf(current("week", NOW))).toMatchObject({ step: "day", ranges: { length: 7 } });
    expect(bucketsOf(current("month", NOW))).toMatchObject({ step: "day", ranges: { length: 31 } });
    expect(bucketsOf(current("year", NOW))).toMatchObject({ step: "month", ranges: { length: 12 } });
  });

  it("get longer as there is more to show", () => {
    expect(bucketsOf(current("all", NOW, at(2027, 2, 1)))).toMatchObject({ step: "week", ranges: { length: 6 } });
    expect(bucketsOf(current("all", NOW, at(2025, 3, 20)))).toMatchObject({ step: "month", ranges: { length: 25 } });
    expect(bucketsOf(current("all", NOW, at(2022, 3, 20)))).toMatchObject({ step: "year", ranges: { length: 6 } });
  });

  it("follow each other without gaps", () => {
    const { ranges } = bucketsOf(current("all", NOW, at(2025, 3, 20)));
    for (const [i, { from }] of ranges.entries()) if (i > 0) expect(from).toBe(ranges[i - 1]!.to);
  });
});

it("says which period a sentence is about", () => {
  expect(inPeriod(current("week", NOW))).toBe("this week");
  expect(inPeriod(periodOf({ kind: "year", on: at(2026, 5, 1) }, NOW, null))).toBe("in 2026");
  expect(inPeriod(current("all", NOW, NOW))).toBe("so far");
});
