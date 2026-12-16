// From Dhyey's production code (owner, 16/12/2026): only the authorized emails (SUPERMASTER_EMAILS) may hold the super_master role.
// Changes for this branch: OTP with crypto.randomInt (security fix C3), and the setup link's base address
// comes from frontendBase() (security fix H1: FRONTEND_URL / ALLOWED_ORIGINS), production falls back to
// Dhyey's https://app.tracelytag.com.
import crypto from "crypto";
import { eq, and, notInArray, sql } from "drizzle-orm";
import { usersTable, passwordResetsTable } from "@workspace/db";
import { sendPasswordResetEmail } from "./mail.js";
import { frontendBase } from "./security.js";

// Owner 16/12/2026: the emails live in the server settings, not in the code.
//   SUPERMASTER_EMAILS     comma-separated list of the authorized Super Master emails
//   SUPERMASTER_OTP_EMAIL  inbox that receives the Super Master sign-in OTP (empty = the Super Master's own email)
// If SUPERMASTER_EMAILS is empty the rule is OFF (nobody is switched off or blocked; a warning is logged), so a
// missing setting can never lock every Super Master out.
// (was: the 3 emails and the team inbox written here in the code)
export function supermasterEmails(): string[] {
  return (process.env.SUPERMASTER_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

export function supermasterRuleOn(): boolean {
  return supermasterEmails().length > 0;
}

/** Where the Super Master sign-in OTP goes. */
export function supermasterOtpRecipient(ownEmail: string): string {
  return (process.env.SUPERMASTER_OTP_EMAIL || "").trim() || ownEmail;
}

export const UNSET_PASSWORD_SENTINEL = "__PASSWORD_NOT_SET__";

export function isAllowedSupermasterEmail(email?: string | null): boolean {
  if (!supermasterRuleOn()) return true; // rule off: every Super Master is allowed, as before
  if (!email) return false;
  return supermasterEmails().includes(email.trim().toLowerCase());
}

/** True when the account has no real (bcrypt) password yet. */
export function isPasswordUnset(passwordHash: string | null | undefined): boolean {
  return !passwordHash || passwordHash === UNSET_PASSWORD_SENTINEL || !passwordHash.startsWith("$2");
}

/**
 * Ensures ONLY the authorized emails (SUPERMASTER_EMAILS) hold an active super_master role, switches off any
 * other super_master account and the old "master" accounts, creates missing authorized accounts without a
 * fixed password, and emails a password-setup link to any super_master account that hasn't set a password yet.
 *
 * Owner 16/12/2026: accounts are SWITCHED OFF (is_active = false), never deleted, so nothing is lost. To bring a
 * Super Master back, add the email to SUPERMASTER_EMAILS and restart. (was, in Dhyey's code: DELETE of those users)
 */
export async function ensureSupermasterAccounts(dbInstance: any): Promise<void> {
  const allowed = supermasterEmails();
  if (allowed.length === 0) {
    console.warn("[Supermaster] SUPERMASTER_EMAILS is not set: the 3-Super-Master rule is OFF (nobody switched off or created).");
    return;
  }

  // Switch off the old "master" accounts (the role was removed) and any super_master not on the list.
  // (was: .delete(usersTable).where(eq(usersTable.role, "master")) and the same delete for other super_masters)
  await dbInstance
    .update(usersTable)
    .set({ isActive: false })
    .where(and(eq(usersTable.role, "master"), eq(usersTable.isActive, true)));

  await dbInstance
    .update(usersTable)
    .set({ isActive: false })
    .where(
      and(
        eq(usersTable.role, "super_master"),
        eq(usersTable.isActive, true),
        notInArray(sql`lower(${usersTable.email})`, allowed)
      )
    );

  const isProduction = process.env.NODE_ENV === "production" || !!process.env.VERCEL;
  const base = frontendBase(undefined);
  const baseUrl = (isProduction && base === "http://localhost:5173") ? "https://app.tracelytag.com" : base;

  // Ensure each allowed email exists as an active super_master
  for (const email of allowed) {
    let [user] = await dbInstance
      .select()
      .from(usersTable)
      .where(sql`lower(${usersTable.email}) = ${email}`)
      .limit(1);

    if (!user) {
      [user] = await dbInstance
        .insert(usersTable)
        .values({
          username: email,
          email,
          phone: null,
          passwordHash: UNSET_PASSWORD_SENTINEL,
          role: "super_master",
          companyId: null,
          isActive: true,
        })
        .returning();
    } else if (user.role !== "super_master" || user.companyId !== null || !user.isActive) {
      [user] = await dbInstance
        .update(usersTable)
        .set({
          role: "super_master",
          companyId: null,
          isActive: true,
        })
        .where(eq(usersTable.id, user.id))
        .returning();
    }

    // If password is not set yet, send a one-time setup email (deduplicated across replicas)
    if (user && isPasswordUnset(user.passwordHash)) {
      try {
        const existingTokens = await dbInstance
          .select()
          .from(passwordResetsTable)
          .where(and(eq(passwordResetsTable.userId, user.id), eq(passwordResetsTable.used, false)));

        const hasActiveToken = existingTokens.some(
          (r: any) => new Date(r.expiresAt).getTime() > Date.now()
        );

        if (!hasActiveToken) {
          const token = crypto.randomBytes(32).toString("hex");
          const otpCode = crypto.randomInt(100000, 1000000).toString(); // was Math.random (C3)
          const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

          await dbInstance.insert(passwordResetsTable).values({
            userId: user.id,
            token,
            otpCode,
            expiresAt,
            used: false,
          });

          const setupUrl = `${baseUrl}/reset-password?token=${token}`;
          try {
            await sendPasswordResetEmail(email, setupUrl, otpCode, { throwOnError: true });
            console.log(`[Supermaster Setup] Sent password setup email to ${email}`);
          } catch (mailErr) {
            await dbInstance
              .delete(passwordResetsTable)
              .where(eq(passwordResetsTable.token, token));
            throw mailErr;
          }
        }
      } catch (err) {
        console.warn(`[Supermaster Setup] Failed to send password setup email to ${email}:`, err);
      }
    }
  }
}
