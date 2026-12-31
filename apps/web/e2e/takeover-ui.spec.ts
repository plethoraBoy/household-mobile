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

async function pageOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** Insert an event for today directly into IndexedDB (test fixture setup only). */
async function seedTodayEvent(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("household_os");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const getAll = (store: string) => new Promise<unknown[]>((resolve, reject) => {
      const req = db.transaction(store, "readonly").objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result as unknown[]);
      req.onerror = () => reject(req.error);
    });
    const meta = await getAll("meta") as { key: string; value: unknown }[];
    const householdId = String(meta.find(m => m.key === "active_household_id")?.value);
    const start = new Date(); start.setHours(10, 0, 0, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const nowIso = new Date().toISOString();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("events", "readwrite");
      tx.objectStore("events").put({
        id: "ev_e2e_month", householdId, createdAt: nowIso, updatedAt: nowIso, version: 1,
        title: "E2E Month Event XYZ", start: start.toISOString(), end: end.toISOString(), assigneeIds: [], color: "#F2DCCF",
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  });
}

test("calendar month view fits 320px, tap a day to see its agenda, open event, close dialog", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "month-view interaction runs once on chromium (mobile projects are emulated in the same browser engine)");
  await page.setViewportSize({ width: 320, height: 568 });
  await finishOnboarding(page);
  await seedTodayEvent(page);
  // Raw IndexedDB writes do not invalidate Dexie's in-tab live queries; reload
  // (equivalent to the event arriving via sync on another device).
  await page.reload();
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole("navigation", { name: "Primary mobile" }).getByRole("button", { name: /Calendar/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 10_000 });

  await page.getByRole("button", { name: "Month", exact: true }).click();
  const region = page.getByRole("region", { name: /Month calendar/i });
  await expect(region).toBeVisible();
  expect(await pageOverflow(page), "page overflow in month view at 320px").toBeLessThanOrEqual(0);

  const todayLabel = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const escaped = todayLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await page.getByRole("button", { name: new RegExp(escaped) }).click();
  await expect(page.getByText("E2E Month Event XYZ")).toBeVisible({ timeout: 10_000 });

  await page.getByRole("button", { name: /E2E Month Event XYZ/ }).click();
  await expect(page.getByRole("heading", { name: "Edit event" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Edit event" })).toBeHidden();
});

test("calendar time slots are keyboard reachable and open the event form", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "keyboard slot interaction runs once on chromium");
  await page.setViewportSize({ width: 390, height: 844 });
  await finishOnboarding(page);
  await page.getByRole("navigation", { name: "Primary mobile" }).getByRole("button", { name: /Calendar/ }).click();
  const slot = page.getByRole("button", { name: /Add event on .* at 10 AM/ }).first();
  await expect(slot).toBeVisible({ timeout: 10_000 });
  await slot.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Add event" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Add event" })).toBeHidden();
});

test("every module renders without page-level horizontal overflow at 320px", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "per-module sweep runs once on chromium");
  await page.setViewportSize({ width: 320, height: 568 });
  await finishOnboarding(page);
  const labels = [
    "Money", "Bills", "Budgets", "Plan", "Activity", "Chores", "Shopping", "Notes", "Recipes",
    "Trips", "Tickets", "Packages", "Pantry", "Meal Plan", "Home Upkeep", "Documents", "Sharing",
    "Reports", "Habits", "Accounts", "Subscriptions", "Utilities", "Contacts", "Notifications",
    "Vehicles", "Pets",
  ];
  const moreBtn = page.getByRole("navigation", { name: "Primary mobile" }).getByRole("button", { name: "More" });
  for (const label of labels) {
    await moreBtn.click();
    await page.waitForTimeout(300);
    await page.locator("main").getByRole("button", { name: label, exact: true }).first().click({ timeout: 10_000 });
    await page.waitForTimeout(400);
    const overflow = await pageOverflow(page);
    expect(overflow, `horizontal overflow in module ${label} at 320px`).toBeLessThanOrEqual(0);
  }
});

test("header icon controls meet 44px touch targets at 320px", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "touch-target sweep runs once on chromium");
  await page.setViewportSize({ width: 320, height: 568 });
  await finishOnboarding(page);
  for (const name of ["Search", "Toggle privacy mode", "Notifications", "Settings"]) {
    const btn = page.getByRole("button", { name }).first();
    await expect(btn).toBeVisible();
    const box = await btn.boundingBox();
    expect(box, `${name} has a box`).not.toBeNull();
    expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(44);
    expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
  }
});
