/**
 * Packages & billing API (new, additive). Everything lives under /api/pkg/...
 * Old routes are not touched. See BACKEND-HANDOFF.md.
 *
 * Phase 0: health check. Phase 1: tables (no routes).
 * Phase 2a: read-only routes. Nothing here writes to the database.
 *  - /pkg/...          Super Master only
 *  - /pkg/my/...       a logged-in company user; the company always comes from the login, never from the request
 *  - /pkg/public/...   no login; package names / a simple sign-in state only
 */
import { Router, type IRouter, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { requireAuth, requireRole } from "../lib/session.js";
import { PKG_TABLES } from "../lib/pkg-tables.js";
import {
  listCompanies, listRequests, getCompany, getPackage, getBilling, getStatement, getMachines, getHistory,
  billingOverview, listEmails, listTemplates, getTemplate, signupPackages, myPackage, stateOf,
} from "../lib/pkg-read.js";
import writeRouter from "./pkg-write.js";
import { computeStatement, getCodePresses, thisMonthIST } from "../lib/pkg-billing.js";
import { blockedOldModules } from "../lib/pkg-enforce.js";
import { signInLimit } from "../lib/security.js";

/** Company users who may see billing: the company Admin always, others when the Admin shared it. */
async function canSeeBilling(req: Request, companyId: number): Promise<boolean> {
  if (req.user!.role === "admin") return true;
  const r = await db.execute(sql`select billing_visible_to_users from pkg_company_packages where company_id = ${companyId}`);
  return !!(r.rows[0] as Record<string, unknown> | undefined)?.billing_visible_to_users;
}
const OLD_MODULE_WHY: Record<string, string> = {
  aggregation_off: "Aggregation is not in your package",
  codes_stopped: "Code generation is stopped for your company",
  expired: "Your package has ended",
};

const router: IRouter = Router();
const superMaster = requireRole("super_master");

const intParam = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, 100) : undefined);

/** Wraps a handler: 500 with a plain message (details only in the server log). */
const handle = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response) => {
  try {
    await fn(req, res);
  } catch (err) {
    req.log?.error({ err }, "pkg route failed");
    res.status(500).json({ error: "Could not load this data. Please try again." });
  }
};

/** Company id from the URL; 404 when there is no such company. */
async function companyFromUrl(req: Request, res: Response): Promise<number | null> {
  const id = intParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Invalid company id" });
    return null;
  }
  const r = await db.execute(sql`select 1 from companies where id = ${id}`);
  if (!r.rows.length) {
    res.status(404).json({ error: "Company not found" });
    return null;
  }
  return id;
}

router.get("/pkg/health", superMaster, (_req, res): void => {
  res.json({ ok: true, module: "pkg", phase: "3a", tables: PKG_TABLES.map((t) => t.name) });
});

// ---- Super Master ---------------------------------------------------------------------------

router.get("/pkg/companies", superMaster, handle(async (req, res) => {
  res.json(await listCompanies({
    search: str(req.query.search), filter: str(req.query.filter),
    page: intParam(req.query.page) ?? 1, pageSize: intParam(req.query.pageSize) ?? 25,
  }));
}));

router.get("/pkg/requests", superMaster, handle(async (_req, res) => {
  res.json(await listRequests());
}));

router.get("/pkg/companies/:id", superMaster, handle(async (req, res) => {
  const id = await companyFromUrl(req, res);
  if (id) res.json(await getCompany(id));
}));

router.get("/pkg/companies/:id/package", superMaster, handle(async (req, res) => {
  const id = await companyFromUrl(req, res);
  if (id) res.json(await getPackage(id));
}));

router.get("/pkg/companies/:id/billing", superMaster, handle(async (req, res) => {
  const id = await companyFromUrl(req, res);
  if (id) res.json({ ...(await getBilling(id)), current: await computeStatement(db, id, thisMonthIST()) });
}));

/** QR codes day by day (owner approved 17/12/2026): every Generate press of a month. Read only. ?month=YYYY-MM, default this month. */
router.get("/pkg/companies/:id/codes", superMaster, handle(async (req, res) => {
  const id = await companyFromUrl(req, res);
  if (!id) return;
  const q = typeof req.query.month === "string" ? req.query.month : "";
  if (q && !/^\d{4}-(0[1-9]|1[0-2])$/.test(q)) {
    res.status(400).json({ error: "Month must be YYYY-MM" });
    return;
  }
  res.json(await getCodePresses(db, id, q || thisMonthIST()));
}));

router.get("/pkg/companies/:id/statements/:month", superMaster, handle(async (req, res) => {
  const id = await companyFromUrl(req, res);
  if (!id) return;
  const month = String(req.params.month);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    res.status(400).json({ error: "Month must look like 2027-01" });
    return;
  }
  const s = await getStatement(id, month);
  if (!s) res.status(404).json({ error: "No statement for this month" });
  else res.json(s);
}));

router.get("/pkg/companies/:id/machines", superMaster, handle(async (req, res) => {
  const id = await companyFromUrl(req, res);
  if (id) res.json(await getMachines(id));
}));

router.get("/pkg/companies/:id/history", superMaster, handle(async (req, res) => {
  const id = await companyFromUrl(req, res);
  if (id) res.json(await getHistory(id, { area: str(req.query.area), page: intParam(req.query.page) ?? 1, pageSize: intParam(req.query.pageSize) ?? 25 }));
}));

router.get("/pkg/billing", superMaster, handle(async (_req, res) => {
  const o = await billingOverview();
  const m = thisMonthIST();
  // This month so far, per company (live, not saved).
  const companies = await Promise.all(o.companies.map(async (c) => {
    const s = await computeStatement(db, c.id, m);
    return { ...c, thisMonth: s.status === "ok" ? { subtotal: s.subtotal, codes: s.codes, packSize: s.packSize, packUsedPct: s.packUsedPct } : null };
  }));
  res.json({ ...o, month: m, companies });
}));

router.get("/pkg/emails", superMaster, handle(async (req, res) => {
  res.json(await listEmails({ kind: str(req.query.kind), page: intParam(req.query.page) ?? 1, pageSize: intParam(req.query.pageSize) ?? 25 }));
}));

router.get("/pkg/templates", superMaster, handle(async (_req, res) => {
  res.json(await listTemplates());
}));

router.get("/pkg/templates/:id", superMaster, handle(async (req, res) => {
  const id = intParam(req.params.id);
  const t = id ? await getTemplate(id) : null;
  if (!t) res.status(404).json({ error: "Package not found" });
  else res.json(t);
}));

// ---- Company users (own company only) ---------------------------------------------------------

router.get("/pkg/my/package", requireAuth, handle(async (req, res) => {
  const companyId = req.user!.companyId;
  if (!companyId) {
    res.status(404).json({ error: "This account has no company" });
    return;
  }
  const p = await myPackage(companyId);
  // QC 17/12/2026 (owner approved): the person's full name from the sign-up record, so screens greet "Lakshmi Rao",
  // not the username. Only the signed-in user's own name; null for users added later (they have no full name).
  const me = (await db.execute(sql`select full_name from pkg_signups where user_id = ${req.user!.id} limit 1`)).rows[0] as { full_name?: string } | undefined;
  const fullName = me?.full_name ?? null;
  if (p.legacy) {
    res.json({ ...p, fullName });
    return;
  }
  // Client screens (owner 15/12/2026): contract, old modules the package keeps off (Users page), pack banners.
  const raw = (await db.execute(sql`select p.status, p.modules, p.codes_stopped, p.valid_to,
      k.gs1_consulting, k.data_retention_years, k.hosting
    from pkg_company_packages p left join pkg_contracts k on k.company_id = p.company_id where p.company_id = ${companyId}`)).rows[0] as Record<string, any>;
  const blocked = blockedOldModules({ status: raw.status, modules: raw.modules, codes_stopped: !!raw.codes_stopped, valid_to: raw.valid_to ? String(raw.valid_to) : null });
  const banners: Record<string, unknown>[] = [...((p as { banners?: Record<string, unknown>[] }).banners ?? [])];
  if (raw.status === "active" && (await canSeeBilling(req, companyId))) {
    const s = await computeStatement(db, companyId, thisMonthIST());
    if (s.status === "ok" && s.packSize && s.packUsedPct !== null && s.packUsedPct >= 80) {
      banners.push({ kind: s.packUsedPct >= 100 ? "pack_full" : "pack_80", pct: s.packUsedPct, codes: s.codes, packSize: s.packSize });
    }
  }
  res.json({
    ...p, banners, fullName,
    contract: raw.gs1_consulting || raw.data_retention_years || raw.hosting
      ? { gs1Consulting: raw.gs1_consulting ?? null, dataRetentionYears: raw.data_retention_years ?? null, hosting: raw.hosting ?? null } : null,
    blockedModules: [...blocked].map(([module, why]) => ({ module, why, text: OLD_MODULE_WHY[why] ?? why })),
  });
}));

/** One final statement of the user's own company (Admin always; others when billing is shared). */
router.get("/pkg/my/statements/:month", requireAuth, handle(async (req, res) => {
  const companyId = req.user!.companyId;
  if (!companyId) {
    res.status(404).json({ error: "This account has no company" });
    return;
  }
  const month = String(req.params.month);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    res.status(400).json({ error: "Month must look like 2027-01" });
    return;
  }
  if (!(await canSeeBilling(req, companyId))) {
    res.status(403).json({ error: "Billing is not shared with your account" });
    return;
  }
  const s = await getStatement(companyId, month);
  if (!s || s.status !== "final") {
    res.status(404).json({ error: "No statement for this month" });
    return;
  }
  res.json({ month: s.month, lines: s.lines, adjustments: s.adjustments.map(({ amount, reason }) => ({ amount, reason })), subtotal: s.subtotal, gst: s.gst, total: s.total, emailedAt: s.emailedAt });
}));

router.get("/pkg/my/billing", requireAuth, handle(async (req, res) => {
  const companyId = req.user!.companyId;
  if (!companyId) {
    res.status(404).json({ error: "This account has no company" });
    return;
  }
  const p = await getPackage(companyId);
  if (p.legacy) {
    res.json({ legacy: true });
    return;
  }
  // Company Admin always; other users only when the Admin has turned it on.
  if (req.user!.role !== "admin" && !p.billingVisibleToUsers) {
    res.status(403).json({ error: "Billing is not shared with your account" });
    return;
  }
  const b = await getBilling(companyId);
  const m = await getMachines(companyId);
  const dealOut = (d: typeof b.currentDeal) => (d ? { ...d, reason: undefined } : null);
  res.json({
    legacy: false,
    currentDeal: dealOut(b.currentDeal), upcomingDeal: dealOut(b.upcomingDeal),
    extras: b.extras.filter((e) => e.active).map(({ note: _n, ...e }) => e),
    statements: b.statements, payments: b.payments.map(({ by: _b, note: _n, ...p }) => p),
    billed: b.billed, paid: b.paid, balance: b.balance,
    current: await (async () => {
      const s = await computeStatement(db, companyId, thisMonthIST());
      return s.status === "ok" ? { month: s.month, lines: s.lines, subtotal: s.subtotal, gst: s.gst, total: s.total, codes: s.codes, packSize: s.packSize, extraCodes: s.extraCodes, packUsedPct: s.packUsedPct } : null;
    })(),
    machines: m.machines.filter((x) => x.status === "active").map((x) => ({
      id: x.id, name: x.name, type: x.type, plant: x.plant, amcAmount: x.amcAmount, amcNextDue: x.amcNextDue, amcDueThisMonth: x.amcDueThisMonth,
    })),
  });
}));

// ---- Public (no login) -----------------------------------------------------------------------

router.get("/pkg/public/signup-packages", handle(async (_req, res) => {
  res.json(await signupPackages());
}));

/**
 * Sign-in blocked screen: tells a person WHY they cannot sign in (request pending / not approved).
 * Needs the right username + password, so it cannot be used to find out about other companies.
 * Read only; the real sign-in stays the old POST /api/auth/login.
 */
// Security fix H5: this checks a password, so it has the same limit as sign-in (a wrong password counts as a
// failed try; it answers 401 instead of 200 "unknown", which the sign-in page treats the same way).
router.post("/pkg/public/signin-status", signInLimit("status"), handle(async (req, res) => {
  const username = str(req.body?.username);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const unknown = { state: "unknown" };
  if (!username || !password) {
    res.json(unknown);
    return;
  }
  const r = await db.execute(sql`
    select u.password_hash, u.is_active, p.status, p.valid_to, p.reject_reason
    from users u left join pkg_company_packages p on p.company_id = u.company_id
    where lower(u.username) = ${username.toLowerCase()} or lower(u.email) = ${username.toLowerCase()}
    limit 1`);
  const u = r.rows[0] as Record<string, any> | undefined;
  if (!u || !(await bcrypt.compare(password, u.password_hash))) {
    res.status(401).json(unknown);
    return;
  }
  const { state } = stateOf(u.status ?? null, u.valid_to ?? null);
  res.json({ state, active: !!u.is_active, rejectReason: state === "rejected" ? u.reject_reason ?? null : null });
}));

// Phase 3a: write routes (see pkg-write.ts).
router.use(writeRouter);

export default router;
