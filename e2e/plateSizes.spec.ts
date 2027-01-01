import { member } from "./helpers.ts";
import { expect, test } from "./test.ts";

test("plate sizes can be changed in Settings, and stay changed", async ({ page }) => {
  await member(page);
  await page.goto("/settings");
  await expect(page.getByText("25, 20, 15, 12.5, 10, 7.5, 5, 2.5, 1.25 kg")).toBeVisible();
  await page.getByRole("button", { name: "Change plate sizes" }).click();
  const sheet = page.getByRole("dialog", { name: "Your plates" });
  await sheet.getByRole("button", { name: "25 kg", exact: true }).click();
  await sheet.getByLabel("Another size (kg)").fill("17.5");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("20, 17.5, 15, 12.5, 10, 7.5, 5, 2.5, 1.25 kg")).toBeVisible();
  await page.reload();
  await expect(page.getByText("20, 17.5, 15, 12.5, 10, 7.5, 5, 2.5, 1.25 kg")).toBeVisible();
});
