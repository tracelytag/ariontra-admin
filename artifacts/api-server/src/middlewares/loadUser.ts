import type { RequestHandler } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { readSession, type SessionInfo } from "../lib/auth-sessions.js";

export const loadUser: RequestHandler = async (req, res, next) => {
  let userIdRaw = req.signedCookies?.["connect.sid"];

  // Phase S / S1 (owner approved 15/12/2026): the Bearer fallback below is switched off. It mapped ANY
  // "Bearer <text>" to a real user (text containing "supermaster" = Super Master) with no password.
  // The mobile app and EXE are work in progress and do not use it; they will get proper keys later.
  /*
  // Fallback for API clients sending Bearer Token
  if (!userIdRaw) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.substring(7).trim();
      if (token) {
        // Map the token to a user in the database
        let username = "demo_op";
        const supermasterUsername = process.env.SUPERMASTER_USERNAME || "supermaster";
        if (token.toLowerCase().includes("supermaster") || token.toLowerCase().includes("super_master") || token.toLowerCase().includes(supermasterUsername.toLowerCase())) {
          username = supermasterUsername;
        } else if (token.toLowerCase().includes("master")) {
          username = "master";
        } else if (token.toLowerCase().includes("admin")) {
          username = "demo_admin";
        }
        const [user] = await db
          .select()
          .from(usersTable)
          .where(eq(usersTable.username, username));
        if (user) {
          if (!user.isActive) {
            next();
            return;
          }
          req.user = {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role as "super_master" | "master" | "client_admin" | "operator",
            companyId: user.companyId,
            isActive: user.isActive,
            enabledModules: user.enabledModules,
          };
          next();
          return;
        }
      }
    }
  }
  */

  // Security fix M1 (owner 15/12/2026): the cookie holds a session token checked against pkg_sessions (ended on
  // logout, password change, user switched off; 7 days at most). A bare user number is no longer accepted.
  // (was: const userId = userIdRaw ? parseInt(userIdRaw, 10) : undefined;)
  void userIdRaw;
  let session: SessionInfo | null = null;
  try {
    session = await readSession(req);
  } catch (err) {
    req.log?.error({ err }, "session lookup failed");
  }
  const userId = session?.userId;
  if (!userId) {
    next();
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId));
  if (user) {
    if (!user.isActive) {
      res.clearCookie("connect.sid");
    } else {
      req.user = {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role as "super_master" | "master" | "client_admin" | "operator",
        companyId: user.companyId,
        isActive: user.isActive,
        enabledModules: user.enabledModules,
        sessionId: session!.sessionId,
        impersonatedBy: session!.impersonatedBy,
      };
    }
  }
  next();
};
