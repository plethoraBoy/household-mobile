"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, DEFAULT_HOUSEHOLD_ID, getMeta, setMeta, SESSION_KEY } from "@/lib/db";
import { useAppStore, type ModuleId } from "@/store/useAppStore";
import { createEvent, updateEvent, deleteEvent, createChore, createShoppingItem, createNote, createTransaction, createBill, createTrip, createRecipe, updateRecipe, deleteRecipe, savePreferences, getPreferences, resetDemoData } from "@/lib/services";
import { ModuleSelector, MODULES } from "@/lib/modules";
import { exportBackup, importBackup } from "@/lib/backup";
import { simulateSync } from "@/lib/sync";
import { X, Search, ArrowRight } from "lucide-react";
import { Input, TextArea, Modal } from "@heroui/react";
import { cn } from "@/lib/utils";

export function ModalRoot() {
  const { modal, closeModal, prefs, setPrefs } = useAppStore();
  if (modal.type === "none") return null;
  return (
    <Modal isOpen onOpenChange={(isOpen) => { if (!isOpen) closeModal(); }}>
      <Modal.Backdrop variant="blur" isDismissable>
        <Modal.Container placement="center" size="lg" scroll="inside">
          <Modal.Dialog aria-label="Household dialog" className="sheet-scroll relative w-[calc(100vw-1.25rem)] sm:w-full max-w-xl card p-4 sm:p-6 shadow-float max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overscroll-contain bg-[var(--surface-solid)]">
            <Modal.CloseTrigger aria-label="Close" className="absolute top-4 right-4 btn btn-ghost btn-sm !px-2">
              <X size={18} />
            </Modal.CloseTrigger>
            <Modal.Body className="p-0">
              {modal.type === "event" && <EventModal />}
              {modal.type === "chore" && <ChoreModal />}
              {modal.type === "shopping" && <ShoppingModal />}
              {modal.type === "note" && <NoteModal />}
              {modal.type === "transaction" && <TransactionModal />}
              {modal.type === "bill" && <BillModal />}
              {modal.type === "trip" && <TripModal />}
              {modal.type === "settings" && <SettingsModal />}
              {modal.type === "customTab" && <CustomTabModal />}
              {modal.type === "recipe" && <RecipeModal />}
              {modal.type === "aiAction" && <AiActionModal />}
              {modal.type === "search" && <SearchModal />}
              {modal.type === "invite" && <InviteModal />}
              {modal.type === "backup" && <BackupModal />}
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) { return <label htmlFor={htmlFor} className="block text-xs font-semibold text-[var(--muted)] mb-1.5">{children}</label>; }
function friendlyErr(err: unknown): string { const a = err as { issues?: { message?: string; path?: (string|number)[] }[]; message?: string }; if (Array.isArray(a?.issues) && a.issues.length) { const i=a.issues[0]; const m=i.message||"Please check this field"; return i.path?.length?`${i.path[0]}: ${m}`:m; } return String(a?.message || err || "Something went wrong. Please try again."); }
function FormErr({ msg }: { msg?: string }) { if(!msg) return null; return <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{msg}</p>; }
function useFormState() { const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); async function run(fn: () => Promise<void>) { if (busy) return; setErr(""); setBusy(true); try { await fn(); } catch(e) { setErr(friendlyErr(e)); setBusy(false); } } return { err, setErr, busy, setBusy, run }; }

function EventModal() {
  const { modal, closeModal } = useAppStore() as any;
  const members = useLiveQuery(() => db.members.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const existing = useLiveQuery(() => modal.id ? db.events.get(modal.id) : undefined, [modal.id]);
  const [title, setTitle] = useState(""); const [date, setDate] = useState(modal.defaultDate || new Date().toISOString().slice(0,10));
  const [startTime, setStartTime] = useState("09:00"); const [endTime, setEndTime] = useState("10:00");
  const [location, setLocation] = useState(""); const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const { err, busy, run } = useFormState();
  // Dexie LiveQuery resolves asynchronously; hydrate the edit form when its record arrives.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (existing) { setTitle(existing.title); const s=new Date(existing.start); const e=new Date(existing.end); setDate(s.toISOString().slice(0,10)); setStartTime(s.toTimeString().slice(0,5)); setEndTime(e.toTimeString().slice(0,5)); setLocation(existing.location||""); setAssigneeIds(existing.assigneeIds||[]); } }, [existing]);
  async function save(e: React.FormEvent) {
    e.preventDefault(); if(busy) return;
    const start = new Date(`${date}T${startTime}:00`).toISOString();
    const end = new Date(`${date}T${endTime}:00`).toISOString();
    await run(async () => {
      if (existing) await updateEvent(existing.id, { title: title.trim(), start, end, location, assigneeIds });
      else await createEvent({ title: title.trim(), start, end, location, assigneeIds });
      closeModal();
    });
  }
  async function remove() { if (existing) { await deleteEvent(existing.id); closeModal(); } }
  return (
    <form onSubmit={save} className="space-y-4">
      <h2 className="text-2xl font-semibold pr-8 display-serif">{existing?"Edit event":"Add event"}</h2>
      <div><Label htmlFor="event-title">Title</Label><Input id="event-title" variant="secondary" className="input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Event title" autoFocus /></div>
      <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-3">
        <div><Label htmlFor="event-date">Date</Label><Input id="event-date" variant="secondary" className="input" type="date" value={date} onChange={e=>setDate(e.target.value)} /></div>
        <div><Label htmlFor="event-start">Start</Label><Input id="event-start" variant="secondary" className="input" type="time" value={startTime} onChange={e=>setStartTime(e.target.value)} /></div>
        <div><Label htmlFor="event-end">End</Label><Input id="event-end" variant="secondary" className="input" type="time" value={endTime} onChange={e=>setEndTime(e.target.value)} /></div>
      </div>
      <div><Label htmlFor="event-location">Location</Label><Input id="event-location" variant="secondary" className="input" value={location} onChange={e=>setLocation(e.target.value)} placeholder="Optional" /></div>
      <div><Label>Assign to</Label><div className="flex flex-wrap gap-2">{members.map(m => { const sel=assigneeIds.includes(m.id); return <button type="button" key={m.id} onClick={()=>setAssigneeIds(sel?assigneeIds.filter(x=>x!==m.id):[...assigneeIds,m.id])} className={cn("px-3 py-2 rounded-full text-sm border", sel?"bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]":"bg-white/60 border-[var(--line)]")}>{m.name}</button>; })}</div></div>
      <FormErr msg={err} />
      <div className="flex flex-wrap items-center gap-2 pt-2"><button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Saving…":(existing?"Save changes":"Create event")}</button>{existing && <button type="button" className="btn btn-ghost text-red-600" onClick={remove}>Delete</button>}<button type="button" className="btn btn-ghost" onClick={closeModal}>Cancel</button></div>
    </form>
  );
}

function ChoreModal() {
  const { closeModal } = useAppStore();
  const members = useLiveQuery(() => db.members.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const [title, setTitle] = useState(""); const [dueDate, setDueDate] = useState(""); const [assigneeIds, setAssigneeIds] = useState<string[]>([]); const [priority, setPriority] = useState<"low"|"medium"|"high">("medium");
  const { err, busy, run } = useFormState();
  async function save(e: React.FormEvent){ e.preventDefault(); if(busy) return; await run(async()=>{ await createChore({ title:title.trim(), dueDate:dueDate||null, assigneeIds, priority }); closeModal(); }); }
  return (<form onSubmit={save} className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Add chore</h2>
    <div><Label>Title</Label><Input variant="secondary" className="input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="What needs doing?" autoFocus /></div>
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3"><div><Label>Due date</Label><Input variant="secondary" className="input" type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} /></div><div><Label>Priority</Label><select className="input" value={priority} onChange={e=>setPriority(e.target.value as any)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div></div>
    <div><Label>Assign to</Label><div className="flex flex-wrap gap-2">{members.map(m => { const sel=assigneeIds.includes(m.id); return <button type="button" key={m.id} onClick={()=>setAssigneeIds(sel?assigneeIds.filter(x=>x!==m.id):[...assigneeIds,m.id])} className={cn("px-3 py-2 rounded-full text-sm border", sel?"bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]":"bg-white/60 border-[var(--line)]")}>{m.name}</button>; })}</div></div>
    <FormErr msg={err} />
    <div className="flex flex-wrap gap-2 pt-2"><button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Saving…":"Add chore"}</button><button type="button" className="btn btn-ghost" onClick={closeModal}>Cancel</button></div>
  </form>);
}

function ShoppingModal() {
  const { closeModal } = useAppStore();
  const [name, setName] = useState(""); const [category, setCategory] = useState("Groceries"); const [quantity, setQuantity] = useState("");
  const { err, busy, run } = useFormState();
  async function save(e: React.FormEvent){ e.preventDefault(); if(busy) return; await run(async()=>{ await createShoppingItem({ name:name.trim(), category, quantity:quantity||undefined }); closeModal(); }); }
  return (<form onSubmit={save} className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Add shopping item</h2>
    <div><Label>Item</Label><Input variant="secondary" className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Milk" autoFocus /></div>
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3"><div><Label>Quantity</Label><Input variant="secondary" className="input" value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="2" /></div><div><Label>Category</Label><select className="input" value={category} onChange={e=>setCategory(e.target.value)}>{["Groceries","Produce","Dairy","Bakery","Household","Personal care","Other"].map(c=><option key={c}>{c}</option>)}</select></div></div>
    <FormErr msg={err} />
    <div className="flex flex-wrap gap-2 pt-2"><button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Saving…":"Add item"}</button><button type="button" className="btn btn-ghost" onClick={closeModal}>Cancel</button></div>
  </form>);
}

function NoteModal() {
  const { closeModal } = useAppStore();
  const [title, setTitle] = useState(""); const [body, setBody] = useState("");
  const { err, busy, run } = useFormState();
  async function save(e: React.FormEvent){ e.preventDefault(); if(busy) return; await run(async()=>{ await createNote({ title:title.trim(), body, pinned:false }); closeModal(); }); }
  return (<form onSubmit={save} className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">New note</h2>
    <div><Label>Title</Label><Input variant="secondary" className="input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Note title" autoFocus /></div>
    <div><Label>Body</Label><TextArea variant="secondary" className="input min-h-[160px]" value={body} onChange={e=>setBody(e.target.value)} placeholder="Write something..." /></div>
    <FormErr msg={err} />
    <div className="flex flex-wrap gap-2 pt-2"><button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Saving…":"Save note"}</button><button type="button" className="btn btn-ghost" onClick={closeModal}>Cancel</button></div>
  </form>);
}

function TransactionModal() {
  const { closeModal } = useAppStore();
  const household = useLiveQuery(() => db.households.get(DEFAULT_HOUSEHOLD_ID), []);
  const [type, setType] = useState<"expense"|"income">("expense"); const [amount, setAmount] = useState(""); const [category, setCategory] = useState("Groceries"); const [description, setDescription] = useState(""); const [date, setDate] = useState(new Date().toISOString().slice(0,10));
  const { err, busy, run } = useFormState();
  async function save(e: React.FormEvent){ e.preventDefault(); if(busy) return; const minor = Math.round(parseFloat(amount||"0")*100); await run(async()=>{ await createTransaction({ type, amountMinor:minor, currency: household?.currency||"INR", category, description:description.trim(), date }); closeModal(); }); }
  return (<form onSubmit={save} className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Log transaction</h2>
    <div className="flex gap-2">{(["expense","income"] as const).map(t => <button type="button" key={t} onClick={()=>setType(t)} className={cn("px-4 py-2 rounded-full text-sm font-semibold border", type===t?"bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]":"bg-white/60 border-[var(--line)]")}>{t}</button>)}</div>
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3"><div><Label>Amount</Label><Input variant="secondary" className="input" type="number" min="0" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} /></div><div><Label>Date</Label><Input variant="secondary" className="input" type="date" value={date} onChange={e=>setDate(e.target.value)} /></div></div>
    <div><Label>Category</Label><select className="input" value={category} onChange={e=>setCategory(e.target.value)}>{["Groceries","Dining","Transport","Bills","Household","Shopping","Health","Entertainment","Subscriptions","Salary","Other"].map(c=><option key={c}>{c}</option>)}</select></div>
    <div><Label>Description</Label><Input variant="secondary" className="input" value={description} onChange={e=>setDescription(e.target.value)} placeholder="What was this for?" /></div>
    <FormErr msg={err} />
    <div className="flex flex-wrap gap-2 pt-2"><button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Saving…":"Save"}</button><button type="button" className="btn btn-ghost" onClick={closeModal}>Cancel</button></div>
  </form>);
}

function BillModal() {
  const { closeModal } = useAppStore();
  const household = useLiveQuery(() => db.households.get(DEFAULT_HOUSEHOLD_ID), []);
  const [name, setName] = useState(""); const [amount, setAmount] = useState(""); const [dueDate, setDueDate] = useState(""); const [provider, setProvider] = useState("");
  const { err, busy, run } = useFormState();
  async function save(e: React.FormEvent){ e.preventDefault(); if(busy) return; const minor=Math.round(parseFloat(amount||"0")*100); await run(async()=>{ await createBill({ name:name.trim(), amountMinor:minor, currency:household?.currency||"INR", dueDate, provider:provider||undefined }); closeModal(); }); }
  return (<form onSubmit={save} className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Add bill</h2>
    <div><Label>Name</Label><Input variant="secondary" className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Electricity" autoFocus /></div>
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3"><div><Label>Amount</Label><Input variant="secondary" className="input" type="number" min="0" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} /></div><div><Label>Due date</Label><Input variant="secondary" className="input" type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} /></div></div>
    <div><Label>Provider</Label><Input variant="secondary" className="input" value={provider} onChange={e=>setProvider(e.target.value)} placeholder="Optional" /></div>
    <FormErr msg={err} />
    <div className="flex flex-wrap gap-2 pt-2"><button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Saving…":"Add bill"}</button><button type="button" className="btn btn-ghost" onClick={closeModal}>Cancel</button></div>
  </form>);
}

function TripModal() {
  const { closeModal } = useAppStore();
  const [name, setName] = useState(""); const [destination, setDestination] = useState(""); const [startDate, setStartDate] = useState(""); const [endDate, setEndDate] = useState("");
  const { err, busy, run } = useFormState();
  async function save(e: React.FormEvent){ e.preventDefault(); if(busy) return; await run(async()=>{ await createTrip({ name:name.trim(), destination:destination.trim(), startDate, endDate, travelerIds:[], notes:"", itinerary:[] }); closeModal(); }); }
  return (<form onSubmit={save} className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Plan a trip</h2>
    <div><Label>Name</Label><Input variant="secondary" className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="Trip name" autoFocus /></div>
    <div><Label>Destination</Label><Input variant="secondary" className="input" value={destination} onChange={e=>setDestination(e.target.value)} placeholder="Where to?" /></div>
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3"><div><Label>Start</Label><Input variant="secondary" className="input" type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} /></div><div><Label>End</Label><Input variant="secondary" className="input" type="date" value={endDate} onChange={e=>setEndDate(e.target.value)} /></div></div>
    <FormErr msg={err} />
    <div className="flex flex-wrap gap-2 pt-2"><button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Saving…":"Create trip"}</button><button type="button" className="btn btn-ghost" onClick={closeModal}>Cancel</button></div>
  </form>);
}

function CustomTabModal() {
  const { prefs, setPrefs, closeModal, setActiveModule, setActiveView } = useAppStore();
  function pick(id: ModuleId) {
    setPrefs({ customNav: id as any });
    savePreferences({ customNav: id as any });
    setActiveModule(id);
    if (id === "calendar") setActiveView("calendar"); else if (id !== "none") setActiveView("custom");
    closeModal();
  }
  return (<div className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Custom tab</h2>
    <p className="text-sm text-[var(--muted)]">What do you open most? Pick the module that sits with your tabs. You can change this anytime — long-press the tab.</p>
    <ModuleSelector variant="light" value={prefs.customNav as ModuleId} onChange={pick} label="Choose your custom tab" />
  </div>);
}

function RecipeModal() {
  const { modal, closeModal } = useAppStore() as any;
  const existing = useLiveQuery(() => modal.id ? db.recipes.get(modal.id) : undefined, [modal.id]);
  const [title, setTitle] = useState(""); const [ingredients, setIngredients] = useState(""); const [instructions, setInstructions] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (existing) { setTitle(existing.title); setIngredients((existing.ingredients||[]).map(i => typeof i === "string" ? i : [i.quantity, i.unit, i.name].filter(Boolean).join(" ")).join("\n")); setInstructions((existing.steps||[]).join("\n")); } }, [existing]);
  const { err, busy, run } = useFormState();
  async function save(e: React.FormEvent) { e.preventDefault(); if(busy) return; await run(async()=>{ const data = { title: title.trim(), ingredients: ingredients.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(name=>({ name })), steps: instructions.split(/\r?\n/).map(s=>s.trim()).filter(Boolean) }; if (existing) await updateRecipe(existing.id, data); else await createRecipe(data); closeModal(); }); }
  async function remove() { if (existing) { await deleteRecipe(existing.id); closeModal(); } }
  return (<form onSubmit={save} className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">{existing ? "Edit recipe" : "New recipe"}</h2>
    <div><Label>Title</Label><Input variant="secondary" className="input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Tomato pasta" autoFocus /></div>
    <div><Label>Ingredients (one per line)</Label><TextArea variant="secondary" className="input min-h-[120px]" value={ingredients} onChange={e=>setIngredients(e.target.value)} placeholder="Pasta\nTomatoes\nGarlic" /></div>
    <div><Label>Instructions</Label><TextArea variant="secondary" className="input min-h-[160px]" value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Steps…" /></div>
    <FormErr msg={err} />
    <div className="flex flex-wrap items-center gap-2 pt-2"><button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Saving…":(existing ? "Save changes" : "Save recipe")}</button>{existing && <button type="button" className="btn btn-ghost text-red-600" onClick={remove}>Delete</button>}<button type="button" className="btn btn-ghost" onClick={closeModal}>Cancel</button></div>
  </form>);
}

function AiActionModal() {
  const { modal, closeModal, setComposerDraft } = useAppStore() as any;
  const draft = modal.draft;
  const text = typeof draft === "string" ? draft : draft?.text || draft?.title || "";
  return (<div className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Assistant action</h2>
    <p className="text-sm text-[var(--muted)]">Review this before it is saved to your household.</p>
    {text ? <p className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 text-sm whitespace-pre-wrap">{text}</p> : <p className="text-sm text-[var(--muted)]">Nothing to review yet. Open the assistant and describe what you would like to add.</p>}
    <div className="flex flex-wrap gap-2 pt-2"><button className="btn btn-primary" type="button" onClick={() => { if (text) setComposerDraft(text); closeModal(); }}>Open in assistant</button><button className="btn btn-ghost" type="button" onClick={closeModal}>Cancel</button></div>
  </div>);
}

function SettingsModal() {
  const { prefs, setPrefs, closeModal, openModal, setActiveView } = useAppStore();
  const household = useLiveQuery(() => db.households.get(DEFAULT_HOUSEHOLD_ID), []);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const name = nameDraft ?? household?.name ?? "";
  async function saveHousehold() {
    if (!household) return;
    const { updateHousehold } = await import("@/lib/services");
    await updateHousehold(household.id, { name: name.trim() || household.name });
  }
  async function doReset() {
    if (!confirm("Reset the demo household? This clears local demo data and reseeds Maple Street. This does NOT touch any real household you may have created.")) return;
    await resetDemoData();
    window.location.reload();
  }
  async function signOutLocal() {
    await setMeta(SESSION_KEY, { signedIn: false, localMode: true, memberId: "m_you", householdId: DEFAULT_HOUSEHOLD_ID });
    closeModal();
    alert("Signed out of cloud session (local mode remains available). Google sign-in can be configured in .env.");
  }
  return (<div className="space-y-5">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Settings</h2>
    <div className="space-y-3">
      <div><Label>Household name</Label><div className="flex gap-2"><Input variant="secondary" className="input" value={name} onChange={e=>setNameDraft(e.target.value)} /><button className="btn btn-secondary" onClick={saveHousehold}>Save</button></div></div>
      <div className="flex items-center justify-between gap-4 py-2 border-t border-[var(--line)]">
        <div><p className="font-medium text-sm">Theme</p><p className="text-xs text-[var(--muted)]">Light, dark, or follow system.</p></div>
        <select className="input !w-auto" value={prefs.theme} onChange={e=>{ const theme=e.target.value as any; setPrefs({...prefs, theme}); savePreferences({theme}); }}>
          <option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option>
        </select>
      </div>
      <div className="flex items-center justify-between gap-4 py-2 border-t border-[var(--line)]">
        <div><p className="font-medium text-sm">Privacy mode</p><p className="text-xs text-[var(--muted)]">Hide balances and sensitive amounts on screen.</p></div>
        <button className={cn("px-4 py-2 rounded-full text-sm font-semibold border", prefs.privacyMode?"bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]":"bg-white/60 border-[var(--line)]")} onClick={()=>{ const v=!prefs.privacyMode; setPrefs({...prefs, privacyMode:v}); savePreferences({privacyMode:v}); }}>{prefs.privacyMode?"On":"Off"}</button>
      </div>
      <div className="flex items-center justify-between gap-4 py-2 border-t border-[var(--line)]">
        <div><p className="font-medium text-sm">Notifications</p><p className="text-xs text-[var(--muted)]">Reminders for events, chores, and bills.</p></div>
        <button className={cn("px-4 py-2 rounded-full text-sm font-semibold border", prefs.notifications?"bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]":"bg-white/60 border-[var(--line)]")} onClick={()=>{ const v=!prefs.notifications; setPrefs({...prefs, notifications:v}); savePreferences({notifications:v}); }}>{prefs.notifications?"On":"Off"}</button>
      </div>
    </div>
    <div className="border-t border-[var(--line)] pt-4 space-y-3">
      <p className="text-sm font-semibold">Bottom bar</p>
      <p className="text-xs text-[var(--muted)]">Pick what shows in your mobile bottom bar (icons only). “Custom” uses your chosen custom module.</p>
      <div className="flex flex-wrap gap-2">
        {((prefs.bottomNavItems && prefs.bottomNavItems.length ? prefs.bottomNavItems : ["today","calendar","house","custom","more"]) as string[]).map((id, idx, arr) => (
          <span key={`${id}-${idx}`} className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2 py-1 text-xs">
            <span className="font-medium">{id === "today" ? "Today" : id === "house" ? "House" : id === "more" ? "More" : id === "custom" ? `Custom (${(MODULES.find(m=>m.id===(prefs.customNav as any))?.label) || "Pick"})` : (MODULES.find(m=>m.id===(id as any))?.label || id)}</span>
            <button type="button" className="px-1 text-[var(--muted)]" aria-label={`Move ${id} left`} disabled={idx===0} onClick={()=>{ const next=[...arr]; [next[idx-1],next[idx]]=[next[idx],next[idx-1]]; setPrefs({...prefs, bottomNavItems: next as any}); savePreferences({bottomNavItems: next as any}); }}>←</button>
            <button type="button" className="px-1 text-[var(--muted)]" aria-label={`Move ${id} right`} disabled={idx===arr.length-1} onClick={()=>{ const next=[...arr]; [next[idx+1],next[idx]]=[next[idx],next[idx+1]]; setPrefs({...prefs, bottomNavItems: next as any}); savePreferences({bottomNavItems: next as any}); }}>→</button>
            <button type="button" className="px-1 text-red-600" aria-label={`Remove ${id}`} disabled={arr.length<=2} onClick={()=>{ const next=arr.filter((_,i)=>i!==idx); setPrefs({...prefs, bottomNavItems: next as any}); savePreferences({bottomNavItems: next as any}); }}>×</button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <select id="bottom-nav-add" className="input !w-auto" defaultValue="">
          <option value="">Add tab…</option>
          <option value="today">Today</option>
          <option value="calendar">Calendar</option>
          <option value="house">House</option>
          <option value="custom">Custom slot</option>
          <option value="more">More</option>
          {MODULES.filter(m=>m.id!=="none").map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <button className="btn btn-secondary btn-sm" onClick={()=>{
          const sel = document.getElementById("bottom-nav-add") as HTMLSelectElement | null;
          const val = sel?.value; if(!val) return;
          const cur = (prefs.bottomNavItems && prefs.bottomNavItems.length ? prefs.bottomNavItems : ["today","calendar","house","custom","more"]) as string[];
          if (cur.includes(val)) { alert("That tab is already in your bottom bar."); return; }
          if (cur.length >= 6) { alert("You can have up to 6 bottom bar tabs."); return; }
          const next=[...cur, val];
          setPrefs({...prefs, bottomNavItems: next as any}); savePreferences({bottomNavItems: next as any});
          if(sel) sel.value="";
        }}>Add</button>
        <button className="btn btn-ghost btn-sm" onClick={()=>{ const next=["today","calendar","house","custom","more"]; setPrefs({...prefs, bottomNavItems: next as any}); savePreferences({bottomNavItems: next as any}); }}>Reset default</button>
      </div>
      <div>
        <Label>Custom slot module</Label>
        <select className="input !w-auto" value={prefs.customNav} onChange={e=>{ const customNav=e.target.value as any; setPrefs({...prefs, customNav}); savePreferences({customNav}); }}>
          <option value="none">None (pick in app)</option>
          {MODULES.filter(m=>m.id!=="none").map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </div>
    </div>

    <div className="border-t border-[var(--line)] pt-4 space-y-3">
      <p className="text-sm font-semibold">Theme designer</p>
      <p className="text-xs text-[var(--muted)]">Choose an accent color. It applies to buttons, active tabs, and highlights.</p>
      <div className="flex flex-wrap gap-2">
        {["#D97757","#256B3A","#3B82A8","#A34747","#885A2C","#6F7680","#1F6A5A","#7A5EA8"].map(color => (
          <button key={color} type="button" aria-label={`Set accent ${color}`} onClick={()=>{ setPrefs({...prefs, accentColor: color}); savePreferences({accentColor: color}); }} className={cn("h-9 w-9 rounded-full border-2", (prefs.accentColor||"#D97757").toLowerCase()===color.toLowerCase()?"border-[var(--ink)]":"border-transparent")} style={{ backgroundColor: color }} />
        ))}
        <label className="inline-flex items-center gap-2 text-xs text-[var(--muted)] ml-1">
          <span>Custom</span>
          <input type="color" value={prefs.accentColor || "#D97757"} onChange={e=>{ const accentColor=e.target.value; setPrefs({...prefs, accentColor}); savePreferences({accentColor}); }} className="h-9 w-10 rounded border border-[var(--line)] bg-transparent" />
        </label>
      </div>
    </div>

    <div className="border-t border-[var(--line)] pt-4 space-y-2">
      <p className="text-sm font-semibold">Account & data</p>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-secondary btn-sm" onClick={()=>{ closeModal(); openModal({type:"backup"}); }}>Backup & restore</button>
        <button className="btn btn-secondary btn-sm" onClick={()=>{ closeModal(); setActiveView("board"); }}>Open Board mode</button>
        <button className="btn btn-secondary btn-sm" onClick={async()=>{ await simulateSync(DEFAULT_HOUSEHOLD_ID); alert("Sync complete (local-first). Configure NEXT_PUBLIC_API_URL for cloud sync."); }}>Sync now</button>
        <button className="btn btn-secondary btn-sm" onClick={async()=>{ await setMeta("onboarding_completed", false); window.location.reload(); }}>Re-run setup / Edit House</button>
        <button className="btn btn-ghost btn-sm" onClick={signOutLocal}>Sign out / local mode</button>
      </div>
      <p className="text-xs text-[var(--muted)]">Google sign-in is optional. Configure GOOGLE_CLIENT_ID/SECRET in the API env to enable it. The app works fully in local mode.</p>
    </div>
    <div className="border-t border-[var(--line)] pt-4">
      <p className="text-sm font-semibold text-red-700">Danger zone</p>
      <p className="text-xs text-[var(--muted)] mt-1">Reset demo data to the original Maple Street sample. This only affects local demo data.</p>
      <button className="btn btn-ghost btn-sm text-red-600 mt-2" onClick={doReset}>Reset demo data</button>
    </div>
  </div>);
}

function InviteModal() {
  const { closeModal } = useAppStore();
  const [email, setEmail] = useState("");
  return (<div className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Invite a member</h2>
    <p className="text-sm text-[var(--muted)]">Add someone to your household. In local mode, members are stored on this device. When cloud sync is configured, invitations can be sent by email.</p>
    <div><Label>Email address</Label><Input variant="secondary" className="input" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" /></div>
    <div className="flex gap-2"><button className="btn btn-primary" onClick={async()=>{ if(!email.trim()) return; const { addMember } = await import("@/lib/services"); await addMember(DEFAULT_HOUSEHOLD_ID, { name: email.split("@")[0], email: email.trim(), role:"member", color:"#B8A7D8" }); closeModal(); }}>Add member</button><button className="btn btn-ghost" onClick={closeModal}>Cancel</button></div>
    <p className="text-xs text-[var(--muted)]">Note: email delivery requires configured API/SMTP. This adds the member locally now.</p>
  </div>);
}

function BackupModal() {
  const { closeModal } = useAppStore();
  const [passphrase, setPassphrase] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function doExport() {
    if (passphrase.length < 8) { setStatus("Use a passphrase of at least 8 characters."); return; }
    setBusy(true); setStatus("");
    try { await exportBackup(passphrase); setStatus("Backup exported. Keep your passphrase safe — it cannot be recovered."); }
    catch(e:any){ setStatus(`Export failed: ${e?.message||"unknown error"}`); }
    finally { setBusy(false); }
  }
  async function doImport() {
    if (passphrase.length < 8) { setStatus("Enter the passphrase used when the backup was created."); return; }
    const input = document.createElement("input"); input.type="file"; input.accept=".backup,.json";
    input.onchange = async () => {
      const file = input.files?.[0]; if(!file) return;
      setBusy(true); setStatus("");
      try { await importBackup(file, passphrase); setStatus("Backup restored. Reloading..."); setTimeout(()=>window.location.reload(), 800); }
      catch(e:any){ setStatus(`Restore failed: ${e?.message||"unknown error"}`); }
      finally { setBusy(false); }
    };
    input.click();
  }
  return (<div className="space-y-4">
    <h2 className="text-2xl font-semibold pr-8 display-serif">Backup & restore</h2>
    <p className="text-sm text-[var(--muted)]">Export an encrypted local backup of your household data. Backups are encrypted with AES-256-GCM using a key derived from your passphrase (PBKDF2-SHA256). The server never sees plaintext.</p>
    <div><Label>Backup passphrase</Label><Input variant="secondary" className="input" type="password" value={passphrase} onChange={e=>setPassphrase(e.target.value)} placeholder="At least 8 characters" /></div>
    <div className="flex gap-2 flex-wrap">
      <button className="btn btn-primary" onClick={doExport} disabled={busy}>{busy?"Working...":"Export encrypted backup"}</button>
      <button className="btn btn-secondary" onClick={doImport} disabled={busy}>Restore from backup</button>
    </div>
    {status && <p className="text-sm text-[var(--muted)] bg-black/[0.03] p-3 rounded-xl">{status}</p>}
    <p className="text-xs text-[var(--muted)]">Important: if you lose the passphrase, the encrypted backup cannot be recovered. Store it safely.</p>
  </div>);
}



function SearchModal() {
  const { closeModal, openModule } = useAppStore();
  const [q, setQ] = useState("");
  const notes = useLiveQuery(() => db.notes.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const chores = useLiveQuery(() => db.chores.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const shopping = useLiveQuery(() => db.shopping.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const bills = useLiveQuery(() => db.bills.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const txs = useLiveQuery(() => db.transactions.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const recipes = useLiveQuery(() => db.recipes.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const trips = useLiveQuery(() => db.trips.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const docs = useLiveQuery(() => db.documents.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const inventory = useLiveQuery(() => db.inventory.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const contacts = useLiveQuery(() => db.contacts.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) ?? [];
  const term = q.trim().toLowerCase();
  const results = useMemo(() => {
    if (!term) return [] as { kind: string; label: string; module: ModuleId }[];
    const out: { kind: string; label: string; module: ModuleId }[] = [];
    const push = (kind: string, label: string | undefined, module: ModuleId) => { if (label && label.toLowerCase().includes(term)) out.push({ kind, label, module }); };
    notes.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Note", n.title, "notes"));
    chores.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Chore", n.title, "chores"));
    shopping.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Shopping", n.name, "shopping"));
    bills.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Bill", n.name, "bills"));
    txs.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Transaction", n.description || n.category, "money"));
    recipes.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Recipe", n.title, "recipes"));
    trips.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Trip", n.name, "trips"));
    docs.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Document", n.name, "documents"));
    inventory.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Pantry", n.name, "inventory"));
    contacts.filter((n:any)=>!n.deletedAt).forEach((n:any)=>push("Contact", n.name, "contacts"));
    return out.slice(0, 20);
  }, [term, notes, chores, shopping, bills, txs, recipes, trips, docs, inventory, contacts]);
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold pr-8 display-serif">Search</h2>
        <p className="text-sm text-[var(--muted)] mt-1">Find notes, chores, shopping, bills, transactions, recipes, trips, documents, pantry items and contacts.</p>
      </div>
      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
        <Input variant="secondary" className="input !pl-10" value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search anything in your household..." autoFocus aria-label="Global search" />
      </div>
      <div className="space-y-2 max-h-[50vh] overflow-auto pr-1">
        {term && results.length === 0 && <div className="py-8 text-center"><p className="font-medium">No matches found</p><p className="text-sm text-[var(--muted)] mt-1">Try a different name, category, or keyword.</p></div>}
        {!term && <div className="py-6 text-center text-sm text-[var(--muted)]">Type to search across your household.</div>}
        {results.map((r, i) => (
          <button key={i} className="w-full text-left p-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-2)] transition-colors flex items-center justify-between gap-3 min-h-[56px]" onClick={() => { openModule(r.module); closeModal(); }}>
            <span className="min-w-0"><span className="block text-sm font-medium truncate">{r.label}</span><span className="block text-xs text-[var(--muted)] mt-0.5">{r.kind}</span></span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted)]">Open <ArrowRight size={14} /></span>
          </button>
        ))}
      </div>
    </div>
  );
}
