/**
 * Packages Phase 4: tests that the OLD app follows the packages (and that Legacy companies do not change).
 * Needs a FRESH test database filled by setup-test-db.ts and the API running on it (PKG_ENFORCE not "off").
 *   DATABASE_URL=... API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/pkg-enforce-test.ts
 * It reads the database directly to check users.is_active / enabled_modules and the old subscription columns.
 */
import { sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import { applyPackage, releaseAllHolds } from "../src/lib/pkg-enforce.js";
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
const mods = async (username: string) => String((await q(sql`select enabled_modules from users where username = ${username}`))[0]?.enabled_modules ?? "").split(",").filter(Boolean);
const active = async (username: string) => (await q(sql`select is_active from users where username = ${username}`))[0]?.is_active as boolean;
const plan = async (name: string) => (await q(sql`select subscription_plan as p, subscription_status as s, subscription_expires_at as e from companies where name = ${name}`))[0];
const coId = async (name: string) => (await q(sql`select id from companies where name = ${name}`))[0]?.id as number;
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const plusDays = (n: number) => { const d = new Date(`${today()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function main() {
  const sm = await login("supermaster", "kp_dk@2026");
  const starter = await coId("[TEST] Starter Co"), ent = await coId("[TEST] Enterprise Co");

  // Snapshot of the companies that must NOT change.
  const untouched = ["demo_admin", "demo_manager", "demo_op", "test_legacy_admin"];
  const before = Object.fromEntries(await Promise.all(untouched.map(async (u) => [u, { m: (await mods(u)).join(","), a: await active(u) }])));
  const plansBefore = { luphonix: await plan("luphonix"), legacy: await plan("[TEST] Legacy Co") };
  // A Starter user who never had Mapping code (must never get it from us).
  await db.execute(sql`insert into users (username, email, password_hash, role, company_id, enabled_modules, created_at)
    select 'test_starter_nomap', 'nomap@test.invalid', password_hash, 'operator', ${starter}, 'dashboard,generate_codes', now()::text
    from users where username = 'test_starter_admin' and not exists (select 1 from users where username = 'test_starter_nomap')`);

  // ---- Dry run (PKG_ENFORCE=off): reports, writes nothing ------------------------------------------
  process.env.PKG_ENFORCE = "off";
  const dry = await db.transaction((tx) => applyPackage(tx, starter, null));
  delete process.env.PKG_ENFORCE;
  ok("dry run: lists changes", dry.dryRun && dry.changes.length > 0, JSON.stringify(dry.changes));
  ok("dry run: nothing written", (await mods("test_starter_admin")).includes("mapping_code") && (await q(sql`select count(*)::int n from pkg_holds`))[0].n === 0);

  // ---- The check -------------------------------------------------------------------------------------
  const run = await call("POST", "/pkg/check-now", sm);
  ok("check-now as Super Master = ran", run.status === 200 && run.json.ran === true, run.text);
  ok("check-now as Admin = 403", (await call("POST", "/pkg/check-now", await login("test_starter_admin", "test123"))).status === 403);

  // Aggregation off (Starter): mapping_code + summary out, the rest stays.
  const sa = await mods("test_starter_admin");
  ok("Starter (no aggregation): Admin lost mapping_code and summary", !sa.includes("mapping_code") && !sa.includes("summary"), sa.join(","));
  ok("Starter: Admin kept the other modules", ["dashboard", "users", "products", "batches", "generate_codes", "reports"].every((m) => sa.includes(m)), sa.join(","));
  ok("Starter: holds recorded", (await q(sql`select count(*)::int n from pkg_holds where company_id = ${starter} and released_at is null and kind = 'module'`))[0].n >= 4);
  const sp = await plan("[TEST] Starter Co");
  ok("Starter: old plan = enterprise / active / end date", sp.p === "enterprise" && sp.s === "active" && !!sp.e, JSON.stringify(sp));
  // Growth has aggregation: keeps mapping_code.
  ok("Growth (aggregation on): keeps mapping_code", (await mods("test_growth_admin")).includes("mapping_code"));
  // Codes stopped (Enterprise): generate_codes out; the OLD POST /codes refuses.
  ok("Enterprise (codes stopped): lost generate_codes", !(await mods("test_enterprise_admin")).includes("generate_codes"));
  const eAdmin = await login("test_enterprise_admin", "test123");
  ok("Enterprise: OLD POST /codes = 403", (await call("POST", "/codes", eAdmin, { batchId: 1, level: "unit", quantity: 1 })).status === 403);
  ok("Enterprise: sign-in and data still work", (await call("GET", "/products", eAdmin)).status === 200);
  // Expired: generate_codes out, old status "expired".
  ok("Expired: lost generate_codes", !(await mods("test_expired_admin")).includes("generate_codes"));
  ok("Expired: old status = expired", (await plan("[TEST] Expired Co")).s === "expired");
  // Pending and rejected: sign-in off.
  ok("Pending: Admin switched off", (await active("test_pending_admin")) === false);
  ok("Rejected: Admin switched off", (await active("test_rejected_admin")) === false);
  const pc = await login("test_pending_admin", "test123");
  ok("Pending: the next call after sign-in is refused (401)", (await call("GET", "/auth/me", pc)).status === 401);
  // Legacy and the old demo company: not touched at all.
  for (const u of untouched) ok(`Legacy/demo ${u}: modules and sign-in unchanged`, (await mods(u)).join(",") === before[u].m && (await active(u)) === before[u].a);
  ok("Legacy/demo: old plans unchanged", JSON.stringify(await plan("luphonix")) === JSON.stringify(plansBefore.luphonix) && JSON.stringify(await plan("[TEST] Legacy Co")) === JSON.stringify(plansBefore.legacy));
  // Old flows for a Legacy user still work.
  const demo = await login("demo_admin", "admin123");
  ok("Legacy demo_admin: products / batches / codes still 200", (await Promise.all(["/products", "/batches", "/codes"].map((u) => call("GET", u, demo)))).every((r) => r.status === 200));

  // ---- A company Admin ticks a module back on the old Users page -> the check takes it away again ---------
  await db.execute(sql`update users set enabled_modules = enabled_modules || ',mapping_code' where username = 'test_starter_op'`);
  await call("POST", "/pkg/check-now", sm);
  ok("re-ticked mapping_code is taken away again", !(await mods("test_starter_op")).includes("mapping_code"));
  ok("no duplicate hold for it", (await q(sql`select count(*)::int n from pkg_holds h join users u on u.id = h.user_id where u.username = 'test_starter_op' and h.module = 'mapping_code' and h.released_at is null`))[0].n === 1);

  // ---- Aggregation on again: given back only to those who had it ------------------------------------
  const p0 = (await call("GET", `/pkg/companies/${starter}/package`, sm)).json;
  const on = p0.modules.filter((m: any) => m.on).map((m: any) => m.key).concat("aggregation");
  const lim = Object.fromEntries(Object.entries(p0.limits).map(([k, v]: any) => [k, v.limit]));
  const put = await call("PUT", `/pkg/companies/${starter}/package`, sm, { templateId: p0.package.templateId, modules: on, limits: lim, reason: "Aggregation trial" });
  ok("package: aggregation on = 200", put.status === 200, put.text);
  const sa2 = await mods("test_starter_admin");
  ok("Starter Admin got mapping_code and summary back", sa2.includes("mapping_code") && sa2.includes("summary"), sa2.join(","));
  ok("a user who never had mapping_code does not get it", !(await mods("test_starter_nomap")).includes("mapping_code"));
  ok("History says what changed and who", (await call("GET", `/pkg/companies/${starter}/history`, sm)).json.items.some((h: any) => h.action.startsWith("Access updated") && h.by === "supermaster"));

  // ---- Codes: start again / renew -----------------------------------------------------------------
  await call("POST", `/pkg/companies/${ent}/codes/start`, sm, { reason: "Paid" });
  ok("codes started: generate_codes back", (await mods("test_enterprise_admin")).includes("generate_codes"));
  ok("codes started: OLD POST /codes no longer 403", (await call("POST", "/codes", eAdmin, { batchId: 999999, level: "unit", quantity: 1 })).status !== 403);
  const exp = await coId("[TEST] Expired Co");
  await call("POST", `/pkg/companies/${exp}/renew`, sm, { validTo: plusDays(200) });
  ok("renewed: generate_codes back, old status active", (await mods("test_expired_admin")).includes("generate_codes") && (await plan("[TEST] Expired Co")).s === "active");

  // ---- Approve: sign-in back; a user the Admin switched off stays off -------------------------------
  const pending = await coId("[TEST] Pending Co");
  await db.execute(sql`insert into users (username, email, password_hash, role, company_id, is_active, created_at)
    select 'test_pending_off', 'poff@test.invalid', password_hash, 'operator', ${pending}, false, now()::text
    from users where username = 'test_pending_admin' and not exists (select 1 from users where username = 'test_pending_off')`);
  const growthT = (await call("GET", "/pkg/templates", sm)).json.templates.find((t: any) => t.key === "growth");
  const ap = await call("POST", `/pkg/requests/${pending}/approve`, sm, { templateId: growthT.id, modules: growthT.modules, limits: growthT.limits, validFrom: today(), validTo: plusDays(364) });
  ok("approve = 200", ap.status === 200, ap.text);
  ok("approve: Admin can sign in again", (await active("test_pending_admin")) === true && (await call("GET", "/auth/me", await login("test_pending_admin", "test123"))).status === 200);
  ok("approve: a user switched off by the Admin stays off", (await active("test_pending_off")) === false);
  ok("approve: old plan enterprise", (await plan("[TEST] Pending Co")).p === "enterprise");

  // ---- New sign-up through the old register: request -> signed out -----------------------------------
  const stamp = Date.now().toString(36);
  const r = await call("POST", "/auth/register", undefined, { username: `t_enf_${stamp}`, email: `enf.${stamp}@test.invalid`, password: "test12345", phone: "9", companyName: `[TEST] Enf ${stamp}`, companyEmail: `enfco.${stamp}@test.invalid`, companyWebsiteUrl: "" });
  const rc = sid(r.cookies);
  // Security fix H4 (owner 15/12/2026): sign-up is ALWAYS pending, so sign-in is off right after register.
  ok("register: signed out at once (always pending), even before the package request", (await call("GET", "/auth/me", rc)).status === 401 && (await active(`t_enf_${stamp}`)) === false);
  ok("package request = 201", (await call("POST", "/pkg/my/request", rc, { templateId: growthT.id })).status === 201);
  ok("after the request: signed out until approved", (await call("GET", "/auth/me", rc)).status === 401 && (await active(`t_enf_${stamp}`)) === false);

  // ---- Emergency undo ------------------------------------------------------------------------------
  const before2 = (await q(sql`select count(*)::int n from pkg_holds where released_at is null`))[0].n;
  const rel = await releaseAllHolds();
  ok("release-all gives back every hold", rel.holds === before2 && (await q(sql`select count(*)::int n from pkg_holds where released_at is null`))[0].n === 0);
  ok("release-all: signed-out user can sign in again", (await active(`t_enf_${stamp}`)) === true);
  ok("release-all: Starter op got mapping_code back", (await mods("test_starter_op")).includes("mapping_code"));

  console.log(`\npkg enforce: ${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
}

main().then(() => pool.end()).catch(async (err) => { console.error(err.message || err); await pool.end(); process.exit(1); });
