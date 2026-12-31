"use client";
import { create } from "zustand";
import { defaultPreferences, type UserPreferences } from "@household/shared";

export type ActiveView = "today" | "calendar" | "house" | "custom" | "board" | "more";
export type CustomTab = UserPreferences["customNav"];
export type ModuleId = "money" | "bills" | "budgets" | "plan" | "activity" | "calendar" | "chores" | "shopping" | "notes" | "recipes" | "trips" | "tickets" | "packages" | "inventory" | "meals" | "maintenance" | "documents" | "sharing" | "reports" | "habits" | "accounts" | "subscriptions" | "utilities" | "contacts" | "notifications" | "vehicles" | "pets" | "none";

type ModalState =
  | { type: "none" }
  | { type: "event"; id?: string; defaultDate?: string; defaultTime?: string }
  | { type: "chore"; id?: string }
  | { type: "shopping" }
  | { type: "note"; id?: string }
  | { type: "transaction" }
  | { type: "bill" }
  | { type: "trip" }
  | { type: "recipe"; id?: string }
  | { type: "settings" }
  | { type: "customTab" }
  | { type: "invite" }
  | { type: "backup" }
  | { type: "search" }
  | { type: "aiAction"; draft?: any };

interface AppState {
  householdId: string | null;
  setHouseholdId: (id: string | null) => void;
  ready: boolean;
  activeView: ActiveView;
  activeModule: ModuleId;
  selectedMemberId: string | "all";
  prefs: UserPreferences;
  modal: ModalState;
  composerDraft: string;
  search: string;
  setReady: (v: boolean) => void;
  setActiveView: (v: ActiveView) => void;
  setActiveModule: (m: ModuleId) => void;
  openModule: (m: ModuleId) => void;
  setSelectedMemberId: (id: string | "all") => void;
  setPrefs: (p: Partial<UserPreferences>) => void;
  openModal: (m: ModalState) => void;
  closeModal: () => void;
  setComposerDraft: (s: string) => void;
  setSearch: (s: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  householdId: null,
  setHouseholdId: (id) => set({ householdId: id }),
  ready: false,
  activeView: "today",
  activeModule: "money",
  selectedMemberId: "all",
  prefs: defaultPreferences,
  modal: { type: "none" },
  composerDraft: "",
  search: "",
  setReady: (v) => set({ ready: v }),
  setActiveView: (v) => set({ activeView: v }),
  setActiveModule: (m) => set({ activeModule: m }),
  openModule: (m) => set({ activeModule: m, activeView: "custom" }),
  setSelectedMemberId: (id) => set({ selectedMemberId: id }),
  setPrefs: (p) => set((s) => ({ prefs: { ...s.prefs, ...p } })),
  openModal: (m) => set({ modal: m }),
  closeModal: () => set({ modal: { type: "none" } }),
  setComposerDraft: (s) => set({ composerDraft: s }),
  setSearch: (s) => set({ search: s }),
}));
