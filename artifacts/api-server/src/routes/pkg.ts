/**
 * Packages & billing API (new, additive). Everything lives under /api/pkg/...
 * Old routes are not touched. See BACKEND-HANDOFF.md.
 *
 * Phase 0: only a health check, Super Master only. Phase 1: tables (no new routes).
 */
import { Router, type IRouter } from "express";
import { requireRole } from "../lib/session.js";
import { PKG_TABLES } from "../lib/pkg-tables.js";

const router: IRouter = Router();

router.get("/pkg/health", requireRole("super_master"), (_req, res): void => {
  res.json({ ok: true, module: "pkg", phase: 1, tables: PKG_TABLES.map((t) => t.name) });
});

export default router;
