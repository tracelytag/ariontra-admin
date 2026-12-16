/**
 * Packages work, Phase 0: fill a TEST database with the normal demo data plus
 * five sample companies (Starter, Growth, Enterprise, Expired, Legacy).
 *
 * Safety: refuses to run unless the database name contains "test".
 * It only INSERTS rows (never deletes or updates) and can be run again safely:
 * it skips what already exists.
 *
 * Phase 2a: also adds sample package / billing rows for the [TEST] companies (and a pending and a
 * rejected request), so the read API has something to show. Only when that company has no package yet.
 *
 * Run (after `pnpm --filter @workspace/db run push` on the same DATABASE_URL):
 *   DATABASE_URL=postgresql://.../ariontra_pkg_test pnpm --filter @workspace/api-server exec tsx pkg-test/setup-test-db.ts
 */
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { db, pool, usersTable, companiesTable } from "@workspace/db";
import { seedDatabase } from "../src/lib/db-reset.js";
import { ensurePkgTables } from "../src/lib/pkg-tables.js";
import { supermasterEmails } from "../src/lib/supermasters.js";

const SAMPLE_COMPANIES = [
  { key: "starter", name: "[TEST] Starter Co", plan: "standard", expiresInDays: 365 },
  { key: "growth", name: "[TEST] Growth Co", plan: "standard", expiresInDays: 365 },
  { key: "enterprise", name: "[TEST] Enterprise Co", plan: "enterprise", expiresInDays: 365 },
  { key: "expired", name: "[TEST] Expired Co", plan: "enterprise", expiresInDays: -10 },
  // Legacy = a company exactly as old companies are today (default columns).
  { key: "legacy", name: "[TEST] Legacy Co", plan: null, expiresInDays: null },
  { key: "pending", name: "[TEST] Pending Co", plan: null, expiresInDays: null },
  { key: "rejected", name: "[TEST] Rejected Co", plan: null, expiresInDays: null },
] as const;

async function main() {
  const [{ name: dbName }] = (await db.execute(sql`select current_database() as name`)).rows as { name: string }[];
  if (!dbName.toLowerCase().includes("test")) {
    throw new Error(`Refusing to run: database "${dbName}" is not a test database (name must contain "test").`);
  }
  console.log(`Test database: ${dbName}`);

  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(usersTable);
  if (Number(count) === 0) {
    console.log("No users yet: adding the normal demo data (supermaster, master, demo_admin, demo_manager, demo_op)...");
    await seedDatabase(db);
  } else {
    console.log("Demo data already present: skipped.");
  }

  // TEST DATABASE ONLY (owner, 16/12/2026): with the SUPERMASTER_EMAILS setting, Super Masters are those emails,
  // created with no password. The suites still sign in as "supermaster" / "kp_dk@2026", so the first authorized
  // account gets that username and password here. Without the setting the old demo "supermaster" is seeded as before.
  // Never do this on a real database (this script refuses non-test databases above).
  const smEmail = supermasterEmails()[0];
  if (smEmail) {
    await db.execute(sql`update users set username = 'supermaster', password_hash = ${await bcrypt.hash("kp_dk@2026", 10)}
      where lower(email) = ${smEmail} and role = 'super_master'`);
    console.log(`Test Super Master: supermaster / kp_dk@2026 (email ${smEmail}).`);
  }

  await ensurePkgTables();
  const passwordHash = await bcrypt.hash("test123", 10);
  for (const c of SAMPLE_COMPANIES) {
    const existing = await db.select({ id: companiesTable.id }).from(companiesTable).where(sql`${companiesTable.name} = ${c.name}`);
    if (existing.length > 0) {
      console.log(`${c.name}: already there, skipped.`);
      continue;
    }
    const expiresAt = c.expiresInDays === null ? null : new Date(Date.now() + c.expiresInDays * 86400000).toISOString();
    const [company] = await db
      .insert(companiesTable)
      .values({
        name: c.name,
        email: `${c.key}@test.invalid`,
        address: "Test address",
        ...(c.plan ? { subscriptionPlan: c.plan } : {}),
        ...(expiresAt ? { subscriptionExpiresAt: expiresAt } : {}),
      })
      .returning();
    await db.insert(usersTable).values({
      username: `test_${c.key}_admin`,
      email: `${c.key}.admin@test.invalid`,
      passwordHash,
      role: "admin",
      companyId: company!.id,
    });
    console.log(`${c.name}: added (company ${company!.id}, login test_${c.key}_admin / test123).`);
  }
}

const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const monthStart = (offset: number) => {
  const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 10);
};

/** Sample package / billing rows (test database only). */
async function addPackageSamples() {
  const q = async (s: ReturnType<typeof sql>) => (await db.execute(s)).rows as any[];
  const tpl = Object.fromEntries((await q(sql`select id, key, modules, limits from pkg_templates`)).map((t) => [t.key, t]));
  const co = Object.fromEntries((await q(sql`select id, name from companies where name like '[TEST]%'`)).map((c) => [c.name, c.id]));
  const [sm] = await q(sql`select id, username from users where role = 'super_master' order by id limit 1`);
  const has = async (id: number) => (await q(sql`select 1 from pkg_company_packages where company_id = ${id}`)).length > 0;
  const pkg = async (name: string, key: string, status: string, from: string | null, to: string | null, extra: { modules?: string[]; limits?: object; stopped?: string } = {}) => {
    const id = co[name]; const t = tpl[key];
    if (!id || (await has(id))) return null;
    const approved = status === "active";
    await db.execute(sql`insert into pkg_company_packages
      (company_id, template_id, requested_template_id, status, valid_from, valid_to, modules, limits, template_modules, template_limits,
       codes_stopped, codes_stopped_reason, reject_reason, decided_at, decided_by_user_id)
      values (${id}, ${approved ? t.id : null}, ${t.id}, ${status}, ${from}, ${to},
       ${JSON.stringify(approved ? extra.modules ?? t.modules : [])}::jsonb, ${JSON.stringify(approved ? extra.limits ?? t.limits : {})}::jsonb,
       ${approved ? JSON.stringify(t.modules) : null}::jsonb, ${approved ? JSON.stringify(t.limits) : null}::jsonb,
       ${!!extra.stopped}, ${extra.stopped ?? null}, ${status === "rejected" ? "Test: company details could not be checked" : null},
       ${status === "pending" ? null : new Date().toISOString()}, ${status === "pending" ? null : sm.id})`);
    console.log(`${name}: sample package added (${key}, ${status}).`);
    return id;
  };

  const starter = await pkg("[TEST] Starter Co", "starter", "active", day(-60), day(300),
    { modules: ["warranty", "duplicate_detection"], limits: { products: 15, skus: 10, users: 5, plants: 1 } });
  if (starter) {
    await db.execute(sql`insert into pkg_deals (company_id, effective_from, software_monthly, code_mode, pack_size, pack_price, extra_code_rate, reason, created_by_user_id)
      values (${starter}, ${monthStart(-2)}, 12000, 'pack', 100000, 10000, 0.12, 'Test deal', ${sm.id})`);
    await db.execute(sql`insert into pkg_extras (company_id, label, amount, frequency, start_date) values (${starter}, 'Hosting', 2000, 'monthly', ${monthStart(-2)})`);
    const [m] = await q(sql`insert into pkg_machines (company_id, name, type, serial_no, installed_on, machine_price, station_monthly, amc_amount, amc_first_due)
      values (${starter}, 'Line 1 printer', 'print', 'TEST-SN-1', ${day(-40)}, 150000, 4999, 12000, ${day(-365 + 5)}) returning id`);
    await db.execute(sql`insert into pkg_station_keys (company_id, machine_id, key_prefix, key_hash) values (${starter}, ${m.id}, 'stk_ab12', 'test-hash-never-shown')`);
    await db.execute(sql`insert into pkg_statements (company_id, month, status, lines, subtotal, gst, total)
      values (${starter}, ${monthStart(-1)}, 'final', ${JSON.stringify([{ label: "Software", amount: 12000 }, { label: "QR pack", amount: 10000 }])}::jsonb, 22000, 3960, 25960)`);
    await db.execute(sql`insert into pkg_payments (company_id, received_on, amount, mode, reference, created_by_user_id) values (${starter}, ${day(-10)}, 20000, 'neft_rtgs', 'UTR-TEST-1', ${sm.id})`);
    await db.execute(sql`insert into pkg_adjustments (company_id, month, amount, reason, created_by_user_id) values (${starter}, ${monthStart(-1)}, -500, 'Test discount', ${sm.id})`);
    await db.execute(sql`insert into pkg_history (company_id, area, action, before, after, reason, user_id, username)
      values (${starter}, 'package', 'Products limit 3 -> 15', '{"products":3}'::jsonb, '{"products":15}'::jsonb, 'Test reason', ${sm.id}, ${sm.username})`);
    await db.execute(sql`insert into pkg_email_log (company_id, kind, to_email, subject, status, related_month)
      values (${starter}, 'statement', 'starter.admin@test.invalid', 'Test statement', 'sent', ${monthStart(-1)})`);
  }
  // An Operator in the Starter company (to test that billing is hidden from other users).
  const starterId = co["[TEST] Starter Co"];
  if (starterId && !(await q(sql`select 1 from users where username = 'test_starter_op'`)).length) {
    const [admin] = await q(sql`select password_hash from users where username = 'test_starter_admin'`);
    await db.insert(usersTable).values({ username: "test_starter_op", email: "starter.op@test.invalid", passwordHash: admin.password_hash, role: "operator", companyId: starterId });
    console.log("[TEST] Starter Co: operator test_starter_op / test123 added.");
  }
  await pkg("[TEST] Growth Co", "growth", "active", day(-345), day(20));
  await pkg("[TEST] Enterprise Co", "enterprise", "active", day(-30), day(335), { stopped: "Test: payment overdue" });
  await pkg("[TEST] Expired Co", "enterprise", "active", day(-375), day(-10));
  await pkg("[TEST] Pending Co", "growth", "pending", null, null);
  await pkg("[TEST] Rejected Co", "starter", "rejected", null, null);
  await db.execute(sql`insert into pkg_history (template_id, area, action, reason, user_id, username)
    select ${tpl.growth.id}, 'template', 'Test template change', 'Test reason', ${sm.id}, ${sm.username}
    where not exists (select 1 from pkg_history where area = 'template')`);
}

main()
  .then(addPackageSamples)
  .then(() => pool.end())
  .catch(async (err) => {
    console.error(err.message || err);
    await pool.end();
    process.exit(1);
  });
