"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, DEFAULT_HOUSEHOLD_ID } from "@/lib/db";
import { useAppStore } from "@/store/useAppStore";
import { toggleChore, toggleShoppingItem, markBillPaid } from "@/lib/services";
import { cn, formatTimeLabel, humanCountdown, isSameDay, parseDateInput, todayKey } from "@/lib/utils";
import { formatMoneyMinor, monthKey } from "@household/shared";
import { Plus, ChevronRight, CheckCircle2, Circle, Clock, MapPin, ShoppingCart, Receipt, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@heroui/react";

export function TodayView() {
  const { selectedMemberId, setSelectedMemberId, openModal, setComposerDraft, prefs } = useAppStore();
  const [now, setNow] = useState(0);
  useEffect(() => {
    const initial = setTimeout(() => setNow(Date.now()), 0);
    const interval = setInterval(() => setNow(Date.now()), 60_000);
    return () => { clearTimeout(initial); clearInterval(interval); };
  }, []);
  const members = useLiveQuery(() => db.members.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const household = useLiveQuery(() => db.households.get(DEFAULT_HOUSEHOLD_ID), []);
  const events = useLiveQuery(() => db.events.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const chores = useLiveQuery(() => db.chores.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const shopping = useLiveQuery(() => db.shopping.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const bills = useLiveQuery(() => db.bills.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const txs = useLiveQuery(() => db.transactions.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];

  const currency = household?.currency || "INR";
  const locale = prefs.locale || "en-IN";
  const today = new Date(now || 0);
  const todayStr = now ? todayKey(today) : "";
  const tomorrowStr = now ? todayKey(new Date(now + 86_400_000)) : "";

  const filteredEvents = events
    .filter(e => !e.deletedAt)
    .filter(e => isSameDay(new Date(e.start), today))
    .filter(e => selectedMemberId === "all" ? true : e.assigneeIds.includes(selectedMemberId))
    .sort((a,b) => a.start.localeCompare(b.start));

  const nextEvent = filteredEvents.find(e => new Date(e.end).getTime() >= now) || filteredEvents[0];

  const todaysChores = chores
    .filter(c => !c.deletedAt)
    .filter(c => c.dueDate === todayStr || (c.status !== "done" && c.dueDate && c.dueDate < todayStr))
    .filter(c => selectedMemberId === "all" ? true : c.assigneeIds.includes(selectedMemberId))
    .sort((a,b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0));

  const tomorrowChores = chores.filter(c => !c.deletedAt && c.dueDate === tomorrowStr && c.status !== "done");

  const activeShopping = shopping.filter(s => !s.deletedAt && !s.bought);
  const latestShopper = activeShopping[activeShopping.length - 1]?.addedBy;

  const thisMonth = monthKey(today);
  const monthTxs = txs.filter(t => !t.deletedAt && monthKey(t.date) === thisMonth);
  const spent = monthTxs.filter(t => t.type === "expense").reduce((s,t)=>s+t.amountMinor,0);
  const income = monthTxs.filter(t => t.type === "income").reduce((s,t)=>s+t.amountMinor,0);
  const paidBills = bills.filter(b => !b.deletedAt && b.status === "paid").reduce((s,b)=>s+b.amountMinor,0);
  const upcomingBills = bills.filter(b => !b.deletedAt && (b.status === "upcoming" || b.status === "due" || b.status === "overdue"));
  const upcomingBillsTotal = upcomingBills.reduce((s,b)=>s+b.amountMinor,0);
  const left = Math.max(0, income - spent - upcomingBillsTotal);
  const totalBudget = income || (spent + upcomingBillsTotal + left) || 1;
  const paidPct = Math.min(100, Math.round(((spent) / totalBudget) * 100));

  const outstandingChores = chores.filter(c => !c.deletedAt && c.status !== "done");
  const nextChore = outstandingChores.sort((a,b)=>(a.dueDate||"9999").localeCompare(b.dueDate||"9999"))[0];

  const nextBill = upcomingBills.sort((a,b)=>a.dueDate.localeCompare(b.dueDate))[0];

  function mask(v: string) { return prefs.privacyMode ? "••••" : v; }

  const memberFilters = [{ id: "all" as const, label: "All" }, ...members.map(m => ({ id: m.id as string, label: m.isYou ? "W" : m.initials, full: m.name, color: m.color }))];

  const greetingName = members.find(m=>m.isYou)?.name?.replace(" (You)","") || "there";
  const hour = today.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[var(--muted)] tracking-wide uppercase">{today.toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric" })}</p>
          <h1 className="mt-2 text-[2rem] leading-[1.05] sm:text-4xl md:text-5xl font-semibold tracking-tight text-[var(--ink)] display-serif">
            {greeting}, {greetingName}.
          </h1>
          <p className="mt-2 text-[var(--muted)]">Here’s what’s happening at {household?.name || "home"} today.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-white/70 border border-[var(--line)] rounded-full p-1 overflow-x-auto no-scrollbar max-w-full">
            {memberFilters.map((m:any) => (
              <button
                key={m.id}
                onClick={() => setSelectedMemberId(m.id)}
                className={cn(
                  "h-9 min-w-9 px-3 rounded-full text-xs font-bold transition-all inline-flex items-center justify-center",
                  selectedMemberId === m.id ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "text-[var(--muted)] hover:bg-black/5"
                )}
                title={m.full || m.label}
                style={selectedMemberId !== m.id && m.color ? { color: m.color } : undefined}
              >
                {m.label}
              </button>
            ))}
          </div>
          <Button variant="primary" onPress={() => openModal({ type: "event", defaultDate: todayStr })}>
            <Plus size={16} /> Add event
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr] gap-6">
        {/* Left column */}
        <div className="space-y-6">
          {/* Upcoming hero */}
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} className="card p-6 md:p-7 relative overflow-hidden bg-[linear-gradient(135deg,#F6ECE4_0%,#F2DFD3_45%,#EDE7F6_100%)] dark:bg-[linear-gradient(135deg,#2A2320_0%,#332A2E_45%,#2A2D3A_100%)]">
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/30 blur-2xl" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#6f625a]">Up next</p>
                {nextEvent ? (
                  <>
                    <div className="mt-3 flex items-baseline gap-3">
                      <span className="text-3xl md:text-4xl font-semibold tabular-nums text-[var(--ink)]">{humanCountdown(nextEvent.start)}</span>
                      <span className="text-sm text-[var(--muted)] tabular-nums">{formatTimeLabel(new Date(nextEvent.start))}</span>
                    </div>
                    <h2 className="mt-3 text-2xl md:text-3xl font-semibold tracking-tight display-serif">{nextEvent.title}</h2>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-[var(--muted)]">
                      {nextEvent.location && <span className="inline-flex items-center gap-1.5"><MapPin size={15} />{nextEvent.location}</span>}
                      <span className="inline-flex items-center gap-1.5"><Clock size={15} />{formatTimeLabel(new Date(nextEvent.start))} – {formatTimeLabel(new Date(nextEvent.end))}</span>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      {nextEvent.assigneeIds.map(id => {
                        const m = members.find(x=>x.id===id);
                        return m ? <span key={id} className="h-8 w-8 rounded-full flex items-center justify-center text-white text-[11px] font-bold border-2 border-white/70" style={{backgroundColor:m.color}} title={m.name}>{m.initials}</span> : null;
                      })}
                      {nextEvent.assigneeIds.length === 0 && <span className="text-xs text-[var(--muted)]">No assignees</span>}
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="mt-4 text-2xl font-semibold display-serif">Nothing scheduled next</h2>
                    <p className="mt-2 text-[var(--muted)]">Enjoy the calm, or add something to the calendar.</p>
                    <button className="btn btn-secondary mt-4" onClick={() => openModal({type:"event", defaultDate: todayStr})}><Plus size={15}/> Create event</button>
                  </>
                )}
              </div>
              {nextEvent && (
                <button className="btn btn-secondary btn-sm" onClick={() => openModal({ type: "event", id: nextEvent.id })}>Edit</button>
              )}
            </div>
          </motion.div>

          {/* Daily checklist */}
          <div className="card p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold">Today’s checklist</h3>
                <p className="text-sm text-[var(--muted)] mt-0.5">Chores, reminders, and bills that need attention.</p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => openModal({type:"chore"})}><Plus size={15}/> Add</button>
            </div>
            <div className="mt-4 divide-y divide-[var(--line)]">
              {todaysChores.length === 0 && upcomingBills.filter(b=>b.status!=="paid").slice(0,1).length === 0 && (
                <div className="py-8 text-center text-sm text-[var(--muted)]">All clear for today. ✨</div>
              )}
              {todaysChores.map((chore) => {
                const m = members.find(x => chore.assigneeIds.includes(x.id));
                return (
                  <label key={chore.id} className="flex items-center gap-3 py-3.5 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={chore.status === "done"}
                      onChange={() => toggleChore(chore.id)}
                      className="sr-only"
                    />
                    <span className={cn("flex-none", chore.status==="done" ? "text-green-600" : "text-[var(--muted)]")}>
                      {chore.status === "done" ? <CheckCircle2 size={22} /> : <Circle size={22} />}
                    </span>
                    <span className={cn("flex-1 text-[15px]", chore.status === "done" && "line-through text-[var(--muted)]")}>{chore.title}</span>
                    {chore.dueTime && <span className="text-xs text-[var(--muted)] tabular-nums">{chore.dueTime}</span>}
                    {m && <span className="h-7 w-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold" style={{backgroundColor:m.color}} title={m.name}>{m.initials}</span>}
                  </label>
                );
              })}
              {upcomingBills.filter(b => b.status === "due" || b.status === "overdue").slice(0,2).map(bill => (
                <div key={bill.id} className="flex items-center gap-3 py-3.5">
                  <span className="text-amber-600"><Receipt size={20} /></span>
                  <span className="flex-1 text-[15px]">{bill.name} <span className="text-[var(--muted)]">· {mask(formatMoneyMinor(bill.amountMinor, bill.currency, locale))}</span></span>
                  <span className={cn("badge", bill.status === "overdue" ? "text-red-700 border-red-200 bg-red-50" : "text-amber-700 border-amber-200 bg-amber-50")}>{bill.status}</span>
                  <button className="btn btn-ghost btn-sm" onClick={() => markBillPaid(bill.id)}>Mark paid</button>
                </div>
              ))}
            </div>
            {tomorrowChores.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[var(--line)]">
                <p className="text-xs font-semibold tracking-wide uppercase text-[var(--muted)]">Tomorrow</p>
                <p className="mt-2 text-sm text-[var(--muted)]">{tomorrowChores.map(c=>c.title).join(" · ")}</p>
              </div>
            )}
          </div>
        </div>

        {/* Right column - bento */}
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Left This Month */}
            <button className="card p-5 text-left hover:shadow-float transition-shadow" onClick={() => useAppStore.getState().openModule("money")}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[var(--muted)]">Left this month</p>
                <ChevronRight size={16} className="text-[var(--muted)]" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight">{mask(formatMoneyMinor(left, currency, locale))}</p>
              <div className="mt-4 h-2 rounded-full bg-black/5 overflow-hidden">
                <div className="h-full rounded-full bg-[#1A1A1D]/70" style={{width: `${paidPct}%`}} />
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-[var(--muted)]">
                <span>Spent {mask(formatMoneyMinor(spent, currency, locale))}</span>
                <span>Upcoming {mask(formatMoneyMinor(upcomingBillsTotal, currency, locale))}</span>
              </div>
            </button>

            {/* Chores */}
            <button className="card p-5 text-left hover:shadow-float transition-shadow" onClick={() => openModal({type:"chore"})}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[var(--muted)]">Chores</p>
                <ChevronRight size={16} className="text-[var(--muted)]" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight">{outstandingChores.length}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">outstanding</p>
              {nextChore && (
                <div className="mt-4 flex items-center gap-2 text-sm">
                  <span className="h-6 w-6 rounded-full flex items-center justify-center text-white text-[9px] font-bold" style={{backgroundColor: members.find(m=>nextChore.assigneeIds.includes(m.id))?.color || "#999"}}>
                    {members.find(m=>nextChore.assigneeIds.includes(m.id))?.initials || "?"}
                  </span>
                  <span className="truncate text-[var(--ink)]">{nextChore.title}</span>
                </div>
              )}
            </button>

            {/* On the list */}
            <button className="card p-5 text-left hover:shadow-float transition-shadow" onClick={() => useAppStore.getState().openModule("shopping")}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[var(--muted)]">On the list</p>
                <ChevronRight size={16} className="text-[var(--muted)]" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight">{activeShopping.length}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">items to buy</p>
              <div className="mt-4 flex items-center gap-2 text-sm text-[var(--muted)]">
                <ShoppingCart size={15} />
                <span className="truncate">{latestShopper ? `Added by ${latestShopper}` : "Nothing yet"}</span>
              </div>
            </button>

            {/* Bills */}
            <button className="card p-5 text-left hover:shadow-float transition-shadow" onClick={() => useAppStore.getState().openModule("bills")}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[var(--muted)]">Bills</p>
                <ChevronRight size={16} className="text-[var(--muted)]" />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight">{upcomingBills.length}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">upcoming</p>
              {nextBill && (
                <div className="mt-4 text-sm">
                  <p className="font-medium text-[var(--ink)] truncate">{nextBill.name}</p>
                  <p className="text-[var(--muted)] tabular-nums">{mask(formatMoneyMinor(nextBill.amountMinor, nextBill.currency, locale))} · {new Date(nextBill.dueDate+"T00:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"})}</p>
                </div>
              )}
            </button>
          </div>

          {/* Quick AI prompt / editorial card */}
          <div className="card p-6 bg-gradient-to-br from-[#F6ECE4] to-[#EDE7F6] dark:from-[#2A2320] dark:to-[#2A2D3A] border-white/60 dark:border-white/10">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-2xl bg-white/80 flex items-center justify-center text-[var(--ink)] shadow-sm">
                <Sparkles size={18} />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-lg display-serif">Ask your household assistant</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">Try a natural command — it will create real records.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["Add milk to shopping", "Log ₹250 for coffee", "What's due this week?"].map(s => (
                    <button key={s} className="px-3 py-1.5 rounded-full bg-white/70 border border-[var(--line)] text-xs font-medium hover:bg-white" onClick={() => setComposerDraft(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Editorial footer strip */}
          <div className="rounded-3xl border border-[var(--line)] bg-white/30 p-5 overflow-hidden relative min-h-[120px]">
            <div className="absolute inset-0 opacity-60" style={{background:"linear-gradient(90deg, rgba(246,236,228,0.9), rgba(237,231,246,0.7))"}} />
            <div className="relative flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#7a6a60]">A calm home</p>
                <p className="mt-2 text-lg font-medium display-serif">Small routines make a happy household.</p>
              </div>
              <div className="flex gap-2 text-2xl opacity-70 select-none" aria-hidden>
                <span>🪴</span><span>☕</span><span>🧺</span><span>🍞</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}





