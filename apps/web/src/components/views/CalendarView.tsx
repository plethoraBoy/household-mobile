"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveHouseholdIdSync } from "@/lib/db";
import { useAppStore } from "@/store/useAppStore";
import { createEvent, updateEvent } from "@/lib/services";
import { cn, addDays, startOfDay, isSameDay, formatShortDay } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@heroui/react";
import { expandEventOccurrences } from "@household/shared";

type ViewMode = "three" | "week";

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

  const days = useMemo(() => {
    const count = mode === "week" ? 7 : 3;
    const start = mode === "week" ? startOfWeek(anchor) : anchor;
    return Array.from({ length: count }, (_, i) => addDays(start, i));
  }, [anchor, mode]);

  const hours = Array.from({ length: 13 }, (_, i) => i + 9); // 9 AM - 9 PM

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

  function gotoToday() { setAnchor(startOfDay(new Date())); }
  function prev() { setAnchor(d => addDays(d, mode === "week" ? -7 : -3)); }
  function next() { setAnchor(d => addDays(d, mode === "week" ? 7 : 3)); }

  const rangeLabel = days.length > 1
    ? `${days[0].toLocaleDateString("en-US",{month:"long", day:"numeric"})} – ${days[days.length-1].toLocaleDateString("en-US",{month: days[0].getMonth()===days[days.length-1].getMonth()?"long":"long", day:"numeric", year:"numeric"})}`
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
      const top = ((startMin - 9 * 60) / 60) * 72; // 72px per hour
      const height = Math.max(36, ((endMin - startMin) / 60) * 72);
      return { e, top, height };
    });
  }

  const now = new Date();
  const showNow = days.some(d => isSameDay(d, now));
  const nowTop = ((now.getHours() * 60 + now.getMinutes() - 9 * 60) / 60) * 72;

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[var(--muted)] uppercase tracking-wide">{household?.name || "Maple Street"} calendar</p>
          <h1 className="mt-2 text-[2rem] leading-[1.05] sm:text-4xl md:text-5xl font-semibold tracking-tight display-serif">{rangeLabel}</h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-[var(--surface-2)] border border-[var(--line)] rounded-full p-1" role="group" aria-label="Calendar view mode">
            <button onClick={() => setMode("three")} aria-pressed={mode==="three"} className={cn("px-3 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold", mode==="three" ? "bg-[var(--accent)] text-[var(--accent-contrast)]":"text-[var(--muted)]")}>3 days</button>
            <button onClick={() => setMode("week")} aria-pressed={mode==="week"} className={cn("px-3 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold", mode==="week" ? "bg-[var(--accent)] text-[var(--accent-contrast)]":"text-[var(--muted)]")}>Week</button>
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

      {/* Daily tasks strip */}
      <div className="card p-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h3 className="font-semibold">Daily tasks</h3>
            <p className="text-xs text-[var(--muted)]">Bills, chores, and small things around the days you’re viewing.</p>
          </div>
        </div>
        <div className="overflow-x-auto no-scrollbar h-scroll" role="region" aria-label="Daily tasks by day. Scroll horizontally to see all days."><div className="grid gap-3 min-w-[620px]" style={{gridTemplateColumns:`repeat(${days.length}, minmax(0,1fr))`}}>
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
      </div>

      {/* Calendar grid — deliberate horizontal scroll on narrow screens */}
      <div className="card p-0 h-scroll" role="region" aria-label="Calendar time grid. Scroll horizontally to see all days.">
        <div className="min-w-[720px]">
          {/* Day headers */}
          <div className="grid border-b border-[var(--line)]" style={{gridTemplateColumns:`80px repeat(${days.length}, minmax(0,1fr))`}}>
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
          <div className="grid relative" style={{gridTemplateColumns:`80px repeat(${days.length}, minmax(0,1fr))`}}>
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
                      className="h-[72px] border-b border-[var(--line)] hover:bg-black/[0.015] transition-colors"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDrop(day, h)}
                      onClick={() => { if (!dragId) openModal({type:"event", defaultDate: day.toISOString().slice(0,10)}); }}
                      onDoubleClick={() => {
                        const start = new Date(day); start.setHours(h,0,0,0);
                        const end = new Date(day); end.setHours(h+1,0,0,0);
                        openModal({type:"event", defaultDate: day.toISOString().slice(0,10)});
                      }}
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
      <p className="text-xs text-[var(--muted)]">Tip: tap or double-click a time slot to create an event. Drag an event to another slot to reschedule. Click an event to edit. Swipe the grid sideways to see more days.</p>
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



