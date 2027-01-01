interface Phone {
  /** False when the phone may not ring. */
  schedule(at: number): Promise<boolean>;
  cancel(): Promise<void>;
  now(): number;
}

/**
 * Rings at the end of a rest, but only while the app is out of sight: on screen the countdown has a chime of its own.
 * So the alert is set when the app goes away, and taken back when it returns.
 */
export function createRestAlert({ schedule, cancel, now }: Phone) {
  let endsAt: number | null = null;
  let isAway = false;
  let alertedFor: number | null = null;
  let last: Promise<void> = Promise.resolve();

  const update = async () => {
    const at = isAway && endsAt !== null && endsAt > now() ? endsAt : null;
    // Already set, or already rung and still to be read.
    if (isAway && endsAt !== null && alertedFor === endsAt) return;
    // A rest that ended out of sight stays known as alerted, so the countdown does not chime for it again.
    if (alertedFor !== null && alertedFor > now()) alertedFor = null;
    await cancel();
    if (at !== null && (await schedule(at))) alertedFor = at;
  };
  /** One at a time, so a quick look at the app cannot cancel before the alert is set. */
  const inTurn = () => (last = last.then(update).catch(console.error));

  return {
    setEnd(next: number | null) {
      endsAt = next;
      return inTurn();
    },
    setAway(next: boolean) {
      isAway = next;
      return inTurn();
    },
    isAlerted: (end: number) => alertedFor === end && end <= now(),
  };
}
