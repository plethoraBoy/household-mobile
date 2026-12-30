import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MODULES, MODULE_MAP, ALL_MODULE_IDS, moduleLabel, ModuleSelector } from "./modules";
import { defaultPreferences } from "@household/shared";

const EXPECTED: [string, string][] = [
  ["money", "Money"], ["bills", "Bills"], ["budgets", "Budgets"], ["plan", "Plan"],
  ["activity", "Activity"], ["calendar", "Calendar"], ["chores", "Chores"],
  ["shopping", "Shopping"], ["notes", "Notes"], ["recipes", "Recipes"],
  ["trips", "Trips"], ["tickets", "Tickets"], ["packages", "Packages"], ["none", "None"],
  ["inventory", "Pantry"], ["meals", "Meal Plan"],
  ["maintenance", "Home Upkeep"], ["documents", "Documents"], ["sharing", "Sharing"], ["reports", "Reports"],
  ["habits", "Habits"], ["accounts", "Accounts"], ["subscriptions", "Subscriptions"],
  ["utilities", "Utilities"], ["contacts", "Contacts"], ["notifications", "Notifications"],
  ["vehicles", "Vehicles"], ["pets", "Pets"],
];

describe("module registry", () => {
  it("contains all modules plus none, each with a label and icon", () => {
    expect(MODULES).toHaveLength(28);
    expect([...MODULES.map((m) => m.id)].sort()).toEqual(EXPECTED.map(([id]) => id).sort());
    for (const [id, label] of EXPECTED) {
      const def = MODULE_MAP[id as keyof typeof MODULE_MAP];
      expect(def, id).toBeDefined();
      expect(def.label).toBe(label);
      expect(def.icon).toBeTruthy();
      expect(moduleLabel(id as any)).toBe(label);
    }
    expect(ALL_MODULE_IDS).toContain("none");
  });

  it("has no free/premium/locked/entitlement/quota fields on any module", () => {
    for (const m of MODULES) {
      const keys = Object.keys(m as unknown as Record<string, unknown>);
      for (const banned of ["free", "premium", "locked", "entitlement", "plan", "quota", "limit", "tier"]) {
        expect(keys, `${m.id} must not define ${banned}`).not.toContain(banned);
      }
      expect(m.light.bg).toMatch(/^#/);
      expect(m.dark.fg).toMatch(/^#/);
    }
  });

  it("default customNav preference is a valid, available module", () => {
    expect(ALL_MODULE_IDS).toContain(defaultPreferences.customNav);
  });
});

describe("ModuleSelector", () => {
  it("renders every module as an accessible pressed-toggle button", () => {
    const onChange = vi.fn();
    render(<ModuleSelector value="money" onChange={onChange} variant="dark" />);
    for (const [, label] of EXPECTED) {
      const btn = screen.getByRole("button", { name: label });
      expect(btn).toBeEnabled();
    }
    expect(screen.getByRole("button", { name: "Money" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Bills" })).toHaveAttribute("aria-pressed", "false");
  });

  it("fires onChange with the chosen module id (single-select)", () => {
    const onChange = vi.fn();
    render(<ModuleSelector value="money" onChange={onChange} variant="light" />);
    fireEvent.click(screen.getByRole("button", { name: "Recipes" }));
    expect(onChange).toHaveBeenCalledWith("recipes");
    fireEvent.click(screen.getByRole("button", { name: "None" }));
    expect(onChange).toHaveBeenCalledWith("none");
  });

  it("is keyboard operable (real buttons, focusable)", () => {
    render(<ModuleSelector value="calendar" onChange={() => {}} />);
    const btn = screen.getByRole("button", { name: "Calendar" });
    btn.focus();
    expect(btn).toHaveFocus();
    expect(btn).toHaveAttribute("aria-pressed", "true");
  });
});