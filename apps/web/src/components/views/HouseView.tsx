"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveHouseholdIdSync } from "@/lib/db";
import { useAppStore, type ModuleId } from "@/store/useAppStore";
import { formatMoneyMinor, monthKey } from "@household/shared";
import { cn } from "@/lib/utils";
import { CalendarDays, CheckSquare, ShoppingCart, StickyNote, ChefHat, Wallet, Receipt, PiggyBank, TrendingUp, Activity, Plane, Ticket, Package, ChevronRight, LayoutGrid, Sparkles, Boxes, UtensilsCrossed, Wrench, FolderLock, Users, FileBarChart } from "lucide-react";
import { Button } from "@heroui/react";

export function HouseView() {
  const { openModule, prefs, openModal, setActiveView } = useAppStore();
  const household = useLiveQuery(() => db.households.get(getActiveHouseholdIdSync()), []);
  const members = useLiveQuery(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const chores = useLiveQuery(() => db.chores.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const shopping = useLiveQuery(() => db.shopping.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const notes = useLiveQuery(() => db.notes.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const recipes = useLiveQuery(() => db.recipes.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const bills = useLiveQuery(() => db.bills.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const txs = useLiveQuery(() => db.transactions.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const savings = useLiveQuery(() => db.savings.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const trips = useLiveQuery(() => db.trips.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const tickets = useLiveQuery(() => db.tickets.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const packages = useLiveQuery(() => db.packages.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const inventory = useLiveQuery(() => db.inventory.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const mealPlan = useLiveQuery(() => db.mealPlan.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const maintenance = useLiveQuery(() => db.maintenance.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const documents = useLiveQuery(() => db.documents.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];

  const currency = household?.currency || "INR";
  const locale = prefs.locale || "en-IN";
  const mask = (v: string) => prefs.privacyMode ? "••••" : v;
  const m = (minor: number) => mask(formatMoneyMinor(minor, currency, locale));

  const thisMonth = monthKey(new Date());
  const monthTxs = txs.filter(t => !t.deletedAt && monthKey(t.date) === thisMonth);
  const spent = monthTxs.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amountMinor,0);
  const income = monthTxs.filter(t=>t.type==="income").reduce((s,t)=>s+t.amountMinor,0);
  const upcomingBills = bills.filter(b=>!b.deletedAt && b.status!=="paid");
  const upcomingTotal = upcomingBills.reduce((s,b)=>s+b.amountMinor,0);
  const paidTotal = bills.filter(b=>!b.deletedAt && b.status==="paid").reduce((s,b)=>s+b.amountMinor,0);
  const left = Math.max(0, income - spent - upcomingTotal);
  const total = income || (spent + upcomingTotal + left) || 1;
  const spentPct = Math.min(100, Math.round((spent/total)*100));
  const upcomingPct = Math.min(100 - spentPct, Math.round((upcomingTotal/total)*100));

  const activeChores = chores.filter(c=>!c.deletedAt && c.status!=="done").length;
  const activeShopping = shopping.filter(s=>!s.deletedAt && !s.bought).length;
  const activeNotes = notes.filter(n=>!n.deletedAt).length;
  const activeRecipes = recipes.filter(r=>!r.deletedAt).length;

  const nextTrip = trips.filter(t=>!t.deletedAt && t.startDate >= new Date().toISOString().slice(0,10)).sort((a,b)=>a.startDate.localeCompare(b.startDate))[0];
  const tripCountdown = nextTrip ? Math.ceil((new Date(nextTrip.startDate+"T00:00:00").getTime() - new Date(new Date().toDateString()).getTime())/86400000) : null;

  const coreModules: { id: ModuleId; label: string; icon: any; count: string; sub: string; tint: string }[] = [
    { id:"calendar", label:"Calendar", icon: CalendarDays, count: "View", sub:"Events & schedule", tint:"#DCE6F7" },
    { id:"chores", label:"Chores", icon: CheckSquare, count: String(activeChores), sub:"outstanding", tint:"#F2DCCF" },
    { id:"shopping", label:"Shopping", icon: ShoppingCart, count: String(activeShopping), sub:"items to buy", tint:"#E8E1F4" },
    { id:"notes", label:"Notes", icon: StickyNote, count: String(activeNotes), sub:"notes saved", tint:"#F6EBD9" },
    { id:"recipes", label:"Recipes", icon: ChefHat, count: String(activeRecipes), sub:"saved recipes", tint:"#DDEFE3" },
  ];

  const finance: { id: ModuleId; label: string; icon: any; value: string; sub: string }[] = [
    { id:"money", label:"Money", icon: Wallet, value: m(spent), sub:"spent this month" },
    { id:"bills", label:"Bills", icon: Receipt, value: String(upcomingBills.length), sub:"upcoming" },
    { id:"budgets", label:"Budgets", icon: TrendingUp, value: String(budgets.filter(b=>!b.deletedAt && b.month===thisMonth).length), sub:"active budgets" },
    { id:"plan", label:"Savings Plans", icon: PiggyBank, value: String(savings.filter(s=>!s.deletedAt).length), sub:"goals" },
    { id:"activity", label:"Activity", icon: Activity, value: "Log", sub:"household history" },
  ];

  const travel: { id: ModuleId; label: string; icon: any; value: string; sub: string }[] = [
    { id:"trips", label:"Trips", icon: Plane, value: String(trips.filter(t=>!t.deletedAt).length), sub: nextTrip ? `${nextTrip.destination}` : "No upcoming trip" },
    { id:"tickets", label:"Tickets", icon: Ticket, value: String(tickets.filter(t=>!t.deletedAt).length), sub:"saved tickets" },
    { id:"packages", label:"Packages", icon: Package, value: String(packages.filter(p=>!p.deletedAt && p.status!=="delivered").length), sub:"in transit" },
  ];

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="card p-6 md:p-8 overflow-hidden relative">
        <div className="absolute right-0 top-0 bottom-0 w-1/2 hidden md:block opacity-70 pointer-events-none" style={{background:"radial-gradient(ellipse at 80% 30%, #F2DFD3 0%, transparent 60%), radial-gradient(ellipse at 60% 80%, #E8E1F4 0%, transparent 55%)"}} />
        <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] uppercase text-[var(--muted)]">Your household</p>
            <h1 className="mt-2 text-[2rem] leading-[1.05] sm:text-4xl md:text-5xl font-semibold tracking-tight display-serif">{household?.name || "Maple Street"}</h1>
            <p className="mt-3 text-[var(--muted)] max-w-xl">One home. Everyone connected. Everything organised.</p>
            <div className="mt-5 flex items-center gap-3 flex-wrap">
              <div className="flex -space-x-2">
                {members.map(mb => (
                  <span key={mb.id} className="h-10 w-10 rounded-full flex items-center justify-center text-white text-xs font-bold border-2 border-white shadow-sm" style={{backgroundColor: mb.color}} title={mb.name}>{mb.initials}</span>
                ))}
              </div>
              <span className="text-sm text-[var(--muted)]">{members.length} member{members.length===1?"":"s"}</span>
              <button className="btn btn-secondary btn-sm" onClick={() => openModal({type:"invite"})}>Invite</button>
              <button className="btn btn-ghost btn-sm" onClick={() => openModal({type:"settings"})}>Household settings</button>
            </div>
          </div>
          <div className="hidden md:flex items-end gap-3 text-5xl opacity-80 select-none" aria-hidden>
            <span>🏠</span><span className="text-4xl">🌳</span><span className="text-3xl">🪴</span>
          </div>
        </div>
      </div>

      {/* Core modules */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold display-serif">Household</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {coreModules.map(mod => {
            const Icon = mod.icon;
            return (
              <button key={mod.id} onClick={() => mod.id === "calendar" ? setActiveView("calendar") : openModule(mod.id)} className="card p-5 text-left hover:shadow-float transition-all group">
                <div className="h-11 w-11 rounded-2xl flex items-center justify-center" style={{backgroundColor: mod.tint}}>
                  <Icon size={20} className="text-[#3d3632]" />
                </div>
                <p className="mt-4 font-semibold text-[15px]">{mod.label}</p>
                <p className="mt-1 text-sm text-[var(--muted)]"><span className="tabular-nums font-medium text-[var(--ink)]">{mod.count}</span> {mod.sub}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Monthly cashflow */}
      <section className="grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr] gap-6">
        <div className="card p-6 md:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[var(--muted)]">Monthly cashflow</p>
              <h3 className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">{m(left)}</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">left this month</p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => openModule("money")}>Open money <ChevronRight size={14}/></button>
          </div>
          <div className="mt-6 h-3 rounded-full bg-black/5 overflow-hidden flex">
            <div className="h-full bg-[#1A1A1D]/75" style={{width:`${spentPct}%`}} />
            <div className="h-full bg-[#D8B9A6]" style={{width:`${upcomingPct}%`}} />
          </div>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div><p className="text-[var(--muted)]">Income</p><p className="mt-1 font-semibold tabular-nums">{m(income)}</p></div>
            <div><p className="text-[var(--muted)]">Spent</p><p className="mt-1 font-semibold tabular-nums">{m(spent)}</p></div>
            <div><p className="text-[var(--muted)]">Upcoming bills</p><p className="mt-1 font-semibold tabular-nums">{m(upcomingTotal)}</p></div>
            <div><p className="text-[var(--muted)]">Paid</p><p className="mt-1 font-semibold tabular-nums">{m(paidTotal)}</p></div>
          </div>
        </div>

        <div className="card p-6 md:p-7 bg-gradient-to-br from-[#F7F2EE] to-[#ECE6F4]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[var(--muted)]">Next trip</p>
              {nextTrip ? (
                <>
                  <h3 className="mt-2 text-2xl font-semibold tracking-tight display-serif">{nextTrip.name}</h3>
                  <p className="mt-1 text-[var(--muted)]">{nextTrip.destination}</p>
                  <p className="mt-4 text-3xl font-semibold tabular-nums">{tripCountdown !== null ? (tripCountdown <= 0 ? "Today" : `in ${tripCountdown} days`) : ""}</p>
                  <p className="mt-1 text-sm text-[var(--muted)]">{new Date(nextTrip.startDate+"T00:00:00").toLocaleDateString("en-US",{month:"long",day:"numeric"})} – {new Date(nextTrip.endDate+"T00:00:00").toLocaleDateString("en-US",{month:"long",day:"numeric"})}</p>
                </>
              ) : (
                <>
                  <h3 className="mt-2 text-2xl font-semibold display-serif">No trip planned</h3>
                  <p className="mt-2 text-[var(--muted)]">When you add one, it’ll show up here with a countdown.</p>
                  <button className="btn btn-secondary btn-sm mt-4" onClick={() => openModal({type:"trip"})}>Plan a trip</button>
                </>
              )}
            </div>
            <div className="h-12 w-12 rounded-2xl bg-white/70 flex items-center justify-center"><Plane size={22} className="text-[#5b5550]" /></div>
          </div>
        </div>
      </section>

      {/* Finance & insights */}
      <section>
        <h2 className="text-xl font-semibold mb-4 display-serif">Finance & insights</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {finance.map(item => { const Icon = item.icon; return (
            <button key={item.id} onClick={() => openModule(item.id)} className="card p-5 text-left hover:shadow-float transition-all">
              <div className="flex items-center justify-between">
                <div className="h-10 w-10 rounded-2xl bg-[#F3ECE7] flex items-center justify-center"><Icon size={18} className="text-[#4f4a46]" /></div>
                <ChevronRight size={16} className="text-[var(--muted)]" />
              </div>
              <p className="mt-4 font-semibold">{item.label}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{item.value}</p>
              <p className="text-sm text-[var(--muted)]">{item.sub}</p>
            </button>
          );})}
        </div>
      </section>

      {/* Travel & logistics */}
      <section>
        <h2 className="text-xl font-semibold mb-4 display-serif">Travel & logistics</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {travel.map(item => { const Icon = item.icon; return (
            <button key={item.id} onClick={() => openModule(item.id)} className="card p-5 text-left hover:shadow-float transition-all">
              <div className="flex items-center justify-between">
                <div className="h-10 w-10 rounded-2xl bg-[#EEF1F6] flex items-center justify-center"><Icon size={18} className="text-[#4f4a46]" /></div>
                <ChevronRight size={16} className="text-[var(--muted)]" />
              </div>
              <p className="mt-4 font-semibold">{item.label}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{item.value}</p>
              <p className="text-sm text-[var(--muted)]">{item.sub}</p>
            </button>
          );})}
        </div>
      </section>

      {/* Home management */}
      <section>
        <h2 className="text-xl font-semibold mb-4 display-serif">Home management</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {[
            { id: "inventory" as ModuleId, label: "Pantry", icon: Boxes, value: String(inventory.filter(i=>!i.deletedAt).length), sub: "items tracked" },
            { id: "meals" as ModuleId, label: "Meal Plan", icon: UtensilsCrossed, value: String(mealPlan.filter(x=>!x.deletedAt).length), sub: "meals planned" },
            { id: "maintenance" as ModuleId, label: "Home Upkeep", icon: Wrench, value: String(maintenance.filter(x=>!x.deletedAt).length), sub: "assets & warranty" },
            { id: "documents" as ModuleId, label: "Documents", icon: FolderLock, value: String(documents.filter(x=>!x.deletedAt).length), sub: "files stored" },
            { id: "sharing" as ModuleId, label: "Sharing", icon: Users, value: "Split", sub: "expenses fairly" },
            { id: "reports" as ModuleId, label: "Reports", icon: FileBarChart, value: "CSV", sub: "export data" },
          ].map(item => { const Icon = item.icon; return (
            <button key={item.id} onClick={() => openModule(item.id)} className="card p-5 text-left hover:shadow-float transition-all">
              <div className="flex items-center justify-between"><div className="h-10 w-10 rounded-2xl bg-[#F3ECE7] flex items-center justify-center"><Icon size={18} className="text-[#4f4a46]" /></div><ChevronRight size={16} className="text-[var(--muted)]" /></div>
              <p className="mt-4 font-semibold">{item.label}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{item.value}</p>
              <p className="text-sm text-[var(--muted)]">{item.sub}</p>
            </button> );})}
        </div>
      </section>

      {/* Board mode entry */}
      <section className="card p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="h-12 w-12 rounded-2xl bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center"><LayoutGrid size={20} /></div>
          <div>
            <h3 className="font-semibold text-lg">Board view</h3>
            <p className="text-sm text-[var(--muted)] mt-1">A local-first Kanban board for everything in the household. Works offline, always available.</p>
          </div>
        </div>
        <Button variant="primary" onPress={() => setActiveView("board")}>Open Board</Button>
      </section>
    </div>
  );
}



