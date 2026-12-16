import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { 
  useGetCurrentUser, 
  useCreateUser, 
  useListCompanies, 
  getListUsersQueryKey 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";

import { ChevronRight, ArrowLeft, Check, Info } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ComboBox, SelectMenu } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { emailError, phoneError } from "@/lib/validators";
import { AVAILABLE_MODULES, ROLES_IGNORING_MODULES, ROLE_PRESETS, isBlockedModule } from "@/lib/user-modules";
import { usePkgLimits, PkgLimitStrip } from "@/components/pkg/PkgLimits"; // client screens page 4

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same form, same fields, same validation, same POST (useCreateUser) and same
 * company rules. Old v1 markup (Tailwind blue cards, shadcn Select, Material icons) replaced by the .f3 form look.
 */

const userSchema = z.object({
  username: z.string().min(1, "Username is required"),
  // Format checks (owner, 16/12/2026) from lib/validators.ts. Was: z.string().email("Invalid email address") / phone with no check.
  email: z.string().trim().min(1, "Email is required").superRefine((v, ctx) => { const m = emailError(v); if (m) ctx.addIssue({ code: z.ZodIssueCode.custom, message: m }); }),
  phone: z.string().trim().optional().or(z.literal("")).superRefine((v, ctx) => { const m = phoneError(v); if (m) ctx.addIssue({ code: z.ZodIssueCode.custom, message: m }); }),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["super_master", "admin", "client_admin", "operator"]), // "master" role removed (owner, 16/12/2026)
  companyId: z.coerce.number().optional(),
}).refine((data) => {
  if (["admin", "client_admin", "operator"].includes(data.role)) {
    return data.companyId !== undefined && data.companyId !== null && !isNaN(data.companyId);
  }
  return true;
}, {
  message: "Company is required for Admin, Manager, and Operator roles",
  path: ["companyId"],
});

export default function NewUser() {
  const { data: currentUser } = useGetCurrentUser();
  const createUser = useCreateUser();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const isMaster = currentUser?.role === "super_master";

  const { data: companies = [] } = useListCompanies({
    query: { enabled: isMaster },
  } as any);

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

  useEffect(() => {
    if (!isMaster && currentUser?.companyId) {
      form.setValue("companyId", currentUser.companyId);
    }
  }, [currentUser, isMaster, form]);

  // v4: module tick-boxes on Add user (same enabledModules field the API already takes; Edit had it already).
  // They start ticked with the usual modules for the chosen role (was: every module for every role). Master / Super Master ignore them.
  const watchedRole = form.watch("role");
  // Client screens page 4: users limit and modules the package keeps off (screens only; old API unchanged).
  const pkgLim = usePkgLimits();
  const usersFull = !!pkgLim.users?.full;
  const [mods, setMods] = useState<string[]>(ROLE_PRESETS["operator"]);
  const [modsTouched, setModsTouched] = useState(false);
  useEffect(() => {
    if (ROLES_IGNORING_MODULES.includes(watchedRole)) return;
    setMods((cur) => (modsTouched ? cur.filter((id) => !isBlockedModule(watchedRole, id)) : ROLE_PRESETS[watchedRole] || cur));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedRole]);

  const onSubmit = (values: z.infer<typeof userSchema>) => {
    // Force companyId for non-master users to prevent creation outside their company
    if (!isMaster && currentUser?.companyId) {
      values.companyId = currentUser.companyId;
    }

    const payload: any = { ...values };
    if (!ROLES_IGNORING_MODULES.includes(values.role)) {
      // Modules the package keeps off are not sent (the server would take them away again anyway).
      payload.enabledModules = mods.filter((id) => !isBlockedModule(values.role, id) && !pkgLim.blocked[id]).join(",");
    }
    createUser.mutate({ data: payload }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        toast.success("User created successfully");
        setLocation("/users");
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Failed to create user");
      }
    });
  };

  if (currentUser && currentUser.role === "operator") {
    return (
      <div className="ari-pg f3 sheet-sc">
        <div className="empty pf-load">
          <div className="ei g"><Info /></div>
          <p>Access denied</p>
          <span>Admin or Super Master role required.</span>
        </div>
      </div>
    );
  }

  const errs = form.formState.errors;
  const role = form.watch("role");
  const needsCompany = ["admin", "client_admin", "operator"].includes(role);
  const ROLE_TXT: Record<string, string> = {
    operator: "Uses only the modules ticked for them (e.g. mapping on the line).",
    client_admin: "Company staff (production, QA). Uses only the modules the Admin ticks.",
    admin: "Owns the company in ARIONTRA: company details, users and all modules of its plan.",
    // master: "ARIONTRA team: all companies, no destructive actions.", // "master" role removed (owner, 16/12/2026)
    super_master: "ARIONTRA owner: whole platform, plans and System settings.",
  };
  const roleOptions = [
    { value: "operator", label: "Operator" },
    ...((isMaster || currentUser?.role === "admin") ? [{ value: "client_admin", label: "Manager" }, { value: "admin", label: "Admin" }] : []),
    // ...(isMaster ? [{ value: "master", label: "Master" }] : []), // "master" role removed (owner, 16/12/2026)
    ...(currentUser?.role === "super_master" ? [{ value: "super_master", label: "Super Master" }] : []),
  ];

  const textField = (
    name: "username" | "password" | "email" | "phone",
    label: string,
    placeholder: string,
    o: { type?: string; req?: boolean; opt?: boolean; mono?: boolean; auto?: string } = {}
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("ff", errs[name] && "er")}>
          <FormLabel className="fl">
            {label}
            {o.req && <> <i className="rq">*</i></>}
            {o.opt && <span className="opt">Optional</span>}
          </FormLabel>
          <div className="in">
            <FormControl>
              <input type={o.type || "text"} placeholder={placeholder} autoComplete={o.auto} {...field} />
            </FormControl>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="ari-pg f3 sheet-sc" noValidate>
        <span className="glow a" aria-hidden="true"></span>
        <span className="glow b" aria-hidden="true"></span>

        <header className="ph sticky">
          <nav className="bc" aria-label="Breadcrumb">
            <span>Master data</span>
            <ChevronRight />
            <a href="/users" onClick={(e) => { e.preventDefault(); setLocation("/users"); }}>Users</a>
            <ChevronRight />
            <span>Add user</span>
          </nav>
          <div className="ph-r">
            <div>
              {/* Was: "Add New User" / "Register a new user node with role-based access controls." */}
              <h1>Add user</h1>
              <p>Create a sign-in for a person and choose their role.</p>
            </div>
            <div className="ph-a">
              <span className="rqn"><i className="rq">*</i> Required</span>
              {/* Was: "Discard" and "Save User" */}
              {/* Final QC: "Cancel" as on the other Add pages. Was: "Back to users" (same action). */}
              <button type="button" className="btn2" onClick={() => setLocation("/users")}>Cancel</button>
              <button type="submit" className="btn" disabled={createUser.isPending || usersFull} title={usersFull ? "Your package's users limit is full" : undefined}>
                {createUser.isPending ? <span className="spin lt" /> : <Check />} Save user
              </button>
            </div>
          </div>
          {usersFull ? <PkgLimitStrip use={pkgLim.users} one="user" many="users" />
            : pkgLim.users && pkgLim.users.limit !== null ? (
              <div className="pkg-strip" role="status"><span><b>This will be user {(pkgLim.users.used + 1).toLocaleString("en-IN")} of {pkgLim.users.limit.toLocaleString("en-IN")} allowed by your package.</b> Admin, managers and operators all count.</span></div>
            ) : null}
        </header>

        <section className="body">
          <div className="flay">
            <div className="fcol">
              <section className="card fs">
                <div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Account</h3><p>How this person signs in and is reached</p></div></div>
                <div className="fs-b">
                  <div className="grid2">
                    {textField("username", "Username", "e.g. john.doe", { req: true, auto: "off" })}
                    {textField("password", "Password", "At least 6 characters", { req: true, type: "password", auto: "new-password" })}
                    {textField("email", "Email", "john.doe@company.com", { req: true, type: "email" })}
                    {textField("phone", "Phone", "+91 98765 43210", { opt: true })}
                  </div>
                </div>
              </section>

              <section className="card fs">
                <div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Role and company</h3><p>What this person can do, and where</p></div></div>
                <div className="fs-b">
                  <div className="grid2">
                    <FormField
                      control={form.control}
                      name="role"
                      render={({ field }) => (
                        <FormItem className="ff full">
                          <FormLabel className="fl">Role <i className="rq">*</i></FormLabel>
                          {/* Native-style Select replaced by the shared SelectMenu (same values, same options per role). */}
                          <SelectMenu ariaLabel="Role" placeholder="Select role" options={roleOptions} value={field.value} onChange={(v) => field.onChange(v)} />
                          <p className="hlp">{ROLE_TXT[role]}</p>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {isMaster ? (
                      needsCompany && (
                        <FormField
                          control={form.control}
                          name="companyId"
                          render={({ field }) => (
                            <FormItem className={cn("ff full", errs.companyId && "er")}>
                              {/* Was: "COMPANY SCOPE *" */}
                              <FormLabel className="fl">Company <i className="rq">*</i></FormLabel>
                              <ComboBox
                                ariaLabel="Company" placeholder="Select company" searchPlaceholder="Search company..." countNoun="companies" countNounOne="company" emptyText="No companies found"
                                options={(companies as any[]).map((c) => ({ value: String(c.id), label: c.name }))}
                                value={field.value?.toString() ?? ""}
                                onChange={(v) => field.onChange(v)}
                              />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )
                    ) : (
                      needsCompany && (
                        <div className="ff full lk">
                          <label className="fl">Company</label>
                          <div className="in"><input readOnly disabled value={(currentUser as any)?.companyName || "Your company"} /></div>
                          <p className="hlp">The new user is added to your company automatically.</p>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </section>

              {!ROLES_IGNORING_MODULES.includes(role) && (
                <section className="card fs">
                  <div className="fs-h"><span className="fs-n">3</span><div className="fs-t"><h3>Access</h3><p>Pages this person can open</p></div></div>
                  <div className="fs-b">
                    <div className="mods nb">
                      <div className="mtl">
                        {AVAILABLE_MODULES.filter((m) => isMaster || m.id !== "companies").map((mod) => {
                          const on = mods.includes(mod.id);
                          const pkgWhy = pkgLim.blocked[mod.id]; // e.g. "Aggregation is not in your package"
                          const blocked = isBlockedModule(role, mod.id) || !!pkgWhy;
                          return (
                            <label key={mod.id} className={cn("mt", on && !blocked && "on", blocked && "dis")} title={pkgWhy ?? (blocked ? "Not available for this role" : undefined)}>
                              <input
                                type="checkbox" checked={on && !blocked} disabled={blocked}
                                onChange={(e) => { setModsTouched(true); setMods(e.target.checked ? [...mods, mod.id] : mods.filter((m) => m !== mod.id)); }}
                              />
                              <span className="mtc" aria-hidden="true"><Check /></span>
                              <span className="mtx"><b>{mod.label}</b><small>{mod.desc}</small>{pkgWhy ? <small className="pkg-why">{pkgWhy}</small> : null}</span>
                            </label>
                          );
                        })}
                      </div>
                      <p className="hlp">
                        Starts with the usual pages for this role. Change the ticks if needed.
                        {(role === "client_admin" || role === "operator") && " Users and Companies are greyed out: they are only for Admin and above."}
                      </p>
                    </div>
                  </div>
                </section>
              )}
            </div>

            <aside className="rail" aria-label="About new users">
              <div className="card rc">
                <div className="rc-h"><span>Access</span></div>
                <p className="hlp">Each role starts with its usual pages ticked in <b>Access</b>. You can change the ticks here, or later with <b>Edit</b> on the Users list. Super Master always sees every page.</p>
                <p className="hlp">Use a valid email: a wrong address can block the person from signing in.</p>
              </div>
              {/* v4: the "Identity Controls" card was hidden. It said an OTP code is always sent at login, but that depends on the Settings switch. Was:
              Users require active security clearance to log in. Multi-Factor Authentication (MFA) OTP codes will be generated automatically for any client administration or operator login.
              Ensure the email address is valid to prevent login blocks.
              */}
            </aside>
          </div>
        </section>
      </form>
    </Form>
  );
}
