import { db, DEFAULT_HOUSEHOLD_ID, getMeta, setMeta, PREFS_KEY } from "./db";
import { enqueueSync } from "./sync";
import { nowIso } from "./utils";
import { seedDemoData as seedDemoDataInternal } from "./seed";
import {
  uid, monthKey, defaultPreferences,
  type Event, type Chore, type ShoppingItem, type Note, type Recipe, type Transaction, type Bill,
  type Budget, type SavingsPlan, type Trip, type Ticket, type Package, type ActivityLog,
  type UserPreferences, type Member, type Household,
  createEventSchema, createChoreSchema, createShoppingItemSchema, createTransactionSchema, createBillSchema, createNoteSchema
} from "@household/shared";

export { seedDemoDataInternal as seedDemoData };

function base(householdId: string, actorId?: string) {
  const now = nowIso();
  return { id: uid(), householdId, createdAt: now, updatedAt: now, version: 1, deletedAt: null, createdBy: actorId, updatedBy: actorId };
}

async function log(householdId: string, entry: Omit<ActivityLog, "id"|"householdId"|"createdAt">) {
  const row: ActivityLog = { id: uid("act"), householdId, createdAt: nowIso(), ...entry };
  await db.activity.put(row);
}

export async function getPreferences(): Promise<UserPreferences> {
  return (await getMeta<UserPreferences>(PREFS_KEY)) ?? defaultPreferences;
}
export async function savePreferences(patch: Partial<UserPreferences>) {
  const current = await getPreferences();
  const next = { ...current, ...patch };
  await setMeta(PREFS_KEY, next);
  return next;
}

export async function getHousehold(id = DEFAULT_HOUSEHOLD_ID) {
  return db.households.get(id);
}
export async function updateHousehold(id: string, patch: Partial<Household>) {
  const existing = await db.households.get(id);
  if (!existing) throw new Error("Household not found");
  const next = { ...existing, ...patch, updatedAt: nowIso() };
  await db.households.put(next);
  await enqueueSync({ householdId: id, entityType: "household", entityId: id, operation: "update", payload: next, baseVersion: 1, operationVersion: 1 });
  return next;
}

export async function listMembers(householdId = DEFAULT_HOUSEHOLD_ID) {
  return db.members.where("householdId").equals(householdId).toArray();
}
export async function addMember(householdId: string, data: { name: string; email?: string; role?: Member["role"]; color?: string; isYou?: boolean }) {
  const initials = data.name.split(/\s+/).filter(Boolean).slice(0,2).map(p => p[0]!.toUpperCase()).join("") || "?";
  const member: Member = { id: uid("m"), householdId, name: data.name, initials, email: data.email ?? null, role: data.role ?? "member", color: data.color ?? "#6E9CF6", isYou: data.isYou };
  await db.members.put(member);
  await enqueueSync({ householdId, entityType: "member", entityId: member.id, operation: "create", payload: member, baseVersion: 0, operationVersion: 1 });
  await log(householdId, { actorName: "You", action: "created", entityType: "member", entityId: member.id, entityLabel: member.name, summary: `Added member ${member.name}` });
  return member;
}

// Events
export async function listEvents(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.events.where("householdId").equals(householdId).toArray()).filter(e => !e.deletedAt);
}
export async function createEvent(input: unknown, actor?: { id?: string; name?: string }) {
  const v = createEventSchema.parse(input);
  const event: Event = { ...base(DEFAULT_HOUSEHOLD_ID, actor?.id), title: v.title, description: v.description, start: v.start, end: v.end, allDay: v.allDay, location: v.location, assigneeIds: v.assigneeIds || [], recurrence: v.recurrence ?? null, reminderMinutes: v.reminderMinutes ?? null, color: pickEventColor() };
  await db.events.put(event);
  await enqueueSync({ householdId: event.householdId, entityType: "event", entityId: event.id, operation: "create", payload: event, baseVersion: 0, operationVersion: 1 });
  await log(event.householdId, { actorId: actor?.id, actorName: actor?.name || "You", action: "created", entityType: "event", entityId: event.id, entityLabel: event.title, summary: `Created event "${event.title}"` });
  return event;
}
export async function updateEvent(id: string, patch: Partial<Event>, actorName = "You") {
  const existing = await db.events.get(id);
  if (!existing) throw new Error("Event not found");
  const next: Event = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.events.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "event", entityId: next.id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "event", entityId: next.id, entityLabel: next.title, summary: `Updated event "${next.title}"` });
  return next;
}
export async function deleteEvent(id: string, actorName = "You") {
  const existing = await db.events.get(id);
  if (!existing) return;
  const next = { ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 };
  await db.events.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "event", entityId: next.id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "deleted", entityType: "event", entityId: id, entityLabel: existing.title, summary: `Deleted event "${existing.title}"` });
}

function pickEventColor() {
  const colors = ["#F2DCCF", "#E8E1F4", "#DCE6F7", "#D7DFEA", "#F3E2D5"];
  return colors[Math.floor(Math.random() * colors.length)];
}

// Chores
export async function listChores(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.chores.where("householdId").equals(householdId).toArray()).filter(c => !c.deletedAt);
}
export async function createChore(input: unknown, actorName = "You") {
  const v = createChoreSchema.parse(input);
  const chore: Chore = { ...base(DEFAULT_HOUSEHOLD_ID), title: v.title, description: v.description, assigneeIds: v.assigneeIds || [], dueDate: v.dueDate ?? null, dueTime: v.dueTime ?? null, recurrence: v.recurrence ?? null, priority: v.priority, status: "todo" };
  await db.chores.put(chore);
  await enqueueSync({ householdId: chore.householdId, entityType: "chore", entityId: chore.id, operation: "create", payload: chore, baseVersion: 0, operationVersion: 1 });
  await log(chore.householdId, { actorName, action: "created", entityType: "chore", entityId: chore.id, entityLabel: chore.title, summary: `Created chore "${chore.title}"` });
  return chore;
}
export async function updateChore(id: string, patch: Partial<Chore>, actorName = "You") {
  const existing = await db.chores.get(id);
  if (!existing) throw new Error("Chore not found");
  const next: Chore = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.chores.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "chore", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "chore", entityId: id, entityLabel: next.title, summary: `Updated chore "${next.title}"` });
  return next;
}
export async function toggleChore(id: string, actorName = "You", actorId?: string) {
  const existing = await db.chores.get(id);
  if (!existing) throw new Error("Chore not found");
  const done = existing.status !== "done";
  return updateChore(id, { status: done ? "done" : "todo", completedAt: done ? nowIso() : null, completedBy: done ? actorId ?? null : null }, actorName);
}
export async function deleteChore(id: string, actorName = "You") {
  const existing = await db.chores.get(id); if (!existing) return;
  await db.chores.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await enqueueSync({ householdId: existing.householdId, entityType: "chore", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "chore", entityId: id, entityLabel: existing.title, summary: `Deleted chore "${existing.title}"` });
}

// Shopping
export async function listShopping(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.shopping.where("householdId").equals(householdId).toArray()).filter(i => !i.deletedAt);
}
export async function createShoppingItem(input: unknown, actorName = "You") {
  const v = createShoppingItemSchema.parse(input);
  const item: ShoppingItem = { ...base(DEFAULT_HOUSEHOLD_ID), name: v.name, quantity: v.quantity, unit: v.unit, category: v.category || "General", store: v.store, assigneeId: v.assigneeId ?? null, addedBy: actorName, bought: false, boughtAt: null };
  await db.shopping.put(item);
  await enqueueSync({ householdId: item.householdId, entityType: "shopping_item", entityId: item.id, operation: "create", payload: item, baseVersion: 0, operationVersion: 1 });
  await log(item.householdId, { actorName, action: "created", entityType: "shopping_item", entityId: item.id, entityLabel: item.name, summary: `Added "${item.name}" to shopping list` });
  return item;
}
export async function updateShoppingItem(id: string, patch: Partial<ShoppingItem>, actorName = "You") {
  const existing = await db.shopping.get(id);
  if (!existing) throw new Error("Shopping item not found");
  const next: ShoppingItem = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.shopping.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "shopping_item", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "shopping_item", entityId: id, entityLabel: next.name, summary: `Updated shopping item "${next.name}"` });
  return next;
}
export async function toggleShoppingItem(id: string, actorName = "You") {
  const existing = await db.shopping.get(id); if (!existing) throw new Error("Item not found");
  const next: ShoppingItem = { ...existing, bought: !existing.bought, boughtAt: !existing.bought ? nowIso() : null, updatedAt: nowIso(), version: existing.version + 1 };
  await db.shopping.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "shopping_item", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "shopping_item", entityId: id, entityLabel: next.name, summary: `${next.bought ? "Bought" : "Unbought"} "${next.name}"` });
  return next;
}
export async function deleteShoppingItem(id: string, actorName = "You") {
  const existing = await db.shopping.get(id); if (!existing) return;
  await db.shopping.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await enqueueSync({ householdId: existing.householdId, entityType: "shopping_item", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "shopping_item", entityId: id, entityLabel: existing.name, summary: `Removed "${existing.name}" from shopping list` });
}

// Notes
export async function listNotes(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.notes.where("householdId").equals(householdId).toArray()).filter(n => !n.deletedAt);
}
export async function createNote(input: unknown, actorName = "You") {
  const v = createNoteSchema.parse(input);
  const note: Note = { ...base(DEFAULT_HOUSEHOLD_ID), title: v.title, body: v.body || "", pinned: v.pinned || false, category: v.category };
  await db.notes.put(note);
  await enqueueSync({ householdId: note.householdId, entityType: "note", entityId: note.id, operation: "create", payload: note, baseVersion: 0, operationVersion: 1 });
  await log(note.householdId, { actorName, action: "created", entityType: "note", entityId: note.id, entityLabel: note.title, summary: `Created note "${note.title}"` });
  return note;
}
export async function updateNote(id: string, patch: Partial<Note>, actorName = "You") {
  const existing = await db.notes.get(id); if (!existing) throw new Error("Note not found");
  const next: Note = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.notes.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "note", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "note", entityId: id, entityLabel: next.title, summary: `Updated note "${next.title}"` });
  return next;
}
export async function deleteNote(id: string, actorName = "You") {
  const existing = await db.notes.get(id); if (!existing) return;
  await db.notes.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await enqueueSync({ householdId: existing.householdId, entityType: "note", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "note", entityId: id, entityLabel: existing.title, summary: `Deleted note "${existing.title}"` });
}

// Recipes
export async function listRecipes(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.recipes.where("householdId").equals(householdId).toArray()).filter(r => !r.deletedAt);
}
export async function createRecipe(data: Omit<Recipe, "id"|"householdId"|"createdAt"|"updatedAt"|"version"|"deletedAt">, actorName="You") {
  const recipe: Recipe = { ...base(DEFAULT_HOUSEHOLD_ID), ...data };
  await db.recipes.put(recipe);
  await enqueueSync({ householdId: recipe.householdId, entityType: "recipe", entityId: recipe.id, operation: "create", payload: recipe, baseVersion: 0, operationVersion: 1 });
  await log(recipe.householdId, { actorName, action: "created", entityType: "recipe", entityId: recipe.id, entityLabel: recipe.title, summary: `Saved recipe "${recipe.title}"` });
  return recipe;
}
export async function updateRecipe(id: string, patch: Partial<Recipe>, actorName = "You") {
  const existing = await db.recipes.get(id);
  if (!existing) throw new Error("Recipe not found");
  const next: Recipe = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.recipes.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "recipe", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "recipe", entityId: id, entityLabel: next.title, summary: `Updated recipe "${next.title}"` });
  return next;
}
export async function deleteRecipe(id: string, actorName="You") {
  const existing = await db.recipes.get(id); if (!existing) return;
  await db.recipes.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await enqueueSync({ householdId: existing.householdId, entityType: "recipe", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "recipe", entityId: id, entityLabel: existing.title, summary: `Deleted recipe "${existing.title}"` });
}

// Transactions / Money
export async function listTransactions(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.transactions.where("householdId").equals(householdId).toArray()).filter(t => !t.deletedAt).sort((a,b)=> b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}
export async function createTransaction(input: unknown, actorName = "You") {
  const v = createTransactionSchema.parse(input);
  const tx: Transaction = { ...base(DEFAULT_HOUSEHOLD_ID), type: v.type, amountMinor: v.amountMinor, currency: v.currency || "INR", category: v.category, description: v.description, date: v.date, memberId: v.memberId ?? null, paymentMethod: v.paymentMethod, recurring: null, billId: v.billId ?? null, receiptUrl: null };
  await db.transactions.put(tx);
  await enqueueSync({ householdId: tx.householdId, entityType: "transaction", entityId: tx.id, operation: "create", payload: tx, baseVersion: 0, operationVersion: 1 });
  await log(tx.householdId, { actorName, action: "created", entityType: "transaction", entityId: tx.id, entityLabel: tx.description, summary: `Logged ${tx.type} "${tx.description}"` });
  await recalcBudgetSpent(tx.householdId);
  return tx;
}
export async function updateTransaction(id: string, patch: Partial<Transaction>, actorName = "You") {
  const existing = await db.transactions.get(id);
  if (!existing) throw new Error("Transaction not found");
  const next: Transaction = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.transactions.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "transaction", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "transaction", entityId: id, entityLabel: next.description, summary: `Updated transaction "${next.description}"` });
  await recalcBudgetSpent(next.householdId);
  return next;
}
export async function deleteTransaction(id: string, actorName="You") {
  const existing = await db.transactions.get(id); if (!existing) return;
  await db.transactions.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await enqueueSync({ householdId: existing.householdId, entityType: "transaction", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "transaction", entityId: id, entityLabel: existing.description, summary: `Deleted transaction "${existing.description}"` });
  await recalcBudgetSpent(existing.householdId);
}

// Bills
export async function listBills(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.bills.where("householdId").equals(householdId).toArray()).filter(b => !b.deletedAt);
}
export async function createBill(input: unknown, actorName = "You") {
  const v = createBillSchema.parse(input);
  const status = computeBillStatus(v.dueDate, false);
  const bill: Bill = { ...base(DEFAULT_HOUSEHOLD_ID), name: v.name, provider: v.provider, amountMinor: v.amountMinor, currency: v.currency || "INR", dueDate: v.dueDate, recurrence: v.recurrence ?? null, status, assigneeId: v.assigneeId ?? null, notes: v.notes, lastPaidAt: null };
  await db.bills.put(bill);
  await enqueueSync({ householdId: bill.householdId, entityType: "bill", entityId: bill.id, operation: "create", payload: bill, baseVersion: 0, operationVersion: 1 });
  await log(bill.householdId, { actorName, action: "created", entityType: "bill", entityId: bill.id, entityLabel: bill.name, summary: `Added bill "${bill.name}"` });
  return bill;
}
export async function updateBill(id: string, patch: Partial<Bill>, actorName = "You") {
  const existing = await db.bills.get(id);
  if (!existing) throw new Error("Bill not found");
  const next: Bill = {
    ...existing,
    ...patch,
    status: patch.dueDate ? computeBillStatus(patch.dueDate, existing.status === "paid") : existing.status,
    updatedAt: nowIso(),
    version: existing.version + 1,
  };
  await db.bills.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "bill", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "bill", entityId: id, entityLabel: next.name, summary: `Updated bill "${next.name}"` });
  return next;
}

export function computeBillStatus(dueDate: string, paid: boolean): Bill["status"] {
  if (paid) return "paid";
  const today = new Date(); today.setHours(0,0,0,0);
  const due = new Date(dueDate + "T00:00:00");
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) return "overdue";
  if (diffDays <= 3) return "due";
  return "upcoming";
}
export async function markBillPaid(id: string, actorName = "You") {
  const existing = await db.bills.get(id); if (!existing) throw new Error("Bill not found");
  const next: Bill = { ...existing, status: "paid", lastPaidAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 };
  await db.bills.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "bill", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  // also create a transaction
  await createTransaction({ type: "expense", amountMinor: next.amountMinor, currency: next.currency, category: "Bills", description: `${next.name} payment`, date: new Date().toISOString().slice(0,10), billId: next.id }, actorName);
  await log(next.householdId, { actorName, action: "updated", entityType: "bill", entityId: id, entityLabel: next.name, summary: `Marked bill "${next.name}" as paid` });
  return next;
}
export async function deleteBill(id: string, actorName="You") {
  const existing = await db.bills.get(id); if (!existing) return;
  await db.bills.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await enqueueSync({ householdId: existing.householdId, entityType: "bill", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "bill", entityId: id, entityLabel: existing.name, summary: `Deleted bill "${existing.name}"` });
}

// Budgets
export async function listBudgets(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.budgets.where("householdId").equals(householdId).toArray()).filter(b => !b.deletedAt);
}
export async function upsertBudget(data: { category: string; month: string; limitMinor: number; currency: string; householdId?: string }) {
  const householdId = data.householdId || DEFAULT_HOUSEHOLD_ID;
  const existing = (await db.budgets.where("householdId").equals(householdId).toArray()).find(b => b.category === data.category && b.month === data.month && !b.deletedAt);
  if (existing) {
    const next = { ...existing, limitMinor: data.limitMinor, updatedAt: nowIso(), version: existing.version + 1 };
    await db.budgets.put(next);
    await enqueueSync({ householdId, entityType: "budget", entityId: next.id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
    await log(householdId, { actorName: "You", action: "updated", entityType: "budget", entityId: next.id, entityLabel: next.category, summary: `Updated ${next.category} budget` });
    return next;
  }
  const row: Budget = { ...base(householdId), category: data.category, month: data.month, limitMinor: data.limitMinor, currency: data.currency, spentMinor: 0 };
  await db.budgets.put(row);
  await enqueueSync({ householdId, entityType: "budget", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(householdId, { actorName: "You", action: "created", entityType: "budget", entityId: row.id, entityLabel: row.category, summary: `Created ${row.category} budget` });
  return row;
}
export async function recalcBudgetSpent(householdId = DEFAULT_HOUSEHOLD_ID) {
  const budgets = await listBudgets(householdId);
  const txs = await listTransactions(householdId);
  for (const b of budgets) {
    const spent = txs.filter(t => t.type === "expense" && monthKey(t.date) === b.month && t.category.toLowerCase() === b.category.toLowerCase())
      .reduce((s, t) => s + t.amountMinor, 0);
    if (spent !== b.spentMinor) await db.budgets.put({ ...b, spentMinor: spent, updatedAt: nowIso() });
  }
}

// Savings
export async function listSavings(householdId = DEFAULT_HOUSEHOLD_ID) { return (await db.savings.where("householdId").equals(householdId).toArray()).filter(s => !s.deletedAt); }
export async function createSavingsPlan(data: { name: string; targetMinor: number; currency: string; deadline?: string | null; color?: string }) {
  const row: SavingsPlan = { ...base(DEFAULT_HOUSEHOLD_ID), name: data.name, targetMinor: data.targetMinor, currentMinor: 0, currency: data.currency, deadline: data.deadline ?? null, color: data.color || "#DCE6F7", contributions: [] };
  await db.savings.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "savings_plan", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName: "You", action: "created", entityType: "savings_plan", entityId: row.id, entityLabel: row.name, summary: `Created savings goal "${row.name}"` });
  return row;
}
export async function contributeSavings(id: string, amountMinor: number, memberId?: string, note?: string) {
  const existing = await db.savings.get(id); if (!existing) throw new Error("Plan not found");
  const contrib = { id: uid("contrib"), amountMinor, date: new Date().toISOString().slice(0,10), memberId, note };
  const next: SavingsPlan = { ...existing, currentMinor: existing.currentMinor + amountMinor, contributions: [...existing.contributions, contrib], updatedAt: nowIso(), version: existing.version + 1 };
  await db.savings.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "savings_plan", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName: "You", action: "updated", entityType: "savings_plan", entityId: id, entityLabel: next.name, summary: `Added a savings contribution to "${next.name}"` });
  return next;
}

// Trips / Tickets / Packages
export async function listTrips(householdId = DEFAULT_HOUSEHOLD_ID) { return (await db.trips.where("householdId").equals(householdId).toArray()).filter(t => !t.deletedAt).sort((a,b)=>a.startDate.localeCompare(b.startDate)); }
export async function createTrip(data: Omit<Trip, "id"|"householdId"|"createdAt"|"updatedAt"|"version"|"deletedAt">) {
  const row: Trip = { ...base(DEFAULT_HOUSEHOLD_ID), ...data };
  await db.trips.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "trip", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName: "You", action: "created", entityType: "trip", entityId: row.id, entityLabel: row.name, summary: `Created trip "${row.name}"` });
  return row;
}
export async function updateTrip(id: string, patch: Partial<Trip>) {
  const existing = await db.trips.get(id); if (!existing) throw new Error("Trip not found");
  const next = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.trips.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "trip", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName: "You", action: "updated", entityType: "trip", entityId: id, entityLabel: next.name, summary: `Updated trip "${next.name}"` });
  return next;
}
export async function deleteTrip(id: string) {
  const existing = await db.trips.get(id); if (!existing) return;
  await db.trips.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await enqueueSync({ householdId: existing.householdId, entityType: "trip", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: existing.version + 1 });
  await log(existing.householdId, { actorName: "You", action: "deleted", entityType: "trip", entityId: id, entityLabel: existing.name, summary: `Deleted trip "${existing.name}"` });
}

export async function listTickets(householdId = DEFAULT_HOUSEHOLD_ID) { return (await db.tickets.where("householdId").equals(householdId).toArray()).filter(t => !t.deletedAt); }
export async function createTicket(data: Omit<Ticket, "id"|"householdId"|"createdAt"|"updatedAt"|"version"|"deletedAt">) {
  const row: Ticket = { ...base(DEFAULT_HOUSEHOLD_ID), ...data };
  await db.tickets.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "ticket", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName: "You", action: "created", entityType: "ticket", entityId: row.id, entityLabel: row.title, summary: `Saved ticket "${row.title}"` });
  return row;
}
export async function updateTicket(id: string, patch: Partial<Ticket>) {
  const existing = await db.tickets.get(id);
  if (!existing) throw new Error("Ticket not found");
  const next: Ticket = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.tickets.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "ticket", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName: "You", action: "updated", entityType: "ticket", entityId: id, entityLabel: next.title, summary: `Updated ticket "${next.title}"` });
  return next;
}
export async function deleteTicket(id: string) {
  const existing = await db.tickets.get(id); if (!existing) return;
  const next = { ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 };
  await db.tickets.put(next);
  await enqueueSync({ householdId: existing.householdId, entityType: "ticket", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: next.version });
  await log(existing.householdId, { actorName: "You", action: "deleted", entityType: "ticket", entityId: id, entityLabel: existing.title, summary: `Deleted ticket "${existing.title}"` });
}

export async function listPackages(householdId = DEFAULT_HOUSEHOLD_ID) { return (await db.packages.where("householdId").equals(householdId).toArray()).filter(p => !p.deletedAt); }
export async function createPackage(data: Omit<Package, "id"|"householdId"|"createdAt"|"updatedAt"|"version"|"deletedAt">) {
  const row: Package = { ...base(DEFAULT_HOUSEHOLD_ID), ...data };
  await db.packages.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "package", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName: "You", action: "created", entityType: "package", entityId: row.id, entityLabel: row.name, summary: `Added package "${row.name}"` });
  return row;
}
export async function updatePackage(id: string, patch: Partial<Package>) {
  const existing = await db.packages.get(id); if (!existing) throw new Error("Package not found");
  const next = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.packages.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "package", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName: "You", action: "updated", entityType: "package", entityId: id, entityLabel: next.name, summary: `Updated package "${next.name}"` });
  return next;
}
export async function deletePackage(id: string) {
  const existing = await db.packages.get(id); if (!existing) return;
  const next = { ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 };
  await db.packages.put(next);
  await enqueueSync({ householdId: existing.householdId, entityType: "package", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: next.version });
  await log(existing.householdId, { actorName: "You", action: "deleted", entityType: "package", entityId: id, entityLabel: existing.name, summary: `Deleted package "${existing.name}"` });
}

export async function listActivity(householdId = DEFAULT_HOUSEHOLD_ID, limit = 100) {
  const rows = await db.activity.where("householdId").equals(householdId).reverse().sortBy("createdAt");
  return rows.slice(0, limit);
}

// AI action log / quota (local)
export async function getAiUsageCount(householdId = DEFAULT_HOUSEHOLD_ID) {
  const month = new Date().toISOString().slice(0,7);
  const key = `ai_usage_${householdId}_${month}`;
  return (await getMeta<number>(key)) ?? 0;
}
export async function incrementAiUsage(householdId = DEFAULT_HOUSEHOLD_ID) {
  const month = new Date().toISOString().slice(0,7);
  const key = `ai_usage_${householdId}_${month}`;
  const n = ((await getMeta<number>(key)) ?? 0) + 1;
  await setMeta(key, n);
  return n;
}
export async function resetDemoData() {
  await db.delete();
  await db.open();
  await seedDemoDataInternal();
}