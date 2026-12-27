import test from "node:test";
import assert from "node:assert/strict";
import { createEventSchema, formatMoneyMinor, monthKey } from "./index.ts";

test("createEventSchema validates required fields", () => {
  const parsed = createEventSchema.safeParse({ title: "Dinner", start: "2026-01-01T18:00:00Z", end: "2026-01-01T19:00:00Z" });
  assert.equal(parsed.success, true);
  const bad = createEventSchema.safeParse({ title: "", start: "x" });
  assert.equal(bad.success, false);
});

test("formatMoneyMinor formats INR", () => {
  const s = formatMoneyMinor(125000, "INR", "en-IN");
  assert.match(s, /1,250/);
});

test("monthKey returns YYYY-MM", () => {
  assert.equal(monthKey(new Date("2026-03-05T00:00:00Z")), "2026-03");
});
