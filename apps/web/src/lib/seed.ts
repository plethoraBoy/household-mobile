import { db, DEFAULT_HOUSEHOLD_ID, setMeta, PREFS_KEY, SESSION_KEY } from "./db";
import { nowIso } from "./utils";
import { defaultPreferences, type Household, type Member, type Event, type Chore, type ShoppingItem, type Note, type Recipe, type Transaction, type Bill, type Budget, type SavingsPlan, type Trip, type Ticket, type Package, type ActivityLog, uid } from "@household/shared";

function d(offsetDays: number, hour = 9, minute = 0) {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  dt.setHours(hour, minute, 0, 0);
  return dt.toISOString();
}
function day(offsetDays: number) {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return dt.toISOString().slice(0, 10);
}
function month(offset = 0) {
  const dt = new Date();
  dt.setMonth(dt.getMonth() + offset);
  return dt.toISOString().slice(0, 7);
}

export async function seedDemoData() {
  const existing = await db.households.get(DEFAULT_HOUSEHOLD_ID);
  if (existing) {
    // Normalize legacy records: older databases may carry fields that have
    // been removed from the shared type. Strip them without touching data.
    const legacy = existing as Household & { plan?: unknown };
    if (legacy.plan !== undefined) {
      delete legacy.plan;
      await db.households.put(legacy);
    }
    return;
  }

  const household: Household = {
    id: DEFAULT_HOUSEHOLD_ID,
    name: "Maple Street",
    currency: "INR",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  const members: Member[] = [
    { id: "m_you", householdId: DEFAULT_HOUSEHOLD_ID, name: "W (You)", initials: "W", color: "#6E9CF6", email: "you@maplestreet.home", role: "owner", isYou: true },
    { id: "m_maria", householdId: DEFAULT_HOUSEHOLD_ID, name: "Maria", initials: "M", color: "#F0A07D", email: "maria@maplestreet.home", role: "member" },
    { id: "m_sam", householdId: DEFAULT_HOUSEHOLD_ID, name: "Sam", initials: "S", color: "#8BC7A3", email: "sam@maplestreet.home", role: "member" },
  ];

  const events: Event[] = [
    { id: uid("ev"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Team standup (remote)", description: "Quick sync before the day starts", start: d(0, 9, 0), end: d(0, 9, 30), assigneeIds: ["m_you"], color: "#DCE6F7", location: "Home office" },
    { id: uid("ev"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Grocery run", description: "Pick up weekly essentials", start: d(0, 17, 30), end: d(0, 18, 30), assigneeIds: ["m_maria", "m_you"], color: "#F2DCCF", location: "FreshMart" },
    { id: uid("ev"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Dinner prep", description: "Pasta night", start: d(0, 19, 0), end: d(0, 20, 0), assigneeIds: ["m_maria"], color: "#E8E1F4", location: "Home" },
    { id: uid("ev"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "School pickup", description: "Sam has football practice after", start: d(1, 15, 30), end: d(1, 16, 15), assigneeIds: ["m_you"], color: "#D7DFEA", location: "Greenwood School" },
    { id: uid("ev"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Lunch with Maria", description: "Try the new cafe", start: d(1, 13, 0), end: d(1, 14, 0), assigneeIds: ["m_you","m_maria"], color: "#F2DCCF", location: "Cafe Luna" },
    { id: uid("ev"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Yoga class", description: "Bring mat", start: d(2, 7, 0), end: d(2, 8, 0), assigneeIds: ["m_maria"], color: "#E8E1F4", location: "Studio 9" },
    { id: uid("ev"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Family movie night", description: "Pick a movie together", start: d(4, 20, 0), end: d(4, 22, 0), assigneeIds: ["m_you","m_maria","m_sam"], color: "#DCE6F7", location: "Living room" },
  ];

  const chores: Chore[] = [
    { id: uid("ch"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Vacuum living room", assigneeIds: ["m_you"], dueDate: day(0), dueTime: "18:00", recurrence: "weekly:sat", priority: "medium", status: "todo" },
    { id: uid("ch"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Take out recycling", assigneeIds: ["m_sam"], dueDate: day(0), dueTime: "20:00", recurrence: "weekly:wed", priority: "low", status: "todo" },
    { id: uid("ch"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Water plants", assigneeIds: ["m_maria"], dueDate: day(1), dueTime: "09:00", recurrence: "weekly:sun", priority: "low", status: "todo" },
    { id: uid("ch"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Clean kitchen counters", assigneeIds: ["m_maria"], dueDate: day(-1), dueTime: "19:00", recurrence: "daily", priority: "high", status: "done", completedAt: nowIso(), completedBy: "m_maria" },
    { id: uid("ch"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Pay electricity bill", assigneeIds: ["m_you"], dueDate: day(2), dueTime: "12:00", recurrence: "monthly", priority: "high", status: "todo" },
  ];

  const shopping: ShoppingItem[] = [
    { id: uid("sh"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Milk", quantity: "2", unit: "L", category: "Dairy", store: "FreshMart", addedBy: "Maria", bought: false },
    { id: uid("sh"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Eggs", quantity: "12", unit: "pcs", category: "Dairy", store: "FreshMart", addedBy: "W", bought: false },
    { id: uid("sh"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Bread", quantity: "1", unit: "loaf", category: "Bakery", store: "FreshMart", addedBy: "Maria", bought: false },
    { id: uid("sh"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Bananas", quantity: "6", unit: "pcs", category: "Produce", store: "FreshMart", addedBy: "Sam", bought: false },
    { id: uid("sh"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Dish soap", quantity: "1", unit: "bottle", category: "Household", store: "FreshMart", addedBy: "W", bought: true, boughtAt: nowIso() },
  ];

  const notes: Note[] = [
    { id: uid("note"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Weekend renovation plan", body: "- Paint hallway\n- Replace kitchen handles\n- Measure balcony for plants\n- Buy white paint (2L)", pinned: true, category: "Home" },
    { id: uid("note"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Birthday party ideas", body: "Prepare for a birthday party next Saturday. Invite family, buy cake, decorations and drinks, clean the house, organise food and set up the dining area.", pinned: false, category: "Family" },
  ];

  const recipes: Recipe[] = [
    { id: uid("rcp"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Creamy Tomato Pasta", description: "A quick weeknight dinner everyone loves.", servings: 4, category: "Dinner", ingredients: [{name:"Pasta",quantity:"400",unit:"g"},{name:"Tomato puree",quantity:"400",unit:"ml"},{name:"Cream",quantity:"100",unit:"ml"},{name:"Garlic",quantity:"3",unit:"cloves"},{name:"Basil",quantity:"1",unit:"handful"}], steps:["Boil pasta in salted water.","Sauté garlic, add tomato puree and simmer 10 min.","Stir in cream, toss with pasta, top with basil."], tags:["quick","vegetarian"], source:"manual" },
    { id: uid("rcp"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, title: "Banana Oat Pancakes", description: "Easy breakfast using ripe bananas.", servings: 2, category: "Breakfast", ingredients: [{name:"Bananas",quantity:"2"},{name:"Oats",quantity:"1",unit:"cup"},{name:"Eggs",quantity:"2"},{name:"Milk",quantity:"60",unit:"ml"}], steps:["Blend all ingredients.","Cook on a lightly oiled pan 2-3 min per side.","Serve with fruit."], tags:["breakfast","healthy"], source:"manual" },
  ];

  const txs: Transaction[] = [
    { id: uid("tx"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, type: "expense", amountMinor: 245000, currency: "INR", category: "Groceries", description: "Weekly groceries", date: day(-2), memberId: "m_maria", paymentMethod: "UPI" },
    { id: uid("tx"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, type: "expense", amountMinor: 85000, currency: "INR", category: "Transport", description: "Metro recharge", date: day(-3), memberId: "m_you", paymentMethod: "Card" },
    { id: uid("tx"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, type: "expense", amountMinor: 120000, currency: "INR", category: "Dining", description: "Dinner out", date: day(-5), memberId: "m_you", paymentMethod: "Card" },
    { id: uid("tx"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, type: "income", amountMinor: 7500000, currency: "INR", category: "Salary", description: "Monthly salary credit", date: day(-10), memberId: "m_you", paymentMethod: "Bank" },
    { id: uid("tx"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, type: "expense", amountMinor: 32000, currency: "INR", category: "Household", description: "Cleaning supplies", date: day(-1), memberId: "m_maria", paymentMethod: "UPI" },
    { id: uid("tx"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, type: "expense", amountMinor: 19900, currency: "INR", category: "Subscriptions", description: "Music subscription", date: day(-6), memberId: "m_sam", paymentMethod: "Card" },
  ];

  const bills: Bill[] = [
    { id: uid("bill"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Electricity", provider: "City Power", amountMinor: 250000, currency: "INR", dueDate: day(2), recurrence: "monthly", status: "due", assigneeId: "m_you", notes: "Pay before Friday" },
    { id: uid("bill"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Internet", provider: "FiberNet", amountMinor: 119900, currency: "INR", dueDate: day(7), recurrence: "monthly", status: "upcoming", assigneeId: "m_maria" },
    { id: uid("bill"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Water", provider: "Municipal", amountMinor: 45000, currency: "INR", dueDate: day(-2), recurrence: "monthly", status: "overdue", assigneeId: "m_you" },
    { id: uid("bill"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Rent", provider: "Maple Properties", amountMinor: 2800000, currency: "INR", dueDate: day(-20), recurrence: "monthly", status: "paid", assigneeId: "m_you", lastPaidAt: d(-20, 10, 0) },
  ];

  const budgets: Budget[] = [
    { id: uid("bud"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, category: "Groceries", month: month(0), limitMinor: 1200000, currency: "INR", spentMinor: 245000 },
    { id: uid("bud"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, category: "Dining", month: month(0), limitMinor: 500000, currency: "INR", spentMinor: 120000 },
    { id: uid("bud"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, category: "Transport", month: month(0), limitMinor: 300000, currency: "INR", spentMinor: 85000 },
    { id: uid("bud"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, category: "Household", month: month(0), limitMinor: 400000, currency: "INR", spentMinor: 32000 },
  ];

  const savings: SavingsPlan[] = [
    { id: uid("sav"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Emergency Fund", targetMinor: 5000000, currentMinor: 1850000, currency: "INR", deadline: day(180), color: "#DCE6F7", contributions: [{ id: uid("c"), amountMinor: 1000000, date: day(-30), memberId: "m_you", note: "Initial" }, { id: uid("c"), amountMinor: 850000, date: day(-5), memberId: "m_maria", note: "Monthly" }] },
    { id: uid("sav"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Summer Trip", targetMinor: 1200000, currentMinor: 450000, currency: "INR", deadline: day(120), color: "#F2DCCF", contributions: [{ id: uid("c"), amountMinor: 450000, date: day(-12), memberId: "m_you" }] },
  ];

  const trips: Trip[] = [
    { id: uid("trip"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "Goa Weekend", destination: "Goa, India", startDate: day(24), endDate: day(27), travelerIds: ["m_you","m_maria","m_sam"], notes: "Beach stay, keep sunscreen handy.", itinerary: [ {id: uid("it"), day: day(24), title: "Drive to Goa", time:"06:00", details:"Start early to avoid traffic"}, {id: uid("it"), day: day(25), title:"Beach day + lunch", time:"11:00"} ], coverImage: "" },
  ];

  const tickets: Ticket[] = [
    { id: uid("tkt"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, type: "train", title: "Mumbai → Goa (Konkan Kanya)", reference: "PNR 8249130", holderId: "m_you", tripId: undefined, dateTime: d(24, 6, 0), location: "CSMT", details: "Coach B2, Seat 14" },
  ];

  const packages: Package[] = [
    { id: uid("pkg"), householdId: DEFAULT_HOUSEHOLD_ID, createdAt: nowIso(), updatedAt: nowIso(), version: 1, name: "New kitchen handles", carrier: "BlueDart", trackingNumber: "BD123456789IN", status: "in_transit", eta: day(2), recipientId: "m_maria", notes: "For renovation plan", trackingHistory: [{status:"Ordered", at:d(-3,10,0)}, {status:"Shipped", at:d(-2,14,0)}, {status:"In transit", at:d(-1,9,0), location:"Mumbai hub"}] },
  ];

  const activity: ActivityLog[] = [
    { id: uid("act"), householdId: DEFAULT_HOUSEHOLD_ID, actorName: "Maria", action: "created", entityType: "shopping_item", entityLabel: "Milk", summary: "Added \"Milk\" to shopping list", createdAt: d(-1, 9, 10) },
    { id: uid("act"), householdId: DEFAULT_HOUSEHOLD_ID, actorName: "W (You)", action: "created", entityType: "transaction", entityLabel: "Metro recharge", summary: "Logged expense \"Metro recharge\"", createdAt: d(-3, 8, 30) },
    { id: uid("act"), householdId: DEFAULT_HOUSEHOLD_ID, actorName: "Maria", action: "updated", entityType: "chore", entityLabel: "Clean kitchen counters", summary: "Completed chore \"Clean kitchen counters\"", createdAt: d(-1, 19, 5) },
    { id: uid("act"), householdId: DEFAULT_HOUSEHOLD_ID, actorName: "System", action: "created", entityType: "household", entityLabel: "Maple Street", summary: "Created household \"Maple Street\"", createdAt: d(-14, 10, 0) },
  ];

  await db.transaction("rw", [db.households, db.members, db.events, db.chores, db.shopping, db.notes, db.recipes, db.transactions, db.bills, db.budgets, db.savings, db.trips, db.tickets, db.packages, db.activity, db.meta], async () => {
    await db.households.put(household);
    await db.members.bulkPut(members);
    await db.events.bulkPut(events);
    await db.chores.bulkPut(chores);
    await db.shopping.bulkPut(shopping);
    await db.notes.bulkPut(notes);
    await db.recipes.bulkPut(recipes);
    await db.transactions.bulkPut(txs);
    await db.bills.bulkPut(bills);
    await db.budgets.bulkPut(budgets);
    await db.savings.bulkPut(savings);
    await db.trips.bulkPut(trips);
    await db.tickets.bulkPut(tickets);
    await db.packages.bulkPut(packages);
    await db.activity.bulkPut(activity);
    await setMeta(PREFS_KEY, defaultPreferences);
    await setMeta(SESSION_KEY, { signedIn: false, localMode: true, memberId: "m_you", householdId: DEFAULT_HOUSEHOLD_ID });
    await setMeta("seeded_v1", true);
  });
}
