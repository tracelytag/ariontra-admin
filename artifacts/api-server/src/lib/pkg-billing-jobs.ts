/**
 * Packages Phase 5: billing work done by the hourly check (lib/pkg-jobs.ts).
 *  - Statements: every month that has ended gets ONE final statement (never changed after), emailed to the company
 *    Admin. Up to the last 12 months are caught up if the server was off.
 *  - Package ending soon: emails 30, 7 and 1 day before the end date (each once per end date).
 *  - 80% of the monthly QR pack: one email a month to the company Admin and the Super Master.
 * Each email's result goes to pkg_email_log (sent / failed / skipped). Nothing here changes old tables.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger.js";
import { computeStatement, thisMonthIST, addMonth, todayIST } from "./pkg-billing.js";
import { stateOf } from "./pkg-read.js";
import { endingSoonMail, pack80Mail, sendPkgMail, statementMail } from "./pkg-mail.js";

type Row = Record<string, any>;
const rows = async (q: ReturnType<typeof sql>): Promise<Row[]> => (await db.execute(q)).rows as Row[];
const firstAdmin = async (companyId: number) =>
  (await rows(sql`select coalesce(s.full_name, u.username) as username, u.email from users u left join pkg_signups s on s.user_id = u.id
    where u.company_id = ${companyId} and u.role = 'admin' and u.is_active order by u.id limit 1`))[0];
const superMasters = async () => rows(sql`select username, email from users where role = 'super_master' and is_active and email <> ''`);
async function balanceOf(companyId: number): Promise<number> {
  const [r] = await rows(sql`select
    coalesce((select sum(total) from pkg_statements where company_id = ${companyId} and status = 'final'), 0) -
    coalesce((select sum(amount) from pkg_payments where company_id = ${companyId}), 0) as b`);
  return Math.round(Number(r?.b ?? 0) * 100) / 100;
}

/**
 * Makes the final statement of month `m` for a company (if it has a deal for that month and none is final yet).
 * Returns the statement id, or null when there is nothing to bill. `email`: send it to the company Admin.
 */
export async function finalizeMonth(companyId: number, m: string, o: { email: boolean; by?: string } = { email: true }): Promise<number | null> {
  if (m >= thisMonthIST()) throw new Error("Only a month that has ended can be made final");
  const saved = await db.transaction(async (tx) => {
    const [existing] = (await tx.execute(sql`select id, status from pkg_statements where company_id = ${companyId} and month = ${`${m}-01`} for update`)).rows as Row[];
    if (existing?.status === "final") return null;
    const s = await computeStatement(tx, companyId, m);
    if (s.status !== "ok") return null;
    const lines = JSON.stringify([...s.lines, ...(s.expired ? [{ label: "Expired: software, pack and stations stopped", amount: 0 }] : [])]);
    const [r] = (await tx.execute(sql`insert into pkg_statements (company_id, month, status, lines, subtotal, gst, total)
      values (${companyId}, ${`${m}-01`}, 'final', ${lines}::jsonb, ${s.subtotal}, ${s.gst}, ${s.total})
      on conflict (company_id, month) do update set status = 'final', lines = excluded.lines, subtotal = excluded.subtotal,
        gst = excluded.gst, total = excluded.total, updated_at = now()
      returning id`)).rows as Row[];
    await tx.execute(sql`insert into pkg_history (company_id, area, action, after, username)
      values (${companyId}, 'billing', ${`Statement ${m} made final · ₹${s.total.toLocaleString("en-IN", { maximumFractionDigits: 2 })} with GST (approx)`}, ${JSON.stringify({ month: m, total: s.total, codes: s.codes })}::jsonb, ${o.by ?? "system (monthly statement)"})`);
    return { id: Number(r!.id), s };
  });
  if (!saved) return null;
  if (o.email) await emailStatement(companyId, m);
  return saved.id;
}

/** Emails a final statement to the company Admin (also used by "Email again"). Returns the address, or null. */
export async function emailStatement(companyId: number, m: string): Promise<string | null> {
  const [st] = await rows(sql`select id, lines, subtotal, gst, total from pkg_statements where company_id = ${companyId} and month = ${`${m}-01`} and status = 'final'`);
  const admin = await firstAdmin(companyId);
  if (!st || !admin?.email) return null;
  sendPkgMail(statementMail({
    companyId, to: admin.email, name: admin.username, month: m,
    lines: (st.lines ?? []).map((l: Row) => ({ label: l.label, amount: Number(l.amount) })),
    subtotal: Number(st.subtotal), gst: Number(st.gst), total: Number(st.total), balance: await balanceOf(companyId),
  }));
  await db.execute(sql`update pkg_statements set emailed_at = now() where id = ${st.id}`);
  return admin.email;
}

const ENDING_MARKS = [30, 7, 1];

/** The billing part of the hourly check. Never throws for one company; the others continue. */
export async function runBillingTasks(): Promise<{ statements: number; endingEmails: number; packEmails: number }> {
  const out = { statements: 0, endingEmails: 0, packEmails: 0 };
  const now = thisMonthIST();
  const companies = await rows(sql`select p.company_id, p.valid_from, p.valid_to, p.status, t.name as package_name, c.name as company_name
    from pkg_company_packages p join companies c on c.id = p.company_id left join pkg_templates t on t.id = p.template_id where p.status = 'active'`);
  for (const c of companies) {
    const id = Number(c.company_id);
    try {
      // ---- final statements for months that have ended (last 12 at most) ----
      const [firstDeal] = await rows(sql`select min(effective_from) as d from pkg_deals where company_id = ${id}`);
      if (firstDeal?.d) {
        let m = String(firstDeal.d).slice(0, 7);
        const from = addMonth(now, -12);
        if (m < from) m = from;
        const finals = new Set((await rows(sql`select to_char(month, 'YYYY-MM') as m from pkg_statements where company_id = ${id} and status = 'final'`)).map((r) => r.m));
        for (; m < now; m = addMonth(m, 1)) {
          if (finals.has(m)) continue;
          if (await finalizeMonth(id, m, { email: true })) out.statements++;
        }
      }
      // ---- package ending soon: 30 / 7 / 1 day before (each once per end date) ----
      const { daysLeft } = stateOf("active", c.valid_to ? String(c.valid_to) : null, todayIST());
      if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 30) {
        const mark = ENDING_MARKS.filter((d) => daysLeft <= d).at(-1)!;
        const admin = await firstAdmin(id);
        if (admin?.email) {
          const mail = endingSoonMail({ companyId: id, to: admin.email, name: admin.username, pkg: c.package_name ?? "ARIONTRA", validTo: String(c.valid_to), days: mark });
          const [sent] = await rows(sql`select 1 from pkg_email_log where company_id = ${id} and kind = 'ending_soon' and subject = ${mail.subject} limit 1`);
          if (!sent) { await logFirst(mail); out.endingEmails++; }
        }
      }
      // ---- 80% of this month's pack ----
      const s = await computeStatement(db, id, now);
      if (s.status === "ok" && s.packSize && s.packUsedPct !== null && s.packUsedPct >= 80) {
        const [sent] = await rows(sql`select 1 from pkg_email_log where company_id = ${id} and kind = 'pack_80' and related_month = ${`${now}-01`} limit 1`);
        if (!sent) {
          const admin = await firstAdmin(id);
          const to = [...(admin?.email ? [admin] : []), ...(await superMasters())];
          for (const u of to) await logFirst(pack80Mail({ companyId: id, to: u.email, name: u.username, company: c.company_name, month: now, codes: s.codes, packSize: s.packSize, pct: s.packUsedPct }));
          if (to.length) out.packEmails++;
        }
      }
    } catch (err) {
      logger.warn({ err, companyId: id }, "pkg: billing check failed for a company (others continue)");
    }
  }
  return out;
}

/**
 * Sends an email whose "sent once" check reads pkg_email_log: a placeholder row is written first (status "queued")
 * so the next hourly check does not send it again; sendPkgMail then writes the real result.
 */
async function logFirst(m: Parameters<typeof sendPkgMail>[0]) {
  await db.execute(sql`insert into pkg_email_log (company_id, kind, to_email, subject, status, related_month)
    values (${m.companyId}, ${m.kind}, ${m.to}, ${m.subject}, 'queued', ${m.month ?? null})`);
  sendPkgMail({ ...m, replaceQueued: true });
}
