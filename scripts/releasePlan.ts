import { isNewer, parseVersion } from "../shared/version.ts";

export interface Options {
  publish: boolean;
  web: boolean;
  android: boolean;
  allowDirty: boolean;
  notes: string | null;
}

export function readOptions(args: string[]): Options {
  const options: Options = { publish: false, web: true, android: true, allowDirty: false, notes: null };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--publish") options.publish = true;
    else if (arg === "--web-only") options.android = false;
    else if (arg === "--android-only") options.web = false;
    else if (arg === "--allow-dirty") options.allowDirty = true;
    else if (arg === "--notes" && args[i + 1]) options.notes = args[++i]!;
    else throw new Error(`Cannot read "${arg}". Use --publish, --web-only, --android-only, --notes <file>, or --allow-dirty for a rehearsal.`);
  }
  if (!options.web && !options.android) throw new Error("Choose --web-only or --android-only, not both.");
  if (options.publish && options.allowDirty) throw new Error("--allow-dirty is only for a rehearsal.");
  if (options.publish && options.android && !options.notes) throw new Error("Pass the release notes with --notes <file>.");
  return options;
}

export interface AppVersion {
  name: string;
  code: number;
}

export function readAppVersion(gradle: string): AppVersion {
  const name = /^\s*versionName\s*=?\s*['"]([^'"]+)['"]/m.exec(gradle)?.[1];
  const code = Number(/^\s*versionCode\s*=?\s*(\d+)/m.exec(gradle)?.[1]);
  if (!name || !parseVersion(name) || name.startsWith("v") || !(code > 0)) throw new Error("Set versionName like 2.0.0 and a whole versionCode in android/app/build.gradle.");
  return { name, code };
}

/** Android refuses an update without a higher code, and the app compares names. So both have to go up. */
export function requireHigher(next: AppVersion, last: AppVersion): void {
  if (isNewer(next.name, last.name) && next.code > last.code) return;
  throw new Error(`Version ${next.name} (${next.code}) has to be higher than the released ${last.name} (${last.code}), name and code. Change both in android/app/build.gradle.`);
}
