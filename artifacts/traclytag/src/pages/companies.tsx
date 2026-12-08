import { useState, useMemo } from "react";
import { useLocation } from "wouter";
import { useGetCurrentUser, useListCompanies, getListCompaniesQueryKey, useDeleteCompany } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus, Building2, Globe, Pencil, Trash2, Search, Download, RotateCcw, Copy, Check, BadgeCheck, Barcode, AlertTriangle,
  ChevronLeft, ChevronRight, ChevronUp, ChevronDown, ChevronsUpDown,
} from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same API calls (list / delete), same Add / Edit routes, same access rule (Master, Super Master, Admin).
 * v4 follows what the API already allows: "Add company" for Master / Super Master only, Delete for Super Master only (owner 2026-11-28, backend).
 * Removed: the dead Filter / Download icons and the static "Live" badge. Counts, chips, sorting and CSV are worked out in the browser.
 * The old DNS popup (with the apex A record 76.76.21.21, which the form can never use) is replaced by a CNAME-only popup; the A record is commented out.
 */

export default function Companies() {
  const { data: user } = useGetCurrentUser();
  const { data: companies = [], isLoading } = useListCompanies();
  const deleteCompany = useDeleteCompany();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const [search, setSearch] = useState("");
  const [chip, setChip] = useState<"all" | "ready" | "todo">("all");
  const [sortKey, setSortKey] = useState("");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<any | null>(null);
  const [dnsFor, setDnsFor] = useState<any | null>(null);
  const [copied, setCopied] = useState("");

  const isSuper = user?.role === "super_master";
  const isMasterRole = user?.role === "master" || user?.role === "super_master";

  const PER_PAGE = 10;
  const nfmt = new Intl.NumberFormat("en-IN");
  const list = companies as any[];
  const initials = (name: string) => String(name || "").slice(0, 2).toUpperCase() || "-";
  const toneOf = (name: string) => "t" + ((Array.from(name || "").reduce((a, c) => a + c.charCodeAt(0), 0) % 3) + 1);
  const checks = (c: any) => ({ gst: !!c.gstin, gs1: !!c.companyPrefix, dom: !!c.companyUrl });
  const isReady = (c: any) => { const k = checks(c); return k.gst && k.gs1 && k.dom; };
  const fmtDate = (d: string) => { const t = new Date(d); return isNaN(t.getTime()) ? "—" : t.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); };

  const filtered = list.filter((c) => {
    const q = search.trim().toLowerCase();
    const okSearch = !q || [c.name, c.email, c.gstin, c.companyUrl, c.companyPrefix].some((v) => String(v || "").toLowerCase().includes(q));
    const okChip = chip === "all" || (chip === "ready" ? isReady(c) : !isReady(c));
    return okSearch && okChip;
  });
  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const val = (c: any): string | number =>
      sortKey === "name" ? String(c.name || "").toLowerCase()
      : sortKey === "gstin" ? String(c.gstin || "").toLowerCase()
      : sortKey === "domain" ? String(c.companyUrl || "").toLowerCase()
      : sortKey === "created" ? new Date(c.createdAt).getTime() || 0
      : Object.values(checks(c)).filter(Boolean).length;
    return [...filtered].sort((a, b) => {
      const va = val(a), vb = val(b);
      return (typeof va === "string" ? va.localeCompare(vb as string) : (va as number) - (vb as number)) * sortDir;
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

  if (user?.role !== "master" && user?.role !== "super_master" && user?.role !== "admin") {
    return (
      <div className="ari-pg v4 sheet-sc">
        <div className="empty pf-load">
          <div className="ei g"><Building2 /></div>
          <p>Access denied</p>
          <span>Master or Admin role required.</span>
        </div>
      </div>
    );
  }

  const handleDelete = (id: number) => {
    deleteCompany.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
        toast.success("Company deleted successfully");
        setDeleting(null);
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Failed to delete company");
      }
    });
  };

  const withGst = list.filter((c) => c.gstin).length;
  const withGs1 = list.filter((c) => c.companyPrefix).length;
  const withDom = list.filter((c) => c.companyUrl).length;
  const kpis = [
    { label: isMasterRole ? "Companies" : "My company", value: list.length, note: isMasterRole ? "On the platform" : "Your account", icon: Building2 },
    { label: "With GSTIN", value: withGst, note: "Tax number added", icon: BadgeCheck },
    { label: "With GS1 prefix", value: withGs1, note: "Ready for GTIN parsing", icon: Barcode },
    { label: "With verify domain", value: withDom, note: "Own customer web address", icon: Globe },
  ];
  const chipDefs = [
    { k: "all" as const, label: "All", n: list.length },
    { k: "ready" as const, label: "Setup complete", n: list.filter(isReady).length },
    { k: "todo" as const, label: "Needs setup", n: list.filter((c) => !isReady(c)).length },
  ];
  const resetAll = () => { setSearch(""); setChip("all"); setPage(1); };

  const csvCell = (v: unknown) => {
    let t = v === undefined || v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(t) && !/^\+?[\d\s()-]+$/.test(t)) t = "'" + t;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const handleExportCsv = () => {
    if (sorted.length === 0) { toast.error("Nothing to export"); return; }
    const lines = [["Company", "Email", "GSTIN", "GS1 prefix", "Verify domain", "Address", "Created"].map(csvCell).join(",")];
    for (const c of sorted) {
      lines.push([c.name, c.email, c.gstin, c.companyPrefix, c.companyUrl, c.address, fmtDate(c.createdAt)].map(csvCell).join(","));
    }
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `companies_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${nfmt.format(sorted.length)} companies`);
  };
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(""), 1500); } catch { toast.error("Could not copy"); }
  };
  const goNew = () => setLocation("/companies/new");
  const colSpan = 6;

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
              {/* Was: "Manage tenant companies and their regulatory information." */}
              <h1>{isMasterRole ? "Companies" : "My company"}</h1>
              <p>{isMasterRole ? "Every company on the platform, with its tax details, GS1 prefix and verify domain." : "Your company's tax details, GS1 prefix and verify domain."}</p>
            </div>
            <div className="ph-a">
              {isMasterRole && (
                <button type="button" className="btn2" onClick={handleExportCsv} disabled={isLoading}>
                  <Download /> <span>Export CSV ({sorted.length})</span>
                </button>
              )}
              {/* Same as the API: only Master / Super Master can add a company. */}
              {isMasterRole && (
                <button type="button" className="btn" onClick={goNew}><Plus /> Add company</button>
              )}
            </div>
          </div>

          <section className="kpis" aria-label="Overview">
            {kpis.map((k) => (
              <div className="kpi" key={k.label}>
                <i className="ki" aria-hidden="true"><k.icon /></i>
                <span>{k.label}</span>
                {isLoading ? <span className="sk" style={{ width: 48, height: 22 }} /> : <b>{nfmt.format(k.value)}</b>}
                <small title={k.note}>{isLoading ? " " : k.note}</small>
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
              placeholder="Search name, email, GSTIN or domain" aria-label="Search companies"
            />
          </label>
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
              <col style={{ width: "26%" }} /><col style={{ width: "16%" }} /><col style={{ width: "14%" }} /><col style={{ width: "17%" }} /><col style={{ width: "15%" }} /><col style={{ width: "12%" }} />
            </colgroup>
            <thead>
              <tr>
                <SortHead k="name" label="Company" />
                <SortHead k="gstin" label="GSTIN" />
                <SortHead k="setup" label="Setup" />
                <SortHead k="domain" label="Verify domain" />
                <SortHead k="created" label="Created" />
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
                      <div className="ei"><Building2 /></div>
                      <p>No companies yet</p>
                      <span>Add the first company to start creating products and codes.</span>
                      {isMasterRole && <button type="button" className="btn" onClick={goNew}><Plus /> Add company</button>}
                    </div>
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>No companies match your search</p>
                      <span>Try a different search or remove a filter.</span>
                      <button type="button" className="btn2" onClick={resetAll}><RotateCcw /> Reset filters</button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((company: any) => {
                  const k = checks(company);
                  return (
                    <tr key={company.id}>
                      <td>
                        <div className="nm">
                          <span className={cn("ini", toneOf(company.name))} aria-hidden="true">{initials(company.name)}</span>
                          <div>
                            <b title={company.name}>{company.name}</b>
                            <span className="meta" title={company.email}>{company.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="two-l">
                          <span className="mono-s">{company.gstin || "—"}</span>
                          {company.companyPrefix && <span className="mono-s" title="GS1 company prefix">GCP {company.companyPrefix}</span>}
                        </div>
                      </td>
                      <td>
                        <div className="setc" title="GSTIN, GS1 prefix, verify domain">
                          <span className={cn("sc", k.gst && "on")}>GST</span>
                          <span className={cn("sc", k.gs1 && "on")}>GS1</span>
                          <span className={cn("sc", k.dom && "on")}>URL</span>
                        </div>
                      </td>
                      <td>
                        {company.companyUrl
                          ? <span className="mono-s dom" title={company.companyUrl}>{company.companyUrl}</span>
                          : <span className="muted">Not set</span>}
                      </td>
                      <td><span className="mono-s">{fmtDate(company.createdAt)}</span></td>
                      <td>
                        <div className="ra on">
                          {company.companyUrl ? (
                            <button type="button" className="ib" onClick={() => setLocation(`/companies/${company.id}/edit`)} title="DNS setup (on the Edit page)" aria-label={`DNS setup for ${company.name}`}><Globe /></button>
                          ) : (
                            <span className="ib sp" aria-hidden="true" />
                          )}
                          <button type="button" className="ib" onClick={() => setLocation(`/companies/${company.id}/edit`)} title="Edit" aria-label={`Edit ${company.name}`}><Pencil /></button>
                          {/* Same as the API: only Super Master can delete a company. */}
                          {isSuper && (
                            <button type="button" className="ib dl" onClick={() => setDeleting(company)} title="Delete" aria-label={`Delete ${company.name}`}><Trash2 /></button>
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
            <span>Showing <b>{(safePage - 1) * PER_PAGE + 1}–{Math.min(sorted.length, safePage * PER_PAGE)}</b> of <b>{nfmt.format(sorted.length)}</b> companies</span>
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
      </section>

      {/* DNS popup REMOVED (owner, 2026-12-08: no popups). The CNAME instructions are now in section 5 of the Edit company page (new-company.tsx); the globe icon opens that page. Old code kept commented out. DNS popup: one CNAME row. Was also "Option B: apex A record 76.76.21.21" (commented out: the form only accepts verify.* domains, so it never applied).
      <Dialog open={!!dnsFor} onOpenChange={(o) => { if (!o) setDnsFor(null); }}>
        <DialogContent className="ari-pg ari-dlg sm:max-w-[600px] w-[calc(100vw-56px)] max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden rounded-[18px] border-0">
          <DialogHeader className="dlg-h text-left space-y-0">
            <div>
              <DialogTitle asChild><h3><Globe />DNS setup</h3></DialogTitle>
              <DialogDescription asChild><p>{dnsFor?.name}</p></DialogDescription>
            </div>
          </DialogHeader>
          <div className="dlg-b sc2">
            {dnsFor && (
              <div className="dgp">
                <p className="dns-p">
                  To show verification pages at <b className="mono-s">https://{dnsFor.companyUrl}</b>, the company adds this record at its domain registrar:
                </p>
                <div className="dns-t">
                  <div className="dns-r h"><span>Type</span><span>Host / name</span><span>Value / target</span><span /></div>
                  <div className="dns-r">
                    <span className="mono-s"><b>CNAME</b></span>
                    <span className="mono-s">{String(dnsFor.companyUrl).split(".")[0]}</span>
                    <span className="mono-s brk">{window.location.hostname}</span>
                    <button type="button" className="ib" title="Copy target" onClick={() => copy("t", window.location.hostname)}>{copied === "t" ? <Check /> : <Copy />}</button>
                  </div>
                </div>
                << Was: Option B apex A record "@" → 76.76.21.21 (hidden, see note above) >>
                <div className="note">
                  <div>DNS changes can take 24–48 hours to spread. Once it works, customers who open this address land on this company's product verification page.</div>
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="dlg-f">
            <button type="button" className="btn2" onClick={() => setDnsFor(null)}>Close</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      */}

      {/* Delete popup (same DELETE; says clearly that all data of the company goes with it) */}
      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
        <AlertDialogContent className="ari-pg ari-dlg dgd sm:max-w-[540px] w-[calc(100vw-56px)] p-0 gap-0 overflow-hidden rounded-[18px] border-0">
          <AlertDialogHeader className="dlg-h text-left space-y-0">
            <div>
              {/* Was: "Are you absolutely sure?" */}
              <AlertDialogTitle asChild><h3><AlertTriangle />Delete {deleting?.name}?</h3></AlertDialogTitle>
              <AlertDialogDescription asChild><p>This permanently deletes the company and all its data. It cannot be undone.</p></AlertDialogDescription>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="dlg-f">
            <button type="button" className="btn2" onClick={() => setDeleting(null)}>Cancel</button>
            <button type="button" className="btn danger" disabled={deleteCompany.isPending} onClick={() => deleting && handleDelete(deleting.id)}>
              <Trash2 /> Delete
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
