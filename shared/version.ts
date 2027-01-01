type Version = [major: number, minor: number, patch: number];

/** Reads "1.2.3" or "v1.2.3". Null for anything else, such as a beta. */
export function parseVersion(text: string): Version | null {
  const parts = /^v?(\d{1,9})\.(\d{1,9})\.(\d{1,9})$/.exec(text);
  return parts && [Number(parts[1]), Number(parts[2]), Number(parts[3])];
}

/** Whether `a` comes after `b`. False when either is not a version. */
export function isNewer(a: string, b: string): boolean {
  const [left, right] = [parseVersion(a), parseVersion(b)];
  if (!left || !right) return false;
  const place = left.findIndex((part, i) => part !== right[i]);
  return place !== -1 && left[place]! > right[place]!;
}
