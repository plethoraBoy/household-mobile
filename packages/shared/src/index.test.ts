import test from "node:test";
import assert from "node:assert/strict";
import { createEventSchema, formatMoneyMinor, monthKey, habitStreak, accountBalanceMinor, nextSubscriptionDate, utilityUsage, createContactSchemaStrict, createUtilityReadingSchemaStrict, createAccountSchemaStrict, createHabitSchemaStrict } from "./index.ts";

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

import { createTransactionSchemaStrict, createEventSchemaStrict, nextOccurrence, monthlyTotals, spendByCategory, memberBalances, parseMoneyToMinor, createInventorySchemaStrict } from "./index.ts";

test("strict transaction rejects NaN/Infinity/negative", () => {
  const base = { type: "expense", category: "Food", description: "Lunch", date: "2026-01-01", currency: "INR" };
  assert.equal(createTransactionSchemaStrict.safeParse({ ...base, amountMinor: NaN }).success, false);
  assert.equal(createTransactionSchemaStrict.safeParse({ ...base, amountMinor: Infinity }).success, false);
  assert.equal(createTransactionSchemaStrict.safeParse({ ...base, amountMinor: -5 }).success, false);
  assert.equal(createTransactionSchemaStrict.safeParse({ ...base, amountMinor: 12.5 }).success, false);
  assert.equal(createTransactionSchemaStrict.safeParse({ ...base, amountMinor: 1250 }).success, true);
});
test("event schema requires end after start", () => {
  assert.equal(createEventSchemaStrict.safeParse({ title: "X", start: "2026-01-01T10:00:00Z", end: "2026-01-01T09:00:00Z" }).success, false);
  assert.equal(createEventSchemaStrict.safeParse({ title: "X", start: "2026-01-01T09:00:00Z", end: "2026-01-01T10:00:00Z" }).success, true);
});
test("inventory rejects expiry before purchase", () => {
  assert.equal(createInventorySchemaStrict.safeParse({ name: "Rice", quantity: 2, unit: "kg", purchaseDate: "2026-02-01", expiryDate: "2026-01-01" }).success, false);
});
test("nextOccurrence advances correctly", () => {
  assert.equal(nextOccurrence("2026-01-31", "monthly"), "2026-02-28");
  assert.equal(nextOccurrence("2026-01-01", "weekly"), "2026-01-08");
  assert.equal(nextOccurrence("2026-01-01", "3 days"), "2026-01-04");
  assert.equal(nextOccurrence("2026-01-01", null), null);
});
test("monthlyTotals excludes transfers and deleted", () => {
  const totals = monthlyTotals([
    { type: "income", amountMinor: 10000, date: "2026-01-05" },
    { type: "expense", amountMinor: 3000, date: "2026-01-06", category: "Food" },
    { type: "transfer", amountMinor: 9999, date: "2026-01-07" },
    { type: "expense", amountMinor: 5000, date: "2026-01-08", deletedAt: "2026-01-09" },
  ] as any, "2026-01");
  assert.deepEqual(totals, { incomeMinor: 10000, expenseMinor: 3000 });
});
test("spendByCategory sums expenses only", () => {
  const rows = spendByCategory([{ type: "expense", amountMinor: 100, category: "A" }, { type: "expense", amountMinor: 50, category: "A" }, { type: "income", amountMinor: 9, category: "A" }] as any);
  assert.deepEqual(rows, [{ category: "A", amountMinor: 150 }]);
});
test("memberBalances equal split settles", () => {
  const b = memberBalances([{ description: "x", amountMinor: 1000, currency: "INR", date: "2026-01-01", paidById: "a", splitIds: ["a", "b"] } as any], [{ fromId: "b", toId: "a", amountMinor: 500, currency: "INR", date: "2026-01-02" } as any]);
  assert.deepEqual(Object.fromEntries(b.map(x => [x.memberId, x.netMinor])), { a: 0, b: 0 });
});
test("parseMoneyToMinor is integer-safe", () => {
  assert.equal(parseMoneyToMinor("12.34"), 1234);
  assert.equal(parseMoneyToMinor("-5"), null);
  assert.equal(parseMoneyToMinor("abc"), null);
});
test("daily habit streak counts consecutive days, pending today does not erase it", () => {
  const comps = [{date:"2026-12-27"},{date:"2026-12-28"}];
  assert.equal(habitStreak({schedule:"daily"}, comps, "2026-12-29"), 2);
  assert.equal(habitStreak({schedule:"daily"}, comps, "2026-12-28"), 2);
  assert.equal(habitStreak({schedule:"daily"}, [{date:"2026-12-25"}], "2026-12-29"), 0);
});
test("weekly habit streak requires target per week", () => {
  const comps = [{date:"2026-12-21"},{date:"2026-12-23"},{date:"2026-12-28"},{date:"2026-12-29"}];
  assert.equal(habitStreak({schedule:"weekly", targetPerWeek:2}, comps, "2026-12-29"), 2);
  assert.equal(habitStreak({schedule:"weekly", targetPerWeek:3}, comps, "2026-12-29"), 0);
});
test("account balance = opening + income - expenses, transfers/deleted excluded", () => {
  const bal = accountBalanceMinor({openingMinor:1000}, [
    {type:"income", amountMinor:500, date:"2026-12-01"} as any,
    {type:"expense", amountMinor:300, date:"2026-12-02"} as any,
    {type:"transfer", amountMinor:999, date:"2026-12-03"} as any,
    {type:"expense", amountMinor:999, date:"2026-12-03", deletedAt:"x"} as any,
  ]);
  assert.equal(bal, 1200);
});
test("subscription next date advances monthly with clamping", () => {
  assert.equal(nextSubscriptionDate({billingCycle:"monthly", nextRenewalDate:"2026-01-31"}), "2026-02-28");
  assert.equal(nextSubscriptionDate({billingCycle:"yearly", nextRenewalDate:"2026-06-15"}), "2027-06-15");
});
test("utility usage delta from last two readings", () => {
  const u = utilityUsage([{date:"2026-11-01", value:100},{date:"2026-12-01", value:135.5}]);
  assert.equal(u.delta, 35.5);
  assert.equal(utilityUsage([{date:"2026-12-01", value:10}]).delta, null);
});
test("v3 schemas reject bad phone, negative reading, fractional account opening", () => {
  assert.equal(createContactSchemaStrict.safeParse({name:"Sam", phone:"abc"}).success, false);
  assert.equal(createContactSchemaStrict.safeParse({name:"Sam", phone:"+91 98765 43210"}).success, true);
  assert.equal(createUtilityReadingSchemaStrict.safeParse({accountId:"a1", date:"2026-12-01", value:-5, unit:"kWh"}).success, false);
  assert.equal(createAccountSchemaStrict.safeParse({name:"Cash", openingMinor:10.5}).success, false);
  assert.equal(createHabitSchemaStrict.safeParse({name:"Read", schedule:"weekly", targetPerWeek:9}).success, false);
});
