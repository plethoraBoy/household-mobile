"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveHouseholdIdSync } from "@/lib/db";
import { useAppStore } from "@/store/useAppStore";
import { createEvent, updateEvent, toggleChore, markBillPaid, computeBillStatus } from "@/lib/services";
import { cn, addDays, startOfDay, isSameDay, formatShortDay } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@heroui/react";
import { expandEventOccurrences } from "@household/shared";

type ViewMode = "three" | "week" | "month";
const HOUR_START = 6;
const HOUR_SLOT_PX = 72;

export function CalendarView() {
  const { openModal, selectedMemberId, setSelectedMemberId } = useAppStore();
  const members = useLiveQuery(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const household = useLiveQuery(() => db.households.get(getActiveHouseholdIdSync()), []);
  const events = useLiveQuery(() => db.events.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const chores = useLiveQuery(() => db.chores.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];
  const bills = useLiveQuery(() => db.bills.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) ?? [];

  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [mode, setMode] = useState<ViewMode>("three");
  const [dragId, setDragId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<Date>(() => startOfDay(new Date()));

  const days = useMemo(() => {
    const count = mode === "week" ? 7 : 3;
    const start = mode === "week" ? startOfWeek(anchor) : anchor;
    return Array.from({ length: count }, (_, i) => addDays(start, i));
  }, [anchor, mode]);

  // Month grid: 42 Mon-start cells covering the anchor month (adjacent-month days muted).
  const monthCells = useMemo(() => {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const start = startOfWeek(first);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [anchor]);

  const hours = Array.from({ length: 17 }, (_, i) => HOUR_START + i); // 6 AM - 10 PM

  const visibleEvents = events.filter(e => !e.deletedAt).filter(e => selectedMemberId === "all" ? true : e.assigneeIds.includes(selectedMemberId));

  function eventsForDay(day: Date) {
    const dayStart = startOfDay(day);
    const dayEnd = addDays(dayStart, 1);
    return visibleEvents
      .flatMap(e => expandEventOccurrences(e, dayStart.toISOString(), dayEnd.toISOString())
        .filter(o => isSameDay(new Date(o.start), day))
        .map(o => ({ ...e, start: o.start, end: o.end })))
      .sort((a,b)=>a.start.localeCompare(b.start));
  }

  function dayChores(day: Date) {
    const key = day.toISOString().slice(0,10);
    return chores.filter(c => !c.deletedAt && c.dueDate === key);
  }
  function dayBills(day: Date) {
    const key = day.toISOString().slice(0,10);
    return bills.filter(b => !b.deletedAt && b.dueDate === key && b.status !== "paid");
  }

  function gotoToday() { const t = startOfDay(new Date()); setAnchor(t); setSelectedDay(t); }
  function shiftMonth(d: Date, delta: number) {
    const target = new Date(d.getFullYear(), d.getMonth() + delta, 1);
    const daysInTarget = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    return startOfDay(new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), daysInTarget)));
  }
  function prev() {
    if (mode === "month") { setAnchor(d => shiftMonth(d, -1)); setSelectedDay(d => shiftMonth(d, -1)); }
    else setAnchor(d => addDays(d, mode === "week" ? -7 : -3));
  }
  function next() {
    if (mode === "month") { setAnchor(d => shiftMonth(d, 1)); setSelectedDay(d => shiftMonth(d, 1)); }
    else setAnchor(d => addDays(d, mode === "week" ? 7 : 3));
  }

  const rangeLabel = mode === "month"
    ? anchor.toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : days.length > 1
      ? `${days[0].toLocaleDateString("en-US",{month:"long", day:"numeric"})} – ${days[days.length-1].toLocaleDateString("en-US",{month:"long", day:"numeric", year:"numeric"})}`
      : days[0].toLocaleDateString("en-US",{month:"long", day:"numeric", year:"numeric"});

  async function handleDrop(day: Date, hour: number) {
    if (!dragId) return;
    const ev = events.find(e => e.id === dragId);
    if (!ev) return;
    const start = new Date(ev.start);
    const end = new Date(ev.end);
    const duration = Math.max(30*60000, end.getTime() - start.getTime());
    const newStart = new Date(day);
    newStart.setHours(hour, 0, 0, 0);
    const newEnd = new Date(newStart.getTime() + duration);
    await updateEvent(ev.id, { start: newStart.toISOString(), end: newEnd.toISOString() });
    setDragId(null);
  }

  function layoutForDay(dayEvents: typeof visibleEvents) {
    // simple column layout: sort by start, stack overlaps
    const sorted = [...dayEvents].sort((a,b)=>a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    return sorted.map((e) => {
      const start = new Date(e.start);
      const end = new Date(e.end);
      const startMin = start.getHours() * 60 + start.getMinutes();
      const endMin = Math.max(startMin + 30, end.getHours() * 60 + end.getMinutes());
      const top = ((startMin - HOUR_START * 60) / 60) * HOUR_SLOT_PX;
      const height = Math.max(36, ((endMin - startMin) / 60) * HOUR_SLOT_PX);
      return { e, top, height };
    });
  }

  const now = new Date();
  const showNow = days.some(d => isSameDay(d, now));
  const nowTop = ((now.getHours() * 60 + now.getMinutes() - HOUR_START * 60) / 60) * HOUR_SLOT_PX;

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[var(--muted)] uppercase tracking-wide">{household?.name || "Household"} calendar</p>
          <h1 className="mt-2 text-[2rem] leading-[1.05] sm:text-4xl md:text-5xl font-semibold tracking-tight display-serif">{rangeLabel}</h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-[var(--surface-2)] border border-[var(--line)] rounded-full p-1" role="group" aria-label="Calendar view mode">
            <button onClick={() => setMode("three")} aria-pressed={mode==="three"} className={cn("px-3 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold", mode==="three" ? "bg-[var(--accent)] text-[var(--accent-contrast)]":"text-[var(--muted)]")}>3 days</button>
            <button onClick={() => setMode("week")} aria-pressed={mode==="week"} className={cn("px-3 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold", mode==="week" ? "bg-[var(--accent)] text-[var(--accent-contrast)]":"text-[var(--muted)]")}>Week</button>
            <button onClick={() => setMode("month")} aria-pressed={mode==="month"} className={cn("px-3 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold", mode==="month" ? "bg-[var(--accent)] text-[var(--accent-contrast)]":"text-[var(--muted)]")}>Month</button>
          </div>
          <div className="flex items-center gap-1 bg-[var(--surface-2)] border border-[var(--line)] rounded-full p-1">
            <button className="btn btn-ghost btn-sm !px-2" onClick={prev} aria-label="Previous"><ChevronLeft size={16}/></button>
            <button className="px-3 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold hover:bg-black/5" onClick={gotoToday}>Today</button>
            <button className="btn btn-ghost btn-sm !px-2" onClick={next} aria-label="Next"><ChevronRight size={16}/></button>
          </div>
          <div className="flex items-center gap-1 flex-wrap" role="group" aria-label="Filter by member">
            <button onClick={() => setSelectedMemberId("all")} aria-pressed={selectedMemberId==="all"} aria-label="Show everyone's events" className={cn("h-11 px-3 rounded-full text-xs font-bold border", selectedMemberId==="all"?"bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]":"bg-[var(--surface-2)] border-[var(--line)] text-[var(--muted)]")}>All</button>
            {members.map(m => (
              <button key={m.id} onClick={() => setSelectedMemberId(m.id)} aria-pressed={selectedMemberId===m.id} aria-label={`Show ${m.name}'s events`} className={cn("h-11 w-11 min-h-[44px] min-w-[44px] rounded-full text-[11px] font-bold border-2 transition-all", selectedMemberId===m.id?"ring-2 ring-[var(--ink)] ring-offset-1":"opacity-80 hover:opacity-100")} style={{backgroundColor:m.color, color:"white", borderColor:"white"}} title={m.name}>{m.initials}</button>
            ))}
          </div>
          <Button variant="primary" onPress={() => openModal({type:"event", defaultDate: anchor.toISOString().slice(0,10)})}><Plus size={16}/> Add event</Button>
        </div>
      </div>

      {/* Daily tasks strip (month mode uses the agenda panel below instead) */}
      {mode !== "month" && <div className="card p-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h3 className="font-semibold">Daily tasks</h3>
            <p className="text-xs text-[var(--muted)]">Bills, chores, and small things around the days you’re viewing.</p>
          </div>
        </div>
        <div className="overflow-x-auto no-scrollbar h-scroll" role="region" aria-label="Daily tasks by day. Scroll horizontally to see all days."><div className="grid gap-3" style={{gridTemplateColumns:`repeat(${days.length}, minmax(0,1fr))`, minWidth: days.length > 3 ? 620 : undefined}}>
          {days.map(day => {
            const dChores = dayChores(day);
            const dBills = dayBills(day);
            return (
              <div key={day.toISOString()} className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)] mb-2">{day.toLocaleDateString("en-US",{weekday:"short", day:"numeric"})}</p>
                <div className="flex flex-wrap gap-1.5">
                  {dChores.slice(0,2).map(c => (
                    <span key={c.id} className={cn("badge truncate max-w-full", c.status==="done"?"text-green-700":"")}>{c.status==="done"?"✓ ":""}{c.title}</span>
                  ))}
                  {dBills.slice(0,1).map(b => (
                    <span key={b.id} className="badge text-amber-700 border-amber-200 bg-amber-50 truncate max-w-full">{b.name}</span>
                  ))}
                  {dChores.length===0 && dBills.length===0 && <span className="text-xs text-[var(--muted)]">—</span>}
                </div>
              </div>
            );
          })}
        </div></div>
      </div>}

      {/* Month view: compact grid (always fits small screens) + selected-day agenda */}
      {mode === "month" && (<>
        <div className="card p-3 sm:p-5" role="region" aria-label="Month calendar. Tap a day to see its agenda.">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)] mb-2" aria-hidden="true">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {monthCells.map(day => {
              const inMonth = day.getMonth() === anchor.getMonth();
              const isToday = isSameDay(day, new Date());
              const isSelected = isSameDay(day, selectedDay);
              const evs = eventsForDay(day);
              const chs = dayChores(day).filter(c => c.status !== "done");
              const bls = dayBills(day);
              const total = evs.length + chs.length + bls.length;
              const label = `${day.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}${evs.length ? `, ${evs.length} event${evs.length === 1 ? "" : "s"}` : ""}${chs.length ? `, ${chs.length} chore${chs.length === 1 ? "" : "s"}` : ""}${bls.length ? `, ${bls.length} bill${bls.length === 1 ? "" : "s"} due` : ""}`;
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  aria-label={label}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedDay(startOfDay(day))}
                  className={cn("min-h-[52px] sm:min-h-[72px] rounded-xl border p-1.5 flex flex-col items-start gap-1 text-left transition-colors", isSelected ? "border-[var(--accent)] bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]" : "border-transparent hover:bg-black/[0.03]", !inMonth && "opacity-45")}
                >
                  <span className={cn("text-sm tabular-nums inline-flex h-7 w-7 items-center justify-center rounded-full", isToday && "bg-[var(--accent)] text-[var(--accent-contrast)] font-bold")}>{day.getDate()}</span>
                  <span className="flex items-center gap-1 flex-wrap" aria-hidden="true">
                    {evs.slice(0, 3).map(e => <span key={e.id} className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />)}
                    {chs.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-green-600" />}
                    {bls.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                    {total > 3 && <span className="text-[10px] text-[var(--muted)]">+{total - 3}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="card p-4 sm:p-5" aria-live="polite">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <h3 className="font-semibold">{selectedDay.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</h3>
              <p className="text-xs text-[var(--muted)]">{isSameDay(selectedDay, new Date()) ? "Today · " : ""}Events, chores and bills for this day.</p>
            </div>
            <Button variant="primary" onPress={() => openModal({ type: "event", defaultDate: selectedDay.toISOString().slice(0, 10) })}><Plus size={16} /> Add event</Button>
          </div>
          <div className="mt-3 space-y-2">
            {eventsForDay(selectedDay).map(e => (
              <button key={`${e.id}:${e.start}`} type="button" onClick={() => openModal({ type: "event", id: e.id })} className="w-full text-left flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2.5 min-h-[44px]">
                <span className="h-9 w-1 rounded-full flex-none" style={{ background: e.color || "#F2DCCF" }} aria-hidden="true" />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">{e.title}</span>
                  <span className="block text-xs text-[var(--muted)] truncate">{new Date(e.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} – {new Date(e.end).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}{e.location ? ` · ${e.location}` : ""}</span>
                </span>
              </button>
            ))}
            {dayChores(selectedDay).map(c => (
              <label key={c.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] px-3 py-2.5 min-h-[44px] cursor-pointer">
                <input type="checkbox" checked={c.status === "done"} onChange={() => toggleChore(c.id)} aria-label={`Mark chore ${c.title} ${c.status === "done" ? "not done" : "done"}`} className="h-5 w-5 flex-none accent-[var(--accent)]" />
                <span className={cn("flex-1 min-w-0 text-sm truncate", c.status === "done" && "line-through text-[var(--muted)]")}>{c.title}</span>
                <span className="badge flex-none">Chore</span>
              </label>
            ))}
            {dayBills(selectedDay).map(b => (
              <div key={b.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] px-3 py-2.5 min-h-[44px] flex-wrap">
                <span className="flex-1 min-w-0 text-sm truncate">{b.name}</span>
                <span className="badge text-amber-700 border-amber-200 bg-amber-50 flex-none">{computeBillStatus(b.dueDate, false, household?.timezone)}</span>
                <button type="button" className="btn btn-ghost btn-sm flex-none" onClick={() => markBillPaid(b.id)}>Mark paid</button>
              </div>
            ))}
            {eventsForDay(selectedDay).length === 0 && dayChores(selectedDay).length === 0 && dayBills(selectedDay).length === 0 && (
              <p className="py-6 text-center text-sm text-[var(--muted)]">Nothing scheduled for this day yet. Tap “Add event” to plan something.</p>
            )}
          </div>
        </div>
      </>)}

      {/* Calendar time grid — week mode scrolls sideways inside its region on narrow screens; 3-day mode fits */}
      {mode !== "month" && (
      <div className="card p-0 h-scroll" role="region" aria-label="Calendar time grid. Scroll horizontally to see all days.">
        <div style={{ minWidth: mode === "week" ? 720 : undefined }}>
          {/* Day headers */}
          <div className="grid border-b border-[var(--line)]" style={{gridTemplateColumns:`clamp(48px, 16vw, 80px) repeat(${days.length}, minmax(0,1fr))`}}>
            <div className="p-4 text-xs text-[var(--muted)]"> </div>
            {days.map(day => {
              const isToday = isSameDay(day, new Date());
              return (
                <div key={day.toISOString()} className="p-4 border-l border-[var(--line)]">
                  <p className="text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">{formatShortDay(day)}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className={cn("text-2xl font-semibold tabular-nums", isToday && "bg-[var(--accent)] text-[var(--accent-contrast)] h-10 w-10 rounded-full inline-flex items-center justify-center")}>{day.getDate()}</span>
                    {isToday && <span className="text-xs text-[var(--muted)]">Today</span>}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Grid body */}
          <div className="grid relative" style={{gridTemplateColumns:`clamp(48px, 16vw, 80px) repeat(${days.length}, minmax(0,1fr))`}}>
            {/* Time labels */}
            <div className="relative">
              {hours.map(h => (
                <div key={h} className="h-[72px] border-b border-[var(--line)] pr-3 pt-2 text-right text-[11px] text-[var(--muted)] tabular-nums">
                  {formatHour(h)}
                </div>
              ))}
            </div>
            {/* Day columns */}
            {days.map((day) => {
              const dayEvents = eventsForDay(day);
              const laidOut = layoutForDay(dayEvents);
              return (
                <div key={day.toISOString()} className="relative border-l border-[var(--line)]">
                  {hours.map(h => (
                    <div
                      key={h}
                      role="button"
                      tabIndex={0}
                      aria-label={`Add event on ${day.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} at ${formatHour(h)}`}
                      className="h-[72px] border-b border-[var(--line)] hover:bg-black/[0.015] transition-colors cursor-pointer"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDrop(day, h)}
                      onClick={() => { if (!dragId) openModal({type:"event", defaultDate: day.toISOString().slice(0,10), defaultTime: `${String(h).padStart(2, "0")}:00`}); }}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModal({type:"event", defaultDate: day.toISOString().slice(0,10), defaultTime: `${String(h).padStart(2, "0")}:00`}); } }}
                    />
                  ))}
                  {/* Events */}
                  {laidOut.map(({e, top, height}) => {
                    const owner = members.find(m => e.assigneeIds.includes(m.id));
                    return (
                      <button
                        key={`${e.id}:${e.start}`}
                        draggable={!e.recurrence}
                        onDragStart={() => setDragId(e.id)}
                        onDragEnd={() => setDragId(null)}
                        onClick={() => openModal({type:"event", id: e.id})}
                        className="absolute left-2 right-2 rounded-2xl p-3 text-left shadow-sm border border-white/50 overflow-hidden hover:brightness-[0.98] transition-all"
                        style={{ top: Math.max(0, top + 4), height: height - 8, background: e.color || "#F2DCCF" }}
                        title={e.title}
                      >
                        <p className="text-[11px] font-semibold text-[#5f554f] tabular-nums">
                          {new Date(e.start).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})} – {new Date(e.end).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-[#2b2725] leading-snug line-clamp-2">{e.title}</p>
                        {e.location && <p className="mt-1 text-[11px] text-[#6d625d] truncate">{e.location}</p>}
                        {owner && (
                          <span className="absolute bottom-2 right-2 h-6 w-6 rounded-full flex items-center justify-center text-white text-[9px] font-bold border border-white/70" style={{backgroundColor: owner.color}}>{owner.initials}</span>
                        )}
                      </button>
                    );
                  })}
                  {/* Now indicator */}
                  {showNow && isSameDay(day, now) && nowTop >= 0 && nowTop <= hours.length * 72 && (
                    <div className="absolute left-0 right-0 pointer-events-none z-10" style={{ top: nowTop }}>
                      <div className="flex items-center">
                        <div className="h-2.5 w-2.5 rounded-full bg-[#D96C6C] -ml-1" />
                        <div className="h-[2px] flex-1 bg-[#D96C6C]" />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      )}
      <p className="text-xs text-[var(--muted)]">Tip: tap a time slot (or focus it and press Enter) to create an event at that hour. Drag an event to another slot to reschedule. Click an event to edit. In Month view, tap a day to see its agenda.</p>
    </div>
  );
}

function startOfWeek(d: Date) {
  const x = startOfDay(d);
  const day = x.getDay(); // 0 sun
  const diff = (day === 0 ? -6 : 1) - day; // Monday start
  return addDays(x, diff);
}
function formatHour(h: number) {
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${ampm}`;
}



