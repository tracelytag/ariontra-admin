/**
 * Packages & billing, Phase 3a: WRITE routes (owner approved 15/12/2026). Mounted from routes/pkg.ts.
 * Rules:
 *  - Super Master only, except /pkg/my/* (the company always comes from the login).
 *  - Writes go to the new pkg_* tables. The only old table written is `companies` (Company details), with the
 *    same columns the old Companies page edits. Nothing here changes what old screens or the mobile app do
 *    (that is Phase 4).
 *  - Every change runs in one transaction and writes a pkg_history row (who, when, before -> after, why).
 *  - Emails (Approved / Not approved) are sent after the change is saved and never undo it.
 */
import { Router, type IRouter, type Request, type Response } from "express";
import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { requireAuth, requireRole } from "../lib/session.js";
import { Check, todayIST, monthStartIST } from "../lib/pkg-validate.js";
import { PKG_MODULES } from "../lib/pkg-catalog.js";
import { approvedMail, rejectedMail, sendPkgMail, newRequestMail } from "../lib/pkg-mail.js";
import { emailStatement } from "../lib/pkg-billing-jobs.js";
import { applyPackage } from "../lib/pkg-enforce.js";
import { runHourlyCheck } from "../lib/pkg-jobs.js";
import { signupUser, SIGNUP_COOKIE } from "../lib/pkg-signup.js";

const router: IRouter = Router();
const superMaster = requireRole("super_master");

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Row = Record<string, any>;

class HttpError extends Error {
  constructor(public status: number, message: string, public details?: string[]) { super(message); }
}
const bad = (c: Check) => { if (!c.ok) throw new HttpError(400, c.errors[0]!, c.errors); };

/** Runs a write: 400 / 404 / 409 with a plain message; 500 details only in the server log. */
const handle = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response) => {
  try {
    await fn(req, res);
  } catch (err: any) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, ...(err.details && err.details.length > 1 ? { errors: err.details } : {}) });
      return;
    }
    // Two saves at the same moment (e.g. a double click): the database's unique rule stops the second one.
    const code = err?.code ?? err?.cause?.code;
    if (code === "23505") {
      res.status(409).json({ error: "This was just saved by another request. Reload the page to see it." });
      return;
    }
    req.log?.error({ err }, "pkg write failed");
    res.status(500).json({ error: "Could not save. Nothing was changed. Please try again." });
  }
};

const one = async (tx: Tx | typeof db, q: ReturnType<typeof sql>): Promise<Row | undefined> => (await tx.execute(q)).rows[0] as Row | undefined;
const all = async (tx: Tx | typeof db, q: ReturnType<typeof sql>): Promise<Row[]> => (await tx.execute(q)).rows as Row[];
const json = (v: unknown) => JSON.stringify(v ?? null);
const idParam = (v: unknown, what = "id") => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid ${what}`);
  return n;
};
/** ₹1,23,456.5 / ₹0.0905 in Indian format for History. */
// QC 17/12/2026: paise show 2 decimals (₹0.10, not ₹0.1).
const rs = (v: unknown) => `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2, maximumFractionDigits: 4 })}`;
const dmy = (d: string | null | undefined) => (d ? String(d).split("-").reverse().join("/") : "—");
const MOD_NAME = Object.fromEntries(PKG_MODULES.map((m) => [m.key, m.name]));
const LIMIT_NAME: Record<string, string> = { products: "Products", skus: "SKUs", users: "Users", plants: "Plants" };
const limText = (v: unknown) => (v === null || v === undefined ? "not set" : String(v));

async function history(tx: Tx, req: Request, h: { companyId?: number | null; templateId?: number | null; area: string; action: string; before?: unknown; after?: unknown; reason?: string | null; by?: { id: number; username: string } }) {
  const by = h.by ?? req.user!;
  await tx.execute(sql`insert into pkg_history (company_id, template_id, area, action, before, after, reason, user_id, username)
    values (${h.companyId ?? null}, ${h.templateId ?? null}, ${h.area}, ${h.action.slice(0, 300)},
      ${h.before === undefined ? null : json(h.before)}::jsonb, ${h.after === undefined ? null : json(h.after)}::jsonb,
      ${h.reason ?? null}, ${by.id}, ${by.username})`);
}

async function company(tx: Tx | typeof db, id: number): Promise<Row> {
  const c = await one(tx, sql`select * from companies where id = ${id}`);
  if (!c) throw new HttpError(404, "Company not found");
  return c;
}
/** The company's package row, locked for this transaction. */
async function pkgRow(tx: Tx, companyId: number): Promise<Row | undefined> {
  return one(tx, sql`select * from pkg_company_packages where company_id = ${companyId} for update`);
}
/** Billing / machines need a company that has been given a package (not Legacy, not a request). */
async function requireApproved(tx: Tx, companyId: number): Promise<Row> {
  await company(tx, companyId);
  const p = await pkgRow(tx, companyId);
  if (!p) throw new HttpError(409, "This is a Legacy company. Give it a package first.");
  if (p.status !== "active") throw new HttpError(409, p.status === "pending" ? "This company is still waiting for approval." : "This request was not approved.");
  return p;
}
async function template(tx: Tx | typeof db, id: number | null | undefined, o: { allowInactiveId?: number | null } = {}): Promise<Row> {
  if (!id) throw new HttpError(400, "Package is required");
  const t = await one(tx, sql`select * from pkg_templates where id = ${id}`);
  if (!t) throw new HttpError(400, "Package not found");
  // A package marked "Not in use" cannot be given to a company (a company already on it may keep it).
  if (!t.is_active && t.id !== o.allowInactiveId) throw new HttpError(400, `${t.name} is not in use. Choose another package.`);
  return t;
}
/** The first Admin of a company (the person who signed up). */
async function firstAdmin(tx: Tx | typeof db, companyId: number): Promise<Row | undefined> {
  return one(tx, sql`select u.id, coalesce(s.full_name, u.username) as username, u.email from users u
    left join pkg_signups s on s.user_id = u.id where u.company_id = ${companyId} and u.role = 'admin' order by u.id limit 1`);
}
/** "Starter → Growth", "Products 3 → 15", "Aggregation off → on". */
function packageChanges(before: { name?: string; modules: string[]; limits: Row }, after: { name?: string; modules: string[]; limits: Row }): string[] {
  const out: string[] = [];
  if (before.name !== after.name) out.push(`Package ${before.name ?? "none"} → ${after.name}`);
  for (const k of Object.keys(LIMIT_NAME)) if ((before.limits?.[k] ?? null) !== (after.limits?.[k] ?? null)) out.push(`${LIMIT_NAME[k]} limit ${limText(before.limits?.[k])} → ${limText(after.limits?.[k])}`);
  for (const m of PKG_MODULES) {
    const a = before.modules.includes(m.key), b = after.modules.includes(m.key);
    if (a !== b) out.push(`${MOD_NAME[m.key]} ${a ? "on" : "off"} → ${b ? "on" : "off"}`);
  }
  return out;
}
/** Optimistic lock: when the page sends the time it loaded, refuse if someone saved since. */
function sameVersion(body: Row, row: Row) {
  const sent = body?.expectedUpdatedAt;
  if (!sent) return;
  if (new Date(sent).getTime() !== new Date(row.updated_at).getTime()) {
    throw new HttpError(409, "Someone else saved this a moment ago. Reload the page to see their change, then try again.");
  }
}
/** Validity: validFrom / validTo (YYYY-MM-DD), end on or after start. */
function validity(c: Check) {
  const from = c.date("validFrom", "Start date", { required: true });
  const to = c.date("validTo", "End date", { required: true });
  if (from && to && to < from) c.errors.push("End date cannot be before the start date");
  return { from: from!, to: to! };
}
/** Deal rates (pack + extra rate, or per code). */
function dealRates(c: Check) {
  const softwareMonthly = c.money("softwareMonthly", "Software, per month", { required: true });
  const codeMode = c.oneOf("codeMode", "QR codes", ["pack", "per_code"] as const);
  let packSize: number | null | undefined = null, packPrice: number | null | undefined = null, extraCodeRate: number | null | undefined = null, perCodeRate: number | null | undefined = null;
  if (codeMode === "pack") {
    packSize = c.int("packSize", "Pack size", { required: true, min: 1 });
    packPrice = c.money("packPrice", "Pack price", { required: true });
    extraCodeRate = c.money("extraCodeRate", "Extra code rate", { required: true, decimals: 4 });
  } else if (codeMode === "per_code") {
    perCodeRate = c.money("perCodeRate", "Rate per code", { required: true, decimals: 4 });
  }
  return { softwareMonthly, codeMode, packSize, packPrice, extraCodeRate, perCodeRate };
}
async function insertDeal(tx: Tx, req: Request, companyId: number, from: string, d: ReturnType<typeof dealRates>, reason: string | null | undefined) {
  const r = await one(tx, sql`insert into pkg_deals (company_id, effective_from, software_monthly, code_mode, pack_size, pack_price, extra_code_rate, per_code_rate, reason, created_by_user_id)
    values (${companyId}, ${from}, ${d.softwareMonthly}, ${d.codeMode}, ${d.packSize}, ${d.packPrice}, ${d.extraCodeRate}, ${d.perCodeRate}, ${reason ?? null}, ${req.user!.id}) returning id`);
  return r!.id as number;
}
const dealText = (d: ReturnType<typeof dealRates>) =>
  `software ${rs(d.softwareMonthly)}/month, ` + (d.codeMode === "pack" ? `pack ${Number(d.packSize).toLocaleString("en-IN")} codes = ${rs(d.packPrice)}/month + ${rs(d.extraCodeRate)} per extra code` : `${rs(d.perCodeRate)} per code`);

// ============================================================================================
// Requests
// ============================================================================================

/** 1. Sign-up: the new company's Admin asks for a package (right after the old POST /auth/register). */
// Security fix H4: sign-up is always pending, so the person's sign-in is already off here; they are known from the
// signed sign-up cookie set by POST /auth/register (or, as before, from their sign-in).
router.post("/pkg/my/request", handle(async (req, res) => {
  const u = req.user ?? (await signupUser(req));
  if (!u) throw new HttpError(401, "Please sign up again: this page was open too long.");
  if (u.role !== "admin" || !u.companyId) throw new HttpError(403, "Only the company Admin who signed up can ask for a package");
  const c = new Check(req.body);
  const templateId = c.int("templateId", "Package", { required: true, min: 1 });
  // Sign-up details the old register does not store (owner 15/12/2026). All optional.
  if (typeof req.body?.gstin === "string") req.body.gstin = req.body.gstin.trim().toUpperCase();
  const fullName = c.text("fullName", "Full name", { max: 100 });
  const gstin = c.text("gstin", "GSTIN", { max: 15, pattern: /^[0-9A-Z]{15}$/, hint: "must be 15 letters and digits" });
  const address = c.text("address", "Company address", { max: 500 });
  const website = c.text("website", "Website", { max: 200 });
  bad(c);
  const out = await db.transaction(async (tx) => {
    const co = await company(tx, u.companyId!);
    const ageHours = (Date.now() - new Date(co.created_at).getTime()) / 3600000;
    if (!(ageHours >= 0 && ageHours <= 24)) throw new HttpError(409, "A package can only be asked for at sign-up. Please contact ARIONTRA.");
    // Since sign-up is always pending, the row may already be there (pending, no package chosen yet).
    const existing = await pkgRow(tx, u.companyId!);
    if (existing && !(existing.status === "pending" && existing.requested_template_id == null)) throw new HttpError(409, "This company has already asked for a package");
    const t = await template(tx, templateId);
    if (!t.is_active || !t.show_on_signup) throw new HttpError(400, "This package cannot be chosen at sign-up");
    if (existing) await tx.execute(sql`update pkg_company_packages set requested_template_id = ${t.id}, requested_at = now(), updated_at = now() where company_id = ${u.companyId}`);
    else await tx.execute(sql`insert into pkg_company_packages (company_id, requested_template_id, status) values (${u.companyId}, ${t.id}, 'pending')`);
    // Fill only what is empty or wrong: the old register puts the website into "address" and leaves GSTIN empty.
    const addrIsPlaceholder = !co.address || co.address === website || /^https?:\/\//i.test(String(co.address)) || co.address === co.company_url;
    const fixes: Record<string, string> = {};
    if (gstin && !co.gstin) fixes.gstin = gstin;
    if (address && addrIsPlaceholder) fixes.address = address;
    // QC 17/12/2026 (owner approved): companies.company_url is the VERIFY domain (verify.company.com), so a normal
    // website from sign-up no longer goes there ("Verify domain added" was ticked for a plain website). The website is
    // kept in the request's history entry (shown on the review page). Was: if (website && !co.company_url) fixes.company_url = website;
    if (website && !co.company_url && /^verify\./i.test(website.replace(/^https?:\/\//i, ""))) fixes.company_url = website.replace(/^https?:\/\//i, "").toLowerCase();
    for (const [col, v] of Object.entries(fixes)) await tx.execute(sql`update companies set ${sql.raw(`"${col}"`)} = ${v} where id = ${u.companyId}`);
    if (fullName) await tx.execute(sql`insert into pkg_signups (company_id, user_id, full_name) values (${u.companyId}, ${u.id}, ${fullName}) on conflict (company_id) do nothing`);
    await history(tx, req, { companyId: u.companyId, area: "request", action: `${fullName || u.username} asked for ${t.name}`, after: { requested: t.name, fullName, website, ...fixes }, by: u });
    await applyPackage(tx, u.companyId!, { id: u.id, username: u.username }); // Phase 4: sign-in off until approved
    const sms = (await tx.execute(sql`select email from users where role = 'super_master' and is_active and email <> ''`)).rows as Row[];
    return { status: "pending", requested: t.name, company: co.name, person: fullName || u.username, superMasters: sms.map((x) => String(x.email)) };
  });
  // Phase 5: tell the Super Master (after the save; never undoes it).
  for (const to of out.superMasters) sendPkgMail(newRequestMail({ companyId: u.companyId!, to, company: out.company, person: out.person, pkg: out.requested }));
  res.clearCookie(SIGNUP_COOKIE);
  res.status(201).json({ status: out.status, requested: out.requested });
}));

/** 2. Approve a request. */
router.post("/pkg/requests/:id/approve", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const templateId = c.int("templateId", "Package", { required: true, min: 1 });
  const modules = c.modules();
  const limits = c.limits();
  const { from, to } = validity(c);
  const reason = c.reason(false);
  let deal: ReturnType<typeof dealRates> | null = null;
  if (req.body?.deal) { const dc = new Check(req.body.deal); deal = dealRates(dc); c.errors.push(...dc.errors); }
  bad(c);
  const result = await db.transaction(async (tx) => {
    const co = await company(tx, companyId);
    const p = await pkgRow(tx, companyId);
    if (!p || p.status !== "pending") throw new HttpError(409, "This company is not waiting for approval");
    const t = await template(tx, templateId);
    const changes = packageChanges({ name: t.name, modules: t.modules ?? [], limits: t.limits ?? {} }, { name: t.name, modules: modules!, limits: limits! });
    if (changes.length && !reason) throw new HttpError(400, "Write why the package differs from " + t.name);
    await tx.execute(sql`update pkg_company_packages set status = 'active', template_id = ${t.id},
      modules = ${json(modules)}::jsonb, limits = ${json(limits)}::jsonb, template_modules = ${json(t.modules)}::jsonb, template_limits = ${json(t.limits)}::jsonb,
      valid_from = ${from}, valid_to = ${to}, reject_reason = null, decided_at = now(), decided_by_user_id = ${req.user!.id}, updated_at = now()
      where company_id = ${companyId}`);
    await history(tx, req, {
      companyId, area: "request",
      action: `Approved on ${t.name}${changes.length ? ` + ${changes.length} change${changes.length > 1 ? "s" : ""}` : ""}, valid ${dmy(from)} – ${dmy(to)}`,
      before: { status: "pending" }, after: { package: t.name, modules, limits, validFrom: from, validTo: to, changes }, reason,
    });
    if (deal) {
      // Rates never start in the past (past months never change): from the start date or today, whichever is later.
      const dealFrom = from > todayIST() ? from : todayIST();
      await insertDeal(tx, req, companyId, dealFrom, deal, "Set on approval");
      await history(tx, req, { companyId, area: "billing", action: `Deal set from ${dmy(dealFrom)}: ${dealText(deal)}`, after: deal });
    }
    await applyPackage(tx, companyId, { id: req.user!.id, username: req.user!.username }); // Phase 4: sign-in on, old plan
    const admin = await firstAdmin(tx, companyId);
    return { co, t, admin };
  });
  if (result.admin?.email) {
    sendPkgMail(approvedMail({ companyId, to: result.admin.email, name: result.admin.username, company: result.co.name, pkg: result.t.name, from, to2: to, login: result.admin.email }));
  }
  res.json({ status: "active", emailTo: result.admin?.email ?? null });
}));

/** 3. Reject a request. */
router.post("/pkg/requests/:id/reject", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const reason = c.reason(true);
  bad(c);
  const result = await db.transaction(async (tx) => {
    const co = await company(tx, companyId);
    const p = await pkgRow(tx, companyId);
    if (!p || p.status !== "pending") throw new HttpError(409, "This company is not waiting for approval");
    await tx.execute(sql`update pkg_company_packages set status = 'rejected', reject_reason = ${reason}, decided_at = now(), decided_by_user_id = ${req.user!.id}, updated_at = now() where company_id = ${companyId}`);
    await history(tx, req, { companyId, area: "request", action: "Request not approved", before: { status: "pending" }, after: { status: "rejected" }, reason });
    await applyPackage(tx, companyId, { id: req.user!.id, username: req.user!.username });
    return { co, admin: await firstAdmin(tx, companyId) };
  });
  if (result.admin?.email) sendPkgMail(rejectedMail({ companyId, to: result.admin.email, name: result.admin.username, company: result.co.name, reason: reason! }));
  res.json({ status: "rejected", emailTo: result.admin?.email ?? null });
}));

// ============================================================================================
// Package & limits
// ============================================================================================

/** 4. Give a Legacy company its first package. */
router.post("/pkg/companies/:id/package", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const templateId = c.int("templateId", "Package", { required: true, min: 1 });
  const modules = c.modules();
  const limits = c.limits();
  const { from, to } = validity(c);
  const reason = c.reason(true);
  bad(c);
  await db.transaction(async (tx) => {
    await company(tx, companyId);
    if (await pkgRow(tx, companyId)) throw new HttpError(409, "This company already has a package or a request");
    const t = await template(tx, templateId);
    await tx.execute(sql`insert into pkg_company_packages (company_id, template_id, status, modules, limits, template_modules, template_limits, valid_from, valid_to, decided_at, decided_by_user_id)
      values (${companyId}, ${t.id}, 'active', ${json(modules)}::jsonb, ${json(limits)}::jsonb, ${json(t.modules)}::jsonb, ${json(t.limits)}::jsonb, ${from}, ${to}, now(), ${req.user!.id})`);
    const changes = packageChanges({ name: t.name, modules: t.modules ?? [], limits: t.limits ?? {} }, { name: t.name, modules: modules!, limits: limits! });
    await history(tx, req, { companyId, area: "package", action: `Legacy company given ${t.name}${changes.length ? ` + ${changes.length} change${changes.length > 1 ? "s" : ""}` : ""}, valid ${dmy(from)} – ${dmy(to)}`, before: { status: "legacy" }, after: { package: t.name, modules, limits, validFrom: from, validTo: to, changes }, reason });
    await applyPackage(tx, companyId, { id: req.user!.id, username: req.user!.username });
  });
  res.status(201).json({ status: "active" });
}));

/** 5. Change package / modules / limits. */
router.put("/pkg/companies/:id/package", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const templateId = c.int("templateId", "Package", { required: true, min: 1 });
  const modules = c.modules();
  const limits = c.limits();
  const reason = c.reason(true);
  bad(c);
  const changes = await db.transaction(async (tx) => {
    const p = await requireApproved(tx, companyId);
    sameVersion(req.body, p);
    const oldT = p.template_id ? await one(tx, sql`select id, name from pkg_templates where id = ${p.template_id}`) : undefined;
    const t = await template(tx, templateId, { allowInactiveId: p.template_id });
    const changed = packageChanges({ name: oldT?.name, modules: p.modules ?? [], limits: p.limits ?? {} }, { name: t.name, modules: modules!, limits: limits! });
    if (!changed.length) throw new HttpError(400, "Nothing changed");
    const newPackage = t.id !== p.template_id;
    await tx.execute(sql`update pkg_company_packages set template_id = ${t.id}, modules = ${json(modules)}::jsonb, limits = ${json(limits)}::jsonb,
      template_modules = ${newPackage ? json(t.modules) : json(p.template_modules)}::jsonb, template_limits = ${newPackage ? json(t.limits) : json(p.template_limits)}::jsonb,
      updated_at = now() where company_id = ${companyId}`);
    await history(tx, req, { companyId, area: "package", action: changed.join(", "), before: { package: oldT?.name ?? null, modules: p.modules, limits: p.limits }, after: { package: t.name, modules, limits }, reason });
    await applyPackage(tx, companyId, { id: req.user!.id, username: req.user!.username });
    return changed;
  });
  res.json({ saved: true, changes });
}));

/** 6. Renew: a new end date. */
router.post("/pkg/companies/:id/renew", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const validTo = c.date("validTo", "New end date", { required: true, notBefore: todayIST() });
  const note = c.text("note", "Payment note", { max: 200 });
  bad(c);
  await db.transaction(async (tx) => {
    const p = await requireApproved(tx, companyId);
    if (p.valid_to && validTo! <= String(p.valid_to)) throw new HttpError(400, `The new end date must be after ${dmy(p.valid_to)}`);
    await tx.execute(sql`update pkg_company_packages set valid_to = ${validTo}, updated_at = now() where company_id = ${companyId}`);
    await history(tx, req, { companyId, area: "package", action: `Renewed: valid till ${dmy(p.valid_to)} → ${dmy(validTo)}`, before: { validTo: p.valid_to }, after: { validTo }, reason: note ? `Payment note: ${note}` : null });
    await applyPackage(tx, companyId, { id: req.user!.id, username: req.user!.username });
  });
  res.json({ validTo });
}));

/** 7 / 8. Stop or start code generation (Phase 4 makes the old server act on it). */
for (const stop of [true, false]) {
  router.post(`/pkg/companies/:id/codes/${stop ? "stop" : "start"}`, superMaster, handle(async (req, res) => {
    const companyId = idParam(req.params.id, "company id");
    const c = new Check(req.body);
    const reason = c.reason(true);
    bad(c);
    await db.transaction(async (tx) => {
      const p = await requireApproved(tx, companyId);
      if (!!p.codes_stopped === stop) throw new HttpError(409, stop ? "Code generation is already stopped" : "Code generation is already on");
      await tx.execute(sql`update pkg_company_packages set codes_stopped = ${stop}, codes_stopped_reason = ${stop ? reason : null}, updated_at = now() where company_id = ${companyId}`);
      await history(tx, req, { companyId, area: "package", action: stop ? "Code generation stopped" : "Code generation started again", before: { codesStopped: !stop }, after: { codesStopped: stop }, reason });
      await applyPackage(tx, companyId, { id: req.user!.id, username: req.user!.username });
    });
    res.json({ codesStopped: stop });
  }));
}

// ============================================================================================
// Company details (old companies table, same columns as the old Companies page) and contract
// ============================================================================================

const DETAIL_FIELDS: [string, string, string, { required?: boolean; max?: number; pattern?: RegExp; hint?: string }][] = [
  ["name", "name", "Company name", { required: true, max: 200 }],
  ["email", "email", "Email", { required: true, max: 200, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, hint: "is not a valid email" }],
  ["address", "address", "Address", { max: 500 }],
  ["gstin", "gstin", "GSTIN", { max: 15, pattern: /^[0-9A-Z]{15}$/, hint: "must be 15 letters and digits" }],
  ["pan", "pan", "PAN", { max: 10, pattern: /^[A-Z]{5}[0-9]{4}[A-Z]$/, hint: "must look like AABCS1234F" }],
  ["cin", "cin", "CIN", { max: 21 }],
  ["msmeRegistrationNo", "msme_registration_no", "MSME registration", { max: 50 }],
  ["fssaiLicenseNo", "fssai_license_no", "FSSAI licence", { max: 50 }],
  ["drugLicenseNo", "drug_license_no", "Drug licence", { max: 100 }],
  ["iecCode", "iec_code", "IEC code", { max: 20 }],
  ["companyPrefix", "company_prefix", "GS1 company prefix", { max: 10, pattern: /^\d{7,10}$/, hint: "must be 7 to 10 digits" }],
  ["companyUrl", "company_url", "Verify domain", { max: 200 }],
];

/** 9. Company details: only the fields sent are changed. */
router.put("/pkg/companies/:id/details", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const set: [string, string, string | null][] = [];
  for (const [key, col, label, o] of DETAIL_FIELDS) {
    if (!c.has(key)) continue;
    const raw = req.body[key];
    if ((key === "gstin" || key === "pan") && typeof raw === "string") req.body[key] = raw.toUpperCase();
    const v = c.text(key, label, o);
    if (o.required && !v) continue; // error already recorded
    set.push([key, col, v ?? null]);
  }
  if (!set.length && c.ok) c.errors.push("Nothing to save");
  bad(c);
  const changed = await db.transaction(async (tx) => {
    const co = await company(tx, companyId);
    const diff = set.filter(([, col, v]) => (co[col] ?? null) !== v);
    if (!diff.length) throw new HttpError(400, "Nothing changed");
    // Address is NOT NULL in the old table: an empty address is saved as "".
    for (const [, col, v] of diff) await tx.execute(sql`update companies set ${sql.raw(`"${col}"`)} = ${col === "address" ? v ?? "" : v} where id = ${companyId}`);
    await history(tx, req, {
      companyId, area: "details", action: `Company details: ${diff.map(([k]) => DETAIL_FIELDS.find((f) => f[0] === k)![2]).join(", ")} changed`,
      before: Object.fromEntries(diff.map(([k, col]) => [k, co[col] ?? null])), after: Object.fromEntries(diff.map(([k, , v]) => [k, v])),
    });
    return diff.map(([k]) => k);
  });
  res.json({ saved: true, changed });
}));

/** 10. Contract terms (pkg_contracts). */
router.put("/pkg/companies/:id/contract", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const gs1 = c.oneOf("gs1Consulting", "GS1 consulting", ["none", "basic", "full"] as const, false);
  const years = c.int("dataRetentionYears", "Data retention", { min: 1, max: 50 });
  const hosting = c.oneOf("hosting", "Hosting", ["shared", "dedicated"] as const, false);
  bad(c);
  await db.transaction(async (tx) => {
    await company(tx, companyId);
    const before = await one(tx, sql`select gs1_consulting, data_retention_years, hosting from pkg_contracts where company_id = ${companyId} for update`);
    await tx.execute(sql`insert into pkg_contracts (company_id, gs1_consulting, data_retention_years, hosting, updated_by_user_id)
      values (${companyId}, ${gs1}, ${years}, ${hosting}, ${req.user!.id})
      on conflict (company_id) do update set gs1_consulting = excluded.gs1_consulting, data_retention_years = excluded.data_retention_years,
        hosting = excluded.hosting, updated_by_user_id = excluded.updated_by_user_id, updated_at = now()`);
    await history(tx, req, { companyId, area: "details", action: "Contract terms saved", before: before ?? null, after: { gs1_consulting: gs1, data_retention_years: years, hosting } });
  });
  res.json({ saved: true });
}));

// ============================================================================================
// Billing: deal, extras, payments, adjustments
// ============================================================================================

/** 11. New deal (rates from a date; past months never change). */
router.post("/pkg/companies/:id/deals", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const d = dealRates(c);
  const from = c.date("effectiveFrom", "New rates start", { required: true, notBefore: todayIST() });
  const reason = c.reason(true);
  bad(c);
  await db.transaction(async (tx) => {
    await requireApproved(tx, companyId);
    const id = await insertDeal(tx, req, companyId, from!, d, reason);
    await history(tx, req, { companyId, area: "billing", action: `Deal from ${dmy(from)}: ${dealText(d)}`, after: { id, ...d, effectiveFrom: from }, reason });
  });
  res.status(201).json({ saved: true });
}));

/** 12. Recurring extra (hosting, service). */
router.post("/pkg/companies/:id/extras", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const label = c.text("label", "Name", { required: true, max: 100 });
  const amount = c.money("amount", "Amount", { required: true });
  const frequency = c.oneOf("frequency", "How often", ["monthly", "yearly"] as const);
  const startDate = c.date("startDate", "Start date", { required: true });
  const note = c.text("note", "Note", { max: 300 });
  bad(c);
  await db.transaction(async (tx) => {
    await requireApproved(tx, companyId);
    const r = await one(tx, sql`insert into pkg_extras (company_id, label, amount, frequency, start_date, note, created_by_user_id)
      values (${companyId}, ${label}, ${amount}, ${frequency}, ${startDate}, ${note}, ${req.user!.id}) returning id`);
    await history(tx, req, { companyId, area: "billing", action: `${label} added: ${rs(amount)} ${frequency} from ${dmy(startDate)}`, after: { id: r!.id, label, amount, frequency, startDate } });
  });
  res.status(201).json({ saved: true });
}));

/** 13. End a recurring extra. */
router.post("/pkg/companies/:id/extras/:eid/end", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const eid = idParam(req.params.eid, "extra id");
  const c = new Check(req.body);
  const endDate = c.date("endDate", "End date", { required: true });
  bad(c);
  await db.transaction(async (tx) => {
    await requireApproved(tx, companyId);
    const e = await one(tx, sql`select * from pkg_extras where id = ${eid} and company_id = ${companyId} for update`);
    if (!e) throw new HttpError(404, "Extra not found");
    if (e.end_date) throw new HttpError(409, "This extra has already ended");
    if (endDate! < String(e.start_date)) throw new HttpError(400, "The end date cannot be before the start date");
    await tx.execute(sql`update pkg_extras set end_date = ${endDate} where id = ${eid}`);
    await history(tx, req, { companyId, area: "billing", action: `${e.label} ends on ${dmy(endDate)}`, before: { endDate: null }, after: { endDate } });
  });
  res.json({ saved: true });
}));

/** 14. Payment received. */
router.post("/pkg/companies/:id/payments", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const receivedOn = c.date("receivedOn", "Date received", { required: true });
  if (receivedOn && receivedOn > todayIST()) c.errors.push("Date received cannot be in the future");
  const amount = c.money("amount", "Amount", { required: true });
  if (amount === 0) c.errors.push("Amount must be more than 0");
  const mode = c.oneOf("mode", "Mode", ["upi", "neft_rtgs", "cheque", "cash"] as const);
  const reference = c.text("reference", "UTR / cheque no.", { max: 100 });
  const note = c.text("note", "Note", { max: 300 });
  bad(c);
  await db.transaction(async (tx) => {
    await requireApproved(tx, companyId);
    const r = await one(tx, sql`insert into pkg_payments (company_id, received_on, amount, mode, reference, note, created_by_user_id)
      values (${companyId}, ${receivedOn}, ${amount}, ${mode}, ${reference}, ${note}, ${req.user!.id}) returning id`);
    await history(tx, req, { companyId, area: "billing", action: `Payment recorded · ${rs(amount)}`, after: { id: r!.id, receivedOn, amount, mode, reference } });
  });
  res.status(201).json({ saved: true });
}));

/** 15. Adjustment on this month's statement (+ extra charge, − discount, before GST). */
router.post("/pkg/companies/:id/adjustments", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const amount = c.money("amount", "Amount", { required: true, allowNegative: true });
  if (amount === 0) c.errors.push("Amount cannot be 0");
  const reason = c.reason(true);
  bad(c);
  const month = monthStartIST();
  await db.transaction(async (tx) => {
    await requireApproved(tx, companyId);
    const st = await one(tx, sql`select status from pkg_statements where company_id = ${companyId} and month = ${month}`);
    if (st?.status === "final") throw new HttpError(409, "This month's statement is already final");
    const r = await one(tx, sql`insert into pkg_adjustments (company_id, month, amount, reason, created_by_user_id) values (${companyId}, ${month}, ${amount}, ${reason}, ${req.user!.id}) returning id`);
    await history(tx, req, { companyId, area: "billing", action: `${amount! < 0 ? "Discount" : "Extra charge"} ${rs(Math.abs(amount!))} on ${month.slice(0, 7)}`, after: { id: r!.id, amount, month }, reason });
  });
  res.status(201).json({ saved: true, month: month.slice(0, 7) });
}));

// ============================================================================================
// Machines, station keys, mobile devices
// ============================================================================================

/** 24. The company's locations (plant picker). */
router.get("/pkg/companies/:id/locations", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  await company(db, companyId);
  res.json(await all(db, sql`select id, location_name as name, city, location_type as type from locations where company_id = ${companyId} order by location_name`));
}));

async function plantOf(tx: Tx, companyId: number, locationId: number | null | undefined) {
  if (!locationId) return null;
  const l = await one(tx, sql`select id, location_name from locations where id = ${locationId} and company_id = ${companyId}`);
  if (!l) throw new HttpError(400, "That plant does not belong to this company");
  return l;
}

/** 16. Add machine. */
router.post("/pkg/companies/:id/machines", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const c = new Check(req.body);
  const name = c.text("name", "Name", { required: true, max: 100 });
  const type = c.oneOf("type", "Type", ["print", "aggregation"] as const);
  const locationId = c.int("locationId", "Plant", { min: 1 });
  const serialNo = c.text("serialNo", "Serial no.", { max: 100 });
  const installedOn = c.date("installedOn", "Installed on", { required: true });
  const machinePrice = c.money("machinePrice", "Machine price");
  const stationMonthly = c.money("stationMonthly", "Station software, per month");
  const amcAmount = c.money("amcAmount", "AMC amount");
  const amcFirstDue = c.date("amcFirstDue", "First AMC due on");
  if (amcAmount !== null && amcAmount !== undefined && !amcFirstDue) c.errors.push("First AMC due on is required when AMC is taken");
  bad(c);
  const id = await db.transaction(async (tx) => {
    await requireApproved(tx, companyId);
    await plantOf(tx, companyId, locationId);
    const r = await one(tx, sql`insert into pkg_machines (company_id, name, type, serial_no, location_id, installed_on, machine_price, station_monthly, amc_amount, amc_first_due, created_by_user_id)
      values (${companyId}, ${name}, ${type}, ${serialNo}, ${locationId}, ${installedOn}, ${machinePrice}, ${stationMonthly}, ${amcAmount}, ${amcAmount === null || amcAmount === undefined ? null : amcFirstDue}, ${req.user!.id}) returning id`);
    await history(tx, req, { companyId, area: "machines", action: `Machine added: ${name}`, after: { id: r!.id, name, type, serialNo, locationId, installedOn, machinePrice, stationMonthly, amcAmount, amcFirstDue } });
    return r!.id as number;
  });
  res.status(201).json({ id });
}));

/** 17. Edit machine (type, installed on and machine price are locked) or remove it. */
router.put("/pkg/companies/:id/machines/:mid", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const mid = idParam(req.params.mid, "machine id");
  const c = new Check(req.body);
  for (const locked of ["type", "installedOn", "machinePrice"]) if (c.has(locked)) c.errors.push(`${locked === "type" ? "Type" : locked === "installedOn" ? "Installed on" : "Machine price"} cannot be changed`);
  const remove = c.bool("remove", "Remove");
  const name = c.has("name") ? c.text("name", "Name", { required: true, max: 100 }) : undefined;
  const locationId = c.has("locationId") ? c.int("locationId", "Plant", { min: 1 }) : undefined;
  const serialNo = c.has("serialNo") ? c.text("serialNo", "Serial no.", { max: 100 }) : undefined;
  const stationMonthly = c.has("stationMonthly") ? c.money("stationMonthly", "Station software, per month") : undefined;
  const amcAmount = c.has("amcAmount") ? c.money("amcAmount", "AMC amount") : undefined;
  const amcDue = c.has("amcFirstDue") ? c.date("amcFirstDue", "Next AMC due on") : undefined;
  bad(c);
  await db.transaction(async (tx) => {
    await requireApproved(tx, companyId);
    const m = await one(tx, sql`select * from pkg_machines where id = ${mid} and company_id = ${companyId} for update`);
    if (!m) throw new HttpError(404, "Machine not found");
    if (m.status !== "active") throw new HttpError(409, "This machine was removed");
    if (remove) {
      await tx.execute(sql`update pkg_machines set status = 'removed', removed_on = ${todayIST()}, updated_at = now() where id = ${mid}`);
      await tx.execute(sql`update pkg_station_keys set revoked_at = now(), revoked_by_user_id = ${req.user!.id} where machine_id = ${mid} and revoked_at is null`);
      await history(tx, req, { companyId, area: "machines", action: `Machine removed: ${m.name} (its station key stopped)`, before: { status: "active" }, after: { status: "removed" }, reason: c.text("reason", "Reason", { max: 500 }) ?? null });
      return;
    }
    if (locationId !== undefined) await plantOf(tx, companyId, locationId);
    const next = {
      name: name ?? m.name, location_id: locationId !== undefined ? locationId : m.location_id, serial_no: serialNo !== undefined ? serialNo : m.serial_no,
      station_monthly: stationMonthly !== undefined ? stationMonthly : m.station_monthly, amc_amount: amcAmount !== undefined ? amcAmount : m.amc_amount,
      amc_first_due: amcDue !== undefined ? amcDue : m.amc_first_due,
    };
    if (next.amc_amount !== null && next.amc_amount !== undefined && !next.amc_first_due) throw new HttpError(400, "Next AMC due on is required when AMC is taken");
    if (next.amc_amount === null) next.amc_first_due = null;
    const NUM = new Set(["station_monthly", "amc_amount", "location_id"]);
    const norm = (k: string, v: unknown) => (v === null || v === undefined ? null : NUM.has(k) ? Number(v) : String(v));
    const changed = Object.keys(next).filter((k) => norm(k, m[k]) !== norm(k, (next as Row)[k]));
    const before = Object.fromEntries(changed.map((k) => [k, norm(k, m[k])]));
    const after = Object.fromEntries(changed.map((k) => [k, norm(k, (next as Row)[k])]));
    if (!changed.length) throw new HttpError(400, "Nothing changed");
    await tx.execute(sql`update pkg_machines set name = ${next.name}, location_id = ${next.location_id}, serial_no = ${next.serial_no}, station_monthly = ${next.station_monthly},
      amc_amount = ${next.amc_amount}, amc_first_due = ${next.amc_first_due}, updated_at = now() where id = ${mid}`);
    await history(tx, req, { companyId, area: "machines", action: `Machine ${m.name} changed: ${changed.map((k) => k.replace(/_/g, " ")).join(", ")}`, before, after });
  });
  res.json({ saved: true });
}));

/** 18. Make a new station key. Shown ONCE in this answer; only its hash is stored. Older keys of the machine stop. */
router.post("/pkg/companies/:id/machines/:mid/keys", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const mid = idParam(req.params.mid, "machine id");
  const key = `stk_${crypto.randomBytes(24).toString("base64url")}`;
  const hash = crypto.createHash("sha256").update(key).digest("hex");
  const prefix = key.slice(0, 8);
  await db.transaction(async (tx) => {
    await requireApproved(tx, companyId);
    const m = await one(tx, sql`select id, name, status from pkg_machines where id = ${mid} and company_id = ${companyId} for update`);
    if (!m) throw new HttpError(404, "Machine not found");
    if (m.status !== "active") throw new HttpError(409, "This machine was removed");
    const old = await all(tx, sql`update pkg_station_keys set revoked_at = now(), revoked_by_user_id = ${req.user!.id} where machine_id = ${mid} and revoked_at is null returning key_prefix`);
    await tx.execute(sql`insert into pkg_station_keys (company_id, machine_id, key_prefix, key_hash, created_by_user_id) values (${companyId}, ${mid}, ${prefix}, ${hash}, ${req.user!.id})`);
    await history(tx, req, { companyId, area: "machines", action: `New station key for ${m.name} (starts ${prefix})${old.length ? `; old key ${old.map((o) => o.key_prefix).join(", ")} stopped` : ""}` });
  });
  res.status(201).json({ key, prefix, note: "Copy this key now. It is not shown again." });
}));

/** Optional reason sent with a revoke. */
const c_reason = (req: Request) => (typeof req.body?.reason === "string" && req.body.reason.trim() ? req.body.reason.trim().slice(0, 500) : null);

/** 19. Revoke a station key. */
router.post("/pkg/companies/:id/keys/:kid/revoke", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const kid = idParam(req.params.kid, "key id");
  await db.transaction(async (tx) => {
    await company(tx, companyId);
    const k = await one(tx, sql`select k.id, k.key_prefix, k.revoked_at, m.name from pkg_station_keys k join pkg_machines m on m.id = k.machine_id where k.id = ${kid} and k.company_id = ${companyId} for update of k`);
    if (!k) throw new HttpError(404, "Key not found");
    if (k.revoked_at) throw new HttpError(409, "This key is already revoked");
    await tx.execute(sql`update pkg_station_keys set revoked_at = now(), revoked_by_user_id = ${req.user!.id} where id = ${kid}`);
    await history(tx, req, { companyId, area: "machines", action: `Station key ${k.key_prefix} of ${k.name} revoked`, reason: c_reason(req) });
  });
  res.json({ revoked: true });
}));

/** 20. Remove (revoke) a mobile device. */
router.post("/pkg/companies/:id/devices/:did/revoke", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const did = idParam(req.params.did, "device id");
  await db.transaction(async (tx) => {
    await company(tx, companyId);
    const d = await one(tx, sql`select id, name, revoked_at from pkg_mobile_devices where id = ${did} and company_id = ${companyId} for update`);
    if (!d) throw new HttpError(404, "Device not found");
    if (d.revoked_at) throw new HttpError(409, "This device is already removed");
    await tx.execute(sql`update pkg_mobile_devices set revoked_at = now(), revoked_by_user_id = ${req.user!.id} where id = ${did}`);
    await history(tx, req, { companyId, area: "machines", action: `Mobile device removed: ${d.name}`, reason: c_reason(req) });
  });
  res.json({ revoked: true });
}));

// ============================================================================================
// Package templates
// ============================================================================================

function templateInput(c: Check) {
  return {
    name: c.text("name", "Name", { required: true, max: 40 }),
    signupName: c.text("signupName", "Sign-up name", { max: 40 }),
    showOnSignup: c.bool("showOnSignup", "On the sign-up page", true),
    mostChosen: c.bool("mostChosen", "Most chosen tag", true),
    modules: c.modules(),
    limits: c.limits(),
    reason: c.reason(true),
  };
}
async function clearMostChosen(tx: Tx, except: number | null) {
  return all(tx, sql`update pkg_templates set most_chosen = false, updated_at = now() where most_chosen = true ${except ? sql`and id <> ${except}` : sql``} returning id, name`);
}

/** 21. New package template. */
router.post("/pkg/templates", superMaster, handle(async (req, res) => {
  const c = new Check(req.body);
  const t = templateInput(c);
  bad(c);
  const id = await db.transaction(async (tx) => {
    if (await one(tx, sql`select 1 from pkg_templates where lower(name) = lower(${t.name})`)) throw new HttpError(409, "A package with this name already exists");
    let key = t.name!.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "package";
    for (let i = 2; await one(tx, sql`select 1 from pkg_templates where key = ${key}`); i++) key = `${key.replace(/_\d+$/, "")}_${i}`;
    const moved = t.mostChosen ? await clearMostChosen(tx, null) : [];
    const order = await one(tx, sql`select coalesce(max(sort_order), 0) + 1 as n from pkg_templates`);
    const r = await one(tx, sql`insert into pkg_templates (key, name, signup_name, show_on_signup, most_chosen, sort_order, modules, limits, updated_by_user_id)
      values (${key}, ${t.name}, ${t.signupName ?? t.name}, ${t.showOnSignup}, ${t.mostChosen}, ${order!.n}, ${json(t.modules)}::jsonb, ${json(t.limits)}::jsonb, ${req.user!.id}) returning id`);
    await history(tx, req, { templateId: r!.id, area: "template", action: `New package ${t.name}${moved.length ? ` (Most chosen moved from ${moved[0]!.name})` : ""}`, after: { name: t.name, modules: t.modules, limits: t.limits, showOnSignup: t.showOnSignup, mostChosen: t.mostChosen }, reason: t.reason });
    return r!.id as number;
  });
  res.status(201).json({ id });
}));

/** 22. Edit a package template. Companies already approved keep their own copy. */
router.put("/pkg/templates/:id", superMaster, handle(async (req, res) => {
  const id = idParam(req.params.id, "package id");
  const c = new Check(req.body);
  const t = templateInput(c);
  const isActive = c.has("isActive") ? c.bool("isActive", "In use") : undefined;
  bad(c);
  const changes = await db.transaction(async (tx) => {
    const old = await one(tx, sql`select * from pkg_templates where id = ${id} for update`);
    if (!old) throw new HttpError(404, "Package not found");
    sameVersion(req.body, old);
    if (t.name!.toLowerCase() !== String(old.name).toLowerCase() && await one(tx, sql`select 1 from pkg_templates where lower(name) = lower(${t.name}) and id <> ${id}`)) throw new HttpError(409, "A package with this name already exists");
    const changed = packageChanges({ modules: old.modules ?? [], limits: old.limits ?? {} }, { modules: t.modules!, limits: t.limits! });
    if (old.name !== t.name) changed.unshift(`Name ${old.name} → ${t.name}`);
    if (old.show_on_signup !== t.showOnSignup) changed.push(`Sign-up page ${old.show_on_signup ? "shown" : "hidden"} → ${t.showOnSignup ? "shown" : "hidden"}`);
    if (old.most_chosen !== t.mostChosen) changed.push(`Most chosen ${old.most_chosen ? "on" : "off"} → ${t.mostChosen ? "on" : "off"}`);
    if (isActive !== undefined && old.is_active !== isActive) changed.push(isActive ? "In use again" : "Not in use");
    // The sign-up name follows the package name unless it was set on its own.
    const signupName = t.signupName ?? (!old.signup_name || old.signup_name === old.name ? t.name : old.signup_name);
    if ((old.signup_name ?? null) !== signupName && old.name === t.name) changed.push("Sign-up name changed");
    if (!changed.length) throw new HttpError(400, "Nothing changed");
    const moved = t.mostChosen && !old.most_chosen ? await clearMostChosen(tx, id) : [];
    await tx.execute(sql`update pkg_templates set name = ${t.name}, signup_name = ${signupName}, show_on_signup = ${t.showOnSignup}, most_chosen = ${t.mostChosen},
      modules = ${json(t.modules)}::jsonb, limits = ${json(t.limits)}::jsonb, is_active = ${isActive ?? old.is_active}, updated_at = now(), updated_by_user_id = ${req.user!.id} where id = ${id}`);
    await history(tx, req, {
      templateId: id, area: "template", action: changed.join(", ") + (moved.length ? ` (Most chosen moved from ${moved[0]!.name})` : ""),
      before: { name: old.name, modules: old.modules, limits: old.limits, showOnSignup: old.show_on_signup, mostChosen: old.most_chosen },
      after: { name: t.name, modules: t.modules, limits: t.limits, showOnSignup: t.showOnSignup, mostChosen: t.mostChosen }, reason: t.reason,
    });
    return changed;
  });
  res.json({ saved: true, changes });
}));

// ============================================================================================
// Company Admin
// ============================================================================================

/** 23. Company Admin: show Settings → Billing to the company's other users, or hide it. */
router.put("/pkg/my/billing-visibility", requireAuth, handle(async (req, res) => {
  const u = req.user!;
  if (u.role !== "admin" || !u.companyId) throw new HttpError(403, "Only the company Admin can change this");
  const c = new Check(req.body);
  const visible = c.bool("visible", "Show billing to other users", true);
  bad(c);
  await db.transaction(async (tx) => {
    const p = await pkgRow(tx, u.companyId!);
    if (!p || p.status !== "active") throw new HttpError(409, "Your company has no package yet");
    if (!!p.billing_visible_to_users === visible) return;
    await tx.execute(sql`update pkg_company_packages set billing_visible_to_users = ${visible}, updated_at = now() where company_id = ${u.companyId}`);
    await history(tx, req, { companyId: u.companyId, area: "billing", action: `Billing ${visible ? "shown to" : "hidden from"} the company's other users` });
  });
  res.json({ visible });
}));

/** Email a final statement again to the company Admin. */
router.post("/pkg/companies/:id/statements/:month/email", superMaster, handle(async (req, res) => {
  const companyId = idParam(req.params.id, "company id");
  const month = String(req.params.month);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new HttpError(400, "Month must look like 2027-01");
  await company(db, companyId);
  const to = await emailStatement(companyId, month);
  if (!to) throw new HttpError(404, "No final statement for this month, or the company has no Admin email");
  await db.transaction((tx) => history(tx, req, { companyId, area: "billing", action: `Statement ${month} emailed again to ${to}` }));
  res.json({ emailTo: to });
}));

/** Run the hourly package check now (Super Master). Same as the hourly run; safe to repeat. */
router.post("/pkg/check-now", superMaster, handle(async (_req, res) => {
  res.json(await runHourlyCheck());
}));

export default router;
