/**
 * Packages Phase 5 (owner approved 15/12/2026): the monthly bill. Read only here; finalize / emails are in
 * pkg-billing-jobs.ts. Calendar months in India time; months are "YYYY-MM".
 *
 * Owner rules used here:
 *  - QR codes billed = codes made with "Generate codes" (they have a batch), levels unit / L1 / L2 (GS1 and non-GS1).
 *    Not billed: shipper / pallet SSCC labels, and the "INVALID_" rows the public scan page adds.
 *  - A month uses the deal in force on its 1st; a deal that starts later in the month counts from the next month.
 *    Exception: the company's FIRST deal counts from its own start date (codes from that day).
 *  - Owner decision A (17/12/2026): in that first month, when it starts after the 1st, the software price and the
 *    QR pack (its price AND its codes) are charged by days: days from the start date to the month end ÷ days in the
 *    month. Station software, machine price, AMC, extras and per-code prices are not split.
 *  - Pack: pack price + codes above the pack × extra rate; unused codes do not carry over. Or per code × rate.
 *  - Station software: every machine, full month, from the month it was installed (until the month it was removed).
 *  - Machine price once, in the month it was installed. AMC in the month it is due (yearly from the first due date).
 *  - Extras: monthly every month they run; yearly in the month of their start date.
 *  - Package ended and not renewed: software, pack and stations stop from the month after the end date
 *    (the statement says "Expired"); one-time items, AMC, extras and adjustments still show.
 *  - GST 18% is approximate (the GST invoice comes separately from Unique Techno Mech).
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { nextAmcDue } from "./pkg-read.js";

type Row = Record<string, any>;
type Q = Pick<typeof db, "execute">;
const rows = async (tx: Q, q: ReturnType<typeof sql>): Promise<Row[]> => (await tx.execute(q)).rows as Row[];
const r2 = (n: number) => Math.round(n * 100) / 100;
const N = (v: unknown) => (v === null || v === undefined ? null : Number(v));
/** ₹4,999 / ₹0.12 in Indian format for the line details. */
// QC 17/12/2026: a rate with paise shows 2 decimals (₹0.10, not ₹0.1); whole rupees stay ₹4,999.
const rs = (v: unknown) => `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2, maximumFractionDigits: 4 })}`;

export const GST_RATE = 0.18;
export const BILLED_LEVELS = ["unit", "l1", "l2"] as const;

export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
export const thisMonthIST = () => todayIST().slice(0, 7);
export function addMonth(m: string, n: number): string {
  const [y, mm] = m.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, mm - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
/** First / last calendar day of a month and its India-time start / end as the ISO text the codes table stores. */
export function monthBounds(m: string) {
  const first = `${m}-01`;
  const next = addMonth(m, 1);
  const lastDay = new Date(Date.UTC(Number(next.slice(0, 4)), Number(next.slice(5, 7)) - 1, 0)).getUTCDate();
  return {
    first, last: `${m}-${String(lastDay).padStart(2, "0")}`,
    startIso: new Date(`${first}T00:00:00+05:30`).toISOString(),
    endIso: new Date(`${next}-01T00:00:00+05:30`).toISOString(),
  };
}
const dayStartIso = (d: string) => new Date(`${d}T00:00:00+05:30`).toISOString();
const dmy = (d: string) => d.split("-").reverse().join("/");

/** Billed codes of a company between two ISO times (end excluded), and how many "Generate" presses made them. */
export async function countCodes(tx: Q, companyId: number, fromIso: string, toIso: string) {
  const [r] = await rows(tx, sql`
    select count(*)::int as codes, count(distinct (c.batch_id, c.created_at, c.level))::int as presses
    from codes c join products p on p.id = c.product_id
    where p.company_id = ${companyId} and c.batch_id is not null
      and c.level in ('unit', 'l1', 'l2') and c.raw_string not like 'INVALID\\_%'
      and c.created_at >= ${fromIso} and c.created_at < ${toIso}`);
  return { codes: Number(r?.codes ?? 0), presses: Number(r?.presses ?? 0) };
}

/** The deal for a month: the one in force on the 1st; else the company's first deal if it starts this month. */
export async function dealForMonth(tx: Q, companyId: number, m: string): Promise<{ deal: Row; from: string } | null> {
  const b = monthBounds(m);
  const [onFirst] = await rows(tx, sql`select * from pkg_deals where company_id = ${companyId} and effective_from <= ${b.first}
    order by effective_from desc, id desc limit 1`);
  if (onFirst) return { deal: onFirst, from: b.first };
  const [firstEver] = await rows(tx, sql`select * from pkg_deals where company_id = ${companyId} order by effective_from, id limit 1`);
  if (firstEver && String(firstEver.effective_from) <= b.last) {
    // The first deal: from its own start date (several deals in that month: the latest one starting by month end).
    const [latest] = await rows(tx, sql`select * from pkg_deals where company_id = ${companyId} and effective_from <= ${b.last}
      order by effective_from desc, id desc limit 1`);
    return { deal: latest!, from: String(firstEver.effective_from) };
  }
  return null;
}

export type Line = { label: string; amount: number; detail?: string };
export type StatementCalc = {
  month: string; status: "no_package" | "no_deal" | "not_started" | "ok";
  expired: boolean; lines: Line[]; subtotal: number; gst: number; total: number;
  codes: number; presses: number; packSize: number | null; extraCodes: number; packUsedPct: number | null;
  deal: { id: number; codeMode: string; from: string } | null;
};

/** Owner decision A (17/12/2026): share of the first month when the first deal starts after the 1st, else null. */
export function firstMonthShare(from: string, m: string): { share: number; days: number; dim: number } | null {
  const b = monthBounds(m);
  if (!(from > b.first && from <= b.last)) return null;
  const dim = Number(b.last.slice(8, 10));
  const days = dim - Number(from.slice(8, 10)) + 1;
  return { share: days / dim, days, dim };
}

/** Works out one month's statement for a company (does not save anything). */
export async function computeStatement(tx: Q, companyId: number, m: string): Promise<StatementCalc> {
  const b = monthBounds(m);
  const empty = (status: StatementCalc["status"]): StatementCalc => ({
    month: m, status, expired: false, lines: [], subtotal: 0, gst: 0, total: 0, codes: 0, presses: 0, packSize: null, extraCodes: 0, packUsedPct: null, deal: null,
  });
  const [p] = await rows(tx, sql`select p.status, p.valid_from, p.valid_to, t.name as package_name
    from pkg_company_packages p left join pkg_templates t on t.id = p.template_id where p.company_id = ${companyId}`);
  if (!p || p.status !== "active") return empty("no_package");
  if (p.valid_from && String(p.valid_from) > b.last) return empty("not_started");
  const dm = await dealForMonth(tx, companyId, m);
  if (!dm) return empty("no_deal");
  const d = dm.deal;
  // Package ended before this month started (and not renewed): monthly charges stop.
  const expired = !!p.valid_to && String(p.valid_to) < b.first;
  const lines: Line[] = [];

  // ---- QR codes ----
  const fromIso = dm.from > b.first ? dayStartIso(dm.from) : b.startIso;
  const { codes, presses } = await countCodes(tx, companyId, fromIso, b.endIso);
  const part = firstMonthShare(dm.from, m);
  const partText = part ? `${part.days} of ${part.dim} days, from ${dmy(dm.from)}` : null;
  const fullPack = d.code_mode === "pack" ? N(d.pack_size) : null;
  const packSize = fullPack !== null && part ? Math.round(fullPack * part.share) : fullPack;
  let extraCodes = 0;
  const pressText = `${codes.toLocaleString("en-IN")} codes made in ${presses} Generate press${presses === 1 ? "" : "es"}${dm.from > b.first ? ` from ${dmy(dm.from)}` : ""}`;
  if (d.code_mode === "pack") {
    if (!expired) lines.push({ label: `QR pack (${(packSize ?? 0).toLocaleString("en-IN")} codes)`, amount: r2((N(d.pack_price) ?? 0) * (part ? part.share : 1)), detail: part ? `${codes.toLocaleString("en-IN")} codes in ${presses} Generate press${presses === 1 ? "" : "es"} · ${part.days} of ${part.dim} days of the ${(fullPack ?? 0).toLocaleString("en-IN")}-code pack, from ${dmy(dm.from)}` : pressText });
    extraCodes = Math.max(0, codes - (expired ? 0 : packSize ?? 0));
    if (extraCodes > 0) lines.push({ label: "Extra codes", amount: r2(extraCodes * (N(d.extra_code_rate) ?? 0)), detail: `${extraCodes.toLocaleString("en-IN")} × ${rs(d.extra_code_rate)}` });
  } else if (codes > 0) {
    lines.push({ label: "QR codes", amount: r2(codes * (N(d.per_code_rate) ?? 0)), detail: `${pressText} × ${rs(d.per_code_rate)}` });
  } else {
    lines.push({ label: "QR codes", amount: 0, detail: pressText });
  }

  // ---- Software ----
  if (!expired && N(d.software_monthly)) lines.push({ label: `Software${p.package_name ? ` · ${p.package_name}` : ""}`, amount: r2(N(d.software_monthly)! * (part ? part.share : 1)), ...(partText ? { detail: partText } : {}) });

  // ---- Machines: station software, machine price, AMC ----
  const machines = await rows(tx, sql`select * from pkg_machines where company_id = ${companyId}
    and installed_on <= ${b.last} and (removed_on is null or removed_on >= ${b.first}) order by id`);
  const stations = machines.filter((x) => N(x.station_monthly));
  if (!expired && stations.length) {
    lines.push({
      label: `Station software · ${stations.length} machine${stations.length > 1 ? "s" : ""}`,
      amount: r2(stations.reduce((s, x) => s + N(x.station_monthly)!, 0)),
      detail: stations.map((x) => `${x.name} ${rs(x.station_monthly)}`).join(" · "),
    });
  }
  for (const x of machines) {
    if (N(x.machine_price) && String(x.installed_on) >= b.first && String(x.installed_on) <= b.last) {
      lines.push({ label: `Machine · ${x.name}`, amount: r2(N(x.machine_price)!), detail: "One time" });
    }
    if (N(x.amc_amount) && x.amc_first_due) {
      const due = nextAmcDue(String(x.amc_first_due), b.first);
      if (due && due <= b.last) lines.push({ label: `AMC · ${x.name}`, amount: r2(N(x.amc_amount)!), detail: `Due ${dmy(due)}` });
    }
  }

  // ---- Extras ----
  const extras = await rows(tx, sql`select * from pkg_extras where company_id = ${companyId} and start_date <= ${b.last}
    and (end_date is null or end_date >= ${b.first}) order by id`);
  for (const e of extras) {
    const start = String(e.start_date);
    if (e.frequency === "monthly" || start.slice(5, 7) === m.slice(5, 7)) {
      lines.push({ label: e.label, amount: r2(N(e.amount)!), detail: e.frequency === "yearly" ? "Yearly" : "Monthly" });
    }
  }

  // ---- Adjustments ----
  for (const a of await rows(tx, sql`select amount, reason from pkg_adjustments where company_id = ${companyId} and month = ${b.first} order by id`)) {
    lines.push({ label: N(a.amount)! < 0 ? "Discount" : "Extra charge", amount: r2(N(a.amount)!), detail: a.reason });
  }

  const subtotal = r2(lines.reduce((s, l) => s + l.amount, 0));
  const gst = r2(Math.max(0, subtotal) * GST_RATE);
  return {
    month: m, status: "ok", expired, lines, subtotal, gst, total: r2(subtotal + gst),
    codes, presses, packSize, extraCodes, packUsedPct: packSize ? Math.round((codes / packSize) * 100) : null,
    deal: { id: d.id, codeMode: d.code_mode, from: dm.from },
  };
}

/**
 * QR codes day by day (owner approved 17/12/2026, read only): every "Generate" press of a month with its time, codes,
 * the month total after it and what went above the pack. Same counting as computeStatement (countCodes): codes with a
 * batch, levels unit / L1 / L2, no "INVALID_" rows; one press = same batch + same created_at + same level.
 * Presses before the deal's start (or in a month with no deal / no active package) are listed as not billed.
 * Nothing is written.
 */
export type CodePress = {
  at: string; productName: string; batchNumber: string | null; level: string; codes: number;
  billed: boolean; monthTotalAfter: number; extraCodes: number; charge: number | null;
};
export async function getCodePresses(tx: Q, companyId: number, m: string) {
  const b = monthBounds(m);
  const [p] = await rows(tx, sql`select status, valid_from, valid_to from pkg_company_packages where company_id = ${companyId}`);
  let status: StatementCalc["status"] = "ok";
  if (!p || p.status !== "active") status = "no_package";
  else if (p.valid_from && String(p.valid_from) > b.last) status = "not_started";
  const dm = status === "ok" ? await dealForMonth(tx, companyId, m) : null;
  if (status === "ok" && !dm) status = "no_deal";
  const d = dm?.deal ?? null;
  const expired = !!p?.valid_to && String(p.valid_to) < b.first;
  const billedFromIso = dm ? (dm.from > b.first ? dayStartIso(dm.from) : b.startIso) : null;
  const part = dm ? firstMonthShare(dm.from, m) : null;
  const fullPack = d && d.code_mode === "pack" ? N(d.pack_size) : null;
  const packSize = fullPack !== null && part ? Math.round(fullPack * part.share) : fullPack; // decision A, same as computeStatement
  const packEff = d && d.code_mode === "pack" ? (expired ? 0 : packSize ?? 0) : null;
  const extraRate = d && d.code_mode === "pack" ? N(d.extra_code_rate) : null;
  const perCodeRate = d && d.code_mode !== "pack" ? N(d.per_code_rate) : null;

  const list = await rows(tx, sql`
    select c.created_at, c.level, p.name as product_name, bt.batch_number, count(*)::int as codes
    from codes c join products p on p.id = c.product_id left join batches bt on bt.id = c.batch_id
    where p.company_id = ${companyId} and c.batch_id is not null
      and c.level in ('unit', 'l1', 'l2') and c.raw_string not like 'INVALID\\_%'
      and c.created_at >= ${b.startIso} and c.created_at < ${b.endIso}
    group by c.batch_id, c.created_at, c.level, p.name, bt.batch_number
    order by c.created_at, c.batch_id, c.level`);

  let runBilled = 0;
  let runAll = 0;
  let extraTotal = 0;
  let chargeTotal = 0;
  const presses: CodePress[] = list.map((r) => {
    const codes = Number(r.codes);
    runAll += codes;
    const billed = status === "ok" && !!billedFromIso && String(r.created_at) >= billedFromIso;
    let extra = 0;
    let charge: number | null = null;
    if (billed) {
      const before = runBilled;
      runBilled += codes;
      if (packEff !== null) {
        extra = Math.max(0, runBilled - packEff) - Math.max(0, before - packEff);
        charge = r2(extra * (extraRate ?? 0));
      } else {
        charge = r2(codes * (perCodeRate ?? 0));
      }
      extraTotal += extra;
      chargeTotal += charge;
    }
    return {
      at: String(r.created_at), productName: String(r.product_name), batchNumber: r.batch_number ?? null, level: String(r.level),
      codes, billed, monthTotalAfter: billed ? runBilled : runAll, extraCodes: extra, charge,
    };
  });

  return {
    month: m, status, expired,
    billedFrom: dm ? (dm.from > b.first ? dm.from : b.first) : null,
    codeMode: d ? String(d.code_mode) : null, packSize, extraRate, perCodeRate,
    totals: { presses: presses.length, codes: runAll, billedCodes: runBilled, extraCodes: extraTotal, charge: r2(chargeTotal) },
    presses: presses.reverse(), // newest first
  };
}
