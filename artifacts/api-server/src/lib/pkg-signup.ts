/**
 * Sign-up is ALWAYS pending (owner 15/12/2026, security fix H4): a company made by POST /auth/register gets a
 * "pending" package row at once, so its users cannot sign in until the Super Master approves it, even when no
 * package request follows. The person who signed up gets a signed `pkg_signup` cookie (1 hour) so the sign-up page
 * can still send the package request (POST /api/pkg/my/request) while their sign-in is off.
 */
import type { Request, Response } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { applyPackage } from "./pkg-enforce.js";
import { isProductionEnv } from "./security.js";

export const SIGNUP_COOKIE = "pkg_signup";

export async function markSignupPending(res: Response, companyId: number, user: { id: number; username: string }): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`insert into pkg_company_packages (company_id, requested_template_id, status) values (${companyId}, null, 'pending')
      on conflict (company_id) do nothing`);
    await tx.execute(sql`insert into pkg_history (company_id, area, action, user_id, username)
      values (${companyId}, 'request', ${`${user.username} signed up (waiting for approval)`}, ${user.id}, ${user.username})`);
    await applyPackage(tx, companyId, user);
  });
  res.cookie(SIGNUP_COOKIE, String(user.id), {
    signed: true, httpOnly: true, maxAge: 60 * 60 * 1000, secure: isProductionEnv(), sameSite: "lax",
  });
}

/** The person who just signed up (from the signed cookie), even though their sign-in is off. */
export async function signupUser(req: Request): Promise<{ id: number; username: string; role: string; companyId: number | null } | null> {
  const raw = req.signedCookies?.[SIGNUP_COOKIE];
  const id = Number(raw);
  if (!raw || !Number.isInteger(id) || id <= 0) return null;
  const r = (await db.execute(sql`select id, username, role, company_id from users where id = ${id}`)).rows[0] as Record<string, any> | undefined;
  return r ? { id: r.id, username: r.username, role: r.role, companyId: r.company_id } : null;
}
