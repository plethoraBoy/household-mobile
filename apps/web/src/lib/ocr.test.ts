import { describe, it, expect } from "vitest";
import { parseAmountToMinor, parseReceiptText } from "./ocr";

describe("parseAmountToMinor", () => {
  it("parses plain and formatted amounts", () => {
    expect(parseAmountToMinor("250")).toBe(25000);
    expect(parseAmountToMinor("1,250.50")).toBe(125050);
    expect(parseAmountToMinor("₹250.00")).toBe(25000);
    expect(parseAmountToMinor("Rs 99")).toBe(9900);
    expect(parseAmountToMinor("$12.5")).toBe(1250);
  });
  it("returns null for non-amounts", () => {
    expect(parseAmountToMinor("coffee")).toBeNull();
    expect(parseAmountToMinor("")).toBeNull();
    expect(parseAmountToMinor("0")).toBeNull();
  });
});

describe("parseReceiptText", () => {
  it("extracts a total and ISO date", () => {
    const r = parseReceiptText("CITY MART\nCoffee 100\nTOTAL ₹1,250.50\n2026-12-01");
    expect(r.totalMinor).toBe(125050);
    expect(r.date).toBe("2026-12-01");
  });
  it("prefers the grand total line", () => {
    const r = parseReceiptText("Subtotal 500\nTotal 540\nGrand Total 600.00\n12/01/2026");
    expect(r.totalMinor).toBe(60000);
    expect(r.date).toBe("2026-01-12");
  });
  it("parses day/month/year with two-digit year", () => {
    expect(parseReceiptText("TOTAL 250\n03/04/26").date).toBe("2026-04-03");
  });
  it("returns nulls when nothing looks like a receipt", () => {
    const r = parseReceiptText("hello world\nnothing here");
    expect(r.totalMinor).toBeNull();
    expect(r.date).toBeNull();
    expect(r.text).toContain("hello world");
  });
  it("ignores impossible months", () => {
    expect(parseReceiptText("TOTAL 10\n99/13/2026").date).toBeNull();
  });
  it("extracts merchant, currency, tax and line items", () => {
    const r = parseReceiptText("FreshMart Groceries\nMilk 2L 120.00\nBread 45.50\nGST 8.30\nGrand Total ₹173.80\n01/12/2026");
    expect(r.merchant).toBe("FreshMart Groceries");
    expect(r.currency).toBe("INR");
    expect(r.taxMinor).toBe(830);
    expect(r.totalMinor).toBe(17380);
    expect(r.date).toBe("2026-12-01");
    expect(r.lineItems).toEqual([
      { name: "Milk 2L", amountMinor: 12000 },
      { name: "Bread", amountMinor: 4550 },
    ]);
  });
  it("detects USD symbol and excludes total/tax lines from items", () => {
    const r = parseReceiptText("Diner\nBurger $12.00\nTax $1.20\nTotal $13.20");
    expect(r.currency).toBe("USD");
    expect(r.lineItems).toEqual([{ name: "Burger", amountMinor: 1200 }]);
    expect(r.merchant).toBe("Diner");
  });
});
