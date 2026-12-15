/**
 * Packages Phase 4 (owner approved 15/12/2026): make the OLD app follow a company's package, using only what the
 * old app already obeys. No old code changes; only data:
 *   - users.is_active        request pending / not approved -> the company's users cannot sign in
 *   - users.enabled_modules  aggregation off -> no mapping_code, summary; codes stopped or package expired ->
 *                            no generate_codes (the old server already answers 403 for a missing module)
 *   - companies.subscription_plan / _status / _expires_at  approved -> "enterprise" (so the old frontend plan lock
 *                            never blocks a company with a package), "active" / "expired", the end date
 * Rules:
 *   - A Legacy company (no package row) is never touched.
 *   - Master / Super Master users are never touched (the old app lets them do everything anyway).
 *   - Everything taken away is written to pkg_holds, and only that is ever given back. A user the company Admin
 *     switched off, or a module a user never had, is never switched on by this code.
 *   - PKG_ENFORCE=off: nothing is written; the changes it would make are only logged.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger.js";
import { stateOf } from "./pkg-read.js";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Row = Record<string, any>;

export const AGGREGATION_OLD_MODULES = ["mapping_code", "summary"] as const;
export const CODES_OLD_MODULE = "generate_codes";

export const enforceOff = () => process.env.PKG_ENFORCE === "off";

/** End of the day in India (23:59:59 IST) as the old ISO text column expects. */
const endOfDayIst = (d: string) => new Date(`${d}T23:59:59.999+05:30`).toISOString();

/**
 * Which old modules a package keeps out of users.enabled_modules, and why. The ONE place this rule lives:
 * applyPackage() acts on it, and /pkg/my/package shows it on the Users page.
 */
export function blockedOldModules(p: { status: string; modules: string[] | null; codes_stopped: boolean; valid_to: string | null }): Map<string, string> {
  const remove = new Map<string, string>();
  if (p.status !== "active") return remove; // pending / rejected: sign-in is off instead
  const { state } = stateOf(p.status, p.valid_to);
  if (!(p.modules ?? []).includes("aggregation")) for (const m of AGGREGATION_OLD_MODULES) remove.set(m, "aggregation_off");
  if (state === "expired") remove.set(CODES_OLD_MODULE, "expired");
  else if (p.codes_stopped) remove.set(CODES_OLD_MODULE, "codes_stopped");
  return remove;
}

export type ApplyResult = { companyId: number; changes: string[]; dryRun: boolean };

/**
 * Brings one company's users and old subscription columns in line with its package.
 * Call it inside the transaction that changed the package (or on its own from the hourly check).
 * `by`: who caused it (for History); null = the hourly check.
 */
export async function applyPackage(tx: Tx, companyId: number, by: { id: number; username: string } | null): Promise<ApplyResult> {
  const dry = enforceOff();
  const p = (await tx.execute(sql`select status, modules, codes_stopped, valid_to from pkg_company_packages where company_id = ${companyId} for update`)).rows[0] as Row | undefined;
  if (!p) return { companyId, changes: [], dryRun: dry }; // Legacy: never touched

  const { state } = stateOf(p.status, p.valid_to ? String(p.valid_to) : null);
  const holdLogin = p.status === "pending" || p.status === "rejected";
  // What must be out of users.enabled_modules, and why (same rule the Users page shows).
  const remove = blockedOldModules({ status: p.status, modules: p.modules, codes_stopped: !!p.codes_stopped, valid_to: p.valid_to ? String(p.valid_to) : null });

  const users = (await tx.execute(sql`select id, username, is_active, enabled_modules from users
    where company_id = ${companyId} and role not in ('master', 'super_master') order by id for update`)).rows as Row[];
  const holds = (await tx.execute(sql`select id, user_id, kind, module from pkg_holds where company_id = ${companyId} and released_at is null for update`)).rows as Row[];
  const changes: string[] = [];

  for (const u of users) {
    const mine = holds.filter((h) => h.user_id === u.id);
    // ---- sign-in ----
    const loginHold = mine.find((h) => h.kind === "login");
    if (holdLogin && u.is_active && !loginHold) {
      changes.push(`${u.username}: sign-in off (${p.status})`);
      if (!dry) {
        await tx.execute(sql`update users set is_active = false where id = ${u.id}`);
        // Security fix M1: their sign-in sessions end too (so they do not come back when sign-in is turned on again).
        await tx.execute(sql`update pkg_sessions set revoked_at = now() where user_id = ${u.id} and revoked_at is null`);
        await tx.execute(sql`insert into pkg_holds (company_id, user_id, kind, reason) values (${companyId}, ${u.id}, 'login', ${p.status})`);
      }
    } else if (!holdLogin && loginHold) {
      changes.push(`${u.username}: sign-in on`);
      if (!dry) {
        await tx.execute(sql`update users set is_active = true where id = ${u.id}`);
        await tx.execute(sql`update pkg_holds set released_at = now() where id = ${loginHold.id}`);
      }
    }
    // ---- modules ----
    const list = String(u.enabled_modules ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    let next = [...list];
    const off: string[] = [], on: string[] = [];
    for (const [m, why] of remove) {
      const held = mine.some((h) => h.kind === "module" && h.module === m);
      if (next.includes(m)) {
        next = next.filter((x) => x !== m);
        off.push(m);
        if (!held && !dry) await tx.execute(sql`insert into pkg_holds (company_id, user_id, kind, module, reason) values (${companyId}, ${u.id}, 'module', ${m}, ${why})`);
      }
    }
    for (const h of mine.filter((x) => x.kind === "module" && !remove.has(x.module))) {
      if (!next.includes(h.module)) { next.push(h.module); on.push(h.module); }
      if (!dry) await tx.execute(sql`update pkg_holds set released_at = now() where id = ${h.id}`);
    }
    if (off.length || on.length) {
      changes.push(`${u.username}: ${[off.length ? `${off.join(", ")} off` : "", on.length ? `${on.join(", ")} on` : ""].filter(Boolean).join("; ")}`);
      if (!dry) await tx.execute(sql`update users set enabled_modules = ${next.join(",")} where id = ${u.id}`);
    }
  }

  // ---- old subscription columns (approved packages only) ----
  if (p.status === "active") {
    const c = (await tx.execute(sql`select subscription_plan, subscription_status, subscription_expires_at from companies where id = ${companyId}`)).rows[0] as Row;
    const want = { plan: "enterprise", status: state === "expired" ? "expired" : "active", expires: p.valid_to ? endOfDayIst(String(p.valid_to)) : null };
    if (c.subscription_plan !== want.plan || c.subscription_status !== want.status || (c.subscription_expires_at ?? null) !== want.expires) {
      changes.push(`old plan: ${c.subscription_plan}/${c.subscription_status} → ${want.plan}/${want.status}`);
      if (!dry) await tx.execute(sql`update companies set subscription_plan = ${want.plan}, subscription_status = ${want.status}, subscription_expires_at = ${want.expires} where id = ${companyId}`);
    }
  }

  if (changes.length) {
    if (dry) logger.info({ companyId, changes }, "pkg: PKG_ENFORCE=off, would change");
    else await tx.execute(sql`insert into pkg_history (company_id, area, action, after, user_id, username)
      values (${companyId}, 'package', ${`Access updated: ${changes.join(" · ")}`.slice(0, 300)}, ${JSON.stringify({ changes })}::jsonb,
        ${by?.id ?? null}, ${by?.username ?? "system (hourly check)"})`);
  }
  return { companyId, changes, dryRun: dry };
}

/** Runs applyPackage for every company that has a package (one transaction per company). */
export async function applyAll(): Promise<ApplyResult[]> {
  const ids = (await db.execute(sql`select company_id from pkg_company_packages order by company_id`)).rows.map((r) => Number((r as Row).company_id));
  const out: ApplyResult[] = [];
  for (const id of ids) {
    try {
      out.push(await db.transaction((tx) => applyPackage(tx, id, null)));
    } catch (err) {
      logger.warn({ err, companyId: id }, "pkg: hourly check failed for a company (others continue)");
    }
  }
  return out;
}

/** Emergency undo: gives back everything in pkg_holds and marks it released. Old data stays as it was before. */
export async function releaseAllHolds(): Promise<{ users: number; holds: number }> {
  return db.transaction(async (tx) => {
    const holds = (await tx.execute(sql`select id, user_id, kind, module from pkg_holds where released_at is null order by id for update`)).rows as Row[];
    const users = new Set<number>();
    for (const h of holds) {
      users.add(h.user_id);
      if (h.kind === "login") await tx.execute(sql`update users set is_active = true where id = ${h.user_id}`);
      else await tx.execute(sql`update users set enabled_modules = case
          when ',' || enabled_modules || ',' like ${`%,${h.module},%`} then enabled_modules
          when enabled_modules = '' then ${h.module} else enabled_modules || ',' || ${h.module} end where id = ${h.user_id}`);
      await tx.execute(sql`update pkg_holds set released_at = now() where id = ${h.id}`);
    }
    return { users: users.size, holds: holds.length };
  });
}
