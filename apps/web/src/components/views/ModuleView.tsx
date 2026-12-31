"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveHouseholdIdSync } from "@/lib/db";
import { useAppStore, type ModuleId } from "@/store/useAppStore";
import { formatMoneyMinor, monthKey } from "@household/shared";
import { cn, relativeDay } from "@/lib/utils";
import {
  createChore, toggleChore, deleteChore, createShoppingItem, updateShoppingItem, toggleShoppingItem, deleteShoppingItem,
  createNote, updateNote, deleteNote, createTransaction, updateTransaction, deleteTransaction, createBill, updateBill, markBillPaid, deleteBill,
  upsertBudget, createSavingsPlan, contributeSavings, createTrip, deleteTrip, createTicket, updateTicket, deleteTicket,
  createPackage, updatePackage, deletePackage, createRecipe, updateRecipe, deleteRecipe, updateTrip, listActivity
} from "@/lib/services";
import { Plus, Trash2, CheckCircle2, Circle, Search, ChevronRight, TrendingUp, PiggyBank, Plane, Ticket as TicketIcon, Package as PackageIcon, StickyNote, ChefHat, Wallet, Receipt, CalendarDays, ShoppingCart, CheckSquare, Activity, ArrowLeft, Pencil } from "lucide-react";
import { Input, TextArea } from "@heroui/react";
import { MODULE_MAP } from "@/lib/modules";
import { InventoryModule, MealsModule, MaintenanceModule, DocumentsModule, SharingModule, ReportsModule } from "./NewModules";
import { HabitsModule, AccountsModule, SubscriptionsModule, UtilitiesModule, ContactsModule, NotificationsModule, VehiclesModule, PetsModule } from "./NewModules2";

export function ModuleView({ module }: { module: ModuleId }) {
  const { setActiveView } = useAppStore();
  const def = MODULE_MAP[module];
  const label = module === "plan" ? "Savings Plans" : def?.label || module;
  const Icon = def?.icon || ChevronRight;
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button className="btn btn-ghost btn-sm !px-2" onClick={() => setActiveView("house")} aria-label="Back to house"><ArrowLeft size={18} /></button>
        <div className="h-11 w-11 rounded-2xl flex items-center justify-center" style={def ? { backgroundColor: def.light.bg, color: def.light.fg } : undefined}><Icon size={20} /></div>
        <div>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight display-serif">{label}</h1>
          <p className="text-sm text-[var(--muted)]">Manage your household {label.toLowerCase()}.</p>
        </div>
      </div>

      {module === "chores" && <ChoresModule />}
      {module === "shopping" && <ShoppingModule />}
      {module === "notes" && <NotesModule />}
      {module === "recipes" && <RecipesModule />}
      {module === "money" && <MoneyModule />}
      {module === "bills" && <BillsModule />}
      {module === "budgets" && <BudgetsModule />}
      {module === "plan" && <SavingsModule />}
      {module === "trips" && <TripsModule />}
      {module === "tickets" && <TicketsModule />}
      {module === "packages" && <PackagesModule />}
      {module === "inventory" && <InventoryModule />}
      {module === "meals" && <MealsModule />}
      {module === "maintenance" && <MaintenanceModule />}
      {module === "documents" && <DocumentsModule />}
      {module === "sharing" && <SharingModule />}
      {module === "reports" && <ReportsModule />}
      {module === "habits" && <HabitsModule />}
      {module === "accounts" && <AccountsModule />}
      {module === "subscriptions" && <SubscriptionsModule />}
      {module === "utilities" && <UtilitiesModule />}
      {module === "contacts" && <ContactsModule />}
      {module === "notifications" && <NotificationsModule />}
      {module === "vehicles" && <VehiclesModule />}
      {module === "pets" && <PetsModule />}
      {module === "activity" && <ActivityModule />}
      {module === "calendar" && <div className="card p-6 text-sm text-[var(--muted)]">Calendar is available from the top navigation. <button className="underline" onClick={() => setActiveView("calendar")}>Go to calendar</button></div>}
      {module === "none" && <div className="card p-8 text-center"><p className="text-[var(--muted)]">No custom tab selected.</p><p className="text-sm text-[var(--muted)] mt-2">Right-click or long-press the custom tab in the navigation to pick one.</p></div>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs font-semibold text-[var(--muted)] mb-1.5">{label}</span>{children}</label>;
}

function Empty({ title, hint }: { title: string; hint: string }) {
  return <div className="py-12 text-center"><p className="font-medium">{title}</p><p className="text-sm text-[var(--muted)] mt-1">{hint}</p></div>;
}

function ChoresModule() {
  const chores = useLiveQuery(() => db.chores.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const members = useLiveQuery(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [title, setTitle] = useState(""); const [dueDate, setDueDate] = useState(""); const [assignee, setAssignee] = useState(""); const [priority, setPriority] = useState<"low"|"medium"|"high">("medium");
  const items = chores.filter(c=>!c.deletedAt).sort((a,b)=>(a.status==="done"?1:0)-(b.status==="done"?1:0) || (a.dueDate||"9999").localeCompare(b.dueDate||"9999"));
  async function add(e: React.FormEvent) { e.preventDefault(); if(!title.trim()) return; await createChore({ title: title.trim(), dueDate: dueDate||null, assigneeIds: assignee?[assignee]:[], priority }); setTitle(""); setDueDate(""); }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Add a chore</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Title"><Input variant="secondary" className="input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Vacuum living room" /></Field>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label="Due date"><Input variant="secondary" className="input" type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} /></Field>
            <Field label="Priority"><select className="input" value={priority} onChange={e=>setPriority(e.target.value as any)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></Field>
          </div>
          <Field label="Assign to"><select className="input" value={assignee} onChange={e=>setAssignee(e.target.value)}><option value="">Anyone</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
          <button className="btn btn-primary w-full" type="submit"><Plus size={16}/> Add chore</button>
        </form>
      </div>
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Chores <span className="text-[var(--muted)] font-normal">({items.filter(i=>i.status!=="done").length} open)</span></h3>
        <div className="divide-y divide-[var(--line)]">
          {items.length===0 && <Empty title="No chores yet" hint="Add a chore to keep the household on track." />}
          {items.map(ch => { const m = members.find(x=>ch.assigneeIds.includes(x.id)); return (
            <div key={ch.id} className="flex items-center gap-3 py-3">
              <button onClick={()=>toggleChore(ch.id)} className={cn("flex-none", ch.status==="done"?"text-green-600":"text-[var(--muted)]")}>{ch.status==="done"?<CheckCircle2 size={22}/>:<Circle size={22}/>}</button>
              <div className="flex-1 min-w-0">
                <p className={cn("text-[15px]", ch.status==="done" && "line-through text-[var(--muted)]")}>{ch.title}</p>
                <p className="text-xs text-[var(--muted)] mt-0.5">{ch.priority} priority {ch.dueDate ? `· due ${relativeDay(ch.dueDate)}` : ""} {ch.recurrence ? `· ${ch.recurrence}` : ""}</p>
              </div>
              {m && <span className="h-7 w-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold" style={{backgroundColor:m.color}}>{m.initials}</span>}
              <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" onClick={()=>deleteChore(ch.id)} aria-label="Delete"><Trash2 size={15}/></button>
            </div>
          );})}
        </div>
      </div>
    </div>
  );
}

function ShoppingModule() {
  const items = useLiveQuery(() => db.shopping.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [category, setCategory] = useState("Groceries"); const [quantity, setQuantity] = useState(""); const [q, setQ] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const filtered = items.filter(i=>!i.deletedAt).filter(i => i.name.toLowerCase().includes(q.toLowerCase()));
  const groups = Array.from(new Set(filtered.map(i=>i.category || "General")));
  function resetForm() { setEditingId(null); setName(""); setCategory("Groceries"); setQuantity(""); }
  function editItem(item: typeof filtered[number]) { setEditingId(item.id); setName(item.name); setCategory(item.category || "General"); setQuantity(item.quantity || ""); }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const data = { name: name.trim(), category, quantity: quantity.trim() || undefined };
    if (editingId) await updateShoppingItem(editingId, data); else await createShoppingItem(data);
    resetForm();
  }
  const active = filtered.filter(i=>!i.bought);
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">{editingId ? "Edit shopping item" : "Add to list"}</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Item"><Input variant="secondary" className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Milk" required /></Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Quantity"><Input variant="secondary" className="input" value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="2" /></Field>
            <Field label="Category"><select className="input" value={category} onChange={e=>setCategory(e.target.value)}>{["Groceries","Produce","Dairy","Bakery","Household","Personal care","Other"].map(c=><option key={c} value={c}>{c}</option>)}</select></Field>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1" type="submit"><Plus size={16}/> {editingId ? "Save changes" : "Add item"}</button>
            {editingId && <button className="btn btn-ghost" type="button" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
        <div className="mt-5 p-4 rounded-2xl bg-[#F7F2EE] border border-[var(--line)]">
          <p className="text-sm font-medium">Shopping summary</p>
          <p className="text-2xl font-semibold mt-2 tabular-nums">{active.length} <span className="text-base font-normal text-[var(--muted)]">items to buy</span></p>
        </div>
      </div>
      <div className="card p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="font-semibold">Shopping list</h3>
          <div className="relative w-48"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" /><Input variant="secondary" className="input !pl-9 !py-2 text-sm" placeholder="Search" value={q} onChange={e=>setQ(e.target.value)} /></div>
        </div>
        {filtered.length===0 && <Empty title="List is empty" hint="Add the next thing the house needs." />}
        {groups.map(g => (
          <div key={g} className="mb-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)] mb-2">{g}</p>
            <div className="divide-y divide-[var(--line)]">
              {filtered.filter(i=> (i.category||"General")===g).map(item => (
                <div key={item.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <button onClick={()=>toggleShoppingItem(item.id)} className={cn("flex-none", item.bought?"text-green-600":"text-[var(--muted)]")} aria-label={item.bought ? "Mark as not bought" : "Mark as bought"}>{item.bought?<CheckCircle2 size={20}/>:<Circle size={20}/>}</button>
                  <span className={cn("flex-1 min-w-0", item.bought && "line-through text-[var(--muted)]")}>{item.name} {item.quantity && <span className="text-[var(--muted)]">· {item.quantity}{item.unit? " " + item.unit : ""}</span>}</span>
                  <span className="text-xs text-[var(--muted)]">{item.addedBy ? "by " + item.addedBy : ""}</span>
                  <button className="btn btn-ghost btn-sm !px-2" onClick={()=>editItem(item)} aria-label={"Edit " + item.name} title="Edit item"><Pencil size={15}/></button>
                  <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" onClick={()=>deleteShoppingItem(item.id)} aria-label={"Delete " + item.name}><Trash2 size={15}/></button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
function NotesModule() {
  const notes = useLiveQuery(() => db.notes.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [selected, setSelected] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState(""); const [draftBody, setDraftBody] = useState("");
  const list = notes.filter(n=>!n.deletedAt).sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0) || b.updatedAt.localeCompare(a.updatedAt));
  const selectedNote = list.find(n=>n.id===selected);
  function selectNote(note: typeof list[number]) { setSelected(note.id); setDraftTitle(note.title); setDraftBody(note.body); }
  async function add(e: React.FormEvent){ e.preventDefault(); if(!title.trim()) return; const n = await createNote({ title: title.trim(), body, pinned:false }); setTitle(""); setBody(""); setSelected(n.id); setDraftTitle(n.title); setDraftBody(n.body); }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.8fr_1.2fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">New note</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Title"><Input variant="secondary" className="input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Note title" /></Field>
          <Field label="Body"><TextArea variant="secondary" className="input min-h-[140px]" value={body} onChange={e=>setBody(e.target.value)} placeholder="Write something..." /></Field>
          <button className="btn btn-primary w-full" type="submit"><Plus size={16}/> Save note</button>
        </form>
        <div className="mt-5 divide-y divide-[var(--line)]">
          {list.length===0 && <Empty title="No notes yet" hint="Capture plans, ideas, and reminders." />}
          {list.map(n => (
            <button key={n.id} onClick={()=>selectNote(n)} className={cn("w-full text-left py-3 px-1 hover:bg-black/[0.02] rounded-lg", selected===n.id && "bg-black/[0.03]")}>
              <div className="flex items-center gap-2"><span className="font-medium truncate">{n.pinned?"ðŸ“Œ ":""}{n.title}</span></div>
              <p className="text-xs text-[var(--muted)] mt-1 truncate">{n.body || "Empty note"}</p>
            </button>
          ))}
        </div>
      </div>
      <div className="card p-5 min-h-[320px]">
        {selectedNote ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <Input variant="secondary" className="text-2xl font-semibold bg-transparent outline-none w-full display-serif" value={draftTitle} onChange={e=>setDraftTitle(e.target.value)} onBlur={()=>{ if (draftTitle !== selectedNote.title) void updateNote(selectedNote.id, { title: draftTitle }); }} aria-label="Note title" />
              <div className="flex gap-1">
                <button className="btn btn-ghost btn-sm" onClick={()=>updateNote(selectedNote.id, { pinned: !selectedNote.pinned })}>{selectedNote.pinned?"Unpin":"Pin"}</button>
                <button className="btn btn-ghost btn-sm text-red-600" onClick={()=>{ deleteNote(selectedNote.id); setSelected(null); }}><Trash2 size={15}/></button>
              </div>
            </div>
            <TextArea variant="secondary" className="mt-4 w-full min-h-[320px] bg-transparent outline-none resize-y text-[15px] leading-7 text-[var(--ink)]" value={draftBody} onChange={e=>setDraftBody(e.target.value)} onBlur={()=>{ if (draftBody !== selectedNote.body) void updateNote(selectedNote.id, { body: draftBody }); }} placeholder="Write your note..." aria-label="Note content" />
            <p className="mt-4 text-xs text-[var(--muted)]">Saved locally · synced when available.</p>
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-center text-[var(--muted)]"><div><p className="font-medium text-[var(--ink)]">Select a note</p><p className="text-sm mt-1">Or create a new one to capture what matters.</p></div></div>
        )}
      </div>
    </div>
  );
}

function MoneyModule() {
  const txs = useLiveQuery(() => db.transactions.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const members = useLiveQuery(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const household = useLiveQuery(() => db.households.get(getActiveHouseholdIdSync()), []);
  const { prefs } = useAppStore();
  const currency = household?.currency || "INR"; const locale = prefs.locale || "en-IN";
  const [type, setType] = useState<"expense"|"income"|"transfer">("expense");
  const [amount, setAmount] = useState(""); const [category, setCategory] = useState("Groceries"); const [desc, setDesc] = useState(""); const [date, setDate] = useState(new Date().toISOString().slice(0,10)); const [memberId, setMemberId] = useState("");
  const [q, setQ] = useState(""); const [editingId, setEditingId] = useState<string | null>(null);
  const allTransactions = txs.filter(t=>!t.deletedAt);
  const list = allTransactions.filter(t => (t.description+" "+t.category).toLowerCase().includes(q.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const month = monthKey(new Date());
  const monthTxs = allTransactions.filter(t=>monthKey(t.date)===month);
  const spent = monthTxs.filter(t=>t.type==="expense").reduce((sum,t)=>sum+t.amountMinor,0);
  const income = monthTxs.filter(t=>t.type==="income").reduce((sum,t)=>sum+t.amountMinor,0);
  const mask = (v:string) => prefs.privacyMode ? "••••" : v;
  function resetForm() { setEditingId(null); setType("expense"); setAmount(""); setCategory("Groceries"); setDesc(""); setDate(new Date().toISOString().slice(0,10)); setMemberId(""); }
  function editTransaction(t: typeof list[number]) { setEditingId(t.id); setType(t.type); setAmount(String(t.amountMinor/100)); setCategory(t.category); setDesc(t.description); setDate(t.date); setMemberId(t.memberId || ""); }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const minor = Math.round(Number(amount || "0") * 100);
    if (!Number.isFinite(minor) || minor <= 0 || !desc.trim() || !date) return;
    const existingCurrency = editingId ? txs.find(t=>t.id===editingId)?.currency : undefined;
    const data = { type, amountMinor: minor, currency: existingCurrency || currency, category, description: desc.trim(), date, memberId: memberId || null };
    if (editingId) await updateTransaction(editingId, data); else await createTransaction(data);
    resetForm();
  }
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-5"><p className="text-sm text-[var(--muted)]">Income (this month)</p><p className="mt-2 text-2xl font-semibold tabular-nums">{mask(formatMoneyMinor(income,currency,locale))}</p></div>
        <div className="card p-5"><p className="text-sm text-[var(--muted)]">Spent (this month)</p><p className="mt-2 text-2xl font-semibold tabular-nums">{mask(formatMoneyMinor(spent,currency,locale))}</p></div>
        <div className="card p-5"><p className="text-sm text-[var(--muted)]">Net</p><p className="mt-2 text-2xl font-semibold tabular-nums">{mask(formatMoneyMinor(income-spent,currency,locale))}</p></div>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
        <div className="card p-5">
          <h3 className="font-semibold mb-4">{editingId ? "Edit transaction" : "Log transaction"}</h3>
          <form onSubmit={add} className="space-y-3">
            <div className="flex gap-2">{(["expense","income","transfer"] as const).map(t => <button type="button" key={t} onClick={()=>setType(t)} className={cn("px-4 py-2 rounded-full text-sm font-semibold border", type===t?"bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]":"bg-white/60 border-[var(--line)]")}>{t[0].toUpperCase()+t.slice(1)}</button>)}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Amount"><Input variant="secondary" className="input" type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" required /></Field>
              <Field label="Date"><Input variant="secondary" className="input" type="date" value={date} onChange={e=>setDate(e.target.value)} required /></Field>
            </div>
            <Field label="Category"><select className="input" value={category} onChange={e=>setCategory(e.target.value)}>{["Groceries","Dining","Transport","Bills","Household","Shopping","Health","Entertainment","Subscriptions","Salary","Other"].map(c=><option key={c}>{c}</option>)}</select></Field>
            <Field label="Description"><Input variant="secondary" className="input" value={desc} onChange={e=>setDesc(e.target.value)} placeholder="What was this for?" required /></Field>
            <Field label="Member"><select className="input" value={memberId} onChange={e=>setMemberId(e.target.value)}><option value="">Household</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
            <div className="flex gap-2">
              <button className="btn btn-primary flex-1" type="submit"><Plus size={16}/> {editingId ? "Save changes" : "Save transaction"}</button>
              {editingId && <button className="btn btn-ghost" type="button" onClick={resetForm}>Cancel</button>}
            </div>
          </form>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-semibold">Transactions</h3>
            <div className="relative w-48"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" /><Input variant="secondary" className="input !pl-9 !py-2 text-sm" placeholder="Search" value={q} onChange={e=>setQ(e.target.value)} /></div>
          </div>
          <div className="divide-y divide-[var(--line)] max-h-[520px] overflow-auto">
            {list.length===0 && <Empty title="No transactions yet" hint="Log an expense or income to start tracking." />}
            {list.map(t => (
              <div key={t.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 py-3">
                <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center text-sm shrink-0", t.type==="income"?"bg-green-50 text-green-700":"bg-[#F7F2EE] text-[#6b5f58]")}>{t.type==="income"?"+":"−"}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{t.description}</p>
                  <p className="text-xs text-[var(--muted)]">{t.category} · {relativeDay(t.date)} {t.memberId ? "· " + (members.find(m=>m.id===t.memberId)?.name||"") : ""}</p>
                </div>
                <p className={cn("font-semibold tabular-nums", t.type==="income"?"text-green-700":"text-[var(--ink)]")}>{t.type==="income"?"+":"-"}{mask(formatMoneyMinor(t.amountMinor,t.currency,locale))}</p>
                <div className="flex items-center gap-1">
                  <button className="btn btn-ghost btn-sm !px-2" onClick={()=>editTransaction(t)} aria-label={"Edit " + t.description} title="Edit transaction"><Pencil size={15}/></button>
                  <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" onClick={()=>deleteTransaction(t.id)} aria-label={"Delete " + t.description}><Trash2 size={15}/></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
function BillsModule() {
  const bills = useLiveQuery(() => db.bills.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const members = useLiveQuery(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const household = useLiveQuery(() => db.households.get(getActiveHouseholdIdSync()), []);
  const { prefs } = useAppStore();
  const currency = household?.currency || "INR"; const locale = prefs.locale || "en-IN";
  const [name, setName] = useState(""); const [amount, setAmount] = useState(""); const [dueDate, setDueDate] = useState(""); const [provider, setProvider] = useState(""); const [assigneeId, setAssigneeId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const list = bills.filter(b=>!b.deletedAt).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  const mask = (v:string) => prefs.privacyMode ? "••••" : v;
  function resetForm() { setEditingId(null); setName(""); setAmount(""); setDueDate(""); setProvider(""); setAssigneeId(""); }
  function editBill(b: typeof list[number]) {
    setEditingId(b.id); setName(b.name); setAmount(String(b.amountMinor / 100)); setDueDate(b.dueDate);
    setProvider(b.provider || ""); setAssigneeId(b.assigneeId || "");
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const minor = Math.round(Number(amount) * 100);
    if (!name.trim() || !Number.isFinite(minor) || minor <= 0 || !dueDate) return;
    const data = { name: name.trim(), amountMinor: minor, currency, dueDate, provider: provider.trim() || undefined, assigneeId: assigneeId || undefined };
    if (editingId) await updateBill(editingId, data); else await createBill(data);
    resetForm();
  }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">{editingId ? "Edit bill" : "Add bill"}</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Bill name"><Input variant="secondary" className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Electricity" required /></Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Amount"><Input variant="secondary" className="input" type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" required /></Field>
            <Field label="Due date"><Input variant="secondary" className="input" type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} required /></Field>
          </div>
          <Field label="Provider"><Input variant="secondary" className="input" value={provider} onChange={e=>setProvider(e.target.value)} placeholder="Optional" /></Field>
          <Field label="Assign to"><select className="input" value={assigneeId} onChange={e=>setAssigneeId(e.target.value)}><option value="">Anyone</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1" type="submit"><Plus size={16}/> {editingId ? "Save changes" : "Add bill"}</button>
            {editingId && <button className="btn btn-ghost" type="button" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
      </div>
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Bills</h3>
        <div className="divide-y divide-[var(--line)]">
          {list.length===0 && <Empty title="No bills yet" hint="Add a bill to track due dates and payments." />}
          {list.map(b => (
            <div key={b.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 py-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium truncate">{b.name}</p>
                  <span className={cn("badge", b.status==="paid"?"text-green-700 border-green-200 bg-green-50": b.status==="overdue"?"text-red-700 border-red-200 bg-red-50": b.status==="due"?"text-amber-700 border-amber-200 bg-amber-50":"")}>{b.status}</span>
                </div>
                <p className="text-xs text-[var(--muted)] mt-0.5">{b.provider ? `${b.provider} · ` : ""}Due {relativeDay(b.dueDate)} {b.assigneeId ? `· ${members.find(m=>m.id===b.assigneeId)?.name||""}`:""}</p>
              </div>
              <p className="font-semibold tabular-nums">{mask(formatMoneyMinor(b.amountMinor,b.currency,locale))}</p>
              <div className="flex items-center gap-1">
                <button className="btn btn-ghost btn-sm !px-2" onClick={()=>editBill(b)} aria-label={`Edit ${b.name}`} title="Edit bill"><Pencil size={15}/></button>
                {b.status!=="paid" && <button className="btn btn-secondary btn-sm" onClick={()=>markBillPaid(b.id)}>Mark paid</button>}
                <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" onClick={()=>deleteBill(b.id)} aria-label={`Delete ${b.name}`}><Trash2 size={15}/></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function BudgetsModule() {
  const budgets = useLiveQuery(() => db.budgets.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const household = useLiveQuery(() => db.households.get(getActiveHouseholdIdSync()), []);
  const { prefs } = useAppStore();
  const currency = household?.currency || "INR"; const locale = prefs.locale || "en-IN";
  const month = monthKey(new Date());
  const [category, setCategory] = useState("Groceries"); const [limit, setLimit] = useState("");
  const list = budgets.filter(b=>!b.deletedAt && b.month===month);
  const mask = (v:string) => prefs.privacyMode ? "••••" : v;
  async function add(e: React.FormEvent){ e.preventDefault(); const minor = Math.round(parseFloat(limit||"0")*100); if(!minor) return; await upsertBudget({ category, month, limitMinor: minor, currency }); setLimit(""); }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Set budget ({month})</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Category"><select className="input" value={category} onChange={e=>setCategory(e.target.value)}>{["Groceries","Dining","Transport","Bills","Household","Shopping","Health","Entertainment","Subscriptions","Other"].map(c=><option key={c}>{c}</option>)}</select></Field>
          <Field label="Monthly limit"><Input variant="secondary" className="input" type="number" min="0" step="0.01" value={limit} onChange={e=>setLimit(e.target.value)} placeholder="0.00" /></Field>
          <button className="btn btn-primary w-full" type="submit"><Plus size={16}/> Save budget</button>
        </form>
        <p className="mt-4 text-xs text-[var(--muted)]">Budgets track spending against category limits for the current month.</p>
      </div>
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Budgets this month</h3>
        <div className="space-y-4">
          {list.length===0 && <Empty title="No budgets yet" hint="Set a monthly limit for a category." />}
          {list.map(b => {
            const pct = b.limitMinor > 0 ? Math.min(100, Math.round((b.spentMinor / b.limitMinor) * 100)) : 0;
            const over = b.spentMinor > b.limitMinor;
            return (
              <div key={b.id} className="p-4 rounded-2xl border border-[var(--line)] bg-white/40">
                <div className="flex items-center justify-between gap-3">
                  <div><p className="font-medium">{b.category}</p><p className="text-xs text-[var(--muted)]">{mask(formatMoneyMinor(b.spentMinor,currency,locale))} of {mask(formatMoneyMinor(b.limitMinor,currency,locale))}</p></div>
                  <span className={cn("badge", over ? "text-red-700 border-red-200 bg-red-50" : pct > 80 ? "text-amber-700 border-amber-200 bg-amber-50" : "text-green-700 border-green-200 bg-green-50")}>{over ? "Over" : `${pct}%`}</span>
                </div>
                <div className="mt-3 h-2 rounded-full bg-black/5 overflow-hidden"><div className={cn("h-full rounded-full", over?"bg-red-400":pct>80?"bg-amber-400":"bg-[#7BA889]")} style={{width:`${pct}%`}} /></div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SavingsModule() {
  const plans = useLiveQuery(() => db.savings.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const household = useLiveQuery(() => db.households.get(getActiveHouseholdIdSync()), []);
  const { prefs } = useAppStore();
  const currency = household?.currency || "INR"; const locale = prefs.locale || "en-IN";
  const [name, setName] = useState(""); const [target, setTarget] = useState(""); const [deadline, setDeadline] = useState("");
  const [contribId, setContribId] = useState<string | null>(null); const [contribAmount, setContribAmount] = useState("");
  const list = plans.filter(p=>!p.deletedAt);
  const mask = (v:string) => prefs.privacyMode ? "••••" : v;
  async function add(e: React.FormEvent){ e.preventDefault(); const minor = Math.round(parseFloat(target||"0")*100); if(!name.trim()||!minor) return; await createSavingsPlan({ name:name.trim(), targetMinor: minor, currency, deadline: deadline||null }); setName(""); setTarget(""); setDeadline(""); }
  async function addContrib(planId: string){ const minor = Math.round(parseFloat(contribAmount||"0")*100); if(!minor) return; await contributeSavings(planId, minor); setContribAmount(""); setContribId(null); }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Create savings goal</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Goal name"><Input variant="secondary" className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Emergency fund" /></Field>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Field label="Target amount"><Input variant="secondary" className="input" type="number" min="0" step="0.01" value={target} onChange={e=>setTarget(e.target.value)} placeholder="0.00" /></Field>
            <Field label="Deadline (optional)"><Input variant="secondary" className="input" type="date" value={deadline} onChange={e=>setDeadline(e.target.value)} /></Field>
          </div>
          <button className="btn btn-primary w-full" type="submit"><Plus size={16}/> Create goal</button>
        </form>
      </div>
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Savings plans</h3>
        <div className="space-y-4">
          {list.length===0 && <Empty title="No savings plans" hint="Create a goal and track contributions together." />}
          {list.map(p => {
            const pct = p.targetMinor>0 ? Math.min(100, Math.round((p.currentMinor/p.targetMinor)*100)) : 0;
            return (
              <div key={p.id} className="p-4 rounded-2xl border border-[var(--line)] bg-white/40">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="font-medium">{p.name}</p><p className="text-xs text-[var(--muted)]">{mask(formatMoneyMinor(p.currentMinor,currency,locale))} of {mask(formatMoneyMinor(p.targetMinor,currency,locale))} {p.deadline?`· by ${relativeDay(p.deadline)}`:""}</p></div>
                  <span className="text-sm font-semibold tabular-nums">{pct}%</span>
                </div>
                <div className="mt-3 h-2 rounded-full bg-black/5 overflow-hidden"><div className="h-full rounded-full bg-[#8FB7D8]" style={{width:`${pct}%`}} /></div>
                <div className="mt-3 flex items-center gap-2">
                  {contribId === p.id ? (
                    <>
                      <Input variant="secondary" className="input !py-2 text-sm" type="number" min="0" step="0.01" placeholder="Amount" value={contribAmount} onChange={e=>setContribAmount(e.target.value)} />
                      <button className="btn btn-primary btn-sm" onClick={()=>addContrib(p.id)}>Add</button>
                      <button className="btn btn-ghost btn-sm" onClick={()=>setContribId(null)}>Cancel</button>
                    </>
                  ) : (
                    <button className="btn btn-secondary btn-sm" onClick={()=>setContribId(p.id)}>+ Contribute</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TripsModule() {
  const trips = useLiveQuery(() => db.trips.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [destination, setDestination] = useState(""); const [startDate, setStartDate] = useState(""); const [endDate, setEndDate] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const list = trips.filter(t=>!t.deletedAt).sort((a,b)=>a.startDate.localeCompare(b.startDate));
  function resetForm() { setEditingId(null); setName(""); setDestination(""); setStartDate(""); setEndDate(""); }
  function editTrip(t: typeof list[number]) { setEditingId(t.id); setName(t.name); setDestination(t.destination); setStartDate(t.startDate); setEndDate(t.endDate); }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !destination.trim() || !startDate || !endDate || endDate < startDate) return;
    const data = { name: name.trim(), destination: destination.trim(), startDate, endDate };
    if (editingId) await updateTrip(editingId, data); else await createTrip({ ...data, travelerIds: [], notes: "", itinerary: [] });
    resetForm();
  }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">{editingId ? "Edit trip" : "Plan a trip"}</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Trip name"><Input variant="secondary" className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Goa Weekend" required /></Field>
          <Field label="Destination"><Input variant="secondary" className="input" value={destination} onChange={e=>setDestination(e.target.value)} placeholder="City, Country" required /></Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Start"><Input variant="secondary" className="input" type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} required /></Field>
            <Field label="End"><Input variant="secondary" className="input" type="date" min={startDate || undefined} value={endDate} onChange={e=>setEndDate(e.target.value)} required /></Field>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1" type="submit"><Plus size={16}/> {editingId ? "Save changes" : "Create trip"}</button>
            {editingId && <button className="btn btn-ghost" type="button" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
      </div>
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Trips</h3>
        <div className="space-y-3">
          {list.length===0 && <Empty title="No trips yet" hint="Plan your next getaway and keep details in one place." />}
          {list.map(t => {
            const days = Math.ceil((new Date(t.startDate+"T00:00:00").getTime() - new Date(new Date().toDateString()).getTime())/86400000);
            return (
              <div key={t.id} className="p-4 rounded-2xl border border-[var(--line)] bg-white/40 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t.name}</p>
                  <p className="text-sm text-[var(--muted)]">{t.destination}</p>
                  <p className="text-xs text-[var(--muted)] mt-1">{relativeDay(t.startDate)} → {relativeDay(t.endDate)} {days>=0 ? "· in " + days + " days" : ""}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button className="btn btn-ghost btn-sm !px-2" onClick={()=>editTrip(t)} aria-label={"Edit " + t.name} title="Edit trip"><Pencil size={15}/></button>
                  <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" onClick={()=>deleteTrip(t.id)} aria-label={"Delete " + t.name}><Trash2 size={15}/></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
function TicketsModule() {
  const tickets = useLiveQuery(() => db.tickets.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [title, setTitle] = useState(""); const [type, setType] = useState<"flight"|"train"|"bus"|"event"|"other">("flight"); const [reference, setReference] = useState(""); const [dateTime, setDateTime] = useState(""); const [location, setLocation] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const list = tickets.filter(t=>!t.deletedAt).sort((a,b)=>(a.dateTime||"").localeCompare(b.dateTime||""));
  function resetForm() { setEditingId(null); setTitle(""); setType("flight"); setReference(""); setDateTime(""); setLocation(""); }
  function editTicket(t: typeof list[number]) { setEditingId(t.id); setTitle(t.title); setType(t.type); setReference(t.reference || ""); setDateTime(t.dateTime || ""); setLocation(t.location || ""); }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const data = { title: title.trim(), type, reference: reference.trim() || undefined, dateTime: dateTime || undefined, location: location.trim() || undefined };
    if (editingId) await updateTicket(editingId, data); else await createTicket({ ...data, details: "" });
    resetForm();
  }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">{editingId ? "Edit ticket" : "Save ticket"}</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Title"><Input variant="secondary" className="input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Mumbai → Goa" required /></Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Type"><select className="input" value={type} onChange={e=>setType(e.target.value as typeof type)}>{["flight","train","bus","event","other"].map(t=><option key={t} value={t}>{t}</option>)}</select></Field>
            <Field label="Reference"><Input variant="secondary" className="input" value={reference} onChange={e=>setReference(e.target.value)} placeholder="PNR / booking ref" /></Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Date & time"><Input variant="secondary" className="input" type="datetime-local" value={dateTime} onChange={e=>setDateTime(e.target.value)} /></Field>
            <Field label="Location"><Input variant="secondary" className="input" value={location} onChange={e=>setLocation(e.target.value)} placeholder="Station / venue" /></Field>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1" type="submit"><Plus size={16}/> {editingId ? "Save changes" : "Save ticket"}</button>
            {editingId && <button className="btn btn-ghost" type="button" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
      </div>
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Ticket vault</h3>
        <div className="space-y-3">
          {list.length===0 && <Empty title="No tickets saved" hint="Keep travel and event tickets handy for the whole household." />}
          {list.map(t => (
            <div key={t.id} className="p-4 rounded-2xl border border-[var(--line)] bg-white/40 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap"><span className="badge uppercase">{t.type}</span><p className="font-medium">{t.title}</p></div>
                <p className="text-sm text-[var(--muted)] mt-1">{t.reference ? "Ref: " + t.reference : "No reference"} {t.location ? "· " + t.location : ""}</p>
                {t.dateTime && <p className="text-xs text-[var(--muted)] mt-1">{new Date(t.dateTime).toLocaleString()}</p>}
              </div>
              <div className="flex items-center gap-1">
                <button className="btn btn-ghost btn-sm !px-2" onClick={()=>editTicket(t)} aria-label={"Edit " + t.title} title="Edit ticket"><Pencil size={15}/></button>
                <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" onClick={()=>deleteTicket(t.id)} aria-label={"Delete " + t.title}><Trash2 size={15}/></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function PackagesModule() {
  const pkgs = useLiveQuery(() => db.packages.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [carrier, setCarrier] = useState(""); const [trackingNumber, setTrackingNumber] = useState(""); const [eta, setEta] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const list = pkgs.filter(p=>!p.deletedAt).sort((a,b)=>(a.eta||"9999").localeCompare(b.eta||"9999"));
  function resetForm() { setEditingId(null); setName(""); setCarrier(""); setTrackingNumber(""); setEta(""); }
  function editPackage(p: typeof list[number]) { setEditingId(p.id); setName(p.name); setCarrier(p.carrier || ""); setTrackingNumber(p.trackingNumber || ""); setEta(p.eta || ""); }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const data = { name: name.trim(), carrier: carrier.trim() || undefined, trackingNumber: trackingNumber.trim() || undefined, eta: eta || null };
    if (editingId) await updatePackage(editingId, data);
    else await createPackage({ ...data, status: "ordered", trackingHistory: [{status:"Ordered", at:new Date().toISOString()}], notes: "" });
    resetForm();
  }
  async function advance(p: typeof list[number]) {
    const order = ["ordered","shipped","in_transit","out_for_delivery","delivered"] as const;
    const currentStatus = p.status === "delayed" ? "in_transit" : p.status;
    const idx = Math.max(0, order.indexOf(currentStatus as typeof order[number]));
    const next = order[Math.min(order.length-1, idx+1)];
    await updatePackage(p.id, { status: next, trackingHistory: [...(p.trackingHistory||[]), { status: next.replace(/_/g," "), at: new Date().toISOString() }] });
  }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">{editingId ? "Edit package" : "Track a package"}</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Package name"><Input variant="secondary" className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. New kitchen handles" required /></Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Carrier"><Input variant="secondary" className="input" value={carrier} onChange={e=>setCarrier(e.target.value)} placeholder="BlueDart, DHL..." /></Field>
            <Field label="Tracking number"><Input variant="secondary" className="input" value={trackingNumber} onChange={e=>setTrackingNumber(e.target.value)} placeholder="Optional" /></Field>
          </div>
          <Field label="ETA"><Input variant="secondary" className="input" type="date" value={eta} onChange={e=>setEta(e.target.value)} /></Field>
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1" type="submit"><Plus size={16}/> {editingId ? "Save changes" : "Add package"}</button>
            {editingId && <button className="btn btn-ghost" type="button" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
        <p className="mt-4 text-xs text-[var(--muted)]">Carrier API integrations are adapter-based. Manual tracking works now; live carrier status can be connected when credentials are configured.</p>
      </div>
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Packages</h3>
        <div className="space-y-3">
          {list.length===0 && <Empty title="No packages" hint="Track deliveries so everyone knows what’s arriving." />}
          {list.map(p => (
            <div key={p.id} className="p-4 rounded-2xl border border-[var(--line)] bg-white/40">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sm text-[var(--muted)]">{p.carrier || "Carrier"} {p.trackingNumber ? "· " + p.trackingNumber : ""}</p>
                  <p className="text-xs text-[var(--muted)] mt-1">{p.eta ? "ETA " + relativeDay(p.eta) : "No ETA"}</p>
                </div>
                <span className={cn("badge capitalize", p.status==="delivered"?"text-green-700 border-green-200 bg-green-50":"")}>{p.status.replace(/_/g," ")}</span>
              </div>
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                {p.status!=="delivered" && <button className="btn btn-secondary btn-sm" onClick={()=>advance(p)}>Advance status</button>}
                <button className="btn btn-ghost btn-sm !px-2" onClick={()=>editPackage(p)} aria-label={"Edit " + p.name} title="Edit package"><Pencil size={15}/></button>
                <button className="btn btn-ghost btn-sm text-[var(--muted)]" onClick={()=>deletePackage(p.id)} aria-label={"Delete " + p.name}><Trash2 size={15}/></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function RecipesModule() {
  const recipes = useLiveQuery(() => db.recipes.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [title, setTitle] = useState(""); const [ingredients, setIngredients] = useState(""); const [steps, setSteps] = useState(""); const [servings, setServings] = useState("4");
  const [editingId, setEditingId] = useState<string | null>(null);
  const list = recipes.filter(r=>!r.deletedAt).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  function resetForm() { setEditingId(null); setTitle(""); setIngredients(""); setSteps(""); setServings("4"); }
  function editRecipe(r: typeof list[number]) {
    setEditingId(r.id); setTitle(r.title); setServings(String(r.servings || 4));
    setIngredients(r.ingredients.map(ing=>ing.name).join("\n")); setSteps(r.steps.join("\n"));
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const data = {
      title: title.trim(),
      servings: Math.max(1, parseInt(servings || "4", 10) || 4),
      ingredients: ingredients.split("\n").map(value=>value.trim()).filter(Boolean).map(name=>({name})),
      steps: steps.split("\n").map(value=>value.trim()).filter(Boolean),
    };
    if (editingId) await updateRecipe(editingId, data);
    else await createRecipe({ ...data, description: "", category: "Dinner", tags: [], source: "manual" });
    resetForm();
  }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[0.9fr_1.1fr] gap-6">
      <div className="card p-5">
        <h3 className="font-semibold mb-4">{editingId ? "Edit recipe" : "Add recipe"}</h3>
        <form onSubmit={add} className="space-y-3">
          <Field label="Title"><Input variant="secondary" className="input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Recipe name" required /></Field>
          <Field label="Servings"><Input variant="secondary" className="input" type="number" min="1" value={servings} onChange={e=>setServings(e.target.value)} /></Field>
          <Field label="Ingredients (one per line)"><TextArea variant="secondary" className="input min-h-[120px]" value={ingredients} onChange={e=>setIngredients(e.target.value)} placeholder={"Pasta\nTomato puree\nGarlic"} /></Field>
          <Field label="Steps (one per line)"><TextArea variant="secondary" className="input min-h-[120px]" value={steps} onChange={e=>setSteps(e.target.value)} placeholder={"Boil pasta\nMake sauce\nCombine and serve"} /></Field>
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1" type="submit"><Plus size={16}/> {editingId ? "Save changes" : "Save recipe"}</button>
            {editingId && <button className="btn btn-ghost" type="button" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
      </div>
      <div className="card p-5">
        <h3 className="font-semibold mb-4">Recipes</h3>
        <div className="space-y-3">
          {list.length===0 && <Empty title="No recipes yet" hint="Save recipes and turn ingredients into shopping items." />}
          {list.map(r => (
            <details key={r.id} className="p-4 rounded-2xl border border-[var(--line)] bg-white/40 group">
              <summary className="cursor-pointer list-none flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.title}</p>
                  <p className="text-sm text-[var(--muted)]">{r.category || "Recipe"} · {r.servings || 0} servings · {r.ingredients.length} ingredients</p>
                </div>
                <div className="flex items-center gap-1">
                  <button className="btn btn-ghost btn-sm !px-2" onClick={(e)=>{e.preventDefault(); editRecipe(r);}} aria-label={"Edit " + r.title} title="Edit recipe"><Pencil size={15}/></button>
                  <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" onClick={(e)=>{e.preventDefault(); deleteRecipe(r.id);}} aria-label={"Delete " + r.title}><Trash2 size={15}/></button>
                </div>
              </summary>
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="font-semibold mb-2">Ingredients</p>
                  <ul className="space-y-1 text-[var(--muted)]">{r.ingredients.map((ing,i)=><li key={i}>• {ing.quantity?ing.quantity + " ":""}{ing.unit?ing.unit + " ":""}{ing.name}</li>)}</ul>
                </div>
                <div>
                  <p className="font-semibold mb-2">Steps</p>
                  <ol className="space-y-1 text-[var(--muted)] list-decimal list-inside">{r.steps.map((step,i)=><li key={i}>{step}</li>)}</ol>
                </div>
              </div>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
function ActivityModule() {
  const items = useLiveQuery(() => db.activity.where("householdId").equals(getActiveHouseholdIdSync()).reverse().sortBy("createdAt"), []) ?? [];
  return (
    <div className="card p-5">
      <h3 className="font-semibold mb-4">Household activity</h3>
      <div className="divide-y divide-[var(--line)]">
        {items.length===0 && <Empty title="No activity yet" hint="Actions you take around the house will show up here." />}
        {items.slice(0,100).map(a => (
          <div key={a.id} className="py-3 flex items-start gap-3">
            <div className="h-9 w-9 rounded-full bg-[#F3ECE7] flex items-center justify-center text-xs font-bold text-[#6b5f58]">{(a.actorName||"S").slice(0,1)}</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm"><span className="font-medium">{a.actorName || "Someone"}</span> <span className="text-[var(--muted)]">{a.summary}</span></p>
              <p className="text-xs text-[var(--muted)] mt-0.5">{new Date(a.createdAt).toLocaleString()} · {a.entityType}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}


