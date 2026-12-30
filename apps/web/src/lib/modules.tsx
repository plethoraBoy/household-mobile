"use client";

import type { ComponentType } from "react";
import {
  Activity, CalendarDays, ChefHat, CircleCheck, Minus, Package, PiggyBank,
  Plane, Receipt, ShoppingBasket, StickyNote, Ticket, TrendingUp, Wallet,
  Boxes, UtensilsCrossed, Wrench, FolderLock, Users, FileBarChart,
  Flame, Landmark, RefreshCcw, Zap, Phone, Bell, Car, PawPrint,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ModuleId } from "@/store/useAppStore";

export type ModuleDef = {
  id: ModuleId;
  label: string;
  icon: ComponentType<{ size?: number | string; className?: string; strokeWidth?: number }>;
  light: { bg: string; fg: string };
  dark: { bg: string; fg: string };
};

/**
 * Single source of truth for household modules.
 * Every module is available to everyone, for free - there is intentionally no
 * free/premium/locked/entitlement field anywhere in this registry.
 * The same definitions drive the onboarding picker, the custom-tab modal, the
 * floating bottom navigation, and the module headers.
 */
export const MODULES: readonly ModuleDef[] = [
  { id: "money",    label: "Money",    icon: Wallet,         light: { bg: "#E3F2E1", fg: "#256B3A" }, dark: { bg: "#2C4A34", fg: "#B8E6C8" } },
  { id: "bills",    label: "Bills",    icon: Receipt,        light: { bg: "#F9ECD7", fg: "#8A5A12" }, dark: { bg: "#4D3A1C", fg: "#F5D9A8" } },
  { id: "budgets",  label: "Budgets",  icon: TrendingUp,     light: { bg: "#FCE4EC", fg: "#9C2B52" }, dark: { bg: "#55273B", fg: "#F8C6D8" } },
  { id: "plan",     label: "Plan",     icon: PiggyBank,      light: { bg: "#FCEFEA", fg: "#A34A2A" }, dark: { bg: "#553226", fg: "#F8CDBB" } },
  { id: "activity", label: "Activity", icon: Activity,       light: { bg: "#E6F3E8", fg: "#1F7A4D" }, dark: { bg: "#24423A", fg: "#B8EAD6" } },
  { id: "calendar", label: "Calendar", icon: CalendarDays,   light: { bg: "#E0EDFE", fg: "#1E5BBF" }, dark: { bg: "#274367", fg: "#B7D4FA" } },
  { id: "chores",   label: "Chores",   icon: CircleCheck,    light: { bg: "#E4F6EC", fg: "#12805C" }, dark: { bg: "#1F4536", fg: "#A8E6C9" } },
  { id: "shopping", label: "Shopping", icon: ShoppingBasket, light: { bg: "#EDE7FB", fg: "#6741D9" }, dark: { bg: "#3D3560", fg: "#D3C6FA" } },
  { id: "notes",    label: "Notes",    icon: StickyNote,     light: { bg: "#FFF3D6", fg: "#8A6D00" }, dark: { bg: "#52451A", fg: "#FBE8A6" } },
  { id: "recipes",  label: "Recipes",  icon: ChefHat,        light: { bg: "#FDE8E4", fg: "#B13A1F" }, dark: { bg: "#5A2E24", fg: "#FBC4B6" } },
  { id: "trips",    label: "Trips",    icon: Plane,          light: { bg: "#E0F7F3", fg: "#0F766E" }, dark: { bg: "#1E4A44", fg: "#A7E8DD" } },
  { id: "tickets",  label: "Tickets",  icon: Ticket,         light: { bg: "#F3E8FD", fg: "#7B2ACB" }, dark: { bg: "#46305E", fg: "#DCC2FA" } },
  { id: "packages", label: "Packages", icon: Package,        light: { bg: "#E8F1FC", fg: "#2B5EA7" }, dark: { bg: "#2A4060", fg: "#BDD4F5" } },
  { id: "inventory", label: "Pantry", icon: Boxes, light: { bg: "#FEF3C7", fg: "#92400E" }, dark: { bg: "#453511", fg: "#FDE68A" } },
  { id: "meals",    label: "Meal Plan", icon: UtensilsCrossed, light: { bg: "#FFE4E6", fg: "#9F1239" }, dark: { bg: "#4C1D2F", fg: "#FECDD3" } },
  { id: "maintenance", label: "Home Upkeep", icon: Wrench, light: { bg: "#E0E7FF", fg: "#3730A3" }, dark: { bg: "#2E2A5C", fg: "#C7D2FE" } },
  { id: "documents", label: "Documents", icon: FolderLock, light: { bg: "#ECFDF5", fg: "#065F46" }, dark: { bg: "#14342B", fg: "#A7F3D0" } },
  { id: "sharing",  label: "Sharing", icon: Users, light: { bg: "#FFEDD5", fg: "#9A3412" }, dark: { bg: "#4A2C14", fg: "#FED7AA" } },
  { id: "reports",  label: "Reports", icon: FileBarChart, light: { bg: "#F1F5F9", fg: "#334155" }, dark: { bg: "#2B3440", fg: "#E2E8F0" } },
  { id: "habits", label: "Habits", icon: Flame, light: { bg: "#FFF7ED", fg: "#C2410C" }, dark: { bg: "#431407", fg: "#FED7AA" } },
  { id: "accounts", label: "Accounts", icon: Landmark, light: { bg: "#ECFEFF", fg: "#0E7490" }, dark: { bg: "#083344", fg: "#A5F3FC" } },
  { id: "subscriptions", label: "Subscriptions", icon: RefreshCcw, light: { bg: "#F5F3FF", fg: "#6D28D9" }, dark: { bg: "#2E1065", fg: "#DDD6FE" } },
  { id: "utilities", label: "Utilities", icon: Zap, light: { bg: "#FEFCE8", fg: "#A16207" }, dark: { bg: "#422006", fg: "#FEF08A" } },
  { id: "contacts", label: "Contacts", icon: Phone, light: { bg: "#EFF6FF", fg: "#1D4ED8" }, dark: { bg: "#172554", fg: "#BFDBFE" } },
  { id: "notifications", label: "Notifications", icon: Bell, light: { bg: "#FFF1F2", fg: "#BE123C" }, dark: { bg: "#4C0519", fg: "#FECDD3" } },
  { id: "vehicles", label: "Vehicles", icon: Car, light: { bg: "#F0FDF4", fg: "#15803D" }, dark: { bg: "#052E16", fg: "#BBF7D0" } },
  { id: "pets", label: "Pets", icon: PawPrint, light: { bg: "#FFF7ED", fg: "#9A3412" }, dark: { bg: "#431407", fg: "#FDBA74" } },
  { id: "none",     label: "None",     icon: Minus,          light: { bg: "#ECEEF1", fg: "#526071" }, dark: { bg: "#39424E", fg: "#CBD3DE" } },
] as const;

export const MODULE_MAP: Record<ModuleId, ModuleDef> = Object.fromEntries(
  MODULES.map((m) => [m.id, m]),
) as Record<ModuleId, ModuleDef>;

export const ALL_MODULE_IDS: readonly ModuleId[] = MODULES.map((m) => m.id);

export function moduleLabel(id: ModuleId): string {
  return MODULE_MAP[id]?.label ?? id;
}

/**
 * Reusable single-select module picker.
 * variant "dark" renders the white selected-tile treatment used on the
 * obsidian onboarding panel; variant "light" is theme aware for modals.
 * Selection is exposed with aria-pressed and every tile is a real button.
 */
export function ModuleSelector({
  value,
  onChange,
  variant = "light",
  columns,
  label = "Choose a module",
  className,
}: {
  value: ModuleId;
  onChange: (id: ModuleId) => void;
  variant?: "light" | "dark";
  columns?: string;
  label?: string;
  className?: string;
}) {
  const dark = variant === "dark";
  const gridCols = columns ?? "grid-cols-3 min-[480px]:grid-cols-4 sm:grid-cols-5";
  return (
    <div role="group" aria-label={label} className={cn(gridCols, "grid gap-2.5", className)}>
      {MODULES.map((m) => {
        const selected = value === m.id;
        const palette = dark ? m.light : m.dark;
        const Icon = m.icon;
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={selected}
            aria-label={m.label}
            data-module-id={m.id}
            onClick={() => onChange(m.id)}
            className={cn(
              "group flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-3xl px-1.5 py-3 text-center transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.97]",
              dark
                ? selected
                  ? "bg-white text-[#1A1A1D] shadow-[0_10px_28px_rgba(0,0,0,0.35)] focus-visible:outline-white"
                  : "bg-white/[0.04] text-white hover:bg-white/[0.09] focus-visible:outline-white/70"
                : selected
                  ? "bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm focus-visible:outline-[var(--accent)]"
                  : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-2)] focus-visible:outline-[var(--accent)]"
            )}
          >
            <span
              aria-hidden
              className={cn("flex h-11 w-11 items-center justify-center rounded-2xl transition-transform group-active:scale-95", selected && !dark && "bg-white/20")}
              style={{
                backgroundColor: selected && !dark ? undefined : palette.bg,
                color: selected && !dark ? undefined : palette.fg,
              }}
            >
              <Icon size={22} strokeWidth={2} />
            </span>
            <span className="max-w-full truncate text-[0.82rem] font-semibold leading-tight">{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}
