/**
 * QR codes day by day (17/12/2026): checks GET /pkg/companies/:id/codes logic (getCodePresses) against the month's
 * statement (computeStatement) on a TEST database. Inserts its own rows; refuses a database without "test" in the name.
 * Run: DATABASE_URL=...ariontra_pkg_test pnpm --filter @workspace/api-server exec tsx pkg-test/qr-codes-test.ts
 */
import { sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import { computeStatement, getCodePresses } from "../src/lib/pkg-billing.js";

if (!/test/i.test(process.env.DATABASE_URL ?? "")) throw new Error("Use a TEST database (its name must contain 'test').");
let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, got?: unknown) => { if (cond) pass++; else { fail++; console.log("FAIL", name, got ?? ""); } };
const one = async (q: ReturnType<typeof sql>) => (await db.execute(q)).rows[0] as Record<string, any>;
const now = new Date().toISOString();
const ist = (d: string, t: string) => new Date(`${d}T${t}:00+05:30`).toISOString();

async function company(name: string, deal: { from: string; mode: "pack" | "per_code"; pack?: number; packPrice?: number; extra?: number; per?: number } | null) {
  const c = await one(sql`insert into companies (name, email, address, subscription_plan, subscription_status, created_at) values (${name}, 'x@test.invalid', 'a', 'basic', 'active', ${now}) returning id`);
  await db.execute(sql`insert into pkg_company_packages (company_id, status, valid_from) values (${c.id}, 'active', '2026-11-01')`);
  if (deal) await db.execute(sql`insert into pkg_deals (company_id, effective_from, code_mode, software_monthly, pack_size, pack_price, extra_code_rate, per_code_rate, reason)
    values (${c.id}, ${deal.from}, ${deal.mode}, 0, ${deal.pack ?? null}, ${deal.packPrice ?? null}, ${deal.extra ?? null}, ${deal.per ?? null}, 'test')`);
  const p = await one(sql`insert into products (company_id, sku_id, name, sku_size, marketed_by, mrp, l1_size, l2_size, shipper_size, expiry_date, created_at)
    values (${c.id}, ${"SKU" + c.id}, 'Paracetamol 500 mg', '10', 'x', '1', 1, 1, 1, '2028-01-01', ${now}) returning id`);
  const b = await one(sql`insert into batches (product_id, batch_number, mfg_date, expiry_date, created_at) values (${p.id}, ${"PCM-" + c.id}, '2026-12-01', '2028-01-01', ${now}) returning id`);
  return { id: Number(c.id), product: Number(p.id), batch: Number(b.id) };
}
let serial = 0;
async function press(co: { product: number; batch: number }, at: string, n: number, level = "unit", raw = "") {
  await db.execute(sql`insert into codes (product_id, batch_id, level, raw_string, created_at)
    select ${co.product}, ${co.batch}, ${level}, ${raw} || ${"R" + Date.now() + "-" + ++serial + "-"} || g, ${at} from generate_series(1, ${n}) g`);
}

// A: pack 5,000 + ₹0.10 extra, deal from 01/12/2026. 8 presses, 6,500 codes (the owner's case), 1,500 above the pack.
const A = await company("[TEST] QR pack", { from: "2026-12-01", mode: "pack", pack: 5000, packPrice: 4000, extra: 0.1 });
for (const [d, t, n, lv] of [["2026-12-14", "09:30", 800, "unit"], ["2026-12-14", "16:10", 200, "l1"], ["2026-12-15", "10:00", 1500, "unit"],
  ["2026-12-16", "10:05", 1000, "unit"], ["2026-12-16", "11:40", 1000, "unit"], ["2026-12-16", "13:15", 1000, "unit"],
  ["2026-12-16", "15:30", 500, "l1"], ["2026-12-16", "17:50", 500, "unit"]] as const) await press(A, ist(d, t), n, lv);
await press(A, ist("2026-12-16", "18:00"), 7, "sscc");                 // not billed: shipper / pallet
await press(A, ist("2026-12-16", "18:05"), 3, "unit", "INVALID_");     // not billed: scan page placeholder
await press(A, ist("2026-11-30", "23:59"), 50);                         // previous month
const a = await getCodePresses(db, A.id, "2026-12");
const sa = await computeStatement(db, A.id, "2026-12");
ok("A status ok", a.status === "ok", a.status);
ok("A 8 presses", a.totals.presses === 8, a.totals.presses);
ok("A 6,500 codes", a.totals.codes === 6500 && a.totals.billedCodes === 6500, a.totals);
ok("A 1,500 above pack", a.totals.extraCodes === 1500, a.totals.extraCodes);
ok("A charge ₹150", a.totals.charge === 150, a.totals.charge);
ok("A same as statement (codes, extra)", sa.codes === a.totals.codes && sa.extraCodes === a.totals.extraCodes && sa.presses === a.totals.presses, [sa.codes, sa.extraCodes, sa.presses]);
const crossing = a.presses.find((p) => p.at === ist("2026-12-16", "13:15"))!;
ok("A press that fills the pack: 500 extra, total 5,500", crossing.extraCodes === 500 && crossing.monthTotalAfter === 5500 && crossing.charge === 50, crossing);
ok("A newest first", a.presses[0]!.at === ist("2026-12-16", "17:50") && a.presses[0]!.monthTotalAfter === 6500, a.presses[0]);
ok("A L1 press kept apart", a.presses.some((p) => p.level === "l1" && p.codes === 200), "");
ok("A product and batch names", a.presses[0]!.productName === "Paracetamol 500 mg" && a.presses[0]!.batchNumber === `PCM-${A.id}`, a.presses[0]);

// B: deal starts 01/01/2027 (the owner's case): December codes listed, not billed.
const B = await company("[TEST] QR no deal yet", { from: "2027-01-01", mode: "pack", pack: 5000, packPrice: 4000, extra: 0.1 });
await press(B, ist("2026-12-16", "10:00"), 5000); await press(B, ist("2026-12-16", "12:00"), 1500);
const b = await getCodePresses(db, B.id, "2026-12");
ok("B status no_deal", b.status === "no_deal", b.status);
ok("B codes listed, none billed", b.totals.codes === 6500 && b.totals.billedCodes === 0 && b.totals.charge === 0 && b.presses.every((p) => !p.billed && p.charge === null), b.totals);
ok("B month total runs over all codes", b.presses[0]!.monthTotalAfter === 6500, b.presses[0]);

// C: first deal from 15/12/2026, per code ₹0.20: codes before the 15th are not billed.
const C = await company("[TEST] QR per code", { from: "2026-12-15", mode: "per_code", per: 0.2 });
await press(C, ist("2026-12-14", "10:00"), 100); await press(C, ist("2026-12-15", "00:10"), 300); await press(C, ist("2026-12-16", "09:00"), 200);
const c = await getCodePresses(db, C.id, "2026-12");
const sc = await computeStatement(db, C.id, "2026-12");
ok("C billed from 15/12", c.billedFrom === "2026-12-15", c.billedFrom);
ok("C 600 made, 500 billed, ₹100", c.totals.codes === 600 && c.totals.billedCodes === 500 && c.totals.charge === 100, c.totals);
ok("C 14/12 press not billed", c.presses.find((p) => p.at === ist("2026-12-14", "10:00"))!.billed === false, "");
const scCodes = sc.lines.find((l) => l.label === "QR codes");
ok("C same as statement", sc.codes === c.totals.billedCodes && scCodes?.amount === c.totals.charge, [sc.codes, scCodes]);

// E (decision A, 17/12/2026): FIRST deal from 17/12/2026, pack 5,000 for ₹4,000, software ₹15,000: December is 15 of 31 days.
const E = await company("[TEST] QR first month by days", { from: "2026-12-17", mode: "pack", pack: 5000, packPrice: 4000, extra: 0.1 });
await db.execute(sql`update pkg_deals set software_monthly = 15000 where company_id = ${E.id}`);
await press(E, ist("2026-12-16", "10:00"), 500);  // before the start: not billed
await press(E, ist("2026-12-17", "10:00"), 2000); await press(E, ist("2026-12-18", "10:00"), 1000);
const e = await getCodePresses(db, E.id, "2026-12");
const se = await computeStatement(db, E.id, "2026-12");
const packE = Math.round(5000 * 15 / 31); // 2,419
ok("E pack by days", e.packSize === packE && se.packSize === packE, [e.packSize, se.packSize]);
ok("E 3,000 billed, above the prorated pack", e.totals.billedCodes === 3000 && e.totals.extraCodes === 3000 - packE && se.extraCodes === 3000 - packE, e.totals);
const lineE = (l: string) => se.lines.find((x) => x.label.startsWith(l))?.amount;
ok("E software ₹15,000 × 15/31", lineE("Software") === Math.round(15000 * 15 / 31 * 100) / 100, lineE("Software"));
ok("E pack price ₹4,000 × 15/31", lineE("QR pack") === Math.round(4000 * 15 / 31 * 100) / 100, lineE("QR pack"));
ok("E extra charge equals the statement's", e.totals.charge === (lineE("Extra codes") ?? 0), [e.totals.charge, lineE("Extra codes")]);
const sa2 = await computeStatement(db, A.id, "2026-12");
ok("A (deal from the 1st) not split", sa2.lines.find((x) => x.label.startsWith("QR pack"))?.amount === 4000 && sa2.packSize === 5000, "");

// D: legacy company (no package): listed, not billed. Empty month.
const D = await one(sql`insert into companies (name, email, address, subscription_plan, subscription_status, created_at) values ('[TEST] QR legacy', 'x@test.invalid', 'a', 'basic', 'active', ${now}) returning id`);
const d = await getCodePresses(db, Number(D.id), "2026-12");
ok("D no_package, empty", d.status === "no_package" && d.presses.length === 0 && d.totals.codes === 0, d);

console.log(`qr-codes-test: ${pass} passed, ${fail} failed`);
await pool.end();
process.exit(fail ? 1 : 0);
