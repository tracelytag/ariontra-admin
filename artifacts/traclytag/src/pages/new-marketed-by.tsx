import { useState, useEffect, useMemo } from "react";
import { useLocation, useParams } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useGetCurrentUser, useListCompanies, useListProducts, customFetch } from "@workspace/api-client-react";
import { toast } from "sonner";
import { ChevronRight, ArrowLeft, Check, AlertTriangle, Briefcase } from "lucide-react";
import { ComboBox } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { FIELD_CHECKS, gstinPanMismatch, panFromGstin, tidy } from "@/lib/validators";
import type { MarketedByItem } from "@/pages/marketed-by";

/*
 * UI redesign v4 (owner, 2026-12-08): the Add / Edit marketed by popup is now its own page.
 * Same fields, same API calls (POST /api/marketed-by, PUT /api/marketed-by/:id), same required name, same payload.
 * The edit page finds the entry in the same GET /api/marketed-by list the list page uses (no new API call).
 */

/* Longest value each identifier can have (typing stops there). */
const MAXLEN: Partial<Record<string, number>> = { gstin: 15, pan: 10, cin: 21, fssaiLicenseNo: 14 };

const EMPTY = {
  companyId: undefined as number | undefined,
  name: "",
  email: "",
  phone: "",
  address: "",
  gstin: "",
  pan: "",
  cin: "",
  fssaiLicenseNo: "",
  drugLicenseNo: "",
};
type FormData = typeof EMPTY;

export default function NewMarketedBy() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { id: idStr } = useParams<{ id?: string }>();
  const editId = idStr ? Number(idStr) : null;
  const isEdit = editId !== null && !Number.isNaN(editId);

  const { data: user } = useGetCurrentUser();
  const isMaster = user?.role === "super_master";
  const { data: companies = [] } = useListCompanies({ query: { enabled: isMaster } } as any);
  const { data: products = [] } = useListProducts();
  const { data: list = [], isLoading } = useQuery<MarketedByItem[]>({
    queryKey: ["/api/marketed-by"],
    queryFn: async () => customFetch<MarketedByItem[]>("/api/marketed-by"),
  });

  const editingItem = isEdit ? list.find((m) => m.id === editId) || null : null;
  const [formData, setFormData] = useState<FormData>(EMPTY);
  const [filled, setFilled] = useState(false);

  // Edit: fill the form once the entry is loaded (same values the old popup used).
  useEffect(() => {
    if (!isEdit || filled || !editingItem) return;
    setFormData({
      companyId: editingItem.companyId || (user?.companyId || undefined),
      name: editingItem.name,
      email: editingItem.email || "",
      phone: editingItem.phone || "",
      address: editingItem.address || "",
      gstin: editingItem.gstin || "",
      pan: editingItem.pan || "",
      cin: editingItem.cin || "",
      fssaiLicenseNo: editingItem.fssaiLicenseNo || "",
      drugLicenseNo: editingItem.drugLicenseNo || "",
    });
    setFilled(true);
  }, [isEdit, filled, editingItem, user?.companyId]);

  // Add: same default company as the old popup (masters: first company; others: own company).
  useEffect(() => {
    if (isEdit || filled || !user) return;
    const def = isMaster ? ((companies as any[])[0]?.id || undefined) : (user.companyId || undefined);
    if (def === undefined) return;
    setFormData((f) => (f.companyId === undefined ? { ...f, companyId: def } : f));
  }, [isEdit, filled, user, isMaster, companies]);

  const goBack = () => setLocation("/marketed-by");

  const createMutation = useMutation({
    mutationFn: async (payload: FormData) =>
      customFetch<MarketedByItem>("/api/marketed-by", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketed-by"] });
      toast.success("Marketed By entity added successfully");
      goBack();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to add entity");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: FormData }) =>
      customFetch<MarketedByItem>(`/api/marketed-by/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketed-by"] });
      toast.success("Marketed By entity updated successfully");
      goBack();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to update entity");
    },
  });

  const [nameErr, setNameErr] = useState(false);
  /* Format checks (owner, 16/12/2026), same rules as every form (lib/validators.ts). In Edit a field is checked only
     when it was changed, so an entry saved earlier with an old-format value can still be saved. */
  const [errs, setErrs] = useState<Partial<Record<keyof FormData, string>>>({});
  const CHECKED = ["gstin", "pan", "cin", "fssaiLicenseNo", "drugLicenseNo", "email", "phone"] as const;
  const checkAll = (d: FormData) => {
    const out: Partial<Record<keyof FormData, string>> = {};
    const same = (k: keyof FormData) => !!editingItem && String(d[k] ?? "").trim().toUpperCase() === String((editingItem as any)[k] ?? "").trim().toUpperCase();
    for (const k of CHECKED) {
      if (same(k)) continue;
      const m = FIELD_CHECKS[k](d[k]);
      if (m) out[k] = m;
    }
    if (!out.pan && !(same("gstin") && same("pan"))) {
      const mm = gstinPanMismatch(d.gstin, d.pan);
      if (mm) out.pan = mm;
    }
    return out;
  };
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = checkAll(formData);
    setErrs(found);
    if (!formData.name.trim()) {
      // Final QC: the error also shows under the field (was a browser bubble "Please fill out this field").
      setNameErr(true);
      toast.error("Marketed by name is required");
      return;
    }
    if (Object.keys(found).length) {
      toast.error("Some fields are not valid. Fix the fields marked in red, then save.");
      return;
    }
    const finalPayload = {
      ...formData,
      // Same fields; values saved cleaned (trimmed, identifiers in capitals).
      ...Object.fromEntries((["gstin", "pan", "cin", "fssaiLicenseNo", "drugLicenseNo", "email", "phone"] as const).map((k) => [k, tidy(k, formData[k])])),
      companyId: isMaster ? formData.companyId : (user?.companyId || formData.companyId),
    };
    if (isEdit && editingItem) {
      updateMutation.mutate({ id: editingItem.id, payload: finalPayload });
    } else {
      createMutation.mutate(finalPayload);
    }
  };

  /* Products that save this name (same company, same text), for the note and the side card. */
  const usedByCount = useMemo(() => {
    if (!editingItem) return 0;
    const key = editingItem.name.trim().toLowerCase();
    return (products as any[]).filter(
      (p) => (p.companyId ?? null) === (editingItem.companyId ?? null) && String(p.marketedBy || "").trim().toLowerCase() === key
    ).length;
  }, [products, editingItem]);

  const saving = createMutation.isPending || updateMutation.isPending;
  const companyOptions = [...(companies as any[])]
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map((c) => ({ value: String(c.id), label: c.name }));

  const field = (
    id: string, label: string, key: keyof FormData, placeholder: string,
    o: { req?: boolean; full?: boolean; mono?: boolean; upper?: boolean; type?: string; hint?: string; area?: boolean } = {}
  ) => (
    <div className={cn("ff", o.full && "full", ((key === "name" && nameErr) || errs[key]) && "er")}>
      <label className="fl" htmlFor={id}>{label}{o.req && <> <i className="rq">*</i></>}</label>
      <div className={cn("in", o.area && "ta")}>
        {o.area ? (
          <textarea id={id} rows={3} placeholder={placeholder} value={String(formData[key] ?? "")} onChange={(e) => setFormData({ ...formData, [key]: e.target.value })} />
        ) : (
          <input
            id={id} type={o.type || "text"} placeholder={placeholder} required={o.req} className={o.mono ? "mono" : undefined}
            value={String(formData[key] ?? "")}
            maxLength={MAXLEN[key]}
            onChange={(e) => {
              if (key === "name") setNameErr(false);
              const v = o.upper ? e.target.value.toUpperCase() : e.target.value;
              const next = { ...formData, [key]: v };
              // Auto-fill: a valid GSTIN fills an empty PAN (characters 3 to 12 of the GSTIN).
              if (key === "gstin" && panFromGstin(v) && !formData.pan.trim()) {
                next.pan = panFromGstin(v);
                toast.success(`PAN ${next.pan} filled from the GSTIN`);
              }
              setFormData(next);
              if (errs[key] || (key === "gstin" && errs.pan)) setErrs((p) => ({ ...p, [key]: undefined, ...(key === "gstin" ? { pan: undefined } : {}) }));
            }}
            onBlur={() => { if (key !== "name" && key !== "address" && String(formData[key] ?? "").trim()) setErrs((p) => ({ ...p, [key]: checkAll(formData)[key] })); }}
          />
        )}
      </div>
      {key === "name" && nameErr && <p className="erm">Marketed by name is required</p>}
      {errs[key] && <p className="erm">{errs[key]}</p>}
      {o.hint && <p className="hlp">{o.hint}</p>}
    </div>
  );
  const section = (n: number, title: string, sub: string, body: React.ReactNode) => (
    <section className="card fs">
      <div className="fs-h"><span className="fs-n">{n}</span><div className="fs-t"><h3>{title}</h3><p>{sub}</p></div></div>
      <div className="fs-b"><div className="grid2">{body}</div></div>
    </section>
  );

  // Edit of an entry that does not exist (or is not in the user's list)
  if (isEdit && !isLoading && !editingItem) {
    return (
      <div className="ari-pg f3 sheet-sc">
        <div className="empty pf-load">
          <div className="ei g"><Briefcase /></div>
          <p>This marketed by name was not found</p>
          <span>It may have been deleted.</span>
          <button type="button" className="btn2" onClick={goBack}><ArrowLeft /> Back to marketed by</button>
        </div>
      </div>
    );
  }
  if (isEdit && isLoading) {
    return (
      <div className="ari-pg f3 sheet-sc">
        <div className="empty pf-load">
          <i className="spin dk" aria-hidden="true" />
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="ari-pg f3 sheet-sc" noValidate>
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph sticky">
        <nav className="bc" aria-label="Breadcrumb">
          <span>Master data</span>
          <ChevronRight />
          <a href="/marketed-by" onClick={(e) => { e.preventDefault(); goBack(); }}>Marketed by</a>
          <ChevronRight />
          <span>{isEdit ? editingItem?.name || "Edit marketed by" : "Add marketed by"}</span>
        </nav>
        <div className="ph-r">
          <div>
            <h1>{isEdit ? "Edit marketed by" : "Add marketed by"}</h1>
            <p>{isEdit ? "Change the details of this brand." : "The brand that sells this company's products."}</p>
          </div>
          <div className="ph-a">
            {!isEdit && <span className="rqn"><i className="rq">*</i> Required</span>}
            <button type="button" className="btn2" onClick={goBack}>
              {isEdit ? (<><ArrowLeft /> Back to marketed by</>) : "Cancel"}
            </button>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? <span className="spin lt" /> : <Check />} {isEdit ? "Save changes" : "Add marketed by"}
            </button>
          </div>
        </div>
      </header>

      <section className="body">
        <div className="flay">
          <div className="fcol">
            {isEdit && usedByCount > 0 && (
              <div className="note warn">
                <AlertTriangle />
                <div><b>{usedByCount} product{usedByCount > 1 ? "s use" : " uses"} this name.</b> If you rename it, those products keep the old name. Change them in Edit product if needed.</div>
              </div>
            )}
            {section(1, "Brand", "Who sells the product", <>
              {!isMaster ? (
                <div className="ff full lk">
                  <label className="fl">Company (manufacturer)</label>
                  <div className="in">
                    <input readOnly disabled value={user?.companyName || (user as any)?.company?.name || (user?.companyId ? `Company #${user.companyId}` : "Assigned parent company")} />
                  </div>
                  <p className="hlp">This name will be saved under your company.</p>
                </div>
              ) : (
                <div className="ff full">
                  <label className="fl">Company (manufacturer)</label>
                  <ComboBox
                    ariaLabel="Company (manufacturer)"
                    options={companyOptions}
                    value={formData.companyId ? String(formData.companyId) : ""}
                    onChange={(val) => setFormData({ ...formData, companyId: val ? Number(val) : undefined })}
                    placeholder="Select company"
                    searchPlaceholder="Search company..."
                    countNoun="companies"
                    countNounOne="company"
                    emptyText="No companies found"
                  />
                  <p className="hlp">Shows in Add product › Marketed by for this company.</p>
                </div>
              )}
              {field("mb-name", "Marketed by name", "name", "e.g. TATA Consumer Products Ltd", { req: true, full: true })}
              {field("mb-address", "Registered office address", "address", "Full address with city, state and PIN", { full: true, area: true })}
            </>)}
            {section(2, "Tax IDs", "Optional", <>
              {field("mb-gstin", "GSTIN", "gstin", "27AAACA1234F1ZA", { mono: true, upper: true })}
              {field("mb-pan", "PAN", "pan", "AAACA1234F", { mono: true, upper: true })}
              {field("mb-cin", "CIN", "cin", "L01111MH2020PLC123456", { mono: true, upper: true, full: true })}
            </>)}
            {section(3, "Licences", "Optional · food or pharma", <>
              {field("mb-fssai", "FSSAI licence", "fssaiLicenseNo", "14 digits", { mono: true, hint: "Food" })}
              {field("mb-drug", "Drug licence", "drugLicenseNo", "e.g. G/28/1449", { mono: true, hint: "Pharma" })}
            </>)}
            {section(4, "Contact", "Optional", <>
              {field("mb-email", "Email", "email", "contact@brand.com", { type: "email" })}
              {field("mb-phone", "Phone", "phone", "+91 98765 43210", { type: "tel" })}
            </>)}
          </div>

          <aside className="rail" aria-label="About this name">
            <div className="card rc">
              <div className="rc-h"><span>Where it is used</span></div>
              <p className="hlp">
                The name is listed in <b>Add product › Marketed by</b>. Products save the name as text, so renaming or deleting it here does not change products that already use it.
              </p>
              {isEdit && (
                <dl className="pdl">
                  <dt>Products</dt>
                  <dd>{usedByCount}</dd>
                </dl>
              )}
            </div>
          </aside>
        </div>
      </section>
    </form>
  );
}
