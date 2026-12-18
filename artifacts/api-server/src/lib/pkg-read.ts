/**
 * Packages & billing, Phase 2a: READ ONLY. Nothing here writes to the database.
 * One source of truth: company details, people, plants and products come from the old tables;
 * only package / billing / machine data comes from the new pkg_* tables.
 * A company with no pkg_company_packages row is "legacy" (works as today).
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { PKG_MODULES } from "./pkg-catalog.js";

type Row = Record<string, any>;
const rows = async (q: ReturnType<typeof sql>): Promise<Row[]> => (await db.execute(q)).rows as Row[];
const num = (v: unknown): number => (v === null || v === undefined ? 0 : Math.round(Number(v) * 100) / 100);
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : num(v));
/** Per-code rates keep 4 decimals (₹0.0905). */
const rateOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Math.round(Number(v) * 10000) / 10000);

/** Today as YYYY-MM-DD in India time (all package dates are Indian calendar dates). */
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

export type PkgState = "legacy" | "pending" | "rejected" | "active" | "ending" | "expired";
export const ENDING_DAYS = 30;

/** Package state from the stored status and the end date. */
export function stateOf(status: string | null, validTo: string | null, today = todayIST()): { state: PkgState; daysLeft: number | null } {
  if (!status) return { state: "legacy", daysLeft: null };
  if (status === "pending" || status === "rejected") return { state: status, daysLeft: null };
  if (!validTo) return { state: "active", daysLeft: null };
  const daysLeft = daysBetween(today, validTo);
  if (daysLeft < 0) return { state: "expired", daysLeft };
  return { state: daysLeft <= ENDING_DAYS ? "ending" : "active", daysLeft };
}

/** How many modules / limits differ from the template copy taken at approval ("Starter + 2 changes"). */
function changesFromTemplate(p: Row): number {
  if (!p.template_modules) return 0;
  const a = new Set<string>(p.modules ?? []), b = new Set<string>(p.template_modules ?? []);
  let n = 0;
  for (const m of a) if (!b.has(m)) n++;
  for (const m of b) if (!a.has(m)) n++;
  const la = p.limits ?? {}, lb = p.template_limits ?? {};
  for (const k of ["products", "skus", "users", "plants"]) if ((la[k] ?? null) !== (lb[k] ?? null)) n++;
  return n;
}

/** Money per company: billed = final statements, paid = payments. */
async function moneyByCompany(companyId?: number): Promise<Map<number, { billed: number; paid: number; balance: number }>> {
  const where = companyId ? sql`where company_id = ${companyId}` : sql``;
  const r = await rows(sql`
    select company_id, sum(billed) as billed, sum(paid) as paid from (
      select company_id, total as billed, 0 as paid from pkg_statements ${companyId ? sql`where company_id = ${companyId} and` : sql`where`} status = 'final'
      union all
      select company_id, 0, amount from pkg_payments ${where}
    ) m group by company_id`);
  const out = new Map<number, { billed: number; paid: number; balance: number }>();
  for (const x of r) out.set(x.company_id, { billed: num(x.billed), paid: num(x.paid), balance: num(Number(x.billed) - Number(x.paid)) });
  return out;
}

/** Use of each limit, counted from the old tables. products = distinct product names, skus = product rows,
 *  SKUs = distinct SKU IDs (owner 15/12/2026: the SKU ID is stored, so spaces in names do not matter),
 *  users = ACTIVE users only (owner 15/12/2026: a switched-off user does not use the limit), plants = locations. */
async function usageByCompany(companyId?: number): Promise<Map<number, { products: number; skus: number; users: number; plants: number }>> {
  const f = (col: string) => (companyId ? sql`where ${sql.raw(col)} = ${companyId}` : sql`where ${sql.raw(col)} is not null`);
  const r = await rows(sql`
    select c.id as company_id,
      coalesce(p.products, 0) as products, coalesce(p.skus, 0) as skus,
      coalesce(u.users, 0) as users, coalesce(l.plants, 0) as plants
    from companies c
    left join (select company_id, count(distinct lower(trim(name))) as products, count(distinct lower(trim(sku_id))) as skus from products ${f("company_id")} group by company_id) p on p.company_id = c.id
    left join (select company_id, count(*) as users from users ${f("company_id")} and is_active group by company_id) u on u.company_id = c.id
    left join (select company_id, count(*) as plants from locations ${f("company_id")} group by company_id) l on l.company_id = c.id
    ${companyId ? sql`where c.id = ${companyId}` : sql``}`);
  const out = new Map<number, { products: number; skus: number; users: number; plants: number }>();
  for (const x of r) out.set(x.company_id, { products: Number(x.products), skus: Number(x.skus), users: Number(x.users), plants: Number(x.plants) });
  return out;
}

/** One summary row per company (all companies, or one). */
export async function companySummaries(companyId?: number) {
  const today = todayIST();
  const base = await rows(sql`
    select c.id, c.name, c.email, c.company_url, c.created_at,
      p.status, p.valid_from, p.valid_to, p.codes_stopped, p.modules, p.limits, p.template_modules, p.template_limits,
      p.requested_at, p.decided_at,
      t.id as template_id, t.key as template_key, t.name as template_name,
      (select city from locations l where l.company_id = c.id order by l.id limit 1) as city,
      (select count(*) from pkg_machines m where m.company_id = c.id and m.status = 'active') as machines,
      exists (select 1 from pkg_deals d where d.company_id = c.id) as deal_set
    from companies c
    left join pkg_company_packages p on p.company_id = c.id
    left join pkg_templates t on t.id = p.template_id
    ${companyId ? sql`where c.id = ${companyId}` : sql``}
    order by lower(c.name)`);
  const money = await moneyByCompany(companyId);
  const usage = await usageByCompany(companyId);
  return base.map((c) => {
    const { state, daysLeft } = stateOf(c.status ?? null, c.valid_to ?? null, today);
    const m = money.get(c.id) ?? { billed: 0, paid: 0, balance: 0 };
    const u = usage.get(c.id) ?? { products: 0, skus: 0, users: 0, plants: 0 };
    const limits = c.status ? c.limits ?? {} : null;
    return {
      id: c.id, name: c.name, email: c.email, companyUrl: c.company_url, city: c.city ?? null, createdAt: c.created_at,
      state, daysLeft, legacy: state === "legacy",
      package: c.status ? { templateId: c.template_id, key: c.template_key, name: c.template_name, changes: changesFromTemplate(c) } : null,
      validFrom: c.valid_from ?? null, validTo: c.valid_to ?? null,
      codesStopped: !!c.codes_stopped, dealSet: !!c.deal_set, machines: Number(c.machines),
      users: { used: u.users, limit: limits ? limits.users ?? null : null },
      billed: m.billed, paid: m.paid, balance: m.balance,
    };
  });
}

/** 1. All companies (with Legacy), search, filter, pagination. */
export async function listCompanies(q: { search?: string; filter?: string; page?: number; pageSize?: number }) {
  const all = await companySummaries();
  const approved = all.filter((c) => ["active", "ending", "expired"].includes(c.state));
  const kpis = {
    companies: approved.length,
    legacy: all.filter((c) => c.legacy).length,
    requests: all.filter((c) => c.state === "pending").length,
    dueFromClients: num(all.reduce((s, c) => s + Math.max(0, c.balance), 0)),
    needsAttention: approved.filter((c) => c.state !== "active" || c.codesStopped || !c.dealSet).length,
  };
  // Requests and rejected companies live in the Requests tab, not here.
  let list = all.filter((c) => c.state !== "pending" && c.state !== "rejected");
  const total = list.length;
  const s = (q.search ?? "").trim().toLowerCase();
  if (s) list = list.filter((c) => c.name.toLowerCase().includes(s) || (c.city ?? "").toLowerCase().includes(s));
  switch (q.filter) {
    case "ending": list = list.filter((c) => c.state === "ending"); break;
    case "expired": list = list.filter((c) => c.state === "expired"); break;
    case "stopped": list = list.filter((c) => c.codesStopped); break;
    case "nodeal": list = list.filter((c) => !c.legacy && !c.dealSet); break;
    case "legacy": list = list.filter((c) => c.legacy); break;
  }
  return { total, matched: list.length, kpis, ...paginate(list, q.page, q.pageSize) };
}

/** Page numbers for a list of `total` rows (the database reads only that page). */
export function pageOf(total: number, page = 1, pageSize = 25) {
  const size = Math.min(Math.max(1, pageSize || 25), 100);
  const pages = Math.max(1, Math.ceil(total / size));
  return { page: Math.min(Math.max(1, page || 1), pages), pageSize: size, pages };
}

/** All companies are needed for the KPIs anyway, so the companies list is paged after they are worked out. */
export function paginate<T>(list: T[], page = 1, pageSize = 25) {
  const size = Math.min(Math.max(1, pageSize || 25), 100);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const p = Math.min(Math.max(1, page || 1), pages);
  return { page: p, pageSize: size, pages, items: list.slice((p - 1) * size, p * size) };
}

/** The person who signed the company up: its first Admin (users has no separate full-name column). */
async function signupPeople(companyIds: number[]): Promise<Map<number, Row>> {
  if (!companyIds.length) return new Map();
  const r = await rows(sql`
    select distinct on (u.company_id) u.company_id, u.id, u.username, u.email, u.phone, u.created_at, s.full_name
    from users u left join pkg_signups s on s.user_id = u.id
    where u.company_id in (${sql.join(companyIds.map((i) => sql`${i}`), sql`, `)}) and u.role = 'admin'
    order by u.company_id, u.id`);
  return new Map(r.map((x) => [x.company_id, { id: x.id, username: x.username, fullName: x.full_name ?? null, email: x.email, phone: x.phone, createdAt: x.created_at }]));
}

/** 2. Requests: pending first, then recently rejected. */
export async function listRequests() {
  const r = await rows(sql`
    select c.id, c.name, c.email, c.company_url, c.gstin, p.status, p.requested_at, p.decided_at, p.reject_reason,
      t.id as template_id, t.key as template_key, t.name as template_name
    from pkg_company_packages p
    join companies c on c.id = p.company_id
    left join pkg_templates t on t.id = p.requested_template_id
    where p.status in ('pending', 'rejected')
    order by (p.status = 'pending') desc, p.requested_at desc`);
  const people = await signupPeople(r.map((x) => x.id));
  // QC 17/12/2026: the website typed at sign-up (kept in the request's history entry, not in the verify domain).
  const sites = new Map<number, string>();
  if (r.length) {
    const w = await rows(sql`select distinct on (company_id) company_id, after->>'website' as website from pkg_history
      where area = 'request' and after ? 'website' and company_id in (${sql.join(r.map((x) => sql`${x.id}`), sql`, `)})
      order by company_id, id`);
    for (const x of w) if (x.website) sites.set(Number(x.company_id), String(x.website));
  }
  const items = r.map((x) => ({
    companyId: x.id, name: x.name, email: x.email, companyUrl: x.company_url, website: sites.get(Number(x.id)) ?? null, gstin: x.gstin,
    status: x.status, requestedAt: x.requested_at, decidedAt: x.decided_at, rejectReason: x.reject_reason,
    requested: x.template_id ? { templateId: x.template_id, key: x.template_key, name: x.template_name } : null,
    signupBy: people.get(x.id) ?? null,
  }));
  return { pending: items.filter((i) => i.status === "pending").length, items };
}

/** 3. One company: header summary + the company's own details (from the companies table). */
export async function getCompany(id: number) {
  const [summary] = await companySummaries(id);
  if (!summary) return null;
  const [d] = await rows(sql`
    select id, name, email, address, gstin, pan, cin, msme_registration_no, fssai_license_no, drug_license_no,
      iec_code, company_prefix, company_url, created_at
    from companies where id = ${id}`);
  const people = await signupPeople([id]);
  const [k] = await rows(sql`select gs1_consulting, data_retention_years, hosting, updated_at from pkg_contracts where company_id = ${id}`);
  return {
    ...summary,
    contract: k ? { gs1Consulting: k.gs1_consulting, dataRetentionYears: k.data_retention_years, hosting: k.hosting, updatedAt: k.updated_at } : null,
    details: {
      name: d.name, email: d.email, address: d.address, gstin: d.gstin, pan: d.pan, cin: d.cin,
      msmeRegistrationNo: d.msme_registration_no, fssaiLicenseNo: d.fssai_license_no, drugLicenseNo: d.drug_license_no,
      iecCode: d.iec_code, companyPrefix: d.company_prefix, companyUrl: d.company_url, createdAt: d.created_at,
    },
    admin: people.get(id) ?? null,
  };
}

/** 4. Package & limits. Also used by the client ("Your package"). */
export async function getPackage(id: number) {
  const [p] = await rows(sql`
    select p.*, t.key as template_key, t.name as template_name, rt.name as requested_name
    from pkg_company_packages p
    left join pkg_templates t on t.id = p.template_id
    left join pkg_templates rt on rt.id = p.requested_template_id
    where p.company_id = ${id}`);
  const used = (await usageByCompany(id)).get(id) ?? { products: 0, skus: 0, users: 0, plants: 0 };
  if (!p) return { legacy: true, state: "legacy" as PkgState, used };
  const { state, daysLeft } = stateOf(p.status, p.valid_to);
  const on = new Set<string>(p.modules ?? []);
  const fromTemplate = p.template_modules ? new Set<string>(p.template_modules) : null;
  const limits = p.limits ?? {};
  const tl = p.template_limits ?? null;
  const limit = (k: "products" | "skus" | "users" | "plants") => ({
    limit: limits[k] ?? null, used: used[k], templateLimit: tl ? tl[k] ?? null : null,
    full: limits[k] !== null && limits[k] !== undefined && used[k] >= limits[k],
  });
  return {
    legacy: false, state, daysLeft, status: p.status, updatedAt: p.updated_at,
    package: { templateId: p.template_id, key: p.template_key, name: p.template_name, changes: changesFromTemplate(p) },
    requested: p.requested_template_id ? { templateId: p.requested_template_id, name: p.requested_name } : null,
    validFrom: p.valid_from, validTo: p.valid_to,
    codesStopped: p.codes_stopped, codesStoppedReason: p.codes_stopped_reason, rejectReason: p.reject_reason,
    billingVisibleToUsers: p.billing_visible_to_users,
    modules: PKG_MODULES.map((m) => ({
      key: m.key, code: m.code, name: m.name, group: m.group, needs: m.needs ?? [],
      on: on.has(m.key), inTemplate: fromTemplate ? fromTemplate.has(m.key) : null,
    })),
    limits: { products: limit("products"), skus: limit("skus"), users: limit("users"), plants: limit("plants") },
  };
}

/** 5. Billing: deal history, current deal, extras, statements, payments, adjustments, balance. */
export async function getBilling(id: number) {
  const today = todayIST();
  const deals = (await rows(sql`select * from pkg_deals where company_id = ${id} order by effective_from desc, id desc`)).map((d) => ({
    id: d.id, effectiveFrom: d.effective_from, softwareMonthly: numOrNull(d.software_monthly), codeMode: d.code_mode,
    packSize: d.pack_size, packPrice: numOrNull(d.pack_price), extraCodeRate: rateOrNull(d.extra_code_rate),
    perCodeRate: rateOrNull(d.per_code_rate), reason: d.reason, createdAt: d.created_at,
  }));
  const current = deals.find((d) => d.effectiveFrom <= today) ?? null;
  const upcoming = deals.filter((d) => d.effectiveFrom > today).at(-1) ?? null;
  const extras = (await rows(sql`select * from pkg_extras where company_id = ${id} order by start_date desc, id desc`)).map((e) => ({
    id: e.id, label: e.label, amount: num(e.amount), frequency: e.frequency, startDate: e.start_date, endDate: e.end_date, note: e.note,
    active: e.start_date <= today && (!e.end_date || e.end_date >= today),
  }));
  const statements = (await rows(sql`select id, month, status, subtotal, gst, total, emailed_at from pkg_statements where company_id = ${id} order by month desc`)).map((s) => ({
    id: s.id, month: String(s.month).slice(0, 7), status: s.status, subtotal: num(s.subtotal), gst: num(s.gst), total: num(s.total), emailedAt: s.emailed_at,
  }));
  const payments = (await rows(sql`
    select p.*, u.username from pkg_payments p left join users u on u.id = p.created_by_user_id
    where p.company_id = ${id} order by p.received_on desc, p.id desc`)).map((p) => ({
    id: p.id, receivedOn: p.received_on, amount: num(p.amount), mode: p.mode, reference: p.reference, note: p.note, by: p.username ?? null,
  }));
  const adjustments = (await rows(sql`select * from pkg_adjustments where company_id = ${id} order by month desc, id desc`)).map((a) => ({
    id: a.id, month: String(a.month).slice(0, 7), amount: num(a.amount), reason: a.reason, createdAt: a.created_at,
  }));
  const m = (await moneyByCompany(id)).get(id) ?? { billed: 0, paid: 0, balance: 0 };
  return { dealSet: deals.length > 0, currentDeal: current, upcomingDeal: upcoming, deals, extras, statements, payments, adjustments, ...m };
}

/** 6. One month's statement (month = YYYY-MM). */
export async function getStatement(id: number, month: string) {
  const [s] = await rows(sql`select * from pkg_statements where company_id = ${id} and month = ${month + "-01"}`);
  if (!s) return null;
  const adjustments = await rows(sql`select id, amount, reason from pkg_adjustments where company_id = ${id} and month = ${month + "-01"} order by id`);
  return {
    id: s.id, month, status: s.status, lines: s.lines ?? [], subtotal: num(s.subtotal), gst: num(s.gst), total: num(s.total),
    emailedAt: s.emailed_at, adjustments: adjustments.map((a) => ({ id: a.id, amount: num(a.amount), reason: a.reason })),
  };
}

/** Next AMC due date on or after today (yearly from the first due date). */
export function nextAmcDue(firstDue: string | null, today = todayIST()): string | null {
  if (!firstDue) return null;
  let d = firstDue;
  for (let y = 0; d < today && y < 100; y++) {
    const [yy, mm, dd] = firstDue.split("-").map(Number);
    d = `${yy + y + 1}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  }
  return d;
}

/** 7. Machines with their station keys (prefix only, never the key) and mobile devices. */
export async function getMachines(id: number) {
  const today = todayIST();
  const machines = await rows(sql`
    select m.*, l.location_name, l.city from pkg_machines m left join locations l on l.id = m.location_id
    where m.company_id = ${id} order by (m.status = 'active') desc, m.id`);
  const keys = await rows(sql`select id, machine_id, key_prefix, created_at, last_used_at, revoked_at from pkg_station_keys where company_id = ${id} order by id desc`);
  const devices = await rows(sql`select id, machine_id, name, device_ref, paired_at, last_seen_at, revoked_at from pkg_mobile_devices where company_id = ${id} order by id desc`);
  return {
    machines: machines.map((m) => {
      const amcDue = m.amc_amount ? nextAmcDue(m.amc_first_due, today) : null;
      return {
        id: m.id, name: m.name, type: m.type, serialNo: m.serial_no,
        plant: m.location_id ? { id: m.location_id, name: m.location_name, city: m.city } : null,
        installedOn: m.installed_on, machinePrice: numOrNull(m.machine_price), stationMonthly: numOrNull(m.station_monthly),
        amcAmount: numOrNull(m.amc_amount), amcFirstDue: m.amc_first_due, amcNextDue: amcDue,
        amcDueThisMonth: !!amcDue && amcDue.slice(0, 7) === today.slice(0, 7),
        status: m.status, removedOn: m.removed_on,
        keys: keys.filter((k) => k.machine_id === m.id).map((k) => ({
          id: k.id, prefix: k.key_prefix, createdAt: k.created_at, lastUsedAt: k.last_used_at, revokedAt: k.revoked_at,
        })),
      };
    }),
    devices: devices.map((d) => ({
      id: d.id, machineId: d.machine_id, name: d.name, deviceRef: d.device_ref, pairedAt: d.paired_at, lastSeenAt: d.last_seen_at, revokedAt: d.revoked_at,
    })),
  };
}

/** 8. History of one company (newest first), optional area filter. */
export async function getHistory(id: number, q: { area?: string; page?: number; pageSize?: number }) {
  const where = sql`where company_id = ${id} ${q.area ? sql`and area = ${q.area}` : sql``}`;
  const [{ n }] = await rows(sql`select count(*)::int as n from pkg_history ${where}`);
  const pg = pageOf(Number(n), q.page, q.pageSize);
  const r = await rows(sql`
    select id, area, action, before, after, reason, username, created_at from pkg_history ${where}
    order by created_at desc, id desc limit ${pg.pageSize} offset ${(pg.page - 1) * pg.pageSize}`);
  const items = r.map((h) => ({ id: h.id, area: h.area, action: h.action, before: h.before, after: h.after, reason: h.reason, by: h.username, at: h.created_at }));
  return { total: Number(n), ...pg, items };
}

/** 9. Billing for all companies that have a package. */
export async function billingOverview() {
  const today = todayIST();
  const all = (await companySummaries()).filter((c) => !c.legacy && c.state !== "pending" && c.state !== "rejected");
  const amc = await rows(sql`
    select m.company_id, m.id, m.name, m.amc_amount, m.amc_first_due from pkg_machines m
    where m.status = 'active' and m.amc_amount is not null and m.amc_first_due is not null`);
  const amcDue = amc
    .map((m) => ({ companyId: m.company_id, machineId: m.id, machine: m.name, amount: num(m.amc_amount), due: nextAmcDue(m.amc_first_due, today) }))
    .filter((m) => m.due && m.due.slice(0, 7) === today.slice(0, 7));
  const names = new Map(all.map((c) => [c.id, c.name]));
  return {
    totals: {
      billed: num(all.reduce((s, c) => s + c.billed, 0)),
      paid: num(all.reduce((s, c) => s + c.paid, 0)),
      due: num(all.reduce((s, c) => s + Math.max(0, c.balance), 0)),
    },
    companies: all.map((c) => ({
      id: c.id, name: c.name, package: c.package, state: c.state, daysLeft: c.daysLeft, validTo: c.validTo,
      dealSet: c.dealSet, codesStopped: c.codesStopped, billed: c.billed, paid: c.paid, balance: c.balance,
    })),
    amcDueThisMonth: amcDue.map((a) => ({ ...a, company: names.get(a.companyId) ?? null })).filter((a) => a.company),
    endingSoon: all.filter((c) => c.state === "ending").map((c) => ({ id: c.id, name: c.name, validTo: c.validTo, daysLeft: c.daysLeft })),
  };
}

/** 10. Email log. */
export async function listEmails(q: { kind?: string; page?: number; pageSize?: number }) {
  const where = q.kind ? sql`where e.kind = ${q.kind}` : sql``;
  const [{ n }] = await rows(sql`select count(*)::int as n from pkg_email_log e ${where}`);
  const pg = pageOf(Number(n), q.page, q.pageSize);
  const r = await rows(sql`
    select e.*, c.name as company_name from pkg_email_log e left join companies c on c.id = e.company_id
    ${where} order by e.created_at desc, e.id desc limit ${pg.pageSize} offset ${(pg.page - 1) * pg.pageSize}`);
  const items = r.map((e) => ({
    id: e.id, companyId: e.company_id, company: e.company_name, kind: e.kind, to: e.to_email, subject: e.subject,
    status: e.status, error: e.error, month: e.related_month ? String(e.related_month).slice(0, 7) : null, at: e.created_at,
  }));
  return { total: Number(n), ...pg, items };
}

function templateOut(t: Row, companies: number) {
  return {
    id: t.id, key: t.key, name: t.name, signupName: t.signup_name, showOnSignup: t.show_on_signup, mostChosen: t.most_chosen,
    sortOrder: t.sort_order, modules: t.modules ?? [], limits: t.limits ?? {}, isActive: t.is_active,
    updatedAt: t.updated_at, companies,
  };
}

/** 11. Packages (templates) + companies on each + recent template changes. */
export async function listTemplates() {
  const t = await rows(sql`
    select t.*, (select count(*) from pkg_company_packages p where p.template_id = t.id and p.status = 'active') as companies
    from pkg_templates t order by t.sort_order, t.id`);
  const changes = await rows(sql`
    select h.id, h.template_id, t.name as template_name, h.action, h.reason, h.username, h.created_at
    from pkg_history h left join pkg_templates t on t.id = h.template_id
    where h.area = 'template' order by h.created_at desc, h.id desc limit 10`);
  return {
    moduleCount: PKG_MODULES.length,
    templates: t.map((x) => templateOut(x, Number(x.companies))),
    recentChanges: changes.map((c) => ({ id: c.id, templateId: c.template_id, template: c.template_name, action: c.action, reason: c.reason, by: c.username, at: c.created_at })),
  };
}

/** 12. One package (template) with its companies and the module catalogue. */
export async function getTemplate(id: number) {
  const [t] = await rows(sql`select * from pkg_templates where id = ${id}`);
  if (!t) return null;
  const companies = await rows(sql`
    select c.id, c.name, p.valid_to from pkg_company_packages p join companies c on c.id = p.company_id
    where p.template_id = ${id} and p.status = 'active' order by lower(c.name)`);
  const on = new Set<string>(t.modules ?? []);
  return {
    ...templateOut(t, companies.length),
    companyList: companies.map((c) => ({ id: c.id, name: c.name, validTo: c.valid_to })),
    catalogue: PKG_MODULES.map((m) => ({ key: m.key, code: m.code, name: m.name, group: m.group, needs: m.needs ?? [], on: on.has(m.key) })),
  };
}

/** 13. Sign-up page: package names only (never prices, limits or modules). */
export async function signupPackages() {
  const t = await rows(sql`select id, key, coalesce(signup_name, name) as name, most_chosen from pkg_templates where is_active and show_on_signup order by sort_order, id`);
  return t.map((x) => ({ id: x.id, key: x.key, name: x.name, mostChosen: x.most_chosen }));
}

/** 14. The client's own package (for banners, Your package, user rights, limit full). */
export async function myPackage(companyId: number) {
  const p = await getPackage(companyId);
  if (p.legacy) return p;
  const banners: { kind: string; daysLeft?: number | null; validTo?: string | null }[] = [];
  if (p.state === "ending") banners.push({ kind: "ending", daysLeft: p.daysLeft, validTo: p.validTo });
  if (p.state === "expired") banners.push({ kind: "expired", validTo: p.validTo });
  if (p.codesStopped) banners.push({ kind: "codes_stopped" });
  for (const [k, v] of Object.entries(p.limits ?? {})) if (v.full) banners.push({ kind: `limit_full_${k}` });
  // The client does not see the template comparison or the stop reason (Super Master notes).
  const { codesStoppedReason: _r, ...rest } = p;
  return {
    ...rest,
    modules: p.modules!.map(({ inTemplate: _t, ...m }) => m),
    limits: Object.fromEntries(Object.entries(p.limits!).map(([k, { templateLimit: _l, ...v }]) => [k, v])),
    banners,
  };
}
