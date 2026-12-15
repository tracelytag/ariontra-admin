/**
 * Packages & billing: creates the NEW pkg_* tables at server start with
 * CREATE TABLE IF NOT EXISTS (so Docker, where `db push` does not run, works too).
 * The same tables are also defined in lib/db/src/schema/pkg*.ts for `db push`.
 *
 * Rules: only new tables named pkg_*; never ALTER / DROP / rename an existing table.
 * Runs in its own try/catch: a failure here is logged and never stops the server
 * or the old bootstrap.
 *
 * Phase 0: the list is empty. Phase 1 adds the tables here.
 */
import type { SQL } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger.js";

export const PKG_TABLES: { name: string; create: SQL }[] = [];

export async function ensurePkgTables(): Promise<void> {
  for (const t of PKG_TABLES) {
    if (!t.name.startsWith("pkg_")) {
      logger.error({ table: t.name }, "pkg: refusing to create a table without the pkg_ prefix");
      continue;
    }
    try {
      await db.execute(t.create);
    } catch (err) {
      logger.warn({ err, table: t.name }, "pkg: could not create table (server continues)");
    }
  }
}
