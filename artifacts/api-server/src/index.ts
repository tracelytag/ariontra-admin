import path from "path";
import * as dotenv from "dotenv";

// Dhyey (16/12/2026): load .env from the current folder or the workspace root before other imports read process.env
dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });

import app from './app.js';
import { logger } from './lib/logger.js';
import { bootstrapDatabase } from './lib/bootstrap.js';
import { verifySmtpStartup } from './lib/mail.js';
import { ensurePkgTables } from './lib/pkg-tables.js';
import { startPkgJobs } from './lib/pkg-jobs.js';

const rawPort = process.env["PORT"] || "3000";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function start() {
  await bootstrapDatabase();
  await verifySmtpStartup(); // Dhyey (16/12/2026): logs whether email sending works; never stops the server
  // Packages & billing: new pkg_* tables only; never stops the server.
  await ensurePkgTables().catch((err) => logger.warn({ err }, "pkg: table setup skipped"));
  startPkgJobs(); // Packages Phase 4: hourly check (PKG_JOBS=off turns it off)

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }

    logger.info({ port }, "Server listening");
  });
}

start().catch((err) => {
  logger.error({ err }, "Startup failure");
  process.exit(1);
});
