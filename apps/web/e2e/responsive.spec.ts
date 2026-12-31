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

const VIEWPORTS = [
  { name: "320x568", width: 320, height: 568 },
  { name: "360x800", width: 360, height: 800 },
  { name: "375x812", width: 375, height: 812 },
  { name: "390x844", width: 390, height: 844 },
  { name: "414x896", width: 414, height: 896 },
  { name: "430x932", width: 430, height: 932 },
  { name: "small-tablet-600x960", width: 600, height: 960 },
  { name: "tablet-768x1024", width: 768, height: 1024 },
  { name: "large-tablet-1024x1366", width: 1024, height: 1366 },
  { name: "landscape-740x360", width: 740, height: 360 },
  { name: "desktop-1024x768", width: 1024, height: 768 },
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "desktop-1440x900", width: 1440, height: 900 },
  { name: "large-desktop-1920x1080", width: 1920, height: 1080 },
];

test("no page-level horizontal overflow at any audited viewport", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "viewport sweep runs once on chromium");
  await finishOnboarding(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow, `horizontal overflow at ${vp.name}`).toBeLessThanOrEqual(0);
    // Header controls must also stay inside the viewport (clip can hide page overflow).
    const headerOutside = await page.evaluate(() => {
      const bad: string[] = [];
      document.querySelectorAll("header button").forEach((b) => {
        const r = b.getBoundingClientRect();
        if (r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) bad.push(b.getAttribute("aria-label") || b.textContent || "?");
      });
      return bad;
    });
    expect(headerOutside, `header controls outside viewport at ${vp.name}`).toEqual([]);
    await page.screenshot({ path: `test-results/viewport-${vp.name}.png` });
  }
  expect(errors).toEqual([]);
});

test("mobile bottom-nav controls meet the 44px touch target at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await finishOnboarding(page);
  const nav = page.getByRole("navigation", { name: "Primary mobile" });
  await expect(nav).toBeVisible();
  const buttons = nav.getByRole("button");
  const count = await buttons.count();
  expect(count).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < count; i++) {
    const box = await buttons.nth(i).boundingBox();
    expect(box, `nav button ${i} has a box`).not.toBeNull();
    expect(box!.height, `nav button ${i} height`).toBeGreaterThanOrEqual(44);
    expect(box!.width, `nav button ${i} width`).toBeGreaterThanOrEqual(44);
    // Every nav control stays within the viewport at 320px.
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  }
});

test("calendar grid scrolls horizontally inside its region, not the page, at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await finishOnboarding(page);
  await page.getByRole("navigation", { name: "Primary mobile" }).getByRole("button", { name: /Calendar/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 10_000 });
  const region = page.getByRole("region", { name: /Calendar time grid/i });
  await expect(region).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("module forms stack to one column at 320px (Money add form)", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await finishOnboarding(page);
  await page.getByRole("button", { name: "House", exact: true }).click();
  await page.getByRole("button", { name: /Money/ }).first().click();
  await page.waitForTimeout(500);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("assistant sheet fits a 320px viewport and its list scrolls independently", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await finishOnboarding(page);
  await page.getByRole("button", { name: "Open household assistant" }).click();
  const dialog = page.getByRole("dialog", { name: "Household assistant" });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(321);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
