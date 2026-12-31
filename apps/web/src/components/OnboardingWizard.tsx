"use client";

import { useEffect, useMemo, useState } from "react";
import { db, DEFAULT_HOUSEHOLD_ID, getMeta, setMeta } from "@/lib/db";
import { savePreferences, createBill, createChore, createShoppingItem, updateHousehold } from "@/lib/services";
import { cn } from "@/lib/utils";
import { ChevronLeft, Plus, Check, ShieldCheck } from "lucide-react";
import { ModuleSelector } from "@/lib/modules";
import { useAppStore, type ModuleId } from "@/store/useAppStore";
import { getPreferences } from "@/lib/services";
import { Input } from "@heroui/react";

type Step = 1 | 2 | 3 | 4 | 5 | 6;

const COLORS = [
  { id: "sky", name: "Sky Blue", value: "#6E9CF6" },
  { id: "coral", name: "Soft Coral", value: "#F0A07D" },
  { id: "green", name: "Meadow Green", value: "#76C163" },
  { id: "lavender", name: "Lavender", value: "#B688FA" },
  { id: "amber", name: "Warm Amber", value: "#E0A944" },
  { id: "teal", name: "Teal", value: "#55C9C1" },
];

const CURRENCIES = [
  { code: "INR", label: "₹ Indian rupee", symbol: "₹" },
  { code: "USD", label: "$ US dollar", symbol: "$" },
  { code: "EUR", label: "€ Euro", symbol: "€" },
  { code: "GBP", label: "£ British pound", symbol: "£" },
  { code: "AUD", label: "A$ Australian dollar", symbol: "A$" },
  { code: "CAD", label: "C$ Canadian dollar", symbol: "C$" },
];

const UNITS = [
  { id: "metric", label: "Metric (kg, L)" },
  { id: "imperial", label: "Imperial (lb, gal)" },
];

const PRESET_CHORES = ["Trash", "Dishes", "Laundry", "Plants"];
const PRESET_SHOPPING = ["Milk", "Eggs", "Coffee", "Bread", "Bananas"];
const DAYS = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];


export function OnboardingWizard({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>(1);
  const [name, setName] = useState("Rocky");
  const [color, setColor] = useState(COLORS[0].value);
  const [houseName, setHouseName] = useState("Rocky's house");
  const [currency, setCurrency] = useState("INR");
  const [units, setUnits] = useState("metric");
  const [income, setIncome] = useState("");
  const [rent, setRent] = useState("");
  const [dueDay, setDueDay] = useState("1st");
  const [chores, setChores] = useState<string[]>(["Trash", "Dishes"]);
  const [choreDays, setChoreDays] = useState<Record<string, string>>({ Trash: "Sat", Dishes: "Daily" });
  const [customChore, setCustomChore] = useState("");
  const [shopping, setShopping] = useState<string[]>(["Milk", "Eggs"]);
  const [customShopping, setCustomShopping] = useState("");
  const [customNav, setCustomNav] = useState<ModuleId>("money");
  const [hydrated, setHydrated] = useState(false);
  const setPrefs = useAppStore((s) => s.setPrefs);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    (async () => {
      try { const prefs = await getPreferences(); if (prefs?.customNav) { setCustomNav(prefs.customNav as ModuleId); setPrefs({ customNav: prefs.customNav as ModuleId }); } } catch {}
      const draft = await getMeta<any>("onboarding_draft");
      if (draft) {
        if (draft.name) setName(draft.name);
        if (draft.color) setColor(draft.color);
        if (draft.houseName) setHouseName(draft.houseName);
        if (draft.currency) setCurrency(draft.currency);
        if (draft.units) setUnits(draft.units);
        if (draft.income !== undefined) setIncome(draft.income);
        if (draft.rent !== undefined) setRent(draft.rent);
        if (draft.dueDay) setDueDay(draft.dueDay);
        if (draft.chores) setChores(draft.chores);
        if (draft.choreDays) setChoreDays(draft.choreDays);
        if (draft.shopping) setShopping(draft.shopping);
        if (draft.customNav) setCustomNav(draft.customNav);
      }
      setHydrated(true);
    })();
  }, [setPrefs]);

  useEffect(() => {
    if (!hydrated) return;
    setMeta("onboarding_draft", { name, color, houseName, currency, units, income, rent, dueDay, chores, choreDays, shopping, customNav }).catch(()=>{});
  }, [hydrated,name,color,houseName,currency,units,income,rent,dueDay,chores,choreDays,shopping,customNav]);

  function selectNav(id: ModuleId) { setCustomNav(id); setPrefs({ customNav: id }); savePreferences({ customNav: id }).catch(() => {}); }

  const symbol = CURRENCIES.find(c=>c.code===currency)?.symbol || "₹";
  const initial = (name.trim()[0] || "R").toUpperCase();

  function toggleChore(item: string) {
    setChores(prev => prev.includes(item) ? prev.filter(x=>x!==item) : [...prev, item]);
    setChoreDays(prev => prev[item] ? prev : { ...prev, [item]: "Sat" });
  }
  function addCustomChore() {
    const v = customChore.trim();
    if (!v) return;
    if (!chores.includes(v)) setChores(p => [...p, v]);
    setChoreDays(p => ({ ...p, [v]: "Sat" }));
    setCustomChore("");
  }
  function toggleShopping(item: string) {
    setShopping(prev => prev.includes(item) ? prev.filter(x=>x!==item) : [...prev, item]);
  }
  function addCustomShopping() {
    const v = customShopping.trim();
    if (!v) return;
    if (!shopping.includes(v)) setShopping(p => [...p, v]);
    setCustomShopping("");
  }

  function next() { setStep(s => Math.min(6, s + 1) as Step); }
  function back() { setStep(s => Math.max(1, s - 1) as Step); }

  async function finish() {
    setSaving(true);
    setSaveError("");
    try {
      // Apply household identity
      await updateHousehold(DEFAULT_HOUSEHOLD_ID, { name: houseName.trim() || "My house", currency });
      // Update "you" member
      const members = await db.members.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray();
      const you = members.find(m => m.isYou) || members[0];
      if (you) {
        await db.members.put({ ...you, name: name.trim() || "You", initials: (name.trim()[0] || "Y").toUpperCase(), color });
      }
      // Save prefs
      await savePreferences({ customNav: customNav as any, locale: currency === "INR" ? "en-IN" : "en-US" });
      await setMeta("units", units);

      // Money setup
      const rentMinor = Math.round(parseFloat(rent.replace(/,/g,"") || "0") * 100);
      if (rentMinor > 0) {
        const existingBills = await db.bills.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray();
        const hasRent = existingBills.some(b => !b.deletedAt && b.name.toLowerCase().includes("rent"));
        if (!hasRent) {
          const dayNum = dueDay === "Last day" ? "28" : dueDay.replace(/\D/g,"") || "1";
          const dueDate = new Date(); dueDate.setDate(parseInt(dayNum,10));
          if (dueDate < new Date()) dueDate.setMonth(dueDate.getMonth()+1);
          const dd = dueDate.toISOString().slice(0,10);
          await createBill({ name: "Rent / Mortgage", amountMinor: rentMinor, currency, dueDate: dd, recurrence: "monthly", provider: "Housing" });
        }
      }
      const incomeMinor = Math.round(parseFloat(income.replace(/,/g,"") || "0") * 100);
      if (incomeMinor > 0) {
        await setMeta("monthly_income_minor", incomeMinor);
      }

      // Chores
      const existingChores = await db.chores.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray();
      for (const c of chores) {
        if (existingChores.some(ec => !ec.deletedAt && ec.title.toLowerCase() === c.toLowerCase())) continue;
        const day = choreDays[c] || "Sat";
        const recurrence = day === "Daily" ? "daily" : `weekly:${day.slice(0,3).toLowerCase()}`;
        await createChore({ title: c, assigneeIds: you ? [you.id] : [], priority: "medium", recurrence, dueDate: null });
      }
      // Shopping
      const existingShop = await db.shopping.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray();
      for (const s of shopping) {
        if (existingShop.some(es => !es.deletedAt && es.name.toLowerCase() === s.toLowerCase())) continue;
        await createShoppingItem({ name: s, category: guessCat(s) });
      }

      await setMeta("onboarding_completed", true);
      await setMeta("onboarding_completed_at", new Date().toISOString());
      onDone();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "We couldn't finish setting up your household. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-[100dvh] text-[#F5F0EB] relative overflow-hidden" style={{ background: "#0D0C0C" }}>
      <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(900px 500px at 70% 20%, rgba(196,120,60,0.18), transparent 60%), radial-gradient(700px 500px at 20% 80%, rgba(196,120,60,0.10), transparent 60%), linear-gradient(180deg, #0D0C0C 0%, #141110 100%)" }} />
      <div className="relative mx-auto max-w-3xl px-5 py-8 md:py-12 min-h-[100dvh] flex flex-col">
        {/* Top */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            {step > 1 ? (
              <button onClick={back} className="h-10 w-10 rounded-full border border-white/15 flex items-center justify-center hover:bg-white/5" aria-label="Back"><ChevronLeft size={18}/></button>
            ) : <div className="h-10 w-10" />}
            <div className="flex items-center gap-2 text-sm text-white/70">
              <BrandMark />
              <span className="tracking-wide">Household</span>
            </div>
          </div>
          {step === 6 && (
            <div className="h-10 w-10 rounded-full flex items-center justify-center text-white font-bold" style={{backgroundColor: color}}>{initial}</div>
          )}
        </div>

        <div className="flex-1 flex flex-col justify-center max-w-2xl">
          {step === 1 && (
            <div className="space-y-8">
              <div>
                <h1 className="text-[2.2rem] leading-[1.05] sm:text-5xl md:text-6xl font-semibold tracking-tight display-serif text-white">Make it yours.</h1>
                <p className="mt-4 text-lg text-white/65">Your name and your color, so the house knows who&apos;s who.</p>
              </div>
              <div className="flex items-center gap-5">
                <div className="relative">
                  <div className="h-24 w-24 rounded-full flex items-center justify-center text-4xl font-semibold text-white" style={{backgroundColor: color}}>{initial}</div>
                  <div className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-white text-[#1A1A1D] flex items-center justify-center text-lg font-bold shadow">+</div>
                </div>
                <div>
                  <p className="font-medium">Add a photo</p>
                  <p className="text-sm text-white/50">Optional</p>
                </div>
              </div>
              <div className="space-y-4">
                <DarkField label="Name"><Input variant="secondary" className="dark-input" value={name} onChange={e=>{ setName(e.target.value); if (!houseName || houseName.endsWith("'s house")) setHouseName(`${e.target.value || "My"}'s house`); }} placeholder="Your name" /></DarkField>
                <div>
                  <p className="text-xs font-bold tracking-[0.18em] text-white/45 mb-3">YOUR COLOR</p>
                  <div className="flex gap-4 flex-wrap">
                    {COLORS.map(c => (
                      <button key={c.id} onClick={()=>setColor(c.value)} className="relative h-12 w-12 rounded-full transition-transform hover:scale-105" style={{backgroundColor:c.value}} aria-label={c.name} title={c.name}>
                        {color===c.value && <span className="absolute inset-0 rounded-full ring-2 ring-white ring-offset-2 ring-offset-[#141110] flex items-center justify-center"><Check size={18} className="text-white"/></span>}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-sm text-white/45">Your light in the mark, your face, your chores.</p>
                </div>
                <DarkField label="House"><Input variant="secondary" className="dark-input" value={houseName} onChange={e=>setHouseName(e.target.value)} placeholder="House name" /></DarkField>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <DarkField label="MONEY"><select className="dark-input" value={currency} onChange={e=>setCurrency(e.target.value)}>{CURRENCIES.map(c=><option key={c.code} value={c.code} style={{color:"#111"}}>{c.label}</option>)}</select></DarkField>
                  <DarkField label="UNITS"><select className="dark-input" value={units} onChange={e=>setUnits(e.target.value)}>{UNITS.map(u=><option key={u.id} value={u.id} style={{color:"#111"}}>{u.label}</option>)}</select></DarkField>
                </div>
                <p className="text-sm text-white/40">You can change these later in Profile.</p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8">
              <div>
                <h1 className="text-[2.2rem] leading-[1.05] sm:text-5xl md:text-6xl font-semibold tracking-tight display-serif text-white">Money, each month.</h1>
                <p className="mt-4 text-lg text-white/65">A rough number is fine.</p>
              </div>
              <div className="space-y-6">
                <div>
                  <p className="text-sm text-white/70 mb-2">You bring home</p>
                  <div className="flex items-center gap-3 border-b border-white/20 pb-3">
                    <span className="text-3xl text-white/70">{symbol}</span>
                    <Input variant="secondary" className="bg-transparent outline-none text-4xl font-light w-full tabular-nums" value={income} onChange={e=>setIncome(e.target.value)} placeholder="0" inputMode="numeric" />
                    <span className="text-white/45 whitespace-nowrap">a month</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">{[40000,60000,100000].map(v => <button key={v} onClick={()=>setIncome(String(v))} className="pill-option">{symbol}{v.toLocaleString("en-IN")}</button>)}<button className="pill-option pill-dashed" onClick={()=>{ const v=prompt("Monthly income amount"); if(v) setIncome(v.replace(/[^0-9.]/g,"")); }}>+ Other</button></div>
                </div>
                <div>
                  <p className="text-sm text-white/70 mb-2">Rent or mortgage</p>
                  <div className="flex items-center gap-3 border-b border-white/20 pb-3">
                    <span className="text-3xl text-white/70">{symbol}</span>
                    <Input variant="secondary" className="bg-transparent outline-none text-4xl font-light w-full tabular-nums" value={rent} onChange={e=>setRent(e.target.value)} placeholder="0" inputMode="numeric" />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">{[15000,25000,40000].map(v => <button key={v} onClick={()=>setRent(String(v))} className="pill-option">{symbol}{v.toLocaleString("en-IN")}</button>)}<button className="pill-option pill-dashed" onClick={()=>{ const v=prompt("Rent/mortgage amount"); if(v) setRent(v.replace(/[^0-9.]/g,"")); }}>+ Other</button></div>
                </div>
                <div>
                  <p className="text-sm text-white/70 mb-3">Day it is due</p>
                  <div className="flex flex-wrap gap-2">{["1st","5th","15th","Last day"].map(d => <button key={d} onClick={()=>setDueDay(d)} className={cn("pill-option", dueDay===d && "pill-option-active")}>{d}</button>)}</div>
                </div>
                <SecurityNote />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-8">
              <div>
                <h1 className="text-[2.2rem] leading-[1.05] sm:text-5xl md:text-6xl font-semibold tracking-tight display-serif text-white">What chores does the house have?</h1>
                <p className="mt-4 text-lg text-white/65">Pick them, then the day.</p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([...PRESET_CHORES, ...chores])).map(item => {
                    const sel = chores.includes(item);
                    return <button key={item} onClick={()=>toggleChore(item)} className={cn("pill-option", sel && "pill-option-active")}>{item}</button>;
                  })}
                  <div className="inline-flex items-center gap-2 pill-option pill-dashed">
                    <Plus size={14}/>
                    <Input variant="secondary" value={customChore} onChange={e=>setCustomChore(e.target.value)} onKeyDown={e=>{ if(e.key==="Enter"){e.preventDefault(); addCustomChore();}}} placeholder="Your own" className="bg-transparent outline-none w-24 placeholder:text-white/40" />
                  </div>
                </div>
                {chores.length > 0 && (
                  <div className="mt-5 space-y-3 border-t border-white/10 pt-4">
                    {chores.map(c => (
                      <div key={c} className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <span className="text-sm text-white/80 w-24">{c}</span>
                        <div className="flex flex-wrap gap-1.5">
                          {["Daily", ...DAYS].map(d => (
                            <button key={d} onClick={()=>setChoreDays(p=>({...p,[c]:d}))} className={cn("px-2.5 py-1.5 rounded-full text-xs border", (choreDays[c]||"Sat")===d ? "bg-white text-[#1A1A1D] border-white" : "border-white/15 text-white/60 hover:bg-white/5")}>{d}</button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <ChalkHouse />
              <SecurityNote />
            </div>
          )}

          {step === 4 && (
            <div className="space-y-8">
              <div>
                <h1 className="text-[2.2rem] leading-[1.05] sm:text-5xl md:text-6xl font-semibold tracking-tight display-serif text-white">Anything you need from the store?</h1>
                <p className="mt-4 text-lg text-white/65">Tap what is missing. It goes on the shared list.</p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([...PRESET_SHOPPING, ...shopping])).map(item => {
                    const sel = shopping.includes(item);
                    return <button key={item} onClick={()=>toggleShopping(item)} className={cn("pill-option", sel && "pill-option-active")}>{item}</button>;
                  })}
                  <div className="inline-flex items-center gap-2 pill-option pill-dashed">
                    <Plus size={14}/>
                    <Input variant="secondary" value={customShopping} onChange={e=>setCustomShopping(e.target.value)} onKeyDown={e=>{ if(e.key==="Enter"){e.preventDefault(); addCustomShopping();}}} placeholder="Your own" className="bg-transparent outline-none w-24 placeholder:text-white/40" />
                  </div>
                </div>
              </div>
              <ChalkHouse />
              <SecurityNote />
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[2.2rem] leading-[1.05] sm:text-5xl md:text-6xl font-semibold tracking-tight display-serif text-white">What do you open most?</h1>
                <p className="mt-4 text-lg text-white/65">It sits with your tabs. Hold it there to change it.</p>
              </div>
              <div className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-4 sm:p-5 shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
                <ModuleSelector variant="dark" value={customNav} onChange={selectNav} label="Choose your custom tab" />
              </div>
              <p className="text-center text-sm text-white/50">Every part of your household is included — pick the one you reach for most.</p>
              <ChalkHouse />
            </div>
          )}

          {step === 6 && (
            <div className="space-y-8">
              <div className="flex flex-col items-center text-center">
                <div className="h-20 w-20 rounded-full flex items-center justify-center text-3xl font-semibold text-white mb-6 shadow-lg" style={{backgroundColor: color}}>{initial}</div>
                <h1 className="text-[2.2rem] leading-[1.05] sm:text-5xl md:text-6xl font-semibold tracking-tight display-serif text-white">Here&apos;s your house.</h1>
                <p className="mt-4 text-lg text-white/65 max-w-lg">Your house is ready. Add the rest whenever you like.</p>
              </div>
              <div className="space-y-3">
                <SummaryCard label="RENT" value={rent ? `${symbol}${Number(rent.replace(/,/g,"")||0).toLocaleString("en-IN")} · due ${dueDay}` : "Not added yet"} sub={rent ? "Added to Bills" : "Add it in Money"} onClick={()=>setStep(2)} />
                <SummaryCard label="CHORES" value={chores.length > 0 ? `${chores.length} chores` : "Not added yet"} sub={chores.length > 0 ? chores.slice(0,3).join(", ") + (chores.length>3?"…":"") : "Add who does what"} onClick={()=>setStep(3)} />
                <SummaryCard label="SHOPPING LIST" value={shopping.length > 0 ? `${shopping.length} items` : "Not added yet"} sub={shopping.length > 0 ? shopping.slice(0,3).join(", ") + (shopping.length>3?"…":"") : "Add what you need"} onClick={()=>setStep(4)} />
              </div>
              <div className="flex justify-end pr-4"><ChalkCloudSun /></div>
            </div>
          )}
        </div>

        <div className="mt-10 pt-6">
          {saveError && <p role="alert" className="mb-4 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-100">{saveError}</p>}
          <button onClick={step === 6 ? finish : next} disabled={saving} className="w-full bg-white text-[#1A1A1D] rounded-full py-4 px-6 font-semibold text-lg flex items-center justify-center gap-3 hover:bg-[#F5F0EB] transition-colors disabled:opacity-60">
            <span className="inline-flex items-center justify-center h-7 w-7 rounded-md border border-[var(--accent)]/20"><BrandMark dark /></span>
            {saving ? "Setting up..." : "Continue"}
          </button>
          {step < 6 && <button onClick={()=>setStep(6)} className="w-full mt-3 text-sm text-white/45 hover:text-white/70">Skip for now</button>}
        </div>
      </div>

      <style jsx>{`
        .dark-input {
          width: 100%;
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(255,255,255,0.12);
          color: #F5F0EB;
          border-radius: 16px;
          padding: 0.95rem 1rem;
          outline: none;
        }
        .dark-input:focus { border-color: rgba(255,255,255,0.3); box-shadow: 0 0 0 4px rgba(255,255,255,0.04); }
        .pill-option {
          padding: 0.7rem 1.1rem;
          border-radius: 999px;
          border: 1px solid rgba(255,255,255,0.16);
          background: rgba(255,255,255,0.04);
          color: #F5F0EB;
          font-size: 0.95rem;
        }
        .pill-option:hover { background: rgba(255,255,255,0.08); }
        .pill-option-active { background: #F5F0EB; color: #1A1A1D; border-color: #F5F0EB; }
        .pill-dashed { border-style: dashed; color: rgba(245,240,235,0.75); }
      `}</style>
    </div>
  );
}

function DarkField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs font-bold tracking-[0.16em] text-white/45 mb-2">{label}</span>{children}</label>;
}
function SecurityNote() {
  return <p className="flex items-start gap-2 text-sm text-white/45"><ShieldCheck size={15} className="mt-0.5 flex-none" /><span>Relax, only your house sees this. <span className="underline underline-offset-2">Privacy</span></span></p>;
}
function SummaryCard({ label, value, sub, onClick }: { label: string; value: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="w-full text-left rounded-3xl border border-white/10 bg-white/[0.04] p-5 hover:bg-white/[0.07] transition-colors">
      <p className="text-xs font-bold tracking-[0.18em] text-white/45">{label}</p>
      <p className="mt-2 text-xl font-medium text-white">{value}</p>
      <p className="mt-1 text-sm text-white/50">{sub}</p>
    </button>
  );
}
function BrandMark({ dark }: { dark?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={dark?"text-[#1A1A1D]":"text-white/80"}>
      <path d="M3 10.5L12 3l9 7.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M5.5 9.8V21h13V9.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M10 21v-5h4v5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}
function ChalkHouse() {
  return (
    <div className="flex justify-center py-2 opacity-80" aria-hidden>
      <svg width="280" height="140" viewBox="0 0 280 140" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M70 70 L140 20 L210 70" stroke="rgba(245,240,235,0.75)" strokeWidth="2" strokeLinecap="round"/>
        <path d="M85 62 V120 H195 V62" stroke="rgba(245,240,235,0.75)" strokeWidth="2" strokeLinecap="round"/>
        <path d="M130 120 V88 H150 V120" stroke="rgba(245,240,235,0.75)" strokeWidth="2" strokeLinecap="round"/>
        <path d="M170 45 V28 H182 V54" stroke="rgba(245,240,235,0.75)" strokeWidth="2" strokeLinecap="round"/>
        <path d="M20 120 C40 110, 60 125, 85 118" stroke="rgba(245,240,235,0.35)" strokeWidth="2" strokeLinecap="round"/>
        <path d="M195 118 C220 125, 240 110, 260 120" stroke="rgba(245,240,235,0.35)" strokeWidth="2" strokeLinecap="round"/>
        <path d="M30 105 C45 98, 55 98, 70 105" stroke="rgba(245,240,235,0.25)" strokeWidth="1.5" strokeLinecap="round"/>
        <path d="M210 105 C225 98, 235 98, 250 105" stroke="rgba(245,240,235,0.25)" strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="140" cy="102" r="3" fill="rgba(240,180,120,0.5)"/>
      </svg>
    </div>
  );
}
function ChalkCloudSun() {
  return (
    <svg width="120" height="80" viewBox="0 0 120 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <circle cx="78" cy="28" r="12" stroke="rgba(245,240,235,0.6)" strokeWidth="1.5"/>
      <path d="M78 10V6M78 50V46M60 28H56M100 28H96M64 14L61 11M95 45L92 42M92 14L95 11M61 45L64 42" stroke="rgba(245,240,235,0.45)" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M25 60 C15 60, 15 48, 28 48 C28 38, 45 38, 48 48 C60 45, 65 60, 55 62 H25Z" stroke="rgba(245,240,235,0.6)" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}
function guessCat(name: string) {
  const n = name.toLowerCase();
  if (/milk|egg|cheese|yogurt|butter/.test(n)) return "Dairy";
  if (/bread|bun|cake/.test(n)) return "Bakery";
  if (/banana|apple|tomato|onion|potato|fruit|veg/.test(n)) return "Produce";
  if (/coffee|tea/.test(n)) return "Pantry";
  return "Groceries";
}





