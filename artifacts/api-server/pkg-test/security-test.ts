/**
 * Phase S (owner approved 15/12/2026): checks that S1–S5, S7, CORS and the sign-in limit are closed.
 * Test database (setup-test-db.ts), API started WITHOUT ALLOW_DB_RESET and with NODE_ENV not "production".
 *   DATABASE_URL=... API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/security-test.ts
 * Restart the API before running it again (the sign-in limit is kept in memory for 15 minutes).
 */
import { spawnSync } from "child_process";
import path from "path";
import { sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";

const API = (process.env.API_URL || "http://localhost:3100").replace(/\/$/, "") + "/api";
let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, detail = "") => { if (cond) pass++; else fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${!cond && detail ? `  (${detail})` : ""}`); };
async function call(method: string, url: string, opts: { cookie?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(API + url, { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  const text = await res.text(); let json: any = text; try { json = JSON.parse(text); } catch { /* */ }
  return { status: res.status, json, text, headers: res.headers, cookies: res.headers.getSetCookie?.() ?? [] };
}
const cookieOf = (c: string[], name: string) => c.map((x) => x.split(";")[0]).find((x) => x.startsWith(name + "=")) ?? "";
const login = async (u: string, p: string) => cookieOf((await call("POST", "/auth/login", { body: { username: u, password: p } })).cookies, "connect.sid");

async function main() {
  // ---- S1: Bearer shortcut is closed -------------------------------------------------------------------
  for (const tok of ["supermaster", "master", "demo_admin", "demo_op", "anything"]) {
    const r = await call("GET", "/auth/me", { headers: { authorization: `Bearer ${tok}` } });
    ok(`S1: "Bearer ${tok}" does not sign in (/auth/me)`, r.status === 401, String(r.status));
  }
  ok("S1: Bearer cannot open the packages API", (await call("GET", "/pkg/companies", { headers: { authorization: "Bearer supermaster" } })).status === 401);
  ok("S1: Bearer cannot open system info", (await call("GET", "/system/info", { headers: { authorization: "Bearer supermaster" } })).status === 401);
  ok("S1: Bearer cannot reset the database", (await call("POST", "/system/reset-database", { headers: { authorization: "Bearer supermaster" }, body: {} })).status === 401);

  const sm = await login("supermaster", "kp_dk@2026");
  const admin = await login("demo_admin", "admin123");
  ok("cookie sign-in still works (Super Master)", (await call("GET", "/auth/me", { cookie: sm })).json?.role === "super_master");
  ok("cookie sign-in still works (company Admin)", (await call("GET", "/auth/me", { cookie: admin })).json?.username === "demo_admin");

  // ---- S2: system info hides secrets ----------------------------------------------------------------------
  const info = await call("GET", "/system/info", { cookie: sm });
  const env = (info.json?.env ?? {}) as Record<string, string>;
  ok("S2: system info still works for the Super Master", info.status === 200 && typeof info.json?.uptime === "number");
  ok("S2: DATABASE_URL value hidden", env.DATABASE_URL === "(hidden on server)", env.DATABASE_URL);
  ok("S2: SESSION_SECRET value hidden", env.SESSION_SECRET === "(hidden on server)", env.SESSION_SECRET);
  ok("S2: the database password appears nowhere in the answer", !!process.env.DATABASE_URL && !info.text.includes(new URL(process.env.DATABASE_URL).password));
  ok("S2: harmless values still shown (PORT, NODE_ENV)", !!env.PORT && env.PORT !== "(hidden on server)" && !!env.NODE_ENV);
  ok("S2: company Admin still refused", (await call("GET", "/system/info", { cookie: admin })).status === 403);

  // ---- S3: database reset off unless ALLOW_DB_RESET=on ----------------------------------------------------
  const before = Number((await db.execute(sql`select count(*)::int n from users`)).rows[0]!.n);
  const rd = await call("POST", "/system/reset-database", { cookie: sm, body: { seedData: false } });
  ok("S3: reset database refused for the Super Master (switched off)", rd.status === 403 && /switched off/i.test(rd.json?.error ?? ""), `${rd.status} ${rd.text}`);
  ok("S3: reset ID sequence refused too", (await call("POST", "/system/reset-id-sequence", { cookie: sm })).status === 403);
  ok("S3: no data was touched", Number((await db.execute(sql`select count(*)::int n from users`)).rows[0]!.n) === before);

  // ---- S5: debug codes need the Super Master -------------------------------------------------------------
  ok("S5: debug codes without sign-in = 401", (await call("GET", "/codes/debug/recent")).status === 401);
  ok("S5: debug codes as company Admin = 403", (await call("GET", "/codes/debug/recent", { cookie: admin })).status === 403);
  ok("S5: debug codes as Super Master = 200", (await call("GET", "/codes/debug/recent", { cookie: sm })).status === 200);

  // ---- CORS ----------------------------------------------------------------------------------------------
  const evil = await call("GET", "/auth/me", { cookie: admin, headers: { origin: "https://evil.example" } });
  ok("CORS: another website gets no allow-origin", !evil.headers.get("access-control-allow-origin"), evil.headers.get("access-control-allow-origin") ?? "");
  const local = await call("GET", "/auth/me", { cookie: admin, headers: { origin: "http://localhost:5173" } });
  ok("CORS: localhost still allowed", local.headers.get("access-control-allow-origin") === "http://localhost:5173");
  ok("CORS: request without Origin (same site) unchanged", (await call("GET", "/auth/me", { cookie: admin })).status === 200);

  // ---- S7: the OTP is not sent back -----------------------------------------------------------------------
  const old = (await db.execute(sql`select value from system_configs where key = 'enableOtpSystem'`)).rows[0]?.value as string | undefined;
  await db.execute(sql`delete from system_configs where key = 'enableOtpSystem'`);
  await db.execute(sql`insert into system_configs (key, value) values ('enableOtpSystem', 'true')`);
  try {
    const lr = await call("POST", "/auth/login", { body: { username: "demo_op", password: "op123" } });
    ok("S7: OTP sign-in still asks for the OTP", lr.json?.otpRequired === true, lr.text);
    ok("S7: the answer has no otpCode", lr.json && !("otpCode" in lr.json) && !/\b\d{6}\b/.test(JSON.stringify({ ...lr.json, userId: 0 })), lr.text);
    // The OTP is still in the signed cookie the server keeps for itself; the real OTP still signs in.
    const tmp = cookieOf(lr.cookies, "temp_otp");
    const otp = JSON.parse(decodeURIComponent(tmp.slice("temp_otp=".length)).replace(/^s:/, "").replace(/\.[^.]+$/, "")).otp as string;
    const vr = await call("POST", "/auth/verify-otp", { cookie: tmp, body: { otp, userId: lr.json.userId } });
    ok("S7: the right OTP still signs in", vr.status === 200 && !!cookieOf(vr.cookies, "connect.sid"), `${vr.status} ${vr.text}`);
  } finally {
    await db.execute(sql`delete from system_configs where key = 'enableOtpSystem'`);
    if (old !== undefined) await db.execute(sql`insert into system_configs (key, value) values ('enableOtpSystem', ${old})`);
  }

  // ---- Sign-in limit -------------------------------------------------------------------------------------
  const codes: number[] = [];
  for (let i = 0; i < 11; i++) codes.push((await call("POST", "/auth/login", { body: { username: "demo_manager", password: "wrong-" + i } })).status);
  ok("limit: the first 10 wrong passwords answer normally", codes.slice(0, 10).every((c) => c === 401 || c === 400), codes.join(","));
  ok("limit: the 11th try is stopped (429)", codes[10] === 429, codes.join(","));
  ok("limit: even the right password waits now", (await call("POST", "/auth/login", { body: { username: "demo_manager", password: "manager123" } })).status === 429);
  ok("limit: other users are not affected", !!(await login("master", "master123")));

  // ---- S4: production refuses to start without a real SESSION_SECRET ----------------------------------------
  const entry = path.resolve(process.cwd(), "dist/index.mjs");
  for (const [label, secret] of [["missing", undefined], ["dev default", "dev-insecure-secret"], ["too short", "short"]] as const) {
    const envp: Record<string, string> = { ...(process.env as Record<string, string>), NODE_ENV: "production", PORT: "3199", PKG_JOBS: "off", PKG_EMAILS: "off" };
    if (secret === undefined) delete envp.SESSION_SECRET; else envp.SESSION_SECRET = secret;
    const r = spawnSync(process.execPath, [entry], { env: envp, timeout: 15000, encoding: "utf8" });
    ok(`S4: production with SESSION_SECRET ${label} does not start`, r.status !== 0 && r.status !== null && /SESSION_SECRET/.test(r.stderr + r.stdout), `status ${r.status}`);
  }

  console.log(`\nsecurity: ${pass} passed, ${fail} failed`);
  await pool.end();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
