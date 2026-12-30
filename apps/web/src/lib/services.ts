import { db, DEFAULT_HOUSEHOLD_ID, getMeta, setMeta, PREFS_KEY } from "./db";
import { enqueueSync } from "./sync";
import { nowIso } from "./utils";
import { seedDemoData as seedDemoDataInternal } from "./seed";
import {
  uid, monthKey, defaultPreferences,
  type Event, type Chore, type ShoppingItem, type Note, type Recipe, type Transaction, type Bill,
  type Budget, type SavingsPlan, type Trip, type Ticket, type Package, type ActivityLog,
  type UserPreferences, type Member, type Household,
  createEventSchemaStrict, createChoreSchemaStrict, createShoppingItemSchemaStrict, createTransactionSchemaStrict, createBillSchemaStrict, createNoteSchema,
  createInventorySchemaStrict, createMealPlanSchemaStrict, createMaintenanceSchemaStrict,
  monthlyTotals, spendByCategory, memberBalances, nextOccurrence, isLowStock, accountBalanceMinor, nextSubscriptionDate, utilityUsage, isDueSoon, isOverdueDate,
  createHabitSchemaStrict, createHabitCompletionSchemaStrict, createAccountSchemaStrict, createSubscriptionSchemaStrict,
  createUtilityAccountSchemaStrict, createUtilityReadingSchemaStrict, createContactSchemaStrict, createNotificationSchemaStrict,
  createVehicleSchemaStrict, createPetSchemaStrict, createPetCareSchemaStrict,
  type InventoryItem, type MealPlanEntry, type MaintenanceItem, type HouseholdDocument, type SharedExpense, type Settlement,
  type Habit, type HabitCompletion, type Account, type Subscription, type UtilityAccount, type UtilityReading, type HouseholdContact, type AppNotification, type Vehicle, type Pet, type PetCareRecord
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
  const v = createEventSchemaStrict.parse(input);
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
  const v = createChoreSchemaStrict.parse(input);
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
export async function spawnNextChoreOccurrence(chore: Chore) {
  if (!chore.recurrence || !chore.dueDate) return null;
  const nextDate = nextOccurrence(chore.dueDate, chore.recurrence);
  if (!nextDate) return null;
  const dupes = (await listChores(DEFAULT_HOUSEHOLD_ID)).filter(c => c.title === chore.title && c.dueDate === nextDate && c.status !== "done");
  if (dupes.length) return dupes[0];
  const row: Chore = { ...base(DEFAULT_HOUSEHOLD_ID), title: chore.title, description: chore.description, assigneeIds: chore.assigneeIds, dueDate: nextDate, dueTime: chore.dueTime ?? null, recurrence: chore.recurrence, priority: chore.priority, status: "todo" };
  await db.chores.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "chore", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  return row;
}
export async function toggleChore(id: string, actorName = "You", actorId?: string) {
  const existing = await db.chores.get(id);
  if (!existing) throw new Error("Chore not found");
  const done = existing.status !== "done";
  const updated = await updateChore(id, { status: done ? "done" : "todo", completedAt: done ? nowIso() : null, completedBy: done ? actorId ?? null : null }, actorName);
  if (done) await spawnNextChoreOccurrence(existing);
  return updated;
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
  const v = createShoppingItemSchemaStrict.parse(input);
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
  const v = createTransactionSchemaStrict.parse(input);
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
  const v = createBillSchemaStrict.parse(input);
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
export async function scheduleNextBillOccurrence(bill: Bill, actorName = "You") {
  if (!bill.recurrence) return null;
  const nextDate = nextOccurrence(bill.dueDate, bill.recurrence);
  if (!nextDate) return null;
  const row: Bill = { ...base(DEFAULT_HOUSEHOLD_ID), name: bill.name, provider: bill.provider, amountMinor: bill.amountMinor, currency: bill.currency, dueDate: nextDate, recurrence: bill.recurrence, status: computeBillStatus(nextDate, false), assigneeId: bill.assigneeId ?? null, notes: bill.notes, lastPaidAt: null };
  await db.bills.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "bill", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  return row;
}
export async function markBillPaid(id: string, actorName = "You") {
  const existing = await db.bills.get(id); if (!existing) throw new Error("Bill not found");
  if (existing.status === "paid") return existing; // idempotent: never double-charge
  const now = nowIso();
  const next: Bill = { ...existing, status: "paid", lastPaidAt: now, updatedAt: now, version: existing.version + 1 };
  const tx: Transaction = {
    ...base(existing.householdId, undefined), type: "expense", amountMinor: existing.amountMinor,
    currency: existing.currency, category: "Bills", description: `${existing.name} payment`,
    date: new Date().toISOString().slice(0, 10), memberId: null, paymentMethod: undefined,
    recurring: null, billId: existing.id, receiptUrl: null,
  };
  // Atomic: bill + exactly one payment transaction, or neither.
  await db.transaction("rw", [db.bills, db.transactions], async () => {
    await db.bills.put(next);
    await db.transactions.put(tx);
  });
  await enqueueSync({ householdId: next.householdId, entityType: "bill", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await enqueueSync({ householdId: tx.householdId, entityType: "transaction", entityId: tx.id, operation: "create", payload: tx, baseVersion: 0, operationVersion: 1 });
  await log(next.householdId, { actorName, action: "updated", entityType: "bill", entityId: id, entityLabel: next.name, summary: `Marked bill "${next.name}" as paid` });
  await recalcBudgetSpent(next.householdId);
  await scheduleNextBillOccurrence(next, actorName);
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


/* ---------- Inventory / Pantry ---------- */
export async function listInventory(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.inventory.where("householdId").equals(householdId).toArray()).filter(i => !i.deletedAt).sort((a,b)=>a.name.localeCompare(b.name));
}
export async function createInventoryItem(input: unknown, actorName = "You") {
  const v = createInventorySchemaStrict.parse(input);
  const item: InventoryItem = { ...base(DEFAULT_HOUSEHOLD_ID), name: v.name, category: v.category, quantity: v.quantity, unit: v.unit, location: v.location ?? null, minStock: v.minStock, purchaseDate: v.purchaseDate ?? null, expiryDate: v.expiryDate ?? null, notes: v.notes ?? null, priceMinor: v.priceMinor ?? null };
  await db.inventory.put(item);
  await enqueueSync({ householdId: item.householdId, entityType: "inventory", entityId: item.id, operation: "create", payload: item, baseVersion: 0, operationVersion: 1 });
  await log(item.householdId, { actorName, action: "created", entityType: "inventory", entityId: item.id, entityLabel: item.name, summary: `Added inventory item "${item.name}"` });
  return item;
}
export async function updateInventoryItem(id: string, patch: Partial<InventoryItem>, actorName = "You") {
  const existing = await db.inventory.get(id); if (!existing) throw new Error("Inventory item not found");
  const merged = { ...existing, ...patch };
  createInventorySchemaStrict.parse({ name: merged.name, category: merged.category, quantity: merged.quantity, unit: merged.unit, location: merged.location, minStock: merged.minStock, purchaseDate: merged.purchaseDate, expiryDate: merged.expiryDate, notes: merged.notes, priceMinor: merged.priceMinor });
  const next: InventoryItem = { ...merged, updatedAt: nowIso(), version: existing.version + 1 };
  await db.inventory.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "inventory", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "inventory", entityId: id, entityLabel: next.name, summary: `Updated inventory "${next.name}"` });
  return next;
}
export async function adjustInventory(id: string, delta: number, actorName = "You") {
  const existing = await db.inventory.get(id); if (!existing) throw new Error("Inventory item not found");
  return updateInventoryItem(id, { quantity: Math.max(0, existing.quantity + delta) }, actorName);
}
export async function deleteInventoryItem(id: string, actorName = "You") {
  const existing = await db.inventory.get(id); if (!existing) return;
  const next = { ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 };
  await db.inventory.put(next);
  await enqueueSync({ householdId: existing.householdId, entityType: "inventory", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: next.version });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "inventory", entityId: id, entityLabel: existing.name, summary: `Removed inventory "${existing.name}"` });
}
export async function addLowStockToShopping(actorName = "You") {
  const inv = await listInventory();
  const low = inv.filter(i => isLowStock(i.quantity, i.minStock));
  let added = 0;
  for (const item of low) {
    const needed = Math.max(1, Math.ceil(item.minStock - item.quantity + 1));
    await createShoppingItem({ name: item.name, quantity: String(needed), unit: item.unit, category: item.category || "Groceries" }, actorName);
    added++;
  }
  return added;
}

/* ---------- Meal Planner ---------- */
export async function listMealPlan(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.mealPlan.where("householdId").equals(householdId).toArray()).filter(m => !m.deletedAt).sort((a,b)=>a.date.localeCompare(b.date));
}
export async function createMealPlanEntry(input: unknown, actorName = "You") {
  const v = createMealPlanSchemaStrict.parse(input);
  const row: MealPlanEntry = { ...base(DEFAULT_HOUSEHOLD_ID), date: v.date, slot: v.slot, title: v.title, recipeId: v.recipeId ?? null, servings: v.servings ?? null, notes: v.notes ?? null };
  await db.mealPlan.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "meal_plan", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "meal_plan", entityId: row.id, entityLabel: row.title, summary: `Planned ${row.slot} on ${row.date}: ${row.title}` });
  return row;
}
export async function deleteMealPlanEntry(id: string, actorName = "You") {
  const existing = await db.mealPlan.get(id); if (!existing) return;
  const next = { ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 };
  await db.mealPlan.put(next);
  await enqueueSync({ householdId: existing.householdId, entityType: "meal_plan", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: next.version });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "meal_plan", entityId: id, entityLabel: existing.title, summary: `Removed planned meal "${existing.title}"` });
}
export async function generateShoppingFromMealPlan(fromDate: string, toDate: string, actorName = "You") {
  const entries = (await listMealPlan()).filter(m => m.date >= fromDate && m.date <= toDate);
  const inventory = await listInventory();
  const stockByName = new Map(inventory.map(i => [i.name.toLowerCase(), i.quantity]));
  let added = 0; const neededItems: { name: string; quantity?: string; unit?: string }[] = [];
  for (const e of entries) {
    if (e.recipeId) {
      const recipe = await db.recipes.get(e.recipeId);
      if (recipe && !recipe.deletedAt) {
        for (const ing of recipe.ingredients) {
          const have = stockByName.get(String(ing.name).toLowerCase()) ?? 0;
          if (have > 0) continue; // already in pantry — don't buy duplicates
          neededItems.push({ name: ing.name, quantity: ing.quantity, unit: ing.unit });
        }
        continue;
      }
    }
    if (e.title) neededItems.push({ name: e.title });
  }
  const seen = new Set<string>();
  for (const item of neededItems) {
    const key = item.name.toLowerCase();
    if (seen.has(key)) continue; seen.add(key);
    await createShoppingItem({ name: item.name, quantity: item.quantity, unit: item.unit, category: "Groceries" }, actorName);
    added++;
  }
  if (added) await log(DEFAULT_HOUSEHOLD_ID, { actorName, action: "created", entityType: "meal_plan", summary: `Generated ${added} shopping items from meal plan` });
  return added;
}

/* ---------- Home Maintenance ---------- */
export async function listMaintenance(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.maintenance.where("householdId").equals(householdId).toArray()).filter(m => !m.deletedAt).sort((a,b)=>a.name.localeCompare(b.name));
}
export async function createMaintenanceItem(input: unknown, actorName = "You") {
  const v = createMaintenanceSchemaStrict.parse(input);
  const row: MaintenanceItem = { ...base(DEFAULT_HOUSEHOLD_ID), name: v.name, category: v.category, brand: v.brand ?? null, model: v.model ?? null, purchaseDate: v.purchaseDate ?? null, warrantyExpiry: v.warrantyExpiry ?? null, serviceProvider: v.serviceProvider ?? null, instructions: v.instructions ?? null, nextServiceDate: v.nextServiceDate ?? null, serviceIntervalDays: v.serviceIntervalDays ?? null, serviceHistory: [], documentName: v.documentName ?? null };
  await db.maintenance.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "maintenance", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "maintenance", entityId: row.id, entityLabel: row.name, summary: `Added maintenance item "${row.name}"` });
  return row;
}
export async function updateMaintenanceItem(id: string, patch: Partial<MaintenanceItem>, actorName = "You") {
  const existing = await db.maintenance.get(id); if (!existing) throw new Error("Maintenance item not found");
  const next: MaintenanceItem = { ...existing, ...patch, updatedAt: nowIso(), version: existing.version + 1 };
  await db.maintenance.put(next);
  await enqueueSync({ householdId: next.householdId, entityType: "maintenance", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(next.householdId, { actorName, action: "updated", entityType: "maintenance", entityId: id, entityLabel: next.name, summary: `Updated "${next.name}"` });
  return next;
}
export async function recordService(id: string, note: string, costMinor?: number | null, actorName = "You") {
  const existing = await db.maintenance.get(id); if (!existing) throw new Error("Maintenance item not found");
  const todayStr = new Date().toISOString().slice(0, 10);
  const nextService = existing.serviceIntervalDays ? nextOccurrence(todayStr, `${existing.serviceIntervalDays} days`) : existing.nextServiceDate;
  return updateMaintenanceItem(id, { serviceHistory: [...existing.serviceHistory, { id: uid("svc"), date: todayStr, note, costMinor: costMinor ?? null }], nextServiceDate: nextService }, actorName);
}
export async function deleteMaintenanceItem(id: string, actorName = "You") {
  const existing = await db.maintenance.get(id); if (!existing) return;
  const next = { ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 };
  await db.maintenance.put(next);
  await enqueueSync({ householdId: existing.householdId, entityType: "maintenance", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: next.version });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "maintenance", entityId: id, entityLabel: existing.name, summary: `Removed "${existing.name}"` });
}

/* ---------- Document Vault ---------- */
const ALLOWED_DOC_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain", "text/csv", "application/json"];
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export async function listDocuments(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.documents.where("householdId").equals(householdId).toArray()).filter(d => !d.deletedAt).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export async function addDocument(input: { name: string; category: string; mimeType: string; dataBase64: string; expiryDate?: string | null }, actorName = "You") {
  if (!ALLOWED_DOC_TYPES.includes(input.mimeType)) throw new Error("Only PDF, image, text or CSV documents are allowed.");
  const approxBytes = Math.floor((input.dataBase64.length * 3) / 4);
  if (approxBytes > MAX_DOCUMENT_BYTES) throw new Error("Document is too large (max 5 MB).");
  if (!input.name.trim()) throw new Error("Please enter a document name.");
  const row: HouseholdDocument = { ...base(DEFAULT_HOUSEHOLD_ID), name: input.name.trim(), category: input.category || "General", mimeType: input.mimeType, sizeBytes: approxBytes, dataBase64: input.dataBase64, expiryDate: input.expiryDate ?? null, notes: null };
  await db.documents.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "document", entityId: row.id, operation: "create", payload: { ...row, dataBase64: "[local]" }, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "document", entityId: row.id, entityLabel: row.name, summary: `Stored document "${row.name}"` });
  return row;
}
export async function deleteDocument(id: string, actorName = "You") {
  const existing = await db.documents.get(id); if (!existing) return;
  const next = { ...existing, deletedAt: nowIso(), dataBase64: "", updatedAt: nowIso(), version: existing.version + 1 };
  await db.documents.put(next);
  await enqueueSync({ householdId: existing.householdId, entityType: "document", entityId: id, operation: "delete", payload: { id }, baseVersion: existing.version, operationVersion: next.version });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "document", entityId: id, entityLabel: existing.name, summary: `Deleted document "${existing.name}"` });
}

/* ---------- Expense Sharing ---------- */
export async function listSharedExpenses(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.sharedExpenses.where("householdId").equals(householdId).toArray()).filter(e => !e.deletedAt).sort((a,b)=>b.date.localeCompare(a.date));
}
export async function createSharedExpense(input: { description: string; amountMinor: number; currency: string; date: string; paidById: string; splitIds: string[] }, actorName = "You") {
  if (!input.description.trim() || !Number.isInteger(input.amountMinor) || input.amountMinor <= 0) throw new Error("Enter a description and an amount greater than zero.");
  if (!input.splitIds.length) throw new Error("Choose at least one member to split with.");
  const row: SharedExpense = { ...base(DEFAULT_HOUSEHOLD_ID), description: input.description.trim(), amountMinor: input.amountMinor, currency: input.currency || "INR", date: input.date, paidById: input.paidById, splitIds: input.splitIds, customSplits: null };
  await db.sharedExpenses.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "shared_expense", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "shared_expense", entityId: row.id, entityLabel: row.description, summary: `Shared expense "${row.description}"` });
  return row;
}
export async function listSettlements(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.settlements.where("householdId").equals(householdId).toArray()).filter(s => !s.deletedAt).sort((a,b)=>b.date.localeCompare(a.date));
}
export async function createSettlement(input: { fromId: string; toId: string; amountMinor: number; currency: string; date: string; note?: string }, actorName = "You") {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0 || input.fromId === input.toId) throw new Error("Enter a valid settlement amount between two different members.");
  const row: Settlement = { ...base(DEFAULT_HOUSEHOLD_ID), fromId: input.fromId, toId: input.toId, amountMinor: input.amountMinor, currency: input.currency || "INR", date: input.date, note: input.note ?? null };
  await db.settlements.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "settlement", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "settlement", entityId: row.id, summary: `Settlement recorded` });
  return row;
}
export function computeMemberBalances(expenses: SharedExpense[], settlements: Settlement[]) { return memberBalances(expenses, settlements); }

/* ---------- Reports (CSV) ---------- */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map(r => headers.map(h => esc(r[h])).join(","))].join("\n");
}
export function downloadText(filename: string, text: string, mime = "text/csv") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function exportReportCsv(kind: string) {
  const hid = DEFAULT_HOUSEHOLD_ID;
  if (kind === "transactions") {
    const txs = await listTransactions(hid);
    downloadText("transactions.csv", toCsv(txs.map(t => ({ date: t.date, type: t.type, category: t.category, description: t.description, amountMinor: t.amountMinor, currency: t.currency }))));
  } else if (kind === "chores") {
    const chores = await listChores(hid);
    downloadText("chores.csv", toCsv(chores.map(c => ({ title: c.title, status: c.status, priority: c.priority, dueDate: c.dueDate ?? "", assignees: c.assigneeIds.join(";") }))));
  } else if (kind === "shopping") {
    const items = await listShopping(hid);
    downloadText("shopping.csv", toCsv(items.map(i => ({ name: i.name, category: i.category, quantity: i.quantity ?? "", bought: i.bought, priceMinor: i.priceMinor ?? "" }))));
  } else if (kind === "budgets") {
    const budgets = await listBudgets(hid);
    downloadText("budgets.csv", toCsv(budgets.map(b => ({ category: b.category, month: b.month, limitMinor: b.limitMinor, spentMinor: b.spentMinor, currency: b.currency }))));
  } else if (kind === "savings") {
    const plans = await listSavings(hid);
    downloadText("savings.csv", toCsv(plans.map(p => ({ name: p.name, targetMinor: p.targetMinor, currentMinor: p.currentMinor, deadline: p.deadline ?? "" }))));
  } else if (kind === "inventory") {
    const items = await listInventory(hid);
    downloadText("inventory.csv", toCsv(items.map(i => ({ name: i.name, category: i.category, quantity: i.quantity, unit: i.unit, minStock: i.minStock, expiryDate: i.expiryDate ?? "" }))));
  } else if (kind === "activity") {
    const rows = await listActivity(hid, 1000);
    downloadText("activity.csv", toCsv(rows.map(r => ({ at: r.createdAt, actor: r.actorName ?? "", action: r.action, entity: r.entityLabel ?? r.entityType, summary: r.summary }))));
  } else if (kind === "monthly") {
    const month = monthKey(new Date());
    const txs = await listTransactions(hid);
    const t = monthlyTotals(txs, month);
    downloadText("monthly-report.csv", toCsv([{ month, incomeMinor: t.incomeMinor, expenseMinor: t.expenseMinor, netMinor: t.incomeMinor - t.expenseMinor }, ...spendByCategory(txs.filter(x => monthKey(x.date) === month)).map(c => ({ month: c.category, incomeMinor: "", expenseMinor: c.amountMinor, netMinor: "" }))]));
  }
}

/* ---------- Habits (v3) ---------- */
export async function listHabits(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.habits.where("householdId").equals(householdId).toArray()).filter(h => !h.deletedAt).sort((a,b)=>a.name.localeCompare(b.name));
}
export async function createHabit(input: unknown, actorName = "You") {
  const data = createHabitSchemaStrict.parse(input);
  const row: Habit = { ...base(DEFAULT_HOUSEHOLD_ID), name: data.name, schedule: data.schedule ?? "daily", targetPerWeek: data.targetPerWeek ?? null, memberId: data.memberId ?? null, color: data.color ?? null, notes: data.notes ?? null };
  await db.habits.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "habit", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "habit", entityId: row.id, entityLabel: row.name, summary: `Created habit "${row.name}"` });
  return row;
}
export async function deleteHabit(id: string, actorName = "You") {
  const existing = await db.habits.get(id); if (!existing) return;
  await db.habits.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "habit", entityId: id, entityLabel: existing.name, summary: `Deleted habit "${existing.name}"` });
}
export async function listHabitCompletions(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.habitCompletions.where("householdId").equals(householdId).toArray()).filter(c => !c.deletedAt);
}
export async function toggleHabitCompletion(input: unknown, actorName = "You") {
  const data = createHabitCompletionSchemaStrict.parse(input);
  const habit = await db.habits.get(data.habitId);
  if (!habit || habit.deletedAt) throw new Error("That habit no longer exists.");
  const existing = (await db.habitCompletions.where("habitId").equals(data.habitId).toArray()).find(c => !c.deletedAt && c.date === data.date);
  if (existing) {
    await db.habitCompletions.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
    await log(habit.householdId, { actorName, action: "updated", entityType: "habit_completion", entityId: existing.id, entityLabel: habit.name, summary: `Unmarked ${habit.name} on ${data.date}` });
    return { done: false as const };
  }
  const row: HabitCompletion = { ...base(habit.householdId), habitId: data.habitId, date: data.date, memberId: data.memberId ?? null };
  await db.habitCompletions.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "habit_completion", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(habit.householdId, { actorName, action: "updated", entityType: "habit_completion", entityId: row.id, entityLabel: habit.name, summary: `Completed ${habit.name} on ${data.date}` });
  return { done: true as const, completion: row };
}

/* ---------- Accounts & subscriptions (v3) ---------- */
export async function listAccounts(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.accounts.where("householdId").equals(householdId).toArray()).filter(a => !a.deletedAt).sort((a,b)=>a.name.localeCompare(b.name));
}
export async function createAccount(input: unknown, actorName = "You") {
  const data = createAccountSchemaStrict.parse(input);
  const row: Account = { ...base(DEFAULT_HOUSEHOLD_ID), name: data.name, type: data.type ?? "cash", openingMinor: data.openingMinor ?? 0, currency: data.currency, notes: data.notes ?? null };
  await db.accounts.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "account", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "account", entityId: row.id, entityLabel: row.name, summary: `Added account "${row.name}"` });
  return row;
}
export async function deleteAccount(id: string, actorName = "You") {
  const existing = await db.accounts.get(id); if (!existing) return;
  await db.accounts.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "account", entityId: id, entityLabel: existing.name, summary: `Deleted account "${existing.name}"` });
}
export async function getAccountBalance(account: Account, householdId = DEFAULT_HOUSEHOLD_ID) {
  const txs = await db.transactions.where("householdId").equals(householdId).toArray();
  return accountBalanceMinor(account, txs);
}
export async function listSubscriptions(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.subscriptions.where("householdId").equals(householdId).toArray()).filter(s => !s.deletedAt).sort((a,b)=>(a.nextRenewalDate??"9999").localeCompare(b.nextRenewalDate??"9999"));
}
export async function createSubscription(input: unknown, actorName = "You") {
  const data = createSubscriptionSchemaStrict.parse(input);
  const row: Subscription = { ...base(DEFAULT_HOUSEHOLD_ID), name: data.name, provider: data.provider ?? null, amountMinor: data.amountMinor, currency: data.currency, billingCycle: data.billingCycle ?? "monthly", nextRenewalDate: data.nextRenewalDate ?? null, status: data.status ?? "active", category: data.category ?? null, notes: data.notes ?? null };
  await db.subscriptions.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "subscription", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "subscription", entityId: row.id, entityLabel: row.name, summary: `Added subscription "${row.name}"` });
  return row;
}
export async function setSubscriptionStatus(id: string, status: Subscription["status"], actorName = "You") {
  const existing = await db.subscriptions.get(id); if (!existing || existing.deletedAt) throw new Error("Subscription not found.");
  const next = { ...existing, status, updatedAt: nowIso(), version: existing.version + 1 };
  await db.subscriptions.put(next);
  await enqueueSync({ householdId: existing.householdId, entityType: "subscription", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(existing.householdId, { actorName, action: "updated", entityType: "subscription", entityId: id, entityLabel: existing.name, summary: `Subscription "${existing.name}" set to ${status}` });
  return next;
}
export async function renewSubscription(id: string, actorName = "You") {
  const existing = await db.subscriptions.get(id); if (!existing || existing.deletedAt) throw new Error("Subscription not found.");
  const nextDate = nextSubscriptionDate(existing) ?? existing.nextRenewalDate;
  const next = { ...existing, nextRenewalDate: nextDate, updatedAt: nowIso(), version: existing.version + 1 };
  await db.subscriptions.put(next);
  await enqueueSync({ householdId: existing.householdId, entityType: "subscription", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(existing.householdId, { actorName, action: "updated", entityType: "subscription", entityId: id, entityLabel: existing.name, summary: `Renewed "${existing.name}" — next ${nextDate ?? "not set"}` });
  return next;
}
export async function deleteSubscription(id: string, actorName = "You") {
  const existing = await db.subscriptions.get(id); if (!existing) return;
  await db.subscriptions.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "subscription", entityId: id, entityLabel: existing.name, summary: `Deleted subscription "${existing.name}"` });
}

/* ---------- Utilities (v3, manual readings only) ---------- */
export async function listUtilityAccounts(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.utilityAccounts.where("householdId").equals(householdId).toArray()).filter(a => !a.deletedAt).sort((a,b)=>a.provider.localeCompare(b.provider));
}
export async function createUtilityAccount(input: unknown, actorName = "You") {
  const data = createUtilityAccountSchemaStrict.parse(input);
  const row: UtilityAccount = { ...base(DEFAULT_HOUSEHOLD_ID), kind: data.kind, provider: data.provider, accountNumber: data.accountNumber ?? null, currency: data.currency, notes: data.notes ?? null };
  await db.utilityAccounts.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "utility_account", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "utility_account", entityId: row.id, entityLabel: row.provider, summary: `Added ${row.kind} account with ${row.provider}` });
  return row;
}
export async function listUtilityReadings(accountId?: string, householdId = DEFAULT_HOUSEHOLD_ID) {
  const rows = accountId ? await db.utilityReadings.where("accountId").equals(accountId).toArray() : await db.utilityReadings.where("householdId").equals(householdId).toArray();
  return rows.filter(r => !r.deletedAt).sort((a,b)=>b.date.localeCompare(a.date));
}
export async function addUtilityReading(input: unknown, actorName = "You") {
  const data = createUtilityReadingSchemaStrict.parse(input);
  const acct = await db.utilityAccounts.get(data.accountId);
  if (!acct || acct.deletedAt) throw new Error("That utility account no longer exists.");
  const row: UtilityReading = { ...base(acct.householdId), accountId: data.accountId, date: data.date, value: data.value, unit: data.unit, amountMinor: data.amountMinor ?? null, notes: data.notes ?? null };
  await db.utilityReadings.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "utility_reading", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "utility_reading", entityId: row.id, summary: `Recorded ${row.value} ${row.unit} reading on ${row.date}` });
  return row;
}
export function getUtilityUsage(readings: UtilityReading[]) { return utilityUsage(readings); }

/* ---------- Contacts (v3) ---------- */
export async function listContacts(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.contacts.where("householdId").equals(householdId).toArray()).filter(c => !c.deletedAt).sort((a,b)=>a.name.localeCompare(b.name));
}
export async function createContact(input: unknown, actorName = "You") {
  const data = createContactSchemaStrict.parse(input);
  const row: HouseholdContact = { ...base(DEFAULT_HOUSEHOLD_ID), name: data.name, kind: data.kind ?? "general", phone: data.phone ?? null, email: data.email ?? null, role: data.role ?? null, notes: data.notes ?? null };
  await db.contacts.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "contact", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "contact", entityId: row.id, entityLabel: row.name, summary: `Added contact ${row.name}` });
  return row;
}
export async function deleteContact(id: string, actorName = "You") {
  const existing = await db.contacts.get(id); if (!existing) return;
  await db.contacts.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "contact", entityId: id, entityLabel: existing.name, summary: `Deleted contact "${existing.name}"` });
}

/* ---------- Notifications & automation (v3) ---------- */
async function createNotificationRecord(input: { title: string; body: string; category: AppNotification["category"]; dedupeKey: string; targetModule?: string | null }) {
  const data = createNotificationSchemaStrict.parse({ ...input, read: false });
  const existing = (await db.notifications.where("dedupeKey").equals(data.dedupeKey).toArray()).find(n => !n.deletedAt);
  if (existing) return existing;
  const row: AppNotification = { ...base(DEFAULT_HOUSEHOLD_ID), title: data.title, body: data.body ?? "", category: data.category ?? "system", dedupeKey: data.dedupeKey, read: false, targetModule: data.targetModule ?? null };
  await db.notifications.put(row);
  return row;
}
export async function listNotifications(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.notifications.where("householdId").equals(householdId).toArray()).filter(n => !n.deletedAt).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export async function markNotificationRead(id: string) {
  const existing = await db.notifications.get(id); if (!existing || existing.read) return existing;
  const next = { ...existing, read: true, updatedAt: nowIso(), version: existing.version + 1 };
  await db.notifications.put(next); return next;
}
export async function markAllNotificationsRead() {
  const unread = (await db.notifications.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray()).filter(n => !n.deletedAt && !n.read);
  await db.notifications.bulkPut(unread.map(n => ({ ...n, read: true, updatedAt: nowIso(), version: n.version + 1 })));
  return unread.length;
}
export async function deleteNotification(id: string) {
  const existing = await db.notifications.get(id); if (!existing) return;
  await db.notifications.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
}
/** Idempotent automation: creates in-app notifications only (never claims OS delivery). Safe to re-run. */
export async function runAutomationSweep() {
  const hid = DEFAULT_HOUSEHOLD_ID;
  const today = new Date().toISOString().slice(0,10);
  const created: string[] = [];
  const bills = await db.bills.where("householdId").equals(hid).toArray();
  for (const b of bills.filter(x=>!x.deletedAt && x.status!=="paid")) {
    if (isOverdueDate(b.dueDate, today)) { const n = await createNotificationRecord({ title: `Overdue bill: ${b.name}`, body: `${b.name} was due on ${b.dueDate}.`, category: "bills", dedupeKey: `bill-overdue:${b.id}:${b.dueDate}`, targetModule: "bills" }); if (n) created.push(n.dedupeKey); }
    else if (isDueSoon(b.dueDate, 7, today)) { await createNotificationRecord({ title: `Bill due soon: ${b.name}`, body: `${b.name} is due on ${b.dueDate}.`, category: "bills", dedupeKey: `bill-soon:${b.id}:${b.dueDate}`, targetModule: "bills" }); }
  }
  const inv = await db.inventory.where("householdId").equals(hid).toArray();
  for (const i of inv.filter(x=>!x.deletedAt)) {
    if (isLowStock(i.quantity, i.minStock)) await createNotificationRecord({ title: `Low stock: ${i.name}`, body: `Only ${i.quantity} ${i.unit} left (alert below ${i.minStock}).`, category: "inventory", dedupeKey: `stock-low:${i.id}:${i.quantity}`, targetModule: "inventory" });
    if (i.expiryDate && isDueSoon(i.expiryDate, 7, today)) await createNotificationRecord({ title: `Expiring soon: ${i.name}`, body: `Expires on ${i.expiryDate}.`, category: "inventory", dedupeKey: `stock-expiry:${i.id}:${i.expiryDate}`, targetModule: "inventory" });
  }
  const docs = await db.documents.where("householdId").equals(hid).toArray();
  for (const d of docs.filter(x=>!x.deletedAt)) if (d.expiryDate && isDueSoon(d.expiryDate, 30, today)) await createNotificationRecord({ title: `Document expiring: ${d.name}`, body: `Expires on ${d.expiryDate}.`, category: "documents", dedupeKey: `doc-expiry:${d.id}:${d.expiryDate}`, targetModule: "documents" });
  const maint = await db.maintenance.where("householdId").equals(hid).toArray();
  for (const m of maint.filter(x=>!x.deletedAt)) if (m.nextServiceDate && isDueSoon(m.nextServiceDate, 14, today)) await createNotificationRecord({ title: `Service due: ${m.name}`, body: `Due around ${m.nextServiceDate}.`, category: "maintenance", dedupeKey: `maint-due:${m.id}:${m.nextServiceDate}`, targetModule: "maintenance" });
  const subs = await db.subscriptions.where("householdId").equals(hid).toArray();
  for (const s of subs.filter(x=>!x.deletedAt && x.status==="active")) if (s.nextRenewalDate && isDueSoon(s.nextRenewalDate, 7, today)) await createNotificationRecord({ title: `Subscription renews: ${s.name}`, body: `Renews on ${s.nextRenewalDate}.`, category: "bills", dedupeKey: `sub-renew:${s.id}:${s.nextRenewalDate}`, targetModule: "bills" });
  const vehs = await db.vehicles.where("householdId").equals(hid).toArray();
  for (const v of vehs.filter(x=>!x.deletedAt)) {
    if (v.insuranceExpiry && isDueSoon(v.insuranceExpiry, 30, today)) await createNotificationRecord({ title: `Vehicle insurance expiring: ${v.name}`, body: `Expires on ${v.insuranceExpiry}.`, category: "maintenance", dedupeKey: `veh-ins:${v.id}:${v.insuranceExpiry}`, targetModule: "vehicles" });
    if (v.nextServiceDate && isDueSoon(v.nextServiceDate, 14, today)) await createNotificationRecord({ title: `Vehicle service due: ${v.name}`, body: `Due around ${v.nextServiceDate}.`, category: "maintenance", dedupeKey: `veh-svc:${v.id}:${v.nextServiceDate}`, targetModule: "vehicles" });
  }
  const pets = await db.pets.where("householdId").equals(hid).toArray();
  for (const p of pets.filter(x=>!x.deletedAt)) if (p.nextVetDate && isDueSoon(p.nextVetDate, 14, today)) await createNotificationRecord({ title: `Vet visit coming up: ${p.name}`, body: `Scheduled around ${p.nextVetDate}.`, category: "habits", dedupeKey: `pet-vet:${p.id}:${p.nextVetDate}`, targetModule: "pets" });
  const ch = await db.chores.where("householdId").equals(hid).toArray();
  for (const c of ch.filter(x=>!x.deletedAt && x.status!=="done" && x.dueDate)) if (isOverdueDate(c.dueDate, today)) await createNotificationRecord({ title: `Overdue chore: ${c.title}`, body: `Was due on ${c.dueDate}.`, category: "tasks", dedupeKey: `chore-overdue:${c.id}:${c.dueDate}`, targetModule: "chores" });
  return { checked: true, createdCount: created.length };
}

/* ---------- Vehicles & pets (v3) ---------- */
export async function listVehicles(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.vehicles.where("householdId").equals(householdId).toArray()).filter(v => !v.deletedAt).sort((a,b)=>a.name.localeCompare(b.name));
}
export async function createVehicle(input: unknown, actorName = "You") {
  const data = createVehicleSchemaStrict.parse(input);
  const row: Vehicle = { ...base(DEFAULT_HOUSEHOLD_ID), name: data.name, make: data.make ?? null, model: data.model ?? null, year: data.year ?? null, plate: data.plate ?? null, insuranceExpiry: data.insuranceExpiry ?? null, nextServiceDate: data.nextServiceDate ?? null, serviceHistory: [], notes: data.notes ?? null };
  await db.vehicles.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "vehicle", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "vehicle", entityId: row.id, entityLabel: row.name, summary: `Added vehicle ${row.name}` });
  return row;
}
export async function recordVehicleService(id: string, note: string, actorName = "You") {
  const existing = await db.vehicles.get(id); if (!existing || existing.deletedAt) throw new Error("Vehicle not found.");
  if (!note.trim()) throw new Error("Enter a service note.");
  const today = new Date().toISOString().slice(0,10);
  const next = { ...existing, serviceHistory: [...(existing.serviceHistory??[]), { id: uid(), date: today, note: note.trim() }], updatedAt: nowIso(), version: existing.version + 1 };
  await db.vehicles.put(next);
  await enqueueSync({ householdId: existing.householdId, entityType: "vehicle", entityId: id, operation: "update", payload: next, baseVersion: existing.version, operationVersion: next.version });
  await log(existing.householdId, { actorName, action: "updated", entityType: "vehicle", entityId: id, entityLabel: existing.name, summary: `Recorded service for "${existing.name}"` });
  return next;
}
export async function deleteVehicle(id: string, actorName = "You") {
  const existing = await db.vehicles.get(id); if (!existing) return;
  await db.vehicles.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "vehicle", entityId: id, entityLabel: existing.name, summary: `Deleted vehicle "${existing.name}"` });
}
export async function listPets(householdId = DEFAULT_HOUSEHOLD_ID) {
  return (await db.pets.where("householdId").equals(householdId).toArray()).filter(p => !p.deletedAt).sort((a,b)=>a.name.localeCompare(b.name));
}
export async function createPet(input: unknown, actorName = "You") {
  const data = createPetSchemaStrict.parse(input);
  const row: Pet = { ...base(DEFAULT_HOUSEHOLD_ID), name: data.name, species: data.species, breed: data.breed ?? null, feedingSchedule: data.feedingSchedule ?? null, nextVetDate: data.nextVetDate ?? null, vaccinationDate: data.vaccinationDate ?? null, notes: data.notes ?? null };
  await db.pets.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "pet", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "pet", entityId: row.id, entityLabel: row.name, summary: `Added pet ${row.name}` });
  return row;
}
export async function addPetCareRecord(input: unknown, actorName = "You") {
  const data = createPetCareSchemaStrict.parse(input);
  const pet = await db.pets.get(data.petId); if (!pet || pet.deletedAt) throw new Error("That pet no longer exists.");
  const row: PetCareRecord = { ...base(pet.householdId), petId: data.petId, date: data.date, kind: data.kind, note: data.note };
  await db.petCare.put(row);
  await enqueueSync({ householdId: row.householdId, entityType: "pet_care", entityId: row.id, operation: "create", payload: row, baseVersion: 0, operationVersion: 1 });
  await log(row.householdId, { actorName, action: "created", entityType: "pet_care", entityId: row.id, entityLabel: pet.name, summary: `Recorded ${row.kind} care for ${pet.name}` });
  return row;
}
export async function listPetCareRecords(petId?: string, householdId = DEFAULT_HOUSEHOLD_ID) {
  const rows = petId ? await db.petCare.where("petId").equals(petId).toArray() : await db.petCare.where("householdId").equals(householdId).toArray();
  return rows.filter(r=>!r.deletedAt).sort((a,b)=>b.date.localeCompare(a.date));
}
export async function deletePet(id: string, actorName = "You") {
  const existing = await db.pets.get(id); if (!existing) return;
  await db.pets.put({ ...existing, deletedAt: nowIso(), updatedAt: nowIso(), version: existing.version + 1 });
  await log(existing.householdId, { actorName, action: "deleted", entityType: "pet", entityId: id, entityLabel: existing.name, summary: `Deleted pet "${existing.name}"` });
}



export async function listActivity(householdId = DEFAULT_HOUSEHOLD_ID, limit = 100) {
  const rows = await db.activity.where("householdId").equals(householdId).reverse().sortBy("createdAt");
  return rows.slice(0, limit);
}

export async function resetDemoData() {
  await db.delete();
  await db.open();
  await seedDemoDataInternal();
}
