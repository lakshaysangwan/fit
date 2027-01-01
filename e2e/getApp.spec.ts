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
