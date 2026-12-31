"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveHouseholdIdSync } from "@/lib/db";
import { useAppStore } from "@/store/useAppStore";
import { toggleChore, toggleShoppingItem, markBillPaid, savePreferences, addLowStockToShopping, createShoppingItem, computeBillStatus } from "@/lib/services";
import { cn, formatTimeLabel, humanCountdown, isSameDay, todayKey } from "@/lib/utils";
import { formatMoneyMinor, monthKey, isLowStock, isExpiringSoon, expandEventOccurrences } from "@household/shared";
import { Plus, ChevronRight, CheckCircle2, Circle, Clock, MapPin, ShoppingCart, Receipt, Sparkles, CalendarDays, Wallet, TrendingUp, PiggyBank, Package, Plane, Ticket, Wrench, Search, Settings2, X } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@heroui/react";
import { StatCard, LoadingState } from "@/components/ui";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, LineChart, Line, CartesianGrid } from "recharts";

const WIDGETS: { id: string; label: string }[] = [
  { id: "kpis", label: "Summary cards" },
  { id: "schedule", label: "Today's schedule & checklist" },
  { id: "finance", label: "Money & budgets" },
  { id: "shopping", label: "Shopping & pantry" },
  { id: "savings", label: "Savings goals" },
  { id: "upcoming", label: "Coming up" },
  { id: "activity", label: "Recent activity" },
];
const PIE_COLORS = ["#6E9CF6", "#F0A07D", "#7BC9A3", "#C5A3E8", "#F5D67B", "#8AD4E8", "#F28BA8"];

export function TodayView() {
  const { selectedMemberId, setSelectedMemberId, openModal, setComposerDraft, prefs, setPrefs, openModule, setSearch, search } = useAppStore();
  const [now, setNow] = useState(0);
  const [customizing, setCustomizing] = useState(false);
  const [quickItem, setQuickItem] = useState("");
  useEffect(() => {
    const initial = setTimeout(() => setNow(Date.now()), 0);
    const interval = setInterval(() => setNow(Date.now()), 60_000);
    return () => { clearTimeout(initial); clearInterval(interval); };
  }, []);
  const members = useLiveQuery(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const household = useLiveQuery(() => db.households.get(getActiveHouseholdIdSync()), []);
  const events = useLiveQuery(() => db.events.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const chores = useLiveQuery(() => db.chores.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const shopping = useLiveQuery(() => db.shopping.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const bills = useLiveQuery(() => db.bills.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const txs = useLiveQuery(() => db.transactions.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const savings = useLiveQuery(() => db.savings.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const trips = useLiveQuery(() => db.trips.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const tickets = useLiveQuery(() => db.tickets.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const packages = useLiveQuery(() => db.packages.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const inventory = useLiveQuery(() => db.inventory.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const maintenance = useLiveQuery(() => db.maintenance.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const activity = useLiveQuery(() => db.activity.where("householdId").equals(getActiveHouseholdIdSync()).reverse().sortBy("createdAt"), []) ?? [];

  const currency = household?.currency || "INR";
  const locale = prefs.locale || "en-IN";
  const today = new Date(now || 0);
  const todayStr = now ? todayKey(today) : "";
  const visible = new Set(prefs.dashboardWidgets?.length ? prefs.dashboardWidgets : WIDGETS.map(w => w.id));
  const order = prefs.dashboardOrder?.length ? prefs.dashboardOrder : WIDGETS.map(w => w.id);
  const show = (id: string) => visible.has(id);

  const byMember = <T extends { assigneeIds?: string[]; memberId?: string | null; assigneeId?: string | null }>(rows: T[]) =>
    selectedMemberId === "all" ? rows : rows.filter(r => r.assigneeIds?.includes(selectedMemberId) || r.memberId === selectedMemberId || r.assigneeId === selectedMemberId);

  const expandedEvents = byMember(events.filter(e => !e.deletedAt)).flatMap(e => {
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const to = new Date(from.getTime() + 31 * 86400000);
    return expandEventOccurrences(e, from.toISOString(), to.toISOString()).map(o => ({ ...e, start: o.start, end: o.end }));
  });
  const filteredEvents = expandedEvents
    .filter(e => isSameDay(new Date(e.start), today))
    .sort((a,b) => a.start.localeCompare(b.start));
  const upcomingEvents = expandedEvents
    .filter(e => new Date(e.start).getTime() >= now)
    .sort((a,b) => a.start.localeCompare(b.start)).slice(0, 4);
  const nextEvent = filteredEvents.find(e => new Date(e.end).getTime() >= now) || upcomingEvents[0];
  const todaysChores = byMember(chores.filter(c => !c.deletedAt))
    .filter(c => c.dueDate === todayStr || (c.status !== "done" && c.dueDate && c.dueDate < todayStr))
    .sort((a,b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0));
  const doneToday = todaysChores.filter(c => c.status === "done").length;

  const thisMonth = monthKey(today);
  const monthTxsAll = txs.filter(t => !t.deletedAt && monthKey(t.date) === thisMonth && t.currency === currency);
  const monthTxs = selectedMemberId === "all" ? monthTxsAll : monthTxsAll.filter(t => t.memberId === selectedMemberId);
  const spent = monthTxs.filter(t => t.type === "expense").reduce((s,t)=>s+t.amountMinor,0);
  const income = monthTxs.filter(t => t.type === "income").reduce((s,t)=>s+t.amountMinor,0);
  // Derive bill status from due dates (stored status can go stale overnight).
  const activeBills = bills.filter(b => !b.deletedAt && b.status !== "paid" && b.currency === currency)
    .map(b => ({ ...b, status: computeBillStatus(b.dueDate, false, household?.timezone) }));
  const overdueBills = activeBills.filter(b => b.status === "overdue");
  const upcomingBillsTotal = activeBills.reduce((s,b)=>s+b.amountMinor,0);
  const billsDueThisMonthTotal = activeBills.filter(b => b.dueDate <= `${thisMonth}-31`).reduce((s,b)=>s+b.amountMinor,0);
  const hasIncomeData = income > 0;
  const remaining = hasIncomeData ? income - spent - billsDueThisMonthTotal : null;
  const outstandingChores = byMember(chores.filter(c => !c.deletedAt && c.status !== "done"));
  const activeShopping = shopping.filter(s => !s.deletedAt && !s.bought).slice(-6).reverse();
  const lowStock = inventory.filter(i => !i.deletedAt && isLowStock(i.quantity, i.minStock));
  const expiring = inventory.filter(i => !i.deletedAt && isExpiringSoon(i.expiryDate));
  const overdueChores = chores.filter(c => !c.deletedAt && c.status !== "done" && c.dueDate && c.dueDate < todayStr);
  const activeSavings = savings.filter(s => !s.deletedAt);
  const monthBudgets = budgets.filter(b => !b.deletedAt && b.month === thisMonth && b.currency === currency);
  const budgetLimit = monthBudgets.reduce((s,b)=>s+b.limitMinor,0);
  const budgetSpent = monthBudgets.reduce((s,b)=>s + monthTxsAll.filter(t => t.type === "expense" && t.category.toLowerCase() === b.category.toLowerCase()).reduce((x,t)=>x+t.amountMinor,0),0);

  // Charts (real data only)
  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - (5 - i), 1);
    const key = monthKey(d);
    const rows = txs.filter(t => !t.deletedAt && monthKey(t.date) === key && t.currency === currency);
    return { label: d.toLocaleDateString("en-US", { month: "short" }), income: rows.filter(t=>t.type==="income").reduce((s,t)=>s+t.amountMinor,0)/100, expense: rows.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amountMinor,0)/100 };
  });
  const byCategory = new Map<string, number>();
  for (const t of txs.filter(t => !t.deletedAt && t.type === "expense" && monthKey(t.date) === thisMonth && t.currency === currency)) byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amountMinor/100);
  const categoryData = [...byCategory.entries()].map(([name, value]) => ({ name, value })).sort((a,b)=>b.value-a.value).slice(0, 6);
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now - (6 - i) * 86400000);
    const key = todayKey(d);
    return { label: d.toLocaleDateString("en-US", { weekday: "short" }), spent: txs.filter(t => !t.deletedAt && t.type === "expense" && t.date === key && t.currency === currency).reduce((s,t)=>s+t.amountMinor,0)/100 };
  });

  function mask(v: string) { return prefs.privacyMode ? "••••" : v; }
  const money = (minor: number) => mask(formatMoneyMinor(minor, currency, locale));
  const greetingName = selectedMemberId !== "all" ? (members.find(m=>m.id===selectedMemberId)?.name?.replace(" (You)","") || "there") : (members.find(m=>m.isYou)?.name?.replace(" (You)","") || "there");
  const hour = today.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const loading = !now || household === undefined;

  const kpis: { label: string; value: string; sub: string; icon: any; onClick: () => void; danger?: boolean }[] = [
    { label: "Today's events", value: String(filteredEvents.length), sub: nextEvent ? humanCountdown(nextEvent.start) : "Nothing on", icon: CalendarDays, onClick: () => useAppStore.getState().setActiveView("calendar") },
    { label: "Pending chores", value: String(outstandingChores.length), sub: overdueChores.length ? `${overdueChores.length} overdue` : "On track", icon: CheckCircle2, onClick: () => openModule("chores"), danger: overdueChores.length > 0 },
    { label: "Chores done today", value: String(doneToday), sub: todaysChores.length ? `${doneToday}/${todaysChores.length} complete` : "None due", icon: Circle, onClick: () => openModule("chores") },
    { label: "Bills due soon", value: String(activeBills.filter(b=>b.status==="due"||b.status==="overdue").length), sub: overdueBills.length ? `${overdueBills.length} overdue · ${money(upcomingBillsTotal)} outstanding` : money(upcomingBillsTotal) + " outstanding", icon: Receipt, onClick: () => openModule("bills"), danger: overdueBills.length > 0 },
    { label: "Shopping items", value: String(shopping.filter(s=>!s.deletedAt && !s.bought).length), sub: lowStock.length ? `${lowStock.length} low in pantry` : "Pantry OK", icon: ShoppingCart, onClick: () => openModule("shopping") },
    { label: "Spent this month", value: money(spent), sub: `${money(income)} income`, icon: Wallet, onClick: () => openModule("money") },
    { label: "Budget remaining", value: budgetLimit ? money(Math.max(0, budgetLimit - budgetSpent)) : "No budget set", sub: budgetLimit ? `${money(budgetSpent)} of ${money(budgetLimit)}` : "Set one in Budgets", icon: TrendingUp, onClick: () => openModule("budgets") },
    { label: "Estimated left", value: remaining === null ? "Needs income logged" : money(Math.max(0, remaining)), sub: remaining !== null && remaining < 0 ? "Over plan this month" : "After bills", icon: PiggyBank, onClick: () => openModule("money"), danger: remaining !== null && remaining < 0 },
  ];

  function toggleWidget(id: string) {
    const next = new Set(visible); if (next.has(id)) next.delete(id); else next.add(id);
    const arr = WIDGETS.map(w=>w.id).filter(x=>next.has(x));
    setPrefs({ dashboardWidgets: arr }); savePreferences({ dashboardWidgets: arr }).catch(()=>{});
  }
  function moveWidget(id: string, dir: -1 | 1) {
    const arr = [...order]; const i = arr.indexOf(id); const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    setPrefs({ dashboardOrder: arr }); savePreferences({ dashboardOrder: arr }).catch(()=>{});
  }

  const sections: Record<string, () => React.ReactNode> = {
    kpis: () => (
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Household summary">
        {kpis.map(k => { const Icon = k.icon; return (
          <StatCard key={k.label} label={k.label} value={k.value} sub={k.sub} danger={k.danger} onClick={k.onClick} icon={<Icon size={16} />} />
        ); })}
      </div>
    ),
    schedule: () => (
      <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr] gap-6">
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} className="card p-4 sm:p-6 relative overflow-hidden bg-[linear-gradient(135deg,#F6ECE4_0%,#F2DFD3_45%,#EDE7F6_100%)] dark:bg-[linear-gradient(135deg,#2A2320_0%,#332A2E_45%,#2A2D3A_100%)]">
          <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#6f625a]">Up next</p>
          {nextEvent ? (<>
            <div className="mt-3 flex items-baseline gap-3 flex-wrap"><span className="text-3xl font-semibold tabular-nums">{humanCountdown(nextEvent.start)}</span><span className="text-sm text-[var(--muted)] tabular-nums">{formatTimeLabel(new Date(nextEvent.start))}</span></div>
            <h2 className="mt-2 text-2xl font-semibold display-serif">{nextEvent.title}</h2>
            <div className="mt-2 flex flex-wrap gap-4 text-sm text-[var(--muted)]">{nextEvent.location && <span className="inline-flex items-center gap-1.5"><MapPin size={15}/>{nextEvent.location}</span>}<span className="inline-flex items-center gap-1.5"><Clock size={15}/>{formatTimeLabel(new Date(nextEvent.start))} – {formatTimeLabel(new Date(nextEvent.end))}</span></div>
            <button className="btn btn-secondary btn-sm mt-4" onClick={() => openModal({ type: "event", id: nextEvent.id })}>Edit event</button>
          </>) : (<>
            <h2 className="mt-3 text-2xl font-semibold display-serif">Nothing scheduled next</h2>
            <p className="mt-2 text-[var(--muted)]">Enjoy the calm, or add something to the calendar.</p>
            <button className="btn btn-secondary mt-4" onClick={() => openModal({type:"event", defaultDate: todayStr})}><Plus size={15}/> Create event</button>
          </>)}
          {upcomingEvents.length > 1 && <div className="mt-5 space-y-2">{upcomingEvents.slice(1).map(ev => <button key={ev.id} onClick={()=>openModal({type:"event", id: ev.id})} className="w-full flex items-center justify-between gap-3 text-left text-sm py-2 border-t border-black/5 dark:border-white/10"><span className="truncate font-medium">{ev.title}</span><span className="text-[var(--muted)] tabular-nums flex-none">{new Date(ev.start).toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"})} · {formatTimeLabel(new Date(ev.start))}</span></button>)}</div>}
        </motion.div>
        <div className="card p-4 sm:p-6">
          <div className="flex items-center justify-between gap-4"><div><h3 className="text-lg font-semibold">Today&apos;s checklist</h3><p className="text-sm text-[var(--muted)] mt-0.5">Tap to complete — recurring chores schedule their next run.</p></div><button className="btn btn-ghost btn-sm" onClick={() => openModal({type:"chore"})}><Plus size={15}/> Add</button></div>
          <div className="mt-4 divide-y divide-[var(--line)]">
            {todaysChores.length === 0 && activeBills.filter(b=>b.status==="due"||b.status==="overdue").length === 0 && <div className="py-8 text-center text-sm text-[var(--muted)]">All clear for today.</div>}
            {todaysChores.map(chore => { const m = members.find(x => chore.assigneeIds.includes(x.id)); return (
              <label key={chore.id} className="flex items-center gap-3 py-3.5 cursor-pointer">
                <input type="checkbox" checked={chore.status === "done"} onChange={() => toggleChore(chore.id)} className="sr-only" />
                <span className={cn("flex-none", chore.status==="done" ? "text-green-600" : "text-[var(--muted)]")}>{chore.status==="done" ? <CheckCircle2 size={22}/> : <Circle size={22}/>}</span>
                <span className={cn("flex-1 text-[15px]", chore.status==="done" && "line-through text-[var(--muted)]")}>{chore.title}</span>
                {chore.dueTime && <span className="text-xs text-[var(--muted)] tabular-nums">{chore.dueTime}</span>}
                {m && <span className="h-7 w-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-none" style={{backgroundColor:m.color}} title={m.name}>{m.initials}</span>}
              </label> ); })}
            {activeBills.filter(b => b.status === "due" || b.status === "overdue").slice(0,2).map(bill => (
              <div key={bill.id} className="flex items-center gap-3 py-3.5"><span className="text-amber-600"><Receipt size={20}/></span><span className="flex-1 text-[15px] truncate">{bill.name} <span className="text-[var(--muted)]">· {money(bill.amountMinor)}</span></span><span className={cn("badge flex-none", bill.status === "overdue" ? "text-red-700 border-red-200 bg-red-50" : "text-amber-700 border-amber-200 bg-amber-50")}>{bill.status}</span><button className="btn btn-ghost btn-sm flex-none" onClick={() => markBillPaid(bill.id)}>Mark paid</button></div>
            ))}
          </div>
          {todaysChores.length > 0 && <div className="mt-4"><div className="h-2 rounded-full bg-black/5 overflow-hidden"><div className="h-full rounded-full bg-green-600 transition-all" style={{width: `${todaysChores.length ? Math.round(doneToday/todaysChores.length*100) : 0}%`}}/></div><p className="text-xs text-[var(--muted)] mt-1.5">{doneToday} of {todaysChores.length} done today</p></div>}
        </div>
      </div>
    ),
    finance: () => (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-4 sm:p-5 min-w-0">
            <h3 className="font-semibold">Income vs expenses</h3><p className="text-xs text-[var(--muted)]">Last 6 months · {currency}</p>
            {last6Months.every(m=>m.income===0&&m.expense===0) ? <div className="py-10 text-center text-sm text-[var(--muted)]">No transactions yet — log income or an expense in Money.</div> : (
              <div className="h-56 mt-3 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={last6Months}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="label" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} width={44}/><Tooltip formatter={(v:any)=>mask(formatMoneyMinor(Math.round(Number(v)*100), currency, locale))}/><Bar dataKey="income" fill="#3D9A6C" radius={[4,4,0,0]}/><Bar dataKey="expense" fill="#E07856" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div>)}
          </div>
          <div className="card p-4 sm:p-5 min-w-0">
            <h3 className="font-semibold">Spending by category</h3><p className="text-xs text-[var(--muted)]">This month</p>
            {categoryData.length === 0 ? <div className="py-10 text-center text-sm text-[var(--muted)]">No spending this month yet.</div> : (
              <div className="h-56 mt-3 min-w-0"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>{categoryData.map((_,i)=><Cell key={i} fill={PIE_COLORS[i%PIE_COLORS.length]}/>)}</Pie><Tooltip formatter={(v:any)=>mask(formatMoneyMinor(Math.round(Number(v)*100), currency, locale))}/></PieChart></ResponsiveContainer></div>)}
            {categoryData.length > 0 && <div className="flex flex-wrap gap-2 mt-1">{categoryData.map((c,i)=><span key={c.name} className="inline-flex items-center gap-1.5 text-xs"><span className="h-2.5 w-2.5 rounded-full" style={{background:PIE_COLORS[i%PIE_COLORS.length]}}/>{c.name}</span>)}</div>}
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-4 sm:p-5 min-w-0">
            <h3 className="font-semibold">This week&apos;s spending</h3>
            {weekly.every(w=>w.spent===0) ? <div className="py-8 text-center text-sm text-[var(--muted)]">Nothing spent in the last 7 days.</div> : (
              <div className="h-44 mt-3 min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={weekly}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="label" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} width={44}/><Tooltip formatter={(v:any)=>mask(formatMoneyMinor(Math.round(Number(v)*100), currency, locale))}/><Line type="monotone" dataKey="spent" stroke="#6E9CF6" strokeWidth={2} dot={{r:3}}/></LineChart></ResponsiveContainer></div>)}
          </div>
          <div className="card p-4 sm:p-5 min-w-0">
            <div className="flex items-center justify-between"><h3 className="font-semibold">Budgets</h3><button className="btn btn-ghost btn-sm" onClick={()=>openModule("budgets")}>Open budgets <ChevronRight size={14}/></button></div>
            {monthBudgets.length === 0 ? <div className="py-8 text-center text-sm text-[var(--muted)]">No budgets for {today.toLocaleDateString("en-US",{month:"long"})} yet. <button className="underline" onClick={()=>openModule("budgets")}>Create one</button></div> : (
              <div className="mt-3 space-y-3">{monthBudgets.slice(0,5).map(b => { const spentHere = monthTxsAll.filter(t => t.type === "expense" && t.category.toLowerCase() === b.category.toLowerCase()).reduce((x,t)=>x+t.amountMinor,0); const pct = b.limitMinor ? Math.min(100, Math.round(spentHere/b.limitMinor*100)) : 0; return (
                <div key={b.id}><div className="flex justify-between text-sm"><span className="font-medium truncate">{b.category}</span><span className="tabular-nums text-[var(--muted)]">{money(spentHere)} / {money(b.limitMinor)}</span></div><div className="h-2 rounded-full bg-black/5 overflow-hidden mt-1"><div className={cn("h-full rounded-full", pct>90?"bg-red-600":pct>70?"bg-amber-500":"bg-green-600")} style={{width:`${pct}%`}}/></div></div> ); })}</div>)}
            <p className="text-xs text-[var(--muted)] mt-4">Income this month {money(income)} · Spent {money(spent)} · Bills outstanding {money(upcomingBillsTotal)}</p>
          </div>
        </div>
      </div>
    ),
    shopping: () => (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Shopping list</h3><button className="btn btn-ghost btn-sm" onClick={()=>openModule("shopping")}>Open list <ChevronRight size={14}/></button></div>
          <form className="flex gap-2 mt-3" onSubmit={async e=>{e.preventDefault(); if(!quickItem.trim())return; await createShoppingItem({name:quickItem.trim(), category:"Groceries"}); setQuickItem("");}}>
            <input aria-label="Quick add shopping item" className="input flex-1" value={quickItem} onChange={e=>setQuickItem(e.target.value)} placeholder="Quick add — e.g. Milk"/>
            <button className="btn btn-primary btn-sm flex-none" type="submit"><Plus size={15}/> Add</button>
          </form>
          <div className="mt-3 divide-y divide-[var(--line)]">
            {activeShopping.length===0 && <p className="py-6 text-center text-sm text-[var(--muted)]">List is empty.</p>}
            {activeShopping.map(s => <label key={s.id} className="flex items-center gap-3 py-3 cursor-pointer"><input type="checkbox" checked={s.bought} onChange={()=>toggleShoppingItem(s.id)} className="sr-only"/><span className="text-[var(--muted)]"><Circle size={20}/></span><span className="flex-1 text-[15px] truncate">{s.name}{s.quantity? <span className="text-[var(--muted)]"> · {s.quantity} {s.unit??""}</span>:""}</span>{s.priceMinor!=null && <span className="text-xs text-[var(--muted)] tabular-nums">{money(s.priceMinor)}</span>}{(members.find(m=>s.assigneeId===m.id)) && <span className="h-6 w-6 rounded-full flex items-center justify-center text-white text-[9px] font-bold flex-none" style={{backgroundColor:members.find(m=>s.assigneeId===m.id)?.color}}>{members.find(m=>s.assigneeId===m.id)?.initials}</span>}</label>)}
          </div>
        </div>
        <div className="card p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Pantry watch</h3><button className="btn btn-ghost btn-sm" onClick={()=>openModule("inventory")}>Inventory <ChevronRight size={14}/></button></div>
          {lowStock.length===0 && expiring.length===0 ? <p className="py-6 text-center text-sm text-[var(--muted)]">Everything is stocked and in date.</p> : <div className="mt-3 space-y-2">
            {lowStock.map(i => <p key={i.id} className="text-sm flex items-center justify-between gap-2"><span className="truncate"><span className="text-amber-700 font-medium">Low stock:</span> {i.name} <span className="text-[var(--muted)]">({i.quantity} {i.unit} left)</span></span></p>)}
            {expiring.map(i => <p key={i.id} className="text-sm truncate"><span className="text-red-600 font-medium">Expiring soon:</span> {i.name} <span className="text-[var(--muted)]">({i.expiryDate})</span></p>)}
            {lowStock.length>0 && <button className="btn btn-secondary btn-sm mt-2" onClick={async()=>{await addLowStockToShopping();}}>Add low-stock items to shopping</button>}
          </div>}
        </div>
      </div>
    ),
    savings: () => (
      <div className="card p-4 sm:p-5 min-w-0">
        <div className="flex items-center justify-between"><h3 className="font-semibold">Savings goals</h3><button className="btn btn-ghost btn-sm" onClick={()=>openModule("plan")}>Open savings <ChevronRight size={14}/></button></div>
        {activeSavings.length===0 ? <p className="py-6 text-center text-sm text-[var(--muted)]">No savings goals yet — set a target in Savings.</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">{activeSavings.slice(0,4).map(s => { const pct = s.targetMinor?Math.min(100,Math.round(s.currentMinor/s.targetMinor*100)):0; return (
            <div key={s.id} className="rounded-2xl border border-[var(--line)] p-4"><div className="flex justify-between gap-2"><p className="font-medium truncate">{s.name}</p><span className="text-xs font-semibold tabular-nums">{pct}%</span></div><div className="h-2 rounded-full bg-black/5 overflow-hidden mt-2"><div className="h-full rounded-full bg-[#3D9A6C]" style={{width:`${pct}%`}}/></div><p className="text-xs text-[var(--muted)] mt-2 tabular-nums">{money(s.currentMinor)} of {money(s.targetMinor)}{s.deadline? ` · by ${s.deadline}`:""}</p></div> ); })}</div>)}
      </div>
    ),
    upcoming: () => {
      const upcomingTrips = trips.filter(t=>!t.deletedAt && t.startDate>=todayStr).sort((a,b)=>a.startDate.localeCompare(b.startDate)).slice(0,3);
      const upcomingTickets = tickets.filter(t=>!t.deletedAt && t.dateTime && t.dateTime>=today.toISOString()).slice(0,3);
      const upcomingPkgs = packages.filter(p=>!p.deletedAt && p.status!=="delivered").slice(0,3);
      const upcomingMaint = maintenance.filter(m=>!m.deletedAt && (m.nextServiceDate||m.warrantyExpiry)).slice(0,4);
      const empty = !upcomingTrips.length && !upcomingTickets.length && !upcomingPkgs.length && !upcomingMaint.length;
      return (
      <div className="card p-4 sm:p-5 min-w-0">
        <h3 className="font-semibold mb-3">Coming up</h3>
        {empty ? <p className="py-4 text-center text-sm text-[var(--muted)]">No trips, deliveries, tickets or maintenance coming up.</p> : <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {upcomingTrips.map(t=><button key={t.id} onClick={()=>openModule("trips")} className="text-left rounded-2xl border border-[var(--line)] p-4 hover:shadow-float transition-shadow"><span className="flex items-center gap-2 text-sm font-medium"><Plane size={16}/><span className="truncate">{t.name}</span></span><span className="block text-xs text-[var(--muted)] mt-1">{t.destination} · {t.startDate}</span></button>)}
          {upcomingTickets.map(t=><button key={t.id} onClick={()=>openModule("tickets")} className="text-left rounded-2xl border border-[var(--line)] p-4"><span className="flex items-center gap-2 text-sm font-medium"><Ticket size={16}/><span className="truncate">{t.title}</span></span><span className="block text-xs text-[var(--muted)] mt-1 tabular-nums">{t.dateTime?new Date(t.dateTime).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):""}</span></button>)}
          {upcomingPkgs.map(p=><button key={p.id} onClick={()=>openModule("packages")} className="text-left rounded-2xl border border-[var(--line)] p-4"><span className="flex items-center gap-2 text-sm font-medium"><Package size={16}/><span className="truncate">{p.name}</span></span><span className="block text-xs text-[var(--muted)] mt-1 capitalize">{p.status.replace("_"," ")}{p.eta? ` · ETA ${p.eta}`:""}</span></button>)}
          {upcomingMaint.map(m=><button key={m.id} onClick={()=>openModule("maintenance")} className="text-left rounded-2xl border border-[var(--line)] p-4"><span className="flex items-center gap-2 text-sm font-medium"><Wrench size={16}/><span className="truncate">{m.name}</span></span><span className="block text-xs text-[var(--muted)] mt-1">{m.nextServiceDate? `Service ${m.nextServiceDate}`:""}{m.warrantyExpiry? ` · Warranty to ${m.warrantyExpiry}`:""}</span></button>)}
        </div>}
      </div> ); },
    activity: () => (
      <div className="card p-4 sm:p-5 min-w-0">
        <div className="flex items-center justify-between"><h3 className="font-semibold">Recent activity</h3><button className="btn btn-ghost btn-sm" onClick={()=>openModule("activity")}>View all <ChevronRight size={14}/></button></div>
        {activity.length===0 ? <p className="py-6 text-center text-sm text-[var(--muted)]">No activity yet — actions you take around the house will appear here.</p> : (
          <div className="mt-3 divide-y divide-[var(--line)]">{activity.slice(0,8).map((a:any)=><button key={a.id} onClick={()=>{ setSearch(""); useAppStore.getState().setActiveView("house"); }} className="w-full text-left py-3 flex items-start justify-between gap-3"><span className="min-w-0"><span className="block text-sm font-medium truncate">{a.summary}</span><span className="block text-xs text-[var(--muted)] truncate">{a.actorName? `${a.actorName} · `:""}{new Date(a.createdAt).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</span></span><ChevronRight size={15} className="flex-none text-[var(--muted)] mt-1"/></button>)}</div>)}
      </div>
    ),
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[var(--muted)] tracking-wide uppercase tabular-nums">{today.toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric" })}</p>
          <h1 className="mt-2 text-[2rem] leading-[1.05] sm:text-4xl md:text-5xl font-semibold tracking-tight display-serif">{greeting}, {greetingName}.</h1>
          <p className="mt-2 text-[var(--muted)]">Here&apos;s what&apos;s happening at {household?.name || "home"} today.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div role="group" aria-label="Filter by household member" className="flex items-center gap-1 bg-white/70 dark:bg-white/10 border border-[var(--line)] rounded-full p-1 overflow-x-auto no-scrollbar max-w-full">
            <button onClick={() => setSelectedMemberId("all")} aria-pressed={selectedMemberId==="all"} className={cn("h-11 min-w-11 px-3 rounded-full text-xs font-bold inline-flex items-center justify-center flex-none", selectedMemberId==="all" ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "text-[var(--muted)]")}>Everyone</button>
            {members.map(m => <button key={m.id} onClick={() => setSelectedMemberId(m.id)} aria-pressed={selectedMemberId===m.id} title={m.name} aria-label={`Show ${m.name}`} className={cn("h-11 min-w-11 px-2 rounded-full text-xs font-bold inline-flex items-center justify-center flex-none", selectedMemberId===m.id ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "")} style={selectedMemberId!==m.id ? {color:m.color} : undefined}>{m.initials}</button>)}
          </div>
          <Button variant="primary" onPress={() => openModal({ type: "event", defaultDate: todayStr })}><Plus size={16}/> Add event</Button>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative basis-full sm:basis-auto sm:flex-1 min-w-0 sm:min-w-[220px] max-w-md"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"/><input aria-label="Search household" className="input !pl-10 !pr-11 w-full" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search chores, bills, recipes, trips…"/>{search && <button type="button" aria-label="Clear search" className="absolute right-1 top-1/2 -translate-y-1/2 h-11 w-11 inline-flex items-center justify-center" onClick={()=>setSearch("")}><X size={15}/></button>}</div>
        <button className="btn btn-secondary btn-sm" onClick={()=>setCustomizing(v=>!v)} aria-expanded={customizing}><Settings2 size={15}/> Customize dashboard</button>
      </div>
      {search.trim() && <SearchResults query={search.trim()}/>}
      {customizing && (
        <div className="card p-5 space-y-2" role="group" aria-label="Dashboard widgets">
          <p className="text-sm font-medium">Choose what shows on Today. Preferences are saved on this device.</p>
          {WIDGETS.map(w => <div key={w.id} className="flex items-center justify-between gap-3 py-1.5"><span className="text-sm">{w.label}</span><span className="flex items-center gap-2"><button className="btn btn-ghost btn-sm !px-2" onClick={()=>moveWidget(w.id,-1)} aria-label={`Move ${w.label} up`}>↑</button><button className="btn btn-ghost btn-sm !px-2" onClick={()=>moveWidget(w.id,1)} aria-label={`Move ${w.label} down`}>↓</button><button role="switch" aria-checked={visible.has(w.id)} aria-label={`Show ${w.label}`} onClick={()=>toggleWidget(w.id)} className={cn("px-3 py-1.5 rounded-full text-xs font-semibold border", visible.has(w.id)?"bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]":"bg-white/60 dark:bg-white/10 border-[var(--line)]")}>{visible.has(w.id)?"Shown":"Hidden"}</button></span></div>)}
        </div>
      )}

      {order.filter(id=>visible.has(id)).map(id => <div key={id}>{sections[id]?.()}</div>)}

      <div className="card p-6 bg-gradient-to-br from-[#F6ECE4] to-[#EDE7F6] dark:from-[#2A2320] dark:to-[#2A2D3A] border-white/60 dark:border-white/10">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-2xl bg-white/80 flex items-center justify-center flex-none"><Sparkles size={18}/></div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-lg display-serif">Ask your household assistant</h3>
            <p className="mt-1 text-sm text-[var(--muted)]">Try a natural command — it creates real records, locally and free.</p>
            <div className="mt-3 flex flex-wrap gap-2">{["Add milk to shopping", "Log 250 for coffee", "What's due this week?"].map(s => <button key={s} className="px-3 py-1.5 min-h-[44px] inline-flex items-center rounded-full bg-white/70 dark:bg-white/10 border border-[var(--line)] text-xs font-medium" onClick={() => setComposerDraft(s)}>{s}</button>)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SearchResults({ query }: { query: string }) {
  const { openModule, setActiveView } = useAppStore();
  const q = query.toLowerCase();
  const chores = useLiveQuery(() => db.chores.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const shopping = useLiveQuery(() => db.shopping.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const events = useLiveQuery(() => db.events.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const notes = useLiveQuery(() => db.notes.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const recipes = useLiveQuery(() => db.recipes.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const bills = useLiveQuery(() => db.bills.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const txs = useLiveQuery(() => db.transactions.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const trips = useLiveQuery(() => db.trips.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const packages = useLiveQuery(() => db.packages.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const inventory = useLiveQuery(() => db.inventory.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const habits = useLiveQuery(() => db.habits.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const accounts = useLiveQuery(() => db.accounts.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const subs = useLiveQuery(() => db.subscriptions.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const docs = useLiveQuery(() => db.documents.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const maint = useLiveQuery(() => db.maintenance.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const mealPlan = useLiveQuery(() => db.mealPlan.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const tickets = useLiveQuery(() => db.tickets.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const contacts = useLiveQuery(() => db.contacts.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const vehicles = useLiveQuery(() => db.vehicles.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const pets = useLiveQuery(() => db.pets.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const results: { label: string; title: string; sub: string; module: any }[] = [
    ...chores.filter(c=>!c.deletedAt && c.title.toLowerCase().includes(q)).map(c=>({label:"Chore", title:c.title, sub:c.status, module:"chores" as any})),
    ...shopping.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Shopping", title:c.name, sub:c.category, module:"shopping" as any})),
    ...events.filter(c=>!c.deletedAt && c.title.toLowerCase().includes(q)).map(c=>({label:"Event", title:c.title, sub:new Date(c.start).toLocaleDateString(), module:"calendar" as any})),
    ...notes.filter(c=>!c.deletedAt && (c.title.toLowerCase().includes(q) || c.body.toLowerCase().includes(q))).map(c=>({label:"Note", title:c.title, sub:"Note", module:"notes" as any})),
    ...recipes.filter(c=>!c.deletedAt && c.title.toLowerCase().includes(q)).map(c=>({label:"Recipe", title:c.title, sub:c.category??"Recipe", module:"recipes" as any})),
    ...bills.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Bill", title:c.name, sub:c.status, module:"bills" as any})),
    ...txs.filter(c=>!c.deletedAt && c.description.toLowerCase().includes(q)).map(c=>({label:"Transaction", title:c.description, sub:c.category, module:"money" as any})),
    ...trips.filter(c=>!c.deletedAt && (c.name.toLowerCase().includes(q)||c.destination.toLowerCase().includes(q))).map(c=>({label:"Trip", title:c.name, sub:c.destination, module:"trips" as any})),
    ...packages.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Package", title:c.name, sub:c.status, module:"packages" as any})),
    ...inventory.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Inventory", title:c.name, sub:c.category, module:"inventory"})),
    ...habits.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Habit", title:c.name, sub:c.schedule, module:"habits"})),
    ...accounts.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Account", title:c.name, sub:c.type, module:"accounts"})),
    ...subs.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Subscription", title:c.name, sub:c.status, module:"subscriptions"})),
    ...docs.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Document", title:c.name, sub:c.category, module:"documents"})),
    ...maint.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Asset", title:c.name, sub:c.category, module:"maintenance"})),
    ...mealPlan.filter(c=>!c.deletedAt && c.title.toLowerCase().includes(q)).map(c=>({label:"Meal plan", title:c.title, sub:c.slot, module:"meals"})),
    ...tickets.filter(c=>!c.deletedAt && c.title.toLowerCase().includes(q)).map(c=>({label:"Ticket", title:c.title, sub:c.type, module:"tickets"})),
    ...contacts.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Contact", title:c.name, sub:c.kind, module:"contacts"})),
    ...vehicles.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Vehicle", title:c.name, sub:c.plate ?? "Vehicle", module:"vehicles"})),
    ...pets.filter(c=>!c.deletedAt && c.name.toLowerCase().includes(q)).map(c=>({label:"Pet", title:c.name, sub:c.species, module:"pets"})),
    ...packages.filter(c=>!c.deletedAt && (c.trackingNumber??"").toLowerCase().includes(q)).map(c=>({label:"Package tracking", title:c.name, sub:c.trackingNumber??"", module:"packages"})),
    ...recipes.filter(c=>!c.deletedAt && c.ingredients.some(i=>i.name.toLowerCase().includes(q))).map(c=>({label:"Recipe ingredient", title:c.title, sub:"Ingredient match", module:"recipes" as any})),
  ].slice(0, 12);
  return (
    <div className="card p-4 sm:p-5 min-w-0" role="region" aria-label={`Search results for ${query}`}>
      <h3 className="font-semibold text-sm">Results for “{query}”</h3>
      {results.length===0 ? <p className="text-sm text-[var(--muted)] mt-2">No matches anywhere in the household.</p> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">{results.map((r,i)=><button key={i} onClick={()=>{ if(r.module==="calendar") setActiveView("calendar"); else openModule(r.module); }} className="text-left rounded-2xl border border-[var(--line)] px-4 py-3 hover:shadow-float transition-shadow"><span className="block text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">{r.label}</span><span className="block font-medium truncate">{r.title}</span><span className="block text-xs text-[var(--muted)] truncate">{r.sub}</span></button>)}</div>)}
    </div>
  );
}
