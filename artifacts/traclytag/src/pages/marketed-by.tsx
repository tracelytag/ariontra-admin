import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useGetCurrentUser, useListCompanies, useListProducts, customFetch } from "@workspace/api-client-react";
import { toast } from "sonner";
import {
  Plus, Trash2, Pencil, Search, Briefcase, X, Download, RotateCcw, Package, Clock, CalendarPlus, Info, AlertTriangle, Check,
  ChevronLeft, ChevronRight, ChevronUp, ChevronDown, ChevronsUpDown,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";
import { ComboBox } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same API calls, same fields, same save / delete / validation.
 * The old v1 screen (Tailwind blue, shadcn Table / Select / Input, "Marketed By Management") was replaced by the approved
 * design-previews/marketed-by-v2.html in the v4 look. Presentation only; the "Products" count is worked out in the browser
 * from the products list the Add Product page already loads.
 */

export interface MarketedByItem {
  id: number;
  companyId: number | null;
  companyName?: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  gstin?: string | null;
  pan?: string | null;
  cin?: string | null;
  fssaiLicenseNo?: string | null;
  drugLicenseNo?: string | null;
  createdAt: string;
}

export default function MarketedByPage() {
  const queryClient = useQueryClient();
  const { data: user } = useGetCurrentUser();
  const isMaster = user?.role === "master" || user?.role === "super_master";
  const { data: companies = [] } = useListCompanies({ query: { enabled: isMaster } } as any);

  const [search, setSearch] = useState("");
  const [filterCompanyId, setFilterCompanyId] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MarketedByItem | null>(null);
  // v4 presentation state
  const [useFilter, setUseFilter] = useState<"all" | "used" | "unused">("all");
  const [sortKey, setSortKey] = useState("");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<MarketedByItem | null>(null);

  // Form State
  const [formData, setFormData] = useState({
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
  });

  // v4: same products list call the Add Product page makes; only used to count products per name.
  const { data: products = [] } = useListProducts();

  const { data: marketedByList = [], isLoading } = useQuery<MarketedByItem[]>({
    queryKey: ["/api/marketed-by"],
    queryFn: async () => {
      return customFetch<MarketedByItem[]>("/api/marketed-by");
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: typeof formData) => {
      return customFetch<MarketedByItem>("/api/marketed-by", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketed-by"] });
      toast.success("Marketed By entity added successfully");
      closeDialog();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to add entity");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: typeof formData }) => {
      return customFetch<MarketedByItem>(`/api/marketed-by/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketed-by"] });
      toast.success("Marketed By entity updated successfully");
      closeDialog();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to update entity");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return customFetch(`/api/marketed-by/${id}`, { method: "DELETE" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketed-by"] });
      toast.success("Marketed By entity deleted successfully");
      setDeleting(null);
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to delete entity");
    },
  });

  const openCreateDialog = () => {
    setEditingItem(null);
    setFormData({
      companyId: isMaster ? (companies[0]?.id || undefined) : (user?.companyId || undefined),
      name: "",
      email: "",
      phone: "",
      address: "",
      gstin: "",
      pan: "",
      cin: "",
      fssaiLicenseNo: "",
      drugLicenseNo: "",
    });
    setIsDialogOpen(true);
  };

  const openEditDialog = (item: MarketedByItem) => {
    setEditingItem(item);
    setFormData({
      companyId: item.companyId || (user?.companyId || undefined),
      name: item.name,
      email: item.email || "",
      phone: item.phone || "",
      address: item.address || "",
      gstin: item.gstin || "",
      pan: item.pan || "",
      cin: item.cin || "",
      fssaiLicenseNo: item.fssaiLicenseNo || "",
      drugLicenseNo: item.drugLicenseNo || "",
    });
    setIsDialogOpen(true);
  };

  const closeDialog = () => {
    setIsDialogOpen(false);
    setEditingItem(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error("Marketed By entity name is required");
      return;
    }
    const finalPayload = {
      ...formData,
      companyId: isMaster ? formData.companyId : (user?.companyId || formData.companyId),
    };
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, payload: finalPayload });
    } else {
      createMutation.mutate(finalPayload);
    }
  };

  const PER_PAGE = 10;
  const nfmt = new Intl.NumberFormat("en-IN");
  const dfmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  /* Products that save this name (same company, same text; the product stores the name as text). */
  const usedCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products as any[]) {
      const key = `${p.companyId ?? ""}|${String(p.marketedBy || "").trim().toLowerCase()}`;
      m.set(key, (m.get(key) || 0) + 1);
    }
    return (it: MarketedByItem) => m.get(`${it.companyId ?? ""}|${it.name.trim().toLowerCase()}`) || 0;
  }, [products]);

  const filteredItems = marketedByList.filter(item => {
    const q = search.toLowerCase();
    const matchesSearch = !search ||
      item.name.toLowerCase().includes(q) ||
      (item.gstin && item.gstin.toLowerCase().includes(q)) ||
      (item.email && item.email.toLowerCase().includes(q)) ||
      (item.companyName && item.companyName.toLowerCase().includes(q));

    const matchesCompany = filterCompanyId === "all" || String(item.companyId) === filterCompanyId;
    const n = usedCount(item);
    const matchesUse = useFilter === "all" || (useFilter === "used" ? n > 0 : n === 0);

    return matchesSearch && matchesCompany && matchesUse;
  });

  const sortedItems = useMemo(() => {
    if (!sortKey) return filteredItems;
    const val = (it: MarketedByItem): string | number =>
      sortKey === "name" ? it.name.toLowerCase()
      : sortKey === "company" ? (it.companyName || "").toLowerCase()
      : sortKey === "gstin" ? (it.gstin || "").toLowerCase()
      : usedCount(it);
    return [...filteredItems].sort((a, b) => {
      const va = val(a), vb = val(b);
      return (typeof va === "string" ? va.localeCompare(vb as string) : (va as number) - (vb as number)) * sortDir;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredItems, sortKey, sortDir, usedCount]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sortedItems.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);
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
  const SortHead = ({ k, label, right }: { k: string; label: string; right?: boolean }) => (
    <th className={right ? "r" : undefined}>
      <button type="button" className={cn("srt", sortKey === k && "on")} onClick={() => toggleSort(k)}>
        {label}
        {sortKey === k ? (sortDir === 1 ? <ChevronUp /> : <ChevronDown />) : <ChevronsUpDown />}
      </button>
    </th>
  );

  const totalNames = marketedByList.length;
  const usedNames = marketedByList.filter((m) => usedCount(m) > 0).length;
  const lastAdded = marketedByList.reduce<string>((a, m) => (m.createdAt && m.createdAt > a ? m.createdAt : a), "");
  const lastAddedLabel = lastAdded && !isNaN(new Date(lastAdded).getTime()) ? dfmt.format(new Date(lastAdded)) : "—";
  const kpis = [
    { label: "Names", value: nfmt.format(totalNames), note: isMaster ? "All companies" : "In your company", icon: Briefcase, tone: "" },
    { label: "Used in products", value: nfmt.format(usedNames), note: "Picked on at least one product", icon: Package, tone: "ok" },
    { label: "Not used yet", value: nfmt.format(totalNames - usedNames), note: "No product uses this name", icon: Clock, tone: "" },
    { label: "Last added", value: lastAddedLabel, note: "Newest name", icon: CalendarPlus, tone: "" },
  ];
  const companyOptions = [
    { value: "all", label: "All companies", isAll: true },
    ...[...companies].sort((a: any, b: any) => String(a.name).localeCompare(String(b.name))).map((c: any) => ({ value: String(c.id), label: c.name })),
  ];
  const resetAll = () => { setSearch(""); setFilterCompanyId("all"); setUseFilter("all"); setPage(1); };
  const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "-";
  const toneOf = (name: string) => "t" + ((Array.from(name || "").reduce((a, c) => a + c.charCodeAt(0), 0) % 3) + 1);

  /* CSV of the list shown by the current filters. Text that starts with = + - @ is prefixed so spreadsheet apps do not run it as a formula. */
  const csvCell = (v: unknown) => {
    let t = v === undefined || v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(t) && !/^\+?[\d\s()-]+$/.test(t)) t = "'" + t;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const handleExportCsv = () => {
    if (sortedItems.length === 0) { toast.error("Nothing to export"); return; }
    const header = ["Marketed by", "Company", "GSTIN", "PAN", "CIN", "Email", "Phone", "Address", "FSSAI licence", "Drug licence", "Products"];
    const lines = [header.map(csvCell).join(",")];
    for (const it of sortedItems) {
      lines.push([it.name, it.companyName || "", it.gstin, it.pan, it.cin, it.email, it.phone, it.address, it.fssaiLicenseNo, it.drugLicenseNo, usedCount(it)].map(csvCell).join(","));
    }
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `marketed_by_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${nfmt.format(sortedItems.length)} names`);
  };

  const editUsed = editingItem ? usedCount(editingItem) : 0;
  const delUsed = deleting ? usedCount(deleting) : 0;
  const colSpan = isMaster ? 7 : 6;

  const field = (
    id: string, label: string, key: keyof typeof formData, placeholder: string,
    o: { req?: boolean; full?: boolean; mono?: boolean; upper?: boolean; type?: string; hint?: string; area?: boolean } = {}
  ) => (
    <div className={cn("ff", o.full && "full")}>
      <label className="fl" htmlFor={id}>{label}{o.req && <> <i className="rq">*</i></>}</label>
      <div className={cn("in", o.area && "ta")}>
        {o.area ? (
          <textarea id={id} rows={2} placeholder={placeholder} value={String(formData[key] ?? "")} onChange={(e) => setFormData({ ...formData, [key]: e.target.value })} />
        ) : (
          <input
            id={id} type={o.type || "text"} placeholder={placeholder} required={o.req} className={o.mono ? "mono" : undefined}
            value={String(formData[key] ?? "")}
            onChange={(e) => setFormData({ ...formData, [key]: o.upper ? e.target.value.toUpperCase() : e.target.value })}
          />
        )}
      </div>
      {o.hint && <p className="hlp">{o.hint}</p>}
    </div>
  );
  const group = (n: number, title: string, sub: string, body: React.ReactNode) => (
    <div className="dgp">
      <div className="fs-h"><span className="fs-n">{n}</span><div className="fs-t"><h3>{title}</h3><p>{sub}</p></div></div>
      <div className="grid2">{body}</div>
    </div>
  );

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        {/* v4: eyebrow instead of the breadcrumb (the dead "Master Data" link was href="#"). Was:
        <div className="mb-4 flex items-center gap-2 text-slate-500">Master Data › Marketed By</div>
        */}
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Master data</span>
              {/* Was: "Marketed By Management" / "Manage external marketing companies, distributors, and brand partners (e.g. Mfg: Gopal, Marketed By: TATA)." */}
              <h1>Marketed by</h1>
              <p>Brands that sell {isMaster ? "a company's" : "your"} products. Listed in Add product › Marketed by.</p>
            </div>
            <div className="ph-a">
              <button type="button" className="btn2" onClick={handleExportCsv} disabled={isLoading}>
                <Download /> <span>Export CSV ({sortedItems.length})</span>
              </button>
              {/* Was: "ADD MARKETED BY" */}
              <button type="button" className="btn" onClick={openCreateDialog}>
                <Plus /> Add marketed by
              </button>
            </div>
          </div>

          <section className="kpis" aria-label="Overview">
            {kpis.map((k) => (
              <div className="kpi" key={k.label}>
                <i className="ki" aria-hidden="true"><k.icon /></i>
                <span>{k.label}</span>
                {isLoading ? <span className="sk" style={{ width: 48, height: 22 }} /> : <b className={k.tone || undefined}>{k.value}</b>}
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
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder={isMaster ? "Search name, GSTIN, email or company" : "Search name, GSTIN or email"}
              aria-label="Search marketed by"
            />
          </label>
          {isMaster && (
            <div className="tbp">
              {/* Native Select replaced by the shared ComboBox (same values: "all" / company id). */}
              <ComboBox
                ariaLabel="Company"
                options={companyOptions}
                value={filterCompanyId}
                onChange={(v) => { setFilterCompanyId(v); setPage(1); }}
                placeholder="All companies"
                searchPlaceholder="Search company..."
                countNoun="companies"
                countNounOne="company"
                emptyText="No companies found"
              />
            </div>
          )}
          <button type="button" className="btn2" onClick={resetAll} title="Reset filters"><RotateCcw /> Reset</button>
        </div>

        <div className="fbar">
          <div className="chips2">
            {([["all", "All", () => true], ["used", "Used", (m: MarketedByItem) => usedCount(m) > 0], ["unused", "Not used", (m: MarketedByItem) => usedCount(m) === 0]] as const).map(([k, label, f]) => (
              <button type="button" key={k} className={cn(useFilter === k && "on")} onClick={() => { setUseFilter(k); setPage(1); }}>
                {label} <em>{marketedByList.filter(f as any).length}</em>
              </button>
            ))}
          </div>
        </div>

        <div className="tw3">
          <table className="tbl tbl3">
            <colgroup>
              {isMaster ? (
                <>
                  <col style={{ width: "22%" }} /><col style={{ width: "14%" }} /><col style={{ width: "15%" }} />
                  <col style={{ width: "18%" }} /><col style={{ width: "15%" }} /><col style={{ width: "7%" }} /><col style={{ width: "9%" }} />
                </>
              ) : (
                <>
                  <col style={{ width: "26%" }} /><col style={{ width: "16%" }} /><col style={{ width: "22%" }} />
                  <col style={{ width: "17%" }} /><col style={{ width: "8%" }} /><col style={{ width: "11%" }} />
                </>
              )}
            </colgroup>
            <thead>
              <tr>
                <SortHead k="name" label="Marketed by" />
                {isMaster && <SortHead k="company" label="Company" />}
                <SortHead k="gstin" label="GSTIN" />
                <th>Contact</th>
                <th>Licence</th>
                <SortHead k="used" label="Products" right />
                <th className="r"><span className="vh">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} aria-hidden="true">
                    <td colSpan={colSpan}><span className="sk" style={{ width: "70%" }} /></td>
                  </tr>
                ))
              ) : marketedByList.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="et">
                    <div className="empty">
                      <div className="ei"><Briefcase /></div>
                      <p>No marketed by names yet</p>
                      <span>Add the brand that sells your products. It will be listed in Add product › Marketed by.</span>
                      <button type="button" className="btn" onClick={openCreateDialog}><Plus /> Add marketed by</button>
                    </div>
                  </td>
                </tr>
              ) : sortedItems.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>No names match your search</p>
                      <span>Try a different search or remove a filter.</span>
                      <button type="button" className="btn2" onClick={resetAll}><RotateCcw /> Reset filters</button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((item) => {
                  const n = usedCount(item);
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="nm">
                          <span className={cn("ini", toneOf(item.name))} aria-hidden="true">{initials(item.name)}</span>
                          <div>
                            <b title={item.name}>{item.name}</b>
                            {item.pan && <span className="meta"><span className="sku">PAN: {item.pan}</span></span>}
                          </div>
                        </div>
                      </td>
                      {isMaster && (
                        <td><span className="catc" title={item.companyName || "Global"}>{item.companyName || "Global"}</span></td>
                      )}
                      <td>{item.gstin ? <span className="mono-s" title={item.gstin}>{item.gstin}</span> : <span className="muted">—</span>}</td>
                      <td title={item.address || undefined}>
                        <div className="two-l">
                          <span>{item.email || <span className="muted">—</span>}</span>
                          {item.phone && <span className="mono-s">{item.phone}</span>}
                        </div>
                      </td>
                      <td>
                        {item.fssaiLicenseNo || item.drugLicenseNo ? (
                          <div className="two-l">
                            {item.fssaiLicenseNo && <span className="mono-s" title={`FSSAI licence ${item.fssaiLicenseNo}`}>FSSAI {item.fssaiLicenseNo}</span>}
                            {item.drugLicenseNo && <span className="mono-s" title={`Drug licence ${item.drugLicenseNo}`}>Drug {item.drugLicenseNo}</span>}
                          </div>
                        ) : <span className="muted">—</span>}
                      </td>
                      <td className="r mrp">{nfmt.format(n)}</td>
                      <td>
                        <div className="ra on">
                          <button type="button" className="ib" onClick={() => openEditDialog(item)} title="Edit" aria-label={`Edit ${item.name}`}><Pencil /></button>
                          <button type="button" className="ib dl" onClick={() => setDeleting(item)} title="Delete" aria-label={`Delete ${item.name}`}><Trash2 /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && sortedItems.length > 0 && (
          <div className="pgr">
            <span>
              Showing <b>{(safePage - 1) * PER_PAGE + 1}–{Math.min(sortedItems.length, safePage * PER_PAGE)}</b> of <b>{nfmt.format(sortedItems.length)}</b> names
            </span>
            <div className="pgb">
              <button type="button" className="pgn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)} title="Previous"><ChevronLeft /></button>
              {pageList(totalPages, safePage).map((n, i) =>
                n === "…" ? (
                  <span key={`e${i}`} className="pge">…</span>
                ) : (
                  <button type="button" key={n} className={cn("pgn", n === safePage && "on")} onClick={() => setPage(n)} aria-current={n === safePage ? "page" : undefined}>{n}</button>
                )
              )}
              <button type="button" className="pgn" disabled={safePage === totalPages} onClick={() => setPage(safePage + 1)} title="Next"><ChevronRight /></button>
            </div>
          </div>
        )}
        <p className="srcn"><Info /> Products save the marketed by name. Renaming or deleting a name here does not change products that already use it.</p>
      </section>

      {/* Add / Edit popup (same fields, same save; grouped in 4 sections like the Companies form) */}
      <Dialog open={isDialogOpen} onOpenChange={(o) => { if (!o) closeDialog(); else setIsDialogOpen(true); }}>
        <DialogContent className="ari-pg ari-dlg sm:max-w-[680px] w-[calc(100vw-56px)] max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden rounded-[18px] border-0">
          <DialogHeader className="dlg-h text-left space-y-0">
            <div>
              <DialogTitle asChild><h3><Briefcase />{editingItem ? "Edit marketed by" : "Add marketed by"}</h3></DialogTitle>
              {/* Was: "Edit Marketed By Entity" / "Add Marketed By Entity" */}
              <DialogDescription asChild><p>{editingItem ? editingItem.name : "The brand that sells this company's products."}</p></DialogDescription>
            </div>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
            <div className="dlg-b sc2">
              {editingItem && editUsed > 0 && (
                <div className="note warn">
                  <AlertTriangle />
                  <div><b>{editUsed} product{editUsed > 1 ? "s use" : " uses"} this name.</b> If you rename it, those products keep the old name. Change them in Edit product if needed.</div>
                </div>
              )}
              {group(1, "Brand", "Who sells the product", <>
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
                      options={companyOptions.filter((o) => !("isAll" in o && o.isAll))}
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
              {group(2, "Tax IDs", "Optional", <>
                {field("mb-gstin", "GSTIN", "gstin", "27AAAAA0000A1Z5", { mono: true, upper: true })}
                {field("mb-pan", "PAN", "pan", "ABCDE1234F", { mono: true, upper: true })}
                {field("mb-cin", "CIN", "cin", "L01111MH2020PLC123456", { mono: true, upper: true, full: true })}
              </>)}
              {group(3, "Licences", "Optional · food or pharma", <>
                {field("mb-fssai", "FSSAI licence", "fssaiLicenseNo", "14 digits", { mono: true, hint: "Food" })}
                {field("mb-drug", "Drug licence", "drugLicenseNo", "e.g. G/28/1449", { mono: true, hint: "Pharma" })}
              </>)}
              {group(4, "Contact", "Optional", <>
                {field("mb-email", "Email", "email", "contact@brand.com", { type: "email" })}
                {field("mb-phone", "Phone", "phone", "+91 98765 43210")}
              </>)}
            </div>
            <DialogFooter className="dlg-f">
              <span className="rqn"><i className="rq">*</i> Required</span>
              <span className="sp" />
              <button type="button" className="btn2" onClick={closeDialog}>Cancel</button>
              <button type="submit" className="btn" disabled={createMutation.isPending || updateMutation.isPending}>
                <Check /> {editingItem ? "Save changes" : "Add marketed by"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete popup (same DELETE call; says how many products use the name) */}
      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
        <AlertDialogContent className="ari-pg ari-dlg dgd sm:max-w-[540px] w-[calc(100vw-56px)] p-0 gap-0 overflow-hidden rounded-[18px] border-0">
          <AlertDialogHeader className="dlg-h text-left space-y-0">
            <div>
              <AlertDialogTitle asChild><h3><AlertTriangle />Delete {deleting?.name}?</h3></AlertDialogTitle>
              {/* Was: "Permanently remove {name}? This action cannot be undone." */}
              <AlertDialogDescription asChild><p>It will no longer appear in Add product › Marketed by. This cannot be undone.</p></AlertDialogDescription>
            </div>
          </AlertDialogHeader>
          <div className="dlg-b">
            {delUsed > 0 ? (
              <div className="note warn">
                <AlertTriangle />
                <div><b>{delUsed} product{delUsed > 1 ? "s use" : " uses"} this name.</b> They keep “{deleting?.name}” on the label and verify page; only the list entry is removed.</div>
              </div>
            ) : (
              <p className="muted">No product uses this name.</p>
            )}
          </div>
          <AlertDialogFooter className="dlg-f">
            <button type="button" className="btn2" onClick={() => setDeleting(null)}>Cancel</button>
            <button type="button" className="btn danger" disabled={deleteMutation.isPending} onClick={() => deleting && deleteMutation.mutate(deleting.id)}>
              <Trash2 /> Delete
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
