import { describe, expect, it } from "vitest";
import { axisFor, bucketLabels, dateMarks } from "@/lib/axis";
import { bucketsOf, periodOf, type PeriodKind } from "@/lib/periods";

const METRIC = { weightUnit: "kg", distanceUnit: "km" } as const;
const US = { weightUnit: "lb", distanceUnit: "mi" } as const;
const labels = ({ marks }: ReturnType<typeof axisFor>) => marks.map((mark) => mark.label);
const date = (year: number, month: number, day: number) => new Date(year, month - 1, day, 18).getTime();

describe("the marks up the side", () => {
  it("are round numbers around the values", () => {
    expect(labels(axisFor([60_000, 72_500], { quantity: "weight", units: METRIC }))).toEqual(["60 kg", "65 kg", "70 kg", "75 kg"]);
    expect(labels(axisFor([12_000_000], { quantity: "weight", units: METRIC, fromZero: true }))).toEqual(["0", "5,000 kg", "10,000 kg", "15,000 kg"]);
    expect(labels(axisFor([120_000_000], { quantity: "weight", units: METRIC, fromZero: true }))).toEqual(["0", "50 t", "100 t", "150 t"]);
    expect(labels(axisFor([1_500, 2_700], { quantity: "duration", units: METRIC }))).toEqual(["25 min", "30 min", "35 min", "40 min", "45 min"]);
  });

  it("are round in the unit that is shown, not the one that is stored", () => {
    expect(labels(axisFor([5_000, 16_093], { quantity: "distance", units: US }))).toEqual(["2 mi", "4 mi", "6 mi", "8 mi", "10 mi"]);
    expect(labels(axisFor([100_000], { quantity: "weight", units: US, fromZero: true }))).toEqual(["0", "100 lb", "200 lb", "300 lb"]);
  });

  it.each([
    [[7, 7, 7]],
    [[6, 7]],
    [[1]],
    [[3, 4, 9]],
  ])("never repeat a small whole number, such as plates: %j", (values) => {
    const marks = labels(axisFor(values, { quantity: "count", units: METRIC }));
    expect(new Set(marks).size).toBe(marks.length);
    expect(marks.every((mark) => /^\d+$/.test(mark))).toBe(true);
  });

  it("start at zero for bars, and keep every value inside", () => {
    const axis = axisFor([3_200, 8_400, 0], { quantity: "distance", units: METRIC, fromZero: true });
    expect(axis.marks[0]).toEqual({ label: "0", at: 0 });
    expect(axis.place(0)).toBe(0);
    for (const value of [3_200, 8_400]) expect(axis.place(value)).toBeGreaterThan(0);
    expect(axis.place(8_400)).toBeLessThanOrEqual(1);
  });

  it("put a faster pace higher", () => {
    const axis = axisFor([360, 320], { quantity: "pace", units: METRIC, flipped: true });
    expect(axis.place(320)).toBeGreaterThan(axis.place(360));
    expect(axis.marks[0]!.at).toBe(1);
    expect(labels(axis).every((mark) => /^\d+:\d\d$/.test(mark))).toBe(true);
  });

  it("show a small change as a small change", () => {
    const axis = axisFor([100_000, 101_000], { quantity: "weight", units: METRIC });
    expect(axis.place(101_000) - axis.place(100_000)).toBeLessThan(0.2);
  });
});

describe("the dates along the bottom", () => {
  const bucketsFor = (kind: PeriodKind, now: number, firstAt: number | null = null) => bucketsOf(periodOf({ kind, on: null }, now, firstAt));

  it("name every day of a week, every month of a year and some days of a month", () => {
    expect(bucketLabels(bucketsFor("week", date(2027, 3, 11))).filter(Boolean)).toHaveLength(7);
    expect(bucketLabels(bucketsFor("year", date(2027, 3, 11))).filter(Boolean)).toHaveLength(12);
    expect(bucketLabels(bucketsFor("month", date(2027, 3, 11))).filter(Boolean)).toEqual(["1", "8", "15", "22", "29"]);
  });

  it("name the years once there are more months than one year has", () => {
    expect(bucketLabels(bucketsFor("all", date(2027, 3, 11), date(2025, 5, 2))).filter(Boolean)).toEqual(["2026", "2027"]);
  });

  it("carry the year over a long time, and never say the same twice", () => {
    const long = dateMarks(date(2025, 3, 5), date(2027, 1, 1)).map((mark) => mark.label);
    expect(long.length).toBeGreaterThanOrEqual(3);
    expect(long.every((label) => /\d{4}$/.test(label))).toBe(true);
    for (const days of [1, 2, 3, 10, 200, 329, 400, 2_000]) {
      const marks = dateMarks(date(2025, 3, 5), date(2025, 3, 5 + days));
      expect(new Set(marks.map((mark) => mark.label)).size).toBe(marks.length);
      expect(marks.length).toBeLessThanOrEqual(5);
      expect(marks.every(({ at }) => at >= 0 && at <= 1)).toBe(true);
    }
  });

  it("put a single workout in the middle", () => {
    expect(dateMarks(date(2027, 1, 4), date(2027, 1, 4))).toMatchObject([{ at: 0.5 }]);
  });
});
