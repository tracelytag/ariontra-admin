// From Dhyey's production code (owner, 16/12/2026): only 3 authorized emails may hold the super_master role.
// Changes for this branch: OTP with crypto.randomInt (security fix C3), and the setup link's base address
// comes from frontendBase() (security fix H1: FRONTEND_URL / ALLOWED_ORIGINS), production falls back to
// Dhyey's https://app.tracelytag.com.
import crypto from "crypto";
import { eq, and, notInArray } from "drizzle-orm";
import { usersTable, passwordResetsTable } from "@workspace/db";
import { sendPasswordResetEmail } from "./mail.js";
import { frontendBase } from "./security.js";

export const SUPERMASTER_ALLOWED_EMAILS = [
  "dhyey2112004@gmail.com",
  "parthpd006@gmail.com",
  "keval.j.patel9978@gmail.com",
] as const;

export const SUPERMASTER_OTP_RECIPIENT =
  process.env.SUPERMASTER_OTP_EMAIL || "ariontra.team@gmail.com";

export const UNSET_PASSWORD_SENTINEL = "__PASSWORD_NOT_SET__";

export function isAllowedSupermasterEmail(email?: string | null): boolean {
  if (!email) return false;
  return SUPERMASTER_ALLOWED_EMAILS.includes(
    email.trim().toLowerCase() as (typeof SUPERMASTER_ALLOWED_EMAILS)[number]
  );
}

/** True when the account has no real (bcrypt) password yet. */
export function isPasswordUnset(passwordHash: string | null | undefined): boolean {
  return !passwordHash || passwordHash === UNSET_PASSWORD_SENTINEL || !passwordHash.startsWith("$2");
}

/**
 * Ensures ONLY the 3 authorized emails hold the super_master role, removes any
 * legacy/unauthorized super_master accounts, creates missing authorized accounts
 * without a fixed password, and emails a password-setup link to any new
 * super_master account that hasn't set a password yet.
 *
 * NOTE (owner, 16/12/2026): the deletes below are kept exactly as in Dhyey's code for now and will be
 * reviewed at the end (option: switch the accounts off instead of deleting them).
 */
export async function ensureSupermasterAccounts(dbInstance: any): Promise<void> {
  // Remove any legacy or unauthorized super_master accounts and deprecated master role accounts
  await dbInstance
    .delete(usersTable)
    .where(eq(usersTable.role, "master"));

  await dbInstance
    .delete(usersTable)
    .where(
      and(
        eq(usersTable.role, "super_master"),
        notInArray(usersTable.email, [...SUPERMASTER_ALLOWED_EMAILS])
      )
    );

  const isProduction = process.env.NODE_ENV === "production" || !!process.env.VERCEL;
  const base = frontendBase(undefined);
  const baseUrl = (isProduction && base === "http://localhost:5173") ? "https://app.tracelytag.com" : base;

  // Ensure each of the 3 allowed emails exists as super_master
  for (const email of SUPERMASTER_ALLOWED_EMAILS) {
    let [user] = await dbInstance
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, email))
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
