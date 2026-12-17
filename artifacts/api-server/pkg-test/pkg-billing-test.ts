/**
 * Packages Phase 5: billing tests with exact amounts. TEST database only; the API must run on it with
 * PKG_JOBS=off and PKG_EMAILS=off. It back-dates rows with SQL to make past months (the API never allows that).
 *   DATABASE_URL=... API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/pkg-billing-test.ts
 */
import { sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import { computeStatement, finalizeMonthForTest, addMonth, thisMonthIST, monthBounds, todayIST } from "./billing-test-helpers.js";
import { runBillingTasks } from "../src/lib/pkg-billing-jobs.js";
import { loginWithOtp } from "./otp-login.js"; // every sign-in needs the email OTP (owner, 16/12/2026)

const API = (process.env.API_URL || "http://localhost:3100").replace(/\/$/, "") + "/api";
let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, detail = "") => { if (cond) pass++; else fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${!cond && detail ? `  (${detail})` : ""}`); };
async function call(method: string, url: string, cookie?: string, body?: unknown) {
  const res = await fetch(API + url, { method, headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text(); let json: any = text; try { json = JSON.parse(text); } catch { /* */ }
  return { status: res.status, json, text, cookies: res.headers.getSetCookie?.() ?? [] };
}
// Security fix H4: after sign-up the pkg_signup cookie is needed too (sign-in is off until approval).
const sid = (c: string[]) => c.map((x) => x.split(";")[0]).filter((x) => x.startsWith("connect.sid=") || x.startsWith("pkg_signup=")).join("; ");
const login = async (u: string, p: string) => sid((await loginWithOtp(API, u, p)).cookies); // (was: one POST /auth/login)
const q = async (s: ReturnType<typeof sql>) => (await db.execute(s)).rows as any[];
const line = (lines: { label: string; amount: number }[], start: string) => lines.find((l) => l.label.startsWith(start))?.amount;

const M0 = thisMonthIST(), M1 = addMonth(M0, -1), M2 = addMonth(M0, -2);
const day = (m: string, d: number) => `${m}-${String(d).padStart(2, "0")}`;
const at = (m: string, d: number) => new Date(`${day(m, d)}T10:00:00+05:30`).toISOString();

/** A company signed up with the old register, approved with the API, plus product + batch from the old API. */
async function newCompany(sm: string, tag: string, validFrom: string, validTo: string) {
  const stamp = `${tag}${Date.now().toString(36)}`;
  const r = await call("POST", "/auth/register", undefined, { username: `t_${stamp}`, email: `${stamp}@test.invalid`, password: "test12345", phone: "9", companyName: `[TEST] Bill ${stamp}`, companyEmail: `co.${stamp}@test.invalid`, companyWebsiteUrl: "" });
  const cookie = sid(r.cookies), companyId = r.json.companyId as number;
  const growth = (await call("GET", "/pkg/templates", sm)).json.templates.find((t: any) => t.key === "growth");
  await call("POST", "/pkg/my/request", cookie, { templateId: growth.id });
  const ap = await call("POST", `/pkg/requests/${companyId}/approve`, sm, { templateId: growth.id, modules: growth.modules, limits: growth.limits, validFrom, validTo });
  if (ap.status !== 200) throw new Error(`approve failed: ${ap.text}`);
  const pr = await call("POST", "/products", cookie, { skuId: `SKU-${stamp}`, name: `Bill product ${stamp}`, skuSize: "10", marketedBy: "Test", mrp: 1, l1Size: 1, l2Size: 1, shipperSize: 10, expiryDate: "2030-01-01" });
  const bt = await call("POST", "/batches", cookie, { productId: pr.json.id, batchNumber: `B${stamp}`, mfgDate: "2026-01-01", expiryDate: "2029-01-01" });
  if (!bt.json?.id) throw new Error(`batch failed: ${bt.text}`);
  return { companyId, cookie, productId: pr.json.id as number, batchId: bt.json.id as number, admin: `t_${stamp}` };
}
/** n codes of one "press" at a time (same created_at), like Generate codes makes them. */
async function codesAt(productId: number, batchId: number | null, level: string, n: number, iso: string, invalid = false) {
  for (let i = 0; i < n; i++) {
    await db.execute(sql`insert into codes (product_id, batch_id, level, raw_string, serial_number, created_at)
      values (${productId}, ${batchId}, ${level}, ${`${invalid ? "INVALID_" : "T"}${productId}_${level}_${iso}_${i}_${Math.random().toString(36).slice(2, 8)}`}, ${`S${i}`}, ${iso})`);
  }
}
const deal = (companyId: number, from: string, d: Record<string, unknown>) => db.execute(sql`insert into pkg_deals
  (company_id, effective_from, software_monthly, code_mode, pack_size, pack_price, extra_code_rate, per_code_rate, reason)
  values (${companyId}, ${from}, ${d.software ?? null}, ${d.mode}, ${d.packSize ?? null}, ${d.packPrice ?? null}, ${d.extra ?? null}, ${d.perCode ?? null}, 'test')`);

async function main() {
  const sm = await login("supermaster", "kp_dk@2026");

  // ================= Company X: pack deal, machine, AMC, extra, adjustment, a later per-code deal ==========
  const X = await newCompany(sm, "x", day(M2, 1), day(addMonth(M0, 10), 1));
  await deal(X.companyId, day(M2, 1), { mode: "pack", software: 2000, packSize: 100, packPrice: 1000, extra: 0.5 });
  await deal(X.companyId, day(M1, 15), { mode: "per_code", software: 2500, perCode: 0.2 }); // mid-month: from M0 on
  await db.execute(sql`insert into pkg_machines (company_id, name, type, installed_on, machine_price, station_monthly, amc_amount, amc_first_due)
    values (${X.companyId}, 'Line 1', 'print', ${day(M2, 10)}, 50000, 500, 1200, ${day(M1, 5)})`);
  await db.execute(sql`insert into pkg_extras (company_id, label, amount, frequency, start_date) values (${X.companyId}, 'Hosting', 300, 'monthly', ${day(M2, 20)})`);
  await db.execute(sql`insert into pkg_adjustments (company_id, month, amount, reason) values (${X.companyId}, ${day(M1, 1)}, -100, 'Line down')`);
  // M2: 150 billed codes in 2 presses + 20 shipper (SSCC, not billed) + 5 INVALID_ (not billed)
  await codesAt(X.productId, X.batchId, "unit", 100, at(M2, 3));
  await codesAt(X.productId, X.batchId, "l1", 50, at(M2, 12));
  await codesAt(X.productId, X.batchId, "shipper", 20, at(M2, 12));
  await codesAt(X.productId, null, "unit", 5, at(M2, 13), true);
  // M1: 80 codes (inside the pack)
  await codesAt(X.productId, X.batchId, "unit", 80, at(M1, 20));

  const s2 = await computeStatement(db, X.companyId, M2);
  ok("M2: 150 codes billed in 2 presses (SSCC and INVALID_ not counted)", s2.codes === 150 && s2.presses === 2, `${s2.codes}/${s2.presses}`);
  ok("M2: pack ₹1,000 + 50 extra × ₹0.5 = ₹25", line(s2.lines, "QR pack") === 1000 && line(s2.lines, "Extra codes") === 25);
  ok("M2: software ₹2,000, station ₹500 (full month), machine ₹50,000 once, Hosting ₹300", line(s2.lines, "Software") === 2000 && line(s2.lines, "Station") === 500 && line(s2.lines, "Machine") === 50000 && line(s2.lines, "Hosting") === 300);
  ok("M2: no AMC yet", line(s2.lines, "AMC") === undefined);
  ok("M2: subtotal 53,825, GST 9,688.50, total 63,513.50", s2.subtotal === 53825 && s2.gst === 9688.5 && s2.total === 63513.5, `${s2.subtotal}/${s2.gst}/${s2.total}`);

  const s1 = await computeStatement(db, X.companyId, M1);
  ok("M1: deal on the 1st (pack) used, not the mid-month per-code deal", s1.deal?.codeMode === "pack" && line(s1.lines, "QR pack") === 1000 && line(s1.lines, "Extra codes") === undefined);
  ok("M1: AMC ₹1,200 due, no machine price again, discount −₹100", line(s1.lines, "AMC") === 1200 && line(s1.lines, "Machine") === undefined && line(s1.lines, "Discount") === -100);
  ok("M1: subtotal 4,900 (1000+2000+500+1200+300−100)", s1.subtotal === 4900, String(s1.subtotal));

  await codesAt(X.productId, X.batchId, "unit", 3, new Date().toISOString());
  const s0 = await computeStatement(db, X.companyId, M0);
  ok("M0: the per-code deal from mid M1 applies now: 3 × ₹0.2 + software ₹2,500", s0.deal?.codeMode === "per_code" && line(s0.lines, "QR codes") === 0.6 && line(s0.lines, "Software") === 2500);
  ok("M0: live total 3,300.60 before GST (0.6+2500+500+300)", s0.subtotal === 3300.6, String(s0.subtotal));

  // Finalize: once, never changes after.
  const id2 = await finalizeMonthForTest(X.companyId, M2);
  ok("finalize M2 = saved", !!id2);
  ok("finalize M2 again = nothing (already final)", (await finalizeMonthForTest(X.companyId, M2)) === null);
  await db.execute(sql`insert into pkg_adjustments (company_id, month, amount, reason) values (${X.companyId}, ${day(M2, 1)}, 999, 'late')`);
  const [f2] = await q(sql`select total from pkg_statements where id = ${id2}`);
  ok("a final statement does not change later", Number(f2.total) === 63513.5, String(f2.total));
  await db.execute(sql`delete from pkg_adjustments where company_id = ${X.companyId} and reason = 'late'`);
  ok("finalize the current month = refused", await finalizeMonthForTest(X.companyId, M0).then(() => false, () => true));

  // Read API: live current month and statements
  const b = (await call("GET", `/pkg/companies/${X.companyId}/billing`, sm)).json;
  ok("billing API: current month live = 3,300.60", b.current?.subtotal === 3300.6);
  ok("billing API: M2 final in the list, balance = its total", b.statements.some((s: any) => s.month === M2 && s.status === "final") && b.balance === 63513.5);
  const myb = (await call("GET", "/pkg/my/billing", X.cookie)).json;
  ok("company Admin sees this month so far", myb.current?.subtotal === 3300.6 && myb.current.lines.length > 0);

  // ================= Company Y: FIRST deal from the 10th: codes before it are not billed ===================
  const Y = await newCompany(sm, "y", day(M1, 1), day(addMonth(M0, 10), 1));
  await deal(Y.companyId, day(M1, 10), { mode: "per_code", software: 1000, perCode: 1 });
  await codesAt(Y.productId, Y.batchId, "unit", 10, at(M1, 5));
  await codesAt(Y.productId, Y.batchId, "unit", 20, at(M1, 15));
  const y1 = await computeStatement(db, Y.companyId, M1);
  // Owner decision A (17/12/2026): the first month from the 10th charges the software by days (per-code price not split).
  const dimY = Number(monthBounds(M1).last.slice(8, 10));
  const swY = Math.round(1000 * ((dimY - 9) / dimY) * 100) / 100;
  ok(`first deal from the 10th: only the 20 codes after it (₹20) + software by days ₹${swY}`, y1.codes === 20 && line(y1.lines, "QR codes") === 20 && line(y1.lines, "Software") === swY, `${y1.codes} ${line(y1.lines, "Software")}`);

  // ================= Company Z: package ended in M2: monthly charges stop in M1 ============================
  const Z = await newCompany(sm, "z", day(M2, 1), day(addMonth(M0, 10), 1));
  await db.execute(sql`update pkg_company_packages set valid_to = ${day(M2, 20)} where company_id = ${Z.companyId}`);
  await deal(Z.companyId, day(M2, 1), { mode: "pack", software: 2000, packSize: 100, packPrice: 1000, extra: 0.5 });
  await db.execute(sql`insert into pkg_machines (company_id, name, type, installed_on, station_monthly) values (${Z.companyId}, 'Z1', 'print', ${day(M2, 2)}, 400)`);
  const z2 = await computeStatement(db, Z.companyId, M2), z1 = await computeStatement(db, Z.companyId, M1);
  ok("expired: the end month is still billed", line(z2.lines, "Software") === 2000 && line(z2.lines, "Station") === 400);
  ok("expired: next month no software / pack / station", z1.expired && line(z1.lines, "Software") === undefined && line(z1.lines, "QR pack") === undefined && line(z1.lines, "Station") === undefined);

  // ================= Legacy / no deal: nothing ==========================================================
  const legacyId = (await q(sql`select id from companies where name = '[TEST] Legacy Co'`))[0].id;
  ok("Legacy company: no statement", (await computeStatement(db, legacyId, M1)).status === "no_package");
  const growthCo = (await q(sql`select id from companies where name = '[TEST] Growth Co'`))[0].id;
  ok("package without a deal: no statement", (await computeStatement(db, growthCo, M1)).status === "no_deal");

  // ================= Hourly billing tasks =================================================================
  const t1 = await runBillingTasks();
  ok("hourly: makes the missing final statements (X: M1; Y: M1; Z: M2, M1)", t1.statements >= 4, JSON.stringify(t1));
  const t2 = await runBillingTasks();
  ok("hourly again: nothing new", t2.statements === 0 && t2.packEmails === 0 && t2.endingEmails === 0, JSON.stringify(t2));
  const em = await q(sql`select kind, status, to_email from pkg_email_log where company_id = ${X.companyId} and kind = 'statement'`);
  ok("statement emails logged for X (M1 by the hourly check)", em.length >= 1 && em.every((e) => ["sent", "failed", "skipped", "queued"].includes(e.status)));
  // Ending soon: 5 days left -> the "7 days" email once.
  const E = await newCompany(sm, "e", day(M1, 1), new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  const t3 = await runBillingTasks(); const t4 = await runBillingTasks();
  const end = await q(sql`select subject from pkg_email_log where company_id = ${E.companyId} and kind = 'ending_soon'`);
  ok("ending soon: one '7 days' email, not repeated", t3.endingEmails >= 1 && t4.endingEmails === 0 && end.length === 1 && end[0].subject.includes("(7 days)"), JSON.stringify(end));
  // 80% of the pack: P has a 100-code pack and made 85 this month.
  const P = await newCompany(sm, "p", day(M1, 1), day(addMonth(M0, 10), 1));
  await deal(P.companyId, day(M1, 1), { mode: "pack", software: 1, packSize: 100, packPrice: 1, extra: 1 });
  await codesAt(P.productId, P.batchId, "unit", 85, new Date().toISOString());
  const t5 = await runBillingTasks(); const t6 = await runBillingTasks();
  const p80 = await q(sql`select to_email from pkg_email_log where company_id = ${P.companyId} and kind = 'pack_80'`);
  ok("80% pack: emails to the Admin and the Super Master, once this month", t5.packEmails === 1 && t6.packEmails === 0 && p80.length >= 2, `${t5.packEmails}/${t6.packEmails}/${p80.length}`);
  const ov = (await call("GET", "/pkg/billing", sm)).json.companies.find((c: any) => c.id === P.companyId);
  ok("billing overview: this month pack 85%", ov?.thisMonth?.packUsedPct === 85, JSON.stringify(ov?.thisMonth));

  // ================= Resend, new-request email, SKU count ==================================================
  ok("email again: final statement = 200", (await call("POST", `/pkg/companies/${X.companyId}/statements/${M2}/email`, sm)).status === 200);
  ok("email again: no statement = 404", (await call("POST", `/pkg/companies/${X.companyId}/statements/2001-01/email`, sm)).status === 404);
  const nr = await q(sql`select count(*)::int n from pkg_email_log where company_id = ${X.companyId} and kind = 'new_request'`);
  ok("new request emailed to the Super Master", nr[0].n >= 1);
  await call("POST", "/products", X.cookie, { skuId: `SKU-2-${Date.now()}`, name: "Bill  product  spaces", skuSize: "20", marketedBy: "Test", mrp: 1, l1Size: 1, l2Size: 1, shipperSize: 10, expiryDate: "2030-01-01" });
  const pk = (await call("GET", `/pkg/companies/${X.companyId}/package`, sm)).json;
  ok("SKUs counted by SKU ID (2)", pk.limits.skus.used === 2, String(pk.limits.skus.used));

  console.log(`\npkg billing: ${pass} passed, ${fail} failed  (months ${M2}, ${M1}, ${M0}; today ${todayIST()}; ${monthBounds(M0).first})`);
  if (fail) process.exitCode = 1;
}
main().then(() => pool.end()).catch(async (err) => { console.error(err.message || err); await pool.end(); process.exit(1); });
