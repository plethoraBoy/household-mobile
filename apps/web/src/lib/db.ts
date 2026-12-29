import Dexie, { type Table } from "dexie";
import type {
  Household, Member, Event, Chore, ShoppingItem, Note, Recipe, Transaction, Bill, Budget,
  SavingsPlan, Trip, Ticket, Package, ActivityLog, SyncOp, UserPreferences,
  InventoryItem, MealPlanEntry, MaintenanceItem, HouseholdDocument, SharedExpense, Settlement
} from "@household/shared";

export class HouseholdDB extends Dexie {
  households!: Table<Household, string>;
  members!: Table<Member, string>;
  events!: Table<Event, string>;
  chores!: Table<Chore, string>;
  shopping!: Table<ShoppingItem, string>;
  notes!: Table<Note, string>;
  recipes!: Table<Recipe, string>;
  transactions!: Table<Transaction, string>;
  bills!: Table<Bill, string>;
  budgets!: Table<Budget, string>;
  savings!: Table<SavingsPlan, string>;
  trips!: Table<Trip, string>;
  tickets!: Table<Ticket, string>;
  packages!: Table<Package, string>;
  activity!: Table<ActivityLog, string>;
  syncQueue!: Table<SyncOp, string>;
  inventory!: Table<InventoryItem, string>;
  mealPlan!: Table<MealPlanEntry, string>;
  maintenance!: Table<MaintenanceItem, string>;
  documents!: Table<HouseholdDocument, string>;
  sharedExpenses!: Table<SharedExpense, string>;
  settlements!: Table<Settlement, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super("household_os");
    this.version(1).stores({
      households: "id, name",
      members: "id, householdId, name, email",
      events: "id, householdId, start, end, *assigneeIds, updatedAt",
      chores: "id, householdId, dueDate, status, *assigneeIds, updatedAt",
      shopping: "id, householdId, bought, category, store, updatedAt",
      notes: "id, householdId, pinned, category, updatedAt",
      recipes: "id, householdId, category, updatedAt",
      transactions: "id, householdId, date, type, category, memberId, billId, updatedAt",
      bills: "id, householdId, dueDate, status, updatedAt",
      budgets: "id, householdId, month, category, updatedAt",
      savings: "id, householdId, updatedAt",
      trips: "id, householdId, startDate, endDate, updatedAt",
      tickets: "id, householdId, tripId, dateTime, updatedAt",
      packages: "id, householdId, status, eta, updatedAt",
      activity: "id, householdId, createdAt, entityType, entityId",
      syncQueue: "id, householdId, status, createdAt, entityType, entityId",
      meta: "key",
    });

    // v2: additive tables only — existing household data is preserved untouched.
    this.version(2).stores({
      inventory: "id, householdId, category, expiryDate, updatedAt",
      mealPlan: "id, householdId, date, slot, recipeId, updatedAt",
      maintenance: "id, householdId, category, nextServiceDate, warrantyExpiry, updatedAt",
      documents: "id, householdId, category, expiryDate, updatedAt",
      sharedExpenses: "id, householdId, date, paidById, updatedAt",
      settlements: "id, householdId, date, fromId, toId, updatedAt",
    });
  }
}

export const db = new HouseholdDB();

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await db.meta.get(key);
  return row?.value as T | undefined;
}
export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value });
}

export const DEFAULT_HOUSEHOLD_ID = "hh_maple";
export const DEFAULT_DEVICE_ID_KEY = "device_id";
export const PREFS_KEY = "user_preferences";
export const SESSION_KEY = "local_session";