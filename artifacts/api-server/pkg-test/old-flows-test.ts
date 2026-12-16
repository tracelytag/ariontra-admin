/**
 * Packages work: automatic check that the OLD flows still behave exactly as before.
 *
 * It calls the running API server (default http://localhost:3100) as every role and
 * records, per check, the HTTP status and the shape of the answer (top-level keys).
 *   --save   write the result as the baseline (do this once on the untouched code)
 *   (none)   compare with the baseline; exit code 1 if anything changed
 *
 * Use only with a TEST database (see setup-test-db.ts): it creates a test product,
 * batch and 3 codes on every run.
 *
 *   API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/old-flows-test.ts [--save]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loginWithOtp } from "./otp-login.js"; // every sign-in needs the email OTP (owner, 16/12/2026)

const API = (process.env.API_URL || "http://localhost:3100").replace(/\/$/, "") + "/api";
const here = path.dirname(fileURLToPath(import.meta.url));
const BASELINE = path.join(here, "baseline.json");
const SAVE = process.argv.includes("--save");

type Result = { status: number; shape: string };
const results: Record<string, Result> = {};
const newChecks: { name: string; ok: boolean; detail: string }[] = [];

function shapeOf(body: unknown): string {
  if (Array.isArray(body)) return body.length > 0 && body[0] && typeof body[0] === "object" ? `array of {${Object.keys(body[0]).sort().join(",")}}` : "array";
  if (body && typeof body === "object") return `{${Object.keys(body).sort().join(",")}}`;
  return typeof body;
}

async function call(method: string, url: string, cookie?: string, body?: unknown) {
  const res = await fetch(API + url, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const text = await res.text();
  let json: unknown = text;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, setCookie: res.headers.getSetCookie?.() ?? [] };
}

async function check(name: string, method: string, url: string, cookie?: string, body?: unknown) {
  const r = await call(method, url, cookie, body);
  results[name] = { status: r.status, shape: shapeOf(r.json) };
  return r;
}

async function login(username: string, password: string): Promise<string> {
  // (was: one POST /auth/login; now password + email OTP, and the check records the final answer)
  const a = await loginWithOtp(API, username, password);
  results[`login ${username}`] = { status: a.status, shape: shapeOf(a.json) };
  const r = { status: a.status, setCookie: a.cookies };
  const sid = r.setCookie.map((c) => c.split(";")[0]).find((c) => c.startsWith("connect.sid="));
  if (!sid) throw new Error(`Login failed for ${username} (status ${r.status}). Is the test database set up?`);
  return sid;
}

const ROLES = [
  ["supermaster", "kp_dk@2026"],
  // ["master", "master123"], // "master" role removed (owner, 16/12/2026)
  ["demo_admin", "admin123"],
  ["demo_manager", "manager123"],
  ["demo_op", "op123"],
] as const;

const READS = [
  "/auth/me", "/companies", "/companies/my-company", "/users", "/products", "/batches", "/locations",
  "/marketed-by", "/codes", "/codes/scans", "/reports/dashboard", "/reports/stock", "/reports/product",
  "/reports/shipper-summary", "/reports/pallet-summary", "/reports/marked-by", "/system-config",
];

async function main() {
  await check("health", "GET", "/health");
  for (const url of ["/auth/me", "/products", "/batches", "/companies", "/users", "/codes"]) {
    await check(`no login GET ${url}`, "GET", url);
  }

  const cookies: Record<string, string> = {};
  for (const [u, p] of ROLES) {
    cookies[u] = await login(u, p);
    for (const url of READS) await check(`${u} GET ${url}`, "GET", url, cookies[u]);
  }
  await check("login wrong password", "POST", "/auth/login", undefined, { username: "demo_admin", password: "wrong" });

  // Mobile app / EXE path (old): Bearer header without cookie. Phase S (owner approved 15/12/2026) closed it on
  // purpose (S1), so these 3 checks must now answer 401; see EXPECTED below. The baseline is NOT re-saved.
  for (const url of ["/auth/me", "/products", "/codes"]) {
    const res = await fetch(API + url, { headers: { authorization: "Bearer demo_op" } });
    const text = await res.text();
    let json: unknown = text;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    results[`bearer GET ${url}`] = { status: res.status, shape: shapeOf(json) };
  }

  // Write flow as the company Admin: product -> batch -> generate codes -> public scan.
  const admin = cookies["demo_admin"]!;
  const stamp = Date.now().toString().slice(-8);
  const product = await check("demo_admin POST /products", "POST", "/products", admin, {
    skuId: `PKGTEST-${stamp}`, name: `Pkg test product ${stamp}`, skuSize: "10 tabs", marketedBy: "Test",
    mrp: 10, l1Size: 1, l2Size: 1, shipperSize: 10, expiryDate: "2028-12-31",
  });
  const productId = (product.json as { id?: number })?.id;
  const batch = await check("demo_admin POST /batches", "POST", "/batches", admin, {
    productId, batchNumber: `B${stamp}`, mfgDate: "2026-12-01", expiryDate: "2028-11-30",
  });
  const batchId = (batch.json as { id?: number })?.id;
  const gen = await check("demo_admin POST /codes (3 unit)", "POST", "/codes", admin, { batchId, level: "unit", quantity: 3 });
  const serial = (gen.json as { codes?: { serialNumber?: string }[] })?.codes?.[0]?.serialNumber;
  await check("public GET /codes/public/:serial", "GET", `/codes/public/${encodeURIComponent(serial ?? "none")}`);
  await check("public GET /codes/check/:serial", "GET", `/codes/check/${encodeURIComponent(serial ?? "none")}`);
  await check("demo_op POST /codes", "POST", "/codes", cookies["demo_op"], { batchId, level: "unit", quantity: 1 });

  // New packages API (not part of the old baseline): only checked when it exists.
  const h0 = await call("GET", "/pkg/health");
  if (h0.status !== 404) {
    const hAdmin = await call("GET", "/pkg/health", admin);
    const hSuper = await call("GET", "/pkg/health", cookies["supermaster"]);
    newChecks.push(
      { name: "/pkg/health without login = 401", ok: h0.status === 401, detail: String(h0.status) },
      { name: "/pkg/health as Admin = 403", ok: hAdmin.status === 403, detail: String(hAdmin.status) },
      { name: "/pkg/health as Super Master = 200", ok: hSuper.status === 200, detail: `${hSuper.status} ${JSON.stringify(hSuper.json)}` },
    );
  }

  if (SAVE) {
    fs.writeFileSync(BASELINE, JSON.stringify(results, null, 2) + "\n");
    console.log(`Baseline saved: ${Object.keys(results).length} checks -> ${BASELINE}`);
  } else {
    const base: Record<string, Result> = JSON.parse(fs.readFileSync(BASELINE, "utf8"));
    const diffs: string[] = [];
    const expected: string[] = [];
    for (const name of new Set([...Object.keys(base), ...Object.keys(results)])) {
      const a = base[name], b = results[name];
      // Phase S: the Bearer shortcut is closed on purpose; 401 is the expected answer now.
      if (name.startsWith("bearer GET ") && b && b.status === 401) { expected.push(name); continue; }
      if (!a || !b || a.status !== b.status || a.shape !== b.shape) {
        diffs.push(`  ${name}\n    before: ${a ? `${a.status} ${a.shape}` : "-"}\n    now:    ${b ? `${b.status} ${b.shape}` : "-"}`);
      }
    }
    console.log(`Old flows: ${Object.keys(base).length} checks, ${diffs.length} changed.`);
    if (expected.length) console.log(`Changed on purpose by Phase S (Bearer shortcut closed, now 401): ${expected.length}`);
    if (diffs.length) console.log(diffs.join("\n"));
    for (const c of newChecks) console.log(`${c.ok ? "PASS" : "FAIL"} ${c.name} (${c.detail})`);
    if (diffs.length || newChecks.some((c) => !c.ok)) process.exit(1);
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
