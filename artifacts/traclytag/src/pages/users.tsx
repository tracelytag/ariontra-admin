import { useState, useMemo } from "react";
import { useLocation } from "wouter";
import {
  useGetCurrentUser,
  useListUsers,
  getListUsersQueryKey,
  useCreateUser,
  useDeleteUser,
  useListCompanies,
  useUpdateUser,
  customFetch
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import {
  Plus, Users as UsersIcon, Pencil, Trash2, UserCheck, Search, Download, RotateCcw, CheckCircle2, XCircle, ShieldCheck,
  Info, AlertTriangle, Check, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, ChevronsUpDown,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";
import { ComboBox, SelectMenu } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { AVAILABLE_MODULES, isBlockedModule } from "@/lib/user-modules";
import { usePkgLimits, PkgLimitStrip } from "@/components/pkg/PkgLimits"; // client screens page 4

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same API calls (list / update / delete / impersonate), same rules for who can edit,
 * delete or log in as whom, same validation messages. The old v1 screen was replaced by the v4 hero, KPI cards, table
 * and light popups. Presentation only; counts, chips, sorting and CSV are worked out in the browser from the users list.
 */

const userSchema = z.object({
  username: z.string().min(1, "Username is required"),
  email: z.string().email("Invalid email"),
  phone: z.string().optional().or(z.literal("")),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["super_master", "admin", "client_admin", "operator"]), // "master" role removed (owner, 16/12/2026)
  companyId: z.coerce.number().optional(),
});

/* v4: the module list moved to lib/user-modules.ts (same 11 ids). Was:
const AVAILABLE_MODULES = [
  { id: "dashboard", label: "Dashboard" },
  { id: "companies", label: "Companies" },
  { id: "users", label: "Users" },
  { id: "products", label: "Products" },
  { id: "locations", label: "Locations" },
  { id: "batches", label: "Batches" },
  { id: "generate_codes", label: "Generate Codes" },
  { id: "mapping_code", label: "Mapping Code" },
  { id: "customer_scan", label: "Customer Scan" },
  { id: "summary", label: "Summary" },
  { id: "reports", label: "Reports" },
];
*/

export default function Users() {
  const [, setLocation] = useLocation();
  const { data: currentUser } = useGetCurrentUser();
  const { data: users = [], isLoading, error: usersError } = useListUsers();
  const { data: companies = [] } = useListCompanies({ query: { enabled: currentUser?.role === "super_master" } } as any);
  
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const deleteUser = useDeleteUser();
  const queryClient = useQueryClient();
  
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);

  // Edit user state
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState<"super_master" | "admin" | "client_admin" | "operator">("operator");
  const [editIsActive, setEditIsActive] = useState(true);
  const [editModules, setEditModules] = useState<string[]>([]);
  const [editPassword, setEditPassword] = useState("");
  const [editCompanyId, setEditCompanyId] = useState<number | null>(null);
  // v4 presentation state
  const [search, setSearch] = useState("");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [chip, setChip] = useState<"all" | "super_master" | "admin" | "client_admin" | "operator" | "inactive">("all");
  const [sortKey, setSortKey] = useState("");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<any | null>(null);

  const isMaster = currentUser?.role === "super_master";

  const form = useForm<z.infer<typeof userSchema>>({
    resolver: zodResolver(userSchema),
    defaultValues: { 
      username: "", 
      email: "", 
      phone: "", 
      password: "", 
      role: "operator",
      companyId: isMaster ? undefined : currentUser?.companyId || undefined
    },
  });

  const onSubmit = (values: z.infer<typeof userSchema>) => {
    // Force companyId for non-master users to prevent creation outside their company
    if (!isMaster && currentUser?.companyId) {
      values.companyId = currentUser.companyId;
    }
    
    createUser.mutate({ data: values }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        toast.success("User created successfully");
        setIsCreateOpen(false);
        form.reset();
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Failed to create user");
      }
    });
  };

  const handleOpenEdit = (user: any) => {
    setEditingUser(user);
    setEditEmail(user.email || "");
    setEditPhone(user.phone || "");
    setEditRole(user.role);
    setEditIsActive(user.isActive !== false);
    setEditModules((user.enabledModules || "").split(",").filter(Boolean));
    setEditPassword("");
    setEditCompanyId(user.companyId || null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = () => {
    if (!editingUser) return;
    if ((editRole === "admin" || editRole === "client_admin" || editRole === "operator") && !editCompanyId) {
      toast.error("Company scope is required for Admin, Manager, and Operator roles");
      return;
    }
    const data: any = {
      email: editEmail,
      phone: editPhone || null,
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

    updateUser.mutate({
      id: editingUser.id,
      data,
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        toast.success("User updated successfully");
        setIsEditOpen(false);
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Failed to update user");
      }
    });
  };

  const handleDelete = (id: number) => {
    if (id === currentUser?.id) {
      toast.error("Cannot delete your own account");
      return;
    }
    
    deleteUser.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        toast.success("User deleted successfully");
        setDeleting(null);
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Failed to delete user");
      }
    });
  };

  const handleImpersonate = async (userId: number, username: string) => {
    try {
      try {
        await customFetch(`/api/users/${userId}/impersonate`, { method: "POST" });
      } catch (err: any) {
        await customFetch(`/api/auth/impersonate/${userId}`, { method: "POST" });
      }
      toast.success(`Logged in as ${username}`);
      await queryClient.invalidateQueries();
      setLocation("/dashboard");
    } catch (err: any) {
      toast.error(err.message || "Impersonation failed");
    }
  };

  const canImpersonate = currentUser?.role === "super_master" || (currentUser as any)?.isImpersonating;



  const PER_PAGE = 10;
  const nfmt = new Intl.NumberFormat("en-IN");
  const ROLE_NAME: Record<string, string> = { super_master: "Super Master", /* master: "Master", (role removed 16/12/2026) */ admin: "Admin", client_admin: "Manager", operator: "Operator" };
  const ROLE_TXT: Record<string, string> = {
    operator: "Uses only the modules ticked for them (e.g. mapping on the line).",
    client_admin: "Company staff (production, QA). Uses only the modules the Admin ticks.",
    admin: "Owns the company in ARIONTRA: company details, users and all modules of its plan.",
    // master: "ARIONTRA team: all companies, no destructive actions.", // "master" role removed (owner, 16/12/2026)
    super_master: "ARIONTRA owner: whole platform, plans and System settings.",
  };
  // v4: "Add user" follows the API (Master, Super Master and Admin). Was: Master, Super Master and Manager (client_admin).
  const canAdd = isMaster || currentUser?.role === "admin";
  // Client screens page 4: the package's users limit (screens only; nothing for Master / Super Master / Legacy).
  const pkgLim = usePkgLimits();
  const usersFull = !!pkgLim.users?.full;
  const needsCompany = (r: string) => r === "admin" || r === "client_admin" || r === "operator";
  const isActiveRow = (u: any) => u.isActive !== false;
  const initials = (name: string) => String(name || "").slice(0, 2).toUpperCase() || "-";
  const toneOf = (name: string) => "t" + ((Array.from(name || "").reduce((a, c) => a + c.charCodeAt(0), 0) % 3) + 1);

  const list = users as any[];
  const filtered = list.filter((u) => {
    const q = search.trim().toLowerCase();
    const okSearch = !q || [u.username, u.email, u.phone, u.companyName].some((v) => String(v || "").toLowerCase().includes(q));
    const okCompany = companyFilter === "all" || (companyFilter === "none" ? !u.companyId : String(u.companyId) === companyFilter);
    const okChip = chip === "all" || (chip === "inactive" ? !isActiveRow(u) : u.role === chip);
    return okSearch && okCompany && okChip;
  });
  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const val = (u: any) =>
      sortKey === "user" ? String(u.username || "").toLowerCase()
      : sortKey === "role" ? (ROLE_NAME[u.role] || u.role)
      : sortKey === "status" ? (isActiveRow(u) ? 0 : 1)
      : String(u.companyName || "").toLowerCase();
    return [...filtered].sort((a, b) => {
      const va: any = val(a), vb: any = val(b);
      return (typeof va === "string" ? va.localeCompare(vb) : va - vb) * sortDir;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, sortKey, sortDir]);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);
  const pageList = (pages: number, cur: number) => {
    const out: (number | "…")[] = [];
    for (let n = 1; n <= pages; n++) {
      if (pages <= 7 || n === 1 || n === pages || Math.abs(n - cur) <= 1) out.push(n);
      else if (out[out.length - 1] !== "…") out.push("…");
    }
    return out;
  };
  const toggleSort = (k: string) => {
    if (sortKey === k) setSortDir((d) => (d === 1 ? -1 : 1));
    else { setSortKey(k); setSortDir(1); }
  };
  const SortHead = ({ k, label }: { k: string; label: string }) => (
    <th>
      <button type="button" className={cn("srt", sortKey === k && "on")} onClick={() => toggleSort(k)}>
        {label}
        {sortKey === k ? (sortDir === 1 ? <ChevronUp /> : <ChevronDown />) : <ChevronsUpDown />}
      </button>
    </th>
  );

  const totalUsers = list.length;
  const activeUsers = list.filter(isActiveRow).length;
  const adminUsers = list.filter((u) => u.role === "admin").length;
  const kpis = [
    { label: "Users", value: totalUsers, note: isMaster ? "All companies" : "In your company", icon: UsersIcon },
    { label: "Active", value: activeUsers, note: "Can sign in", icon: CheckCircle2 },
    { label: "Inactive", value: totalUsers - activeUsers, note: "Sign-in switched off", icon: XCircle },
    { label: "Admins", value: adminUsers, note: "Own a company account", icon: ShieldCheck },
  ];
  const chipDefs: { k: typeof chip; label: string; n: number }[] = [
    { k: "all", label: "All", n: totalUsers },
    ...(isMaster ? [{ k: "super_master" as const, label: "Super Master", n: list.filter((u) => u.role === "super_master").length }] : []),
    // ...(isMaster ? [{ k: "master" as const, label: "Master", n: list.filter((u) => u.role === "master").length }] : []), // "master" role removed (owner, 16/12/2026)
    { k: "admin", label: "Admin", n: adminUsers },
    { k: "client_admin", label: "Manager", n: list.filter((u) => u.role === "client_admin").length },
    { k: "operator", label: "Operator", n: list.filter((u) => u.role === "operator").length },
    { k: "inactive", label: "Inactive", n: totalUsers - activeUsers },
  ];
  const companyOptions = [
    { value: "all", label: "All companies", isAll: true },
    { value: "none", label: "No company" },
    ...[...(companies as any[])].sort((a, b) => String(a.name).localeCompare(String(b.name))).map((c) => ({ value: String(c.id), label: c.name })),
  ];
  const resetAll = () => { setSearch(""); setCompanyFilter("all"); setChip("all"); setPage(1); };

  const csvCell = (v: unknown) => {
    let t = v === undefined || v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(t) && !/^\+?[\d\s()-]+$/.test(t)) t = "'" + t;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const handleExportCsv = () => {
    if (sorted.length === 0) { toast.error("Nothing to export"); return; }
    const lines = [["Username", "Email", "Phone", "Role", "Status", "Company"].map(csvCell).join(",")];
    for (const u of sorted) {
      lines.push([u.username, u.email, u.phone, ROLE_NAME[u.role] || u.role, isActiveRow(u) ? "Active" : "Inactive", u.companyName || ""].map(csvCell).join(","));
    }
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `users_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${nfmt.format(sorted.length)} users`);
  };

  const roleOptions = [
    ...(currentUser?.role === "super_master" ? [{ value: "super_master", label: "Super Master" }] : []),
    // ...(isMaster ? [{ value: "master", label: "Master" }] : []), // "master" role removed (owner, 16/12/2026)
    ...((isMaster || currentUser?.role === "admin") ? [{ value: "client_admin", label: "Manager" }, { value: "admin", label: "Admin" }] : []),
    { value: "operator", label: "Operator" },
  ];
  const isSelfEdit = !!editingUser && editingUser.id === currentUser?.id;
  const colSpan = isMaster ? 6 : 5;

  // Final QC (14/12/2026): when the server refuses the list (403, e.g. an Operator opening /users by URL), say so,
  // instead of "No users yet" with zero counts. Same API call; only what is shown changes.
  if ((usersError as any)?.status === 403) {
    return (
      <div className="ari-pg v4 sheet-sc">
        <div className="empty pf-load">
          <div className="ei g"><Info /></div>
          <p>Access denied</p>
          <span>Admin or Super Master role required.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        {/* v4: eyebrow instead of the breadcrumb (the dead "Master Data" link was href="#"). */}
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Master data</span>
              {/* Was: "Manage system access, roles, and user accounts." */}
              <h1>Users</h1>
              <p>People who can sign in to {isMaster ? "ARIONTRA and company accounts" : "your company account"}, with their role and access.</p>
            </div>
            <div className="ph-a">
              <button type="button" className="btn2" onClick={handleExportCsv} disabled={isLoading}>
                <Download /> <span>Export CSV ({sorted.length})</span>
              </button>
              {canAdd && (
                <button type="button" className="btn" onClick={() => setLocation("/users/new")} disabled={usersFull} title={usersFull ? "Your package's users limit is full" : undefined}>
                  <Plus /> Add user
                </button>
              )}
            </div>
          </div>
          <PkgLimitStrip use={pkgLim.users} one="user" many="users" extra={pkgLim.users?.full ? undefined : "Admin, managers and operators all count."} />

          <section className="kpis" aria-label="Overview">
            {kpis.map((k) => (
              <div className="kpi" key={k.label}>
                <i className="ki" aria-hidden="true"><k.icon /></i>
                <span>{k.label}</span>
                {isLoading ? <span className="sk" style={{ width: 48, height: 22 }} /> : <b>{nfmt.format(k.value)}</b>}
                <small title={k.note}>{isLoading ? " " : k.note}</small>
              </div>
            ))}
          </section>
        </div>
      </header>

      <section className="body ent">
        <div className="tb">
          <label className="srch s3">
            <Search />
            <input
              type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder={isMaster ? "Search name, email, phone or company" : "Search name, email or phone"} aria-label="Search users"
            />
          </label>
          {isMaster && (
            <div className="tbp">
              <ComboBox
                ariaLabel="Company" options={companyOptions} value={companyFilter}
                onChange={(v) => { setCompanyFilter(v); setPage(1); }}
                placeholder="All companies" searchPlaceholder="Search company..." countNoun="companies" countNounOne="company" emptyText="No companies found"
              />
            </div>
          )}
          <button type="button" className="btn2" onClick={resetAll} title="Reset filters"><RotateCcw /> Reset</button>
        </div>

        <div className="fbar">
          <div className="chips2">
            {chipDefs.map((c) => (
              <button type="button" key={c.k} className={cn(chip === c.k && "on")} onClick={() => { setChip(c.k); setPage(1); }}>
                {c.label} <em>{c.n}</em>
              </button>
            ))}
          </div>
        </div>

        <div className="tw3">
          <table className="tbl tbl3">
            <colgroup>
              {isMaster ? (
                <><col style={{ width: "25%" }} /><col style={{ width: "11%" }} /><col style={{ width: "10%" }} /><col style={{ width: "20%" }} /><col style={{ width: "14%" }} /><col style={{ width: "20%" }} /></>
              ) : (
                <><col style={{ width: "27%" }} /><col style={{ width: "13%" }} /><col style={{ width: "12%" }} /><col style={{ width: "26%" }} /><col style={{ width: "22%" }} /></>
              )}
            </colgroup>
            <thead>
              <tr>
                <SortHead k="user" label="User" />
                <SortHead k="role" label="Role" />
                <SortHead k="status" label="Status" />
                <th>Contact</th>
                {isMaster && <SortHead k="company" label="Company" />}
                <th className="r"><span className="vh">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} aria-hidden="true"><td colSpan={colSpan}><span className="sk" style={{ width: "70%" }} /></td></tr>
                ))
              ) : list.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="et">
                    <div className="empty">
                      <div className="ei"><UsersIcon /></div>
                      <p>No users yet</p>
                      <span>Add the people who will sign in and choose what each can open.</span>
                      {canAdd && <button type="button" className="btn" disabled={usersFull} onClick={() => setLocation("/users/new")}><Plus /> Add user</button>}
                    </div>
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>No users match your search</p>
                      <span>Try a different search or remove a filter.</span>
                      <button type="button" className="btn2" onClick={resetAll}><RotateCcw /> Reset filters</button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((userRow) => {
                  const canEdit = isMaster ||
                    (currentUser?.role === "admin" && userRow.companyId === currentUser.companyId && userRow.role !== "super_master") ||
                    (currentUser?.role === "client_admin" && userRow.role === "operator" && userRow.companyId === currentUser.companyId);
                  const active = isActiveRow(userRow);
                  return (
                    <tr key={userRow.id}>
                      <td>
                        <div className="nm">
                          <span className={cn("ini", toneOf(userRow.username))} aria-hidden="true">{initials(userRow.username)}</span>
                          <div>
                            <b title={userRow.username}>
                              {userRow.username}
                              {userRow.id === currentUser?.id && <span className="you">You</span>}
                            </b>
                            <span className="meta"><span className="sku">ID {userRow.id}</span></span>
                          </div>
                        </div>
                      </td>
                      <td><span className={cn("rol", userRow.role)}>{ROLE_NAME[userRow.role] || String(userRow.role).replace("_", " ")}</span></td>
                      <td>{active ? <span className="gchip gs">Active</span> : <span className="gchip no">Inactive</span>}</td>
                      <td>
                        <div className="two-l">
                          <span title={userRow.email || undefined}>{userRow.email || <span className="muted">—</span>}</span>
                          {userRow.phone && <span className="mono-s">{userRow.phone}</span>}
                        </div>
                      </td>
                      {isMaster && (
                        <td>{userRow.companyName ? <span className="catc" title={userRow.companyName}>{userRow.companyName}</span> : <span className="muted">—</span>}</td>
                      )}
                      <td>
                        <div className="ra on">
                          {canImpersonate && userRow.id !== currentUser?.id && active && (
                            <button type="button" className="btn2 sm" onClick={() => handleImpersonate(userRow.id, userRow.username)} title={`Login as ${userRow.username}`}>
                              <UserCheck /> Login as
                            </button>
                          )}
                          {canEdit && (
                            <button type="button" className="ib" onClick={() => setLocation(`/users/${userRow.id}/edit`)} title="Edit" aria-label={`Edit ${userRow.username}`}><Pencil /></button>
                          )}
                          {canEdit && userRow.id !== currentUser?.id && (
                            <button type="button" className="ib dl" onClick={() => setDeleting(userRow)} title="Delete" aria-label={`Delete ${userRow.username}`}><Trash2 /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && sorted.length > 0 && (
          <div className="pgr">
            <span>Showing <b>{(safePage - 1) * PER_PAGE + 1}–{Math.min(sorted.length, safePage * PER_PAGE)}</b> of <b>{nfmt.format(sorted.length)}</b> users</span>
            <div className="pgb">
              <button type="button" className="pgn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)} title="Previous"><ChevronLeft /></button>
              {pageList(totalPages, safePage).map((n, i) =>
                n === "…" ? <span key={`e${i}`} className="pge">…</span> : (
                  <button type="button" key={n} className={cn("pgn", n === safePage && "on")} onClick={() => setPage(n)} aria-current={n === safePage ? "page" : undefined}>{n}</button>
                )
              )}
              <button type="button" className="pgn" disabled={safePage === totalPages} onClick={() => setPage(safePage + 1)} title="Next"><ChevronRight /></button>
            </div>
          </div>
        )}
        <p className="srcn"><Info /> Switching "Can sign in" off in Edit is the softer option: the person keeps their data but cannot log in.</p>
      </section>

      {/* Edit popup REMOVED (owner, 2026-12-08: no popups for Edit). Editing now happens on the page /users/:id/edit (pages/edit-user.tsx). Kept here commented out so it can come back.
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="ari-pg ari-dlg sm:max-w-[680px] w-[calc(100vw-56px)] max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden rounded-[18px] border-0">
          <DialogHeader className="dlg-h text-left space-y-0">
            <div>
              << Was: "Edit User: {username}" >>
              <DialogTitle asChild><h3><Pencil />Edit user</h3></DialogTitle>
              <DialogDescription asChild><p>{editingUser?.username}</p></DialogDescription>
            </div>
          </DialogHeader>
          <div className="dlg-b sc2">
            <div className="dgp">
              <div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Account</h3><p>How this person is reached and signs in</p></div></div>
              <div className="grid2">
                <div className="ff"><label className="fl" htmlFor="eu-email">Email</label><div className="in"><input id="eu-email" type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} /></div></div>
                <div className="ff"><label className="fl" htmlFor="eu-phone">Phone <span className="opt">Optional</span></label><div className="in"><input id="eu-phone" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} /></div></div>
                <div className="ff full">
                  <label className="fl" htmlFor="eu-pass">New password <span className="opt">Optional</span></label>
                  <div className="in"><input id="eu-pass" type="password" autoComplete="new-password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} placeholder="Leave blank to keep the same" /></div>
                </div>
              </div>
            </div>
            <div className="dgp">
              <div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Role and company</h3><p>What this person can do, and where</p></div></div>
              <div className="grid2">
                <div className="ff full">
                  <label className="fl">Role</label>
                  <SelectMenu ariaLabel="Role" placeholder="Select role" options={roleOptions} value={editRole} onChange={(v) => setEditRole(v as any)} />
                  <p className="hlp">{ROLE_TXT[editRole]}</p>
                </div>
                {isMaster && needsCompany(editRole) && (
                  <div className="ff full">
                    << Was: "Company Scope *" >>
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
            <div className="dgp">
              <div className="fs-h"><span className="fs-n">3</span><div className="fs-t"><h3>Access</h3><p>Sign-in switch and the modules this person can open</p></div></div>
              <div className="tgr">
                <div>
                  <label htmlFor="eu-active">Can sign in</label>
                  <span>{isSelfEdit ? "You cannot switch off your own account." : "Off: the person cannot log in, but nothing is deleted."}</span>
                </div>
                <button id="eu-active" type="button" role="switch" aria-checked={editIsActive} className={cn("sw", editIsActive && "on")} disabled={isSelfEdit} onClick={() => setEditIsActive(!editIsActive)}><i /></button>
              </div>
              {editRole !== "master" && (
                <div className="mods">
                  <label className="fl">Modules</label>
                  <div className="mtl">
                    {AVAILABLE_MODULES.filter((m) => isMaster || m.id !== "companies").map((mod) => {
                      const on = editModules.includes(mod.id);
                      // v4: a box that has no effect for this role (Users / Companies for Manager and Operator) is greyed out. The saved value is not touched.
                      const blocked = isBlockedModule(editRole, mod.id);
                      return (
                        <label key={mod.id} className={cn("mt", on && "on", blocked && "dis")} title={blocked ? "Not available for this role" : undefined}>
                          <input type="checkbox" checked={on} disabled={blocked} onChange={(e) => setEditModules(e.target.checked ? [...editModules, mod.id] : editModules.filter((m) => m !== mod.id))} />
                          <span className="mtc" aria-hidden="true"><Check /></span>
                          <span>{mod.label}</span>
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
          </div>
          <DialogFooter className="dlg-f">
            <button type="button" className="btn2" onClick={() => setIsEditOpen(false)}>Cancel</button>
            <button type="button" className="btn" onClick={handleSaveEdit} disabled={updateUser.isPending}><Check /> Save changes</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      */}

      {/* Delete popup (same DELETE; points to "Can sign in" as the softer option) */}
      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
        <AlertDialogContent className="ari-pg ari-dlg dgd sm:max-w-[540px] w-[calc(100vw-56px)] p-0 gap-0 overflow-hidden rounded-[18px] border-0">
          <AlertDialogHeader className="dlg-h text-left space-y-0">
            <div>
              <AlertDialogTitle asChild><h3><AlertTriangle />Delete {deleting?.username}?</h3></AlertDialogTitle>
              {/* Was: "Are you sure you want to delete {username}? This action cannot be undone." */}
              <AlertDialogDescription asChild><p>This removes the user for good and cannot be undone.</p></AlertDialogDescription>
            </div>
          </AlertDialogHeader>
          <div className="dlg-b">
            <div className="note warn">
              <Info />
              <div>Want to stop this person from signing in without deleting them? Close this and switch <b>Can sign in</b> off in Edit instead.</div>
            </div>
          </div>
          <AlertDialogFooter className="dlg-f">
            <button type="button" className="btn2" onClick={() => setDeleting(null)}>Cancel</button>
            <button type="button" className="btn danger" disabled={deleteUser.isPending} onClick={() => deleting && handleDelete(deleting.id)}><Trash2 /> Delete</button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
