import { describe, expect, it } from "vitest";
import type { Settings } from "@shared/schemas";
import { barFor, BARS, countInWords, hasPlates, MAX_PLATE_SIZES, NO_BAR, PLATE_SIZES, plateColor, plateSizes, platesFor, readPlateSize, sideInWords, sideWeight, splitInWords, startBarFor, switchPlate, totalGrams } from "@/lib/plates";
import { fromGrams, toGrams, type WeightUnit } from "@/lib/units";

/** Per unit: the smallest jump its plates can make (one of the smallest on each side), and more than anyone lifts. */
const RANGES: [WeightUnit, number, number][] = [
  ["kg", 2.5, 500],
  ["lb", 5, 1_100],
];

describe("adding up a bar", () => {
  it("counts the plates on both sides", () => {
    expect(totalGrams({ bar: 20, perSide: [20, 10] }, "kg")).toBe(80_000);
    expect(totalGrams({ bar: 20, perSide: [] }, "kg")).toBe(20_000);
    expect(totalGrams({ bar: NO_BAR, perSide: [25, 1.25] }, "kg")).toBe(52_500);
    expect(totalGrams({ bar: NO_BAR, perSide: [] }, "lb")).toBe(0);
  });

  it("does not drift in pounds, however many plates are on", () => {
    for (let count = 0; count <= 12; count++) {
      const grams = totalGrams({ bar: 45, perSide: Array.from({ length: count }, () => 45) }, "lb");
      expect(grams).toBe(toGrams(45 + 90 * count, "lb"));
      expect(fromGrams(grams, "lb")).toBe(45 + 90 * count);
    }
  });
});

describe("plates for a weight", () => {
  it("puts the largest plates on first, with the usual sizes", () => {
    expect(platesFor(102_500, 20, "kg")).toEqual({ perSide: [25, 15, 1.25], leftoverG: 0 });
    expect(platesFor(toGrams(315, "lb"), 45, "lb")).toEqual({ perSide: [45, 45, 45], leftoverG: 0 });
    expect(platesFor(toGrams(185, "lb"), 45, "lb")).toEqual({ perSide: [45, 25], leftoverG: 0 });
  });

  it.each(RANGES)("makes every loadable weight exactly in %s, with every bar", (unit, step, max) => {
    for (const bar of BARS[unit]) {
      for (let total = bar; total <= max; total += step) {
        const weightG = toGrams(total, unit);
        const { perSide, leftoverG } = platesFor(weightG, bar, unit);
        expect([total, leftoverG, totalGrams({ bar, perSide }, unit)]).toEqual([total, 0, weightG]);
        expect(perSide).toEqual(perSide.toSorted((a, b) => b - a));
      }
    }
  });

  it.each(RANGES)("gets back to the same side weight in %s with one of every size on", (unit) => {
    const bar = BARS[unit][0]!;
    const { perSide, leftoverG } = platesFor(totalGrams({ bar, perSide: PLATE_SIZES[unit] }, unit), bar, unit);
    // Two small plates may come back as one larger one, so this compares weights and not the plates themselves.
    expect([sideWeight(perSide), leftoverG]).toEqual([sideWeight(PLATE_SIZES[unit]), 0]);
  });

  it("says what is left over when the plates cannot make it", () => {
    expect(platesFor(61_000, 20, "kg")).toEqual({ perSide: [20], leftoverG: 1_000 });
    expect(platesFor(toGrams(137, "lb"), 45, "lb")).toEqual({ perSide: [45], leftoverG: toGrams(137, "lb") - toGrams(135, "lb") });
  });

  it("has no plates for an empty bar, and nothing at all for zero without a bar", () => {
    expect(platesFor(20_000, 20, "kg")).toEqual({ perSide: [], leftoverG: 0 });
    expect(platesFor(0, NO_BAR, "kg")).toEqual({ perSide: [], leftoverG: 0 });
  });

  it("reports less than nothing left when the bar alone is too heavy", () => {
    expect(platesFor(12_500, 20, "kg")).toEqual({ perSide: [], leftoverG: -7_500 });
    expect(platesFor(0, 20, "kg")).toEqual({ perSide: [], leftoverG: -20_000 });
  });
});

describe("plates for a weight, with a gym's own sizes", () => {
  const sideFor = (side: number, sizes: number[], unit: WeightUnit = "kg") => platesFor(totalGrams({ bar: BARS[unit][0]!, perSide: [side] }, unit), BARS[unit][0]!, unit, sizes);

  it("finds a way that taking the largest first would miss", () => {
    expect(sideFor(15, [12.5, 7.5])).toEqual({ perSide: [7.5, 7.5], leftoverG: 0 });
    expect(sideFor(30, [25, 10], "lb")).toEqual({ perSide: [10, 10, 10], leftoverG: 0 });
  });

  it("takes as few plates as possible, and the larger ones when that makes no difference", () => {
    expect(sideFor(40, [25, 20, 1.25]).perSide).toEqual([20, 20]);
    expect(sideFor(17.5, [15, 10, 7.5, 2.5]).perSide).toEqual([15, 2.5]);
    expect(sideFor(70, [45, 35, 25], "lb").perSide).toEqual([45, 25]);
  });

  it("does without a size that is switched off", () => {
    expect(sideFor(15, [25, 20, 12.5, 10, 7.5, 5, 2.5]).perSide).toEqual([12.5, 2.5]);
    expect(sideFor(35, [45, 25, 10, 5], "lb").perSide).toEqual([25, 10]);
  });

  it("comes as close as it can, and says what is missing", () => {
    expect(sideFor(16, [12.5, 7.5])).toEqual({ perSide: [7.5, 7.5], leftoverG: 2_000 });
    expect(sideFor(5, [12.5, 7.5])).toEqual({ perSide: [], leftoverG: 10_000 });
  });

  it("is not thrown off by decimals", () => {
    expect(sideFor(0.3, [0.1])).toEqual({ perSide: [0.1, 0.1, 0.1], leftoverG: 0 });
    expect(sideFor(20.75, [20, 0.75])).toEqual({ perSide: [20, 0.75], leftoverG: 0 });
    expect(sideFor(47.27, [45, 2.27], "lb")).toEqual({ perSide: [45, 2.27], leftoverG: 0 });
  });

  it("handles the heaviest bar with sizes that share nothing", () => {
    const { perSide, leftoverG } = platesFor(1_000_000, 20, "kg", [24.99, 19.97, 7.01, 0.13]);
    expect(leftoverG).toBe(0);
    expect(totalGrams({ bar: 20, perSide }, "kg")).toBe(1_000_000);
  });
});

describe("a gym's own sizes", () => {
  const usual: Settings = { weightUnit: "kg", distanceUnit: "km", restS: 90 };

  it("are the usual ones until something changes", () => {
    expect(plateSizes(usual, "kg")).toEqual(PLATE_SIZES.kg);
    expect(plateSizes({ plates: { kg: [] } }, "kg")).toEqual(PLATE_SIZES.kg);
  });

  it("keep their order, and keep the other settings and the other unit", () => {
    const added = switchPlate(switchPlate(usual, "kg", 0.75, true), "kg", 15, false);
    expect(added).toEqual({ ...usual, plates: { kg: [25, 20, 12.5, 10, 7.5, 5, 2.5, 1.25, 0.75] } });
    expect(switchPlate(added, "lb", 35, false).plates).toEqual({ kg: added.plates!.kg, lb: [45, 25, 10, 5, 2.5] });
  });

  it("never add one twice", () => {
    expect(switchPlate(usual, "kg", 20, true).plates?.kg).toEqual(PLATE_SIZES.kg);
  });

  it("always leave one on, and stop at the most the server takes", () => {
    const one: Settings = { ...usual, plates: { kg: [20] } };
    expect(switchPlate(one, "kg", 20, false)).toBe(one);
    const full: Settings = { ...usual, plates: { kg: Array.from({ length: MAX_PLATE_SIZES }, (_, i) => i + 1) } };
    expect(switchPlate(full, "kg", 50, true)).toBe(full);
  });

  it("are read in hundredths, and only when such a plate can exist", () => {
    expect([0.75, 12.504, 100].map(readPlateSize)).toEqual([0.75, 12.5, 100]);
    expect([null, 0, 0.001, 100.5].map(readPlateSize)).toEqual([null, null, null, null]);
  });
});

describe("what an exercise starts with", () => {
  it("is a bar only for what is lifted with one, and always one that can be chosen", () => {
    expect(startBarFor("barbell", "kg")).toBe(20);
    expect(startBarFor("machine", "kg")).toBe(NO_BAR);
    expect(startBarFor("cable", "lb")).toBe(NO_BAR);
    for (const unit of ["kg", "lb"] as const) expect(BARS[unit]).toContain(startBarFor("e-z curl bar", unit));
  });

  it("has no plates to count for things that weigh what they weigh", () => {
    expect(["barbell", "machine", "cable", ""].map(hasPlates)).toEqual([true, true, true, true]);
    expect(["kettlebells", "bands"].map(hasPlates)).toEqual([false, false]);
  });

  it("says what goes on each side, if plates can make it", () => {
    expect(sideInWords(82_500, 20, "kg")).toBe("25 + 5 + 1.25");
    expect(sideInWords(20_000, 20, "kg")).toBeNull();
    expect(sideInWords(61_000, 20, "kg")).toBeNull();
  });
});

describe("choosing a bar", () => {
  it("keeps the bar asked for while the weight allows it", () => {
    expect(barFor(60_000, "kg")).toBe(20);
    expect(barFor(60_000, "kg", 15)).toBe(15);
    expect(barFor(60_000, "kg", NO_BAR)).toBe(NO_BAR);
    expect(barFor(toGrams(45, "lb"), "lb")).toBe(45);
  });

  it("takes a lighter bar for a light weight, and none below the lightest", () => {
    expect(barFor(17_500, "kg")).toBe(15);
    expect(barFor(12_500, "kg")).toBe(10);
    expect(barFor(5_000, "kg")).toBe(NO_BAR);
    expect(barFor(0, "lb")).toBe(NO_BAR);
  });
});

describe("plate colours", () => {
  const channelsOf = (color: string) => [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
  const luminance = (color: string) => {
    const [r, g, b] = channelsOf(color).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
  const distance = (a: string, b: string) => Math.hypot(...channelsOf(a).map((channel, i) => channel - channelsOf(b)[i]!));
  const full = Array.from({ length: MAX_PLATE_SIZES }, (_, i) => MAX_PLATE_SIZES - i);
  const SETS: [string, readonly number[]][] = [["kg", PLATE_SIZES.kg], ["lb", PLATE_SIZES.lb], ["own", [30, 20, 12.5, 0.75]], ["two", [20, 10]], ["as many as there can be", full]];
  const RED = "#c62828";
  const LIGHT = "#fff6dc";

  it.each(SETS)("go from light to red, with a readable number on each: %s", (_name, sizes) => {
    const colors = sizes.map((size) => plateColor(size, sizes));
    expect(colors[0]!.fill).toBe(RED);
    expect(colors.at(-1)!.fill).toBe(LIGHT);
    for (const { fill, ink } of colors) expect(contrast(fill, ink)).toBeGreaterThanOrEqual(4.5);
    for (let i = 1; i < colors.length; i++) {
      expect(luminance(colors[i]!.fill)).toBeGreaterThan(luminance(colors[i - 1]!.fill));
      expect(distance(colors[i]!.fill, colors[i - 1]!.fill)).toBeGreaterThan(12);
    }
  });

  it("is red for the only size there is", () => {
    expect(plateColor(5, [5]).fill).toBe(RED);
  });
});

describe("a count of plates in words", () => {
  it.each([
    [6, true, "6 plates in total, 3 on each side"],
    [7, true, "7 plates in total, 4 on one side and 3 on the other"],
    [1, true, "1 plate in total, on one side"],
    [6, false, "6 plates in total"],
    [0, true, "Count the plates on all sides together."],
  ])("%i plates, with a bar: %s", (plates, hasBar, text) => {
    expect(countInWords(plates, hasBar)).toBe(text);
  });

  it("does not guess the sides of a machine", () => {
    expect(splitInWords(6, false)).toBeNull();
  });
});
