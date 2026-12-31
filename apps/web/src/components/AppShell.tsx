"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getActiveHouseholdIdSync, initActiveHousehold, getMeta, setMeta, SESSION_KEY } from "@/lib/db";
import { getPreferences, savePreferences, runAutomationSweep } from "@/lib/services";
import { getSyncStatus, pushSync } from "@/lib/sync";
import { useAppStore, type ActiveView, type ModuleId } from "@/store/useAppStore";
import { TodayView } from "@/components/views/TodayView";
import { CalendarView } from "@/components/views/CalendarView";
import { HouseView } from "@/components/views/HouseView";
import { BoardView } from "@/components/views/BoardView";
import { ModuleView } from "@/components/views/ModuleView";
import { Composer } from "@/components/Composer";
import { ModalRoot } from "@/components/ModalRoot";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { Bell, CloudOff, Cloud, RefreshCw, Settings, Shield, Menu, X, House, CalendarDays, Sun, LayoutGrid, Search } from "lucide-react";
import { MODULES, MODULE_MAP } from "@/lib/modules";
import { cn } from "@/lib/utils";
import type { Member, UserPreferences } from "@household/shared";


function LongPressNavButton({ label, active, icon, onActivate, onLongPress, className, hideLabel }: {
  label: string;
  active?: boolean;
  icon: React.ReactNode;
  onActivate: () => void;
  onLongPress?: () => void;
  className?: string;
  hideLabel?: boolean;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const startPos = useRef<{ x: number; y: number } | null>(null);
  const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const cancelOnMove = (e: React.PointerEvent) => { const s = startPos.current; if (s && (Math.abs(e.clientX - s.x) > 10 || Math.abs(e.clientY - s.y) > 10)) { clear(); startPos.current = null; } };
  return (
    <button type="button"
      aria-label={onLongPress ? `${label}. Long press to change custom tab.` : label}
      aria-current={active ? "page" : undefined}
      title={onLongPress ? "Long-press to change custom tab" : label}
      className={cn("flex h-11 w-11 flex-none items-center justify-center rounded-full text-xs font-semibold transition-colors touch-none select-none", hideLabel ? "gap-0" : "flex-col gap-0.5 px-2 w-auto", active ? "bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm" : "text-[var(--muted)] hover:bg-[var(--surface-2)]", className)}
      onContextMenu={(e) => { e.preventDefault(); onLongPress?.(); }}
      onClick={() => { if (fired.current) { fired.current = false; return; } onActivate(); }}
      onPointerDown={(e) => { if (!onLongPress) return; fired.current = false; startPos.current = { x: e.clientX, y: e.clientY }; clear(); timer.current = setTimeout(() => { fired.current = true; onLongPress(); }, 500); }}
      onPointerMove={cancelOnMove}
      onPointerUp={clear}
      onPointerCancel={() => { clear(); startPos.current = null; }}
      onPointerLeave={clear}
      onKeyDown={(e) => { if (onLongPress && (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))) { e.preventDefault(); onLongPress(); } }}
    >
      {icon}{!hideLabel && <span className="max-w-full truncate leading-tight">{label}</span>}
    </button>
  );
}

export function AppShell() {
  const { activeView, setActiveView, activeModule, setActiveModule, openModule, prefs, setPrefs, setReady, ready, selectedMemberId, setSelectedMemberId, openModal, setHouseholdId } = useAppStore();
  const [syncState, setSyncState] = useState<{ pending: number; conflicts: number }>({ pending: 0, conflicts: 0 });
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const onboardingCompletedRef = useRef(false);

  const household = useLiveQuery(() => db.households.get(getActiveHouseholdIdSync()), []);
  const members = useLiveQuery(() => db.members.where("householdId").equals(getActiveHouseholdIdSync()).toArray(), []) as Member[] | undefined;

  useEffect(() => {
    (async () => {
      // Resolve the active household WITHOUT seeding anything: first-time users
      // get onboarding (which creates a real, empty household); the demo
      // household is created only when explicitly requested in onboarding.
      const activeId = await initActiveHousehold();
      setHouseholdId(activeId);
      const p = await getPreferences();
      setPrefs(p);
      applyTheme(p.theme);
      if (!activeId) {
        setShowOnboarding(true);
        setReady(true);
        return;
      }
      const session = await getMeta<any>(SESSION_KEY);
      if (!session) await setMeta(SESSION_KEY, { signedIn: false, localMode: true, memberId: "m_you", householdId: activeId });
      const onboardingDone = await getMeta<boolean>("onboarding_completed");
      // Show onboarding for first-time users (no completed flag). Returning users skip.
      if (!onboardingCompletedRef.current) setShowOnboarding(!onboardingDone);
      setReady(true);
      const s = await getSyncStatus(activeId);
      setSyncState(s);
    })();
  }, [setPrefs, setReady, setHouseholdId]);

  useEffect(() => {
    const update = () => setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const refresh = async () => { try { setSyncState(await getSyncStatus(getActiveHouseholdIdSync())); } catch {} };
    const onOnline = async () => { try { await pushSync(getActiveHouseholdIdSync()); } catch {} refresh(); };
    const t = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(t); window.removeEventListener("focus", refresh); window.removeEventListener("online", onOnline); document.removeEventListener("visibilitychange", refresh); };
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    savePreferences(prefs).catch(() => {});
    applyTheme(prefs.theme, prefs.accentColor);
  }, [prefs, ready]);

  // Scheduled reminders: sweep on start, every 15 minutes while open, and when
  // the app returns to the foreground. (Server-side scheduling additionally
  // needs the synced-data store — see SYNC.md.)
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const sweep = () => { if (!cancelled) runAutomationSweep().catch(() => {}); };
    const initial = setTimeout(sweep, 1500);
    const t = setInterval(sweep, 15 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === "visible") sweep(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { cancelled = true; clearTimeout(initial); clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [ready]);

  const customDef = MODULE_MAP[prefs.customNav as ModuleId];
  const customLabel = prefs.customNav === "none" ? "More" : customDef?.label || "Custom";
  const syncLabel = !online ? "Offline · saved locally" : syncState.pending > 0 ? `Local only · ${syncState.pending} queued` : "Local only · all saved on device";
  const SyncIcon = !online ? CloudOff : Cloud;

  async function handleSyncNow() {
    setSyncing(true);
    try {
      await pushSync(getActiveHouseholdIdSync());
      const s = await getSyncStatus(getActiveHouseholdIdSync());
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

  const navItems = ([
    { id: "today", label: "Today" },
    { id: "calendar", label: "Calendar" },
    { id: "house", label: "House" },
    { id: "custom", label: customLabel, onClick: onCustomTabActivate, onContextMenu: onCustomContext },
    { id: "more", label: "More" },
  ] as { id: ActiveView; label: string; onClick?: () => void; onContextMenu?: (e: any) => void; onLongPress?: boolean }[])
    .filter((item) => !(item.id === "calendar" && prefs.customNav === "calendar"));

  // Mobile bottom-nav ids, with the custom slot de-duplicated against the
  // built-in Calendar tab when the user picks Calendar as their custom module.
  const mobileNavIds = (() => {
    const raw = ((prefs.bottomNavItems && prefs.bottomNavItems.length ? prefs.bottomNavItems : ["today","calendar","house","custom","more"]) as string[]).filter((id) => id !== "more");
    return prefs.customNav === "calendar" && raw.includes("custom") ? raw.filter((id) => id !== "calendar") : raw;
  })();

  const currentMember = members?.find(m => m.isYou) || members?.[0];

  if (ready && showOnboarding) {
    return <OnboardingWizard onDone={() => { onboardingCompletedRef.current = true; setShowOnboarding(false); setActiveView("today"); }} />;
  }

  return (
    <div className="min-h-[100dvh] px-3 sm:px-5 md:px-8 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] pt-[env(safe-area-inset-top,0px)]">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <div className="mx-auto max-w-[1380px]">
        {/* Top bar */}
        <header className="pt-5 md:pt-7 flex flex-wrap items-center justify-between gap-2 sm:gap-4 min-w-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="hidden min-[400px]:flex md:hidden items-center gap-2 text-sm font-medium min-w-0"><span className="text-[var(--ink)] truncate">{household?.name || "Maple Street"}</span></div>
            <div className="hidden md:flex items-center gap-2 text-sm muted min-w-0">
              <span className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white/70 border border-[var(--line)] shadow-sm">
                <House size={15} aria-hidden="true" />
              </span>
              <span className="font-medium text-[var(--ink)] truncate">{household?.name || "Maple Street"}</span>
              <span className="text-[var(--muted)] flex-none">/</span>
              <span className="text-[var(--muted)] capitalize truncate">{activeView === "custom" ? customLabel : activeView}</span>
            </div>
          </div>

          <nav className="hidden md:flex order-3 xl:order-none w-full xl:w-auto justify-center min-w-0 overflow-x-auto no-scrollbar items-center gap-1 glass rounded-full p-1.5 shadow-soft" aria-label="Primary">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={item.onClick || (() => setActiveView(item.id))}
                onContextMenu={item.onContextMenu}
                className={cn(
                  "min-h-[44px] px-4 sm:px-5 py-2.5 rounded-full text-sm font-semibold whitespace-nowrap flex-none transition-all duration-200 ease-out",
                  activeView === item.id ? "bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm" : "text-[var(--muted)] hover:bg-black/5"
                )}
                aria-current={activeView === item.id ? "page" : undefined}
                title={item.id === "custom" ? "Right-click or long-press to change custom tab" : item.label}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2 flex-none">
            <button className="btn btn-ghost !px-2.5 !py-2 flex-none" aria-label="Search" onClick={() => openModal({ type: "search" })}><Search size={18} /></button>
            <button
              className={cn("hidden lg:inline-flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium border border-[var(--line)] bg-white/60 hover:bg-white/80 flex-none", !online && "text-amber-700")}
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
            <button className="btn btn-ghost !px-2.5 !py-2 relative" aria-label="Notifications" onClick={() => openModule("notifications")}>
              <Bell size={18} />
              {syncState.pending > 0 && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#F0A07D]" />}
            </button>
            <button className="btn btn-ghost !px-2.5 !py-2" aria-label="Settings" onClick={() => openModal({ type: "settings" })}>
              <Settings size={18} />
            </button>
            <button
              className="ml-1 h-11 w-11 min-h-[44px] min-w-[44px] flex-none rounded-full flex items-center justify-center text-white text-xs font-bold shadow-sm border-2 border-white/80"
              style={{ backgroundColor: currentMember?.color || "#6E9CF6" }}
              title={currentMember?.name || "You"}
              onClick={() => openModal({ type: "settings" })}
            >
              {currentMember?.initials || "W"}
            </button>
          </div>
        </header>


        {/* Mobile sync status */}
        <div className="sm:hidden mt-3 flex">
          <button onClick={handleSyncNow} className="inline-flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium border border-[var(--line)] bg-white/60">
            <SyncIcon size={14} className={syncing ? "animate-spin" : ""} />
            <span>{syncLabel}</span>
          </button>
        </div>

        {/* Main content */}
        <main id="main-content" tabIndex={-1} className="app-outlet mt-6 md:mt-8">
          {!ready ? (
            <div className="card p-10 text-center text-[var(--muted)]">Loading your household...</div>
          ) : (
            <>
              {activeView === "today" && <TodayView />}
              {activeView === "calendar" && <CalendarView />}
              {activeView === "house" && <HouseView />}
              {activeView === "board" && <BoardView />}
              {activeView === "more" && <MoreModulesView />}
              {activeView === "custom" && <ModuleView module={activeModule || (prefs.customNav as any)} />}
            </>
          )}
        </main>
      </div>

      {/* Floating mobile bottom navigation */}
      <nav aria-label="Primary mobile" className="md:hidden fixed inset-x-0 z-40 flex items-center justify-between gap-2 px-3 min-w-0" style={{ bottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}>
        <div className="glass rounded-[9999px] px-2 py-1.5 flex items-center gap-1 shadow-float min-w-0 max-w-[calc(100vw-5.5rem)] overflow-x-auto no-scrollbar h-scroll flex-none">
          {mobileNavIds
            .slice(0, 6)
            .map((id, idx) => {
            if (id === "today") return <LongPressNavButton key={`${id}-${idx}`} hideLabel label="Today" icon={<Sun size={20} />} active={activeView === "today"} onActivate={() => setActiveView("today")} />;
            if (id === "calendar") return <LongPressNavButton key={`${id}-${idx}`} hideLabel label="Calendar" icon={<CalendarDays size={20} />} active={activeView === "calendar"} onActivate={() => setActiveView("calendar")} />;
            if (id === "house") return <LongPressNavButton key={`${id}-${idx}`} hideLabel label="House" icon={<House size={20} />} active={activeView === "house"} onActivate={() => setActiveView("house")} />;
            if (id === "custom") {
              if (prefs.customNav === "none") return <LongPressNavButton key={`${id}-${idx}`} hideLabel label="Custom" icon={<LayoutGrid size={20} />} active={false} onActivate={() => openModal({ type: "customTab" })} onLongPress={() => openModal({ type: "customTab" })} />;
              return <LongPressNavButton key={`${id}-${idx}`} hideLabel label={customLabel} icon={customDef ? (() => { const I = customDef.icon; return <I size={20} />; })() : <LayoutGrid size={20} />} active={activeView === "custom" || (prefs.customNav === "calendar" && activeView === "calendar")} onActivate={onCustomTabActivate} onLongPress={() => openModal({ type: "customTab" })} />;
            }
            const mod = MODULE_MAP[id as ModuleId];
            if (!mod) return null;
            const Icon = mod.icon;
            return <LongPressNavButton key={`${id}-${idx}`} hideLabel label={mod.label} icon={<Icon size={20} />} active={activeModule === id && activeView === "custom"} onActivate={() => openModule(id as ModuleId)} />;
          })}
        </div>
        <div className="glass rounded-[9999px] p-1.5 shadow-float flex-none">
          <LongPressNavButton hideLabel label="More" icon={<Menu size={20} />} active={activeView === "more"} onActivate={() => setActiveView("more")} />
        </div>
      </nav>
      <Composer />
      <ModalRoot />
    </div>
  );
}

function MoreModulesView() {
  const { openModule } = useAppStore();
  const groups: { title: string; ids: ModuleId[] }[] = [
    { title: "Planning & daily life", ids: ["calendar","chores","shopping","notes","recipes","habits"] },
    { title: "Money", ids: ["money","bills","budgets","plan","accounts","subscriptions","sharing","reports"] },
    { title: "Home", ids: ["inventory","meals","maintenance","documents","utilities","contacts","vehicles","pets"] },
    { title: "Travel & updates", ids: ["trips","tickets","packages","activity","notifications"] },
  ];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl sm:text-4xl font-semibold display-serif">All modules</h1>
        <p className="mt-2 text-sm text-[var(--muted)] max-w-2xl">Everything in Household OS is free. Open any module, or set one as your custom tab by long-pressing it in the bottom navigation.</p>
      </div>
      {groups.map((g) => (
        <section key={g.title} className="card p-5">
          <h2 className="text-sm font-bold tracking-[0.14em] text-[var(--muted)] mb-4">{g.title.toUpperCase()}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {g.ids.map((id) => {
              const m = MODULES.find((x) => x.id === id);
              if (!m) return null;
              const Icon = m.icon;
              return (
                <button key={id} onClick={() => openModule(id)} className="flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 text-left hover:bg-[var(--surface-2)] transition-colors min-h-[56px]">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl flex-none" style={{ backgroundColor: m.light.bg, color: m.light.fg }}><Icon size={20} /></span>
                  <span className="font-medium text-sm">{m.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function applyTheme(theme: UserPreferences["theme"], accentColor?: string) {
  const root = document.documentElement;
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  root.classList.toggle("dark", dark);
  document.body.classList.toggle("dark", dark);
  if (accentColor && /^#([0-9a-fA-F]{6})$/.test(accentColor)) {
    root.style.setProperty("--accent", accentColor);
    root.style.setProperty("--primary", accentColor);
  } else {
    root.style.removeProperty("--accent");
    root.style.removeProperty("--primary");
  }
}
