/** Runs browser OCR (Tesseract.js, lazily loaded so it never blocks app start). */
export async function runOcr(image: Blob): Promise<string> {
  const { default: Tesseract } = await import("tesseract.js");
  const { data } = await Tesseract.recognize(image, "eng");
  return data?.text || "";
}

export type ReceiptParse = {
  text: string;
  totalMinor: number | null;
  date: string | null;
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

/**
 * Extracts a receipt total and date from OCR text.
 * The total is the amount on the first line containing "total" (preferring a
 * "grand total" line when one exists); the date is the first ISO or
 * day/month/year date-like token. Returns nulls when nothing is confident.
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
  return { text: clean, totalMinor, date };
}
