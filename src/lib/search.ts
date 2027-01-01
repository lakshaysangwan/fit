import type { Exercise } from "@shared/schemas";
import type { Saved } from "./training";

/** What people type, and the words the library uses for it. Any one of the phrases will do. */
const SYNONYMS: Record<string, string[]> = {
  abs: ["abdominals"],
  bb: ["barbell"],
  bench: ["chest press"],
  bicycle: ["cycling"],
  bike: ["cycling"],
  biking: ["cycling"],
  bis: ["biceps"],
  bulgarian: ["split squat"],
  crosstrainer: ["elliptical"],
  cycle: ["cycling"],
  db: ["dumbbell"],
  delt: ["shoulders"],
  erg: ["rowing"],
  hiking: ["hike"],
  jog: ["run"],
  jogging: ["run"],
  kb: ["kettlebells"],
  military: ["overhead"],
  ohp: ["overhead press"],
  pec: ["chest"],
  pecdeck: ["butterfly"],
  pressup: ["push up"],
  rdl: ["romanian deadlift"],
  rower: ["rowing"],
  running: ["run"],
  side: ["lateral"],
  skip: ["jump rope"],
  skipping: ["jump rope"],
  stairs: ["stairmaster", "step mill"],
  swimming: ["swim"],
  walking: ["walk"],
};
const SHORTEST_PLURAL = 3;

const wordsOf = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const withoutPlural = (word: string) => word.replace(/e?s$/, "");
/** A single letter belongs to the word after it, as in "t bar row". */
const joinLetters = (query: string) => query.replace(/\b([a-z])\s+(?=[a-z])/gi, "$1");

/** The word as typed, without a plural ending, and in the library's own words. */
function waysToSay(word: string): string[][] {
  const isPlural = !SYNONYMS[word] && word.length >= SHORTEST_PLURAL && word.endsWith("s");
  const forms = isPlural ? [word, word.slice(0, -1), withoutPlural(word)] : [word];
  return [...new Set(forms)].flatMap((form) => [form, ...(SYNONYMS[form] ?? [])]).map(wordsOf);
}

/** Every place a word starts, with the rest of the text closed up behind it, so that "pullup" finds "Pull-Up". */
function wordStarts(text: string): string[] {
  const words = wordsOf(text);
  return words.map((_, i) => words.slice(i).join(""));
}

/**
 * Finds exercises by name, muscle or equipment. Words match from their start, so "run" does not find "crunch". Keeps
 * the given order, which has the popular ones first, and puts the exact name on top.
 */
export function searchExercises<E extends Saved<Exercise>>(all: E[], query: string): E[] {
  const words = wordsOf(joinLetters(query));
  if (!words.length) return all;
  const typed = words.map(waysToSay);
  const asOneWord = waysToSay(words.join(""));
  const matches = all.filter((exercise) => {
    const starts = [exercise.name, exercise.muscle, exercise.equipment].flatMap(wordStarts);
    const has = (ways: string[][]) => ways.some((way) => way.every((word) => starts.some((start) => start.startsWith(word))));
    return typed.every(has) || has(asOneWord);
  });
  const isExact = (exercise: E) => withoutPlural(wordsOf(exercise.name).join("")) === withoutPlural(words.join(""));
  return [...matches.filter(isExact), ...matches.filter((exercise) => !isExact(exercise))];
}
