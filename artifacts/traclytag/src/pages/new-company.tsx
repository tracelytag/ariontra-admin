import { useState, useEffect } from "react";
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

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same fields, same zod rules, same API calls (create / update), same per-section save with
 * confirmations in Edit. The 5 sections are numbered .f3 cards; the old "Forensic Reliability" card (it claimed data is hashed onto
 * an audit trail, which the system does not do) is commented out; the side card is now a plain "Ready to generate codes" checklist
 * worked out from the form values.
 */

const companySchema = z.object({
  name: z.string().min(1, "Company name is required"), // Final QC: sentence case
  email: z.string().email("Invalid email address"),
  address: z.string().min(1, "Physical address is required"),
  gstin: z
    .string()
    .min(1, "GSTIN is required")
    .transform((val) => val?.trim().toUpperCase())
    .refine(
      (val) => /^[0-9]{2}[A-Z0-9]{10}[A-Z0-9]Z[A-Z0-9]?$/.test(val),
      "Invalid GSTIN format. Expected: 2-digit state code, 10-char PAN, 1-char registration code, 'Z', and optional check code (e.g., 27AAAAA0000A1Z5)."
    ),
  companyUrl: z
    .string()
    .optional()
    .or(z.literal(""))
    .transform((val) => val?.trim().toLowerCase())
    .refine(
      (val) => !val || (val.startsWith("verify.") && val.split(".").filter(Boolean).length >= 3),
      "Custom domain must use 'verify' as the subdomain (e.g., verify.company.com)"
    ),
  pan: z
    .string()
    .optional()
    .or(z.literal(""))
    .transform((val) => val?.trim().toUpperCase())
    .refine(
      (val) => !val || /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(val),
      "Invalid Indian PAN format. Expected: 5 letters, 4 digits, 1 letter (e.g., ABCDE1234F)."
    ),
  cin: z
    .string()
    .optional()
    .or(z.literal(""))
    .transform((val) => val?.trim().toUpperCase()),
  msmeRegistrationNo: z
    .string()
    .optional()
    .or(z.literal("")),
  fssaiLicenseNo: z
    .string()
    .optional()
    .or(z.literal(""))
    .refine(
      (val) => !val || /^\d{14}$/.test(val),
      "Invalid FSSAI License Number format. Expected standard 14 digits."
    ),
  drugLicenseNo: z
    .string()
    .optional()
    .or(z.literal("")),
  iecCode: z
    .string()
    .optional()
    .or(z.literal(""))
    .refine(
      (val) => !val || /^\d{10}$/.test(val),
      "Invalid IEC Code format. Expected standard 10 digits."
    ),
  companyPrefix: z
    .string()
    .optional()
    .or(z.literal(""))
    .refine(
      (val) => !val || /^\d{7,11}$/.test(val),
      "Invalid GS1 Company Prefix format. Expected 7 to 11 digits."
    ),
});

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

  const form = useForm<z.infer<typeof companySchema>>({
    resolver: zodResolver(companySchema),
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

  if (user?.role !== "master" && user?.role !== "super_master" && user?.role !== "admin") {
    // Final QC: same "Access denied" state as the Companies list. Was: plain red text at the top of an empty page.
    return (
      <div className="ari-pg v4 sheet-sc">
        <div className="empty pf-load">
          <div className="ei g"><Info /></div>
          <p>Access denied</p>
          <span>Master or Admin role required.</span>
        </div>
      </div>
    );
  }

  const handleSaveSection = async (sectionName: string) => {
    if (!isEdit || !id) return;
    const confirmed = await requestMultipleConfirmations(confirmCount, sectionName);
    if (!confirmed) return;

    const values = form.getValues();

    updateCompany.mutate(
      { id, data: values },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
          markSectionClean(sectionName);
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
          setLocation("/companies");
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
          setLocation("/companies");
        },
        onError: (error: any) => {
          toast.error(error?.data?.error || "Failed to create company");
        }
      });
    }
  };


  const errs = form.formState.errors as Record<string, any>;
  const watched = form.watch();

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
                ? <textarea rows={3} placeholder={placeholder} {...field} />
                : <input type={o.type || "text"} placeholder={placeholder} className={o.mono ? "mono" : undefined} {...field} />}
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
            <a href="/companies" onClick={(e) => { e.preventDefault(); confirmNavigation("/companies"); }}>{user?.role === "admin" ? "My company" : "Companies"}</a>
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
              <button type="button" className="btn2" onClick={() => confirmNavigation("/companies")}>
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
                {tf("gstin", "GSTIN", "27AAAAA0000A1Z5", { req: true, mono: true })}
                {tf("pan", "PAN", "ABCDE1234F", { mono: true })}
                {tf("cin", "CIN", "L21010MH1999PLC123456", { mono: true })}
                {tf("msmeRegistrationNo", "MSME Udyam number", "UDYAM-GJ-01-1234567", { mono: true })}
                {tf("fssaiLicenseNo", "FSSAI licence (14 digits)", "12345678901234", { mono: true })}
                {tf("drugLicenseNo", "Drug licence", "G-28/1234-A", { mono: true })}
                {tf("iecCode", "IEC import export code (10 digits)", "0123456789", { mono: true })}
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
