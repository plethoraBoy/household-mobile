import { test, expect } from "@playwright/test";

test("loads app and shows household UI", async ({ page }) => {
  await page.goto("/");
  // Either onboarding or main app should render
  await expect(page.locator("body")).toContainText(/Household|Make it yours|Today|Maple Street/);
});

test("can complete onboarding and reach Today", async ({ page }) => {
  await page.goto("/");
  // If onboarding is shown, click through
  const makeItYours = page.getByText("Make it yours.");
  if (await makeItYours.isVisible().catch(() => false)) {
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
  }
  const finalBody = await page.locator("body").innerText();
  console.log("UI after onboarding:", finalBody.slice(0, 1800));
  const greeting = page.getByText(/Good (morning|afternoon|evening)/);
  try {
    await expect(greeting).toBeVisible({ timeout: 15000 });
  } catch (error) {
    await page.screenshot({ path: "test-results/onboarding-final-state.png", fullPage: true });
    throw error;
  }
});

test("keeps the application within a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(horizontalOverflow).toBe(false);
});
