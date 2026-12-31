"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveHouseholdIdSync } from "@/lib/db";
import { useAppStore, type ModuleId } from "@/store/useAppStore";
import { formatMoneyMinor, habitStreak, accountBalanceMinor } from "@household/shared";
import { Check, Trash2, BellRing } from "lucide-react";
import { Input } from "@heroui/react";
import {
  createHabit, deleteHabit, toggleHabitCompletion,
  createAccount, deleteAccount,
  createSubscription, setSubscriptionStatus, renewSubscription, deleteSubscription,
  createUtilityAccount, addUtilityReading, getUtilityUsage,
  createContact, deleteContact,
  listNotifications, markNotificationRead, markAllNotificationsRead, deleteNotification, runAutomationSweep,
  createVehicle, recordVehicleService, deleteVehicle,
  createPet, addPetCareRecord, deletePet,
} from "@/lib/services";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs font-semibold text-[var(--muted)] mb-1.5">{label}</span>{children}</label>;
}
function Empty({ title, hint }: { title: string; hint: string }) {
  return <div className="py-12 text-center"><p className="font-medium">{title}</p><p className="text-sm text-[var(--muted)] mt-1">{hint}</p></div>;
}
function friendlyError(err: unknown): string {
  const anyErr = err as { issues?: { message?: string; path?: (string|number)[] }[]; message?: string };
  if (Array.isArray(anyErr?.issues) && anyErr.issues.length) { const i = anyErr.issues[0]; const msg = i.message || "Please check this field"; return i.path?.length ? `${i.path[0]}: ${msg}` : msg; }
  return String(anyErr?.message || err || "Something went wrong. Please try again.");
}
function ErrMsg({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{msg}</p>;
}
function todayStr() { return new Date().toISOString().slice(0,10); }

export function HabitsModule() {
  const habits = useLiveQuery(() => db.habits.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const completions = useLiveQuery(() => db.habitCompletions.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const members = useLiveQuery(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [schedule, setSchedule] = useState("daily"); const [target, setTarget] = useState(""); const [memberId, setMemberId] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const live = habits.filter(h=>!h.deletedAt); const today = todayStr();
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(""); setNotice(""); setBusy(true);
    try {
      const t = target.trim() === "" ? null : Number(target);
      if (t !== null && (!Number.isInteger(t) || t < 1 || t > 7)) { setErr("targetPerWeek: Enter a whole number between 1 and 7"); setBusy(false); return; }
      await createHabit({ name: name.trim(), schedule, targetPerWeek: t, memberId: memberId || null });
      setName(""); setTarget(""); setNotice("Habit created.");
    } catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">New habit</h3>
        <Field label="Habit name"><Input aria-label="Habit name" value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Read 20 minutes" className="input" /></Field>
        <Field label="Schedule"><select aria-label="Schedule" value={schedule} onChange={e=>setSchedule(e.target.value)} className="input w-full"><option value="daily">Daily</option><option value="weekly">Weekly</option></select></Field>
        {schedule === "weekly" && <Field label="Times per week (1–7)"><Input aria-label="Times per week" type="number" min="1" max="7" value={target} onChange={e=>setTarget(e.target.value)} placeholder="3" className="input" /></Field>}
        <Field label="Member (optional)"><select aria-label="Habit member" value={memberId} onChange={e=>setMemberId(e.target.value)} className="input w-full"><option value="">Everyone</option>{members.filter((m:any)=>!m.deletedAt).map((m:any)=><option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <ErrMsg msg={err} />
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy ? "Saving…" : "Create habit"}</button>
      </form>
      <div className="card p-5">
        <h3 className="font-semibold">Habits ({live.length})</h3>
        <p className="text-sm text-[var(--muted)] mt-1">Streaks count only completed days — missed days are never credited.</p>
        {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="No habits yet" hint="Add a daily or weekly habit and tick it off as you go." />}
          {live.map(h => {
            const mine = completions.filter(c=>!c.deletedAt && c.habitId===h.id);
            const streak = habitStreak({ schedule: h.schedule, targetPerWeek: h.targetPerWeek ?? null }, mine, today);
            const doneToday = mine.some(c=>c.date===today);
            return (
              <div key={h.id} className="py-3 flex items-center gap-3">
                <button className="btn btn-sm flex-none inline-flex items-center gap-1.5" aria-label={doneToday ? `Undo ${h.name} today` : `Mark ${h.name} done today`} onClick={async()=>{ try { setErr(""); const r = await toggleHabitCompletion({ habitId: h.id, date: today }); setNotice(r.done ? `${h.name} done today. Streak: ${streak + (h.schedule==="daily" ? 1 : 0)}.` : `${h.name} unmarked for today.`); } catch(e2){ setErr(friendlyError(e2)); } }}>{doneToday ? <Check size={15}/> : null}{doneToday ? "Done" : "Mark today"}</button>
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-medium truncate">{h.name}</p>
                  <p className="text-sm text-[var(--muted)] truncate">{h.schedule}{h.schedule==="weekly" ? ` · ${h.targetPerWeek ?? 1}×/week` : ""} · {mine.length} completions</p>
                </div>
                <span className="badge flex-none" aria-label={`Current streak ${streak} days`}>{streak}-day streak</span>
                <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)] flex-none" aria-label={`Delete ${h.name}`} onClick={async()=>{ if(confirm(`Delete habit "${h.name}"? Its completion history stays in backup but it will disappear from this list.`)) await deleteHabit(h.id); }}><Trash2 size={15}/></button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function AccountsModule() {
  const accounts = useLiveQuery(() => db.accounts.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const txs = useLiveQuery(() => db.transactions.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const prefsMask = useAppStore(s=>s.prefs);
  const [name, setName] = useState(""); const [type, setType] = useState("cash"); const [opening, setOpening] = useState(""); const [currency, setCurrency] = useState("INR");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const live = accounts.filter(a=>!a.deletedAt);
  const mask = (minor: number, cur: string) => (prefsMask as any).privacyMode ? "••••" : formatMoneyMinor(minor, cur);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(""); setNotice(""); setBusy(true);
    try {
      const o = opening.trim() === "" ? 0 : Math.round(Number(opening.replace(/[^0-9.-]/g,"")) * 100);
      if (!Number.isFinite(o)) { setErr("openingMinor: Enter a valid opening balance"); setBusy(false); return; }
      await createAccount({ name: name.trim(), type, openingMinor: o, currency: currency.trim().toUpperCase() });
      setName(""); setOpening(""); setNotice("Account added.");
    } catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">Add account</h3>
        <Field label="Account name"><Input aria-label="Account name" value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Main bank account" className="input" /></Field>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Type"><select aria-label="Account type" value={type} onChange={e=>setType(e.target.value)} className="input w-full"><option value="cash">Cash</option><option value="bank">Bank</option><option value="wallet">Wallet</option><option value="card">Card</option><option value="other">Other</option></select></Field>
          <Field label="Currency"><Input aria-label="Account currency" value={currency} onChange={e=>setCurrency(e.target.value)} maxLength={3} className="input" /></Field>
        </div>
        <Field label="Opening balance (major units, optional)"><Input aria-label="Opening balance" type="number" step="any" value={opening} onChange={e=>setOpening(e.target.value)} placeholder="0.00" className="input" /></Field>
        <p className="text-xs text-[var(--muted)]">Balance shown = opening balance + income − expenses logged in Money. Transfers are not counted twice.</p>
        <ErrMsg msg={err} />
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy ? "Saving…" : "Add account"}</button>
      </form>
      <div className="card p-5">
        <h3 className="font-semibold">Accounts ({live.length})</h3>
        {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="No accounts yet" hint="Add a cash, bank or wallet account to track its balance from your logged money." />}
          {live.map(a => {
            const bal = accountBalanceMinor(a, txs.filter(t=>t.householdId===a.householdId));
            return (
              <div key={a.id} className="py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0"><p className="text-[15px] font-medium truncate">{a.name}</p><p className="text-sm text-[var(--muted)] capitalize">{a.type} · opening {mask(a.openingMinor, a.currency)}</p></div>
                <span className="text-sm font-semibold tabular-nums flex-none" aria-label={`Balance ${bal} minor units`}>{mask(bal, a.currency)}</span>
                <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)] flex-none" aria-label={`Delete ${a.name}`} onClick={async()=>{ if(confirm(`Remove account "${a.name}"? Logged transactions are kept.`)) await deleteAccount(a.id); }}><Trash2 size={15}/></button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SubscriptionsModule() {
  const subs = useLiveQuery(() => db.subscriptions.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [amount, setAmount] = useState(""); const [cycle, setCycle] = useState("monthly"); const [nextDate, setNextDate] = useState(""); const [currency, setCurrency] = useState("INR");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const live = subs.filter(s=>!s.deletedAt);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(""); setNotice(""); setBusy(true);
    try {
      const amt = Math.round(Number(amount.replace(/[^0-9.]/g,"")) * 100);
      if (!Number.isFinite(amt) || amt <= 0) { setErr("amountMinor: Amount must be greater than zero"); setBusy(false); return; }
      await createSubscription({ name: name.trim(), amountMinor: amt, currency: currency.trim().toUpperCase(), billingCycle: cycle, nextRenewalDate: nextDate || null, status: "active" });
      setName(""); setAmount(""); setNextDate(""); setNotice("Subscription added.");
    } catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">Add subscription</h3>
        <Field label="Name"><Input aria-label="Subscription name" value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Music streaming" className="input" /></Field>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Amount"><Input aria-label="Subscription amount" type="number" step="any" min="0" value={amount} onChange={e=>setAmount(e.target.value)} required placeholder="0.00" className="input" /></Field>
          <Field label="Currency"><Input aria-label="Subscription currency" value={currency} onChange={e=>setCurrency(e.target.value)} maxLength={3} className="input" /></Field>
        </div>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Billing cycle"><select aria-label="Billing cycle" value={cycle} onChange={e=>setCycle(e.target.value)} className="input w-full"><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="custom">Custom (monthly)</option></select></Field>
          <Field label="Next renewal"><Input aria-label="Next renewal date" type="date" value={nextDate} onChange={e=>setNextDate(e.target.value)} className="input" /></Field>
        </div>
        <ErrMsg msg={err} />
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy ? "Saving…" : "Add subscription"}</button>
      </form>
      <div className="card p-5">
        <h3 className="font-semibold">Subscriptions ({live.length})</h3>
        {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="No subscriptions tracked" hint="Track renewals here — renewing advances the next date by its billing cycle." />}
          {live.map(s => (
            <div key={s.id} className="py-3 flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-0 sm:min-w-[140px]"><p className="text-[15px] font-medium truncate">{s.name} <span className="badge ml-1">{s.status}</span></p><p className="text-sm text-[var(--muted)]">{formatMoneyMinor(s.amountMinor, s.currency)} · {s.billingCycle}{s.nextRenewalDate ? ` · next ${s.nextRenewalDate}` : " · no renewal date set"}</p></div>
              <button className="btn btn-secondary btn-sm" aria-label={`Renew ${s.name}`} onClick={async()=>{ const n = await renewSubscription(s.id); setNotice(`${s.name} renewed — next renewal ${n.nextRenewalDate ?? "not set"}.`); }}>Renew</button>
              {s.status==="active" && <button className="btn btn-ghost btn-sm" aria-label={`Pause ${s.name}`} onClick={async()=>{ await setSubscriptionStatus(s.id, "paused"); setNotice(`${s.name} paused.`); }}>Pause</button>}
              {s.status!=="active" && <button className="btn btn-ghost btn-sm" aria-label={`Resume ${s.name}`} onClick={async()=>{ await setSubscriptionStatus(s.id, "active"); setNotice(`${s.name} active again.`); }}>Resume</button>}
              <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" aria-label={`Delete ${s.name}`} onClick={async()=>{ if(confirm(`Remove subscription "${s.name}"?`)) await deleteSubscription(s.id); }}><Trash2 size={15}/></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function UtilitiesModule() {
  const accts = useLiveQuery(() => db.utilityAccounts.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const readings = useLiveQuery(() => db.utilityReadings.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [kind, setKind] = useState("electricity"); const [provider, setProvider] = useState(""); const [accountNumber, setAccountNumber] = useState("");
  const [readingAcct, setReadingAcct] = useState(""); const [date, setDate] = useState(todayStr()); const [value, setValue] = useState(""); const [unit, setUnit] = useState("kWh");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const live = accts.filter(a=>!a.deletedAt);
  async function submitAcct(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(""); setNotice(""); setBusy(true);
    try { const r = await createUtilityAccount({ kind, provider: provider.trim(), accountNumber: accountNumber.trim() || null, currency: "INR" }); setReadingAcct(r.id); setProvider(""); setAccountNumber(""); setNotice("Utility account added."); }
    catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  async function submitReading(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(""); setNotice(""); setBusy(true);
    try {
      const v = Number(value);
      if (!Number.isFinite(v) || v < 0) { setErr("value: Reading cannot be negative"); setBusy(false); return; }
      await addUtilityReading({ accountId: readingAcct || live[0]?.id, date, value: v, unit: unit.trim() || "kWh" });
      setValue(""); setNotice("Reading recorded.");
    } catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <div className="space-y-6">
        <form onSubmit={submitAcct} className="card p-5 space-y-4">
          <h3 className="font-semibold">Add utility account</h3>
          <Field label="Kind"><select aria-label="Utility kind" value={kind} onChange={e=>setKind(e.target.value)} className="input w-full"><option value="electricity">Electricity</option><option value="water">Water</option><option value="gas">Gas</option><option value="internet">Internet</option><option value="other">Other</option></select></Field>
          <Field label="Provider"><Input aria-label="Utility provider" value={provider} onChange={e=>setProvider(e.target.value)} required placeholder="e.g. City Power" className="input" /></Field>
          <Field label="Account number (optional)"><Input aria-label="Utility account number" value={accountNumber} onChange={e=>setAccountNumber(e.target.value)} className="input" /></Field>
          <ErrMsg msg={err} />
          <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy ? "Saving…" : "Add utility account"}</button>
        </form>
        <form onSubmit={submitReading} className="card p-5 space-y-4">
          <h3 className="font-semibold">Record a meter reading</h3>
          <p className="text-xs text-[var(--muted)]">Readings are entered manually by you — this app never guesses or fetches meter data.</p>
          <Field label="Account"><select aria-label="Reading account" value={readingAcct} onChange={e=>setReadingAcct(e.target.value)} className="input w-full"><option value="">Select account…</option>{live.map(a=><option key={a.id} value={a.id}>{a.provider} ({a.kind})</option>)}</select></Field>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-3">
            <Field label="Date"><Input aria-label="Reading date" type="date" value={date} onChange={e=>setDate(e.target.value)} className="input" /></Field>
            <Field label="Reading"><Input aria-label="Reading value" type="number" step="any" min="0" value={value} onChange={e=>setValue(e.target.value)} required className="input" /></Field>
            <Field label="Unit"><Input aria-label="Reading unit" value={unit} onChange={e=>setUnit(e.target.value)} className="input" /></Field>
          </div>
          <button className="btn btn-secondary w-full" type="submit" disabled={busy || live.length===0}>{busy ? "Saving…" : "Record reading"}</button>
        </form>
      </div>
      <div className="card p-5">
        <h3 className="font-semibold">Utility usage ({live.length})</h3>
        {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="No utility accounts yet" hint="Add electricity, water, gas or internet and log meter readings by hand." />}
          {live.map(a => {
            const mine = readings.filter(r=>!r.deletedAt && r.accountId===a.id);
            const u = getUtilityUsage(mine);
            return (
              <div key={a.id} className="py-3">
                <p className="text-[15px] font-medium capitalize">{a.provider} <span className="text-sm text-[var(--muted)] font-normal">· {a.kind}{a.accountNumber ? ` · acct ${a.accountNumber}` : ""}</span></p>
                <p className="text-sm text-[var(--muted)] mt-0.5">{u.latest ? `Latest: ${u.latest.value} ${mine.find(r=>r.date===u.latest?.date && r.value===u.latest?.value)?.unit ?? ""} on ${u.latest.date}` : "No readings yet"}{u.delta !== null && u.previous ? ` · used ${u.delta} ${mine.find(r=>r.date===u.latest?.date && r.value===u.latest?.value)?.unit ?? ""} since ${u.previous.date}` : ""}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ContactsModule() {
  const contacts = useLiveQuery(() => db.contacts.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [kind, setKind] = useState("general"); const [phone, setPhone] = useState(""); const [email, setEmail] = useState(""); const [role, setRole] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const live = contacts.filter(c=>!c.deletedAt);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(""); setNotice(""); setBusy(true);
    try {
      await createContact({ name: name.trim(), kind, phone: phone.trim() || null, email: email.trim() || null, role: role.trim() || null });
      setName(""); setPhone(""); setEmail(""); setRole(""); setNotice("Contact saved.");
    } catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">Add contact</h3>
        <Field label="Name"><Input aria-label="Contact name" value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Landlord" className="input" /></Field>
        <Field label="Kind"><select aria-label="Contact kind" value={kind} onChange={e=>setKind(e.target.value)} className="input w-full"><option value="general">General</option><option value="emergency">Emergency</option><option value="service">Service</option><option value="other">Other</option></select></Field>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Phone"><Input aria-label="Contact phone" type="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+91 …" className="input" /></Field>
          <Field label="Email"><Input aria-label="Contact email" type="email" value={email} onChange={e=>setEmail(e.target.value)} className="input" /></Field>
        </div>
        <Field label="Role (optional)"><Input aria-label="Contact role" value={role} onChange={e=>setRole(e.target.value)} placeholder="e.g. Plumber" className="input" /></Field>
        <ErrMsg msg={err} />
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy ? "Saving…" : "Save contact"}</button>
      </form>
      <div className="card p-5">
        <h3 className="font-semibold">Contacts ({live.length})</h3>
        {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="No contacts yet" hint="Keep emergency and service contacts in one place." />}
          {[...live].sort((a,b)=>a.name.localeCompare(b.name)).map(c => (
            <div key={c.id} className="py-3 flex items-center gap-3">
              <div className="flex-1 min-w-0"><p className="text-[15px] font-medium truncate">{c.name} <span className="badge ml-1 capitalize">{c.kind}</span></p><p className="text-sm text-[var(--muted)] truncate">{[c.role, c.phone, c.email].filter(Boolean).join(" · ") || "No details yet"}</p></div>
              {c.phone && <a className="btn btn-ghost btn-sm flex-none" href={`tel:${c.phone.replace(/[^+0-9]/g,"")}`} aria-label={`Call ${c.name}`}>Call</a>}
              <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)] flex-none" aria-label={`Delete ${c.name}`} onClick={async()=>{ if(confirm(`Delete contact "${c.name}"?`)) await deleteContact(c.id); }}><Trash2 size={15}/></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function NotificationsModule() {
  const [tick, setTick] = useState(0);
  const items = useLiveQuery(async () => { void tick; return listNotifications(); }, [tick]) ?? [];
  const { openModule } = useAppStore();
  const [err, setErr] = useState(""); const [notice, setNotice] = useState("");
  const unread = items.filter(n=>!n.read);
  async function refresh() {
    try { setErr(""); await runAutomationSweep(); setTick(t=>t+1); setNotice("Checked for overdue bills, low stock, expiring documents and due tasks. New reminders appear below as in-app notifications — OS push notifications are not claimed."); }
    catch(e2){ setErr(friendlyError(e2)); }
  }
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-semibold">Notifications ({unread.length} unread)</h3>
        <div className="flex gap-2 flex-wrap">
          <button className="btn btn-secondary btn-sm" onClick={refresh}><BellRing size={14}/> Check now</button>
          <button className="btn btn-ghost btn-sm" onClick={async()=>{ const n = await markAllNotificationsRead(); setTick(t=>t+1); setNotice(n ? `Marked ${n} notification(s) read.` : "Nothing unread."); }}>Mark all read</button>
        </div>
      </div>
      <p className="text-xs text-[var(--muted)] mt-2">These are in-app reminders recorded on this device. They do not claim to be delivered as phone push notifications.</p>
      {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
      <ErrMsg msg={err} />
      <div className="mt-4 divide-y divide-[var(--line)]">
        {items.length===0 && <Empty title="All quiet" hint="Run “Check now” to generate reminders for overdue bills, low stock, expiring documents, due maintenance, renewals and overdue chores." />}
        {items.map(n => (
          <div key={n.id} className="py-3 flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-medium truncate">{n.title} {!n.read && <span className="badge ml-1">new</span>}</p>
              <p className="text-sm text-[var(--muted)]">{n.body}</p>
              <p className="text-xs text-[var(--muted)] mt-0.5 capitalize">{n.category} · {new Date(n.createdAt).toLocaleString()}</p>
            </div>
            {n.targetModule && <button className="btn btn-ghost btn-sm flex-none" aria-label={`Open ${n.title}`} onClick={async()=>{ await markNotificationRead(n.id); setTick(t=>t+1); openModule(n.targetModule as ModuleId); }}>Open</button>}
            {!n.read && <button className="btn btn-ghost btn-sm flex-none" aria-label={`Mark read: ${n.title}`} onClick={async()=>{ await markNotificationRead(n.id); setTick(t=>t+1); }}>Mark read</button>}
            <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)] flex-none" aria-label={`Delete: ${n.title}`} onClick={async()=>{ await deleteNotification(n.id); setTick(t=>t+1); }}><Trash2 size={15}/></button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function VehiclesModule() {
  const vehicles = useLiveQuery(() => db.vehicles.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [plate, setPlate] = useState(""); const [insurance, setInsurance] = useState(""); const [serviceDate, setServiceDate] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const live = vehicles.filter(v=>!v.deletedAt);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(""); setNotice(""); setBusy(true);
    try { await createVehicle({ name: name.trim(), plate: plate.trim() || null, insuranceExpiry: insurance || null, nextServiceDate: serviceDate || null }); setName(""); setPlate(""); setInsurance(""); setServiceDate(""); setNotice("Vehicle added."); }
    catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">Add vehicle</h3>
        <Field label="Vehicle name"><Input aria-label="Vehicle name" value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Family car" className="input" /></Field>
        <Field label="Plate (optional)"><Input aria-label="Vehicle plate" value={plate} onChange={e=>setPlate(e.target.value)} className="input" /></Field>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Insurance expiry"><Input aria-label="Insurance expiry" type="date" value={insurance} onChange={e=>setInsurance(e.target.value)} className="input" /></Field>
          <Field label="Next service"><Input aria-label="Vehicle next service" type="date" value={serviceDate} onChange={e=>setServiceDate(e.target.value)} className="input" /></Field>
        </div>
        <ErrMsg msg={err} />
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy ? "Saving…" : "Add vehicle"}</button>
      </form>
      <div className="card p-5">
        <h3 className="font-semibold">Vehicles ({live.length})</h3>
        {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="No vehicles yet" hint="Track insurance expiry and service dates for each vehicle." />}
          {live.map(v => (
            <div key={v.id} className="py-3">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-[15px] font-medium flex-1 min-w-0 sm:min-w-[120px]">{v.name}{v.plate ? <span className="text-sm text-[var(--muted)] font-normal"> · {v.plate}</span> : null}</p>
                <button className="btn btn-secondary btn-sm" aria-label={`Record service for ${v.name}`} onClick={async()=>{ const note = prompt(`Service note for ${v.name} (today will be recorded):`); if(!note?.trim()) return; await recordVehicleService(v.id, note); setNotice(`Service recorded for ${v.name}.`); }}>Record service</button>
                <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" aria-label={`Delete ${v.name}`} onClick={async()=>{ if(confirm(`Remove vehicle "${v.name}"?`)) await deleteVehicle(v.id); }}><Trash2 size={15}/></button>
              </div>
              <p className="text-sm text-[var(--muted)] mt-0.5">{v.insuranceExpiry ? `Insurance until ${v.insuranceExpiry} · ` : ""}{v.nextServiceDate ? `Next service ${v.nextServiceDate} · ` : ""}{(v.serviceHistory?.length ?? 0)} service record(s)</p>
              {(v.serviceHistory?.length ?? 0) > 0 && <ul className="text-xs text-[var(--muted)] mt-1 space-y-0.5">{[...v.serviceHistory].reverse().slice(0,3).map(s=><li key={s.id}>{s.date} — {s.note}</li>)}</ul>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PetsModule() {
  const pets = useLiveQuery(() => db.pets.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const care = useLiveQuery(() => db.petCare.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const [name, setName] = useState(""); const [species, setSpecies] = useState(""); const [vetDate, setVetDate] = useState(""); const [feeding, setFeeding] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  const live = pets.filter(p=>!p.deletedAt);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setErr(""); setNotice(""); setBusy(true);
    try { await createPet({ name: name.trim(), species: species.trim(), nextVetDate: vetDate || null, feedingSchedule: feeding.trim() || null }); setName(""); setSpecies(""); setVetDate(""); setFeeding(""); setNotice("Pet added."); }
    catch (e2) { setErr(friendlyError(e2)); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="card p-5 space-y-4">
        <h3 className="font-semibold">Add pet</h3>
        <Field label="Pet name"><Input aria-label="Pet name" value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Milo" className="input" /></Field>
        <Field label="Species"><Input aria-label="Pet species" value={species} onChange={e=>setSpecies(e.target.value)} required placeholder="Dog, cat…" className="input" /></Field>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <Field label="Next vet visit"><Input aria-label="Next vet date" type="date" value={vetDate} onChange={e=>setVetDate(e.target.value)} className="input" /></Field>
          <Field label="Feeding schedule"><Input aria-label="Feeding schedule" value={feeding} onChange={e=>setFeeding(e.target.value)} placeholder="Twice daily" className="input" /></Field>
        </div>
        <ErrMsg msg={err} />
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>{busy ? "Saving…" : "Add pet"}</button>
      </form>
      <div className="card p-5">
        <h3 className="font-semibold">Pets ({live.length})</h3>
        {notice && <p role="status" className="text-sm text-green-700 mt-2">{notice}</p>}
        <div className="mt-4 divide-y divide-[var(--line)]">
          {live.length===0 && <Empty title="No pets yet" hint="Add pets to track feeding, vet visits and care records." />}
          {live.map(p => {
            const mine = care.filter(c=>!c.deletedAt && c.petId===p.id);
            return (
              <div key={p.id} className="py-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-[15px] font-medium flex-1 min-w-0 sm:min-w-[120px]">{p.name} <span className="text-sm text-[var(--muted)] font-normal capitalize">· {p.species}</span></p>
                  <button className="btn btn-secondary btn-sm" aria-label={`Log care for ${p.name}`} onClick={async()=>{ const note = prompt(`Care note for ${p.name} (e.g. "Fed and walked"):`); if(!note?.trim()) return; await addPetCareRecord({ petId: p.id, date: todayStr(), kind: "feeding", note }); setNotice(`Care logged for ${p.name}.`); }}>Log care today</button>
                  <button className="btn btn-ghost btn-sm !px-2 text-[var(--muted)]" aria-label={`Delete ${p.name}`} onClick={async()=>{ if(confirm(`Remove pet "${p.name}"?`)) await deletePet(p.id); }}><Trash2 size={15}/></button>
                </div>
                <p className="text-sm text-[var(--muted)] mt-0.5">{p.nextVetDate ? `Next vet ${p.nextVetDate} · ` : ""}{p.feedingSchedule ? `${p.feedingSchedule} · ` : ""}{mine.length} care record(s){mine[0] ? ` · latest ${mine[0].date}` : ""}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
