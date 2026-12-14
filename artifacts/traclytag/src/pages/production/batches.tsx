import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useListBatches, getListBatchesQueryKey, useCreateBatch, useListProducts } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { Plus, Layers, CalendarIcon, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, ChevronsUpDown, Search, Filter, Download, Loader2, X, CheckCircle2, CalendarX, Package, RotateCcw } from "lucide-react";
import { ComboBox, DateField, toIso } from "@/components/ari/pickers";
import { exportXlsx } from "@/lib/csv";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

const batchSchema = z.object({
  productId: z.coerce.number().min(1, "Product is required"),
  batchNumber: z.string().min(1, "Batch number is required"),
  mfgDate: z.date({ required_error: "Manufacturing date is required" }),
  expiryDate: z.date({ required_error: "Expiry date is required" }),
});

type SortKey = "batchNumber" | "productName" | "mfgDate" | "expiryDate" | "createdAt";
const PER_PAGE = 10;
const fromIsoLocal = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00`);

export default function Batches() {
  const [, setLocation] = useLocation();
  const [filterProductId, setFilterProductId] = useState<number | undefined>();
  const [search, setSearch] = useState("");
  const [mfgFrom, setMfgFrom] = useState("");
  const [mfgTo, setMfgTo] = useState("");
  const [expiryFrom, setExpiryFrom] = useState("");
  const [expiryTo, setExpiryTo] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // v2 presentation state (client-side sort + pagination; nothing is sent to the API)
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);
  const popRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showFilters) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setShowFilters(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [showFilters]);
  const { data: products = [] } = useListProducts();
  const { data: batches = [], isLoading } = useListBatches({ productId: filterProductId });
  
  const createBatch = useCreateBatch();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const form = useForm<z.infer<typeof batchSchema>>({
    resolver: zodResolver(batchSchema),
    defaultValues: {
      productId: undefined,
      batchNumber: "",
      mfgDate: undefined as any,
      expiryDate: undefined as any,
    },
  });

  const onSubmit = (values: z.infer<typeof batchSchema>) => {
    const payload = {
      productId: values.productId,
      batchNumber: values.batchNumber,
      mfgDate: format(values.mfgDate, "yyyy-MM-dd"),
      expiryDate: format(values.expiryDate, "yyyy-MM-dd"),
    };

    createBatch.mutate({ data: payload as any }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListBatchesQueryKey() });
        toast.success("Batch created successfully");
        setIsCreateOpen(false);
        form.reset();
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Failed to create batch");
      }
    });
  };

  const activeFilterCount = [
    Boolean(search),
    Boolean(filterProductId),
    Boolean(mfgFrom),
    Boolean(mfgTo),
    Boolean(expiryFrom),
    Boolean(expiryTo),
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setSearch("");
    setFilterProductId(undefined);
    setMfgFrom("");
    setMfgTo("");
    setExpiryFrom("");
    setExpiryTo("");
  };

  const filteredBatches = batches.filter(b => {
    const matchesSearch = !search ||
      b.batchNumber.toLowerCase().includes(search.toLowerCase()) ||
      (b.productName && b.productName.toLowerCase().includes(search.toLowerCase()));

    const matchesProduct = !filterProductId || b.productId === filterProductId;

    let matchesMfg = true;
    if (b.mfgDate) {
      const bDate = b.mfgDate.slice(0, 10);
      if (mfgFrom && bDate < mfgFrom) matchesMfg = false;
      if (mfgTo && bDate > mfgTo) matchesMfg = false;
    } else if (mfgFrom || mfgTo) {
      matchesMfg = false;
    }

    let matchesExpiry = true;
    if (b.expiryDate) {
      const eDate = b.expiryDate.slice(0, 10);
      if (expiryFrom && eDate < expiryFrom) matchesExpiry = false;
      if (expiryTo && eDate > expiryTo) matchesExpiry = false;
    } else if (expiryFrom || expiryTo) {
      matchesExpiry = false;
    }

    return matchesSearch && matchesProduct && matchesMfg && matchesExpiry;
  });

  // Status shown in the list and the export (owner decision 2026-11-23): computed in the browser from the
  // batch expiry date — expiry before today → "Expired", otherwise "Activated". No API/DB change.
  const todayIso = format(new Date(), "yyyy-MM-dd");
  const isExpired = (b: any) => Boolean(b.expiryDate && String(b.expiryDate).slice(0, 10) < todayIso);

  const handleExportXlsx = () => {
    if (!filteredBatches.length) {
      toast.error("No batch records to export");
      return;
    }
    const exportData = filteredBatches.map(b => ({
      "Batch Number": b.batchNumber,
      "Product Name": b.productName || "-", 
      "Mfg Date": b.mfgDate ? format(new Date(b.mfgDate), "yyyy-MM-dd") : "-",
      "Expiry Date": b.expiryDate ? format(new Date(b.expiryDate), "yyyy-MM-dd") : "-",
      "Status": isExpired(b) ? "EXPIRED" : "ACTIVATED",
      "Created At": format(new Date(b.createdAt), "yyyy-MM-dd HH:mm"),
    }));
    const dateStr = format(new Date(), "yyyy-MM-dd");
    exportXlsx(`batch-registry-${dateStr}.xlsx`, exportData);
    toast.success(`Exported ${exportData.length} batch(es) to XLSX`);
  };

  // ---- v2 presentation helpers (client-side sort + pagination of the same filtered list) ----
  const skuOf = (productId: number) => (products as any[]).find((p) => p.id === productId)?.skuId;
  const sortedBatches = sortKey
    ? [...filteredBatches].sort((a: any, b: any) => String(a[sortKey] ?? "").localeCompare(String(b[sortKey] ?? "")) * sortDir)
    : filteredBatches;
  const totalPages = Math.max(1, Math.ceil(sortedBatches.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sortedBatches.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);
  const dateFilterCount = [mfgFrom, mfgTo, expiryFrom, expiryTo].filter(Boolean).length;
  const clearDateFilters = () => {
    setMfgFrom("");
    setMfgTo("");
    setExpiryFrom("");
    setExpiryTo("");
  };
  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      if (sortDir === 1) setSortDir(-1);
      else {
        setSortKey(null);
        setSortDir(1);
      }
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  };
  const SortHead = ({ k, label }: { k: SortKey; label: string }) => (
    <th aria-sort={sortKey === k ? (sortDir === 1 ? "ascending" : "descending") : undefined}>
      <button type="button" className={cn("srt", sortKey === k && "on")} onClick={() => toggleSort(k)}>
        {label}
        {sortKey === k ? (sortDir === 1 ? <ChevronUp /> : <ChevronDown />) : <ChevronsUpDown />}
      </button>
    </th>
  );
  const fmtDate = (d?: string | null) => (d ? format(new Date(d), "d MMM yyyy") : "-");
  const asDate = (s: string) => (s ? fromIsoLocal(s) : null);
  const dateFilter = (label: string, value: string, set: (v: string) => void, bound?: { min?: string; max?: string }) => (
    <div className="fld">
      <label>{label}</label>
      <DateField
        ariaLabel={label}
        value={asDate(value)}
        onChange={(d) => { set(d ? toIso(d) : ""); setPage(1); }}
        isDisabled={(d) => Boolean((bound?.min && toIso(d) < bound.min) || (bound?.max && toIso(d) > bound.max))}
        disabledMessage={bound?.min ? "“To” can't be before “From”" : "“From” can't be after “To”"}
      />
    </div>
  );
  const chip = (label: string, value: string, clear: () => void) =>
    value ? (
      <span className="chip">
        <em>{label}:</em> {fmtDate(value)}
        <button type="button" onClick={clear} title="Remove"><X /></button>
      </span>
    ) : null;
  const fmt = new Intl.NumberFormat("en-IN");
  const pageList = (pages: number, cur: number) => {
    const out: (number | "…")[] = [];
    for (let n = 1; n <= pages; n++) {
      if (pages <= 7 || n === 1 || n === pages || Math.abs(n - cur) <= 1) out.push(n);
      else if (out[out.length - 1] !== "…") out.push("…");
    }
    return out;
  };
  // v3 KPI cards (owner, 2026-12-07): counts from the batches already loaded (same product filter as the list); no new API.
  const activatedCount = (batches as any[]).filter((b) => !isExpired(b)).length;
  // v4: same counts; icons and the Activated share bar are presentation only.
  const activePct = batches.length ? Math.round((activatedCount / batches.length) * 100) : 0;
  const kpis: { label: string; value: number; note: string; icon: typeof Layers; bar?: number }[] = [
    { label: "Batches", value: batches.length, note: filterProductId ? "For the selected product" : "All products", icon: Layers },
    { label: "Activated", value: activatedCount, note: batches.length ? `${activePct}% not expired` : "Expiry date not passed", icon: CheckCircle2, bar: activePct },
    { label: "Expired", value: batches.length - activatedCount, note: "Past the expiry date", icon: CalendarX },
    { label: "Products", value: new Set((batches as any[]).map((b) => b.productId)).size, note: "With at least one batch", icon: Package },
  ];
  const productOptions = [
    { value: "all", label: "All products", isAll: true },
    ...(products as any[]).map((p) => ({ value: String(p.id), label: p.name, sub: p.skuId })),
  ];

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        {/* v3: eyebrow instead of the breadcrumb (owner, 2026-12-07). Was:
        <nav className="bc" aria-label="Breadcrumb">
          <a href="#">Production</a>
          <ChevronRight />
          <span>Batches</span>
        </nav>
        */}
        {/* v4 (owner, 2026-12-07): light hero card with title, actions and KPI cards. */}
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Production</span>
              {/* Was: "Batch Management" / "Monitor and control production batch serialization across global factories." */}
              <h1>Batches</h1>
              <p>Every production lot, with its manufacturing and expiry dates.</p>
            </div>
            <div className="ph-a">
              {/* v4: Export moved here from the toolbar (same handler, same count). */}
              <button type="button" className="btn2" onClick={handleExportXlsx} title={`Export ${filteredBatches.length} filtered batch(es) to XLSX`}>
                <Download /> <span>Export XLSX ({filteredBatches.length})</span>
              </button>
              <button type="button" className="btn" onClick={() => setLocation("/production/batches/new")}>
                <Plus /> Add batch
              </button>
            </div>
          </div>

          <section className="kpis" aria-label="Overview">
            {kpis.map((k) => (
              <div className="kpi" key={k.label}>
                <i className="ki" aria-hidden="true"><k.icon /></i>
                <span>{k.label}</span>
                {isLoading ? <span className="sk" style={{ width: 48, height: 22 }} /> : <b className={k.label === "Activated" ? "ok" : undefined}>{fmt.format(k.value)}</b>}
                <small title={k.note}>{isLoading ? <>&nbsp;</> : k.note}</small>
                {k.bar !== undefined && !isLoading && <span className="kbar" aria-hidden="true"><i style={{ width: `${k.bar}%` }} /></span>}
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
              placeholder="Search batch no. or product"
              aria-label="Search batches"
            />
          </label>
          <div className="tbp">
            <ComboBox
              ariaLabel="Product"
              options={productOptions}
              value={filterProductId ? String(filterProductId) : "all"}
              onChange={(v) => { setFilterProductId(v === "all" ? undefined : parseInt(v)); setPage(1); }}
              placeholder="All products"
              searchPlaceholder="Search by name or SKU..."
              countNoun="products"
              countNounOne="product"
              emptyText="No products found"
            />
          </div>
          <div className="pop" ref={popRef}>
            <button
              type="button"
              className={cn("btn2", (showFilters || dateFilterCount > 0) && "on")}
              onClick={() => setShowFilters(!showFilters)}
              title="Toggle date range filters"
              aria-expanded={showFilters}
            >
              <Filter /> Date filters {dateFilterCount > 0 && <span className="cnt">{dateFilterCount}</span>}
            </button>
            {showFilters && (
              <div className="popm" role="dialog" aria-label="Date range" style={{ width: 380 }}>
                <h4>Date range</h4>
                <div className="two">
                  {dateFilter("Mfg date from", mfgFrom, setMfgFrom, { max: mfgTo || undefined })}
                  {dateFilter("Mfg date to", mfgTo, setMfgTo, { min: mfgFrom || undefined })}
                </div>
                <div className="two">
                  {dateFilter("Expiry date from", expiryFrom, setExpiryFrom, { max: expiryTo || undefined })}
                  {dateFilter("Expiry date to", expiryTo, setExpiryTo, { min: expiryFrom || undefined })}
                </div>
                <div className="pf">
                  {dateFilterCount > 0 ? (
                    <button type="button" className="lnk" onClick={clearDateFilters}><X /> Clear all filters</button>
                  ) : (
                    <span />
                  )}
                  <button type="button" className="btn" style={{ height: 36 }} onClick={() => setShowFilters(false)}>Done</button>
                </div>
              </div>
            )}
          </div>
          {/* v4: Export XLSX moved to the hero (same button). Was here:
          <span className="sp" />
          <button type="button" className="btn2" onClick={handleExportXlsx}>…Export XLSX ({filteredBatches.length})</button>
          */}
        </div>

        {dateFilterCount > 0 && (
          <div className="chips">
            {chip("Mfg from", mfgFrom, () => setMfgFrom(""))}
            {chip("Mfg to", mfgTo, () => setMfgTo(""))}
            {chip("Expiry from", expiryFrom, () => setExpiryFrom(""))}
            {chip("Expiry to", expiryTo, () => setExpiryTo(""))}
            <button type="button" className="lnk" onClick={clearDateFilters}><X /> Clear all filters</button>
          </div>
        )}

        <div className="tw3">
          <table className="tbl tbl3">
            <colgroup>
              <col style={{ width: "18%" }} />
              <col style={{ width: "25%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "19%" }} />
            </colgroup>
            <thead>
              <tr>
                <SortHead k="batchNumber" label="Batch no." />
                <SortHead k="productName" label="Product" />
                <SortHead k="mfgDate" label="Mfg date" />
                <SortHead k="expiryDate" label="Expiry date" />
                <th>Status</th>
                <SortHead k="createdAt" label="Created" />
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} aria-hidden="true">
                    <td><span className="sk" style={{ width: 150 }} /></td>
                    <td><div className="nm"><div><span className="sk" style={{ width: 180 }} /><span className="sk" style={{ width: 80, height: 8, marginTop: 8 }} /></div></div></td>
                    <td><span className="sk" style={{ width: 90 }} /></td>
                    <td><span className="sk" style={{ width: 90 }} /></td>
                    <td><span className="sk" style={{ width: 70 }} /></td>
                    <td><span className="sk" style={{ width: 110 }} /></td>
                  </tr>
                ))
              ) : batches.length === 0 && activeFilterCount === 0 ? (
                <tr>
                  <td colSpan={6} className="et">
                    <div className="empty">
                      <div className="ei"><Layers /></div>
                      <p>No batches yet</p>
                      <span>Create a batch for a product to start generating codes.</span>
                      <button type="button" className="btn" onClick={() => setLocation("/production/batches/new")}><Plus /> Add batch</button>
                    </div>
                  </td>
                </tr>
              ) : filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>No batches match your filters</p>
                      <span>Try a different search or remove a filter.</span>
                      <button type="button" className="btn2" onClick={clearAllFilters}><RotateCcw /> Reset filters</button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((batch: any) => {
                  const expired = isExpired(batch);
                  const sku = skuOf(batch.productId);
                  return (
                    <tr key={batch.id}>
                      <td title={batch.batchNumber}><span className="bno">{batch.batchNumber}</span></td>
                      <td>
                        <div className="nm">
                          <div>
                            <b title={batch.productName || undefined}>{batch.productName || "-"}</b>
                            {sku && <span className="sku">{sku}</span>}
                          </div>
                        </div>
                      </td>
                      <td>{fmtDate(batch.mfgDate)}</td>
                      <td className={expired ? "exd" : undefined}>{fmtDate(batch.expiryDate)}</td>
                      <td>{expired ? <span className="pill bad">Expired</span> : <span className="pill ok">Activated</span>}</td>
                      <td><span className="muted">{format(new Date(batch.createdAt), "d MMM yyyy, HH:mm")}</span></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && filteredBatches.length > 0 && (
          <div className="pgr">
              <span>
                Showing <b>{(safePage - 1) * PER_PAGE + 1}–{Math.min(sortedBatches.length, safePage * PER_PAGE)}</b> of <b>{fmt.format(sortedBatches.length)}</b> batches
              </span>
              <div className="pgb">
                <button type="button" className="pgn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)} title="Previous"><ChevronLeft /></button>
                {/* v3 QC: long lists show "1 … 4 5 6 … 40" (as on Generate codes) so the pager fits at 1366. Was: one button per page. */}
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
      </section>

      {/* Technical footnote (static "System Status: Optimal", "Last Sync: 2m ago", "© 2026 TracelyTag Systems Inc.") — hidden in redesign. */}
    </div>
  );
}

