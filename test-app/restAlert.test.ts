import { beforeEach, describe, expect, it } from "vitest";
import { createRestAlert } from "@/lib/restAlert";

const END = 90_000;
let now: number;
let isAllowed: boolean;
/** What the phone is set to ring for. */
let set: number | null;
let alert: ReturnType<typeof createRestAlert>;

beforeEach(() => {
  now = 0;
  isAllowed = true;
  set = null;
  alert = createRestAlert({
    now: () => now,
    schedule: async (at) => {
      if (isAllowed) set = at;
      return isAllowed;
    },
    cancel: async () => void (set = null),
  });
});

describe("the alert at the end of a rest", () => {
  it("is set only while the app is out of sight", async () => {
    await alert.setEnd(END);
    expect(set).toBeNull();
    await alert.setAway(true);
    expect(set).toBe(END);
    await alert.setAway(false);
    expect(set).toBeNull();
  });
  it("leaves the chime to the countdown when the person is back in time", async () => {
    await alert.setEnd(END);
    await alert.setAway(true);
    now = END - 1;
    await alert.setAway(false);
    now = END;
    expect(alert.isAlerted(END)).toBe(false);
  });
  it("replaces the chime when it rang while the app was away", async () => {
    await alert.setEnd(END);
    await alert.setAway(true);
    expect(alert.isAlerted(END)).toBe(false);
    now = END;
    expect(alert.isAlerted(END)).toBe(true);
    await alert.setAway(false);
    expect(alert.isAlerted(END)).toBe(true);
    expect(set).toBeNull();
  });
  it("moves with added time, and goes when the rest is skipped or the workout ends", async () => {
    await alert.setAway(true);
    await alert.setEnd(END);
    await alert.setEnd(END + 30_000);
    expect(set).toBe(END + 30_000);
    await alert.setEnd(null);
    expect(set).toBeNull();
  });
  it("is not set for a rest that is already over", async () => {
    now = END;
    await alert.setEnd(END);
    await alert.setAway(true);
    expect(set).toBeNull();
  });
  it("leaves the chime alone when the phone may not ring", async () => {
    isAllowed = false;
    await alert.setEnd(END);
    await alert.setAway(true);
    now = END;
    expect(alert.isAlerted(END)).toBe(false);
  });
  it("ends up right when the app is left and opened again at once", async () => {
    void alert.setEnd(END);
    void alert.setAway(true);
    await alert.setAway(false);
    expect(set).toBeNull();
  });
});
