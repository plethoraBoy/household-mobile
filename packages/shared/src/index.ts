import { z } from "zod";

export const RoleSchema = z.enum(["owner", "member", "guest"]);
export type Role = z.infer<typeof RoleSchema>;

export const EntityTypeSchema = z.enum([
  "event","chore","shopping_item","note","recipe","transaction","bill","budget","savings_plan","trip","ticket","package","household","member","inventory"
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
  plan: "free" | "premium";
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
};

export type UserPreferences = {
  customNav: "money" | "bills" | "budgets" | "plan" | "activity" | "calendar" | "chores" | "shopping" | "notes" | "recipes" | "trips" | "tickets" | "packages" | "none";
  theme: "light" | "dark" | "system";
  privacyMode: boolean;
  showBalances: boolean;
  notifications: boolean;
  quietHours?: { start: string; end: string } | null;
  locale: string;
};

export const defaultPreferences: UserPreferences = {
  customNav: "money",
  theme: "light",
  privacyMode: false,
  showBalances: true,
  notifications: true,
  quietHours: null,
  locale: "en-IN"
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
