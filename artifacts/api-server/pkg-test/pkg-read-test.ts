/**
 * Packages Phase 2a: tests for the read-only /api/pkg routes.
 * Needs the API running on a TEST database filled by setup-test-db.ts.
 *   API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/pkg-read-test.ts
 * Checks: who may call each route (401 / 403 / 200), the data is right, a company sees only its own
 * data, and secrets (station key hash, deal reasons, stop reason) never leave the server.
 */
import { loginWithOtp } from "./otp-login.js"; // every sign-in needs the email OTP (owner, 16/12/2026)
const API = (process.env.API_URL || "http://localhost:3100").replace(/\/$/, "") + "/api";
let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, detail = "") => {
  if (cond) pass++; else fail++;
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${!cond && detail ? `  (${detail})` : ""}`);
};

async function call(method: string, url: string, cookie?: string, body?: unknown) {
  const res = await fetch(API + url, {
    method, headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, text };
}
async function login(username: string, password: string) {
  const res = await loginWithOtp(API, username, password); // (was: one POST /auth/login)
  const sid = res.cookies.map((c) => c.split(";")[0]).find((c) => c.startsWith("connect.sid="));
  if (!sid) throw new Error(`login failed: ${username} (${res.status})`);
  return sid;
}

async function main() {
  const sm = await login("supermaster", "kp_dk@2026");
  // const master = await login("master", "master123"); // "master" role removed (owner, 16/12/2026)
  const demoAdmin = await login("demo_admin", "admin123");
  const stAdmin = await login("test_starter_admin", "test123");
  const stOp = await login("test_starter_op", "test123");

  // 1. Who may call the Super Master routes.
  const smRoutes = ["/pkg/companies", "/pkg/requests", "/pkg/billing", "/pkg/emails", "/pkg/templates"];
  for (const u of smRoutes) {
    ok(`${u} without login = 401`, (await call("GET", u)).status === 401);
    // ok(`${u} as Master = 403`, (await call("GET", u, master)).status === 403); // "master" role removed (owner, 16/12/2026)
    ok(`${u} as company Admin = 403`, (await call("GET", u, stAdmin)).status === 403);
    ok(`${u} as Super Master = 200`, (await call("GET", u, sm)).status === 200);
  }

  // 2. All companies: Legacy included, pending / rejected not in the list, KPIs.
  const all = (await call("GET", "/pkg/companies?pageSize=100", sm)).json;
  const byName = (n: string) => all.items.find((c: any) => c.name === n);
  ok("companies: Legacy company listed with state legacy", byName("[TEST] Legacy Co")?.state === "legacy" && byName("[TEST] Legacy Co")?.legacy === true);
  ok("companies: old demo company (luphonix) is Legacy", byName("luphonix")?.state === "legacy");
  ok("companies: pending request not in the list", !byName("[TEST] Pending Co"));
  ok("companies: rejected request not in the list", !byName("[TEST] Rejected Co"));
  const st = byName("[TEST] Starter Co");
  ok("companies: Starter active, 2 changes from the template", st?.state === "active" && st?.package?.name === "Starter" && st?.package?.changes === 2, JSON.stringify(st?.package));
  ok("companies: Starter balance = 25960 billed - 20000 paid", st?.billed === 25960 && st?.paid === 20000 && st?.balance === 5960, `${st?.billed}/${st?.paid}/${st?.balance}`);
  ok("companies: Starter users 2 of 5", st?.users?.used === 2 && st?.users?.limit === 5, JSON.stringify(st?.users));
  ok("companies: Growth ends in 20 days (ending)", byName("[TEST] Growth Co")?.state === "ending" && byName("[TEST] Growth Co")?.daysLeft === 20);
  ok("companies: Expired company is expired", byName("[TEST] Expired Co")?.state === "expired");
  ok("companies: Enterprise codes stopped", byName("[TEST] Enterprise Co")?.codesStopped === true);
  ok("companies: KPI requests = 1", all.kpis.requests === 1, JSON.stringify(all.kpis));
  ok("companies: KPI companies (approved) = 4", all.kpis.companies === 4, JSON.stringify(all.kpis));
  const legacyF = (await call("GET", "/pkg/companies?filter=legacy&pageSize=100", sm)).json;
  ok("companies: filter legacy only legacy", legacyF.items.length > 0 && legacyF.items.every((c: any) => c.legacy));
  const nodeal = (await call("GET", "/pkg/companies?filter=nodeal&pageSize=100", sm)).json;
  ok("companies: filter 'deal not set' has no Legacy and not Starter", nodeal.items.every((c: any) => !c.legacy && c.name !== "[TEST] Starter Co") && nodeal.items.length === 3);
  const srch = (await call("GET", "/pkg/companies?search=growth", sm)).json;
  ok("companies: search", srch.items.length === 1 && srch.items[0].name === "[TEST] Growth Co");
  const pg = (await call("GET", "/pkg/companies?pageSize=2&page=2", sm)).json;
  ok("companies: pagination", pg.items.length === 2 && pg.page === 2 && pg.pageSize === 2);

  // 3. Requests.
  const rq = (await call("GET", "/pkg/requests", sm)).json;
  ok("requests: 1 pending, asked for Growth, sign-up person shown", rq.pending === 1 && rq.items[0].status === "pending" && rq.items[0].requested?.name === "Growth" && rq.items[0].signupBy?.username === "test_pending_admin", JSON.stringify(rq.items[0]));
  ok("requests: rejected one has its reason", rq.items.some((i: any) => i.status === "rejected" && i.rejectReason));

  // 4. One company.
  const stId = st.id;
  const c = (await call("GET", `/pkg/companies/${stId}`, sm)).json;
  ok("company: details from the companies table, admin shown", c.details?.name === "[TEST] Starter Co" && c.admin?.username === "test_starter_admin");
  ok("company: no api key in the answer", !JSON.stringify(c).includes("apiKey") && !JSON.stringify(c).includes("api_key"));
  ok("company: unknown id = 404", (await call("GET", "/pkg/companies/999999", sm)).status === 404);
  ok("company: bad id = 400", (await call("GET", "/pkg/companies/abc", sm)).status === 400);

  const p = (await call("GET", `/pkg/companies/${stId}/package`, sm)).json;
  ok("package: 19 modules, 2 on", p.modules?.length === 19 && p.modules.filter((m: any) => m.on).length === 2);
  ok("package: duplicate detection on but not in template", p.modules.find((m: any) => m.key === "duplicate_detection")?.on === true && p.modules.find((m: any) => m.key === "duplicate_detection")?.inTemplate === false);
  ok("package: products limit 15 (template 3)", p.limits?.products?.limit === 15 && p.limits.products.templateLimit === 3);
  ok("package: Legacy company = legacy", (await call("GET", `/pkg/companies/${byName("[TEST] Legacy Co").id}/package`, sm)).json.legacy === true);

  const b = (await call("GET", `/pkg/companies/${stId}/billing`, sm)).json;
  ok("billing: deal set, pack 1,00,000 codes, extra rate 0.12", b.dealSet && b.currentDeal?.packSize === 100000 && b.currentDeal?.extraCodeRate === 0.12);
  ok("billing: statement, payment, adjustment, extra", b.statements.length === 1 && b.payments.length === 1 && b.adjustments[0]?.amount === -500 && b.extras[0]?.active === true);
  const month = b.statements[0].month;
  const s = (await call("GET", `/pkg/companies/${stId}/statements/${month}`, sm));
  ok("statement: found with 2 lines and the adjustment", s.status === 200 && s.json.lines.length === 2 && s.json.adjustments.length === 1);
  ok("statement: bad month = 400", (await call("GET", `/pkg/companies/${stId}/statements/2027-13`, sm)).status === 400);
  ok("statement: no statement = 404", (await call("GET", `/pkg/companies/${stId}/statements/2001-01`, sm)).status === 404);

  const m = (await call("GET", `/pkg/companies/${stId}/machines`, sm));
  ok("machines: 1 machine with 1 key (prefix only)", m.json.machines?.length === 1 && m.json.machines[0].keys[0]?.prefix === "stk_ab12");
  ok("machines: key hash never in the answer", !m.text.includes("test-hash-never-shown") && !m.text.includes("hash"));
  ok("machines: AMC next due in the future", m.json.machines[0].amcNextDue > new Date().toISOString().slice(0, 10));

  const h = (await call("GET", `/pkg/companies/${stId}/history`, sm)).json;
  ok("history: 1 entry with reason and who", h.total === 1 && h.items[0].reason === "Test reason" && h.items[0].by === "supermaster");

  const bo = (await call("GET", "/pkg/billing", sm)).json;
  ok("billing overview: due total 5960, Growth ending, no Legacy rows", bo.totals.due === 5960 && bo.endingSoon.some((e: any) => e.name === "[TEST] Growth Co") && bo.companies.every((x: any) => x.package));
  const em = (await call("GET", "/pkg/emails", sm)).json;
  ok("emails: 1 statement email with company name", em.total === 1 && em.items[0].company === "[TEST] Starter Co");
  const tl = (await call("GET", "/pkg/templates", sm)).json;
  ok("templates: 3 packages, Growth most chosen, 1 recent change", tl.templates.length === 3 && tl.templates.find((t: any) => t.key === "growth").mostChosen && tl.recentChanges.length === 1);
  ok("templates: Enterprise has 2 active companies", tl.templates.find((t: any) => t.key === "enterprise").companies === 2);
  const tg = (await call("GET", `/pkg/templates/${tl.templates.find((t: any) => t.key === "growth").id}`, sm)).json;
  ok("template: Growth 12 of 19 modules on, 1 company", tg.catalogue.filter((x: any) => x.on).length === 12 && tg.companyList.length === 1);
  ok("template: unknown = 404", (await call("GET", "/pkg/templates/999999", sm)).status === 404);

  // 5. Company users: own company only.
  ok("/pkg/my/package without login = 401", (await call("GET", "/pkg/my/package")).status === 401);
  const my = (await call("GET", "/pkg/my/package", stAdmin));
  ok("my package: Starter Admin sees Starter", my.status === 200 && my.json.package?.name === "Starter" && my.json.state === "active");
  ok("my package: no template comparison or stop reason", !my.text.includes("inTemplate") && !my.text.includes("templateLimit") && !my.text.includes("codesStoppedReason"));
  ok("my package: no other company's name", !my.text.includes("[TEST] Growth Co") && !my.text.includes("luphonix"));
  ok("my package: ?companyId= is ignored", (await call("GET", `/pkg/my/package?companyId=${byName("[TEST] Growth Co").id}`, stAdmin)).json.package?.name === "Starter");
  ok("my package: Legacy company (demo_admin) = legacy", (await call("GET", "/pkg/my/package", demoAdmin)).json.legacy === true);
  ok("my package: Super Master (no company) = 404", (await call("GET", "/pkg/my/package", sm)).status === 404);
  const gAdmin = await login("test_growth_admin", "test123");
  const gp = (await call("GET", "/pkg/my/package", gAdmin)).json;
  ok("my package: Growth shows the 'ending' banner", gp.banners?.some((x: any) => x.kind === "ending"));
  const eAdmin = await login("test_enterprise_admin", "test123");
  const ep = (await call("GET", "/pkg/my/package", eAdmin));
  ok("my package: Enterprise shows codes stopped, but not the reason", ep.json.banners?.some((x: any) => x.kind === "codes_stopped") && !ep.text.includes("payment overdue"));

  const mb = (await call("GET", "/pkg/my/billing", stAdmin));
  ok("my billing: Admin sees balance 5960", mb.status === 200 && mb.json.balance === 5960);
  ok("my billing: no internal notes (deal reason, who recorded, key)", !mb.text.includes("Test deal") && !mb.text.includes("supermaster") && !mb.text.includes("stk_ab12"));
  ok("my billing: Operator blocked (not shared) = 403", (await call("GET", "/pkg/my/billing", stOp)).status === 403);
  ok("my billing: Legacy = legacy", (await call("GET", "/pkg/my/billing", demoAdmin)).json.legacy === true);

  // 6. Public.
  const sp = (await call("GET", "/pkg/public/signup-packages"));
  ok("signup packages: 3 names, no login needed", sp.status === 200 && sp.json.length === 3);
  ok("signup packages: no limits, modules or prices", !sp.text.includes("limits") && !sp.text.includes("modules") && !sp.text.includes("price"));
  const ss = (body: unknown) => call("POST", "/pkg/public/signin-status", undefined, body);
  ok("signin status: pending with right password", (await ss({ username: "test_pending_admin", password: "test123" })).json.state === "pending");
  ok("signin status: rejected shows its reason", (await ss({ username: "test_rejected_admin", password: "test123" })).json.rejectReason?.includes("Test"));
  ok("signin status: wrong password = unknown", (await ss({ username: "test_pending_admin", password: "nope" })).json.state === "unknown");
  ok("signin status: no such user = unknown", (await ss({ username: "nobody_here", password: "x" })).json.state === "unknown");
  ok("signin status: empty body = unknown", (await ss({})).json.state === "unknown");

  console.log(`\npkg read API: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
}

main().catch((err) => { console.error(err.message || err); process.exit(1); });
