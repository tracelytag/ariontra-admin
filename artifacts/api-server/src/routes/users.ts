import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { eq, desc, or, sql } from "drizzle-orm";
import { db, usersTable, companiesTable } from "@workspace/db";
import { CreateUserBody, UpdateUserBody } from "@workspace/api-zod";
import { requireAuth, requireModule } from '../lib/session.js';
import { startSession, endSession, endUserSessions } from '../lib/auth-sessions.js';
import { isAllowedSupermasterEmail } from '../lib/supermasters.js';

const router: IRouter = Router();



router.post("/users/:id/impersonate", requireAuth, async (req, res): Promise<void> => {
  // Security fix M1: (was: req.signedCookies?.["impersonator_id"], a cookie that never expired)
  const existingImpersonatorId = req.user!.impersonatedBy ? String(req.user!.impersonatedBy) : undefined;
  let realSuperMasterId: number | null = null;

  if (req.user!.role === "super_master") {
    realSuperMasterId = req.user!.id;
  } else if (existingImpersonatorId) {
    const impId = parseInt(existingImpersonatorId, 10);
    const [impUser] = await db.select().from(usersTable).where(eq(usersTable.id, impId));
    if (impUser && impUser.role === "super_master") {
      realSuperMasterId = impUser.id;
    }
  }

  if (!realSuperMasterId) {
    res.status(403).json({ error: "Only super_master can impersonate other users" });
    return;
  }

  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const targetUserId = parseInt(rawId || "", 10);
  if (isNaN(targetUserId)) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }

  const [targetUser] = await db.select().from(usersTable).where(eq(usersTable.id, targetUserId));
  if (!targetUser) {
    res.status(404).json({ error: "Target user not found" });
    return;
  }

  if (!targetUser.isActive) {
    res.status(400).json({ error: "Cannot impersonate an inactive user" });
    return;
  }

  const isProduction = process.env.NODE_ENV === "production" || !!process.env.VERCEL;

  void isProduction;
  // Security fix M1: an impersonation session of the target that remembers the Super Master; the current one ends.
  await endSession(req.user!.sessionId);
  await startSession(req, res, targetUser.id, { impersonatedBy: realSuperMasterId }); // security fix M1: server-side session (was: cookie = user number)

  let companyName: string | null = null;
  let companyUrl: string | null = null;
  if (targetUser.companyId) {
    const [c] = await db
      .select({ name: companiesTable.name, companyUrl: companiesTable.companyUrl })
      .from(companiesTable)
      .where(eq(companiesTable.id, targetUser.companyId));
    companyName = c?.name ?? null;
    companyUrl = c?.companyUrl ?? null;
  }

  const [impUser] = await db.select({ username: usersTable.username }).from(usersTable).where(eq(usersTable.id, realSuperMasterId));

  res.json({
    id: targetUser.id,
    username: targetUser.username,
    email: targetUser.email,
    role: targetUser.role,
    companyId: targetUser.companyId,
    companyName,
    companyUrl,
    isActive: targetUser.isActive,
    enabledModules: targetUser.enabledModules,
    isImpersonating: true,
    impersonatorUsername: impUser?.username ?? "supermaster",
  });
});

router.put("/users/profile", requireAuth, async (req, res): Promise<void> => {
  const { username, email, phone, currentPassword, password } = req.body;
  if (!email) {
    res.status(400).json({ error: "Email is required" });
    return;
  }

  try {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id));

    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    // Security fix M5: changing the email needs the current password (a stolen sign-in could otherwise move the
    // account to another email and then reset the password), and two accounts may not share an email.
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: "Enter a valid email address" });
      return;
    }
    const emailChanged = email.trim().toLowerCase() !== (user.email || "").trim().toLowerCase();
    // Super Master stays on one of the authorized emails (SUPERMASTER_EMAILS) (Dhyey / owner, 16/12/2026) (else the next server start would delete the account)
    if (emailChanged && user.role === "super_master" && !isAllowedSupermasterEmail(email)) {
      res.status(403).json({ error: "Super Master accounts must use one of the authorized owner emails." });
      return;
    }
    if (emailChanged) {
      if (!currentPassword || !(await bcrypt.compare(String(currentPassword), user.passwordHash))) {
        res.status(400).json({ error: "Enter your current password to change your email" });
        return;
      }
      const [taken] = await db.select({ id: usersTable.id }).from(usersTable)
        .where(sql`lower(${usersTable.email}) = ${email.trim().toLowerCase()} and ${usersTable.id} <> ${user.id}`);
      if (taken) {
        res.status(400).json({ error: "This email is already used by another account" });
        return;
      }
    }

    const updateData: any = {
      email: email.trim(),
      phone: phone ?? null,
    };

    if (username && username !== user.username) {
      const trimmedUsername = username.trim();
      if (trimmedUsername.length < 3) {
        res.status(400).json({ error: "Username must be at least 3 characters long" });
        return;
      }

      const [existingUser] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.username, trimmedUsername));

      if (existingUser) {
        res.status(400).json({ error: "Username is already taken" });
        return;
      }
      updateData.username = trimmedUsername;
    }

    if (password && password.trim().length > 0) {
      if (!currentPassword || currentPassword.trim().length === 0) {
        res.status(400).json({ error: "Current password is required to set a new password" });
        return;
      }

      const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!isMatch) {
        res.status(400).json({ error: "Incorrect current password" });
        return;
      }

      if (password.length < 6) {
        res.status(400).json({ error: "Password must be at least 6 characters long" });
        return;
      }
      updateData.passwordHash = await bcrypt.hash(password, 10);
    }

    const [updatedUser] = await db
      .update(usersTable)
      .set(updateData)
      .where(eq(usersTable.id, req.user!.id))
      .returning();
    // Security fix M1: a new password signs the account out everywhere else (this browser stays signed in).
    if (updateData.passwordHash) await endUserSessions(req.user!.id, req.user!.sessionId);

    if (!updatedUser) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    res.json({
      id: updatedUser.id,
      username: updatedUser.username,
      email: updatedUser.email,
      phone: updatedUser.phone,
      role: updatedUser.role,
      companyId: updatedUser.companyId,
    });
  } catch (err: any) {
    req.log.error({ err }, "Failed to update profile");
    res.status(500).json({ error: err.message || "Failed to update profile" });
  }
});

router.use("/users", requireAuth, requireModule("users"), (req, res, next) => {
  // Owner decision 2026-11-28: only Super Master, Master and Admin manage users.
  // A Manager (client_admin) could create an Admin and take over the company.
  if (req.user!.role === "client_admin" || req.user!.role === "operator") {
    res.status(403).json({ error: "Forbidden: only admins can manage users" });
    return;
  }
  next();
});

router.get("/users", async (req, res): Promise<void> => {
  const rows = await db
    .select({
      id: usersTable.id,
      username: usersTable.username,
      email: usersTable.email,
      phone: usersTable.phone,
      role: usersTable.role,
      companyId: usersTable.companyId,
      companyName: companiesTable.name,
      isActive: usersTable.isActive,
      enabledModules: usersTable.enabledModules,
      createdAt: usersTable.createdAt,
    })
    .from(usersTable)
    .leftJoin(companiesTable, eq(usersTable.companyId, companiesTable.id))
    .orderBy(desc(usersTable.createdAt));

  // Scope: master/super_master sees all users across companies.
  // Non-master with an assigned company sees only their company's users.
  // Non-master without an assigned company sees only their own account.
  const filtered =
    req.user!.role === "super_master"
      ? rows
      : req.user!.companyId
        ? rows.filter((r) => r.companyId === req.user!.companyId)
        : rows.filter((r) => r.id === req.user!.id);
  res.json(filtered);
});

router.post("/users", async (req, res): Promise<void> => {
  const parsed = CreateUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  if (req.user!.role === "operator") {
    res.status(403).json({ error: "Forbidden: Operators cannot manage users" });
    return;
  }

  let companyId = parsed.data.companyId ?? null;
  if (req.user!.role !== "super_master") {
    // Non-masters cannot create master/super_master
    if (parsed.data.role === "super_master") {
      res.status(403).json({ error: "Forbidden: Cannot create master or super master users" });
      return;
    }
    // Automatically force non-master user's companyId
    if (!req.user!.companyId) {
      res.status(403).json({ error: "Forbidden: Your account does not have a company assigned" });
      return;
    }
    companyId = req.user!.companyId;
  }

  // Enforce company requirement for admin, manager, and operator roles with no exception
  if (parsed.data.role === "admin" || parsed.data.role === "client_admin" || parsed.data.role === "operator") {
    if (!companyId) {
      res.status(400).json({ error: "Company scope is required for Admin, Manager, and Operator accounts. No exception allowed." });
      return;
    }
  }

  // Prevent non-super_master from creating super_master users & restrict super_master to the allowed emails (SUPERMASTER_EMAILS) (Dhyey / owner, 16/12/2026)
  if (parsed.data.role === "super_master") {
    if (req.user!.role !== "super_master") {
      res.status(403).json({ error: "Forbidden: Cannot create super master users" });
      return;
    }
    if (!isAllowedSupermasterEmail(parsed.data.email)) {
      res.status(403).json({ error: "Forbidden: super_master role is restricted to the authorized owner emails (SUPERMASTER_EMAILS setting)." });
      return;
    }
  }

  // Prevent duplicate user creation (username or email)
  const existingUser = await db
    .select({ id: usersTable.id, username: usersTable.username, email: usersTable.email })
    .from(usersTable)
    .where(or(eq(usersTable.username, parsed.data.username), eq(usersTable.email, parsed.data.email)))
    .limit(1);

  if (existingUser.length > 0) {
    if (existingUser[0].username.toLowerCase() === parsed.data.username.toLowerCase()) {
      res.status(409).json({ error: `A user with username '${parsed.data.username}' already exists.` });
      return;
    }
    res.status(409).json({ error: `A user with email '${parsed.data.email}' already exists.` });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);

  try {
    const [row] = await db
      .insert(usersTable)
      .values({
        username: parsed.data.username,
        email: parsed.data.email,
        phone: parsed.data.phone ?? null,
        passwordHash,
        role: parsed.data.role,
        companyId,
        isActive: parsed.data.isActive ?? true,
        enabledModules: parsed.data.enabledModules ?? "dashboard,companies,products,batches,codes,locations,reports,users,generate_codes,mapping_code,customer_scan,summary",
      })
      .returning();

    let companyName: string | null = null;
    if (row!.companyId) {
      const [c] = await db
        .select({ name: companiesTable.name })
        .from(companiesTable)
        .where(eq(companiesTable.id, row!.companyId));
      companyName = c?.name ?? null;
    }



    res.status(201).json({
      id: row!.id,
      username: row!.username,
      email: row!.email,
      phone: row!.phone,
      role: row!.role,
      companyId: row!.companyId,
      companyName,
      isActive: row!.isActive,
      enabledModules: row!.enabledModules,
      createdAt: row!.createdAt,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create user");
    res.status(400).json({ error: "Username may already exist" });
  }
});

router.put("/users/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw ?? "", 10);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const parsed = UpdateUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const [targetUser] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, id));

    if (!targetUser) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    if (req.user!.role === "operator") {
      res.status(403).json({ error: "Forbidden: Operators cannot manage users" });
      return;
    }

    // Restrict super_master role to the authorized owner emails (SUPERMASTER_EMAILS) (Dhyey / owner, 16/12/2026)
    if ((targetUser.role === "super_master" || parsed.data.role === "super_master") &&
        !isAllowedSupermasterEmail(parsed.data.email ?? targetUser.email)) {
      res.status(403).json({ error: "Forbidden: super_master role is restricted to the authorized owner emails (SUPERMASTER_EMAILS setting)." });
      return;
    }

    // Prevent non-super_master from editing super_master users or setting role to super_master
    if (req.user!.role !== "super_master") {
      if (targetUser.role === "super_master" || parsed.data.role === "super_master") {
        res.status(403).json({ error: "Forbidden: Cannot edit super master users or change roles to super master" });
        return;
      }
    }

    // Security constraints
    if (req.user!.role !== "super_master") {
      // Non-masters cannot move a user to another company
      if (parsed.data.companyId !== undefined && parsed.data.companyId !== req.user!.companyId) {
        res.status(403).json({ error: "Forbidden: Cannot move users to another company" });
        return;
      }
      const allowed = req.user!.companyId
        ? targetUser.companyId === req.user!.companyId
        : targetUser.id === req.user!.id;
      if (!allowed) {
        res.status(403).json({ error: "Forbidden: Cannot edit users outside your company" });
        return;
      }
      // "master" role removed (owner, 16/12/2026)
      // if (targetUser.role === "master" || parsed.data.role === "master") {
      //   res.status(403).json({ error: "Forbidden: Cannot edit master users or change roles to master" });
      //   return;
      // }
    }

    const effectiveRole = parsed.data.role ?? targetUser.role;
    const effectiveCompanyId = parsed.data.companyId !== undefined ? (parsed.data.companyId ?? null) : targetUser.companyId;
    if (effectiveRole !== "super_master") {
      if (!effectiveCompanyId) {
        res.status(400).json({ error: "Company is required for Admin, Manager, and Operator roles" });
        return;
      }
    }

    const updateData: any = {};
    if (parsed.data.email !== undefined) updateData.email = parsed.data.email;
    if (parsed.data.phone !== undefined) updateData.phone = parsed.data.phone ?? null;
    if (parsed.data.role !== undefined) updateData.role = parsed.data.role;
    if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;
    if (parsed.data.enabledModules !== undefined) updateData.enabledModules = parsed.data.enabledModules;
    if (parsed.data.companyId !== undefined) updateData.companyId = parsed.data.companyId ?? null;

    if (parsed.data.password && parsed.data.password.trim().length > 0) {
      if (parsed.data.password.length < 6) {
        res.status(400).json({ error: "Password must be at least 6 characters long" });
        return;
      }
      updateData.passwordHash = await bcrypt.hash(parsed.data.password, 10);
    }

    const [updatedUser] = await db
      .update(usersTable)
      .set(updateData)
      .where(eq(usersTable.id, id))
      .returning();
    // Security fix M1: switching a user off or setting their password ends their sessions on the server.
    if (updateData.passwordHash || updateData.isActive === false) await endUserSessions(id, id === req.user!.id ? req.user!.sessionId : null);

    let companyName: string | null = null;
    if (updatedUser!.companyId) {
      const [c] = await db
        .select({ name: companiesTable.name })
        .from(companiesTable)
        .where(eq(companiesTable.id, updatedUser!.companyId));
      companyName = c?.name ?? null;
    }

    res.json({
      id: updatedUser!.id,
      username: updatedUser!.username,
      email: updatedUser!.email,
      phone: updatedUser!.phone,
      role: updatedUser!.role,
      companyId: updatedUser!.companyId,
      companyName,
      isActive: updatedUser!.isActive,
      enabledModules: updatedUser!.enabledModules,
      createdAt: updatedUser!.createdAt,
    });
  } catch (err: any) {
    req.log.error({ err }, "Failed to update user");
    res.status(500).json({ error: err.message || "Failed to update user" });
  }
});


router.delete("/users/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw ?? "", 10);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  if (req.user!.role === "operator") {
    res.status(403).json({ error: "Forbidden: Operators cannot manage users" });
    return;
  }
  if (id === req.user!.id) {
    res.status(400).json({ error: "Cannot delete yourself" });
    return;
  }

  const [targetUser] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, id));

  if (!targetUser) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  // Prevent deleting super_master users by non-super_master
  if (req.user!.role !== "super_master" && targetUser.role === "super_master") {
    res.status(403).json({ error: "Forbidden: Cannot delete super master users" });
    return;
  }

  if (req.user!.role !== "super_master") {
    const allowed = req.user!.companyId
      ? targetUser.companyId === req.user!.companyId
      : targetUser.id === req.user!.id;
    if (!allowed) {
      res.status(403).json({ error: "Forbidden: Cannot delete users outside your company" });
      return;
    }
    // "master" role removed (owner, 16/12/2026)
    // if (targetUser.role === "master") {
    //   res.status(403).json({ error: "Forbidden: Cannot delete master users" });
    //   return;
    // }
  }

  await db.delete(usersTable).where(eq(usersTable.id, id));
  res.sendStatus(204);
});


export default router;
