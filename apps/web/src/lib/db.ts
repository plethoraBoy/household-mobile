import Dexie, { type Table } from "dexie";
import type {
  Household, Member, Event, Chore, ShoppingItem, Note, Recipe, Transaction, Bill, Budget,
  SavingsPlan, Trip, Ticket, Package, ActivityLog, SyncOp, UserPreferences,
  InventoryItem, MealPlanEntry, MaintenanceItem, HouseholdDocument, SharedExpense, Settlement,
  Habit, HabitCompletion, Account, Subscription, UtilityAccount, UtilityReading, HouseholdContact, AppNotification, Vehicle, Pet, PetCareRecord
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
  habits!: Table<Habit, string>;
  habitCompletions!: Table<HabitCompletion, string>;
  accounts!: Table<Account, string>;
  subscriptions!: Table<Subscription, string>;
  utilityAccounts!: Table<UtilityAccount, string>;
  utilityReadings!: Table<UtilityReading, string>;
  contacts!: Table<HouseholdContact, string>;
  notifications!: Table<AppNotification, string>;
  vehicles!: Table<Vehicle, string>;
  pets!: Table<Pet, string>;
  petCare!: Table<PetCareRecord, string>;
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

    // v3: additive tables only — v1/v2 data is preserved untouched.
    this.version(3).stores({
      habits: "id, householdId, schedule, memberId, updatedAt",
      habitCompletions: "id, householdId, habitId, date, updatedAt",
      accounts: "id, householdId, type, updatedAt",
      subscriptions: "id, householdId, status, nextRenewalDate, updatedAt",
      utilityAccounts: "id, householdId, kind, updatedAt",
      utilityReadings: "id, householdId, accountId, date, updatedAt",
      contacts: "id, householdId, kind, name, updatedAt",
      notifications: "id, householdId, category, read, dedupeKey, updatedAt",
      vehicles: "id, householdId, insuranceExpiry, nextServiceDate, updatedAt",
      pets: "id, householdId, nextVetDate, updatedAt",
      petCare: "id, householdId, petId, date, updatedAt",
    });

    // v4: additive indexes only — account-scoped transactions/transfers and demo flag.
    // Existing records are preserved untouched (missing fields read as unassigned).
    this.version(4).stores({
      households: "id, name, isDemo",
      transactions: "id, householdId, date, type, category, memberId, billId, accountId, transferGroupId, updatedAt",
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

/* ---------- Active household context (multi-household) ---------- */
let activeHouseholdIdCache: string | null = null;

/** Synchronous accessor for render/query code. Warmed by initActiveHousehold() at app start. */
export function getActiveHouseholdIdSync(): string {
  return activeHouseholdIdCache ?? DEFAULT_HOUSEHOLD_ID;
}
export function peekActiveHouseholdId(): string | null {
  return activeHouseholdIdCache;
}
/**
 * Resolves the active household: stored choice -> legacy hh_maple -> oldest household.
 * Returns null when no household exists yet (first run: onboarding creates one;
 * demo data is NOT seeded implicitly).
 */
export async function initActiveHousehold(): Promise<string | null> {
  const metaId = await getMeta<string>(ACTIVE_HOUSEHOLD_KEY);
  if (metaId && (await db.households.get(metaId))) {
    activeHouseholdIdCache = metaId;
    return metaId;
  }
  if (await db.households.get(DEFAULT_HOUSEHOLD_ID)) {
    activeHouseholdIdCache = DEFAULT_HOUSEHOLD_ID;
    await setMeta(ACTIVE_HOUSEHOLD_KEY, DEFAULT_HOUSEHOLD_ID);
    return DEFAULT_HOUSEHOLD_ID;
  }
  const all = await db.households.toArray();
  if (all.length) {
    all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    activeHouseholdIdCache = all[0].id;
    await setMeta(ACTIVE_HOUSEHOLD_KEY, all[0].id);
    return all[0].id;
  }
  activeHouseholdIdCache = null;
  return null;
}
export async function setActiveHouseholdId(id: string) {
  activeHouseholdIdCache = id;
  await setMeta(ACTIVE_HOUSEHOLD_KEY, id);
}
/** Test-only cache reset (production code uses initActiveHousehold). */
export function _resetActiveHouseholdCacheForTests() {
  activeHouseholdIdCache = null;
}

/** The explicitly-created sample household. Never used as a real user's household. */
export const DEMO_HOUSEHOLD_ID = "hh_maple";
/** Legacy alias: pre-multi-household installs stored everything under hh_maple. */
export const DEFAULT_HOUSEHOLD_ID = DEMO_HOUSEHOLD_ID;
export const ACTIVE_HOUSEHOLD_KEY = "active_household_id";
export const DEFAULT_DEVICE_ID_KEY = "device_id";
export const PREFS_KEY = "user_preferences";
export const SESSION_KEY = "local_session";