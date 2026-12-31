"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveHouseholdIdSync } from "@/lib/db";
import { useAppStore } from "@/store/useAppStore";
import { formatMoneyMinor, isLowStock, isExpiringSoon } from "@household/shared";
import { cn } from "@/lib/utils";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@heroui/react";
import {
  createInventoryItem, adjustInventory, deleteInventoryItem, addLowStockToShopping,
  createMealPlanEntry, deleteMealPlanEntry, generateShoppingFromMealPlan,
  createMaintenanceItem, recordService, deleteMaintenanceItem,
  addDocument, deleteDocument,
  createSharedExpense, createSettlement, computeMemberBalances, exportReportCsv,
} from "@/lib/services";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs font-semibold text-[var(--muted)] mb-1.5">{label}</span>{children}</label>;
}
function Empty({ title, hint }: { title: string; hint: string }) {
  return <div className="py-12 text-center"><p className="font-medium">{title}</p><p className="text-sm text-[var(--muted)] mt-1">{hint}</p></div>;
}
function friendlyError(err: unknown): string {
  const anyErr = err as { issues?: { message?: string; path?: (string|number)[] }[]; message?: string };
  if (Array.isArray(anyErr?.issues) && anyErr.issues.length) {
    const i = anyErr.issues[0];
    const msg = i.message || "Please check this field";
    return i.path?.length ? `${i.path[0]}: ${msg}` : msg;
  }
  return String(anyErr?.message || err || "Something went wrong. Please try again.");
}
function ErrMsg({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{msg}</p>;
}
function parseMoneyLocal(input: string): number | null {
  if (String(input).trim().startsWith("-")) return null;
  const n = parseFloat(String(input).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

export function InventoryModule() {
  const items = useLiveQuery(() => db.inventory.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [category, setCategory] = useState("Groceries");
  const [quantity, setQuantity] = useState(""); const [unit, setUnit] = useState("pcs");
  const [minStock, setMinStock] = useState(""); const [location, setLocation] = useState("");
  const [expiryDate, setExpiryDate] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const live = items.filter(i => !i.deletedAt);
  const low = live.filter(i => isLowStock(i.quantity, i.minStock));
  const expiring = live.filter(i => isExpiringSoon(i.expiryDate));
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(""); setNotice("");
    const q = quantity.trim() === "" ? 0 : Number(quantity);
    const ms = minStock.trim() === "" ? 0 : Number(minStock);
    if (!Number.isFinite(q) || q < 0) { setErr("quantity: Quantity cannot be negative"); return; }
    if (!Number.isFinite(ms) || ms < 0) { setErr("minStock: Minimum stock cannot be negative"); return; }
    setBusy(true);
    try {
      await createInventoryItem({ name: name.trim(), category: category.trim() || "Groceries", quantity: q, unit: unit.trim() || "pcs", minStock: ms, location: location.trim() || null, expiryDate: expiryDate || null });
      setName(""); setQuantity(""); setMinStock(""); setLocation(""); setExpiryDate(""); setNotice("Item added to the pantry.");
    } catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">Add pantry item</h3>
        <Field label="Item name"><Input aria-label="Item name" value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Rice" className="input" /></Field>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Category"><Input aria-label="Category" value={category} onChange={e=>setCategory(e.target.value)} className="input" /></Field>
          <Field label="Location"><Input aria-label="Location" value={location} onChange={e=>setLocation(e.target.value)} placeholder="Cupboard 2" className="input" /></Field>
        </div>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-3">
          <Field label="Quantity"><Input aria-label="Quantity" type="number" min="0" step="any" value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="0" className="input" /></Field>
          <Field label="Unit"><Input aria-label="Unit" value={unit} onChange={e=>setUnit(e.target.value)} className="input" /></Field>
          <Field label="Alert below"><Input aria-label="Alert below" type="number" min="0" step="any" value={minStock} onChange={e=>setMinStock(e.target.value)} placeholder="0" className="input" /></Field>
        </div>
        <Field label="Expiry date (optional)"><Input aria-label="Expiry date" type="date" value={expiryDate} onChange={e=>setExpiryDate(e.target.value)} className="input" /></Field>
        <ErrMsg msg={err} />
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy ? "Saving…" : "Add item"}</button>
      </form>
      <div className="card p-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-semibold">Pantry ({live.length})</h3>
          {low.length>0 && <button className="btn btn-secondary btn-sm" onClick={async()=>{ const n=await addLowStockToShopping(); setNotice(n ? `Added ${n} low-stock item(s) to shopping.` : "No low-stock items to add."); }}>Add low-stock to shopping</button>}
        </div>
        {low.length>0 && <p className="text-sm text-amber-700 mt-2">Low stock: {low.map(i=>i.name).join(", ")}</p>}
        {expiring.length>0 && <p className="text-sm text-red-600 mt-1">Expiring soon: {expiring.map(i=>i.name).join(", ")}</p>}
        {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
        <ErrMsg msg={err} />
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="Pantry is empty" hint="Add items to track stock, expiry dates and low-stock alerts." />}
          {[...live].sort((a,b)=>a.name.localeCompare(b.name)).map(i => (
            <div key={i.id} className="py-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-medium truncate">{i.name} {isLowStock(i.quantity,i.minStock) && <span className="badge text-amber-700 border-amber-200 bg-amber-50 ml-1">low</span>} {isExpiringSoon(i.expiryDate) && <span className="badge text-red-700 border-red-200 bg-red-50 ml-1">expiring</span>}</p>
                <p className="text-sm text-[var(--muted)] truncate">{i.category}{i.location?` · ${i.location}`:""}{i.expiryDate?` · expires ${i.expiryDate}`:""}</p>
              </div>
              <span className="text-sm tabular-nums flex-none">{i.quantity} {i.unit}</span>
              <button className="btn btn-ghost btn-sm !px-2" aria-label={`Use one ${i.name}`} onClick={()=>adjustInventory(i.id,-1)}><span aria-hidden className="font-bold leading-none">−</span></button>
              <button className="btn btn-ghost btn-sm !px-2" aria-label={`Add one ${i.name}`} onClick={()=>adjustInventory(i.id,1)}><Plus size={15}/></button>
              <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" aria-label={`Delete ${i.name}`} onClick={async()=>{ if(confirm(`Remove "${i.name}" from the pantry?`)) await deleteInventoryItem(i.id); }}><Trash2 size={15}/></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MealsModule() {
  const entries = useLiveQuery(() => db.mealPlan.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const recipes = useLiveQuery(() => db.recipes.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [date, setDate] = useState(new Date().toISOString().slice(0,10));
  const [slot, setSlot] = useState("dinner"); const [title, setTitle] = useState(""); const [recipeId, setRecipeId] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const liveRecipes = recipes.filter(r=>!r.deletedAt);
  const live = entries.filter(m=>!m.deletedAt).sort((a,b)=>a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot));
  async function submit(e: React.FormEvent){
    e.preventDefault(); if(busy) return; setErr(""); setNotice("");
    setBusy(true);
    try{
      const recipe = liveRecipes.find(r=>r.id===recipeId);
      await createMealPlanEntry({ date, slot, title: title.trim() || recipe?.title || "", recipeId: recipeId || null });
      setTitle(""); setRecipeId(""); setNotice("Meal planned.");
    }catch(e2){ setErr(friendlyError(e2)); }finally{ setBusy(false); }
  }
  const weekStart = (()=>{ const d=new Date(date+"T00:00:00"); const day=(d.getDay()+6)%7; d.setDate(d.getDate()-day); return d; })();
  const days = Array.from({length:7},(_,i)=>{ const d=new Date(weekStart); d.setDate(d.getDate()+i); return d.toISOString().slice(0,10); });
  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
        <Field label="Day"><Input aria-label="Meal date" type="date" value={date} onChange={e=>setDate(e.target.value)} className="input" /></Field>
        <Field label="Meal"><select aria-label="Meal slot" className="input" value={slot} onChange={e=>setSlot(e.target.value)}>{["breakfast","lunch","snacks","dinner"].map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select></Field>
        <Field label="Recipe (optional)"><select aria-label="Recipe" className="input" value={recipeId} onChange={e=>setRecipeId(e.target.value)}><option value="">None — type below</option>{liveRecipes.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>
        <Field label="Or meal name"><Input aria-label="Meal name" value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Tomato pasta" className="input" /></Field>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Saving…":"Plan meal"}</button>
        <div className="sm:col-span-2 lg:col-span-5 space-y-2"><ErrMsg msg={err} />{notice && <p role="status" className="text-sm text-green-700">{notice}</p>}</div>
      </form>
      <div className="card p-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-semibold">Week of {days[0]}</h3>
          <button className="btn btn-secondary btn-sm" onClick={async()=>{ const n=await generateShoppingFromMealPlan(days[0], days[6]); setNotice(n?`Added ${n} ingredient(s) to shopping (pantry stock skipped).`:"Nothing new to add — ingredients are already in the pantry or the plan has no meals."); }}>Generate shopping from this week</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-7 gap-3 mt-4">
          {days.map(day=>{
            const dayEntries = live.filter(m=>m.date===day);
            return <div key={day} className="rounded-2xl border border-[var(--line)] p-3 min-h-[120px]">
              <p className="text-sm font-semibold">{new Date(day+"T00:00:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"})}</p>
              {["breakfast","lunch","snacks","dinner"].map(s=>{ const m=dayEntries.find(x=>x.slot===s); return (
                <div key={s} className="mt-2 flex items-start justify-between gap-1">
                  <p className="text-xs"><span className="text-[var(--muted)] capitalize">{s}:</span> {m? <span className="font-medium">{m.title}</span> : <span className="text-[var(--muted)]">—</span>}</p>
                  {m && <button className="text-[var(--muted)] hover:text-red-600 flex-none" aria-label={`Remove ${m.title}`} onClick={()=>deleteMealPlanEntry(m.id)}><Trash2 size={13}/></button>}
                </div> );})}
            </div>; })}
        </div>
        {live.length===0 && <Empty title="No meals planned yet" hint="Pick a day and meal above — linked recipes turn into a shopping list." />}
      </div>
    </div>
  );
}

export function MaintenanceModule() {
  const items = useLiveQuery(() => db.maintenance.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [category, setCategory] = useState("Appliance");
  const [brand, setBrand] = useState(""); const [warrantyExpiry, setWarrantyExpiry] = useState("");
  const [nextServiceDate, setNextServiceDate] = useState(""); const [interval, setInterval] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const live = items.filter(i=>!i.deletedAt);
  const todayStr = new Date().toISOString().slice(0,10);
  async function submit(e: React.FormEvent){
    e.preventDefault(); if(busy) return; setErr(""); setNotice(""); setBusy(true);
    try{
      const iv = interval.trim()===""?null:Number(interval);
      if(iv!==null && (!Number.isFinite(iv)||iv<=0)){ setErr("Service interval must be greater than zero days"); setBusy(false); return; }
      await createMaintenanceItem({ name: name.trim(), category: category.trim()||"Appliance", brand: brand.trim()||null, warrantyExpiry: warrantyExpiry||null, nextServiceDate: nextServiceDate||null, serviceIntervalDays: iv });
      setName(""); setBrand(""); setWarrantyExpiry(""); setNextServiceDate(""); setInterval(""); setNotice("Asset added.");
    }catch(e2){ setErr(friendlyError(e2)); }finally{ setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">Add appliance or asset</h3>
        <Field label="Asset name"><Input aria-label="Asset name" value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Washing machine" className="input" /></Field>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Category"><Input aria-label="Category" value={category} onChange={e=>setCategory(e.target.value)} className="input" /></Field>
          <Field label="Brand"><Input aria-label="Brand" value={brand} onChange={e=>setBrand(e.target.value)} className="input" /></Field>
        </div>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Warranty until"><Input aria-label="Warranty until" type="date" value={warrantyExpiry} onChange={e=>setWarrantyExpiry(e.target.value)} className="input" /></Field>
          <Field label="Next service"><Input aria-label="Next service" type="date" value={nextServiceDate} onChange={e=>setNextServiceDate(e.target.value)} className="input" /></Field>
        </div>
        <Field label="Service every (days, optional)"><Input aria-label="Service interval days" type="number" min="1" value={interval} onChange={e=>setInterval(e.target.value)} placeholder="e.g. 180" className="input" /></Field>
        <ErrMsg msg={err} />
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy?"Saving…":"Add asset"}</button>
      </form>
      <div className="card p-5">
        <h3 className="font-semibold">Home assets ({live.length})</h3>
        {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="No assets tracked yet" hint="Add appliances to watch warranty expiry and service dates." />}
          {live.map(i=>{
            const warrantySoon = i.warrantyExpiry && i.warrantyExpiry <= todayStr;
            const serviceSoon = i.nextServiceDate && i.nextServiceDate <= todayStr;
            return <div key={i.id} className="py-4">
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-medium truncate">{i.name} {warrantySoon && <span className="badge text-red-700 border-red-200 bg-red-50 ml-1">warranty ended</span>} {serviceSoon && <span className="badge text-amber-700 border-amber-200 bg-amber-50 ml-1">service due</span>}</p>
                  <p className="text-sm text-[var(--muted)]">{i.category}{i.brand?` · ${i.brand}`:""}{i.warrantyExpiry?` · warranty to ${i.warrantyExpiry}`:""}{i.nextServiceDate?` · next service ${i.nextServiceDate}`:""}</p>
                  {i.serviceHistory?.length>0 && <p className="text-xs text-[var(--muted)] mt-1">Last serviced {i.serviceHistory[i.serviceHistory.length-1].date} — {i.serviceHistory[i.serviceHistory.length-1].note}</p>}
                </div>
                <button className="btn btn-secondary btn-sm flex-none" onClick={async()=>{ const note=prompt(`Service note for ${i.name}`); if(note) await recordService(i.id, note); }}>Record service</button>
                <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)] flex-none" aria-label={`Delete ${i.name}`} onClick={async()=>{ if(confirm(`Remove "${i.name}"?`)) await deleteMaintenanceItem(i.id); }}><Trash2 size={15}/></button>
              </div>
            </div>; })}
        </div>
      </div>
    </div>
  );
}

export function DocumentsModule() {
  const docs = useLiveQuery(() => db.documents.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [category, setCategory] = useState("General"); const [expiryDate, setExpiryDate] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(""); const [file, setFile] = useState<File|null>(null);
  const live = docs.filter(d=>!d.deletedAt);
  async function submit(e: React.FormEvent){
    e.preventDefault(); if(busy) return; setErr(""); setNotice("");
    if(!file){ setErr("Please choose a file to store."); return; }
    if(file.size > 5*1024*1024){ setErr("Document is too large (max 5 MB)."); return; }
    setBusy(true);
    try{
      const dataBase64 = await new Promise<string>((resolve,reject)=>{ const r=new FileReader(); r.onload=()=>{ const s=String(r.result||""); resolve(s.includes(",")?s.split(",").slice(1).join(","):s); }; r.onerror=()=>reject(new Error("Could not read that file.")); r.readAsDataURL(file); });
      await addDocument({ name: name.trim() || file.name, category: category.trim()||"General", mimeType: file.type || "application/octet-stream", dataBase64, expiryDate: expiryDate||null });
      setName(""); setExpiryDate(""); setFile(null); setNotice("Document stored on this device.");
    }catch(e2){ setErr(friendlyError(e2)); }finally{ setBusy(false); }
  }
  function download(d: typeof live[number]){
    const bytes = Uint8Array.from(atob(d.dataBase64), c=>c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: d.mimeType }));
    const a=document.createElement("a"); a.href=url; a.download=d.name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">Store a document</h3>
        <p className="text-sm text-[var(--muted)]">PDF, image, text or CSV up to 5 MB. Files stay on this device and are included in your encrypted backup.</p>
        <Field label="Name"><Input aria-label="Document name" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Warranty card" className="input" /></Field>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Category"><Input aria-label="Document category" value={category} onChange={e=>setCategory(e.target.value)} className="input" /></Field>
          <Field label="Expiry (optional)"><Input aria-label="Document expiry" type="date" value={expiryDate} onChange={e=>setExpiryDate(e.target.value)} className="input" /></Field>
        </div>
        <Field label="File"><input aria-label="Document file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.json,application/pdf,image/png,image/jpeg,image/webp,text/plain,text/csv,application/json" className="input" onChange={e=>setFile(e.target.files?.[0] ?? null)} /></Field>
        {file && <p className="text-xs text-[var(--muted)]">{file.name} · {(file.size/1024).toFixed(0)} KB · {file.type||"unknown type"}</p>}
        <ErrMsg msg={err} />
        {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy?"Saving…":"Store document"}</button>
      </form>
      <div className="card p-5">
        <h3 className="font-semibold">Vault ({live.length})</h3>
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="No documents yet" hint="Store warranties, bills or IDs — they never leave this device unless you export a backup." />}
          {live.map(d=>(
            <div key={d.id} className="py-3 flex items-center gap-3">
              <div className="flex-1 min-w-0"><p className="text-[15px] font-medium truncate">{d.name}</p><p className="text-sm text-[var(--muted)] truncate">{d.category} · {(d.sizeBytes/1024).toFixed(0)} KB{d.expiryDate?` · expires ${d.expiryDate}`:""}</p></div>
              <button className="btn btn-secondary btn-sm flex-none" onClick={()=>download(d)}>Download</button>
              <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)] flex-none" aria-label={`Delete ${d.name}`} onClick={async()=>{ if(confirm(`Delete "${d.name}"? This also clears the stored file.`)) await deleteDocument(d.id); }}><Trash2 size={15}/></button>
            </div> ))}
        </div>
      </div>
    </div>
  );
}

export function SharingModule() {
  const members = useLiveQuery(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const expenses = useLiveQuery(() => db.sharedExpenses.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const settlements = useLiveQuery(() => db.settlements.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const household = useLiveQuery(() => db.households.get(getActiveHouseholdIdSync()), []);
  const { prefs } = useAppStore();
  const currency = household?.currency || "INR"; const locale = prefs.locale || "en-IN";
  const mask = (v:string)=> prefs.privacyMode ? "••••" : v;
  const money = (minor:number)=> mask(formatMoneyMinor(minor, currency, locale));
  const [description, setDescription] = useState(""); const [amount, setAmount] = useState("");
  const [paidById, setPaidById] = useState(""); const [splitIds, setSplitIds] = useState<string[]>([]);
  const [date, setDate] = useState(new Date().toISOString().slice(0,10));
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const liveMembers = members.filter((m:any)=>!m.deletedAt);
  const liveExpenses = expenses.filter(e=>!e.deletedAt);
  const liveSettlements = settlements.filter(s=>!s.deletedAt);
  const balances = computeMemberBalances(liveExpenses, liveSettlements);
  const nameOf = (id:string)=> liveMembers.find(m=>m.id===id)?.name || "Member";
  async function submit(e: React.FormEvent){
    e.preventDefault(); if(busy) return; setErr(""); setNotice(""); setBusy(true);
    try{
      const minor = parseMoneyLocal(amount);
      if(minor===null){ setErr("Amount must be greater than zero"); setBusy(false); return; }
      const payer = paidById || liveMembers.find(m=>m.isYou)?.id || liveMembers[0]?.id || "";
      const splits = splitIds.length ? splitIds : liveMembers.map(m=>m.id);
      await createSharedExpense({ description: description.trim(), amountMinor: minor, currency, date, paidById: payer, splitIds: splits });
      setDescription(""); setAmount(""); setNotice("Shared expense recorded.");
    }catch(e2){ setErr(friendlyError(e2)); }finally{ setBusy(false); }
  }
  async function settle(fromId:string, toId:string, amountMinor:number){
    await createSettlement({ fromId, toId, amountMinor, currency, date: new Date().toISOString().slice(0,10) });
    setNotice(`Settlement recorded: ${nameOf(fromId)} paid ${nameOf(toId)}.`);
  }
  function toggleSplit(id:string){ setSplitIds(prev=> prev.includes(id)? prev.filter(x=>x!==id) : [...prev,id]); }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">Add a shared expense</h3>
        <Field label="What was it?"><Input aria-label="Expense description" value={description} onChange={e=>setDescription(e.target.value)} required placeholder="e.g. Weekly groceries" className="input" /></Field>
        <Field label="Amount"><Input aria-label="Amount" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" className="input" /></Field>
        <Field label="Paid by"><select aria-label="Paid by" className="input" value={paidById} onChange={e=>setPaidById(e.target.value)}><option value="">Me (default)</option>{liveMembers.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <fieldset><legend className="text-xs font-semibold text-[var(--muted)] mb-1.5">Split between (blank = everyone)</legend>
          <div className="flex flex-wrap gap-2">{liveMembers.map(m=> <button type="button" key={m.id} aria-pressed={splitIds.includes(m.id)} onClick={()=>toggleSplit(m.id)} className={cn("px-3 py-1.5 rounded-full text-xs font-semibold border", splitIds.includes(m.id)?"bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]":"border-[var(--line)] bg-white/60 dark:bg-white/10")}>{m.name.replace(" (You)","")}</button>)}</div>
        </fieldset>
        <Field label="Date"><Input aria-label="Expense date" type="date" value={date} onChange={e=>setDate(e.target.value)} className="input" /></Field>
        <ErrMsg msg={err} />
        {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy?"Saving…":"Record expense"}</button>
      </form>
      <div className="space-y-6">
        <div className="card p-5">
          <h3 className="font-semibold">Who owes whom</h3>
          {liveExpenses.length===0 ? <p className="text-sm text-[var(--muted)] mt-2">No shared expenses yet. Record one and balances appear here.</p> : (
            <div className="mt-3 space-y-2">{balances.filter(b=>b.netMinor!==0).map(b=>(
              <div key={b.memberId} className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium truncate">{nameOf(b.memberId)}</span>
                <span className={cn("tabular-nums font-semibold", b.netMinor>0?"text-green-700":"text-amber-700")}>{b.netMinor>0?`is owed ${money(b.netMinor)}`:`owes ${money(Math.abs(b.netMinor))}`}</span>
              </div> ))}
              {balances.every(b=>b.netMinor===0) && <p className="text-sm text-green-700">All settled up.</p>}
              {(()=>{ const debtor = balances.filter(x=>x.netMinor<0).sort((a,b)=>a.netMinor-b.netMinor)[0]; const creditor = balances.filter(x=>x.netMinor>0).sort((a,b)=>b.netMinor-a.netMinor)[0];
                return debtor && creditor ? <button className="btn btn-secondary btn-sm mt-2" onClick={()=>settle(debtor.memberId, creditor.memberId, Math.min(Math.abs(debtor.netMinor), creditor.netMinor))}>Record settlement: {nameOf(debtor.memberId).replace(" (You)","")} → {nameOf(creditor.memberId).replace(" (You)","")} ({money(Math.min(Math.abs(debtor.netMinor), creditor.netMinor))})</button> : null; })()}
            </div> )}
        </div>
        <div className="card p-5">
          <h3 className="font-semibold">Shared expenses</h3>
          <div className="mt-3 divide-y divide-[var(--line)]">
            {liveExpenses.length===0 && <Empty title="Nothing shared yet" hint="Groceries, rent or utilities paid by one person can be split here." />}
            {liveExpenses.map(e=> <div key={e.id} className="py-3 flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-[15px] font-medium truncate">{e.description}</p><p className="text-xs text-[var(--muted)]">{e.date} · paid by {nameOf(e.paidById).replace(" (You)","")} · split {e.splitIds.length||liveMembers.length}</p></div><span className="tabular-nums font-semibold flex-none">{money(e.amountMinor)}</span></div>)}
          </div>
          {liveSettlements.length>0 && <div><h4 className="font-semibold text-sm mt-5 mb-2">Settlements</h4><div className="divide-y divide-[var(--line)]">{liveSettlements.map(s=><p key={s.id} className="py-2 text-sm">{nameOf(s.fromId).replace(" (You)","")} paid {nameOf(s.toId).replace(" (You)","")} {money(s.amountMinor)} on {s.date}{s.note?` — ${s.note}`:""}</p>)}</div></div>}
        </div>
      </div>
    </div>
  );
}

export function ReportsModule() {
  const kinds: { id:string; label:string; hint:string }[] = [
    { id:"transactions", label:"Transactions", hint:"Every income and expense with amount and category" },
    { id:"monthly", label:"Monthly summary", hint:"Income vs spending for this month" },
    { id:"chores", label:"Chores", hint:"Status, priority and due dates" },
    { id:"shopping", label:"Shopping", hint:"List items and prices" },
    { id:"budgets", label:"Budgets", hint:"Limits vs spent per category" },
    { id:"savings", label:"Savings goals", hint:"Targets and progress" },
    { id:"inventory", label:"Pantry inventory", hint:"Stock levels and expiry dates" },
    { id:"activity", label:"Activity log", hint:"Who did what, and when" },
  ];
  const [notice, setNotice] = useState("");
  return (
    <div className="card p-5">
      <h3 className="font-semibold">Export reports (CSV)</h3>
      <p className="text-sm text-[var(--muted)] mt-1">Downloads open in a spreadsheet. Amounts are in minor units (paisa/cents) as stored.</p>
      {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
        {kinds.map(k=> <button key={k.id} className="text-left rounded-2xl border border-[var(--line)] p-4 hover:shadow-float transition-shadow" onClick={async()=>{ await exportReportCsv(k.id); setNotice(`${k.label} report downloaded.`); }}>
          <span className="block font-medium">{k.label}</span><span className="block text-sm text-[var(--muted)] mt-0.5">{k.hint}</span>
        </button>)}
      </div>
    </div>
  );
}