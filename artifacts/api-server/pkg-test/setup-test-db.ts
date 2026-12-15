/**
 * Packages work, Phase 0: fill a TEST database with the normal demo data plus
 * five sample companies (Starter, Growth, Enterprise, Expired, Legacy).
 *
 * Safety: refuses to run unless the database name contains "test".
 * It only INSERTS rows (never deletes or updates) and can be run again safely:
 * it skips what already exists.
 *
 * Run (after `pnpm --filter @workspace/db run push` on the same DATABASE_URL):
 *   DATABASE_URL=postgresql://.../ariontra_pkg_test pnpm --filter @workspace/api-server exec tsx pkg-test/setup-test-db.ts
 */
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { db, pool, usersTable, companiesTable } from "@workspace/db";
import { seedDatabase } from "../src/lib/db-reset.js";

const SAMPLE_COMPANIES = [
  { key: "starter", name: "[TEST] Starter Co", plan: "standard", expiresInDays: 365 },
  { key: "growth", name: "[TEST] Growth Co", plan: "standard", expiresInDays: 365 },
  { key: "enterprise", name: "[TEST] Enterprise Co", plan: "enterprise", expiresInDays: 365 },
  { key: "expired", name: "[TEST] Expired Co", plan: "enterprise", expiresInDays: -10 },
  // Legacy = a company exactly as old companies are today (default columns).
  { key: "legacy", name: "[TEST] Legacy Co", plan: null, expiresInDays: null },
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

main()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error(err.message || err);
    await pool.end();
    process.exit(1);
  });
