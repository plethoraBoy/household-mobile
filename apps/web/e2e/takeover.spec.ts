import { test, expect, type Page } from "@playwright/test";

/** Read all rows of a Dexie table from the page's IndexedDB. */
async function idbAll<T>(page: Page, store: string): Promise<T[]> {
  return page.evaluate(async (storeName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("household_os");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result as unknown[]);
      req.onerror = () => reject(req.error);
    });
  }, store) as Promise<T[]>;
}

type HouseholdRow = { id: string; name: string; isDemo?: boolean };
type MemberRow = { id: string; householdId: string; name: string };
type TxRow = { householdId: string; type: string; amountMinor: number; currency: string; description: string };

async function continueSteps(page: Page) {
  for (const heading of ["Money, each month.", "What chores does the house have?", "Anything you need from the store?", "What do you open most?", "Here's your house."]) {
    await page.getByText(heading).waitFor({ timeout: 20_000 });
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible({ timeout: 20_000 });
}

test("fresh onboarding creates a real empty household (no demo data) and logs income as a transaction", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Make it yours.").waitFor({ state: "visible", timeout: 20_000 });
  await page.locator('input[placeholder="Your name"]').fill("E2E Person");
  await page.locator('input[placeholder="House name"]').fill("E2E Real House XYZ");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Money, each month.").waitFor();
  // First "0" input is monthly income.
  await page.locator('input[placeholder="0"]').first().fill("50000");
  await continueSteps(page);

  const households = await idbAll<HouseholdRow>(page, "households");
  expect(households).toHaveLength(1);
  expect(households[0].name).toBe("E2E Real House XYZ");
  expect(households[0].isDemo).toBeFalsy();
  expect(households[0].id).not.toBe("hh_maple");

  const members = await idbAll<MemberRow>(page, "members");
  expect(members.map(m => m.name)).toContain("E2E Person");
  expect(members.map(m => m.name)).not.toContain("Maria");
  expect(members.map(m => m.name)).not.toContain("Sam");

  const txs = await idbAll<TxRow>(page, "transactions");
  const income = txs.filter(t => t.type === "income" && t.description === "Monthly income");
  expect(income).toHaveLength(1);
  expect(income[0].amountMinor).toBe(5000000);
  expect(income[0].householdId).toBe(households[0].id);
});

test("demo household is opt-in only, and switching to a real household keeps demo data separate", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Make it yours.").waitFor({ state: "visible", timeout: 20_000 });
  await page.getByRole("button", { name: "Explore sample household" }).click();
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible({ timeout: 20_000 });

  const householdsAfterDemo = await idbAll<HouseholdRow>(page, "households");
  const demo = householdsAfterDemo.find(h => h.id === "hh_maple");
  expect(demo).toBeTruthy();
  expect(demo?.isDemo).toBe(true);
  const demoMembers = (await idbAll<MemberRow>(page, "members")).filter(m => m.householdId === "hh_maple");
  expect(demoMembers.map(m => m.name)).toContain("Maria");

  // Create + switch to a real household from Settings.
  await page.getByRole("button", { name: "Settings" }).first().click();
  await expect(page.getByText("Your households")).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("New household name").fill("E2E Switched House");
  // The handler creates the household, switches active, then reloads the page.
  // Wait for THAT navigation first; otherwise a test-side reload can abort
  // mid-navigation (net::ERR_ABORTED) depending on machine speed.
  const handlerReload = page.waitForNavigation({ waitUntil: "load", timeout: 20_000 }).catch(() => null);
  await page.getByRole("button", { name: "Create & switch" }).click();
  await handlerReload;
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible({ timeout: 20_000 });
  const readAll = async <T,>(store: string): Promise<T[]> => {
    try { return await idbAll<T>(page, store); } catch { return []; }
  };
  await expect.poll(() => readAll<HouseholdRow>("households").then(rows => rows.length), { timeout: 15_000 }).toBe(2);
  const households = await idbAll<HouseholdRow>(page, "households");
  const real = households.find(h => h.name === "E2E Switched House");
  expect(real).toBeTruthy();
  expect(real?.isDemo).toBeFalsy();

  await expect.poll(
    () => readAll<{ key: string; value: unknown }>("meta").then(rows => rows.find(m => m.key === "active_household_id")?.value ?? null),
    { timeout: 15_000 },
  ).toBe(real?.id);

  await page.reload();
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible({ timeout: 20_000 });
  const metaAfterReload = await idbAll<{ key: string; value: unknown }>(page, "meta");
  expect(metaAfterReload.find(m => m.key === "active_household_id")?.value).toBe(real?.id);

  // The active (real) household has no demo members; demo data still exists untouched.
  const allMembers = await idbAll<MemberRow>(page, "members");
  expect(allMembers.filter(m => m.householdId === real?.id).map(m => m.name)).not.toContain("Maria");
  expect(allMembers.filter(m => m.householdId === "hh_maple").map(m => m.name)).toContain("Maria");
});
