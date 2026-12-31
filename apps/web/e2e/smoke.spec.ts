import { test, expect, type Page } from "@playwright/test";

/** Drive the 6-step onboarding (async IndexedDB bootstrap) to completion. */
async function finishOnboarding(page: Page, pickModule?: string) {
  await page.goto("/");
  await page.getByText("Make it yours.").waitFor({ state: "visible", timeout: 20_000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Money, each month.").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("What chores does the house have?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Anything you need from the store?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("What do you open most?").waitFor();
  if (pickModule) {
    await page.getByRole("button", { name: pickModule, exact: true }).click();
  }
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Here's your house.").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible({ timeout: 20_000 });
}

test("loads app and shows household UI", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).toContainText(/Household|Make it yours|Today|Maple Street/);
});

test("can complete onboarding and reach Today", async ({ page }) => {
  await finishOnboarding(page);
});

test("onboarding step 5 offers every free module and persists the pick", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Make it yours.").waitFor({ state: "visible", timeout: 20_000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Money, each month.").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("What chores does the house have?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Anything you need from the store?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("What do you open most?").waitFor();
  await expect(page.getByText("It sits with your tabs. Hold it there to change it.")).toBeVisible();

  const modules = ["Money", "Bills", "Budgets", "Plan", "Activity", "Calendar", "Chores", "Shopping", "Notes", "Recipes", "Trips", "Tickets", "Packages", "Pantry", "Meal Plan", "Home Upkeep", "Documents", "Sharing", "Reports", "Habits", "Accounts", "Subscriptions", "Utilities", "Contacts", "Notifications", "Vehicles", "Pets", "None"];
  for (const label of modules) {
    const btn = page.getByRole("button", { name: label, exact: true });
    await expect(btn).toBeVisible();
    await expect(btn).toBeEnabled();
  }
  // No paywall language anywhere on this screen.
  await expect(page.locator("body")).not.toContainText(/premium|upgrade|subscribe|locked|unlock/i);

  await page.getByRole("button", { name: "Recipes", exact: true }).click();
  await expect(page.getByRole("button", { name: "Recipes", exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Here's your house.").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible({ timeout: 20_000 });

  // Reload: onboarding stays completed and the custom tab reflects the pick.
  await page.reload();
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible({ timeout: 20_000 });
  const nav = page.getByRole("navigation", { name: "Primary mobile" });
  if (await nav.isVisible().catch(() => false)) {
    await expect(nav.getByRole("button", { name: /Recipes/ }).first()).toBeVisible();
  }
});

test("desktop navigation does not duplicate the Calendar custom tab", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await finishOnboarding(page, "Calendar");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("button", { name: /Calendar/ })).toHaveCount(1);
});

test("keeps the application within a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(horizontalOverflow).toBe(false);
});

test.describe("mobile floating bottom nav", () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name === "chromium", "mobile nav is hidden on desktop");
  });
  test("shows Today / Calendar / House / custom and navigates", async ({ page }) => {
    await finishOnboarding(page, "Money");
    const nav = page.getByRole("navigation", { name: "Primary mobile" });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("button", { name: /Today/ })).toBeVisible();
    await expect(nav.getByRole("button", { name: /House/ })).toBeVisible();
    await nav.getByRole("button", { name: /House/ }).click();
    await expect(page.getByRole("heading", { name: /House/i }).first()).toBeVisible({ timeout: 10_000 });
  });

  test("long-pressing the custom tab opens the selector without navigating", async ({ page }) => {
    await finishOnboarding(page, "Money");
    const nav = page.getByRole("navigation", { name: "Primary mobile" });
    const custom = nav.getByRole("button", { name: /Money/ }).first();
    await expect(custom).toBeVisible();
    const box = await custom.boundingBox();
    expect(box).not.toBeNull();
    const cx = box!.x + box!.width / 2;
    const cy = box!.y + box!.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await page.mouse.up();
    await expect(page.getByText(/Custom tab/i).first()).toBeVisible({ timeout: 10_000 });
  });

  test("Calendar custom tab is not duplicated in the mobile nav", async ({ page }) => {
    await finishOnboarding(page, "Calendar");
    const nav = page.getByRole("navigation", { name: "Primary mobile" });
    await expect(nav).toBeVisible();
    const calendarButtons = nav.getByRole("button", { name: /Calendar/ });
    await expect(calendarButtons).toHaveCount(1);
  });

  test("None custom tab shows More and opens the selector", async ({ page }) => {
    await finishOnboarding(page, "None");
    const nav = page.getByRole("navigation", { name: "Primary mobile" });
    await expect(nav).toBeVisible();
    await nav.getByRole("button", { name: /More/ }).click();
    await expect(page.getByText(/Custom tab/i).first()).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("mobile assistant composer", () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name === "chromium", "mobile FAB is hidden on desktop");
  });
  test("FAB opens the bottom sheet and Escape closes it", async ({ page }) => {
    await finishOnboarding(page);
    await page.getByRole("button", { name: "Open household assistant" }).click();
    await expect(page.getByRole("dialog", { name: "Household assistant" })).toBeVisible();
    await expect(page.getByLabel("Ask the household assistant")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Household assistant" })).toBeHidden();
  });
});

test("no horizontal overflow across common mobile, tablet and desktop widths after onboarding", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await finishOnboarding(page);
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(100);
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    expect(dimensions.document, `document overflow at ${width}px: ${JSON.stringify(dimensions)}`).toBeLessThanOrEqual(width);
    expect(dimensions.body, `body overflow at ${width}px: ${JSON.stringify(dimensions)}`).toBeLessThanOrEqual(width);
  }
});

test("provides a keyboard skip link to the main application content", async ({ page }) => {
  await page.goto("/");
  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await expect(skipLink).toHaveAttribute("href", "#main-content");
  await skipLink.focus();
  await expect(skipLink).toBeFocused();
  await expect(page.locator("#main-content")).toHaveAttribute("tabindex", "-1");
});
