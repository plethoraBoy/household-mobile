import { test, expect } from "@playwright/test";

test("loads app and shows household UI", async ({ page }) => {
  await page.goto("/");
  // Either onboarding or main app should render
  await expect(page.locator("body")).toContainText(/Household|Make it yours|Today|Maple Street/);
});

test("can complete onboarding and reach Today", async ({ page }) => {
  await page.goto("/");
  // AppShell bootstraps IndexedDB asynchronously; wait for the first-run screen before checking it.
  await page.getByText("Make it yours.").waitFor({ state: "visible", timeout: 15_000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Money, each month.").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("What chores does the house have?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Anything you need from the store?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("What do you open most?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Here's your house.").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible({ timeout: 15_000 });
});
test("keeps the application within a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(horizontalOverflow).toBe(false);
});
