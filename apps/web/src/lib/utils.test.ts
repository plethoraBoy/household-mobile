import { describe, it, expect } from "vitest";
import { humanCountdown, isSameDay, todayKey } from "./utils";

describe("utils", () => {
  it("todayKey formats YYYY-MM-DD", () => {
    expect(todayKey(new Date("2026-03-05T12:00:00Z"))).toMatch(/2026-03-0\d/);
  });

  it("isSameDay compares calendar day", () => {
    expect(isSameDay(new Date("2026-03-05T01:00:00"), new Date("2026-03-05T23:00:00"))).toBe(true);
    expect(isSameDay(new Date("2026-03-05T23:00:00"), new Date("2026-03-06T00:00:00"))).toBe(false);
  });

  it("humanCountdown returns now for past", () => {
    expect(humanCountdown(new Date(Date.now() - 60000).toISOString())).toBe("now");
  });
});
