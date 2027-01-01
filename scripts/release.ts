// Checks everything a release needs, and with --publish also releases it. See "Release" in README.md.
// Usage: npm run release -- [--web-only | --android-only] [--notes <file>] [--publish]
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readAppVersion, readOptions, requireHigher } from "./releasePlan.ts";
import { fromRoot, ROOT } from "./root.ts";

const SITE = "https://fit.lakshaysangwan.dev";
const REPO = "lakshaysangwan/fit";
const BRANCH = "main";
const GRADLE_FILE = "android/app/build.gradle";
const ASSOCIATION = "/.well-known/assetlinks.json";
const LIVE_TRIES = 10;
const LIVE_WAIT_MS = 3_000;

const options = readOptions(process.argv.slice(2));
/** What happened to each step, for the summary at the end. */
const steps: { name: string; result: "done" | "failed" | "not done" }[] = [];
const plan: { name: string; run(): unknown }[] = [];
const step = (name: string, run: () => unknown) => {
  plan.push({ name, run });
  steps.push({ name, result: "not done" });
};

/** The output of a program, or null when it fails. */
function ask(command: string, ...args: string[]): string | null {
  const { status, stdout } = spawnSync(command, args, { cwd: ROOT, encoding: "utf8" });
  return status === 0 ? stdout.trim() : null;
}
function need(command: string, ...args: string[]): string {
  const answer = ask(command, ...args);
  if (answer === null) throw new Error(`${command} ${args.slice(0, 3).join(" ")} failed.`);
  return answer;
}
function run(command: string, args: string[], cwd = ROOT): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: "inherit", env: buildEnv() });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${args.slice(0, 3).join(" ")} failed.`))));
  });
}
/** npm is a script on Windows, which cannot be started directly. npm itself says where its program is. */
const npm = (...args: string[]) => run(process.execPath, [process.env.npm_execpath ?? "", "run", ...args]);
const wrangler = (...args: string[]) => run(process.execPath, [fromRoot("scripts/run.ts"), "wrangler", ...args]);
const buildEnv = () => ({
  ...process.env,
  JAVA_HOME: process.env.JAVA_HOME ?? `${process.env.ProgramFiles}\\Android\\Android Studio\\jbr`,
  ANDROID_HOME: process.env.ANDROID_HOME ?? `${process.env.LOCALAPPDATA}\\Android\\Sdk`,
});
const sha256 = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

const head = need("git", "rev-parse", "HEAD");
const version = readAppVersion(readFileSync(fromRoot(GRADLE_FILE), "utf8"));
const tag = `v${version.name}`;
const APK_FOLDER = fromRoot("android/app/build/outputs/apk/release");
const apk = join(APK_FOLDER, `Fit-${version.name}.apk`);
/** The same file under a name that never changes, for the link on the website. */
const FIXED_NAME = "Fit.apk";
const DOWNLOAD = `https://github.com/${REPO}/releases/latest/download/${FIXED_NAME}`;

interface GitHubRelease {
  isDraft: boolean;
  assets: { name: string }[];
}
const releaseOf = (name: string) => JSON.parse(ask("gh", "release", "view", name, "-R", REPO, "--json", "isDraft,assets") ?? "null") as GitHubRelease | null;
/** The commit a tag stands for on GitHub, or null without that tag. */
function remoteTag(name: string): string | null {
  const lines = need("git", "ls-remote", "--tags", "origin", name, `${name}^{}`).split("\n").filter(Boolean);
  return lines.at(-1)?.split("\t")[0] ?? null;
}

step("Clean main, in step with GitHub", () => {
  need("git", "fetch", "--quiet", "--tags", "origin", BRANCH);
  const problems = [
    need("git", "branch", "--show-current") !== BRANCH && `this is not ${BRANCH}`,
    need("git", "status", "--porcelain") !== "" && "there are changes that are not committed",
    head !== need("git", "rev-parse", `origin/${BRANCH}`) && `${BRANCH} is not the same as on GitHub`,
  ].filter(Boolean);
  if (problems.length === 0) return;
  if (!options.allowDirty) throw new Error(`Cannot release: ${problems.join(", ")}.`);
  console.warn(`Only a rehearsal: ${problems.join(", ")}.`);
});

if (options.android)
  step(`Version ${version.name} (${version.code}) is higher than the last release`, () => {
    if (options.notes && !readFileSync(options.notes, "utf8").trim()) throw new Error("The release notes are empty.");
    const tagged = remoteTag(tag);
    if (tagged === head) return console.log(`${tag} already stands for this commit, so this goes on with an earlier release.`);
    if (tagged) throw new Error(`${tag} is already released from another commit. Raise the version in ${GRADLE_FILE}.`);
    const last = need("gh", "release", "view", "-R", REPO, "--json", "tagName", "--jq", ".tagName");
    // Before 2.0.0 the file was in another place.
    const gradle = ask("git", "show", `${last}:${GRADLE_FILE}`) ?? need("git", "show", `${last}:android/build.gradle`);
    requireHigher(version, readAppVersion(gradle));
  });

step("Types, code style, unit and API tests", async () => {
  // All four finish, so their output is complete when one fails.
  const results = await Promise.allSettled(["typecheck", "lint", "test:unit", "test:workers"].map((name) => npm(name)));
  const failed = results.find((result) => result.status === "rejected");
  if (failed) throw failed.reason;
});
step("Browser tests", () => npm("test:e2e"));

if (options.web)
  step("Website build", async () => {
    await npm("build");
    // The browser tests and the build leave local settings here, and they have no place on the live site.
    rmSync(fromRoot("dist/fit/.dev.vars"), { force: true });
  });

if (options.android)
  step("Signed APK that matches the website", async () => {
    await npm("build:android");
    const android = fromRoot("android");
    if (process.platform === "win32") await run("cmd.exe", ["/d", "/c", "gradlew.bat", "assembleRelease", "lintRelease"], android);
    else await run("./gradlew", ["assembleRelease", "lintRelease"], android);
    // Signs, and checks the certificate against public/.well-known/assetlinks.json.
    await run("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", fromRoot("android/sign.ps1")]);
    const metadata = JSON.parse(readFileSync(join(APK_FOLDER, "output-metadata.json"), "utf8")) as { elements: { versionName: string; versionCode: number }[] };
    const built = metadata.elements[0];
    if (built?.versionName !== version.name || built.versionCode !== version.code) throw new Error("The APK has another version than build.gradle.");
    if (readFileSync(`${apk}.sha256`, "ascii").split(" ")[0] !== sha256(apk)) throw new Error("The checksum file does not match the APK.");
    copyFileSync(apk, join(APK_FOLDER, FIXED_NAME));
  });

const live = async (path: string) => {
  const res = await fetch(SITE + path, { cache: "no-store" });
  return res.ok ? await res.text() : null;
};

if (options.publish && options.web)
  // Before anything is published, so a combined release cannot stop half-way for this.
  step("The live database is ready", () => {
    const pending = need(process.execPath, fromRoot("scripts/run.ts"), "wrangler", "d1", "migrations", "list", "fit", "--remote");
    if (!pending.includes("No migrations to apply")) throw new Error("The live database needs migrations first: npx wrangler d1 migrations apply fit --remote");
  });

// The app goes first, because the website links to its download.
if (options.publish && options.android) {
  step(`PUBLISH: tag ${tag}`, async () => {
    const association = readFileSync(fromRoot(`public${ASSOCIATION}`), "utf8");
    if (JSON.stringify(JSON.parse((await live(ASSOCIATION)) ?? "null")) !== JSON.stringify(JSON.parse(association))) throw new Error("The live website association is not the one in this repository.");
    if (remoteTag(tag) === head) return;
    const local = ask("git", "rev-parse", "--verify", "--quiet", `${tag}^{commit}`);
    if (local && local !== head) throw new Error(`The local tag ${tag} stands for another commit.`);
    if (!local) need("git", "tag", tag, head);
    need("git", "push", "--quiet", "origin", `refs/tags/${tag}`);
  });
  step(`PUBLISH: GitHub release ${tag}`, () => {
    // A draft stays invisible until all files are there. A release that is out is never changed.
    if (releaseOf(tag)?.isDraft === false) return console.log("Already released.");
    if (!releaseOf(tag)) need("gh", "release", "create", tag, "-R", REPO, "--verify-tag", "--draft", "--title", `Fit for Android ${version.name}`, "--notes-file", options.notes!);
    need("gh", "release", "upload", tag, "-R", REPO, "--clobber", apk, `${apk}.sha256`, join(APK_FOLDER, FIXED_NAME));
    need("gh", "release", "edit", tag, "-R", REPO, "--draft=false", "--latest", "--notes-file", options.notes!);
  });
  step("Check the released APK", () => {
    const folder = mkdtempSync(join(tmpdir(), "fit-release-"));
    try {
      need("gh", "release", "download", tag, "-R", REPO, "-D", folder);
      const released = sha256(join(folder, `Fit-${version.name}.apk`));
      if (readFileSync(join(folder, `Fit-${version.name}.apk.sha256`), "ascii").split(" ")[0] !== released) throw new Error("The released APK does not match its checksum.");
      if (sha256(join(folder, FIXED_NAME)) !== released) throw new Error(`${FIXED_NAME} is not the same file as Fit-${version.name}.apk.`);
      if (released !== sha256(apk)) throw new Error("The released APK is not the one that was just built and checked.");
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
}

if (options.publish && options.web) {
  step("PUBLISH: website", async () => {
    if (existsSync(fromRoot("dist/fit/.dev.vars"))) throw new Error("dist/fit/.dev.vars must not be there.");
    // The website links to this file, so it has to be there first.
    if (!(await fetch(DOWNLOAD, { method: "HEAD" })).ok) throw new Error(`Nothing to download at ${DOWNLOAD}. Release the Android app first.`);
    await wrangler("deploy");
  });
  step("Check the live website", async () => {
    const expected = readFileSync(fromRoot("dist/client/index.html"), "utf8");
    for (let i = 0; i < LIVE_TRIES; i++) {
      if ((await live("/index.html")) === expected && (await live("/api/config"))) return;
      await new Promise((resolve) => setTimeout(resolve, LIVE_WAIT_MS));
    }
    throw new Error("The live website does not show this build.");
  });
}

console.log(options.publish ? "Checks everything, then publishes." : "Rehearsal: nothing is published.");
let failure: unknown;
for (const [i, { name, run: start }] of plan.entries()) {
  console.log(`\n=== ${name}`);
  try {
    await start();
    steps[i]!.result = "done";
  } catch (error) {
    steps[i]!.result = "failed";
    failure = error;
    break;
  }
}
console.log(`\n${steps.map(({ name, result }) => `${result.padEnd(8)}  ${name}`).join("\n")}`);
if (failure) {
  console.error(`\n${failure instanceof Error ? failure.message : String(failure)}`);
  if (options.publish) console.error("Steps marked done stay done. Fix the problem, then run the same command again.");
  process.exitCode = 1;
} else console.log(options.publish ? "\nReleased." : "\nReady. Nothing was published.");
