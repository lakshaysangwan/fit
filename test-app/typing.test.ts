import { describe, expect, it } from "vitest";
import { cleanNumber, readNumber, readTime, timeTexts } from "@/lib/typing";

describe("typing a number", () => {
  it("never turns 8.5 into 85 in a field for whole numbers", () => {
    expect(readNumber(cleanNumber("8.5", false))).toBe(8);
    expect(readNumber(cleanNumber("8,5", false))).toBe(8);
    expect(cleanNumber("8.", false)).toBe("8.");
  });

  it("reads a comma like a point, and drops everything else", () => {
    expect(readNumber(cleanNumber("62,5", true))).toBe(62.5);
    expect(readNumber(cleanNumber("62.5 kg", true))).toBe(62.5);
    expect(readNumber(cleanNumber("-5", true))).toBe(5);
    expect(readNumber(cleanNumber("abc", true))).toBeNull();
    expect(readNumber("")).toBeNull();
  });
});

describe("typing a time", () => {
  const time = (hours: string, minutes: string, seconds: string) => readTime({ hours, minutes, seconds });

  it("rolls extra seconds and minutes over", () => {
    const seconds = time("", "28", "75")!;
    expect(seconds).toBe(29 * 60 + 15);
    expect(timeTexts(seconds, true)).toEqual({ hours: "0", minutes: "29", seconds: "15" });
    expect(timeTexts(time("", "185", ""), true)).toEqual({ hours: "3", minutes: "05", seconds: "00" });
  });

  it("is empty only when every box is", () => {
    expect(time("", "", "")).toBeNull();
    expect(time("", "0", "")).toBe(0);
    expect(timeTexts(null, true)).toEqual({ hours: "", minutes: "", seconds: "" });
  });

  it("counts on past an hour in minutes when there is no box for hours", () => {
    expect(timeTexts(3_725, false)).toEqual({ hours: "", minutes: "62", seconds: "05" });
    expect(readTime(timeTexts(3_725, false))).toBe(3_725);
  });

  it("gets back every time it shows", () => {
    for (const total of [0, 1, 59, 60, 3_599, 3_600, 10_800, 172_800]) expect(readTime(timeTexts(total, true))).toBe(total);
  });
});
