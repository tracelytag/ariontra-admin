/**
 * Phase S (owner approved 15/12/2026): checks that S1–S5, S7, CORS and the sign-in limit are closed.
 * Test database (setup-test-db.ts), API started WITHOUT ALLOW_DB_RESET and with NODE_ENV not "production".
 *   DATABASE_URL=... API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/security-test.ts
 * Restart the API before running it again (the sign-in limit is kept in memory for 15 minutes).
 * Start the API WITHOUT RATE_LIMITS=off (the sign-up / scan limits are checked). Optional API_LOG=<server log file>
 * lets the test read the password-reset link the server prints when no mail server is set (H1 check).
 *
 * Second QC (15/12/2026): every hole below was first shown to work on the old code, then closed.
 */
import { spawnSync } from "child_process";
import fs from "fs";
import crypto from "crypto";
import path from "path";
import { sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import { loginWithOtp } from "./otp-login.js"; // every sign-in needs the email OTP (owner, 16/12/2026)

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
const login = async (u: string, p: string) => cookieOf((await loginWithOtp(API, u, p)).cookies, "connect.sid"); // (was: one POST /auth/login)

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
    // Second-QC fix (M1): the OTP is no longer inside the temp_otp cookie (before, whoever signed in with the
    // password could read it there). The server prints it in its log when no mail server is set (API_LOG).
    const tmp = cookieOf(lr.cookies, "temp_otp");
    const otpFromLog = async () => {
      await new Promise((r) => setTimeout(r, 1200));
      const m = [...fs.readFileSync(process.env.API_LOG!, "utf8").matchAll(/OTP Code for [^:]+: >>> (\d{6}) <<</g)];
      return m[m.length - 1]?.[1] ?? "";
    };
    const otp = process.env.API_LOG ? await otpFromLog() : "";
    ok("M1/OTP: the temp_otp cookie does not contain the OTP", !!tmp && !!otp && !decodeURIComponent(tmp).includes(otp) && !/"otp"/.test(decodeURIComponent(tmp)), decodeURIComponent(tmp).slice(0, 60));
    const wrong = await call("POST", "/auth/verify-otp", { cookie: tmp, body: { otp: otp === "111111" ? "222222" : "111111" } });
    ok("M1/OTP: a wrong OTP = 400", wrong.status === 400);
    const vr = await call("POST", "/auth/verify-otp", { cookie: tmp, body: { otp } });
    ok("S7: the right OTP still signs in", vr.status === 200 && !!cookieOf(vr.cookies, "connect.sid"), `${vr.status} ${vr.text}`);
    ok("M1/OTP: the same OTP cannot be used twice", (await call("POST", "/auth/verify-otp", { cookie: tmp, body: { otp } })).status === 400);
    // 5 wrong tries end the OTP step, even for the right code afterwards.
    const lr2 = await call("POST", "/auth/login", { body: { username: "demo_op", password: "op123" } });
    const tmp2 = cookieOf(lr2.cookies, "temp_otp");
    const otp2 = process.env.API_LOG ? await otpFromLog() : "";
    for (let i = 0; i < 5; i++) await call("POST", "/auth/verify-otp", { cookie: tmp2, body: { otp: String(300000 + i) } });
    ok("M1/OTP: after 5 wrong codes the right one is refused", (await call("POST", "/auth/verify-otp", { cookie: tmp2, body: { otp: otp2 } })).status === 400);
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
  ok("limit: other users are not affected", !!(await login("demo_admin", "admin123")));


  // ======================== Second QC fixes (15/12/2026) =====================================================
  const form = async (url: string, name: string, type: string, bytes: Buffer, cookie: string) => {
    const fd = new FormData();
    fd.append("file", new Blob([bytes], { type }), name);
    const res = await fetch(API + url, { method: "POST", headers: { cookie }, body: fd });
    const text = await res.text(); let json: any = text; try { json = JSON.parse(text); } catch { /* */ }
    return { status: res.status, json };
  };

  // ---- C1 / C2: passkeys off --------------------------------------------------------------------------------
  const pkOpt = await call("POST", "/auth/passkey/register-options", { body: { username: "supermaster" } });
  const pkJar = cookieOf(pkOpt.cookies, "passkey_challenge");
  const pkReg = await call("POST", "/auth/passkey/register-verify", { cookie: pkJar, body: { isSimulated: true, registrationResponse: { id: "attacker-cred" }, userData: { username: "supermaster" } } });
  ok("C1: passkey register with only a username = refused (was: became Super Master)", pkOpt.status === 403 && pkReg.status === 403 && !cookieOf(pkReg.cookies, "connect.sid"), `${pkOpt.status} ${pkReg.status}`);
  ok("C1: no passkey was added", Number((await db.execute(sql`select count(*)::int n from passkeys where credential_id = 'attacker-cred'`)).rows[0]!.n) === 0);
  ok("C2: passkey login options / verify = refused", (await call("POST", "/auth/passkey/login-options", { body: { username: "supermaster" } })).status === 403
    && (await call("POST", "/auth/passkey/login-verify", { body: { isSimulated: true, loginResponse: { id: "x" } } })).status === 403);

  // ---- C3: reset needs the link token, or the code WITH the username -----------------------------------------
  const resetCode = async (u: string) => (await db.execute(sql`select r.otp_code from password_resets r join users x on x.id = r.user_id where x.username = ${u} and not r.used order by r.id desc limit 1`)).rows[0]?.otp_code as string | undefined;
  ok("C3: forgot password still works", (await call("POST", "/auth/forgot-password", { body: { identifier: "demo_op" } })).status === 200);
  const code1 = await resetCode("demo_op");
  ok("C3: the code is 6 digits", !!code1 && /^\d{6}$/.test(code1), String(code1));
  ok("C3: the code ALONE no longer resets (was: any user's code was enough)", (await call("POST", "/auth/reset-password", { body: { otpCode: code1, newPassword: "hacked123" } })).status === 400);
  ok("C3: the code with another username = refused", (await call("POST", "/auth/reset-password", { body: { otpCode: code1, identifier: "demo_admin", newPassword: "hacked123" } })).status === 400);
  ok("C3: verify-reset-token with the code alone = refused", (await call("POST", "/auth/verify-reset-token", { body: { otpCode: code1 } })).status === 400);
  await call("POST", "/auth/forgot-password", { body: { identifier: "demo_op" } });
  const code2 = await resetCode("demo_op");
  ok("C3: a new reset stops the older code", code1 === code2 || (await call("POST", "/auth/verify-reset-token", { body: { otpCode: code1, identifier: "demo_op" } })).status === 400);
  ok("C3: code + username works", (await call("POST", "/auth/reset-password", { body: { otpCode: code2, identifier: "demo_op", newPassword: "op123new" } })).status === 200);
  ok("C3: the new password signs in", !!(await login("demo_op", "op123new")));
  await call("POST", "/auth/forgot-password", { body: { identifier: "demo_op" } });
  const tries: number[] = [];
  for (let i = 0; i < 11; i++) tries.push((await call("POST", "/auth/reset-password", { body: { otpCode: String(100000 + i), identifier: "demo_op", newPassword: "hacked123" } })).status);
  // Earlier failed tries for demo_op above count too, so the stop comes at or before the 11th.
  ok("C3: wrong codes are stopped (429) within 11 tries", tries.includes(429) && tries.filter((c) => c === 400).length <= 10 && tries[10] === 429, tries.join(","));

  // ---- H1: the reset link never follows the request's Origin -------------------------------------------------
  if (process.env.API_LOG) {
    await call("POST", "/auth/forgot-password", { body: { identifier: "demo_manager" }, headers: { origin: "https://evil.example" } });
    await new Promise((r) => setTimeout(r, 1500));
    const log = fs.readFileSync(process.env.API_LOG, "utf8");
    const links = [...log.matchAll(/Password Reset Link for [^:]+: >>> (\S+) <<</g)].map((m) => m[1]!);
    const last = links[links.length - 1] ?? "";
    ok("H1: reset link is not sent to another website (Origin ignored)", !!last && !last.includes("evil.example") && last.startsWith("http://localhost:5173/"), last);
  } else ok("H1: (skipped: set API_LOG to check the link)", true);

  // ---- H2: uploads only real pictures / PDFs, served safely ---------------------------------------------------
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c10000000049454e44ae426082", "hex");
  ok("H2: .html upload refused (was: accepted and served as a page)", (await form("/upload", "x.html", "text/html", Buffer.from("<script>alert(1)</script>"), admin)).status === 400);
  ok("H2: .svg upload refused", (await form("/upload", "x.svg", "image/svg+xml", Buffer.from("<svg onload=alert(1)>"), admin)).status === 400);
  ok("H2: a web page renamed to .png refused", (await form("/upload", "x.png", "image/png", Buffer.from("<html><script>alert(1)</script></html>"), admin)).status === 400);
  const up = await form("/upload", "logo.png", "image/png", png, admin);
  ok("H2: a real PNG still uploads", up.status === 200 && /^\/api\/uploads\/file-.*\.png$/.test(up.json?.url ?? ""), JSON.stringify(up.json));
  if (up.status === 200) {
    const g = await fetch(API.replace(/\/api$/, "") + up.json.url);
    ok("H2: uploaded files are served with nosniff + a sandbox", g.status === 200 && g.headers.get("x-content-type-options") === "nosniff" && /sandbox/.test(g.headers.get("content-security-policy") ?? ""));
  }

  // ---- H3: mapping a code of another company ---------------------------------------------------------------
  const me = (await call("GET", "/auth/me", { cookie: admin })).json;
  // A product and a location of ANOTHER company (made by that company's own Admin / directly in the test database).
  const starterAdmin = await login("test_starter_admin", "test123");
  const sp = await call("POST", "/products", { cookie: starterAdmin, body: { skuId: `SEC-${Date.now()}`, name: "Sec other product", skuSize: "1", marketedBy: "T", mrp: 1, l1Size: 1, l2Size: 1, shipperSize: 10, expiryDate: "2030-01-01" } });
  const other = sp.status === 201 || sp.status === 200 ? { id: sp.json.id } : undefined;
  const starterCo = (await db.execute(sql`select id from companies where name = '[TEST] Starter Co'`)).rows[0]!.id;
  const otherLoc = (await db.execute(sql`insert into locations (company_id, location_type, unique_name, location_name, contact_no, state, city, address, created_at)
    values (${starterCo}, 'plant', ${`SECLOC${Date.now()}`}, 'Sec other plant', '9', 'GJ', 'Vapi', 'x', ${new Date().toISOString()}) returning id`)).rows[0];
  const myLoc = (await db.execute(sql`select id from locations where company_id = ${me.companyId} limit 1`)).rows[0];
  if (other) {
    const code = (await db.execute(sql`insert into codes (product_id, level, raw_string, serial_number, created_at) values (${other.id}, 'unit', ${`SEC${Date.now()}`}, ${`SEC${Date.now()}`}, ${new Date().toISOString()}) returning id`)).rows[0]!;
    const m = await call("POST", `/codes/${code.id}/map`, { cookie: admin, body: { locationId: Number(myLoc?.id ?? 1) } });
    ok("H3: mapping another company's code = 403 (was: mapped, and its details sent back)", m.status === 403 && !m.text.includes("Starter"), `${m.status}`);
    ok("H3: the other company's code was not changed", (await db.execute(sql`select mapped from codes where id = ${code.id}`)).rows[0]!.mapped === false);
  } else ok("H3: other company's product could not be made", false, `${sp.status} ${sp.text}`);
  const own = (await db.execute(sql`select c.id from codes c join products p on p.id = c.product_id where p.company_id = ${me.companyId} limit 1`)).rows[0];
  ok("H3: test data ready (own code, other location)", !!own && !!otherLoc);
  if (own && otherLoc) {
    ok("H3: mapping my code to another company's location = 400", (await call("POST", `/codes/${own.id}/map`, { cookie: admin, body: { locationId: Number(otherLoc.id) } })).status === 400);
  }
  if (own && myLoc) ok("H3: mapping my own code to my own location still works", (await call("POST", `/codes/${own.id}/map`, { cookie: admin, body: { locationId: Number(myLoc.id) } })).status === 200);

  // ---- H4: every sign-up waits for approval ---------------------------------------------------------------
  const st = Date.now().toString(36);
  const reg = await call("POST", "/auth/register", { body: { username: `sec_${st}`, email: `sec.${st}@test.invalid`, password: "test12345", phone: "9", companyName: `[TEST] Sec ${st}`, companyEmail: `secco.${st}@test.invalid`, companyWebsiteUrl: "" } });
  const regJar = [cookieOf(reg.cookies, "connect.sid"), cookieOf(reg.cookies, "pkg_signup")].filter(Boolean).join("; ");
  ok("H4: register still answers 201", reg.status === 201, reg.text);
  ok("H4: signed out at once, even with NO package request (was: free full account)", (await call("GET", "/auth/me", { cookie: regJar })).status === 401);
  ok("H4: shows in Requests as pending", (await db.execute(sql`select p.status from pkg_company_packages p join companies c on c.id = p.company_id where c.name = ${`[TEST] Sec ${st}`}`)).rows[0]?.status === "pending");
  const pendLogin = await login(`sec_${st}`, "test12345");
  ok("H4: sign-in does not work until approved", !pendLogin || (await call("GET", "/auth/me", { cookie: pendLogin })).status === 401);
  const tpl = (await db.execute(sql`select id from pkg_templates where is_active and show_on_signup order by id limit 1`)).rows[0];
  if (tpl) ok("H4: the sign-up page can still send the package request", (await call("POST", "/pkg/my/request", { cookie: regJar, body: { templateId: Number(tpl.id) } })).status === 201);
  ok("H4: package request without the sign-up cookie = 401", (await call("POST", "/pkg/my/request", { body: { templateId: 1 } })).status === 401);

  // ---- H5: password checks outside sign-in are limited too ------------------------------------------------
  const ss: number[] = [];
  for (let i = 0; i < 11; i++) ss.push((await call("POST", "/pkg/public/signin-status", { body: { username: "demo_admin", password: "wrong" + i } })).status);
  ok("H5: sign-in status: 11th wrong password = 429", ss[10] === 429, ss.join(","));
  const tm: number[] = [];
  for (let i = 0; i < 11; i++) tm.push((await call("POST", "/auth/send-test-email", { body: { password: "wrong" + i, recipient: "x@test.invalid" } })).status);
  ok("H5: send-test-email: 11th wrong Super Master password = 429", tm[10] === 429, tm.join(","));

  // ---- M4: security headers -------------------------------------------------------------------------------
  const hd = await call("GET", "/auth/me", { cookie: admin });
  ok("M4: X-Frame-Options DENY and nosniff on API answers", hd.headers.get("x-frame-options") === "DENY" && hd.headers.get("x-content-type-options") === "nosniff");

  // ---- M5: profile email change --------------------------------------------------------------------------
  const opNow = await login("demo_op", "op123new");
  const prof = (await call("GET", "/auth/me", { cookie: opNow })).json;
  ok("M5: email change without the current password = 400", (await call("PUT", "/users/profile", { cookie: opNow, body: { username: prof.username, email: `new.${st}@test.invalid` } })).status === 400);
  ok("M5: email already used by another account = 400", (await call("PUT", "/users/profile", { cookie: opNow, body: { username: prof.username, email: "starter.admin@test.invalid", currentPassword: "op123new" } })).status === 400);
  ok("M5: email change with the password works", (await call("PUT", "/users/profile", { cookie: opNow, body: { username: prof.username, email: `new.${st}@test.invalid`, currentPassword: "op123new" } })).status === 200);
  ok("M5: saving the same email needs no password (Profile page unchanged)", (await call("PUT", "/users/profile", { cookie: opNow, body: { username: prof.username, email: `new.${st}@test.invalid`, phone: "9" } })).status === 200);

  // ---- M2 / M6: public scan and sign-up limits --------------------------------------------------------------
  let scans = 0, scan429 = false;
  for (let i = 0; i < 125 && !scan429; i++) { const r = await call("GET", `/codes/public/NOPE${i}`); if (r.status === 429) scan429 = true; else scans++; }
  ok("M2: public scan stops after 120 a minute from one address", scan429 && scans === 120, String(scans));
  let regs = 1, reg429 = false; // one sign-up above
  for (let i = 0; i < 6 && !reg429; i++) {
    const r = await call("POST", "/auth/register", { body: { username: `sec_${st}_${i}`, email: `sec.${st}.${i}@test.invalid`, password: "test12345", phone: "9", companyName: `[TEST] Sec ${st} ${i}`, companyEmail: `secco.${st}.${i}@test.invalid`, companyWebsiteUrl: "" } });
    if (r.status === 429) reg429 = true; else regs++;
  }
  ok("M6: sign-up stops after 5 an hour from one address", reg429 && regs === 5, String(regs));

  // ---- M1: sessions kept on the server ----------------------------------------------------------------------
  const signCookie = (name: string, val: string) => {
    const sig = crypto.createHmac("sha256", process.env.SESSION_SECRET || "test-only-secret").update(val).digest("base64").replace(/=+$/, "");
    return `${name}=${encodeURIComponent(`s:${val}.${sig}`)}`;
  };
  ok("M1: an old-style cookie (signed user number) no longer signs in (was: user 1 = Super Master)", (await call("GET", "/auth/me", { cookie: signCookie("connect.sid", "1") })).status === 401);
  ok("M1: a made-up session token = 401", (await call("GET", "/auth/me", { cookie: signCookie("connect.sid", "v2.madeupmadeupmadeupmadeupmadeup") })).status === 401);
  ok("M1: stop-impersonation with a forged impersonator_id cookie = 400 (was: Super Master sign-in)", (await call("POST", "/auth/stop-impersonation", { cookie: signCookie("impersonator_id", "1") })).status === 400);
  const l1 = await login("demo_admin", "admin123");
  ok("M1: signed in", (await call("GET", "/auth/me", { cookie: l1 })).status === 200);
  await call("POST", "/auth/logout", { cookie: l1 });
  ok("M1: after logout the same cookie = 401 (was: still worked if copied)", (await call("GET", "/auth/me", { cookie: l1 })).status === 401);
  const a1 = await login("demo_admin", "admin123"), a2 = await login("demo_admin", "admin123");
  await call("PUT", "/users/profile", { cookie: a1, body: { username: "demo_admin", email: (await call("GET", "/auth/me", { cookie: a1 })).json.email, currentPassword: "admin123", password: "admin1234" } });
  ok("M1: after a password change other browsers are signed out", (await call("GET", "/auth/me", { cookie: a2 })).status === 401);
  ok("M1: ...and this browser stays signed in", (await call("GET", "/auth/me", { cookie: a1 })).status === 200);
  await call("PUT", "/users/profile", { cookie: a1, body: { username: "demo_admin", email: (await call("GET", "/auth/me", { cookie: a1 })).json.email, currentPassword: "admin1234", password: "admin123" } });
  const ex = await login("demo_admin", "admin123");
  await db.execute(sql`update pkg_sessions set expires_at = now() - interval '1 minute' where id = (select max(id) from pkg_sessions where kind = 'login')`);
  ok("M1: an expired session = 401", (await call("GET", "/auth/me", { cookie: ex })).status === 401);
  const smNow = await login("supermaster", "kp_dk@2026");
  const opId = (await db.execute(sql`select id from users where username = 'test_starter_op'`)).rows[0]!.id;
  const opC = await login("test_starter_op", "test123");
  await call("PUT", `/users/${opId}`, { cookie: smNow, body: { isActive: false } });
  await call("PUT", `/users/${opId}`, { cookie: smNow, body: { isActive: true } });
  ok("M1: switching a user off ends their session (it does not come back when switched on)", (await call("GET", "/auth/me", { cookie: opC })).status === 401);
  ok("M1: ...they can sign in again", !!(await login("test_starter_op", "test123")));
  // Impersonation
  const target = (await db.execute(sql`select id from users where username = 'test_starter_admin'`)).rows[0]!.id;
  const imp = await call("POST", `/auth/impersonate/${target}`, { cookie: smNow });
  const impC = cookieOf(imp.cookies, "connect.sid");
  const meImp = (await call("GET", "/auth/me", { cookie: impC })).json;
  ok("M1: impersonate works and shows who is impersonating", imp.status === 200 && meImp?.username === "test_starter_admin" && meImp?.isImpersonating === true && meImp?.impersonatorUsername === "supermaster", JSON.stringify(meImp).slice(0, 120));
  ok("M1: the Super Master's own session ended when impersonating", (await call("GET", "/auth/me", { cookie: smNow })).status === 401);
  const back = await call("POST", "/auth/stop-impersonation", { cookie: impC });
  const backC = cookieOf(back.cookies, "connect.sid");
  ok("M1: stop impersonation returns to the Super Master", back.status === 200 && (await call("GET", "/auth/me", { cookie: backC })).json?.role === "super_master");
  ok("M1: the impersonation session ended", (await call("GET", "/auth/me", { cookie: impC })).status === 401);
  ok("M1: a normal session cannot 'stop impersonation' into the Super Master", (await call("POST", "/auth/stop-impersonation", { cookie: await login("demo_admin", "admin123") })).status === 400);
  ok("M1: only the token's hash is stored", Number((await db.execute(sql`select count(*)::int n from pkg_sessions where length(token_hash) <> 64`)).rows[0]!.n) === 0);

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
