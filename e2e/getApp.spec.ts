import { member } from "./helpers.ts";
import { expect, test } from "./test.ts";

const APK = "https://github.com/lakshaysangwan/fit/releases/latest/download/Fit.apk";

test("the website offers the Android app on Android phones only", async ({ page }, { project }) => {
  const isAndroid = project.name === "android";
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const link = page.getByRole("link", { name: "Get the Android app" });
    if (isAndroid) await expect(link).toHaveAttribute("href", APK);
    else await expect(link).toHaveCount(0);
  }
  await member(page);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  const download = page.locator(`a[href="${APK}"]`);
  await expect(download).toHaveCount(isAndroid ? 1 : 0);
  if (isAndroid) await expect(page.getByText("Add to home screen")).toHaveCount(0);
});

test("the app does not offer itself", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("fit.test-guest", "1"));
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Continue without an account" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Get the Android app" })).toHaveCount(0);
});

for (const { version, opens } of [
  { version: "2.1.0", opens: true },
  // It does not take links yet.
  { version: "2.0.1", opens: false },
]) {
  test(`with version ${version} installed, the website ${opens ? "opens the app" : "still offers the download"}`, async ({ page }, { project }) => {
    test.skip(project.name !== "android", "Only Android has the app");
    await page.addInitScript((installed) => {
      Object.assign(navigator, { getInstalledRelatedApps: () => Promise.resolve([{ platform: "play", id: "dev.lakshaysangwan.fit", version: installed }]) });
    }, version);
    await member(page);
    await page.goto("/settings");
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    const open = page.getByRole("link", { name: "Open in app" });
    if (!opens) {
      await expect(page.locator(`a[href="${APK}"]`)).toHaveCount(1);
      return expect(open).toHaveCount(0);
    }
    await expect(open).toHaveAttribute("href", new RegExp(`^intent://fit\\.lakshaysangwan\\.dev/#Intent;scheme=https;package=dev\\.lakshaysangwan\\.fit;.*S\\.browser_fallback_url=${encodeURIComponent(APK).replaceAll(".", "\\.")};end$`));
    await expect(page.locator(`a[href="${APK}"]`)).toHaveCount(0);
    await expect(page).toHaveURL(/\/settings$/);
  });
}
