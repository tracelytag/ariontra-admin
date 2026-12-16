// Customer verify page: email OTP (Dhyey's production code, owner 16/12/2026; email stays OPTIONAL).
// The public page already called POST /api/auth/send-otp and /api/auth/verify-otp { email, otp }, but the
// server had no customer branch, so the email code never worked.
//
// Change from Dhyey's code: his cookie held the OTP itself ({"email","otp"}); a signed cookie can be read by the
// person holding it, so the code could be copied from the browser. Here the cookie holds only
// HMAC(SESSION_SECRET, email|otp|expiry), so the code cannot be read back from it.
import crypto from "crypto";
import type { Request, Response } from "express";

export const CUSTOMER_OTP_COOKIE = "customer_otp";
export const CUSTOMER_VERIFIED_COOKIE = "customer_email_verified";
const OTP_MS = 5 * 60 * 1000;
const VERIFIED_MS = 10 * 60 * 1000;

const secret = () => process.env["SESSION_SECRET"] ?? "dev-insecure-secret";
const mac = (email: string, otp: string, exp: number) =>
  crypto.createHmac("sha256", secret()).update(`${email}|${otp}|${exp}`).digest("hex");
const isProd = () => process.env.NODE_ENV === "production" || !!process.env.VERCEL;
const cookieOpts = (maxAge: number) => ({ signed: true, httpOnly: true, maxAge, secure: isProd(), sameSite: "lax" as const });

export const normEmail = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
export const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export function newCustomerOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/** Remembers (in a signed cookie) that this OTP was sent to this email. */
export function setCustomerOtp(res: Response, email: string, otp: string): void {
  const exp = Date.now() + OTP_MS;
  res.cookie(CUSTOMER_OTP_COOKIE, JSON.stringify({ email, exp, h: mac(email, otp, exp) }), cookieOpts(OTP_MS));
}

/** Checks the code. Right: sets the "email verified" cookie (10 minutes). */
export function checkCustomerOtp(req: Request, res: Response, email: string, otp: string): { ok: true } | { error: string } {
  const raw = req.signedCookies?.[CUSTOMER_OTP_COOKIE];
  if (!raw) return { error: "Verification code expired or not requested. Please request a new code." };
  let p: { email: string; exp: number; h: string };
  try { p = JSON.parse(raw); } catch { return { error: "Invalid verification session. Please request a new code." }; }
  if (!p || typeof p.exp !== "number" || Date.now() > p.exp) {
    res.clearCookie(CUSTOMER_OTP_COOKIE);
    return { error: "Verification code has expired. Please request a new code." };
  }
  const a = Buffer.from(mac(email, otp, p.exp)), b = Buffer.from(String(p.h || ""));
  if (p.email !== email || !/^\d{6}$/.test(otp) || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { error: "Incorrect OTP code. Please try again." };
  }
  res.clearCookie(CUSTOMER_OTP_COOKIE);
  res.cookie(CUSTOMER_VERIFIED_COOKIE, JSON.stringify({ email, verifiedAt: Date.now() }), cookieOpts(VERIFIED_MS));
  return { ok: true };
}

/** The email this browser verified in the last 10 minutes ("" if none). */
export function verifiedCustomerEmail(req: Request): string {
  const raw = req.signedCookies?.[CUSTOMER_VERIFIED_COOKIE];
  if (!raw) return "";
  try {
    const v = JSON.parse(raw);
    return Date.now() - Number(v?.verifiedAt || 0) <= VERIFIED_MS ? normEmail(v?.email) : "";
  } catch {
    return "";
  }
}
