"use client";

import { useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { createEvent, createChore, createShoppingItem, createTransaction, createBill, createNote, createMealPlanEntry } from "@/lib/services";
import { apiBase } from "@/lib/api";
import { db, getActiveHouseholdIdSync } from "@/lib/db";
import { Paperclip, Camera, Mic, Send, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatMoneyMinor } from "@household/shared";
import { parseReceiptText, runOcr } from "@/lib/ocr";

type ChatMsg = { role: "user" | "assistant"; text: string };

export function Composer() {
  const { composerDraft, setComposerDraft, prefs } = useAppStore();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: "assistant", text: "Hi! I can add events, chores, shopping items, bills, expenses, notes — and answer simple questions about your household. Try: “Add milk to shopping”." }
  ]);
  const listRef = useRef<HTMLDivElement>(null);
  const mobileListRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<PendingAction | null>(null);

  useEffect(() => { if (composerDraft) { setInput(composerDraft); setComposerDraft(""); setOpen(true); } }, [composerDraft, setComposerDraft]);
  useEffect(() => { const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches; for (const r of [listRef, mobileListRef]) r.current?.scrollTo({ top: r.current.scrollHeight, behavior: smooth ? "smooth" : "auto" }); }, [messages, open]);
  useEffect(() => { if (!open) return; const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [open]);
  function handleVoice() { startVoice((text) => { setInput((prev) => prev ? prev + " " + text : text); setOpen(true); }, (msg) => setMessages((m) => [...m, { role: "assistant", text: msg }])); }
  function notifyAssistant(msg: string) { setMessages((m) => [...m, { role: "assistant", text: msg }]); setOpen(true); }

  async function handleSubmit(text?: string) {
    const value = (text ?? input).trim();
    if (!value || busy) return;
    setInput("");
    setOpen(true);
    setMessages(m => [...m, { role: "user", text: value }]);
    setBusy(true);
    try {
      const lowered = value.toLowerCase().trim();
      if (pendingRef.current && /^(confirm|yes|save it)\.?$/.test(lowered)) {
        const pending = pendingRef.current;
        pendingRef.current = null;
        const reply = await pending.run();
        setMessages(m => [...m, { role: "assistant", text: reply }]);
        return;
      }
      if (pendingRef.current && /^(cancel|no|stop)\.?$/.test(lowered)) {
        const label = pendingRef.current.label;
        pendingRef.current = null;
        setMessages(m => [...m, { role: "assistant", text: `Cancelled — nothing was saved (${label}).` }]);
        return;
      }
      pendingRef.current = null;
      const reply = await runAssistantCommand(value, pendingRef);
      setMessages(m => [...m, { role: "assistant", text: reply }]);
    } catch (err: any) {
      setMessages(m => [...m, { role: "assistant", text: `I couldn’t do that: ${err?.message || "unknown error"}.` }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* Mobile: compact FAB + bottom sheet (above the floating nav) */}
      <div className="md:hidden">
        {!open && (
          <button type="button" aria-label="Open household assistant" aria-haspopup="dialog" onClick={() => setOpen(true)} className="fixed right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] shadow-float active:scale-95" style={{ bottom: "calc(5.75rem + env(safe-area-inset-bottom, 0px))" }}><Sparkles size={22} /></button>
        )}
        {open && (
          <div role="dialog" aria-modal="true" aria-label="Household assistant" className="fixed inset-0 z-50">
            <button type="button" aria-label="Close assistant" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
            <div className="card absolute inset-x-3 shadow-float flex max-h-[calc(100dvh-6.25rem-env(safe-area-inset-bottom,0px))] flex-col overflow-hidden rounded-[1.75rem]" style={{ bottom: "calc(5.25rem + env(safe-area-inset-bottom, 0px))" }}>
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)]">
                <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]"><Sparkles size={14} /></span><div><p className="text-sm font-semibold">Household assistant</p><p className="text-xs text-[var(--muted)]">Local-first · actions save to your household</p></div></div>
                <button type="button" className="btn btn-ghost btn-sm !px-2" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
              </div>
              <div ref={mobileListRef} className="sheet-scroll min-h-0 flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
                {messages.map((m, i) => (<div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}><div className={cn("max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words", m.role === "user" ? "bg-[var(--accent)] text-[var(--accent-contrast)] rounded-br-md" : "bg-[var(--surface-2)] border border-[var(--line)] text-[var(--ink)] rounded-bl-md")}>{m.text}</div></div>))}
                {busy && <div className="text-xs text-[var(--muted)]">Thinking…</div>}
              </div>
              <div className="flex items-center gap-1 border-t border-[var(--line)] p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
                <button type="button" className="btn btn-ghost !px-3 !py-3" aria-label="Attach image or file" onClick={() => handleAttach("file", notifyAssistant)}><Paperclip size={18} /></button>
                <button type="button" className="btn btn-ghost !px-3 !py-3" aria-label="Camera" onClick={() => handleAttach("camera", notifyAssistant)}><Camera size={18} /></button>
                <input aria-label="Ask the household assistant" autoFocus className="input !min-h-[44px] flex-1 min-w-0" placeholder="Add an event or ask anything" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(); } }} />
                <button type="button" className="btn btn-ghost !px-3 !py-3" aria-label="Voice input" onClick={handleVoice}><Mic size={18} /></button>
                <button type="button" className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-50" onClick={() => handleSubmit()} disabled={!input.trim() || busy} aria-label="Send"><Send size={17} /></button>
              </div>
            </div>
          </div>
        )}
      </div>
      {/* Desktop floating composer bar */}
      <div className="hidden md:block fixed left-1/2 -translate-x-1/2 z-40 w-[min(920px,calc(100vw-1rem))]" style={{ bottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}>
        {open && (
          <div className="mb-3 card overflow-hidden shadow-float">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)] bg-[var(--surface-2)]">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center"><Sparkles size={14}/></div>
                <div>
                  <p className="text-sm font-semibold">Household assistant</p>
                  <p className="text-xs text-[var(--muted)]">Local-first · actions save to your household</p>
                </div>
              </div>
              <button className="btn btn-ghost btn-sm !px-2" onClick={()=>setOpen(false)} aria-label="Close"><X size={16}/></button>
            </div>
            <div ref={listRef} className="sheet-scroll max-h-[320px] min-h-0 overflow-y-auto p-4 space-y-3" aria-live="polite">
              {messages.map((m, i) => (
                <div key={i} className={cn("flex", m.role==="user" ? "justify-end" : "justify-start")}>
                  <div className={cn("max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words", m.role==="user" ? "bg-[var(--accent)] text-[var(--accent-contrast)] rounded-br-md" : "bg-[var(--surface-2)] border border-[var(--line)] text-[var(--ink)] rounded-bl-md")}>
                    {m.text}
                  </div>
                </div>
              ))}
              {busy && <div className="text-xs text-[var(--muted)]">Thinking…</div>}
            </div>
          </div>
        )}

        <div className="glass rounded-full p-2 flex items-center gap-2 shadow-float">
          <button className="btn btn-ghost !px-3 !py-3" aria-label="Attach image or file" onClick={() => handleAttach("file", notifyAssistant)} title="Attach (import)"><Paperclip size={18}/></button>
          <button className="btn btn-ghost !px-3 !py-3 hidden sm:inline-flex" aria-label="Camera" onClick={() => handleAttach("camera", notifyAssistant)} title="Camera capture"><Camera size={18}/></button>
          <input
            className="flex-1 bg-transparent outline-none px-2 py-3 text-[15px] placeholder:text-[var(--muted)] min-w-0"
            placeholder="Add an event or ask anything"
            value={input}
            onChange={e=>setInput(e.target.value)}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(); } }}
          />
          <button className="btn btn-ghost !px-3 !py-3 hidden sm:inline-flex" aria-label="Voice input" onClick={() => handleVoice()} title="Voice (browser support)"><Mic size={18}/></button>
          <button className="h-11 w-11 flex-none rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center hover:opacity-90 disabled:opacity-50" onClick={() => handleSubmit()} disabled={!input.trim() || busy} aria-label="Send">
            <Send size={17} />
          </button>
        </div>
      </div>
    </>
  );
}

async function handleAttach(mode: "file" | "camera", notify: (msg: string) => void = () => {}) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = mode === "camera" ? "image/*" : "image/*,.pdf,.json,.backup";
  if (mode === "camera") (input as any).capture = "environment";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    // Backup files go through the encrypted import flow, never plain attach.
    if (file.name.endsWith(".backup") || file.name.endsWith(".json")) {
      notify(`Selected ${file.name}. Open Settings → Backup & Restore to import this file safely with its passphrase.`);
      return;
    }
    const isImage = file.type.startsWith("image/");
    if (isImage) {
      notify(`Reading ${file.name} with OCR…`);
      try {
        const rawText = await runOcr(file);
        const parsed = parseReceiptText(rawText);
        const household = await db.households.get(getActiveHouseholdIdSync());
        const currency = parsed.currency || household?.currency || "INR";
        const facts: string[] = [];
        if (parsed.merchant) facts.push(`Merchant: ${parsed.merchant}`);
        if (parsed.totalMinor != null) facts.push(`Detected total: ${formatMoneyMinor(parsed.totalMinor, currency)}`);
        if (parsed.taxMinor != null) facts.push(`Detected tax: ${formatMoneyMinor(parsed.taxMinor, currency)}`);
        if (parsed.date) facts.push(`Detected date: ${parsed.date}`);
        if (parsed.lineItems.length) facts.push(`Line items: ${parsed.lineItems.slice(0, 8).map(i => `${i.name} ${formatMoneyMinor(i.amountMinor, currency)}`).join("; ")}`);
        facts.push("Review these details before logging anything in Money — OCR can misread amounts.");
        const body = [
          facts.length ? facts.join("\n") : "",
          parsed.text ? `--- Extracted text ---\n${parsed.text.slice(0, 4000)}` : "(No text could be extracted from this image.)",
        ].filter(Boolean).join("\n\n");
        await createNote({ title: `Receipt: ${file.name}`, body, pinned: false, category: "Receipts" });
        notify(parsed.text
          ? `Saved a receipt note from ${file.name}.${facts.length ? ` ${facts.join(" · ")}.` : " No total/date was detected — check the note."} Log it in Money when ready.`
          : `Saved ${file.name} as a receipt note, but OCR found no readable text (blurry or low contrast?). You can log the amount manually in Money.`);
        return;
      } catch (err) {
        // OCR needs network access on first run (Tesseract.js core/language
        // data load lazily). Fall back to a metadata note, never fake a result.
        await createNote({ title: `Scanned receipt: ${file.name}`, body: `Attachment captured (${Math.round(file.size / 1024)} KB). OCR could not run: ${err instanceof Error ? err.message : "unknown error"}. OCR loads its engine/language data on first use and needs a connection then.`, pinned: false, category: "Receipts" });
        notify(`Captured ${file.name} and saved a receipt note, but OCR failed (${err instanceof Error ? err.message : "unknown error"}). OCR needs a connection on first use to load its engine. You can log the amount manually in Money.`);
        return;
      }
    }
    await createNote({ title: `Attachment: ${file.name}`, body: `Attachment captured (${Math.round(file.size / 1024)} KB, ${file.type || "unknown type"}). OCR supports images — attach a photo of the receipt for text extraction.`, pinned: false, category: "Receipts" });
    notify(`Captured ${file.name} and saved a note. OCR works on receipt photos (images); this file type was stored as metadata only.`);
  };
  input.click();
}

function startVoice(onText: (text: string) => void, onError: (msg: string) => void) {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SR) { onError("Voice input is not supported in this browser. You can still type your request."); return; }
  const rec = new SR();
  rec.lang = "en-IN";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onresult = (e: any) => { const text = e.results?.[0]?.[0]?.transcript; if (text) onText(text); };
  rec.onerror = () => onError("Voice capture failed. Please try again or type your request.");
  rec.start();
}

type PendingAction = { label: string; run: () => Promise<string> };
type AiAction = { tool: string; args: Record<string, unknown> };

/**
 * Assistant entry point: when an API with a configured AI provider is
 * connected, structured actions come from the server (validated there and
 * again by the service-layer schemas here). Otherwise the deterministic
 * local parser runs. Financial actions (transactions/bills) are NEVER
 * executed silently — they are held for an explicit "confirm" reply.
 */
async function runAssistantCommand(text: string, pendingRef: React.MutableRefObject<PendingAction | null>): Promise<string> {
  const base = apiBase();
  if (base) {
    try {
      const res = await fetch(`${base}/api/ai/command`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ text, householdId: getActiveHouseholdIdSync() }),
      });
      const body = await res.json().catch(() => null) as { ok?: boolean; actions?: AiAction[] } | null;
      if (res.ok && body?.ok && Array.isArray(body.actions) && body.actions.length) {
        return executeAiActions(body.actions, pendingRef);
      }
      // 501 (no provider configured) or empty: fall through to the local parser.
    } catch {
      // API unreachable: fall through to the local parser.
    }
  }
  return runLocalIntent(text, pendingRef);
}

async function executeAiActions(actions: AiAction[], pendingRef: React.MutableRefObject<PendingAction | null>): Promise<string> {
  const lines: string[] = [];
  const financial: AiAction[] = [];
  for (const action of actions) {
    const args = action.args ?? {};
    try {
      switch (action.tool) {
        case "create_event":
          await createEvent(args);
          lines.push(`Created event “${String(args.title ?? "event")}”.`);
          break;
        case "create_chore":
          await createChore(args);
          lines.push(`Created chore “${String(args.title ?? "chore")}”.`);
          break;
        case "add_shopping_item":
          await createShoppingItem({ name: String(args.name ?? "item"), quantity: args.quantity as string | undefined, unit: args.unit as string | undefined, category: (args.category as string) || "General" });
          lines.push(`Added “${String(args.name ?? "item")}” to your shopping list.`);
          break;
        case "add_note":
          await createNote(args);
          lines.push(`Saved note “${String(args.title ?? "note")}”.`);
          break;
        case "meal_plan":
          await createMealPlanEntry(args);
          lines.push(`Planned ${String(args.slot ?? "meal")} on ${String(args.date ?? "")}: ${String(args.title ?? "")}.`);
          break;
        case "search":
          lines.push(`Use Search (top bar) for “${String(args.query ?? "")}” — it searches events, chores, bills, shopping, notes and more across your household.`);
          break;
        case "summary": {
          const bills = (await db.bills.where("householdId").equals(getActiveHouseholdIdSync()).toArray()).filter(b => !b.deletedAt && b.status !== "paid");
          const chores = (await db.chores.where("householdId").equals(getActiveHouseholdIdSync()).toArray()).filter(c => !c.deletedAt && c.status !== "done");
          lines.push(`Summary: ${bills.length} unpaid bill(s), ${chores.length} open chore(s). Open Today for the full picture.`);
          break;
        }
        case "create_transaction":
        case "create_bill":
          financial.push(action);
          break;
        default:
          lines.push(`I don’t know how to “${action.tool}” yet — nothing was saved for that part.`);
      }
    } catch (err: any) {
      lines.push(`Couldn’t complete ${action.tool}: ${err?.message || "invalid details"}. Nothing was saved for that part.`);
    }
  }
  if (financial.length) {
    pendingRef.current = {
      label: financial.map(a => a.tool === "create_transaction" ? `a ${String(a.args.type ?? "transaction")}` : `bill “${String(a.args.name ?? "")}”`).join(", "),
      run: async () => {
        const done: string[] = [];
        for (const a of financial) {
          if (a.tool === "create_transaction") {
            const tx = await createTransaction(a.args);
            done.push(`Logged ${tx.type} of ${tx.amountMinor / 100} ${tx.currency} (${tx.description}).`);
          } else {
            const bill = await createBill(a.args);
            done.push(`Added bill “${bill.name}” due ${bill.dueDate}.`);
          }
        }
        return done.join("\n");
      },
    };
    lines.push(`Before I save financial entries (${pendingRef.current.label}) — reply “confirm” to save, or “cancel” to skip.`);
  }
  return lines.length ? lines.join("\n") : "I understood that, but there was nothing to save.";
}

async function runLocalIntent(text: string, pendingRef?: React.MutableRefObject<PendingAction | null>): Promise<string> {
  const t = text.trim();
  const lower = t.toLowerCase();
  const household = await db.households.get(getActiveHouseholdIdSync());
  const currency = household?.currency || "INR";

  // Add shopping items
  const shopMatch = lower.match(/^(?:add|buy|put)\s+(.+?)\s+(?:to|on)\s+(?:the\s+)?(?:shopping|grocery|list)/i) || lower.match(/^shopping:\s*(.+)/i);
  if (shopMatch) {
    const items = shopMatch[1].split(/,|\band\b/).map(s=>s.trim()).filter(Boolean);
    for (const name of items) await createShoppingItem({ name, category: guessCategory(name) });
    return `Added ${items.length} item${items.length===1?"":"s"} to the shopping list: ${items.join(", ")}.`;
  }

  // Log expense
  const expenseMatch = lower.match(/(?:add|log|spent|spend|paid)\s+(?:₹|rs\.?\s*|inr\s*)?(\d+(?:\.\d{1,2})?)\s+(?:for|on)\s+(.+)/i);
  if (expenseMatch) {
    const amountMinor = Math.round(parseFloat(expenseMatch[1]) * 100);
    const desc = expenseMatch[2].trim();
    const payload = { type: "expense" as const, amountMinor, currency, category: guessExpenseCategory(desc), description: desc, date: new Date().toISOString().slice(0,10) };
    if (pendingRef) {
      pendingRef.current = { label: `expense ${formatMoneyMinor(amountMinor, currency, "en-IN")} for “${desc}”`, run: async () => { await createTransaction(payload); return `Logged expense: ${formatMoneyMinor(amountMinor, currency, "en-IN")} for “${desc}”.`; } };
      return `Before I save that — log an expense of ${formatMoneyMinor(amountMinor, currency, "en-IN")} for “${desc}”? Reply “confirm” to save it, or “cancel”.`;
    }
    await createTransaction(payload);
    return `Logged expense: ${formatMoneyMinor(amountMinor, currency, "en-IN")} for “${desc}”.`;
  }

  // Add income
  const incomeMatch = lower.match(/(?:add|log|received|got)\s+(?:income\s+)?(?:₹|rs\.?\s*|inr\s*)?(\d+(?:\.\d{1,2})?)\s+(?:for|from)\s+(.+)/i);
  if (incomeMatch && lower.includes("income") || lower.match(/received\s+(?:₹|rs)/i)) {
    const amountMinor = Math.round(parseFloat(incomeMatch![1]) * 100);
    const desc = incomeMatch![2].trim();
    const payload = { type: "income" as const, amountMinor, currency, category: "Income", description: desc, date: new Date().toISOString().slice(0,10) };
    if (pendingRef) {
      pendingRef.current = { label: `income ${formatMoneyMinor(amountMinor, currency, "en-IN")} (${desc})`, run: async () => { await createTransaction(payload); return `Logged income: ${formatMoneyMinor(amountMinor, currency, "en-IN")} (${desc}).`; } };
      return `Before I save that — log income of ${formatMoneyMinor(amountMinor, currency, "en-IN")} (${desc})? Reply “confirm” to save it, or “cancel”.`;
    }
    await createTransaction(payload);
    return `Logged income: ${formatMoneyMinor(amountMinor, currency, "en-IN")} (${desc}).`;
  }

  // Bill
  const billMatch = lower.match(/(?:add|create)\s+(?:a\s+)?bill\s+(?:for\s+)?(.+?)\s+(?:of\s+)?(?:₹|rs\.?\s*|inr\s*)?(\d+(?:\.\d{1,2})?)\s+(?:due\s+)?(?:on\s+)?(\d{4}-\d{2}-\d{2}|tomorrow|today|next week)?/i);
  if (billMatch) {
    const name = billMatch[1].trim();
    const amountMinor = Math.round(parseFloat(billMatch[2]) * 100);
    const dueDate = parseLooseDate(billMatch[3] || "next week");
    if (pendingRef) {
      pendingRef.current = { label: `bill “${name}”`, run: async () => { await createBill({ name, amountMinor, currency, dueDate, provider: "" }); return `Added bill “${name}” for ${formatMoneyMinor(amountMinor, currency, "en-IN")}, due ${dueDate}.`; } };
      return `Before I save that — add a bill “${name}” for ${formatMoneyMinor(amountMinor, currency, "en-IN")}, due ${dueDate}? Reply “confirm” to save it, or “cancel”.`;
    }
    await createBill({ name, amountMinor, currency, dueDate, provider: "" });
    return `Added bill “${name}” for ${formatMoneyMinor(amountMinor, currency, "en-IN")}, due ${dueDate}.`;
  }

  // Chore
  const choreMatch = lower.match(/(?:add|create|remind)\s+(?:a\s+)?(?:chore\s+)?(?:to\s+)?(.+?)(?:\s+(?:tomorrow|today|on\s+\d{4}-\d{2}-\d{2}|every\s+\w+))?$/i);
  if (lower.startsWith("remind") || lower.startsWith("add chore") || lower.startsWith("create chore")) {
    const title = t.replace(/^(remind\s+(me|us|maria|sam|w)\s+to\s+|add\s+chore\s+|create\s+chore\s+)/i, "").trim();
    const dueDate = extractDateFromText(lower);
    const recurrence = extractRecurrence(lower);
    await createChore({ title: title || t, dueDate, recurrence, priority: "medium", assigneeIds: [] });
    return `Created chore “${title || t}”${dueDate ? ` for ${dueDate}` : ""}${recurrence ? ` (${recurrence})` : ""}.`;
  }

  // Event
  const eventMatch = lower.match(/(?:add|create|schedule)\s+(?:an?\s+)?(?:event\s+)?(.+?)\s+(?:on|at|tomorrow|today)\s*(.*)/i);
  if (lower.startsWith("schedule") || lower.startsWith("add event") || lower.startsWith("create event")) {
    const when = extractDateFromText(lower);
    const timeMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
    const start = new Date(when + "T09:00:00");
    if (timeMatch) {
      let h = parseInt(timeMatch[1],10);
      const m = parseInt(timeMatch[2]||"0",10);
      const ap = timeMatch[3];
      if (ap === "pm" && h < 12) h += 12;
      if (ap === "am" && h === 12) h = 0;
      start.setHours(h,m,0,0);
    }
    const end = new Date(start.getTime() + 60*60*1000);
    const title = t.replace(/^(schedule|add event|create event|add an event)\s*/i, "").replace(/\s+(today|tomorrow|on\s+\d{4}-\d{2}-\d{2}).*/i, "").trim() || "New event";
    await createEvent({ title, start: start.toISOString(), end: end.toISOString(), assigneeIds: [] });
    return `Scheduled “${title}” for ${start.toLocaleString()}.`;
  }

  // Note
  if (lower.startsWith("note:") || lower.startsWith("add note") || lower.startsWith("create note")) {
    const content = t.replace(/^(note:|add note|create note)\s*/i, "").trim();
    const title = content.split(/[.\n]/)[0].slice(0, 60) || "Note";
    await createNote({ title, body: content, pinned: false });
    return `Saved note “${title}”.`;
  }

  // Query: how much spent
  if (lower.includes("how much") && (lower.includes("spent") || lower.includes("spend"))) {
    const txs = (await db.transactions.where("householdId").equals(getActiveHouseholdIdSync()).toArray()).filter(x=>!x.deletedAt);
    const month = new Date().toISOString().slice(0,7);
    const spent = txs.filter(x=>x.type==="expense" && x.date.startsWith(month)).reduce((s,x)=>s+x.amountMinor,0);
    return `This month you’ve spent ${formatMoneyMinor(spent, currency, "en-IN")} across ${txs.filter(x=>x.type==="expense" && x.date.startsWith(month)).length} expenses.`;
  }

  // Query: what's due
  if (lower.includes("due") || lower.includes("bills this week") || lower.includes("what's due")) {
    const bills = (await db.bills.where("householdId").equals(getActiveHouseholdIdSync()).toArray()).filter(b=>!b.deletedAt && b.status!=="paid");
    if (bills.length === 0) return "No unpaid bills right now.";
    const lines = bills.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,5).map(b=>`• ${b.name} — ${formatMoneyMinor(b.amountMinor, currency, "en-IN")} (due ${b.dueDate}, ${b.status})`);
    return `Upcoming bills:\n${lines.join("\n")}`;
  }

  // Shopping query
  if (lower.includes("shopping list") || lower.includes("what's on the list")) {
    const items = (await db.shopping.where("householdId").equals(getActiveHouseholdIdSync()).toArray()).filter(i=>!i.deletedAt && !i.bought);
    if (items.length === 0) return "Your shopping list is empty.";
    return `On the list (${items.length}): ${items.map(i=>i.name).join(", ")}.`;
  }

  // Fallback: create a note as capture
  await createNote({ title: `Captured: ${t.slice(0,50)}`, body: t, pinned: false, category: "Inbox" });
  return `I saved that as a note (“Captured: ${t.slice(0,50)}”). I can also handle: “Add milk to shopping”, “Log ₹250 for coffee”, “Add bill electricity 2500 due 2026-01-05”, “Schedule dentist tomorrow 10am”, “Add chore clean kitchen tomorrow”, or “How much did we spend this month?”.`;
}

function guessCategory(name: string) {
  const n = name.toLowerCase();
  if (/milk|egg|cheese|yogurt|butter/.test(n)) return "Dairy";
  if (/bread|bun|cake/.test(n)) return "Bakery";
  if (/apple|banana|tomato|onion|potato|fruit|veg/.test(n)) return "Produce";
  if (/soap|detergent|clean|tissue/.test(n)) return "Household";
  return "Groceries";
}
function guessExpenseCategory(desc: string) {
  const d = desc.toLowerCase();
  if (/grocery|milk|vegetable|fruit|supermarket/.test(d)) return "Groceries";
  if (/uber|ola|metro|bus|fuel|petrol/.test(d)) return "Transport";
  if (/restaurant|dinner|lunch|coffee|cafe|food/.test(d)) return "Dining";
  if (/electric|water|internet|rent|bill/.test(d)) return "Bills";
  if (/medicine|doctor|pharmacy/.test(d)) return "Health";
  return "Household";
}
function parseLooseDate(input: string) {
  const lower = input.toLowerCase();
  const now = new Date();
  if (lower.includes("today")) return now.toISOString().slice(0,10);
  if (lower.includes("tomorrow")) { const d=new Date(now); d.setDate(d.getDate()+1); return d.toISOString().slice(0,10); }
  if (lower.includes("next week")) { const d=new Date(now); d.setDate(d.getDate()+7); return d.toISOString().slice(0,10); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(input.trim())) return input.trim();
  const d = new Date(now); d.setDate(d.getDate()+7); return d.toISOString().slice(0,10);
}
function extractDateFromText(lower: string) {
  const iso = lower.match(/\d{4}-\d{2}-\d{2}/);
  if (iso) return iso[0];
  const now = new Date();
  if (lower.includes("tomorrow")) { const d=new Date(now); d.setDate(d.getDate()+1); return d.toISOString().slice(0,10); }
  if (lower.includes("today")) return now.toISOString().slice(0,10);
  const days = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
  for (let i=0;i<days.length;i++){ if(lower.includes(days[i])) { const d=new Date(now); const diff=(i+7-d.getDay())%7 || 7; d.setDate(d.getDate()+diff); return d.toISOString().slice(0,10); } }
  return now.toISOString().slice(0,10);
}
function extractRecurrence(lower: string) {
  if (lower.includes("every day") || lower.includes("daily")) return "daily";
  const m = lower.match(/every\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i);
  if (m) return `weekly:${m[1].slice(0,3).toLowerCase()}`;
  if (lower.includes("every week") || lower.includes("weekly")) return "weekly";
  if (lower.includes("every month") || lower.includes("monthly")) return "monthly";
  return null;
}
