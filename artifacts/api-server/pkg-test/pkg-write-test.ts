/**
 * Packages Phase 3a: tests for the WRITE /api/pkg routes. TEST database only (it signs up new companies and
 * changes the [TEST] companies). Run after setup-test-db.ts, with the API on the test database:
 *   API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/pkg-write-test.ts
 * Each run uses new names, so it can be run again.
 */
import { loginWithOtp } from "./otp-login.js"; // every sign-in needs the email OTP (owner, 16/12/2026)
const API = (process.env.API_URL || "http://localhost:3100").replace(/\/$/, "") + "/api";
let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, detail = "") => {
  if (cond) pass++; else fail++;
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${!cond && detail ? `  (${detail})` : ""}`);
};
async function call(method: string, url: string, cookie?: string, body?: unknown) {
  const res = await fetch(API + url, { method, headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, text, cookies: res.headers.getSetCookie?.() ?? [] };
}
// Security fix H4: after sign-up the pkg_signup cookie is needed too (sign-in is off until approval).
const sid = (cookies: string[]) => cookies.map((c) => c.split(";")[0]).filter((c) => c.startsWith("connect.sid=") || c.startsWith("pkg_signup=")).join("; ");
async function login(username: string, password: string) {
  const r = await loginWithOtp(API, username, password); // (was: one POST /auth/login)
  if (!sid(r.cookies)) throw new Error(`login failed: ${username}`);
  return sid(r.cookies);
}
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const plusDays = (n: number) => { const d = new Date(`${today()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const sm = await login("supermaster", "kp_dk@2026");
  // const master = await login("master", "master123"); // "master" role removed (owner, 16/12/2026)
  const demoAdmin = await login("demo_admin", "admin123");
  const stamp = Date.now().toString(36);
  const tpls = (await call("GET", "/pkg/templates", sm)).json.templates as any[];
  const T = Object.fromEntries(tpls.map((t) => [t.key, t]));
  const companies = (await call("GET", "/pkg/companies?pageSize=100", sm)).json.items as any[];
  const idOf = (n: string) => companies.find((c) => c.name === n)?.id as number;
  const starter = idOf("[TEST] Starter Co"), legacy = idOf("[TEST] Legacy Co"), growth = idOf("[TEST] Growth Co");

  // ---- Who may write --------------------------------------------------------------------------
  const smWrites: [string, string][] = [["POST", `/pkg/requests/${starter}/approve`], ["PUT", `/pkg/companies/${starter}/package`], ["POST", `/pkg/companies/${starter}/payments`], ["POST", "/pkg/templates"], ["PUT", `/pkg/companies/${starter}/details`]];
  for (const [m, u] of smWrites) {
    ok(`${m} ${u} without login = 401`, (await call(m, u, undefined, {})).status === 401);
    // ok(`${m} ${u} as Master = 403`, (await call(m, u, master, {})).status === 403); // "master" role removed (owner, 16/12/2026)
    ok(`${m} ${u} as company Admin = 403`, (await call(m, u, demoAdmin, {})).status === 403);
  }

  // ---- Sign-up -> request -> approve (end to end with the OLD register route) ------------------
  const reg = async (tag: string) => {
    const r = await call("POST", "/auth/register", undefined, { username: `t_${tag}_${stamp}`, email: `${tag}.${stamp}@test.invalid`, password: "test12345", phone: "9000000000", companyName: `[TEST] ${tag} ${stamp}`, companyEmail: `${tag}.co.${stamp}@test.invalid`, companyWebsiteUrl: "" });
    return { status: r.status, cookie: sid(r.cookies), companyId: r.json?.companyId as number };
  };
  const a = await reg("signup");
  ok("old register still works (201)", a.status === 201 && !!a.cookie, String(a.status));
  ok("request: unknown package = 400", (await call("POST", "/pkg/my/request", a.cookie, { templateId: 99999 })).status === 400);
  ok("request: missing package = 400", (await call("POST", "/pkg/my/request", a.cookie, {})).status === 400);
  ok("request: bad GSTIN = 400", (await call("POST", "/pkg/my/request", a.cookie, { templateId: T.growth.id, gstin: "123" })).status === 400);
  const rq = await call("POST", "/pkg/my/request", a.cookie, { templateId: T.growth.id, fullName: "Rakesh Kumar", gstin: "24aabcs1234f1z5", address: "Plot 214, GIDC, Vapi", website: "https://signup.test" });
  ok("request: new Admin asks for Growth = 201 pending", rq.status === 201 && rq.json.status === "pending", rq.text);
  const sd = (await call("GET", `/pkg/companies/${a.companyId}`, sm)).json;
  // QC 17/12/2026 (owner approved): a plain website is NOT saved as the verify domain (company_url); it shows in Requests.
  ok("sign-up details saved: GSTIN (upper case), real address (not the website), website not as the verify domain", sd.details.gstin === "24AABCS1234F1Z5" && sd.details.address === "Plot 214, GIDC, Vapi" && !sd.details.companyUrl, JSON.stringify(sd.details));
  const rqList = (await call("GET", "/pkg/requests", sm)).json;
  ok("requests list shows the sign-up website", rqList.items?.find?.((x: any) => x.companyId === a.companyId)?.website === "https://signup.test", JSON.stringify(rqList.items?.find?.((x: any) => x.companyId === a.companyId) ?? {}));
  ok("sign-up details: the OLD companies API shows the same", ((await call("GET", "/companies", sm)).json.find?.((x: any) => x.id === a.companyId) ?? {}).gstin === "24AABCS1234F1Z5");
  // Phase 4: after the request the Admin is signed out until approval, so a second request is refused (401).
  ok("request: asking twice = refused (signed out until approved)", [401, 409].includes((await call("POST", "/pkg/my/request", a.cookie, { templateId: T.starter.id })).status));
  // (Old companies are refused because they are older than 24 hours; on a fresh test database every company is new,
  //  so here we check the other guards: a company that already has a package, and a non-Admin user.)
  ok("request: company that already has a package = 409", (await call("POST", "/pkg/my/request", await login("test_starter_admin", "test123"), { templateId: T.starter.id })).status === 409);
  ok("request: Operator cannot ask = 403", (await call("POST", "/pkg/my/request", await login("test_starter_op", "test123"), { templateId: T.starter.id })).status === 403);
  const reqs = (await call("GET", "/pkg/requests", sm)).json;
  ok("request shows in Requests", reqs.items.some((i: any) => i.companyId === a.companyId && i.status === "pending"));
  ok("Requests shows the full name from sign-up", reqs.items.find((i: any) => i.companyId === a.companyId)?.signupBy?.fullName === "Rakesh Kumar");

  const base = { templateId: T.growth.id, modules: T.growth.modules, limits: T.growth.limits, validFrom: today(), validTo: plusDays(364) };
  ok("approve: Track & trace without Aggregation = 400", (await call("POST", `/pkg/requests/${a.companyId}/approve`, sm, { ...base, modules: ["track_trace"] })).json.error?.includes("needs Aggregation"));
  ok("approve: unknown module = 400", (await call("POST", `/pkg/requests/${a.companyId}/approve`, sm, { ...base, modules: ["teleport"] })).status === 400);
  ok("approve: end before start = 400", (await call("POST", `/pkg/requests/${a.companyId}/approve`, sm, { ...base, validTo: plusDays(-5) })).status === 400);
  ok("approve: negative limit = 400", (await call("POST", `/pkg/requests/${a.companyId}/approve`, sm, { ...base, limits: { ...T.growth.limits, users: -1 } })).status === 400);
  ok("approve: a change without a reason = 400", (await call("POST", `/pkg/requests/${a.companyId}/approve`, sm, { ...base, limits: { ...T.growth.limits, users: 25 } })).status === 400);
  ok("approve: bad deal = 400", (await call("POST", `/pkg/requests/${a.companyId}/approve`, sm, { ...base, deal: { softwareMonthly: 10000, codeMode: "pack" } })).status === 400);
  const ap = await call("POST", `/pkg/requests/${a.companyId}/approve`, sm, { ...base, limits: { ...T.growth.limits, users: 25 }, reason: "3 shifts", deal: { softwareMonthly: 15000, codeMode: "pack", packSize: 50000, packPrice: 4000, extraCodeRate: 0.1 } });
  ok("approve: with 1 change, reason and deal = 200", ap.status === 200 && ap.json.status === "active", ap.text);
  ok("approve: twice = 409", (await call("POST", `/pkg/requests/${a.companyId}/approve`, sm, base)).status === 409);
  const ap2 = (await call("GET", `/pkg/companies/${a.companyId}/package`, sm)).json;
  ok("approved package: Growth + 1 change, users 25 (template 15)", ap2.package?.name === "Growth" && ap2.package.changes === 1 && ap2.limits.users.limit === 25 && ap2.limits.users.templateLimit === 15, JSON.stringify(ap2.package));
  const bl = (await call("GET", `/pkg/companies/${a.companyId}/billing`, sm)).json;
  ok("approved: deal saved from the start date", bl.dealSet && bl.deals[0].effectiveFrom === today() && bl.deals[0].packSize === 50000);
  const h1 = (await call("GET", `/pkg/companies/${a.companyId}/history`, sm)).json;
  ok("history: request, approval and deal written with who and why", h1.items.some((x: any) => x.area === "request" && x.action.startsWith("Approved on Growth + 1 change") && x.reason === "3 shifts" && x.by === "supermaster") && h1.items.some((x: any) => x.area === "billing"));
  ok("approved company is in All companies", (await call("GET", `/pkg/companies?search=${encodeURIComponent("signup " + stamp)}`, sm)).json.items.length === 1);
  let em: any[] = [];
  for (let i = 0; i < 25 && !em.length; i++) { await sleep(400); em = (await call("GET", "/pkg/emails?kind=approved&pageSize=100", sm)).json.items.filter((e: any) => e.companyId === a.companyId); }
  ok("approve: email logged (sent, failed or skipped) to the sign-up Admin", em.length === 1 && em[0].to === `signup.${stamp}@test.invalid`, JSON.stringify(em[0] ?? null));

  // ---- Reject -----------------------------------------------------------------------------------
  const b = await reg("reject");
  await call("POST", "/pkg/my/request", b.cookie, { templateId: T.starter.id });
  ok("reject: without reason = 400", (await call("POST", `/pkg/requests/${b.companyId}/reject`, sm, {})).status === 400);
  const rj = await call("POST", `/pkg/requests/${b.companyId}/reject`, sm, { reason: "GSTIN could not be checked" });
  ok("reject: with reason = 200", rj.status === 200 && rj.json.status === "rejected");
  ok("reject: rejected request cannot be approved = 409", (await call("POST", `/pkg/requests/${b.companyId}/approve`, sm, base)).status === 409);
  const ss = await call("POST", "/pkg/public/signin-status", undefined, { username: `t_reject_${stamp}`, password: "test12345" });
  ok("sign-in status shows rejected + reason", ss.json.state === "rejected" && ss.json.rejectReason === "GSTIN could not be checked");

  // ---- Legacy company gets a package; billing needs a package -----------------------------------
  const legacyNow = (await call("GET", `/pkg/companies/${legacy}/package`, sm)).json.legacy === true;
  if (legacyNow) ok("Legacy: payment before a package = 409", (await call("POST", `/pkg/companies/${legacy}/payments`, sm, { receivedOn: today(), amount: 100, mode: "upi" })).status === 409);
  const lg = { templateId: T.starter.id, modules: T.starter.modules, limits: T.starter.limits, validFrom: today(), validTo: plusDays(364) };
  ok("Legacy: give package without reason = 400", (await call("POST", `/pkg/companies/${legacy}/package`, sm, lg)).status === 400);
  const lgr = await call("POST", `/pkg/companies/${legacy}/package`, sm, { ...lg, reason: "Moving old clients to packages" });
  const legacyAlready = lgr.status === 409; // second run of this test
  ok("Legacy: give package = 201 (or 409 on a repeat run)", lgr.status === 201 || legacyAlready, lgr.text);
  ok("Legacy: now not legacy", (await call("GET", `/pkg/companies/${legacy}/package`, sm)).json.legacy === false);

  // ---- Change package / limits (with the stale-page lock) ---------------------------------------
  const sp = (await call("GET", `/pkg/companies/${starter}/package`, sm)).json;
  const on = sp.modules.filter((m: any) => m.on).map((m: any) => m.key);
  const lim = Object.fromEntries(Object.entries(sp.limits).map(([k, v]: any) => [k, v.limit]));
  ok("package: without reason = 400", (await call("PUT", `/pkg/companies/${starter}/package`, sm, { templateId: sp.package.templateId, modules: on, limits: { ...lim, skus: (lim.skus ?? 0) + 1 } })).status === 400);
  ok("package: nothing changed = 400", (await call("PUT", `/pkg/companies/${starter}/package`, sm, { templateId: sp.package.templateId, modules: on, limits: lim, reason: "x" })).status === 400);
  const pc = await call("PUT", `/pkg/companies/${starter}/package`, sm, { templateId: sp.package.templateId, modules: on, limits: { ...lim, skus: (lim.skus ?? 0) + 1 }, reason: "More SKUs this season", expectedUpdatedAt: sp.updatedAt });
  ok("package: SKUs +1 with reason = 200", pc.status === 200 && pc.json.changes[0].startsWith("SKUs limit"), pc.text);
  ok("package: saving from an old page = 409", (await call("PUT", `/pkg/companies/${starter}/package`, sm, { templateId: sp.package.templateId, modules: on, limits: { ...lim, skus: 1 }, reason: "y", expectedUpdatedAt: sp.updatedAt })).status === 409);
  const after = (await call("GET", `/pkg/companies/${starter}/package`, sm)).json;
  ok("package: template copy kept while the package stays the same", after.limits.products.templateLimit === sp.limits.products.templateLimit);

  // ---- Renew, stop / start codes -------------------------------------------------------------------
  ok("renew: date in the past = 400", (await call("POST", `/pkg/companies/${starter}/renew`, sm, { validTo: plusDays(-1) })).status === 400);
  ok("renew: before the current end = 400", (await call("POST", `/pkg/companies/${starter}/renew`, sm, { validTo: plusDays(1) })).status === 400);
  const curEnd = (await call("GET", `/pkg/companies/${starter}/package`, sm)).json.validTo as string;
  const ce = new Date(`${curEnd}T00:00:00Z`); ce.setUTCDate(ce.getUTCDate() + 30);
  const newEnd = ce.toISOString().slice(0, 10);
  ok("renew: later end date = 200", (await call("POST", `/pkg/companies/${starter}/renew`, sm, { validTo: newEnd, note: "UTR 123" })).json.validTo === newEnd);
  ok("stop codes: without reason = 400", (await call("POST", `/pkg/companies/${growth}/codes/stop`, sm, {})).status === 400);
  ok("stop codes = 200", (await call("POST", `/pkg/companies/${growth}/codes/stop`, sm, { reason: "Payment overdue" })).json.codesStopped === true);
  ok("stop codes again = 409", (await call("POST", `/pkg/companies/${growth}/codes/stop`, sm, { reason: "x" })).status === 409);
  ok("start codes = 200", (await call("POST", `/pkg/companies/${growth}/codes/start`, sm, { reason: "Paid" })).json.codesStopped === false);

  // ---- Company details (old companies table) and contract ----------------------------------------
  ok("details: bad GSTIN = 400", (await call("PUT", `/pkg/companies/${starter}/details`, sm, { gstin: "123" })).status === 400);
  ok("details: bad email = 400", (await call("PUT", `/pkg/companies/${starter}/details`, sm, { email: "nope" })).status === 400);
  ok("details: empty name = 400", (await call("PUT", `/pkg/companies/${starter}/details`, sm, { name: "" })).status === 400);
  ok("details: bad GS1 prefix = 400", (await call("PUT", `/pkg/companies/${starter}/details`, sm, { companyPrefix: "12ab" })).status === 400);
  const prefix = String(8900000 + Math.floor(Math.random() * 99999));
  const dt = await call("PUT", `/pkg/companies/${starter}/details`, sm, { companyPrefix: prefix, gstin: "24aabcs1234f1z5" });
  ok("details: GS1 prefix + GSTIN saved", dt.status === 200, dt.text);
  const old = (await call("GET", "/companies", sm)).json.find?.((x: any) => x.id === starter) ?? null;
  ok("details: the OLD companies API shows the same new values", old?.companyPrefix === prefix && old?.gstin === "24AABCS1234F1Z5", JSON.stringify(old && { p: old.companyPrefix, g: old.gstin }));
  ok("contract: bad hosting = 400", (await call("PUT", `/pkg/companies/${starter}/contract`, sm, { hosting: "moon" })).status === 400);
  ok("contract: saved", (await call("PUT", `/pkg/companies/${starter}/contract`, sm, { gs1Consulting: "basic", dataRetentionYears: 5, hosting: "shared" })).status === 200);
  ok("contract: shown on the company", (await call("GET", `/pkg/companies/${starter}`, sm)).json.contract?.dataRetentionYears === 5);

  // ---- Billing ------------------------------------------------------------------------------------
  ok("deal: start in the past = 400", (await call("POST", `/pkg/companies/${starter}/deals`, sm, { softwareMonthly: 1, codeMode: "per_code", perCodeRate: 0.09, effectiveFrom: plusDays(-3), reason: "x" })).status === 400);
  ok("deal: rate with 5 decimals = 400", (await call("POST", `/pkg/companies/${starter}/deals`, sm, { softwareMonthly: 1, codeMode: "per_code", perCodeRate: 0.12345, effectiveFrom: plusDays(10), reason: "x" })).status === 400);
  ok("deal: per code from a future date = 201", (await call("POST", `/pkg/companies/${starter}/deals`, sm, { softwareMonthly: 11000, codeMode: "per_code", perCodeRate: 0.0905, effectiveFrom: plusDays(10), reason: "Volume deal" })).status === 201);
  ok("deal: shows as upcoming, current unchanged", (await call("GET", `/pkg/companies/${starter}/billing`, sm)).json.upcomingDeal?.perCodeRate === 0.0905);
  ok("payment: future date = 400", (await call("POST", `/pkg/companies/${starter}/payments`, sm, { receivedOn: plusDays(2), amount: 10, mode: "upi" })).status === 400);
  ok("payment: 0 = 400", (await call("POST", `/pkg/companies/${starter}/payments`, sm, { receivedOn: today(), amount: 0, mode: "upi" })).status === 400);
  ok("payment: bad mode = 400", (await call("POST", `/pkg/companies/${starter}/payments`, sm, { receivedOn: today(), amount: 10, mode: "bitcoin" })).status === 400);
  const before = (await call("GET", `/pkg/companies/${starter}/billing`, sm)).json;
  ok("payment: ₹1,234.50 = 201", (await call("POST", `/pkg/companies/${starter}/payments`, sm, { receivedOn: today(), amount: "1,234.50", mode: "neft_rtgs", reference: "UTR-W-1" })).status === 201);
  const afterPay = (await call("GET", `/pkg/companies/${starter}/billing`, sm)).json;
  ok("payment: balance down by exactly 1234.50", Math.round((before.balance - afterPay.balance) * 100) === 123450, `${before.balance} -> ${afterPay.balance}`);
  ok("adjustment: 0 = 400", (await call("POST", `/pkg/companies/${starter}/adjustments`, sm, { amount: 0, reason: "x" })).status === 400);
  ok("adjustment: discount −500 = 201", (await call("POST", `/pkg/companies/${starter}/adjustments`, sm, { amount: -500, reason: "Line down" })).status === 201);
  ok("extra: add hosting = 201", (await call("POST", `/pkg/companies/${starter}/extras`, sm, { label: "Service", amount: 999, frequency: "yearly", startDate: today() })).status === 201);
  const ex = (await call("GET", `/pkg/companies/${starter}/billing`, sm)).json.extras.find((e: any) => e.label === "Service" && !e.endDate);
  ok("extra: end it", (await call("POST", `/pkg/companies/${starter}/extras/${ex.id}/end`, sm, { endDate: plusDays(30) })).status === 200);
  ok("extra: end again = 409", (await call("POST", `/pkg/companies/${starter}/extras/${ex.id}/end`, sm, { endDate: plusDays(40) })).status === 409);

  // ---- Machines and station keys -------------------------------------------------------------------
  const locs = (await call("GET", `/pkg/companies/${starter}/locations`, sm)).json;
  ok("locations: list for the plant picker", Array.isArray(locs));
  const otherLoc = (await call("GET", `/pkg/companies/${idOf("luphonix") || 1}/locations`, sm)).json[0];
  if (otherLoc) ok("machine: plant of another company = 400", (await call("POST", `/pkg/companies/${starter}/machines`, sm, { name: "X", type: "print", installedOn: today(), locationId: otherLoc.id })).status === 400);
  ok("machine: AMC without due date = 400", (await call("POST", `/pkg/companies/${starter}/machines`, sm, { name: "X", type: "print", installedOn: today(), amcAmount: 5000 })).status === 400);
  const mc = await call("POST", `/pkg/companies/${starter}/machines`, sm, { name: `Line ${stamp}`, type: "aggregation", installedOn: today(), machinePrice: 100000, stationMonthly: 4999, amcAmount: 12000, amcFirstDue: plusDays(365) });
  ok("machine: add = 201", mc.status === 201, mc.text);
  const mid = mc.json.id;
  ok("machine: type cannot change = 400", (await call("PUT", `/pkg/companies/${starter}/machines/${mid}`, sm, { type: "print" })).status === 400);
  ok("machine: station software 4999 -> 4500 = 200", (await call("PUT", `/pkg/companies/${starter}/machines/${mid}`, sm, { stationMonthly: 4500 })).status === 200);
  ok("machine: same value again = 400 nothing changed", (await call("PUT", `/pkg/companies/${starter}/machines/${mid}`, sm, { stationMonthly: "4,500" })).status === 400);
  const k1 = await call("POST", `/pkg/companies/${starter}/machines/${mid}/keys`, sm);
  ok("key: made once, starts with stk_", k1.status === 201 && k1.json.key?.startsWith("stk_") && k1.json.key.length > 30);
  const k2 = await call("POST", `/pkg/companies/${starter}/machines/${mid}/keys`, sm);
  const mm = await call("GET", `/pkg/companies/${starter}/machines`, sm);
  const keys = mm.json.machines.find((x: any) => x.id === mid).keys;
  ok("key: new key stops the old one (1 active, 1 revoked)", keys.length === 2 && keys.filter((x: any) => !x.revokedAt).length === 1);
  ok("key: the key itself is never in a read answer", !mm.text.includes(k1.json.key) && !mm.text.includes(k2.json.key));
  const activeKey = keys.find((x: any) => !x.revokedAt);
  ok("key: revoke = 200", (await call("POST", `/pkg/companies/${starter}/keys/${activeKey.id}/revoke`, sm, {})).status === 200);
  ok("key: revoke again = 409", (await call("POST", `/pkg/companies/${starter}/keys/${activeKey.id}/revoke`, sm, {})).status === 409);
  ok("key: another company's key = 404", (await call("POST", `/pkg/companies/${growth}/keys/${activeKey.id}/revoke`, sm, {})).status === 404);
  ok("machine: remove = 200", (await call("PUT", `/pkg/companies/${starter}/machines/${mid}`, sm, { remove: true })).status === 200);
  ok("machine: key for a removed machine = 409", (await call("POST", `/pkg/companies/${starter}/machines/${mid}/keys`, sm)).status === 409);

  // ---- Templates ---------------------------------------------------------------------------------
  const tn = `Pilot ${stamp}`;
  ok("template: without reason = 400", (await call("POST", "/pkg/templates", sm, { name: tn, showOnSignup: false, mostChosen: false, modules: [], limits: {} })).status === 400);
  const nt = await call("POST", "/pkg/templates", sm, { name: tn, showOnSignup: false, mostChosen: true, modules: ["aggregation", "track_trace"], limits: { products: 5, skus: 20, users: 8, plants: 1 }, reason: "Pilot clients" });
  ok("template: new = 201", nt.status === 201, nt.text);
  ok("template: same name = 409", (await call("POST", "/pkg/templates", sm, { name: tn.toUpperCase(), showOnSignup: false, mostChosen: false, modules: [], limits: {}, reason: "x" })).status === 409);
  const tl = (await call("GET", "/pkg/templates", sm)).json.templates;
  ok("template: Most chosen moved (only one has it)", tl.filter((t: any) => t.mostChosen).length === 1 && tl.find((t: any) => t.id === nt.json.id).mostChosen);
  const one = (await call("GET", `/pkg/templates/${T.growth.id}`, sm)).json;
  const up = await call("PUT", `/pkg/templates/${T.growth.id}`, sm, { name: one.name, showOnSignup: one.showOnSignup, mostChosen: true, modules: one.modules, limits: one.limits, reason: "Growth is the main one", expectedUpdatedAt: one.updatedAt });
  ok("template: Growth gets Most chosen back = 200", up.status === 200, up.text);
  ok("template: old page = 409", (await call("PUT", `/pkg/templates/${T.growth.id}`, sm, { name: one.name, showOnSignup: true, mostChosen: true, modules: one.modules, limits: { ...one.limits, users: 99 }, reason: "x", expectedUpdatedAt: one.updatedAt })).status === 409);
  const ap3 = (await call("GET", `/pkg/companies/${a.companyId}/package`, sm)).json;
  ok("template change does not change approved companies", ap3.limits.users.limit === 25 && ap3.limits.users.templateLimit === 15);
  ok("template: recent changes list it", (await call("GET", "/pkg/templates", sm)).json.recentChanges.some((c: any) => c.reason === "Growth is the main one"));
  // Hide the pilot so repeat runs keep the sign-up list clean.
  const pt = (await call("GET", `/pkg/templates/${nt.json.id}`, sm)).json;
  await call("PUT", `/pkg/templates/${nt.json.id}`, sm, { name: pt.name, showOnSignup: false, mostChosen: false, modules: pt.modules, limits: pt.limits, isActive: false, reason: "Test done", expectedUpdatedAt: pt.updatedAt });

  // ---- QC fixes (15/12/2026) ---------------------------------------------------------------------
  // Sign-up name follows a rename.
  const pt2 = (await call("GET", `/pkg/templates/${nt.json.id}`, sm)).json;
  await call("PUT", `/pkg/templates/${nt.json.id}`, sm, { name: `${pt2.name} X`, showOnSignup: true, mostChosen: false, modules: pt2.modules, limits: pt2.limits, isActive: true, reason: "Rename", expectedUpdatedAt: pt2.updatedAt });
  const sp2 = (await call("GET", "/pkg/public/signup-packages")).json;
  ok("QC: sign-up name follows the new package name", sp2.some((x: any) => x.name === `${pt2.name} X`), JSON.stringify(sp2.map((x: any) => x.name)));
  // A "Not in use" package cannot be given.
  const pt3 = (await call("GET", `/pkg/templates/${nt.json.id}`, sm)).json;
  await call("PUT", `/pkg/templates/${nt.json.id}`, sm, { name: pt3.name, showOnSignup: false, mostChosen: false, modules: pt3.modules, limits: pt3.limits, isActive: false, reason: "Retire", expectedUpdatedAt: pt3.updatedAt });
  const c3 = await reg("inactive");
  await call("POST", "/pkg/my/request", c3.cookie, { templateId: T.starter.id });
  const inact = await call("POST", `/pkg/requests/${c3.companyId}/approve`, sm, { templateId: nt.json.id, modules: pt3.modules, limits: pt3.limits, validFrom: today(), validTo: plusDays(30), reason: "x" });
  ok("QC: a 'Not in use' package cannot be given = 400", inact.status === 400 && /not in use/.test(inact.json.error), inact.text);
  // A deal set on approval never starts in the past.
  const back = await call("POST", `/pkg/requests/${c3.companyId}/approve`, sm, { ...base, validFrom: plusDays(-40), validTo: plusDays(300), deal: { softwareMonthly: 1000, codeMode: "per_code", perCodeRate: 0.1 } });
  ok("QC: approve with a past start date = 200", back.status === 200, back.text);
  ok("QC: its deal starts today, not in the past", (await call("GET", `/pkg/companies/${c3.companyId}/billing`, sm)).json.deals[0]?.effectiveFrom === today());
  // Two requests at the same moment: one wins, the other gets 409 (not 500).
  const c4 = await reg("race");
  const [r1, r2] = await Promise.all([call("POST", "/pkg/my/request", c4.cookie, { templateId: T.starter.id }), call("POST", "/pkg/my/request", c4.cookie, { templateId: T.starter.id })]);
  ok("QC: double request = one 201 and one 409", [r1.status, r2.status].sort().join() === "201,409", `${r1.status},${r2.status}`);
  // Users limit counts active users only.
  const usersBefore = (await call("GET", `/pkg/companies/${c4.companyId}/package`, sm)).json.used?.users ?? (await call("GET", `/pkg/companies/${c4.companyId}/package`, sm)).json.limits?.users?.used;
  // Phase 4: a pending company's Admin is switched off until approval, so no active user is counted yet.
  ok("QC: users in use counts active users only (pending Admin is off = 0)", usersBefore === 0, String(usersBefore));
  // History and emails are paged by the database.
  const hp = (await call("GET", `/pkg/companies/${starter}/history?pageSize=2&page=2`, sm)).json;
  ok("QC: history page 2 of size 2", hp.items.length === 2 && hp.page === 2 && hp.total >= 4);

  // ---- Company Admin: billing visibility -----------------------------------------------------------
  const stAdmin = await login("test_starter_admin", "test123");
  const stOp = await login("test_starter_op", "test123");
  ok("billing visibility: Operator cannot change = 403", (await call("PUT", "/pkg/my/billing-visibility", stOp, { visible: true })).status === 403);
  ok("billing visibility: Admin shows it", (await call("PUT", "/pkg/my/billing-visibility", stAdmin, { visible: true })).json.visible === true);
  ok("billing visibility: Operator now sees billing", (await call("GET", "/pkg/my/billing", stOp)).status === 200);
  ok("billing visibility: Admin hides it again", (await call("PUT", "/pkg/my/billing-visibility", stAdmin, { visible: false })).json.visible === false);
  ok("billing visibility: Operator blocked again", (await call("GET", "/pkg/my/billing", stOp)).status === 403);

  // ---- Nothing old changed by approval in this phase ----------------------------------------------
  const me = (await call("GET", "/auth/me", a.cookie)).json;
  ok("approval did not change the old user's modules or the old plan (Phase 4)", typeof me.enabledModules === "string" && me.subscriptionPlan !== undefined);

  console.log(`\npkg write API: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
}

main().catch((err) => { console.error(err.message || err); process.exit(1); });
