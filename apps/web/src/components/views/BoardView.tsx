"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveHouseholdIdSync } from "@/lib/db";
import { useAppStore } from "@/store/useAppStore";
import { toggleChore, updateChore, toggleShoppingItem, markBillPaid, createChore } from "@/lib/services";
import { cn } from "@/lib/utils";
import { Plus, GripVertical, WifiOff, RefreshCw } from "lucide-react";
import { Input } from "@heroui/react";

const EMPTY_ROWS: never[] = [];

/** Live Dexie rows with a stable empty fallback, safe to use in hook deps. */
function useLiveRows<T>(querier: () => Promise<T[]>): T[] {
  const rows = useLiveQuery(querier, []);
  return useMemo(() => rows ?? EMPTY_ROWS, [rows]);
}

type ColumnId = "inbox" | "scheduled" | "in_progress" | "waiting" | "done";
const COLUMNS: { id: ColumnId; label: string; hint: string }[] = [
  { id: "inbox", label: "Inbox / Backlog", hint: "New and unplanned" },
  { id: "scheduled", label: "Scheduled", hint: "Planned for later" },
  { id: "in_progress", label: "In Progress", hint: "Being handled now" },
  { id: "waiting", label: "Waiting / Bills Due", hint: "Blocked or due" },
  { id: "done", label: "Done", hint: "Completed" },
];

type Card = { id: string; kind: "chore" | "bill" | "shopping" | "note" | "trip"; title: string; meta: string; assignee?: string; column: ColumnId };

export function BoardView() {
  const { prefs } = useAppStore();
  const members = useLiveRows(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray());
  const chores = useLiveRows(() => db.chores.where("householdId").equals(getActiveHouseholdIdSync()).toArray());
  const bills = useLiveRows(() => db.bills.where("householdId").equals(getActiveHouseholdIdSync()).toArray());
  const shopping = useLiveRows(() => db.shopping.where("householdId").equals(getActiveHouseholdIdSync()).toArray());
  const notes = useLiveRows(() => db.notes.where("householdId").equals(getActiveHouseholdIdSync()).toArray());
  const trips = useLiveRows(() => db.trips.where("householdId").equals(getActiveHouseholdIdSync()).toArray());
  const [drag, setDrag] = useState<Card | null>(null);
  const [quickAdd, setQuickAdd] = useState("");
  const [filter, setFilter] = useState("");

  const cards: Card[] = useMemo(() => {
    const out: Card[] = [];
    for (const c of chores.filter(x=>!x.deletedAt)) {
      const col: ColumnId = c.status === "done" ? "done" : c.status === "in_progress" ? "in_progress" : c.dueDate ? "scheduled" : "inbox";
      out.push({ id: c.id, kind:"chore", title: c.title, meta: c.dueDate ? `Due ${c.dueDate}` : "Chore", assignee: members.find(m=>c.assigneeIds.includes(m.id))?.initials, column: col });
    }
    for (const b of bills.filter(x=>!x.deletedAt)) {
      const col: ColumnId = b.status === "paid" ? "done" : (b.status === "overdue" || b.status === "due") ? "waiting" : "scheduled";
      out.push({ id: b.id, kind:"bill", title: b.name, meta: `${b.status} · ${b.dueDate}`, assignee: members.find(m=>m.id===b.assigneeId)?.initials, column: col });
    }
    for (const s of shopping.filter(x=>!x.deletedAt)) {
      const col: ColumnId = s.bought ? "done" : "inbox";
      out.push({ id: s.id, kind:"shopping", title: s.name, meta: `Shopping${s.category?` · ${s.category}`:""}`, column: col });
    }
    for (const n of notes.filter(x=>!x.deletedAt).slice(0,6)) {
      out.push({ id: n.id, kind:"note", title: n.title, meta: "Note", column: "inbox" });
    }
    for (const t of trips.filter(x=>!x.deletedAt)) {
      out.push({ id: t.id, kind:"trip", title: t.name, meta: `Trip · ${t.destination}`, column: "scheduled" });
    }
    const q = filter.toLowerCase().trim();
    return q ? out.filter(c => (c.title+" "+c.meta).toLowerCase().includes(q)) : out;
  }, [chores,bills,shopping,notes,trips,members,filter]);

  async function moveCard(card: Card, to: ColumnId) {
    if (card.column === to) return;
    if (card.kind === "chore") {
      if (to === "done") await updateChore(card.id, { status: "done", completedAt: new Date().toISOString() });
      else if (to === "in_progress") await updateChore(card.id, { status: "in_progress", completedAt: null });
      else await updateChore(card.id, { status: "todo", completedAt: null, ...(to === "inbox" ? { dueDate: null } : {}) });
    } else if (card.kind === "shopping") {
      const item = shopping.find(s=>s.id===card.id);
      if (!item) return;
      const shouldBeBought = to === "done";
      if (item.bought !== shouldBeBought) await toggleShoppingItem(card.id);
    } else if (card.kind === "bill") {
      if (to === "done") await markBillPaid(card.id);
      // other moves for bills are not persisted as status (kept simple) - could be extended
    }
    // notes/trips are informational on board in this version
  }

  function canMoveTo(card: Card, target: ColumnId) {
    if (card.kind === "chore") return target === "inbox" || target === "in_progress" || target === "done";
    if (card.kind === "shopping") return target === "inbox" || target === "done";
    if (card.kind === "bill") return target === "done";
    return false;
  }

  async function quickAddCard(e: React.FormEvent) {
    e.preventDefault();
    if (!quickAdd.trim()) return;
    await createChore({ title: quickAdd.trim(), priority: "medium", assigneeIds: [] });
    setQuickAdd("");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[var(--muted)] uppercase tracking-wide">Local-first mode</p>
          <h1 className="mt-2 text-[2rem] leading-[1.05] sm:text-4xl md:text-5xl font-semibold tracking-tight display-serif">Board</h1>
          <p className="mt-2 text-[var(--muted)]">Everything in your household, organized as cards. Works offline and syncs when available.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className={cn("inline-flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium border", typeof navigator !== "undefined" && !navigator.onLine ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-white/60 border-[var(--line)] text-[var(--muted)]")}>
            {typeof navigator !== "undefined" && !navigator.onLine ? <WifiOff size={14}/> : <RefreshCw size={14}/>}
            {typeof navigator !== "undefined" && !navigator.onLine ? "Offline · Local mode" : "Local-first · Sync ready"}
          </div>
          <Input variant="secondary" className="input !w-52 !py-2 text-sm" placeholder="Filter cards..." value={filter} onChange={e=>setFilter(e.target.value)} />
        </div>
      </div>

      <form onSubmit={quickAddCard} className="card p-4 flex gap-3 items-center">
        <Input variant="secondary" className="input flex-1" placeholder="Quick add a task to inbox..." value={quickAdd} onChange={e=>setQuickAdd(e.target.value)} />
        <button className="btn btn-primary" type="submit"><Plus size={16}/> Add</button>
      </form>

      <div className="flex gap-4 items-start overflow-x-auto pb-2 h-scroll h-snap xl:grid xl:grid-cols-5 xl:overflow-visible" role="region" aria-label="Board columns. Swipe sideways to move between columns on small screens.">
        {COLUMNS.map(col => {
          const colCards = cards.filter(c => c.column === col.id);
          return (
            <div key={col.id} className="card p-4 min-h-[260px] w-[82vw] min-w-[82vw] sm:w-[340px] sm:min-w-[340px] xl:w-auto xl:min-w-0 flex-none xl:flex-none bg-[var(--surface)]"
              onDragOver={(e)=>e.preventDefault()}
              onDrop={() => { if (drag && canMoveTo(drag, col.id)) void moveCard(drag, col.id); setDrag(null); }}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <h3 className="font-semibold text-sm">{col.label}</h3>
                <span className="text-xs text-[var(--muted)] tabular-nums bg-black/5 px-2 py-0.5 rounded-full">{colCards.length}</span>
              </div>
              <p className="text-xs text-[var(--muted)] mb-4">{col.hint}</p>
              <div className="space-y-2.5">
                {colCards.map(card => (
                  <div key={`${card.kind}-${card.id}`}
                    draggable={card.kind === "chore" || card.kind === "shopping" || card.kind === "bill"}
                    onDragStart={() => setDrag(card)}
                    onDragEnd={() => setDrag(null)}
                    className={cn("rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 shadow-sm hover:shadow-md transition-shadow", card.kind === "chore" || card.kind === "shopping" || card.kind === "bill" ? "cursor-grab active:cursor-grabbing" : "cursor-default")}
                  >
                    <div className="flex items-start gap-2">
                      <GripVertical size={14} className="text-[var(--muted)] mt-0.5 flex-none" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium leading-snug">{card.title}</p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-xs uppercase tracking-wide text-[var(--muted)] break-words">{card.kind} · {card.meta}</span>
                          {card.assignee && <span className="h-5 w-5 rounded-full bg-[#6E9CF6] text-white text-[8px] font-bold flex items-center justify-center">{card.assignee}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                {colCards.length === 0 && <div className="py-8 text-center text-xs text-[var(--muted)] border border-dashed border-[var(--line)] rounded-2xl">Drop cards here</div>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-[var(--muted)]">Move chores between Inbox, In Progress and Done. Move shopping items between Inbox and Done. Bills can be moved to Done when paid. Notes and trips are reference cards.</p>
    </div>
  );
}



