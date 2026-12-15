/**
 * Packages: small input checks for the write API (no new dependency).
 * Each reader returns the value or records a plain-English error; `v.ok` says whether all passed.
 */
import { PKG_MODULES } from "./pkg-catalog.js";
import type { PkgLimits } from "@workspace/db";

export class Check {
  errors: string[] = [];
  constructor(private body: Record<string, unknown>) {}
  get ok() { return this.errors.length === 0; }
  private fail(msg: string) { this.errors.push(msg); return undefined; }
  private raw(k: string) { return this.body?.[k]; }
  has(k: string) { return this.raw(k) !== undefined; }

  /** Trimmed text. */
  text(k: string, label: string, o: { required?: boolean; max?: number; pattern?: RegExp; hint?: string } = {}): string | null | undefined {
    const v = this.raw(k);
    if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) return o.required ? this.fail(`${label} is required`) : null;
    if (typeof v !== "string") return this.fail(`${label} must be text`);
    const t = v.trim();
    if (t.length > (o.max ?? 500)) return this.fail(`${label} is too long (most ${o.max ?? 500} characters)`);
    if (o.pattern && !o.pattern.test(t)) return this.fail(`${label} ${o.hint ?? "is not valid"}`);
    return t;
  }

  /** A reason for a change (required when `required`). */
  reason(required = true) { return this.text("reason", "Reason", { required, max: 500 }); }

  /** Money in rupees: 0 or more, at most 2 decimals (or 4 for a per-code rate). */
  money(k: string, label: string, o: { required?: boolean; decimals?: 2 | 4; allowNegative?: boolean; max?: number } = {}): number | null | undefined {
    const v = this.raw(k);
    if (v === undefined || v === null || v === "") return o.required ? this.fail(`${label} is required`) : null;
    const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/,/g, "")) : NaN;
    if (!Number.isFinite(n)) return this.fail(`${label} must be a number`);
    if (!o.allowNegative && n < 0) return this.fail(`${label} cannot be below 0`);
    const d = o.decimals ?? 2;
    if (Math.abs(n * 10 ** d - Math.round(n * 10 ** d)) > 1e-6) return this.fail(`${label} can have at most ${d} decimals`);
    if (Math.abs(n) > (o.max ?? 100_000_000)) return this.fail(`${label} is too large`);
    return n;
  }

  /** Whole number 0 or more. */
  int(k: string, label: string, o: { required?: boolean; min?: number; max?: number } = {}): number | null | undefined {
    const v = this.raw(k);
    if (v === undefined || v === null || v === "") return o.required ? this.fail(`${label} is required`) : null;
    const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/,/g, "")) : NaN;
    if (!Number.isInteger(n)) return this.fail(`${label} must be a whole number`);
    if (n < (o.min ?? 0)) return this.fail(`${label} must be at least ${o.min ?? 0}`);
    if (n > (o.max ?? 1_000_000_000)) return this.fail(`${label} is too large`);
    return n;
  }

  bool(k: string, label: string, required = false): boolean | undefined {
    const v = this.raw(k);
    if (v === undefined) return required ? this.fail(`${label} is required`) : undefined;
    if (typeof v !== "boolean") return this.fail(`${label} must be true or false`);
    return v;
  }

  /** A calendar date as YYYY-MM-DD. */
  date(k: string, label: string, o: { required?: boolean; notBefore?: string } = {}): string | null | undefined {
    const v = this.raw(k);
    if (v === undefined || v === null || v === "") return o.required ? this.fail(`${label} is required`) : null;
    if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return this.fail(`${label} must be a date`);
    const d = new Date(`${v}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return this.fail(`${label} is not a real date`);
    if (o.notBefore && v < o.notBefore) return this.fail(`${label} cannot be before ${o.notBefore.split("-").reverse().join("/")}`);
    return v;
  }

  oneOf<T extends string>(k: string, label: string, values: readonly T[], required = true): T | null | undefined {
    const v = this.raw(k);
    if (v === undefined || v === null || v === "") return required ? this.fail(`${label} is required`) : null;
    if (typeof v !== "string" || !values.includes(v as T)) return this.fail(`${label} must be one of: ${values.join(", ")}`);
    return v as T;
  }

  /** Module keys: known, no duplicates, and every dependency also on. */
  modules(k = "modules"): string[] | undefined {
    const v = this.raw(k);
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) return this.fail("Modules must be a list");
    const known = new Map(PKG_MODULES.map((m) => [m.key, m]));
    const list = [...new Set(v as string[])];
    const unknown = list.filter((x) => !known.has(x));
    if (unknown.length) return this.fail(`Unknown module: ${unknown.join(", ")}`);
    for (const key of list) {
      const m = known.get(key)!;
      const missing = (m.needs ?? []).filter((n) => !list.includes(n));
      if (missing.length) return this.fail(`${m.name} needs ${missing.map((n) => known.get(n)!.name).join(" and ")}`);
    }
    return PKG_MODULES.map((m) => m.key).filter((x) => list.includes(x)); // catalogue order
  }

  /** Limits: each a whole number 0 or more, or null (= set per company / no limit). */
  limits(k = "limits"): PkgLimits | undefined {
    const v = this.raw(k);
    if (!v || typeof v !== "object" || Array.isArray(v)) return this.fail("Limits must be given");
    const out: PkgLimits = {};
    for (const key of ["products", "skus", "users", "plants"] as const) {
      const x = (v as Record<string, unknown>)[key];
      if (x === undefined || x === null || x === "") { out[key] = null; continue; }
      if (typeof x !== "number" || !Number.isInteger(x) || x < 0 || x > 1_000_000) return this.fail(`Limit for ${key} must be a whole number 0 or more`);
      out[key] = x;
    }
    return out;
  }
}

/** Today as YYYY-MM-DD, India time. */
export const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
export const monthStartIST = () => `${todayIST().slice(0, 7)}-01`;
export function addMonths(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}
/** End date for a length starting on `from` (inclusive): 1 year from 01/03/2027 = 29/02/2028. */
export function endFor(from: string, months: number): string {
  const e = new Date(`${addMonths(from, months)}T00:00:00Z`);
  e.setUTCDate(e.getUTCDate() - 1);
  return e.toISOString().slice(0, 10);
}
