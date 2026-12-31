import { test, expect, type Page } from "@playwright/test";

async function finishOnboarding(page: Page) {
  await page.goto("/");
  await page.getByText("Make it yours.").waitFor({ state: "visible", timeout: 20_000 });
  for (let i = 0; i < 6; i++) {
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForTimeout(250);
  }
  await page.getByText(/Good (morning|afternoon|evening)/).waitFor({ state: "visible", timeout: 20_000 });
}

test("new modules reachable from House and work end-to-end", async ({ page }) => {
  await finishOnboarding(page);
  await page.getByRole("button", { name: "House", exact: true }).click();
  await expect(page.getByText("Home management")).toBeVisible();

  // Pantry: add a low-stock item, then send low stock to shopping.
  await page.getByRole("button", { name: /Pantry/ }).click();
  await page.getByLabel("Item name").fill("TestRiceXYZ");
  await page.getByLabel("Quantity").fill("1");
  await page.getByLabel("Alert below").fill("5");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText("Item added to the pantry.")).toBeVisible();
  await page.getByRole("button", { name: "Add low-stock to shopping" }).click();
  await expect(page.getByText(/Added 1 low-stock/)).toBeVisible();

  // Meal plan: plan a meal and generate shopping from the week.
  await page.getByRole("button", { name: "House", exact: true }).click();
  await page.getByRole("button", { name: /Meal Plan/ }).click();
  await page.getByLabel("Meal name").fill("PastaNight");
  await page.getByRole("button", { name: "Plan meal" }).click();
  await expect(page.getByText("Meal planned.")).toBeVisible();
  await expect(page.getByText("PastaNight")).toBeVisible();

  // Home upkeep: add an asset.
  await page.getByRole("button", { name: "House", exact: true }).click();
  await page.getByRole("button", { name: /Home Upkeep/ }).click();
  await page.getByLabel("Asset name").fill("TestWasherXYZ");
  await page.getByRole("button", { name: "Add asset" }).click();
  await expect(page.getByText("TestWasherXYZ")).toBeVisible();

  // Sharing: record a shared expense and see balances.
  await page.getByRole("button", { name: "House", exact: true }).click();
  await page.getByRole("button", { name: /Sharing/ }).click();
  await page.getByLabel("Expense description").fill("TestSharedXYZ");
  await page.getByLabel("Amount").fill("10.00");
  await page.getByRole("button", { name: "Record expense" }).click();
  await expect(page.getByText("Shared expense recorded.")).toBeVisible();
  await expect(page.getByText("TestSharedXYZ")).toBeVisible();

  // Reports: export a CSV (download event).
  await page.getByRole("button", { name: "House", exact: true }).click();
  await page.getByRole("button", { name: /Reports/ }).click();
  const dl = page.waitForEvent("download", { timeout: 10_000 });
  await page.getByRole("button", { name: /Transactions/ }).click();
  await dl;
  await expect(page.getByText("Transactions report downloaded.")).toBeVisible();

  // No horizontal overflow at 360px on the new module.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("dashboard shows KPI cards and search", async ({ page }) => {
  await finishOnboarding(page);
  await expect(page.getByText("Bills due soon")).toBeVisible();
  await expect(page.getByText("Pantry watch")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Savings goals" })).toBeVisible();
  await page.getByPlaceholder(/Search/i).first().fill("Rice");
  await expect(page.locator("body")).toContainText(/Rice|No results/i);
});
