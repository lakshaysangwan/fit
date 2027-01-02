import { isNewer, parseVersion } from "@shared/version";

const DOWNLOADS = "https://github.com/lakshaysangwan/fit/releases/download/";
/** Every release carries the app under this name. */
const APK = "Fit.apk";
/** GitHub answers 60 questions an hour from one address, which people on the same network may share. */
const CHECK_EVERY_MS = 3_600_000;

export interface Release {
  version: string;
  url: string;
}

/** What is remembered between visits. */
export interface ReleaseMemory {
  checkedAt: number;
  latest: Release | null;
  /** The version whose notice was closed. */
  dismissed: string | null;
}

/** GitHub's answer about the latest release, or null unless it is a finished version with an app to download. */
export function readRelease(answer: unknown): Release | null {
  const { tag_name: tag, draft, prerelease, assets } = (answer ?? {}) as Record<string, unknown>;
  if (typeof tag !== "string" || !parseVersion(tag) || draft !== false || prerelease !== false) return null;
  const hasApp = Array.isArray(assets) && assets.some((asset: { name?: unknown } | null) => asset?.name === APK);
  // The address is put together here, so nothing in the answer can send anyone to another site.
  return hasApp ? { version: tag.replace(/^v/, ""), url: `${DOWNLOADS}${tag}/${APK}` } : null;
}

/** At most once an hour. A clock that was set back does not stop the checks. */
export const isCheckDue = (checkedAt: number, now: number) => now - checkedAt >= CHECK_EVERY_MS || checkedAt > now;

/** The release to tell about, if there is one. */
export const offerOf = ({ latest, dismissed }: ReleaseMemory, installed: string): Release | null =>
  latest && latest.version !== dismissed && isNewer(latest.version, installed) ? latest : null;
