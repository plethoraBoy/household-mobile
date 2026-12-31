import { z } from "zod";

export const RoleSchema = z.enum(["owner", "admin", "member", "guest"]);
export type Role = z.infer<typeof RoleSchema>;

export type HouseholdPermission = "manageMembers" | "manageSettings" | "manageMoney" | "deleteHousehold";
const ROLE_PERMISSIONS: Record<Role, HouseholdPermission[]> = {
  owner: ["manageMembers", "manageSettings", "manageMoney", "deleteHousehold"],
  admin: ["manageMembers", "manageSettings", "manageMoney"],
  member: ["manageMoney"],
  guest: [],
};
export function roleCan(role: Role | string | null | undefined, permission: HouseholdPermission): boolean {
  if (!role) return false;
  return (ROLE_PERMISSIONS[role as Role] ?? []).includes(permission);
}

export const EntityTypeSchema = z.enum([
  "event","chore","shopping_item","note","recipe","transaction","bill","budget","savings_plan","trip","ticket","package","household","member","inventory","meal_plan","maintenance","document","shared_expense","settlement","habit","habit_completion","account","subscription","utility_account","utility_reading","contact","notification","vehicle","pet","pet_care"
]);
export type EntityType = z.infer<typeof EntityTypeSchema>;

export const SyncStatusSchema = z.enum(["pending","synced","conflict","failed","dead"]);
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export type BaseEntity = {
  id: string;
  householdId: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  deletedAt?: string | null;
  createdBy?: string;
  updatedBy?: string;
};

export type Household = {
  id: string;
  name: string;
  currency: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
  /** True only for the explicitly-created sample household. Absent on legacy/real households. */
  isDemo?: boolean;
};

export type Member = {
  id: string;
  householdId: string;
  name: string;
  initials: string;
  color: string;
  email?: string | null;
  role: Role;
  avatarUrl?: string | null;
  isYou?: boolean;
};

export type Event = BaseEntity & {
  title: string;
  description?: string;
  start: string; // ISO
  end: string;   // ISO
  allDay?: boolean;
  location?: string;
  assigneeIds: string[];
  color?: string;
  recurrence?: string | null; // RRULE-lite string e.g. "weekly:sat"
  reminderMinutes?: number | null;
};

export type Chore = BaseEntity & {
  title: string;
  description?: string;
  assigneeIds: string[];
  dueDate?: string | null; // ISO date
  dueTime?: string | null;
  recurrence?: string | null;
  priority: "low" | "medium" | "high";
  status: "todo" | "in_progress" | "done";
  completedAt?: string | null;
  completedBy?: string | null;
};

export type ShoppingItem = BaseEntity & {
  name: string;
  quantity?: string;
  unit?: string;
  category: string;
  store?: string;
  assigneeId?: string | null;
  addedBy?: string | null;
  bought: boolean;
  boughtAt?: string | null;
  priceMinor?: number | null;
};

export type Note = BaseEntity & {
  title: string;
  body: string; // markdown/plain
  pinned: boolean;
  category?: string;
  color?: string;
  attachments?: { id: string; name: string; url?: string; type: string }[];
};

export type Recipe = BaseEntity & {
  title: string;
  description?: string;
  servings?: number;
  category?: string;
  ingredients: { name: string; quantity?: string; unit?: string }[];
  steps: string[];
  tags?: string[];
  image?: string;
  source?: "manual" | "ai";
};

export type Transaction = BaseEntity & {
  type: "expense" | "income" | "transfer";
  amountMinor: number; // integer minor units
  currency: string;
  category: string;
  description: string;
  date: string; // YYYY-MM-DD
  memberId?: string | null;
  paymentMethod?: string;
  receiptUrl?: string | null;
  recurring?: string | null;
  billId?: string | null;
  /** Account this income/expense belongs to (null = unassigned; affects no account balance). */
  accountId?: string | null;
  /** Transfers only: destination account. accountId is the source. */
  toAccountId?: string | null;
  /** Transfers only: groups the two legs of a move (single-row transfers use their own id). */
  transferGroupId?: string | null;
};

export type Bill = BaseEntity & {
  name: string;
  provider?: string;
  amountMinor: number;
  currency: string;
  dueDate: string; // YYYY-MM-DD
  recurrence?: string | null;
  status: "upcoming" | "due" | "overdue" | "paid";
  assigneeId?: string | null;
  notes?: string;
  lastPaidAt?: string | null;
  /** Account charged when this bill is marked paid (null = unassigned). */
  accountId?: string | null;
};

export type Budget = BaseEntity & {
  category: string;
  month: string; // YYYY-MM
  limitMinor: number;
  currency: string;
  spentMinor: number;
};

export type SavingsPlan = BaseEntity & {
  name: string;
  targetMinor: number;
  currentMinor: number;
  currency: string;
  deadline?: string | null;
  color?: string;
  contributions: { id: string; amountMinor: number; date: string; memberId?: string; note?: string }[];
};

export type Trip = BaseEntity & {
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  travelerIds: string[];
  notes?: string;
  itinerary: { id: string; day: string; title: string; details?: string; time?: string }[];
  coverImage?: string;
};

export type Ticket = BaseEntity & {
  type: "flight" | "train" | "bus" | "event" | "other";
  title: string;
  reference?: string;
  holderId?: string | null;
  tripId?: string | null;
  dateTime?: string;
  location?: string;
  details?: string;
  attachmentName?: string;
};

export type Package = BaseEntity & {
  name: string;
  carrier?: string;
  trackingNumber?: string;
  status: "ordered" | "shipped" | "in_transit" | "out_for_delivery" | "delivered" | "delayed";
  eta?: string | null;
  recipientId?: string | null;
  notes?: string;
  trackingHistory: { status: string; at: string; location?: string }[];
};


/* ---------- New entities (v2) ---------- */
export type InventoryItem = BaseEntity & {
  name: string; category: string; quantity: number; unit: string;
  location?: string | null; minStock: number; purchaseDate?: string | null;
  expiryDate?: string | null; notes?: string | null; priceMinor?: number | null;
};
export type MealSlot = "breakfast" | "lunch" | "snacks" | "dinner";
export type MealPlanEntry = BaseEntity & {
  date: string; slot: MealSlot; title: string; recipeId?: string | null;
  servings?: number | null; notes?: string | null;
};
export type MaintenanceItem = BaseEntity & {
  name: string; category: string; brand?: string | null; model?: string | null;
  purchaseDate?: string | null; warrantyExpiry?: string | null;
  serviceProvider?: string | null; instructions?: string | null;
  nextServiceDate?: string | null; serviceIntervalDays?: number | null;
  serviceHistory: { id: string; date: string; note: string; costMinor?: number | null }[];
  documentName?: string | null;
};
export type HouseholdDocument = BaseEntity & {
  name: string; category: string; mimeType: string; sizeBytes: number;
  dataBase64: string; expiryDate?: string | null; notes?: string | null;
};
export type SharedExpense = BaseEntity & {
  description: string; amountMinor: number; currency: string; date: string;
  paidById: string; splitIds: string[]; customSplits?: { memberId: string; shareMinor: number }[] | null;
};
export type Settlement = BaseEntity & {
  fromId: string; toId: string; amountMinor: number; currency: string; date: string; note?: string | null;
};
/* ---------- v3 entities (additive) ---------- */
export type HabitSchedule = "daily" | "weekly";
export type Habit = BaseEntity & {
  name: string; schedule: HabitSchedule; targetPerWeek?: number | null;
  memberId?: string | null; color?: string | null; notes?: string | null;
};
export type HabitCompletion = BaseEntity & { habitId: string; date: string; memberId?: string | null };
export type Account = BaseEntity & {
  name: string; type: "cash" | "bank" | "wallet" | "card" | "other";
  openingMinor: number; currency: string; notes?: string | null;
};
export type Subscription = BaseEntity & {
  name: string; provider?: string | null; amountMinor: number; currency: string;
  billingCycle: "weekly" | "monthly" | "yearly" | "custom";
  nextRenewalDate: string | null; status: "active" | "cancelled" | "paused";
  category?: string | null; notes?: string | null;
  /** Account charged on renewal (null = unassigned). */
  accountId?: string | null;
  renewalHistory?: { id: string; date: string; amountMinor: number; transactionId?: string | null }[];
};
export type UtilityAccount = BaseEntity & {
  kind: "electricity" | "water" | "gas" | "internet" | "other";
  provider: string; accountNumber?: string | null; currency: string; notes?: string | null;
};
export type UtilityReading = BaseEntity & {
  accountId: string; date: string; value: number; unit: string;
  amountMinor?: number | null; notes?: string | null;
};
export type HouseholdContact = BaseEntity & {
  name: string; kind: "general" | "emergency" | "service" | "other";
  phone?: string | null; email?: string | null; role?: string | null; notes?: string | null;
};
export type AppNotification = BaseEntity & {
  title: string; body: string;
  category: "bills" | "maintenance" | "inventory" | "documents" | "tasks" | "habits" | "travel" | "system";
  dedupeKey: string; read: boolean; targetModule?: string | null;
};
export type Vehicle = BaseEntity & {
  name: string; make?: string | null; model?: string | null; year?: number | null;
  plate?: string | null; insuranceExpiry?: string | null; nextServiceDate?: string | null;
  serviceHistory: { id: string; date: string; note: string; costMinor?: number | null }[];
  notes?: string | null;
};
export type Pet = BaseEntity & {
  name: string; species: string; breed?: string | null;
  feedingSchedule?: string | null; nextVetDate?: string | null; vaccinationDate?: string | null;
  notes?: string | null;
};
export type PetCareRecord = BaseEntity & {
  petId: string; date: string; kind: "feeding" | "vet" | "vaccination" | "grooming" | "other"; note: string;
};


export type ActivityLog = {
  id: string;
  householdId: string;
  actorId?: string;
  actorName?: string;
  action: string;
  entityType: EntityType | string;
  entityId?: string;
  entityLabel?: string;
  summary: string;
  meta?: Record<string, unknown>;
  createdAt: string;
};

export type SyncOp = {
  id: string;
  householdId: string;
  deviceId: string;
  entityType: string;
  entityId: string;
  operation: "create" | "update" | "delete";
  payload: unknown;
  baseVersion: number;
  operationVersion: number;
  createdAt: string;
  processedAt?: string | null;
  retryCount: number;
  status: SyncStatus;
  error?: string | null;
  /** Exponential-backoff gate: do not retry before this ISO time. */
  nextRetryAt?: string | null;
  /** Server-assigned monotonic sequence for cursor-based pull. */
  serverSeq?: number;
};

export type BottomNavItemId = "today" | "calendar" | "house" | "custom" | "more" | "money" | "bills" | "budgets" | "plan" | "activity" | "chores" | "shopping" | "notes" | "recipes" | "trips" | "tickets" | "packages" | "inventory" | "meals" | "maintenance" | "documents" | "sharing" | "reports" | "habits" | "accounts" | "subscriptions" | "utilities" | "contacts" | "notifications" | "vehicles" | "pets";

export type UserPreferences = {
  customNav: "money" | "bills" | "budgets" | "plan" | "activity" | "calendar" | "chores" | "shopping" | "notes" | "recipes" | "trips" | "tickets" | "packages" | "inventory" | "meals" | "maintenance" | "documents" | "sharing" | "reports" | "habits" | "accounts" | "subscriptions" | "utilities" | "contacts" | "notifications" | "vehicles" | "pets" | "none";
  theme: "light" | "dark" | "system";
  privacyMode: boolean;
  showBalances: boolean;
  notifications: boolean;
  quietHours?: { start: string; end: string } | null;
  locale: string;
  dashboardWidgets?: string[];
  dashboardOrder?: string[];
  bottomNavItems?: BottomNavItemId[];
  accentColor?: string;
};

export const defaultPreferences: UserPreferences = {
  customNav: "money",
  theme: "light",
  privacyMode: false,
  showBalances: true,
  notifications: true,
  quietHours: null,
  locale: "en-IN",
  bottomNavItems: ["today", "calendar", "house", "custom", "more"],
  accentColor: "#D97757"
};

// Zod schemas for inputs
export const createEventSchema = z.object({
  title: z.string().min(1),
  start: z.string().min(1),
  end: z.string().min(1),
  description: z.string().optional(),
  location: z.string().optional(),
  assigneeIds: z.array(z.string()).default([]),
  allDay: z.boolean().optional(),
  recurrence: z.string().nullable().optional(),
  reminderMinutes: z.number().int().nullable().optional(),
});
export type CreateEventInput = z.infer<typeof createEventSchema>;

export const createChoreSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  assigneeIds: z.array(z.string()).default([]),
  dueDate: z.string().nullable().optional(),
  dueTime: z.string().nullable().optional(),
  recurrence: z.string().nullable().optional(),
  priority: z.enum(["low","medium","high"]).default("medium"),
});
export type CreateChoreInput = z.infer<typeof createChoreSchema>;

export const createShoppingItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.string().optional(),
  unit: z.string().optional(),
  category: z.string().default("General"),
  store: z.string().optional(),
  assigneeId: z.string().nullable().optional(),
});
export type CreateShoppingItemInput = z.infer<typeof createShoppingItemSchema>;

export const createTransactionSchema = z.object({
  type: z.enum(["expense","income","transfer"]),
  amountMinor: z.number().int().nonnegative(),
  currency: z.string().default("INR"),
  category: z.string().min(1),
  description: z.string().min(1),
  date: z.string().min(1),
  memberId: z.string().nullable().optional(),
  paymentMethod: z.string().optional(),
  billId: z.string().nullable().optional(),
});
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

export const createBillSchema = z.object({
  name: z.string().min(1),
  provider: z.string().optional(),
  amountMinor: z.number().int().nonnegative(),
  currency: z.string().default("INR"),
  dueDate: z.string().min(1),
  recurrence: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  notes: z.string().optional(),
});
export type CreateBillInput = z.infer<typeof createBillSchema>;

export const createNoteSchema = z.object({
  title: z.string().min(1),
  body: z.string().default(""),
  pinned: z.boolean().default(false),
  category: z.string().optional(),
});
export type CreateNoteInput = z.infer<typeof createNoteSchema>;


/* ---------- Strict validation (shared, used by every create/update path) ---------- */
const trimmed = (max: number) => z.string().trim().min(1, "This field is required").max(max);
const amountMinor = z.number({ message: "Enter a valid amount" }).finite("Amount must be a valid number")
  .int("Amount must be a whole number of minor units").positive("Amount must be greater than zero")
  .max(Number.MAX_SAFE_INTEGER, "Amount is too large");
const optionalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date (YYYY-MM-DD)").nullable().optional();
const isoDateTime = z.string().min(1, "Please enter a date and time").refine(v => !Number.isNaN(Date.parse(v)), "Please enter a valid date and time");
const currencyCode = z.string().trim().regex(/^[A-Z]{3}$/, "Enter a 3-letter currency code (e.g. INR)").default("INR");

export const createEventSchemaStrict = z.object({
  title: trimmed(120), start: isoDateTime, end: isoDateTime,
  description: z.string().trim().max(1000).optional(), location: z.string().trim().max(200).optional(),
  assigneeIds: z.array(z.string()).default([]), allDay: z.boolean().optional(),
  recurrence: z.string().trim().max(60).nullable().optional(),
  reminderMinutes: z.number().int().nonnegative().max(10080).nullable().optional(),
}).refine(v => new Date(v.end).getTime() > new Date(v.start).getTime(), { message: "End time must be later than start time", path: ["end"] });

export const createChoreSchemaStrict = z.object({
  title: trimmed(160), description: z.string().trim().max(1000).optional(),
  assigneeIds: z.array(z.string()).default([]), dueDate: optionalDate,
  dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time (HH:MM)").nullable().optional(),
  recurrence: z.string().trim().max(60).nullable().optional(),
  priority: z.enum(["low","medium","high"]).default("medium"),
});

export const createShoppingItemSchemaStrict = z.object({
  name: trimmed(160), quantity: z.string().trim().max(40).optional(), unit: z.string().trim().max(24).optional(),
  category: z.string().trim().min(1).max(60).default("General"), store: z.string().trim().max(120).optional(),
  assigneeId: z.string().nullable().optional(),
  priceMinor: z.number().int().nonnegative().nullable().optional(),
});

export const createTransactionSchemaStrict = z.object({
  type: z.enum(["expense","income","transfer"]), amountMinor,
  currency: currencyCode, category: z.string().trim().min(1, "Please choose a category").max(60),
  description: trimmed(200), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please enter a valid date"),
  memberId: z.string().nullable().optional(), paymentMethod: z.string().trim().max(60).optional(),
  billId: z.string().nullable().optional(), splitMemberIds: z.array(z.string()).optional(),
  accountId: z.string().trim().min(1).max(64).nullable().optional(),
  toAccountId: z.string().trim().min(1).max(64).nullable().optional(),
}).refine(v => !Number.isNaN(Date.parse(v.date)), { message: "Please enter a valid date", path: ["date"] })
  .refine(v => v.type !== "transfer" || (v.accountId && v.toAccountId && v.accountId !== v.toAccountId), { message: "A transfer needs two different accounts", path: ["toAccountId"] })
  .refine(v => v.type === "transfer" || !v.toAccountId, { message: "A destination account is only for transfers", path: ["toAccountId"] });

export const createBillSchemaStrict = z.object({
  name: trimmed(160), provider: z.string().trim().max(120).optional(), amountMinor,
  currency: currencyCode, dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please enter a valid due date"),
  recurrence: z.string().trim().max(60).nullable().optional(), assigneeId: z.string().nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
  accountId: z.string().trim().min(1).max(64).nullable().optional(),
});

export const createInventorySchemaStrict = z.object({
  name: trimmed(160), category: z.string().trim().min(1).max(80).default("General"),
  quantity: z.number().finite().nonnegative("Quantity cannot be negative").max(1_000_000).default(0),
  unit: z.string().trim().min(1, "Please enter a unit").max(24).default("pcs"),
  location: z.string().trim().max(120).nullable().optional(), minStock: z.number().finite().nonnegative().max(1_000_000).default(0),
  purchaseDate: optionalDate, expiryDate: optionalDate,
  notes: z.string().trim().max(1000).nullable().optional(),
  priceMinor: z.number().int().nonnegative().nullable().optional(),
}).refine(v => !v.purchaseDate || !v.expiryDate || v.expiryDate >= v.purchaseDate, { message: "Expiry date cannot precede the purchase date", path: ["expiryDate"] });

export const createMealPlanSchemaStrict = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please enter a valid date"),
  slot: z.enum(["breakfast","lunch","snacks","dinner"]), title: trimmed(160),
  recipeId: z.string().nullable().optional(), servings: z.number().int().positive().max(100).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createMaintenanceSchemaStrict = z.object({
  name: trimmed(160), category: z.string().trim().min(1).max(80).default("Appliance"),
  brand: z.string().trim().max(80).nullable().optional(), model: z.string().trim().max(80).nullable().optional(),
  purchaseDate: optionalDate, warrantyExpiry: optionalDate,
  serviceProvider: z.string().trim().max(160).nullable().optional(),
  instructions: z.string().trim().max(2000).nullable().optional(), nextServiceDate: optionalDate,
  serviceIntervalDays: z.number().int().positive().max(3650).nullable().optional(),
  documentName: z.string().trim().max(200).nullable().optional(),
}).refine(v => !v.purchaseDate || !v.warrantyExpiry || v.warrantyExpiry >= v.purchaseDate, { message: "Warranty date cannot precede the purchase date", path: ["warrantyExpiry"] });

export const createTripSchemaStrict = z.object({
  name: trimmed(160), destination: trimmed(200),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please enter a valid start date"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please enter a valid end date"),
  travelerIds: z.array(z.string()).default([]), notes: z.string().trim().max(2000).optional(),
}).refine(v => v.endDate >= v.startDate, { message: "End date cannot be before start date", path: ["endDate"] });

export const createPackageSchemaStrict = z.object({
  name: trimmed(200), carrier: z.string().trim().max(80).nullable().optional(),
  trackingNumber: z.string().trim().max(120).nullable().optional(),
  status: z.enum(["ordered","shipped","in_transit","out_for_delivery","delivered","delayed"]).default("ordered"),
  eta: optionalDate, recipientId: z.string().nullable().optional(), notes: z.string().trim().max(1000).nullable().optional(),
});

export const createRecipeSchemaStrict = z.object({
  title: trimmed(160), description: z.string().trim().max(2000).optional(),
  servings: z.number().int().positive().max(1000).optional(), category: z.string().trim().max(80).optional(),
  ingredients: z.array(z.object({ name: z.string().trim().min(1).max(200), quantity: z.string().trim().max(60).optional(), unit: z.string().trim().max(24).optional() })).min(1, "Add at least one ingredient"),
  steps: z.array(z.string().trim().min(1).max(2000)).min(1, "Add at least one step"),
});

export const createBudgetSchemaStrict = z.object({
  category: z.string().trim().min(1, "Please enter a category").max(60),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM"),
  limitMinor: amountMinor, currency: currencyCode,
});

export const createSavingsSchemaStrict = z.object({
  name: trimmed(160), targetMinor: amountMinor, currency: currencyCode,
  deadline: optionalDate, color: z.string().trim().max(24).optional(),
});

export const addMemberSchemaStrict = z.object({
  name: trimmed(120), email: z.string().trim().email("Please enter a valid email address").max(200).nullable().optional(),
  role: z.enum(["owner","admin","member","guest"]).default("member"), color: z.string().trim().max(24).optional(),
});

/* ---------- v3 strict schemas ---------- */
export const createHabitSchemaStrict = z.object({
  name: trimmed(120),
  schedule: z.enum(["daily", "weekly"]).default("daily"),
  targetPerWeek: z.number().int().min(1).max(7).nullable().optional(),
  memberId: z.string().trim().max(64).nullable().optional(),
  color: z.string().trim().max(24).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});
export const createHabitCompletionSchemaStrict = z.object({
  habitId: z.string().trim().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date"),
  memberId: z.string().trim().max(64).nullable().optional(),
});
export const createAccountSchemaStrict = z.object({
  name: trimmed(120), type: z.enum(["cash","bank","wallet","card","other"]).default("cash"),
  openingMinor: z.number().finite("Amount must be a valid number").int("Amounts use whole minor units").min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER).default(0),
  currency: currencyCode, notes: z.string().trim().max(500).nullable().optional(),
});
export const createSubscriptionSchemaStrict = z.object({
  name: trimmed(160), provider: z.string().trim().max(120).nullable().optional(),
  amountMinor, currency: currencyCode,
  billingCycle: z.enum(["weekly","monthly","yearly","custom"]).default("monthly"),
  nextRenewalDate: optionalDate, status: z.enum(["active","cancelled","paused"]).default("active"),
  category: z.string().trim().max(60).nullable().optional(), notes: z.string().trim().max(500).nullable().optional(),
  accountId: z.string().trim().min(1).max(64).nullable().optional(),
});
export const createUtilityAccountSchemaStrict = z.object({
  kind: z.enum(["electricity","water","gas","internet","other"]),
  provider: trimmed(120), accountNumber: z.string().trim().max(80).nullable().optional(),
  currency: currencyCode, notes: z.string().trim().max(500).nullable().optional(),
});
export const createUtilityReadingSchemaStrict = z.object({
  accountId: z.string().trim().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date"),
  value: z.number().finite("Enter a valid number").min(0, "Reading cannot be negative"),
  unit: z.string().trim().min(1, "Unit is required").max(24),
  amountMinor: z.number().finite().int().min(0).nullable().optional(), notes: z.string().trim().max(500).nullable().optional(),
});
export const createContactSchemaStrict = z.object({
  name: trimmed(120), kind: z.enum(["general","emergency","service","other"]).default("general"),
  phone: z.string().trim().regex(/^[+0-9][0-9\s\-()]{5,30}$/, "Enter a valid phone number").nullable().optional(),
  email: z.string().trim().email("Enter a valid email address").max(200).nullable().optional(),
  role: z.string().trim().max(80).nullable().optional(), notes: z.string().trim().max(500).nullable().optional(),
});
export const createNotificationSchemaStrict = z.object({
  title: z.string().trim().min(1).max(200), body: z.string().trim().max(1000).default(""),
  category: z.enum(["bills","maintenance","inventory","documents","tasks","habits","travel","system"]).default("system"),
  dedupeKey: z.string().trim().min(1).max(200), read: z.boolean().default(false),
  targetModule: z.string().trim().max(40).nullable().optional(),
});
export const createVehicleSchemaStrict = z.object({
  name: trimmed(120), make: z.string().trim().max(80).nullable().optional(), model: z.string().trim().max(80).nullable().optional(),
  year: z.number().int().min(1900).max(2100).nullable().optional(), plate: z.string().trim().max(24).nullable().optional(),
  insuranceExpiry: optionalDate, nextServiceDate: optionalDate, notes: z.string().trim().max(500).nullable().optional(),
});
export const createPetSchemaStrict = z.object({
  name: trimmed(120), species: trimmed(60), breed: z.string().trim().max(80).nullable().optional(),
  feedingSchedule: z.string().trim().max(200).nullable().optional(),
  nextVetDate: optionalDate, vaccinationDate: optionalDate, notes: z.string().trim().max(500).nullable().optional(),
});
export const createPetCareSchemaStrict = z.object({
  petId: z.string().trim().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date"),
  kind: z.enum(["feeding","vet","vaccination","grooming","other"]), note: z.string().trim().min(1).max(500),
});

/* ---------- Finance & recurrence helpers (pure, integer-minor safe) ---------- */
export function eligibleExpenses<T extends { type: string; deletedAt?: string | null; amountMinor: number; category: string }>(txs: T[]) {
  return txs.filter(t => !t.deletedAt && t.type === "expense");
}
export function monthlyTotals(txs: { type: string; deletedAt?: string | null; amountMinor: number; date: string; currency?: string }[], month: string, currency?: string) {
  const inMonth = txs.filter(t => !t.deletedAt && monthKey(t.date) === month && (!currency || !t.currency || t.currency === currency));
  return {
    incomeMinor: inMonth.filter(t => t.type === "income").reduce((s, t) => s + t.amountMinor, 0),
    expenseMinor: inMonth.filter(t => t.type === "expense").reduce((s, t) => s + t.amountMinor, 0),
  };
}
export function spendByCategory(txs: { type: string; deletedAt?: string | null; amountMinor: number; category: string; currency?: string }[], currency?: string) {
  const map = new Map<string, number>();
  for (const t of eligibleExpenses(txs)) {
    if (currency && t.currency && t.currency !== currency) continue;
    map.set(t.category, (map.get(t.category) ?? 0) + t.amountMinor);
  }
  return [...map.entries()].map(([category, amountMinor]) => ({ category, amountMinor })).sort((a, b) => b.amountMinor - a.amountMinor);
}
/**
 * Next occurrence date (YYYY-MM-DD) for a recurrence rule.
 * When the due date is missing/invalid, falls back to `fallbackDate`
 * (callers pass today in the household timezone) instead of giving up.
 */
export function nextOccurrence(dateStr: string | null | undefined, rule: string | null | undefined, fallbackDate?: string | null): string | null {
  if (!rule) return null;
  const baseStr = dateStr && !Number.isNaN(new Date(dateStr + "T00:00:00").getTime()) ? dateStr : fallbackDate;
  if (!baseStr) return null;
  const d = new Date(baseStr + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  const r = rule.toLowerCase();
  if (r.startsWith("daily")) d.setDate(d.getDate() + 1);
  else if (r.startsWith("weekly")) d.setDate(d.getDate() + 7);
  else if (r.startsWith("monthly")) { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); }
  else if (r.startsWith("yearly") || r.startsWith("annual")) d.setFullYear(d.getFullYear() + 1);
  else {
    const m = r.match(/(\d+)\s*(day|week|month|year)/);
    if (!m) return null;
    const n = Math.max(1, parseInt(m[1], 10) || 1);
    if (m[2] === "day") d.setDate(d.getDate() + n);
    else if (m[2] === "week") d.setDate(d.getDate() + 7 * n);
    else if (m[2] === "month") d.setMonth(d.getMonth() + n);
    else d.setFullYear(d.getFullYear() + n);
  }
  const y = d.getFullYear(), mo = String(d.getMonth() + 1).padStart(2, "0"), da = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${da}`;
}
export function memberBalances(expenses: SharedExpense[], settlements: Settlement[]) {
  const bal = new Map<string, number>();
  const add = (id: string, v: number) => bal.set(id, (bal.get(id) ?? 0) + v);
  for (const e of expenses) {
    if (e.customSplits?.length) {
      add(e.paidById, e.amountMinor);
      for (const s of e.customSplits) add(s.memberId, -s.shareMinor);
    } else {
      const ids = e.splitIds.length ? e.splitIds : [e.paidById];
      const share = Math.floor(e.amountMinor / ids.length);
      const remainder = e.amountMinor - share * ids.length;
      add(e.paidById, e.amountMinor);
      ids.forEach((id, i) => add(id, -(share + (i === 0 ? remainder : 0))));
    }
  }
  for (const s of settlements) { add(s.fromId, s.amountMinor); add(s.toId, -s.amountMinor); }
  return [...bal.entries()].map(([memberId, netMinor]) => ({ memberId, netMinor }));
}
/* ---------- v3 helpers: habits, accounts, subscriptions, utilities ---------- */
function isoDay(d: Date) { const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,"0"), da=String(d.getDate()).padStart(2,"0"); return `${y}-${m}-${da}`; }
function parseDay(s: string) { const d = new Date(s+"T00:00:00"); return Number.isNaN(d.getTime()) ? null : d; }
export function habitStreak(habit: Pick<Habit,"schedule"|"targetPerWeek">, completions: Pick<HabitCompletion,"date">[], todayIso: string): number {
  const days = [...new Set(completions.map(c=>c.date).filter(Boolean))].sort();
  if (!days.length) return 0;
  if (habit.schedule === "daily") {
    const set = new Set(days); let streak = 0; const cur = parseDay(todayIso); if (!cur) return 0;
    if (!set.has(todayIso)) cur.setDate(cur.getDate()-1); // today pending doesn't erase yesterday's streak
    while (set.has(isoDay(cur))) { streak++; cur.setDate(cur.getDate()-1); }
    return streak;
  }
  // weekly: count consecutive ISO weeks (Mon-start) with >= target completions, ending current or last week
  const target = Math.max(1, habit.targetPerWeek ?? 1);
  const weekKey = (s: string) => { const d=parseDay(s); if(!d) return null; const dow=(d.getDay()+6)%7; d.setDate(d.getDate()-dow); return isoDay(d); };
  const counts = new Map<string,number>();
  for (const s of days) { const k=weekKey(s); if(k) counts.set(k,(counts.get(k)??0)+1); }
  const keyOf = (s:string)=>weekKey(s); let k = keyOf(todayIso); if(!k) return 0;
  if ((counts.get(k)??0) < target) { const d=parseDay(k)!; d.setDate(d.getDate()-7); k=isoDay(d); }
  let streak=0;
  while ((counts.get(k)??0) >= target) { streak++; const d=parseDay(k)!; d.setDate(d.getDate()-7); k=isoDay(d); }
  return streak;
}
export function accountBalanceMinor(account: Pick<Account,"id"|"openingMinor"|"currency">, txs: Pick<Transaction,"type"|"amountMinor"|"deletedAt"|"date"|"currency"|"accountId"|"toAccountId">[]) {
  let bal = account.openingMinor || 0;
  for (const t of txs) {
    if (t.deletedAt) continue;
    if (t.currency && account.currency && t.currency !== account.currency) continue;
    if (t.type === "transfer") {
      if (t.accountId === account.id) bal -= t.amountMinor;
      if (t.toAccountId === account.id) bal += t.amountMinor;
      continue;
    }
    // Unassigned income/expenses affect no account — never every account.
    if (!account.id || t.accountId !== account.id) continue;
    if (t.type === "income") bal += t.amountMinor;
    else if (t.type === "expense") bal -= t.amountMinor;
  }
  return bal;
}
export function nextSubscriptionDate(sub: Pick<Subscription,"billingCycle"|"nextRenewalDate">): string | null {
  if (!sub.nextRenewalDate) return null;
  const rule = sub.billingCycle==="custom" ? "monthly" : sub.billingCycle;
  return nextOccurrence(sub.nextRenewalDate, rule);
}
export function utilityUsage(readings: Pick<UtilityReading,"date"|"value">[]) {
  const valid = readings.filter(r=>Number.isFinite(r.value)).sort((a,b)=>a.date.localeCompare(b.date));
  if (valid.length < 2) return { previous: valid[0] ?? null, latest: valid[valid.length-1] ?? null, delta: null as number | null };
  const latest = valid[valid.length-1], previous = valid[valid.length-2];
  return { previous, latest, delta: Math.round((latest.value-previous.value)*1000)/1000 };
}
export function isDueSoon(dateIso: string | null | undefined, withinDays: number, todayIso: string) {
  if (!dateIso) return false; const a=parseDay(dateIso), b=parseDay(todayIso); if(!a||!b) return false;
  const diff = Math.round((a.getTime()-b.getTime())/86400000); return diff >= 0 && diff <= withinDays;
}
export function isOverdueDate(dateIso: string | null | undefined, todayIso: string) {
  if (!dateIso) return false; return dateIso < todayIso;
}

export function parseMoneyToMinor(input: string): number | null {
  const raw = String(input).trim();
  if (raw.startsWith("-")) return null;
  const cleaned = raw.replace(/[^0-9.]/g, "");
  // Reject ambiguous input (multiple dots, sub-minor precision) instead of guessing.
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = parseFloat(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

/** YYYY-MM-DD for `date` in the given IANA timezone (falls back to local time). */
export function todayKeyInTimezone(timeZone: string | null | undefined, date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || undefined, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
    const get = (t: string) => parts.find(p => p.type === t)?.value || "";
    const y = get("year"), m = get("month"), d = get("day");
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch { /* fall through to local */ }
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, "0")}-${String(local.getDate()).padStart(2, "0")}`;
}

export type EventOccurrence = { start: string; end: string };
/** Expands a (possibly recurring) event into occurrences overlapping [rangeStartISO, rangeEndISO]. */
export function expandEventOccurrences(
  event: Pick<Event, "start" | "end" | "recurrence">,
  rangeStartISO: string,
  rangeEndISO: string,
  maxOccurrences = 366,
): EventOccurrence[] {
  const startMs = new Date(event.start).getTime();
  const endMs = new Date(event.end).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return [];
  const duration = Math.max(0, endMs - startMs);
  const rangeStart = new Date(rangeStartISO).getTime();
  const rangeEnd = new Date(rangeEndISO).getTime();
  if (Number.isNaN(rangeStart) || Number.isNaN(rangeEnd)) return [];
  const out: EventOccurrence[] = [];
  if (!event.recurrence) {
    return startMs <= rangeEnd && endMs >= rangeStart ? [{ start: event.start, end: event.end }] : [];
  }
  const timePart = event.start.slice(11) || "T00:00:00";
  let dateStr = event.start.slice(0, 10);
  let guard = 0;
  while (guard++ < maxOccurrences * 4) {
    const occStart = new Date(`${dateStr}${timePart.startsWith("T") ? timePart : "T" + timePart}`).getTime();
    if (Number.isNaN(occStart)) break;
    if (occStart > rangeEnd) break;
    const occEnd = occStart + duration;
    if (occEnd >= rangeStart) out.push({ start: new Date(occStart).toISOString(), end: new Date(occEnd).toISOString() });
    if (out.length >= maxOccurrences) break;
    const next = nextOccurrence(dateStr, event.recurrence);
    if (!next || next <= dateStr) break;
    dateStr = next;
  }
  return out;
}
export function isLowStock(qty: number, min: number) { return min > 0 && qty <= min; }
export function isExpiringSoon(expiry: string | null | undefined, withinDays = 30) {
  if (!expiry) return false;
  const diff = (new Date(expiry + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 86400000;
  return diff >= 0 && diff <= withinDays;
}

export function formatMoneyMinor(amountMinor: number, currency: string, locale = "en-IN") {
  const amount = amountMinor / 100;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function monthKey(d: Date | string) {
  const dt = typeof d === "string" ? new Date(d) : d;
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function uid(prefix = "id") {
  // safe enough for client-side ids; server should also generate UUIDs
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-6)}`;
}
