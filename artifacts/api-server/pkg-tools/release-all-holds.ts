/**
 * Packages Phase 4 EMERGENCY UNDO: gives back everything Phase 4 took away (sign-in and modules recorded in
 * pkg_holds) and marks those holds released. Use it together with PKG_ENFORCE=off (or the next hourly check will
 * apply the packages again).
 *
 *   DATABASE_URL=... pnpm --filter @workspace/api-server exec tsx pkg-tools/release-all-holds.ts --yes
 *
 * Without --yes it only counts what it would give back.
 */
import { sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import { releaseAllHolds } from "../src/lib/pkg-enforce.js";

async function main() {
  const [{ holds, users }] = (await db.execute(sql`select count(*)::int as holds, count(distinct user_id)::int as users from pkg_holds where released_at is null`)).rows as { holds: number; users: number }[];
  if (!process.argv.includes("--yes")) {
    console.log(`Would give back ${holds} holds for ${users} users. Run again with --yes to do it.`);
    return;
  }
  const r = await releaseAllHolds();
  console.log(`Given back: ${r.holds} holds for ${r.users} users. Set PKG_ENFORCE=off so the hourly check does not apply them again.`);
}

main().then(() => pool.end()).catch(async (err) => { console.error(err.message || err); await pool.end(); process.exit(1); });
