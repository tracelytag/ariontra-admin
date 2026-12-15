/**
 * Security fix M1 (owner 15/12/2026): sign-in sessions kept on the server (table pkg_sessions).
 *
 * Before: the login cookie "connect.sid" held only the user's number, signed. The server could not end it: logout
 * only cleared the browser's copy, a password change did nothing, and a copied cookie worked for ever.
 * Now: the cookie holds "v2.<long random token>" (signed as before); the table keeps only the token's SHA-256 hash,
 * when it ends (7 days) and whether it was ended. Old cookies (a bare number) are no longer accepted: everyone signs
 * in once more after this is deployed (owner's choice).
 *
 * The email-OTP step uses the same table (kind 'otp'): the OTP is stored hashed, ends after 5 minutes and allows
 * 5 tries. Before, the OTP travelled inside the temp_otp cookie, where anyone signing in could read it.
 */
import crypto from "node:crypto";
import type { Request, Response } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { isProductionEnv } from "./security.js";

export const SESSION_COOKIE = "connect.sid";
export const OTP_COOKIE = "temp_otp";
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const OTP_MS = 5 * 60 * 1000;
const OTP_MAX_TRIES = 5;
const PREFIX = "v2.";

const sha = (v: string) => crypto.createHash("sha256").update(v).digest("hex");
const newToken = () => crypto.randomBytes(32).toString("base64url");
const cookieOpts = (maxAge: number) => ({ signed: true, httpOnly: true, maxAge, secure: isProductionEnv(), sameSite: "lax" as const });
const meta = (req: Request) => ({ ip: (req.ip ?? "").slice(0, 100) || null, ua: String(req.get("user-agent") ?? "").slice(0, 300) || null });

function tokenFrom(raw: unknown): string | null {
  return typeof raw === "string" && raw.startsWith(PREFIX) && raw.length > PREFIX.length + 20 ? raw.slice(PREFIX.length) : null;
}

/** Signs the user in: a new session row + the cookie. */
export async function startSession(req: Request, res: Response, userId: number, o: { impersonatedBy?: number | null } = {}): Promise<void> {
  const token = newToken();
  const m = meta(req);
  await db.execute(sql`insert into pkg_sessions (token_hash, user_id, kind, impersonated_by, ip, user_agent, expires_at)
    values (${sha(token)}, ${userId}, 'login', ${o.impersonatedBy ?? null}, ${m.ip}, ${m.ua}, ${new Date(Date.now() + SESSION_MS).toISOString()})`);
  res.cookie(SESSION_COOKIE, PREFIX + token, cookieOpts(SESSION_MS));
}

export type SessionInfo = { sessionId: number; userId: number; impersonatedBy: number | null };

/** The live session of this request's cookie, or null (no cookie, unknown, ended or expired). */
export async function readSession(req: Request): Promise<SessionInfo | null> {
  const token = tokenFrom(req.signedCookies?.[SESSION_COOKIE]);
  if (!token) return null;
  const r = (await db.execute(sql`select id, user_id, impersonated_by, last_seen_at from pkg_sessions
    where token_hash = ${sha(token)} and kind = 'login' and revoked_at is null and expires_at > now()`)).rows[0] as Record<string, any> | undefined;
  if (!r) return null;
  // Remember when it was last used (at most every 5 minutes, to keep writes low).
  if (Date.now() - new Date(r.last_seen_at).getTime() > 5 * 60 * 1000) {
    db.execute(sql`update pkg_sessions set last_seen_at = now() where id = ${r.id}`).catch(() => {});
  }
  return { sessionId: Number(r.id), userId: Number(r.user_id), impersonatedBy: r.impersonated_by == null ? null : Number(r.impersonated_by) };
}

/** Ends one session (logout, impersonation switch). */
export async function endSession(sessionId: number | undefined | null): Promise<void> {
  if (!sessionId) return;
  await db.execute(sql`update pkg_sessions set revoked_at = now() where id = ${sessionId} and revoked_at is null`);
}

/** Ends every session of a user (password changed or reset, user switched off), except `keep`. */
export async function endUserSessions(userId: number, keep?: number | null): Promise<void> {
  await db.execute(sql`update pkg_sessions set revoked_at = now()
    where user_id = ${userId} and revoked_at is null ${keep ? sql`and id <> ${keep}` : sql``}`);
}

/** Email-OTP step: stores the OTP hashed (5 minutes, 5 tries) and gives the browser only a random token. */
export async function startOtp(req: Request, res: Response, userId: number, otp: string): Promise<void> {
  const token = newToken();
  const m = meta(req);
  await db.execute(sql`insert into pkg_sessions (token_hash, user_id, kind, otp_hash, ip, user_agent, expires_at)
    values (${sha(token)}, ${userId}, 'otp', ${sha(`${token}:${otp}`)}, ${m.ip}, ${m.ua}, ${new Date(Date.now() + OTP_MS).toISOString()})`);
  res.cookie(OTP_COOKIE, PREFIX + token, cookieOpts(OTP_MS));
}

/** Checks the OTP. Right: the OTP step ends and the user id is returned. Wrong: a plain message. */
export async function checkOtp(req: Request, otp: unknown): Promise<{ userId: number } | { error: string }> {
  const token = tokenFrom(req.signedCookies?.[OTP_COOKIE]);
  if (!token) return { error: "Session expired or OTP request invalid. Please log in again." };
  const r = (await db.execute(sql`select id, user_id, otp_hash, otp_tries from pkg_sessions
    where token_hash = ${sha(token)} and kind = 'otp' and revoked_at is null and expires_at > now()`)).rows[0] as Record<string, any> | undefined;
  if (!r) return { error: "Session expired or OTP request invalid. Please log in again." };
  if (Number(r.otp_tries) >= OTP_MAX_TRIES) {
    await endSession(Number(r.id));
    return { error: "Too many wrong codes. Please log in again." };
  }
  const sent = typeof otp === "string" ? otp.trim() : typeof otp === "number" ? String(otp) : "";
  const a = Buffer.from(sha(`${token}:${sent}`)), b = Buffer.from(String(r.otp_hash));
  if (!sent || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await db.execute(sql`update pkg_sessions set otp_tries = otp_tries + 1 where id = ${r.id}`);
    return { error: "Incorrect OTP code. Please try again." };
  }
  await endSession(Number(r.id)); // one use only
  return { userId: Number(r.user_id) };
}

/** Housekeeping (hourly check): drop rows that ended more than 30 days ago. */
export async function pruneSessions(): Promise<void> {
  await db.execute(sql`delete from pkg_sessions where expires_at < now() - interval '30 days'`);
}
