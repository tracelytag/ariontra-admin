import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useParams } from "wouter";
import { useLeaveConfirm } from "@/components/ari/LeaveConfirm";
import {
  useCreateLocation,
  getListLocationsQueryKey,
  useGetMyCompany,
  useListLocations,
  useGetCurrentUser,
  useListCompanies,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";

import { ChevronRight, ArrowLeft, Check } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ComboBox, SelectMenu } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { phoneError, glnError } from "@/lib/validators";
import { usePkgLimits, PkgLimitStrip } from "@/components/pkg/PkgLimits"; // client screens page 4
/* v4: the old Button / Input / native Select imports are no longer used (all fields use the .f3 form look and the shared pickers). */

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same fields, same zod rules, same API calls (create and PUT), same per-section save with
 * confirmations in Edit. Hidden because nothing is saved for them (no database column): contact person, email, country, ZIP,
 * licence no. and the "Map location" placeholder (commented out below, not deleted).
 */

const locationSchema = z.object({
  locationType: z.string().min(1, "Type is required"),
  uniqueName: z.string().min(1, "Unique location code is required"), // Final QC: matches the field label
  locationName: z.string().min(1, "Location name is required"),
  contactNo: z.string().trim().min(1, "Contact number is required"),
  address: z.string().min(1, "Address is required"),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  gln: z
    .string()
    .optional()
    .or(z.literal(""))
    .transform((val) => val?.trim()),
    // Was: .refine((val) => !val || /^\d{13}$/.test(val), "Invalid GLN format. Expected standard 13 digits.")
});
/* Format checks (owner, 16/12/2026) from lib/validators.ts: phone (mobile, or landline with STD code) and GLN
   (13 digits with the GS1 check digit). In Edit a field is checked only when it was changed. */
const LOC_CHECKS = { contactNo: phoneError, gln: glnError } as const;
const SECTION_OF: Record<string, string> = {
  locationType: "Basic location details", uniqueName: "Basic location details", locationName: "Basic location details", gln: "Basic location details",
  contactNo: "Contact information",
  address: "Address details", city: "Address details", state: "Address details",
};

import { useConfirmAlerts, requestMultipleConfirmations } from "@/hooks/useConfirmAlerts";

type LocationForm = z.infer<typeof locationSchema>;

export default function NewLocation() {
  const { id: idStr } = useParams<{ id?: string }>();
  const id = idStr ? parseInt(idStr, 10) : undefined;
  const isEdit = id !== undefined;

  const { confirmCount } = useConfirmAlerts();
  const createLocation = useCreateLocation();
  // Client screens page 4: on Add only (never on Edit), the package's plants limit (screens only).
  const pkgLim = usePkgLimits();
  const plantsFull = !isEdit && !!pkgLim.plants?.full;
  const { data: currentUser } = useGetCurrentUser();
  const isMaster = currentUser?.role === "super_master";
  const { data: companies = [] } = useListCompanies({ query: { enabled: isMaster } } as any);
  const { data: myCompany } = useGetMyCompany();
  const { data: locations = [] } = useListLocations();
  const loc = locations.find(l => l.id === id);
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  // Local/UI Mock States for compliance / address mapping
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("none");
  const [contactPerson, setContactPerson] = useState("");
  const [emailAddress, setEmailAddress] = useState("");
  const [country, setCountry] = useState("India");
  const [zipCode, setZipCode] = useState("");
  const [licenseNo, setLicenseNo] = useState("");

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

  const savedRef = useRef<Record<string, string>>({});
  const schema = useMemo(() => locationSchema.superRefine((v, ctx) => {
    for (const k of Object.keys(LOC_CHECKS) as (keyof typeof LOC_CHECKS)[]) {
      if (String(v[k] ?? "").trim() === String(savedRef.current[k] ?? "").trim()) continue;
      const m = LOC_CHECKS[k](v[k]);
      if (m) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [k], message: m });
    }
  }), []);

  const form = useForm<LocationForm>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      locationType: "Warehouse",
      uniqueName: "",
      locationName: "",
      contactNo: "",
      address: "",
      city: "",
      state: "",
      gln: "",
    },
  });

  useEffect(() => {
    if (isEdit && loc) {
      savedRef.current = { contactNo: loc.contactNo || "", gln: loc.gln || "" };
      form.reset({
        locationType: loc.locationType || "Warehouse",
        uniqueName: loc.uniqueName || "",
        locationName: loc.locationName || "",
        contactNo: loc.contactNo || "",
        address: loc.address || "",
        city: loc.city || "",
        state: loc.state || "",
        gln: loc.gln || "",
      });
      if (loc.companyId) {
        setSelectedCompanyId(String(loc.companyId));
      } else {
        setSelectedCompanyId("none");
      }
      setDirtySections({});
    }
  }, [loc, isEdit]);

  const getPayload = () => {
    const values = form.getValues();
    return {
      ...values,
      companyId: isMaster
        ? selectedCompanyId && selectedCompanyId !== "none"
          ? Number(selectedCompanyId)
          : null
        : undefined,
    };
  };

  const handleSaveSection = async (sectionName: string) => {
    if (!isEdit || !id) return;
    // Bug fix (16/12/2026): "Save section" saved without checking the fields. Now the same checks as the full form run first.
    if (!(await form.trigger())) {
      toast.error("Some fields are not valid. Fix the fields marked in red, then save.");
      return;
    }
    const confirmed = await requestMultipleConfirmations(confirmCount, sectionName);
    if (!confirmed) return;

    const payload = getPayload();

    try {
      const res = await fetch(`/api/locations/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to update ${sectionName}`);
      }
      queryClient.invalidateQueries({
        queryKey: getListLocationsQueryKey(),
      });
      // The PUT sends every field, so every section is saved now.
      savedRef.current = { contactNo: String(payload.contactNo ?? ""), gln: String(payload.gln ?? "") };
      setDirtySections({});
      toast.success(`${sectionName} saved successfully`);
    } catch (error: any) {
      toast.error(error.message || `Failed to update ${sectionName}`);
    }
  };

  const onSubmit = (values: LocationForm) => {
    const payload = getPayload();

    if (isEdit) {
      fetch(`/api/locations/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(async (res) => {
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || "Failed to update location");
          }
          queryClient.invalidateQueries({
            queryKey: getListLocationsQueryKey(),
          });
          setDirtySections({});
          toast.success("Location updated successfully");
          setLocation("/locations");
        })
        .catch((error) => {
          toast.error(error.message || "Failed to update location");
        });
    } else {
      createLocation.mutate(
        { data: payload as any },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({
              queryKey: getListLocationsQueryKey(),
            });
            toast.success("Location created successfully");
            setLocation("/locations");
          },
          onError: (error: any) => {
            toast.error(error?.data?.error || "Failed to create location");
          },
        }
      );
    }
  };


  const errs = form.formState.errors as Record<string, any>;
  const TYPES = ["Warehouse", "Factory", "Distributor", "Retailer", "Transshipment Center"];
  const typeOptions = TYPES.map((t) => ({ value: t, label: t }));
  const companyOptions = [
    { value: "none", label: "No company (system location)" },
    ...[...(companies as any[])].sort((a, b) => String(a.name).localeCompare(String(b.name))).map((c: any) => ({ value: String(c.id), label: c.name })),
  ];

  const tf = (
    name: "uniqueName" | "locationName" | "gln" | "contactNo" | "address" | "city" | "state",
    label: string,
    placeholder: string,
    o: { req?: boolean; mono?: boolean; upper?: boolean; full?: boolean; type?: string; hint?: string } = {}
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("ff", o.full && "full", errs[name] && "er")}>
          <FormLabel className="fl">
            {label}
            {o.req && <> <i className="rq">*</i></>}
            {!o.req && <span className="opt">Optional</span>}
          </FormLabel>
          <div className="in">
            <FormControl>
              <input type={o.type || "text"} placeholder={placeholder} className={o.mono ? "mono" : undefined} maxLength={name === "gln" ? 13 : undefined} {...field}
                onChange={(e) => { field.onChange(e.target.value); if (isEdit) markSectionDirty(SECTION_OF[name]); }} />
            </FormControl>
          </div>
          {o.hint && <p className="hlp">{o.hint}</p>}
          <FormMessage />
        </FormItem>
      )}
    />
  );

  /* Edit: each section keeps its own save button (same handleSaveSection, same confirmations). */
  const section = (n: number, title: string, sub: string, body: React.ReactNode) => (
    <section className="card fs">
      <div className="fs-h">
        <span className="fs-n">{n}</span>
        <div className="fs-t"><h3>{title}</h3><p>{sub}</p></div>
        {isEdit && dirtySections[title] && <span className="gchip wn">Unsaved changes</span>}
        {isEdit && (
          <button type="button" className="btn2 sm fs-sv" onClick={() => handleSaveSection(title)}>
            <Check /> Save section
          </button>
        )}
      </div>
      <div className="fs-b"><div className="grid2">{body}</div></div>
    </section>
  );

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
            <a href="/locations" onClick={(e) => { e.preventDefault(); confirmNavigation("/locations"); }}>Locations</a>
            <ChevronRight />
            <span>{isEdit ? (loc?.locationName || "Edit location") : "Add location"}</span>
          </nav>
          <div className="ph-r">
            <div>
              {/* Was: "Edit Location Details" / "Add New Location" and long helper sentences */}
              <h1>{isEdit ? "Edit location" : "Add location"}</h1>
              <p>{isEdit ? "Change the details of this site. Each section has its own Save button." : "Register a factory, warehouse or other site."}</p>
            </div>
            <div className="ph-a">
              {!isEdit && <span className="rqn"><i className="rq">*</i> Required</span>}
              <button type="button" className="btn2" onClick={() => confirmNavigation("/locations")}>
                {isEdit ? (<><ArrowLeft /> Back to locations</>) : "Cancel"}
              </button>
              {!isEdit && (
                <button type="submit" className="btn" disabled={createLocation.isPending || plantsFull} title={plantsFull ? "Your package's plants limit is full" : undefined}>
                  {createLocation.isPending ? <span className="spin lt" /> : <Check />} Save location
                </button>
              )}
            </div>
          </div>
          {plantsFull ? <PkgLimitStrip use={pkgLim.plants} one="plant" many="plants" /> : null}
        </header>

        <section className="body">
          <div className="flay">
            <div className="fcol">
              {section(1, "Basic location details", "What and where it is called", <>
                <FormField
                  control={form.control}
                  name="locationType"
                  render={({ field }) => (
                    <FormItem className={cn("ff", errs.locationType && "er")}>
                      <FormLabel className="fl">Location type <i className="rq">*</i></FormLabel>
                      <SelectMenu ariaLabel="Location type" placeholder="Select type" options={typeOptions} value={field.value} onChange={(v) => { field.onChange(v); if (isEdit) markSectionDirty(SECTION_OF.locationType); }} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {tf("uniqueName", "Unique location code", "e.g. WH-PUNE-01", { req: true, mono: true })}
                {tf("locationName", "Location name", "e.g. Pune Central Warehouse", { req: true, full: true })}
                {tf("gln", "GLN (13 digits)", "e.g. 8901023000010", { mono: true, full: true, hint: "GS1 Global Location Number of this plant or warehouse. The last digit is a check digit." })}
                {isMaster && (
                  <div className="ff full">
                    <label className="fl">Assign to company <span className="opt">Optional</span></label>
                    <ComboBox
                      ariaLabel="Assign to company" options={companyOptions} value={selectedCompanyId}
                      onChange={(v) => { setSelectedCompanyId(v || "none"); if (isEdit) markSectionDirty("Basic location details"); }}
                      placeholder="No company (system location)" searchPlaceholder="Search company..." countNoun="companies" countNounOne="company" emptyText="No companies found"
                    />
                    <p className="hlp">Leave as "No company" for a system location, or pick the company this site belongs to.</p>
                  </div>
                )}
              </>)}

              {section(2, "Contact information", "How to reach the site", <>
                {/* Hidden (not saved anywhere): contact person name and email address inputs (states contactPerson / emailAddress are kept above). */}
                {tf("contactNo", "Phone number", "+91 98765 43210", { req: true, type: "tel", full: true, hint: "10-digit mobile, or landline with STD code (e.g. 020 2612 3456)" })}
              </>)}

              {section(3, "Address details", "Where it is", <>
                {tf("address", "Street address", "Plot no, street, landmark", { req: true, full: true })}
                {tf("city", "City", "City", { req: true })}
                {tf("state", "State / province", "State", { req: true })}
                {/* Hidden (not saved anywhere): Country and ZIP / postal code (states country / zipCode are kept above). */}
              </>)}
            </div>

            <aside className="rail" aria-label="Company details">
              <div className="card rc">
                <div className="rc-h"><span>Company GSTIN</span></div>
                <div className="in lk"><input readOnly disabled value={myCompany?.gstin || "Not registered"} className="mono" aria-label="Company GSTIN (read only)" /></div>
                <p className="hlp">Read only. Taken from your company profile.</p>
                {/* Hidden (not saved anywhere): "Licence number" input (state licenseNo is kept above) and the "Map location" placeholder card. */}
              </div>
            </aside>
          </div>
        </section>
      </form>
    </Form>
  );
}
