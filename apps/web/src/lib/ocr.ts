/** Runs browser OCR (Tesseract.js, lazily loaded so it never blocks app start). */
export async function runOcr(image: Blob): Promise<string> {
  const { default: Tesseract } = await import("tesseract.js");
  const { data } = await Tesseract.recognize(image, "eng");
  return data?.text || "";
}

export type ReceiptParse = {
  text: string;
  merchant: string | null;
  totalMinor: number | null;
  taxMinor: number | null;
  currency: string | null;
  date: string | null;
  lineItems: { name: string; amountMinor: number }[];
};

/** Parse an amount like "1,250.50", "₹250", "Rs 250.00" or "2500" into minor units. */
export function parseAmountToMinor(raw: string): number | null {
  const cleaned = raw.replace(/[₹$£€]/g, "").replace(/rs\.?/i, "").replace(/,/g, "").trim();
  const m = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!m) return null;
  const value = parseFloat(m[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

const TOTAL_RE = /\b(?:grand\s*)?total\b[^0-9₹$£€]{0,12}([₹$£€]?\s*(?:rs\.?\s*)?\d[\d,]*(?:\.\d{1,2})?)/i;
const ISO_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/;
const DMY_DATE_RE = /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/;

const CURRENCY_HINTS: [RegExp, string][] = [
  [/₹/, "INR"],
  [/\brs\.?\b/i, "INR"],
  [/\$/, "USD"],
  [/£/, "GBP"],
  [/€/, "EUR"],
];
const AMOUNT_AT_END_RE = /([₹$£€]?\s*(?:rs\.?\s*)?\d[\d,]*(?:\.\d{1,2})?)\s*$/i;

/**
 * Extracts merchant, total, tax, currency, date and likely line items from
 * OCR text. The total is the amount on the "grand total" line when present,
 * otherwise the last "total" line; the date is the first ISO or
 * day/month/year token. Line items are lines ending in an amount (excluding
 * total/tax/date lines). Returns nulls/empty when nothing is confident —
 * callers must let the user review before creating any transaction.
 */
export function parseReceiptText(text: string): ReceiptParse {
  const clean = (text || "").replace(/\s+\n/g, "\n").trim();
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const totalLines = lines.filter((l) => /total/i.test(l));
  const preferred = totalLines.find((l) => /grand/i.test(l)) || totalLines[totalLines.length - 1];
  let totalMinor: number | null = null;
  if (preferred) {
    const m = preferred.match(TOTAL_RE);
    totalMinor = m ? parseAmountToMinor(m[1]) : parseAmountToMinor(preferred.replace(/.*total/i, ""));
  }
  // Merchant: first line that looks like a shop name (letters, not a total/date/amount line).
  let merchant: string | null = null;
  for (const line of lines.slice(0, 5)) {
    if (/total|tax|gst|vat/i.test(line)) continue;
    if (!/[A-Za-z]{2,}/.test(line)) continue;
    if (/^\d{4}-\d{2}-\d{2}$/.test(line) || /^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}$/.test(line)) continue;
    merchant = line.slice(0, 80);
    break;
  }
  // Tax: amount on a tax/GST/VAT line (not the total line).
  let taxMinor: number | null = null;
  const taxLine = lines.find(l => /\b(?:tax|gst|vat)\b/i.test(l) && !/total/i.test(l));
  if (taxLine) taxMinor = parseAmountToMinor(taxLine.replace(/.*(?:tax|gst|vat)/i, ""));
  // Currency hint nearest the total, else anywhere in the text.
  let currency: string | null = null;
  const currencySearch = preferred ? preferred + "\n" + clean : clean;
  for (const [re, code] of CURRENCY_HINTS) {
    if (re.test(currencySearch)) { currency = code; break; }
  }
  // Line items: "<name> ... <amount>" lines, excluding structural lines.
  const lineItems: { name: string; amountMinor: number }[] = [];
  for (const line of lines) {
    if (lineItems.length >= 50) break;
    if (/total|tax|gst|vat|subtotal|balance|change|cash|card/i.test(line)) continue;
    if (merchant && line === merchant) continue;
    if (ISO_DATE_RE.test(line) && line.replace(ISO_DATE_RE, "").trim().length === 0) continue;
    const m = line.match(AMOUNT_AT_END_RE);
    if (!m) continue;
    const name = line.slice(0, line.length - m[1].length).replace(/[\s.·-]+$/g, "").trim();
    if (!name || !/[A-Za-z]/.test(name)) continue;
    const amountMinor = parseAmountToMinor(m[1]);
    if (amountMinor == null) continue;
    lineItems.push({ name: name.slice(0, 80), amountMinor });
  }
  let date: string | null = null;
  const iso = clean.match(ISO_DATE_RE);
  if (iso) {
    date = `${iso[1]}-${iso[2]}-${iso[3]}`;
  } else {
    const dmy = clean.match(DMY_DATE_RE);
    if (dmy) {
      const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
      const month = dmy[2].padStart(2, "0");
      const day = dmy[1].padStart(2, "0");
      const monthNum = Number(month);
      const dayNum = Number(day);
      if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) date = `${year}-${month}-${day}`;
    }
  }
  return { text: clean, merchant, totalMinor, taxMinor, currency, date, lineItems };
}
