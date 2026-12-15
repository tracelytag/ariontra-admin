/**
 * Packages Phase 4: the hourly check. Applies every company's package again, which
 *   - stops new codes for packages whose end date has passed (and gives them back after a renewal), and
 *   - takes away a module again if a company Admin ticked it back on the old Users page.
 * Runs 1 minute after the server starts and then every hour. With several server copies (k8s), a database lock
 * makes sure only one copy runs it at a time. A failure is logged and never stops the server.
 * PKG_JOBS=off turns the hourly check off (PKG_ENFORCE=off makes it change nothing).
 */
import { pool } from "@workspace/db";
import { logger } from "./logger.js";
import { applyAll } from "./pkg-enforce.js";
import { runBillingTasks } from "./pkg-billing-jobs.js";
import { pruneSessions } from "./auth-sessions.js";

const LOCK_KEY = 74_201_526; // any fixed number, the same on every server copy
const HOUR = 60 * 60 * 1000;
let started = false;

export async function runHourlyCheck(): Promise<{ ran: boolean; companies?: number; changed?: number; billing?: unknown }> {
  const client = await pool.connect();
  try {
    const got = (await client.query("select pg_try_advisory_lock($1) as ok", [LOCK_KEY])).rows[0]?.ok;
    if (!got) return { ran: false }; // another server copy is running it
    try {
      const results = await applyAll();
      const changed = results.filter((r) => r.changes.length);
      if (changed.length) logger.info({ changed: changed.map((r) => ({ companyId: r.companyId, changes: r.changes })) }, "pkg: hourly check changed access");
      // Phase 5: final statements, ending-soon and 80% pack emails.
      const billing = await runBillingTasks().catch((err) => { logger.warn({ err }, "pkg: billing check failed"); return null; });
      if (billing && (billing.statements || billing.endingEmails || billing.packEmails)) logger.info({ billing }, "pkg: hourly billing check");
      // Security fix M1: drop sign-in sessions that ended more than 30 days ago.
      await pruneSessions().catch((err) => logger.warn({ err }, "pkg: session clean-up failed"));
      return { ran: true, companies: results.length, changed: changed.length, billing };
    } finally {
      await client.query("select pg_advisory_unlock($1)", [LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}

export function startPkgJobs(): void {
  if (started || process.env.PKG_JOBS === "off") return;
  started = true;
  const tick = () => runHourlyCheck().catch((err) => logger.warn({ err }, "pkg: hourly check failed (server continues)"));
  setTimeout(tick, 60_000).unref();
  setInterval(tick, HOUR).unref();
}
