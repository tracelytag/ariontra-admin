/** Packages (live): formatting. Indian numbers (1,00,000), DD/MM/YYYY dates, sentence-case words. */

const inrFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numFmt = new Intl.NumberFormat("en-IN");

/** ₹12,34,567 — or ₹3,459.50 when there are paise (always 2 digits then). */
export const inr = (n: number | null | undefined): string => {
  if (n === null || n === undefined) return "—";
  const a = Math.abs(n);
  return `${n < 0 ? "−" : ""}₹${Number.isInteger(Math.round(a * 100) / 100) ? inrFmt.format(a) : inrPaise.format(a)}`;
};
/** Per-code rate: ₹0.12 (up to 4 decimals). */
export const rate = (n: number | null | undefined): string =>
  // QC 17/12/2026: at least 2 decimals (₹0.10, not ₹0.1); up to 4 for very small rates (₹0.0125).
  n === null || n === undefined ? "—" : `₹${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(n)}`;
export const num = (n: number | null | undefined): string => (n === null || n === undefined ? "—" : numFmt.format(n));

/** "2027-02-17" or an ISO time -> "17/02/2027" (India time for times). */
export function date(v: string | null | undefined): string {
  if (!v) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split("-");
    return `${d}/${m}/${y}`;
  }
  const t = new Date(v);
  if (Number.isNaN(t.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" }).format(t);
}
/** "17/02/2027, 10:30" in India time. */
export function dateTime(v: string | null | undefined): string {
  if (!v) return "—";
  const t = new Date(v);
  if (Number.isNaN(t.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(t);
}
/** "2027-01" -> "January 2027". */
export function monthName(ym: string | null | undefined): string {
  if (!ym) return "—";
  const [y, m] = ym.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(y, m - 1, 1));
}
/** Whole days from a time until now ("Today", "3 days"). */
export function waited(v: string): string {
  const d = Math.floor((Date.now() - new Date(v).getTime()) / 86400000);
  return d <= 0 ? "Today" : d === 1 ? "1 day" : `${d} days`;
}

export const initials = (name: string): string =>
  name.replace(/^\[TEST\]\s*/, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** "1 company" / "2 companies". */
export const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;

export const PAY_MODES: Record<string, string> = { neft_rtgs: "NEFT / RTGS", upi: "UPI", cheque: "Cheque", cash: "Cash" };
export const EMAIL_KINDS: Record<string, string> = {
  approved: "Approved", rejected: "Not approved", ending_soon: "Ending soon", statement: "Monthly statement",
  pack_80: "QR pack 80%", new_request: "New request",
};
export const HISTORY_AREAS: Record<string, string> = {
  request: "Sign-up request", package: "Package", billing: "Billing", machines: "Machines", details: "Company details", template: "Package template",
};
