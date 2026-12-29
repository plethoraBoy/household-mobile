"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, DEFAULT_HOUSEHOLD_ID, getMeta, setMeta, SESSION_KEY } from "@/lib/db";
import { seedDemoData } from "@/lib/seed";
import { getPreferences, savePreferences } from "@/lib/services";
import { getSyncStatus, simulateSync } from "@/lib/sync";
import { useAppStore, type ActiveView, type ModuleId } from "@/store/useAppStore";
import { TodayView } from "@/components/views/TodayView";
import { CalendarView } from "@/components/views/CalendarView";
import { HouseView } from "@/components/views/HouseView";
import { BoardView } from "@/components/views/BoardView";
import { ModuleView } from "@/components/views/ModuleView";
import { Composer } from "@/components/Composer";
import { ModalRoot } from "@/components/ModalRoot";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { Bell, CloudOff, Cloud, RefreshCw, Settings, Shield, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Member, UserPreferences } from "@household/shared";

const CUSTOM_LABELS: Record<UserPreferences["customNav"], string> = {
  money: "Money", bills: "Bills", budgets: "Budgets", plan: "Plan", activity: "Activity",
  calendar: "Calendar", chores: "Chores", shopping: "Shopping", notes: "Notes", recipes: "Recipes",
  trips: "Trips", tickets: "Tickets", packages: "Packages", none: "Custom"
};

export function AppShell() {
  const { activeView, setActiveView, activeModule, setActiveModule, openModule, prefs, setPrefs, setReady, ready, selectedMemberId, setSelectedMemberId, openModal } = useAppStore();
  const [syncState, setSyncState] = useState<{ pending: number; conflicts: number }>({ pending: 0, conflicts: 0 });
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const onboardingCompletedRef = useRef(false);

  const household = useLiveQuery(() => db.households.get(DEFAULT_HOUSEHOLD_ID), []);
  const members = useLiveQuery(() => db.members.where("householdId").equals(DEFAULT_HOUSEHOLD_ID).toArray(), []) as Member[] | undefined;

  useEffect(() => {
    (async () => {
      await seedDemoData();
      const p = await getPreferences();
      setPrefs(p);
      applyTheme(p.theme);
      const session = await getMeta<any>(SESSION_KEY);
      if (!session) await setMeta(SESSION_KEY, { signedIn: false, localMode: true, memberId: "m_you", householdId: DEFAULT_HOUSEHOLD_ID });
      const onboardingDone = await getMeta<boolean>("onboarding_completed");
      // Show onboarding for first-time users (no completed flag). Returning users skip.
      if (!onboardingCompletedRef.current) setShowOnboarding(!onboardingDone);
      setReady(true);
      const s = await getSyncStatus(DEFAULT_HOUSEHOLD_ID);
      setSyncState(s);
    })();
  }, [setPrefs, setReady]);

  useEffect(() => {
    const update = () => setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const t = setInterval(async () => {
      const s = await getSyncStatus(DEFAULT_HOUSEHOLD_ID);
      setSyncState(s);
    }, 3000);
    return () => clearInterval(t);
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    savePreferences(prefs).catch(() => {});
    applyTheme(prefs.theme);
  }, [prefs, ready]);

  const customLabel = CUSTOM_LABELS[prefs.customNav] || "Custom";
  const syncLabel = !online ? "Offline" : syncState.pending > 0 ? `Sync pending (${syncState.pending})` : "Synced";
  const SyncIcon = !online ? CloudOff : Cloud;

  async function handleSyncNow() {
    setSyncing(true);
    try {
      await simulateSync(DEFAULT_HOUSEHOLD_ID);
      const s = await getSyncStatus(DEFAULT_HOUSEHOLD_ID);
      setSyncState(s);
    } finally {
      setSyncing(false);
    }
  }

  function onCustomTabActivate() {
    if (prefs.customNav === "none") { openModal({ type: "customTab" }); return; }
    if (prefs.customNav === "calendar") { setActiveView("calendar"); return; }
    setActiveModule(prefs.customNav as ModuleId);
    setActiveView("custom");
  }

  function onCustomContext(e: React.MouseEvent | React.TouchEvent) {
    e.preventDefault();
    openModal({ type: "customTab" });
  }

  const navItems: { id: ActiveView; label: string; onClick?: () => void; onContextMenu?: (e:any)=>void; onLongPress?: boolean }[] = [
    { id: "today", label: "Today" },
    { id: "calendar", label: "Calendar" },
    { id: "house", label: "House" },
    { id: "custom", label: customLabel, onClick: onCustomTabActivate, onContextMenu: onCustomContext },
  ];

  const currentMember = members?.find(m => m.isYou) || members?.[0];

  if (ready && showOnboarding) {
    return <OnboardingWizard onDone={() => { onboardingCompletedRef.current = true; setShowOnboarding(false); setActiveView("today"); }} />;
  }

  return (
    <div className="min-h-[100dvh] px-3 sm:px-5 md:px-8 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] pt-[env(safe-area-inset-top,0px)]">
      <div className="mx-auto max-w-[1380px]">
        {/* Top bar */}
        <header className="pt-5 md:pt-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="md:hidden">
              <button className="btn btn-ghost btn-sm !px-2" onClick={() => setMobileNavOpen(v=>!v)} aria-label="Menu">
                {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
            <div className="hidden md:flex items-center gap-2 text-sm muted">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/70 border border-[var(--line)] shadow-sm">
                <span className="text-[13px]">🏡</span>
              </span>
              <span className="font-medium text-[var(--ink)]">{household?.name || "Maple Street"}</span>
              <span className="text-[var(--muted)]">/</span>
              <span className="text-[var(--muted)] capitalize">{activeView === "custom" ? customLabel : activeView}</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 glass rounded-full p-1.5 shadow-soft" aria-label="Primary">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={item.onClick || (() => setActiveView(item.id))}
                onContextMenu={item.onContextMenu}
                onTouchStart={item.id === "custom" ? (() => { let t = setTimeout(()=>openModal({type:"customTab"}), 600); const cancel=()=>clearTimeout(t); (window as any).__ct=cancel; }) as any : undefined}
                onTouchEnd={item.id === "custom" ? (() => { (window as any).__ct?.(); }) as any : undefined}
                className={cn(
                  "min-h-[44px] px-4 sm:px-5 py-2.5 rounded-full text-sm font-semibold transition-all duration-200 ease-out",
                  activeView === item.id ? "bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm" : "text-[var(--muted)] hover:bg-black/5"
                )}
                aria-current={activeView === item.id ? "page" : undefined}
                title={item.id === "custom" ? "Right-click or long-press to change custom tab" : item.label}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              className={cn("hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium border border-[var(--line)] bg-white/60 hover:bg-white/80", !online && "text-amber-700")}
              onClick={handleSyncNow}
              title={syncLabel}
            >
              <SyncIcon size={14} className={syncing ? "animate-spin" : ""} />
              <span className="tabular-nums">{syncLabel}</span>
            </button>
            <button
              className={cn("btn btn-ghost !px-2.5 !py-2", prefs.privacyMode && "bg-black/5")}
              onClick={() => setPrefs({ ...prefs, privacyMode: !prefs.privacyMode })}
              title={prefs.privacyMode ? "Privacy mode on (balances hidden)" : "Privacy mode off"}
              aria-label="Toggle privacy mode"
            >
              <Shield size={18} />
            </button>
            <button className="btn btn-ghost !px-2.5 !py-2 relative" aria-label="Notifications" onClick={() => openModule("activity")}>
              <Bell size={18} />
              {syncState.pending > 0 && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#F0A07D]" />}
            </button>
            <button className="btn btn-ghost !px-2.5 !py-2" aria-label="Settings" onClick={() => openModal({ type: "settings" })}>
              <Settings size={18} />
            </button>
            <button
              className="ml-1 h-9 w-9 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-sm border-2 border-white/80"
              style={{ backgroundColor: currentMember?.color || "#6E9CF6" }}
              title={currentMember?.name || "You"}
              onClick={() => openModal({ type: "settings" })}
            >
              {currentMember?.initials || "W"}
            </button>
          </div>
        </header>

        {/* Mobile nav */}
        {mobileNavOpen && (
          <div className="md:hidden mt-3 glass rounded-2xl p-2 flex gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => { (item.onClick || (() => setActiveView(item.id)))(); setMobileNavOpen(false); }}
                onContextMenu={item.onContextMenu}
                className={cn("flex-1 min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-semibold", activeView === item.id ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "text-[var(--muted)]")}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Mobile sync status */}
        <div className="sm:hidden mt-3 flex">
          <button onClick={handleSyncNow} className="inline-flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium border border-[var(--line)] bg-white/60">
            <SyncIcon size={14} className={syncing ? "animate-spin" : ""} />
            <span>{syncLabel}</span>
          </button>
        </div>

        {/* Main content */}
        <main className="mt-6 md:mt-8">
          {!ready ? (
            <div className="card p-10 text-center text-[var(--muted)]">Loading your household...</div>
          ) : (
            <>
              {activeView === "today" && <TodayView />}
              {activeView === "calendar" && <CalendarView />}
              {activeView === "house" && <HouseView />}
              {activeView === "board" && <BoardView />}
              {activeView === "custom" && <ModuleView module={activeModule || (prefs.customNav as any)} />}
            </>
          )}
        </main>
      </div>

      <Composer />
      <ModalRoot />
    </div>
  );
}

function applyTheme(theme: UserPreferences["theme"]) {
  const root = document.documentElement;
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  root.classList.toggle("dark", dark);
  document.body.classList.toggle("dark", dark);
}
