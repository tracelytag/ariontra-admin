/**
 * Client screens backend (owner 15/12/2026): contract, blocked old modules, pack banners and the client statement
 * detail on /api/pkg/my/*. FRESH test database (setup-test-db.ts), API with PKG_JOBS=off PKG_EMAILS=off.
 *   DATABASE_URL=... API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/pkg-client-api-test.ts
 */
import { sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import { loginWithOtp } from "./otp-login.js"; // every sign-in needs the email OTP (owner, 16/12/2026)

const API = (process.env.API_URL || "http://localhost:3100").replace(/\/$/, "") + "/api";
let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, detail = "") => { if (cond) pass++; else fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${!cond && detail ? `  (${detail})` : ""}`); };
async function call(method: string, url: string, cookie?: string, body?: unknown) {
  const res = await fetch(API + url, { method, headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text(); let json: any = text; try { json = JSON.parse(text); } catch { /* */ }
  return { status: res.status, json, text, cookies: res.headers.getSetCookie?.() ?? [] };
}
const sid = (c: string[]) => c.map((x) => x.split(";")[0]).find((x) => x.startsWith("connect.sid=")) ?? "";
const login = async (u: string, p: string) => sid((await loginWithOtp(API, u, p)).cookies); // (was: one POST /auth/login)
const q = async (s: ReturnType<typeof sql>) => (await db.execute(s)).rows as any[];
const thisMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()).slice(0, 7);
const prevMonth = (() => { const [y, m] = thisMonth.split("-").map(Number) as [number, number]; return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; })();

async function main() {
  const sm = await login("supermaster", "kp_dk@2026");
  const stAdmin = await login("test_starter_admin", "test123");
  const stOp = await login("test_starter_op", "test123");
  const entAdmin = await login("test_enterprise_admin", "test123");
  const starter = (await q(sql`select id from companies where name = '[TEST] Starter Co'`))[0].id as number;

  // ---- 2. Contract -----------------------------------------------------------------------------------
  ok("contract: not set yet = null", (await call("GET", "/pkg/my/package", stAdmin)).json.contract === null);
  await call("PUT", `/pkg/companies/${starter}/contract`, sm, { gs1Consulting: "basic", dataRetentionYears: 5, hosting: "shared" });
  const c1 = (await call("GET", "/pkg/my/package", stAdmin)).json.contract;
  ok("contract: the company sees GS1 basic / 5 years / shared", c1?.gs1Consulting === "basic" && c1.dataRetentionYears === 5 && c1.hosting === "shared", JSON.stringify(c1));
  ok("contract: every company user sees it (Operator)", (await call("GET", "/pkg/my/package", stOp)).json.contract?.hosting === "shared");

  // ---- 4. Blocked old modules (same rule Phase 4 acts on) ---------------------------------------------
  const sb = (await call("GET", "/pkg/my/package", stAdmin)).json.blockedModules as any[];
  ok("Starter (no aggregation): mapping_code and summary blocked, with a reason", sb.some((b) => b.module === "mapping_code" && b.why === "aggregation_off" && b.text) && sb.some((b) => b.module === "summary"), JSON.stringify(sb));
  ok("Starter: generate_codes not blocked", !sb.some((b) => b.module === "generate_codes"));
  const eb = (await call("GET", "/pkg/my/package", entAdmin)).json.blockedModules as any[];
  ok("Enterprise (codes stopped): generate_codes blocked because codes are stopped", eb.some((b) => b.module === "generate_codes" && b.why === "codes_stopped") && !eb.some((b) => b.module === "mapping_code"));
  const expAdmin = await login("test_expired_admin", "test123");
  ok("Expired: generate_codes blocked because the package ended", ((await call("GET", "/pkg/my/package", expAdmin)).json.blockedModules as any[]).some((b) => b.module === "generate_codes" && b.why === "expired"));
  const leg = (await call("GET", "/pkg/my/package", await login("demo_admin", "admin123"))).json;
  ok("Legacy: no blockedModules, no contract field needed", leg.legacy === true && leg.blockedModules === undefined);
  // Matches what Phase 4 really does: after the check, the Starter Admin has no mapping_code.
  await call("POST", "/pkg/check-now", sm);
  const mods = String((await q(sql`select enabled_modules from users where username = 'test_starter_admin'`))[0].enabled_modules).split(",");
  ok("blockedModules matches the real enforcement", !mods.includes("mapping_code") && !mods.includes("summary") && mods.includes("generate_codes"), mods.join(","));

  // ---- 1. Pack banners ---------------------------------------------------------------------------------
  ok("no pack banner while the pack is barely used", !((await call("GET", "/pkg/my/package", stAdmin)).json.banners as any[]).some((b) => String(b.kind).startsWith("pack")));
  // A 10-code pack from this month's 1st and 9 codes made this month (90%).
  await db.execute(sql`insert into pkg_deals (company_id, effective_from, software_monthly, code_mode, pack_size, pack_price, extra_code_rate, reason)
    values (${starter}, ${`${thisMonth}-01`}, 1, 'pack', 10, 1, 1, 'test small pack')`);
  const pr = await call("POST", "/products", stAdmin, { skuId: `CL-${Date.now()}`, name: "Client test product", skuSize: "1", marketedBy: "T", mrp: 1, l1Size: 1, l2Size: 1, shipperSize: 10, expiryDate: "2030-01-01" });
  const bt = await call("POST", "/batches", stAdmin, { productId: pr.json.id, batchNumber: `CB${Date.now()}`, mfgDate: "2026-01-01", expiryDate: "2029-01-01" });
  const now = new Date().toISOString();
  for (let i = 0; i < 9; i++) await db.execute(sql`insert into codes (product_id, batch_id, level, raw_string, serial_number, created_at) values (${pr.json.id}, ${bt.json.id}, 'unit', ${`CL${Date.now()}_${i}`}, ${`S${i}`}, ${now})`);
  const b80 = ((await call("GET", "/pkg/my/package", stAdmin)).json.banners as any[]).find((b) => b.kind === "pack_80");
  ok("pack 80% banner for the Admin: 90%, 9 of 10", b80?.pct === 90 && b80.codes === 9 && b80.packSize === 10, JSON.stringify(b80));
  ok("no pack banner for an Operator when billing is not shared", !((await call("GET", "/pkg/my/package", stOp)).json.banners as any[]).some((b) => String(b.kind).startsWith("pack")));
  await call("PUT", "/pkg/my/billing-visibility", stAdmin, { visible: true });
  ok("pack banner for the Operator once billing is shared", ((await call("GET", "/pkg/my/package", stOp)).json.banners as any[]).some((b) => b.kind === "pack_80"));
  await call("PUT", "/pkg/my/billing-visibility", stAdmin, { visible: false });
  await db.execute(sql`insert into codes (product_id, batch_id, level, raw_string, serial_number, created_at) values (${pr.json.id}, ${bt.json.id}, 'unit', ${`CL${Date.now()}_x`}, 'Sx', ${now})`);
  ok("pack full banner at 100%", ((await call("GET", "/pkg/my/package", stAdmin)).json.banners as any[]).some((b) => b.kind === "pack_full" && b.pct === 100));

  // ---- 3. Client statement detail --------------------------------------------------------------------
  const st = await call("GET", `/pkg/my/statements/${prevMonth}`, stAdmin);
  ok("statement detail: Admin sees last month's final statement", st.status === 200 && st.json.lines.length === 2 && st.json.total === 25960, st.text.slice(0, 200));
  ok("statement detail: no internal notes (who recorded, ids)", !st.text.includes("supermaster") && st.json.adjustments.every((a: any) => a.id === undefined));
  ok("statement detail: Operator without sharing = 403", (await call("GET", `/pkg/my/statements/${prevMonth}`, stOp)).status === 403);
  ok("statement detail: another company has none for that month = 404", (await call("GET", `/pkg/my/statements/${prevMonth}`, entAdmin)).status === 404);
  ok("statement detail: this month is not final = 404", (await call("GET", `/pkg/my/statements/${thisMonth}`, stAdmin)).status === 404);
  ok("statement detail: bad month = 400", (await call("GET", "/pkg/my/statements/2027-13", stAdmin)).status === 400);
  ok("statement detail: without sign-in = 401", (await call("GET", `/pkg/my/statements/${prevMonth}`)).status === 401);
  ok("statement detail: Super Master (no company) = 404", (await call("GET", `/pkg/my/statements/${prevMonth}`, sm)).status === 404);

  console.log(`\npkg client API: ${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
}
main().then(() => pool.end()).catch(async (err) => { console.error(err.message || err); await pool.end(); process.exit(1); });
