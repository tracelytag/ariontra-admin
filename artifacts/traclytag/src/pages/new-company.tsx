import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useParams } from "wouter";
import { useLeaveConfirm } from "@/components/ari/LeaveConfirm";
import { useGetCurrentUser, useCreateCompany, useUpdateCompany, useListCompanies, getListCompaniesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";

import { ChevronRight, ArrowLeft, Check, Info, Copy } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { FIELD_CHECKS, gstinPanMismatch, panFromGstin, tidy } from "@/lib/validators";

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same fields, same zod rules, same API calls (create / update), same per-section save with
 * confirmations in Edit. The 5 sections are numbered .f3 cards; the old "Forensic Reliability" card (it claimed data is hashed onto
 * an audit trail, which the system does not do) is commented out; the side card is now a plain "Ready to generate codes" checklist
 * worked out from the form values.
 */

/*
 * Validation (owner, 16/12/2026): the format rules now come from lib/validators.ts (same rules in every form). Changes:
 * GSTIN also checks the state code, the PAN part and the check character; PAN checks the holder-type letter; CIN, MSME
 * (Udyam) and Drug licence are now checked; IEC accepts the PAN form (IECs since 2019); GSTIN and PAN must match.
 * In Edit, a field is checked only when it was changed, so a company saved earlier with an old-format value can still
 * be saved. The old rules are kept below, commented out.
 */
const companySchema = z.object({
  name: z.string().trim().min(1, "Company name is required"), // Final QC: sentence case
  email: z.string().trim().min(1, "Email address is required"),
  address: z.string().trim().min(1, "Physical address is required"),
  gstin: z
    .string()
    .min(1, "GSTIN is required")
    .transform((val) => val?.trim().toUpperCase()),
  // Was: .refine((val) => /^[0-9]{2}[A-Z0-9]{10}[A-Z0-9]Z[A-Z0-9]?$/.test(val), "Invalid GSTIN format. ...")
  companyUrl: z
    .string()
    .optional()
    .or(z.literal(""))
    .transform((val) => val?.trim().toLowerCase())
    .refine(
      (val) => !val || (val.startsWith("verify.") && val.split(".").filter(Boolean).length >= 3),
      "Custom domain must use 'verify' as the subdomain (e.g., verify.company.com)"
    ),
  pan: z.string().optional().or(z.literal("")).transform((val) => val?.trim().toUpperCase()),
  // Was: .refine((val) => !val || /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(val), "Invalid Indian PAN format. ...")
  cin: z.string().optional().or(z.literal("")).transform((val) => val?.trim().toUpperCase()),
  msmeRegistrationNo: z.string().optional().or(z.literal("")).transform((val) => tidy("msmeRegistrationNo", val)),
  fssaiLicenseNo: z.string().optional().or(z.literal("")).transform((val) => tidy("fssaiLicenseNo", val)),
  // Was: .refine((val) => !val || /^\d{14}$/.test(val), "Invalid FSSAI License Number format. Expected standard 14 digits.")
  drugLicenseNo: z.string().optional().or(z.literal("")).transform((val) => val?.trim().toUpperCase()),
  iecCode: z.string().optional().or(z.literal("")).transform((val) => val?.trim().toUpperCase()),
  // Was: .refine((val) => !val || /^\d{10}$/.test(val), "Invalid IEC Code format. Expected standard 10 digits.")
  companyPrefix: z.string().optional().or(z.literal("")).transform((val) => val?.trim()),
  // Was: .refine((val) => !val || /^\d{7,11}$/.test(val), "Invalid GS1 Company Prefix format. Expected 7 to 11 digits.")
});
type CompanyForm = z.input<typeof companySchema>;
const UPPER_FIELDS = new Set(["gstin", "pan", "cin", "msmeRegistrationNo", "drugLicenseNo", "iecCode"]);
/* Longest value each identifier can have (typing stops there). */
const MAXLEN: Record<string, number> = { gstin: 15, pan: 10, cin: 21, msmeRegistrationNo: 19, fssaiLicenseNo: 14, iecCode: 10, companyPrefix: 11 };
const CHECKED = ["email", "gstin", "pan", "cin", "msmeRegistrationNo", "fssaiLicenseNo", "drugLicenseNo", "iecCode", "companyPrefix"] as const;

/* Which numbered section each field belongs to (the keys handleSaveSection and dirtySections use). */
const SECTION_OF: Record<string, string> = {
  name: "Basic Company Details", address: "Basic Company Details",
  email: "Contact Information",
  gstin: "Indian Corporate Identifiers", pan: "Indian Corporate Identifiers", cin: "Indian Corporate Identifiers",
  msmeRegistrationNo: "Indian Corporate Identifiers", fssaiLicenseNo: "Indian Corporate Identifiers",
  drugLicenseNo: "Indian Corporate Identifiers", iecCode: "Indian Corporate Identifiers",
  companyPrefix: "GS1 Company Registry", companyUrl: "Custom Domain Setup",
};

import { useConfirmAlerts, requestMultipleConfirmations } from "@/hooks/useConfirmAlerts";

export default function NewCompany() {
  const [copied, setCopied] = useState("");
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(""), 1500); } catch { toast.error("Could not copy"); }
  };
  const { id: idStr } = useParams<{ id?: string }>();
  const id = idStr ? parseInt(idStr, 10) : undefined;
  const isEdit = id !== undefined;

  const { confirmCount } = useConfirmAlerts();
  const { data: user } = useGetCurrentUser();
  const createCompany = useCreateCompany();
  const updateCompany = useUpdateCompany();
  const { data: companies = [] } = useListCompanies();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  // Decision C (17/12/2026): the Super Master's companies list is Master data → Companies (/pkg); admins keep /companies.
  const listPath = user?.role === "super_master" ? "/pkg" : "/companies";
  const [dirtySections, setDirtySections] = useState<Record<string, boolean>>({});

  const markSectionDirty = (sectionName: string) => {
    setDirtySections((prev) => ({ ...prev, [sectionName]: true }));
  };

  const markSectionClean = (sectionName: string) => {
    setDirtySections((prev) => ({ ...prev, [sectionName]: false }));
  };

  const hasAnyDirtySection = Object.values(dirtySections).some(Boolean);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isEdit && hasAnyDirtySection) {
        e.preventDefault();
        e.returnValue = "You have unsaved edited changes! Please confirm or save your changes before leaving.";
        return e.returnValue;
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isEdit, hasAnyDirtySection]);

  // Final QC (14/12/2026): styled confirm instead of the browser's window.confirm. Same rule: asks only when a section has unsaved edits.
  // Was: window.confirm("You have unconfirmed changes in one or more sections! Are you sure you want to leave without saving?")
  const leave = useLeaveConfirm();
  const confirmNavigation = (targetPath: string) => {
    if (isEdit && hasAnyDirtySection) {
      leave.ask(() => setLocation(targetPath));
      return;
    }
    setLocation(targetPath);
  };

  // Saved values (Edit): a field equal to its saved value is not checked again (see the note above the schema).
  const savedRef = useRef<Record<string, string>>({});
  const schema = useMemo(() => companySchema.superRefine((v, ctx) => {
    const same = (k: string) => String((v as any)[k] ?? "").trim().toUpperCase() === String(savedRef.current[k] ?? "").trim().toUpperCase();
    for (const k of CHECKED) {
      if (same(k)) continue;
      const msg = FIELD_CHECKS[k]((v as any)[k]);
      if (msg) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [k], message: msg });
    }
    if (!(same("gstin") && same("pan"))) {
      const mm = gstinPanMismatch(v.gstin, v.pan);
      if (mm) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pan"], message: mm });
    }
  }), []);

  const form = useForm<z.infer<typeof companySchema>>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      email: "",
      address: "",
      gstin: "",
      companyUrl: "",
      pan: "",
      cin: "",
      msmeRegistrationNo: "",
      fssaiLicenseNo: "",
      drugLicenseNo: "",
      iecCode: "",
      companyPrefix: "",
    },
  });

  const company = companies.find(c => c.id === id);

  useEffect(() => {
    if (isEdit && company) {
      savedRef.current = Object.fromEntries(CHECKED.map((k) => [k, String((company as any)[k] ?? "")]));
      form.reset({
        name: company.name || "",
        email: company.email || "",
        address: company.address || "",
        gstin: company.gstin || "",
        companyUrl: company.companyUrl || "",
        pan: company.pan || "",
        cin: company.cin || "",
        msmeRegistrationNo: company.msmeRegistrationNo || "",
        fssaiLicenseNo: company.fssaiLicenseNo || "",
        drugLicenseNo: company.drugLicenseNo || "",
        iecCode: company.iecCode || "",
        companyPrefix: company.companyPrefix || "",
      });
      setDirtySections({});
    }
  }, [company, isEdit]);

  if (user?.role !== "super_master" && user?.role !== "admin") {
    // Final QC: same "Access denied" state as the Companies list. Was: plain red text at the top of an empty page.
    return (
      <div className="ari-pg v4 sheet-sc">
        <div className="empty pf-load">
          <div className="ei g"><Info /></div>
          <p>Access denied</p>
          <span>Super Master or Admin role required.</span>
        </div>
      </div>
    );
  }

  const handleSaveSection = async (sectionName: string) => {
    if (!isEdit || !id) return;
    // Bug fix (16/12/2026): "Save section" saved the values without checking them. Now the same checks as the
    // full form run first, and the cleaned values (capitals, trimmed) are sent.
    const parsed = await schema.safeParseAsync(form.getValues());
    if (!parsed.success) {
      await form.trigger();
      toast.error("Some fields are not valid. Fix the fields marked in red, then save.");
      return;
    }
    const confirmed = await requestMultipleConfirmations(confirmCount, sectionName);
    if (!confirmed) return;

    const values = parsed.data;

    updateCompany.mutate(
      { id, data: values },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
          // The PUT sends every field, so every section is saved now.
          savedRef.current = Object.fromEntries(CHECKED.map((k) => [k, String((values as any)[k] ?? "")]));
          setDirtySections({});
          toast.success(`${sectionName} saved successfully`);
        },
        onError: (error: any) => {
          toast.error(error?.data?.error || `Failed to update ${sectionName}`);
        },
      }
    );
  };

  const onSubmit = (values: z.infer<typeof companySchema>) => {
    if (isEdit) {
      updateCompany.mutate({ id, data: values }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
          setDirtySections({});
          toast.success("Company updated successfully");
          setLocation(listPath);
        },
        onError: (error: any) => {
          toast.error(error?.data?.error || "Failed to update company");
        }
      });
    } else {
      createCompany.mutate({ data: values }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
          toast.success("Company created successfully");
          setLocation(listPath);
        },
        onError: (error: any) => {
          toast.error(error?.data?.error || "Failed to create company");
        }
      });
    }
  };


  const errs = form.formState.errors as Record<string, any>;
  const watched = form.watch();

  /* Each typed change marks its section "Unsaved changes" (bug fix 16/12/2026: markSectionDirty was never called, so the
     chip and the leave warning never showed). Auto-fill: a valid GSTIN fills an empty PAN (characters 3 to 12 of the GSTIN). */
  const change = (name: string, value: string, set: (v: string) => void) => {
    const v = UPPER_FIELDS.has(name) ? value.toUpperCase() : value;
    set(v);
    if (isEdit) markSectionDirty(SECTION_OF[name]);
    if (name === "gstin") {
      const p = panFromGstin(v);
      if (p && !String(form.getValues("pan") || "").trim()) {
        form.setValue("pan", p, { shouldDirty: true, shouldValidate: true });
        toast.success(`PAN ${p} filled from the GSTIN`);
      }
    }
  };

  const tf = (
    name: keyof z.infer<typeof companySchema>,
    label: string,
    placeholder: string,
    o: { req?: boolean; mono?: boolean; full?: boolean; type?: string; area?: boolean; hint?: string; prefix?: string } = {}
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("ff", o.full && "full", errs[name] && "er")}>
          <FormLabel className="fl">
            {label}
            {o.req ? <> <i className="rq">*</i></> : <span className="opt">Optional</span>}
          </FormLabel>
          <div className={cn("in", o.area && "ta")}>
            {o.prefix && <span className="pfx">{o.prefix}</span>}
            <FormControl>
              {o.area
                ? <textarea rows={3} placeholder={placeholder} {...field} onChange={(e) => change(name, e.target.value, field.onChange)} />
                : <input type={o.type || "text"} placeholder={placeholder} className={o.mono ? "mono" : undefined} maxLength={MAXLEN[name]} {...field} onChange={(e) => change(name, e.target.value, field.onChange)} />}
            </FormControl>
          </div>
          {o.hint && <p className="hlp">{o.hint}</p>}
          <FormMessage />
        </FormItem>
      )}
    />
  );

  /* Edit: each section keeps its own save button (same handleSaveSection, same confirmations, same single PUT with all values). */
  const section = (n: number, key: string, title: string, sub: string, body: React.ReactNode) => (
    <section className="card fs">
      <div className="fs-h">
        <span className="fs-n">{n}</span>
        <div className="fs-t"><h3>{title}</h3><p>{sub}</p></div>
        {isEdit && dirtySections[key] && <span className="gchip wn">Unsaved changes</span>}
        {isEdit && (
          <button type="button" className="btn2 sm fs-sv" onClick={() => handleSaveSection(key)}>
            <Check /> Save section
          </button>
        )}
      </div>
      <div className="fs-b"><div className="grid2">{body}</div></div>
    </section>
  );

  const ready = [
    { ok: !!String(watched.gstin || "").trim(), label: "GSTIN added" },
    { ok: !!String(watched.companyPrefix || "").trim(), label: "GS1 company prefix added" },
    { ok: !!String(watched.companyUrl || "").trim(), label: "Verify domain added" },
  ];

  return (
    <Form {...form}>
      {leave.dialog}
      <form onSubmit={form.handleSubmit(onSubmit)} className="ari-pg f3 sheet-sc" noValidate>
        <span className="glow a" aria-hidden="true"></span>
        <span className="glow b" aria-hidden="true"></span>

        <header className="ph sticky">
          <nav className="bc" aria-label="Breadcrumb">
            <span>Master data</span>
            <ChevronRight />
            <a href={listPath} onClick={(e) => { e.preventDefault(); confirmNavigation(listPath); }}>{user?.role === "admin" ? "My company" : "Companies"}</a>
            <ChevronRight />
            <span>{isEdit ? (company?.name || "Edit company") : "Add company"}</span>
          </nav>
          <div className="ph-r">
            <div>
              {/* Was: "Edit Company" / "Add New Company" and long helper sentences */}
              <h1>{isEdit ? "Edit company" : "Add company"}</h1>
              <p>{isEdit ? "Change the company's details. Each section has its own Save button." : "Register a company and its tax and GS1 details."}</p>
            </div>
            <div className="ph-a">
              {!isEdit && <span className="rqn"><i className="rq">*</i> Required</span>}
              <button type="button" className="btn2" onClick={() => confirmNavigation(listPath)}>
                {isEdit ? (<><ArrowLeft /> {user?.role === "admin" ? "Back" : "Back to companies"}</>) : "Cancel"}
              </button>
              {!isEdit && (
                <button type="submit" className="btn" disabled={createCompany.isPending}>
                  {createCompany.isPending ? <span className="spin lt" /> : <Check />} Save company
                </button>
              )}
            </div>
          </div>
        </header>

        <section className="body">
          <div className="flay">
            <div className="fcol">
              {section(1, "Basic Company Details", "Basic company details", "Name and registered address", <>
                {tf("name", "Company name", "e.g. Apex Logistics International", { req: true, full: true })}
                {tf("address", "Physical address", "Full office or main warehouse address", { req: true, full: true, area: true })}
              </>)}
              {section(2, "Contact Information", "Contact", "Where ARIONTRA writes to the company", <>
                {tf("email", "Email address", "compliance@company.com", { req: true, type: "email", full: true })}
              </>)}
              {section(3, "Indian Corporate Identifiers", "Tax and licences", "GSTIN is required; the rest are optional", <>
                {tf("gstin", "GSTIN", "27AAACA1234F1ZA", { req: true, mono: true, hint: "15 characters. The PAN is filled from it." })}
                {tf("pan", "PAN", "AAACA1234F", { mono: true })}
                {tf("cin", "CIN", "L21010MH1999PLC123456", { mono: true, hint: "21 characters" })}
                {tf("msmeRegistrationNo", "MSME Udyam number", "UDYAM-GJ-01-1234567", { mono: true })}
                {tf("fssaiLicenseNo", "FSSAI licence (14 digits)", "12345678901234", { mono: true })}
                {tf("drugLicenseNo", "Drug licence", "G-28/1234-A", { mono: true })}
                {tf("iecCode", "IEC import export code", "AAACA1234F or 0123456789", { mono: true, hint: "10 characters: the PAN (since 2019) or the old 10-digit IEC" })}
              </>)}
              {section(4, "GS1 Company Registry", "GS1 company prefix", "Used to read GTINs and follow GS1 barcode standards", <>
                {tf("companyPrefix", "GS1 company prefix (GCP)", "e.g. 8901023 (7 to 11 digits)", { mono: true, full: true, hint: "Your official GS1 company prefix. It lets ARIONTRA read EAN-13 / GTIN-14 codes of your products." })}
              </>)}
              {section(5, "Custom Domain Setup", "Verify domain", "The web address customers open when they scan", <>
                {tf("companyUrl", "Verify domain", "verify.company.com", { mono: true, full: true, prefix: "https://", hint: "Must start with verify. (for example verify.company.com). After saving, add the CNAME record shown below at the domain registrar." })}
                {/* Was the "DNS setup" popup on the Companies list (owner, 2026-12-08: no popups). Same CNAME instructions, now on this page once a domain is saved.
                    The old apex A record (76.76.21.21) stays hidden: the form only accepts verify.* domains, so it never applied. */}
                {isEdit && company?.companyUrl && (
                  <div className="ff full dns-box">
                    <p className="dns-p">To show verification pages at <b className="mono-s">https://{company.companyUrl}</b>, the company adds this record at its domain registrar:</p>
                    <div className="dns-t">
                      <div className="dns-r h"><span>Type</span><span>Host / name</span><span>Value / target</span><span /></div>
                      <div className="dns-r">
                        <span className="mono-s"><b>CNAME</b></span>
                        <span className="mono-s">{String(company.companyUrl).split(".")[0]}</span>
                        <span className="mono-s brk">{window.location.hostname}</span>
                        <button type="button" className="ib" title="Copy target" aria-label="Copy target" onClick={() => copy("t", window.location.hostname)}>{copied === "t" ? <Check /> : <Copy />}</button>
                      </div>
                    </div>
                    <p className="hlp"><Info className="inl" /> DNS changes can take 24–48 hours to spread. Once it works, customers who open this address land on this company's product verification page.</p>
                  </div>
                )}
              </>)}
              {/* Hidden: "Forensic Reliability" card (it claimed the data is cryptographically hashed onto an audit trail, which the system does not do). */}
            </div>

            <aside className="rail" aria-label="Setup checklist">
              <div className="card rc">
                <div className="rc-h"><span>Ready to generate codes</span></div>
                <ul className="chk">
                  {ready.map((r) => (
                    <li key={r.label} className={cn(r.ok && "on")}><i aria-hidden="true">{r.ok ? <Check /> : null}</i>{r.label}</li>
                  ))}
                </ul>
                <p className="hlp"><Info className="inl" /> Missing items do not stop you from saving.</p>
              </div>
            </aside>
          </div>
        </section>
      </form>
    </Form>
  );
}
