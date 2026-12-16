import { useEffect } from "react";
import { useGetCurrentUser } from "@workspace/api-client-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getGetCurrentUserQueryKey } from "@workspace/api-client-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { Check, ChevronRight } from "lucide-react";

import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { cn } from "@/lib/utils";

const profileSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters"),
  email: z.string().email("Invalid email address"),
  phone: z.string().optional().or(z.literal("")),
  currentPassword: z.string().optional().or(z.literal("")),
  password: z.string().optional().or(z.literal("")),
  confirmPassword: z.string().optional().or(z.literal("")),
}).refine((data) => {
  if (data.password && data.password.length > 0) {
    return !!data.currentPassword && data.currentPassword.length > 0;
  }
  return true;
}, {
  message: "Current password is required to set a new password",
  path: ["currentPassword"]
}).refine((data) => {
  if (data.password && data.password.length > 0) {
    return data.password.length >= 6;
  }
  return true;
}, {
  message: "Password must be at least 6 characters",
  path: ["password"]
}).refine((data) => {
  if (data.password && data.password.length > 0) {
    return data.password === data.confirmPassword;
  }
  return true;
}, {
  message: "Passwords do not match",
  path: ["confirmPassword"]
});

type ProfileFormValues = z.infer<typeof profileSchema>;

// ---------- v2 presentation helpers (labels only; no data or permission change) ----------
const ROLE_NAME: Record<string, string> = {
  super_master: "Super Master",
  // master: "Master", // "master" role removed (owner, 16/12/2026)
  admin: "Admin",
  client_admin: "Manager",
  operator: "Operator",
};
const ROLE_TXT: Record<string, string> = {
  operator: "Uses only the modules ticked for them (e.g. mapping on the line).",
  client_admin: "Company staff (production, QA). Uses only the modules the Admin ticks.",
  admin: "Owns the company in ARIONTRA: company details, users and all modules of its plan.",
  // master: "ARIONTRA team: all companies, no destructive actions.", // "master" role removed (owner, 16/12/2026)
  super_master: "ARIONTRA owner: whole platform, plans and System settings.",
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Profile() {
  const { data: user } = useGetCurrentUser();
  const queryClient = useQueryClient();

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      username: "",
      email: "",
      phone: "",
      currentPassword: "",
      password: "",
      confirmPassword: "",
    },
  });

  // Pre-fill form when user data is available
  useEffect(() => {
    if (user) {
      form.reset({
        username: user.username || "",
        email: user.email || "",
        phone: (user as any).phone || "",
        currentPassword: "",
        password: "",
        confirmPassword: "",
      });
    }
  }, [user, form]);

  const updateProfileMutation = useMutation({
    mutationFn: async (data: ProfileFormValues) => {
      const res = await fetch("/api/users/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: data.username,
          email: data.email,
          phone: data.phone || null,
          currentPassword: data.currentPassword || null,
          password: data.password || null,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to update profile settings.");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
      toast.success("Profile updated successfully!");
      form.setValue("currentPassword", "");
      form.setValue("password", "");
      form.setValue("confirmPassword", "");
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to update profile.");
    }
  });

  if (!user) {
    return (
      <div className="ari-pg f3 sheet-sc">
        <div className="empty pf-load">
          <i className="spin dk" aria-hidden="true" />
          <p>Loading user profile...</p>
        </div>
      </div>
    );
  }

  const onSubmit = (values: ProfileFormValues) => {
    updateProfileMutation.mutate(values);
  };

  const getInitials = (name: string) => {
    return name.slice(0, 2).toUpperCase();
  };

  const errs = form.formState.errors;
  const u: any = user;
  const role: string = user.role;
  const hasCompany = Boolean(user.companyName);
  const plan: string | null = u.subscriptionPlan ?? null;
  const planKey = plan ? String(plan).toLowerCase() : "";
  const renew = u.subscriptionExpiresAt
    ? new Date(u.subscriptionExpiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "No end date set";

  const textField = (
    name: "username" | "email" | "phone" | "currentPassword" | "password" | "confirmPassword",
    label: string,
    placeholder: string,
    o: { type?: string; req?: boolean; opt?: boolean; full?: boolean; auto?: string } = {}
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("ff", o.full && "full", errs[name] && "er")}>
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

        {/* v4: forms keep the v3 card look (.f3) and the sticky header, no hero (see UI-REDESIGN.md). */}
        <header className="ph sticky">
          <nav className="bc" aria-label="Breadcrumb">
            <span>Account</span>
            <ChevronRight />
            <span>Profile</span>
          </nav>
          <div className="ph-r">
            <div>
              <h1>Profile</h1>
              <p>Your sign-in details and password.</p>
            </div>
            <div className="ph-a">
              <button type="submit" className="btn" disabled={updateProfileMutation.isPending}>
                {updateProfileMutation.isPending ? <span className="spin lt" /> : <Check />}
                {updateProfileMutation.isPending ? "Saving changes..." : "Save changes"}
              </button>
            </div>
          </div>
        </header>

        <section className="body">
          <div className="flay">
            <div className="fcol">
              <section className="card fs" id="s-pa">
                <div className="fs-h">
                  <span className="fs-n">1</span>
                  <div className="fs-t">
                    <h3>Account</h3>
                    <p>Used to sign in and receive OTP emails</p>
                  </div>
                </div>
                <div className="fs-b">
                  <div className="grid2">
                    {textField("username", "Username", "Username", { req: true, auto: "username" })}
                    {textField("email", "Email", "name@company.com", { type: "email", req: true, auto: "email" })}
                    {textField("phone", "Phone", "+91 98765 43210", { opt: true, auto: "tel" })}
                  </div>
                </div>
              </section>

              <section className="card fs" id="s-pw">
                <div className="fs-h">
                  <span className="fs-n">2</span>
                  <div className="fs-t">
                    <h3>Change password</h3>
                    <p>Leave empty to keep your current password</p>
                  </div>
                </div>
                <div className="fs-b">
                  <div className="grid2">
                    {textField("currentPassword", "Current password", "Enter current password", { type: "password", full: true, auto: "current-password" })}
                    {textField("password", "New password", "At least 6 characters", { type: "password", auto: "new-password" })}
                    {textField("confirmPassword", "Confirm new password", "Type it again", { type: "password", auto: "new-password" })}
                  </div>
                </div>
              </section>
            </div>

            <aside className="rail" aria-label="Your account">
              <div className="card rc pfc">
                <span className="cav lg">{getInitials(user.username)}</span>
                <b>{user.username}</b>
                <span className={cn("rol", role)}>{ROLE_NAME[role] || role.replace("_", " ")}</span>
                <dl>
                  <dt>Company</dt>
                  <dd>{user.companyName || "ARIONTRA team (all companies)"}</dd>
                  <dt>Access</dt>
                  <dd>{ROLE_TXT[role] || "—"}</dd>
                </dl>
              </div>

              {/* Company plan: shown only for company users whose company has a plan (masters have none). */}
              {hasCompany && plan && (
                <div className="card rc">
                  <div className="rc-h"><span>Company plan</span></div>
                  <dl className="pdl">
                    <dt>Plan</dt>
                    <dd><span className={cn("plan", planKey)}>{cap(String(plan))}</span></dd>
                    <dt>Status</dt>
                    <dd>{u.subscriptionStatus ? cap(String(u.subscriptionStatus)) : "—"}</dd>
                    <dt>Renews</dt>
                    <dd>{renew}</dd>
                  </dl>
                </div>
              )}
            </aside>
          </div>
        </section>
      </form>
    </Form>
  );
}
