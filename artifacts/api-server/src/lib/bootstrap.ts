import { db, usersTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { seedDatabase } from "./db-reset.js";
import { ensureSupermasterAccounts } from "./supermasters.js";
import { logger } from "./logger.js";
import path from "path";
import fs from "fs";

export async function bootstrapDatabase(): Promise<void> {
  try {
    const candidates = [
      path.resolve(process.cwd(), "lib/db/drizzle"),
      path.resolve(process.cwd(), "../lib/db/drizzle"),
      path.resolve(process.cwd(), "../../lib/db/drizzle"),
      "/app/lib/db/drizzle",
    ];

    const migrationsFolder = candidates.find((p) => fs.existsSync(p));

    if (migrationsFolder) {
      // A failed migration no longer skips everything below (tables, seed, Super Masters) (Dhyey / owner, 16/12/2026).
      // It happens e.g. on a database made with `db push` ("relation already exists").
      try {
        logger.info({ migrationsFolder }, "Applying pending database migrations...");
        await migrate(db, { migrationsFolder });
        logger.info("Database migrations applied successfully.");
      } catch (migErr: any) {
        logger.warn({ err: migErr?.message || migErr }, "Migration notice (continuing bootstrap)");
      }
    }

    // Ensure password_resets table exists
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "password_resets" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "token" text NOT NULL UNIQUE,
        "otp_code" text NOT NULL,
        "expires_at" text NOT NULL,
        "used" boolean DEFAULT false NOT NULL,
        "created_at" text NOT NULL
      );
    `);

    // Ensure marketed_by table exists (Dhyey / owner, 16/12/2026): it is in lib/db/src/schema/marketedBy.ts but not in the
    // first migration, so a database made only from migrations had no Marketed By table. Same columns as the schema.
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "marketed_by" (
        "id" serial PRIMARY KEY NOT NULL,
        "company_id" integer REFERENCES "companies"("id") ON DELETE CASCADE,
        "name" text NOT NULL,
        "email" text,
        "phone" text,
        "address" text,
        "gstin" text,
        "pan" text,
        "cin" text,
        "fssai_license_no" text,
        "drug_license_no" text,
        "created_at" text NOT NULL
      );
    `);

    // Check if initial users exist
    const [result] = await db.select({ count: sql<number>`count(*)` }).from(usersTable);
    const count = Number(result?.count || 0);

    if (count === 0) {
      logger.info("No users found in database. Running initial system bootstrap & seed...");
      await seedDatabase(db);
      logger.info("System bootstrap completed successfully.");
    }

    // Always enforce the 3 authorized supermaster accounts & remove legacy supermaster / master accounts (Dhyey / owner, 16/12/2026).
    // Runs after the empty-database seed (Dhyey ran it before, which made a fresh database skip the demo seed).
    await ensureSupermasterAccounts(db);
  } catch (err: any) {
    logger.warn({ err }, "Database bootstrap notice (system will continue)");
  }
}
