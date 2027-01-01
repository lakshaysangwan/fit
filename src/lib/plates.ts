import { MAX_PLATE_SIZE, type Settings } from "@shared/schemas";
import { BAR_WEIGHT, fromGrams, toGrams, type WeightUnit } from "./units";

/** No bar at all, for machines that plates are hung on directly. */
export const NO_BAR = 0;

/** The sizes found in most gyms, heaviest first. */
export const PLATE_SIZES: Record<WeightUnit, readonly number[]> = { kg: [25, 20, 15, 12.5, 10, 7.5, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
/** As many as the server accepts. */
export const MAX_PLATE_SIZES = 20;
export const MIN_PLATE_SIZE = 0.1;
export const BARS: Record<WeightUnit, readonly number[]> = { kg: [20, 15, 10, NO_BAR], lb: [45, 35, 25, NO_BAR] };

/** A bar and the plates on one side of it, in kg or lb. The other side always matches. */
export interface Loading {
  bar: number;
  perSide: readonly number[];
}

export const sideWeight = (perSide: readonly number[]) => perSide.reduce((sum, plate) => sum + plate, 0);

/** Adds up in kg or lb and turns only the total into grams. Rounding every pound plate to grams would add up to a drift. */
export const totalGrams = ({ bar, perSide }: Loading, unit: WeightUnit) => toGrams(bar + 2 * sideWeight(perSide), unit);

/** The bar asked for, or the heaviest lighter one when the whole weight is less than that bar. */
export const barFor = (weightG: number, unit: WeightUnit, wanted = BAR_WEIGHT[unit]) =>
  BARS[unit].find((bar) => bar <= wanted && toGrams(bar, unit) <= weightG) ?? NO_BAR;

/** Plates are compared in whole hundredths of their unit. Decimals would leave rests that are not there. */
const inHundredths = (value: number) => Math.round(value * 100);
const fromHundredths = (value: number) => value / 100;

/** A size as it was typed, or null when there is no such plate. */
export function readPlateSize(typed: number | null): number | null {
  const size = fromHundredths(inHundredths(typed ?? 0));
  return size >= MIN_PLATE_SIZE && size <= MAX_PLATE_SIZE ? size : null;
}

/** The plates this person can load, heaviest first. */
export function plateSizes({ plates }: Pick<Settings, "plates">, unit: WeightUnit): readonly number[] {
  const own = (plates?.[unit] ?? []).map((size) => fromHundredths(inHundredths(size))).filter((size) => size > 0);
  return own.length ? [...new Set(own)].toSorted((a, b) => b - a) : PLATE_SIZES[unit];
}

/** Switches a size on or off. The last one stays on, because there would be nothing left to load. */
export function switchPlate(settings: Settings, unit: WeightUnit, size: number, isOn: boolean): Settings {
  const others = plateSizes(settings, unit).filter((other) => other !== size);
  const sizes = isOn ? [...others, size].toSorted((a, b) => b - a) : others;
  if (!sizes.length || sizes.length > MAX_PLATE_SIZES) return settings;
  return { ...settings, plates: { ...settings.plates, [unit]: sizes } };
}

const commonDivisor = (a: number, b: number): number => (b === 0 ? a : commonDivisor(b, a % b));

/**
 * The fewest plates that come as close to `side` as these sizes can without going over it. Taking the largest that fits
 * is not enough once people choose their own sizes: with 12.5 and 7.5 it would miss that 15 is 7.5 + 7.5. Every weight
 * is one plate more than a lighter weight, so this works its way up from nothing. Of two equal ways the one with the
 * largest plate wins, because `sizes` starts with it.
 */
function fewestPlates(side: number, sizes: number[]): number[] {
  // Nothing in between the steps that all sizes share can be made, so there are few weights to look at.
  const step = sizes.reduce(commonDivisor);
  const steps = Math.floor(side / step);
  const counts = new Float64Array(steps + 1).fill(Infinity);
  const lastPlate = new Float64Array(steps + 1);
  counts[0] = 0;
  for (let weight = 1; weight <= steps; weight++) {
    for (const size of sizes) {
      const before = counts[weight - size / step] ?? Infinity;
      if (before + 1 >= counts[weight]!) continue;
      counts[weight] = before + 1;
      lastPlate[weight] = size;
    }
  }
  const plates: number[] = [];
  for (let weight = counts.findLastIndex(Number.isFinite); weight > 0; weight -= plates.at(-1)! / step) plates.push(lastPlate[weight]!);
  return plates.toSorted((a, b) => b - a);
}

/**
 * The plates to put on each side for a total weight, largest first. `leftoverG` is the part these plates cannot make;
 * it is below zero when the bar alone is already too heavy.
 */
export function platesFor(weightG: number, bar: number, unit: WeightUnit, sizes = PLATE_SIZES[unit]): { perSide: number[]; leftoverG: number } {
  const bothSides = inHundredths(fromGrams(weightG, unit)) - inHundredths(bar);
  if (bothSides <= 0) return { perSide: [], leftoverG: weightG - totalGrams({ bar, perSide: [] }, unit) };
  const side = Math.floor(bothSides / 2);
  const perSide = fewestPlates(side, sizes.map(inHundredths)).map(fromHundredths);
  const isExact = 2 * inHundredths(sideWeight(perSide)) === bothSides;
  return { perSide, leftoverG: isExact ? 0 : weightG - totalGrams({ bar, perSide }, unit) };
}

/** What the library calls a curved curl bar. It weighs about half as much as a straight one. */
const CURL_BAR = "e-z curl bar";
const CURL_BAR_WEIGHT: Record<WeightUnit, number> = { kg: 10, lb: 25 };
/** Things that weigh what they weigh. There are no plates to count on them. */
const WITHOUT_PLATES = ["kettlebells", "bands", "medicine ball", "exercise ball", "foam roll", "body only"];

export const hasPlates = (equipment: string) => !WITHOUT_PLATES.includes(equipment);

/** The bar to start with. Only bars that are lifted count: machines and cables have none. */
export function startBarFor(equipment: string, unit: WeightUnit): number {
  if (equipment === "barbell") return BAR_WEIGHT[unit];
  return equipment === CURL_BAR ? CURL_BAR_WEIGHT[unit] : NO_BAR;
}

/** "25 + 1.25", or null when it is an empty bar or a weight that plates cannot make. */
export function sideInWords(weightG: number, bar: number, unit: WeightUnit, sizes = PLATE_SIZES[unit]): string | null {
  const { perSide, leftoverG } = platesFor(weightG, bar, unit, sizes);
  return perSide.length && leftoverG === 0 ? perSide.map((plate) => plate.toLocaleString()).join(" + ") : null;
}
