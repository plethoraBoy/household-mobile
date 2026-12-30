import { db, DEFAULT_HOUSEHOLD_ID } from "./db";
import { nowIso } from "./utils";

type BackupEnvelope = {
  format: "household-os-backup";
  version: 1;
  createdAt: string;
  householdId: string;
  kdf: "PBKDF2-SHA256";
  iterations: number;
  saltB64: string;
  ivB64: string;
  cipherB64: string;
};

function b64(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = ""; for (let i=0;i<arr.length;i++) s += String.fromCharCode(arr[i]); return btoa(s);
}
function unb64(s: string) {
  const bin = atob(s); const out = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) out[i]=bin.charCodeAt(i); return out;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function exportBackup(passphrase: string) {
  const payload = {
    exportedAt: nowIso(),
    householdId: DEFAULT_HOUSEHOLD_ID,
    households: await db.households.toArray(),
    members: await db.members.toArray(),
    events: await db.events.toArray(),
    chores: await db.chores.toArray(),
    shopping: await db.shopping.toArray(),
    notes: await db.notes.toArray(),
    recipes: await db.recipes.toArray(),
    transactions: await db.transactions.toArray(),
    bills: await db.bills.toArray(),
    budgets: await db.budgets.toArray(),
    savings: await db.savings.toArray(),
    trips: await db.trips.toArray(),
    tickets: await db.tickets.toArray(),
    packages: await db.packages.toArray(),
    inventory: await db.inventory.toArray(),
    mealPlan: await db.mealPlan.toArray(),
    maintenance: await db.maintenance.toArray(),
    documents: await db.documents.toArray(),
    sharedExpenses: await db.sharedExpenses.toArray(),
    settlements: await db.settlements.toArray(),
    habits: await db.habits.toArray(),
    habitCompletions: await db.habitCompletions.toArray(),
    accounts: await db.accounts.toArray(),
    subscriptions: await db.subscriptions.toArray(),
    utilityAccounts: await db.utilityAccounts.toArray(),
    utilityReadings: await db.utilityReadings.toArray(),
    contacts: await db.contacts.toArray(),
    notifications: await db.notifications.toArray(),
    vehicles: await db.vehicles.toArray(),
    pets: await db.pets.toArray(),
    petCare: await db.petCare.toArray(),
    activity: await db.activity.toArray(),
    meta: await db.meta.toArray(),
  };
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 210000;
  const key = await deriveKey(passphrase, salt, iterations);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, plaintext as BufferSource);
  const envelope: BackupEnvelope = {
    format: "household-os-backup",
    version: 1,
    createdAt: nowIso(),
    householdId: DEFAULT_HOUSEHOLD_ID,
    kdf: "PBKDF2-SHA256",
    iterations,
    saltB64: b64(salt),
    ivB64: b64(iv),
    cipherB64: b64(cipher),
  };
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `maple-street-backup-${new Date().toISOString().slice(0,10)}.backup`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importBackup(file: File, passphrase: string) {
  const text = await file.text();
  const envelope = JSON.parse(text) as BackupEnvelope;
  if (envelope.format !== "household-os-backup" || envelope.version !== 1) {
    throw new Error("Unsupported backup format.");
  }
  const salt = unb64(envelope.saltB64);
  const iv = unb64(envelope.ivB64);
  const cipher = unb64(envelope.cipherB64);
  const key = await deriveKey(passphrase, salt, envelope.iterations || 210000);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, cipher as BufferSource);
  } catch {
    throw new Error("Wrong passphrase or corrupted backup.");
  }
  const payload = JSON.parse(new TextDecoder().decode(plaintext));
  // Restore (replace local data). This is explicit user action.
  await db.transaction("rw", [db.households, db.members, db.events, db.chores, db.shopping, db.notes, db.recipes, db.transactions, db.bills, db.budgets, db.savings, db.trips, db.tickets, db.packages, db.inventory, db.mealPlan, db.maintenance, db.documents, db.sharedExpenses, db.settlements, db.habits, db.habitCompletions, db.accounts, db.subscriptions, db.utilityAccounts, db.utilityReadings, db.contacts, db.notifications, db.vehicles, db.pets, db.petCare, db.activity, db.meta, db.syncQueue], async () => {
    await Promise.all([db.households.clear(), db.members.clear(), db.events.clear(), db.chores.clear(), db.shopping.clear(), db.notes.clear(), db.recipes.clear(), db.transactions.clear(), db.bills.clear(), db.budgets.clear(), db.savings.clear(), db.trips.clear(), db.tickets.clear(), db.packages.clear(), db.inventory.clear(), db.mealPlan.clear(), db.maintenance.clear(), db.documents.clear(), db.sharedExpenses.clear(), db.settlements.clear(), db.habits.clear(), db.habitCompletions.clear(), db.accounts.clear(), db.subscriptions.clear(), db.utilityAccounts.clear(), db.utilityReadings.clear(), db.contacts.clear(), db.notifications.clear(), db.vehicles.clear(), db.pets.clear(), db.petCare.clear(), db.activity.clear(), db.meta.clear(), db.syncQueue.clear()]);
    if (payload.households) await db.households.bulkPut(payload.households);
    if (payload.members) await db.members.bulkPut(payload.members);
    if (payload.events) await db.events.bulkPut(payload.events);
    if (payload.chores) await db.chores.bulkPut(payload.chores);
    if (payload.shopping) await db.shopping.bulkPut(payload.shopping);
    if (payload.notes) await db.notes.bulkPut(payload.notes);
    if (payload.recipes) await db.recipes.bulkPut(payload.recipes);
    if (payload.transactions) await db.transactions.bulkPut(payload.transactions);
    if (payload.bills) await db.bills.bulkPut(payload.bills);
    if (payload.budgets) await db.budgets.bulkPut(payload.budgets);
    if (payload.savings) await db.savings.bulkPut(payload.savings);
    if (payload.trips) await db.trips.bulkPut(payload.trips);
    if (payload.tickets) await db.tickets.bulkPut(payload.tickets);
    if (payload.packages) await db.packages.bulkPut(payload.packages);
    if (payload.inventory) await db.inventory.bulkPut(payload.inventory);
    if (payload.mealPlan) await db.mealPlan.bulkPut(payload.mealPlan);
    if (payload.maintenance) await db.maintenance.bulkPut(payload.maintenance);
    if (payload.documents) await db.documents.bulkPut(payload.documents);
    if (payload.sharedExpenses) await db.sharedExpenses.bulkPut(payload.sharedExpenses);
    if (payload.settlements) await db.settlements.bulkPut(payload.settlements);
    if (payload.habits) await db.habits.bulkPut(payload.habits);
    if (payload.habitCompletions) await db.habitCompletions.bulkPut(payload.habitCompletions);
    if (payload.accounts) await db.accounts.bulkPut(payload.accounts);
    if (payload.subscriptions) await db.subscriptions.bulkPut(payload.subscriptions);
    if (payload.utilityAccounts) await db.utilityAccounts.bulkPut(payload.utilityAccounts);
    if (payload.utilityReadings) await db.utilityReadings.bulkPut(payload.utilityReadings);
    if (payload.contacts) await db.contacts.bulkPut(payload.contacts);
    if (payload.notifications) await db.notifications.bulkPut(payload.notifications);
    if (payload.vehicles) await db.vehicles.bulkPut(payload.vehicles);
    if (payload.pets) await db.pets.bulkPut(payload.pets);
    if (payload.petCare) await db.petCare.bulkPut(payload.petCare);
    if (payload.activity) await db.activity.bulkPut(payload.activity);
    if (payload.meta) await db.meta.bulkPut(payload.meta);
  });
}