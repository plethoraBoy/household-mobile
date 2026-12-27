import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function nowIso() { return new Date().toISOString(); }

export function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function startOfDay(d: Date) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
export function endOfDay(d: Date) { const x = new Date(d); x.setHours(23,59,59,999); return x; }

export function parseDateInput(value: string) {
  // value like YYYY-MM-DD
  const [y,m,d] = value.split("-").map(Number);
  return new Date(y, (m||1)-1, d||1);
}

export function formatDayLabel(date: Date) {
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
export function formatShortDay(date: Date) {
  return date.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
}
export function formatTimeLabel(date: Date) {
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
export function formatMonthDay(date: Date) {
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric" });
}
export function relativeDay(dateStr: string) {
  const d = parseDateInput(dateStr);
  const t = startOfDay(new Date());
  const diff = Math.round((startOfDay(d).getTime() - t.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function isSameDay(a: Date, b: Date) {
  return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
}

export function minutesFromNow(iso: string) {
  return Math.round((new Date(iso).getTime() - Date.now()) / 60000);
}

export function humanCountdown(targetIso: string) {
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0) return "now";
  const mins = Math.floor(diff / 60000);
  const hrs = Math.floor(mins / 60);
  const days = Math.floor(hrs / 24);
  if (days > 0) return `in ${days} day${days===1?"":"s"}`;
  if (hrs > 0) {
    const rem = mins % 60;
    return rem ? `in ${hrs} hr ${rem} min` : `in ${hrs} hr${hrs===1?"":"s"}`;
  }
  return `in ${mins} min`;
}

export function escapeCsv(s: string) { return `"${String(s ?? "").replace(/"/g,'""')}"`; }
