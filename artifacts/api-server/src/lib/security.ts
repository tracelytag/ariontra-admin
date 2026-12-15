/**
 * Phase S (owner approved 15/12/2026): security fixes for old code. See PACKAGES-PLAN.md S1–S7.
 * Switches (server settings):
 *   SESSION_SECRET   must be set (and not the dev default) in production, or the server will not start.
 *   ALLOWED_ORIGINS  comma list of web addresses that may call the API from a browser
 *                    (e.g. https://admin.example.com). Not set: only localhost.
 *   ALLOW_DB_RESET   "on" lets the Super Master use "Reset database" / "Reset ID sequence" (test machines only).
 */
import type { RequestHandler } from "express";

const DEV_SECRET = "dev-insecure-secret";

export function isProductionEnv(): boolean {
  return process.env.NODE_ENV === "production" || !!process.env.VERCEL;
}

/** S4: refuse to start in production with a missing or default session secret. */
export function assertSessionSecret(): void {
  const s = process.env["SESSION_SECRET"];
  if (!isProductionEnv()) return;
  if (!s || s === DEV_SECRET || s.length < 24) {
    throw new Error(
      "SESSION_SECRET is missing, too short (under 24 characters) or the dev default. " +
        "Set a long random SESSION_SECRET on the server before starting it in production.",
    );
  }
}

/** CORS: only listed origins (plus localhost) may call the API with cookies from a browser. */
export function corsOrigin(
  origin: string | undefined,
  cb: (err: Error | null, allow?: boolean) => void,
): void {
  if (!origin) return cb(null, true); // same-origin, curl, server-to-server
  const list = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
  if (list.includes(origin.replace(/\/$/, ""))) return cb(null, true);
  try {
    const host = new URL(origin).hostname;
    if (host === "localhost" || host === "127.0.0.1") return cb(null, true);
  } catch {
    /* bad origin: refuse */
  }
  cb(null, false);
}

/** S2: names that hold secrets. Their values never leave the server. */
const SECRET_NAME = /SECRET|PASS|PWD|TOKEN|KEY|DATABASE_URL|DB_URL|PGHOST|PGUSER|PGDATABASE|DSN|CREDENTIAL|PRIVATE|AUTH|COOKIE|SMTP_USER/i;
export const HIDDEN_VALUE = "(hidden on server)";

export function safeEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue;
    out[k] = SECRET_NAME.test(k) || /:\/\/[^/\s]*:[^@/\s]*@/.test(v) ? HIDDEN_VALUE : v;
  }
  return out;
}

/** S3: destructive system actions only when ALLOW_DB_RESET=on. */
export const requireDbResetAllowed: RequestHandler = (_req, res, next) => {
  if ((process.env.ALLOW_DB_RESET || "").toLowerCase() !== "on") {
    res.status(403).json({
      error: "Database reset is switched off on this server. Set ALLOW_DB_RESET=on on a test machine to use it.",
    });
    return;
  }
  next();
};

/**
 * Sign-in limit: 10 failed tries in 15 minutes for one address + one account (username, or user ID for the OTP),
 * and 100 failed tries in 15 minutes for one address in total. Then that address waits until the window ends.
 * Only failed answers (4xx) count. In memory: a server restart clears it.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_ACCOUNT = 10;
const MAX_FAILS_ADDRESS = 100;
const fails = new Map<string, { n: number; until: number }>();

function current(key: string, now: number) {
  const r = fails.get(key);
  if (r && r.until <= now) { fails.delete(key); return undefined; }
  return r;
}
function bump(key: string) {
  const now = Date.now();
  const r = current(key, now);
  if (r) r.n += 1;
  else fails.set(key, { n: 1, until: now + WINDOW_MS });
}

export function signInLimit(name: string): RequestHandler {
  return (req, res, next) => {
    const now = Date.now();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const who = String(body.username ?? body.email ?? body.userId ?? "").trim().toLowerCase().slice(0, 200);
    const kAddr = `${name}|${req.ip}`;
    const kAcct = `${name}|${req.ip}|${who}`;
    const a = current(kAcct, now);
    const b = current(kAddr, now);
    const hit = a && a.n >= MAX_FAILS_ACCOUNT ? a : b && b.n >= MAX_FAILS_ADDRESS ? b : undefined;
    if (hit) {
      const secs = Math.ceil((hit.until - now) / 1000);
      const mins = Math.ceil(secs / 60);
      res.setHeader("Retry-After", String(secs));
      res.status(429).json({ error: `Too many failed tries. Please wait ${mins} minute${mins === 1 ? "" : "s"} and try again.` });
      return;
    }
    res.on("finish", () => {
      if (res.statusCode >= 400 && res.statusCode < 500 && res.statusCode !== 429) {
        bump(kAcct);
        bump(kAddr);
      }
    });
    next();
  };
}

/** For tests only. */
export function _resetSignInLimit(): void {
  fails.clear();
}
