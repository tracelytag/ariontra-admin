import { useState, useEffect } from "react";
import { useLocation, useParams } from "wouter";
import { useGetCurrentUser, useListUsers, useUpdateUser, useListCompanies, getListUsersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronRight, ArrowLeft, Check, Info } from "lucide-react";
import { ComboBox, SelectMenu } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { emailError, phoneError } from "@/lib/validators";
import { AVAILABLE_MODULES, isBlockedModule } from "@/lib/user-modules";
import { usePkgLimits } from "@/components/pkg/PkgLimits"; // client screens page 4

/*
 * UI redesign v4 (owner, 2026-12-08: "no popups, Edit is a page"). This is the old Edit user popup of users.tsx as its own page.
 * Same fields, same checks, same PUT (useUpdateUser) with the same payload, same messages. The user is found in the same
 * users list the Users page loads (no new API call).
 */

type Role = "super_master" | "admin" | "client_admin" | "operator"; // "master" role removed (owner, 16/12/2026)

const ROLE_TXT: Record<string, string> = {
  operator: "Uses only the modules ticked for them (e.g. mapping on the line).",
  client_admin: "Company staff (production, QA). Uses only the modules the Admin ticks.",
  admin: "Owns the company in ARIONTRA: company details, users and all modules of its plan.",
  // master: "ARIONTRA team: all companies, no destructive actions.", // "master" role removed (owner, 16/12/2026)
  super_master: "ARIONTRA owner: whole platform, plans and System settings.",
};

export default function EditUser() {
  const { id: idStr } = useParams<{ id?: string }>();
  const editId = idStr ? Number(idStr) : NaN;
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data: currentUser } = useGetCurrentUser();
  const isMaster = currentUser?.role === "super_master";
  const { data: users = [], isLoading, error: usersError } = useListUsers();
  const { data: companies = [] } = useListCompanies({ query: { enabled: isMaster } } as any);
  const updateUser = useUpdateUser();

  const editingUser: any = (users as any[]).find((u) => u.id === editId) || null;

  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState<Role>("operator");
  const [editIsActive, setEditIsActive] = useState(true);
  const [editModules, setEditModules] = useState<string[]>([]);
  const pkgBlocked = usePkgLimits().blocked; // old modules the company's package keeps off
  const [editPassword, setEditPassword] = useState("");
  const [editCompanyId, setEditCompanyId] = useState<number | null>(null);
  const [filled, setFilled] = useState(false);

  // Same starting values the old popup used (handleOpenEdit).
  useEffect(() => {
    if (filled || !editingUser) return;
    setEditEmail(editingUser.email || "");
    setEditPhone(editingUser.phone || "");
    setEditRole(editingUser.role);
    setEditIsActive(editingUser.isActive !== false);
    setEditModules((editingUser.enabledModules || "").split(",").filter(Boolean));
    setEditPassword("");
    setEditCompanyId(editingUser.companyId || null);
    setFilled(true);
  }, [editingUser, filled]);

  const goBack = () => setLocation("/users");
  const isSelfEdit = !!editingUser && editingUser.id === currentUser?.id;
  const needsCompany = (r: string) => r === "admin" || r === "client_admin" || r === "operator";
  // Same rule the Users list uses to show the pencil.
  const canEdit = !!editingUser && (
    isMaster ||
    (currentUser?.role === "admin" && editingUser.companyId === currentUser.companyId && editingUser.role !== "super_master") ||
    (currentUser?.role === "client_admin" && editingUser.role === "operator" && editingUser.companyId === currentUser.companyId)
  );

  /* Format checks (owner, 16/12/2026), same rules as Add user (lib/validators.ts). Checked only when changed, so a user
     saved earlier with an old-format phone can still be edited. */
  const [fErr, setFErr] = useState<{ email?: string; phone?: string }>({});
  const checkFields = () => {
    const e: { email?: string; phone?: string } = {};
    if (editEmail.trim() !== String(editingUser?.email || "").trim()) e.email = editEmail.trim() ? emailError(editEmail) || undefined : "Email is required";
    if (editPhone.trim() !== String(editingUser?.phone || "").trim()) e.phone = phoneError(editPhone) || undefined;
    return e;
  };

  const handleSaveEdit = () => {
    if (!editingUser) return;
    const fe = checkFields();
    setFErr(fe);
    if (fe.email || fe.phone) {
      toast.error("Some fields are not valid. Fix the fields marked in red, then save.");
      return;
    }
    if ((editRole === "admin" || editRole === "client_admin" || editRole === "operator") && !editCompanyId) {
      toast.error("Company scope is required for Admin, Manager, and Operator roles");
      return;
    }
    const data: any = {
      email: editEmail.trim(),
      phone: editPhone.trim() || null,
      role: editRole,
      isActive: editIsActive,
      enabledModules: editModules.join(","),
      companyId: editRole === "super_master" ? null : editCompanyId,
    };
    if (editPassword.trim()) {
      if (editPassword.length < 6) {
        toast.error("Password must be at least 6 characters");
        return;
      }
      data.password = editPassword;
    }
    updateUser.mutate({ id: editingUser.id, data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        toast.success("User updated successfully");
        goBack();
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Failed to update user");
      },
    });
  };

  const roleOptions = [
    ...(currentUser?.role === "super_master" ? [{ value: "super_master", label: "Super Master" }] : []),
    // ...(isMaster ? [{ value: "master", label: "Master" }] : []), // "master" role removed (owner, 16/12/2026)
    ...((isMaster || currentUser?.role === "admin") ? [{ value: "client_admin", label: "Manager" }, { value: "admin", label: "Admin" }] : []),
    { value: "operator", label: "Operator" },
  ];

  if (isLoading || !currentUser) {
    return (
      <div className="ari-pg f3 sheet-sc">
        <div className="empty pf-load"><i className="spin dk" aria-hidden="true" /><p>Loading...</p></div>
      </div>
    );
  }
  if (!editingUser || !canEdit) {
    return (
      <div className="ari-pg f3 sheet-sc">
        <div className="empty pf-load">
          <div className="ei g"><Info /></div>
          {/* Final QC: a refused list (403) is "Access denied", not "not found". */}
          <p>{editingUser ? "You cannot edit this user" : (usersError as any)?.status === 403 ? "Access denied" : "This user was not found"}</p>
          <span>{editingUser ? "Only people in your company with a lower role can be edited." : (usersError as any)?.status === 403 ? "Admin or Super Master role required." : "It may have been deleted."}</span>
          <button type="button" className="btn2" onClick={goBack}><ArrowLeft /> Back to users</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); handleSaveEdit(); }} className="ari-pg f3 sheet-sc" noValidate>
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph sticky">
        <nav className="bc" aria-label="Breadcrumb">
          <span>Master data</span>
          <ChevronRight />
          <a href="/users" onClick={(e) => { e.preventDefault(); goBack(); }}>Users</a>
          <ChevronRight />
          <span>{editingUser.username}</span>
        </nav>
        <div className="ph-r">
          <div>
            {/* Was the popup "Edit User: {username}" */}
            <h1>Edit user</h1>
            <p>{editingUser.username}{editingUser.companyName ? ` · ${editingUser.companyName}` : ""}</p>
          </div>
          <div className="ph-a">
            <button type="button" className="btn2" onClick={goBack}><ArrowLeft /> Back to users</button>
            <button type="submit" className="btn" disabled={updateUser.isPending}>
              {updateUser.isPending ? <span className="spin lt" /> : <Check />} Save changes
            </button>
          </div>
        </div>
      </header>

      <section className="body">
        <div className="flay">
          <div className="fcol">
            <section className="card fs">
              <div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Account</h3><p>How this person is reached and signs in</p></div></div>
              <div className="fs-b">
                <div className="grid2">
                  <div className={cn("ff", fErr.email && "er")}><label className="fl" htmlFor="eu-email">Email</label><div className="in"><input id="eu-email" type="email" value={editEmail} onChange={(e) => { setEditEmail(e.target.value); setFErr((p) => ({ ...p, email: undefined })); }} onBlur={() => setFErr((p) => ({ ...p, email: checkFields().email }))} /></div>{fErr.email && <p className="erm">{fErr.email}</p>}</div>
                  <div className={cn("ff", fErr.phone && "er")}><label className="fl" htmlFor="eu-phone">Phone <span className="opt">Optional</span></label><div className="in"><input id="eu-phone" type="tel" placeholder="+91 98765 43210" value={editPhone} onChange={(e) => { setEditPhone(e.target.value); setFErr((p) => ({ ...p, phone: undefined })); }} onBlur={() => setFErr((p) => ({ ...p, phone: checkFields().phone }))} /></div>{fErr.phone && <p className="erm">{fErr.phone}</p>}</div>
                  <div className="ff full">
                    <label className="fl" htmlFor="eu-pass">New password <span className="opt">Optional</span></label>
                    <div className="in"><input id="eu-pass" type="password" autoComplete="new-password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} placeholder="Leave blank to keep the same" /></div>
                  </div>
                </div>
              </div>
            </section>

            <section className="card fs">
              <div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Role and company</h3><p>What this person can do, and where</p></div></div>
              <div className="fs-b">
                <div className="grid2">
                  <div className="ff full">
                    <label className="fl">Role</label>
                    <SelectMenu ariaLabel="Role" placeholder="Select role" options={roleOptions} value={editRole} onChange={(v) => setEditRole(v as Role)} />
                    <p className="hlp">{ROLE_TXT[editRole]}</p>
                  </div>
                  {isMaster && needsCompany(editRole) && (
                    <div className="ff full">
                      <label className="fl">Company <i className="rq">*</i></label>
                      <ComboBox
                        ariaLabel="Company" placeholder="Select company" searchPlaceholder="Search company..." countNoun="companies" countNounOne="company" emptyText="No companies found"
                        options={(companies as any[]).map((c) => ({ value: String(c.id), label: c.name }))}
                        value={editCompanyId ? String(editCompanyId) : ""} onChange={(v) => setEditCompanyId(v ? Number(v) : null)}
                      />
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section className="card fs">
              <div className="fs-h"><span className="fs-n">3</span><div className="fs-t"><h3>Access</h3><p>Sign-in switch and the pages this person can open</p></div></div>
              <div className="fs-b">
                <div className="tgr">
                  <div>
                    <label htmlFor="eu-active">Can sign in</label>
                    <span>{isSelfEdit ? "You cannot switch off your own account." : "Off: the person cannot log in, but nothing is deleted."}</span>
                  </div>
                  <span className="swt"><em className={cn(editIsActive && "on")}>{editIsActive ? "On" : "Off"}</em><button id="eu-active" type="button" role="switch" aria-checked={editIsActive} className={cn("sw", editIsActive && "on")} disabled={isSelfEdit} onClick={() => setEditIsActive(!editIsActive)}><i /></button></span>
                </div>
                {/* was: editRole !== "master" (role removed 16/12/2026; Super Master ignores modules) */}
                {editRole !== "super_master" && (
                  <div className="mods">
                    <label className="fl">Modules</label>
                    <div className="mtl">
                      {AVAILABLE_MODULES.filter((m) => isMaster || m.id !== "companies").map((mod) => {
                        const on = editModules.includes(mod.id);
                        // A box that has no effect for this role is greyed out. The saved value is not touched.
                        // Client screens page 4: also greyed out when the company's package keeps the module off (with the reason).
                        const pkgWhy = pkgBlocked[mod.id];
                        const blocked = isBlockedModule(editRole, mod.id) || !!pkgWhy;
                        return (
                          <label key={mod.id} className={cn("mt", on && "on", blocked && "dis")} title={pkgWhy ?? (blocked ? "Not available for this role" : undefined)}>
                            <input type="checkbox" checked={on} disabled={blocked} onChange={(e) => setEditModules(e.target.checked ? [...editModules, mod.id] : editModules.filter((m) => m !== mod.id))} />
                            <span className="mtc" aria-hidden="true"><Check /></span>
                            <span className="mtx"><b>{mod.label}</b><small>{mod.desc}</small>{pkgWhy ? <small className="pkg-why">{pkgWhy}</small> : null}</span>
                          </label>
                        );
                      })}
                    </div>
                    {(editRole === "client_admin" || editRole === "operator") && (
                      <p className="hlp">Users and Companies are greyed out: they are only for Admin and above, whatever is ticked.</p>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>

          <aside className="rail" aria-label="About this user">
            <div className="card rc">
              <div className="rc-h"><span>This user</span></div>
              <dl className="pdl">
                <dt>Username</dt><dd>{editingUser.username}</dd>
                <dt>ID</dt><dd>{editingUser.id}</dd>
              </dl>
              <p className="hlp">The username cannot be changed. A blank new password keeps the current one.</p>
            </div>
          </aside>
        </div>
      </section>
    </form>
  );
}
