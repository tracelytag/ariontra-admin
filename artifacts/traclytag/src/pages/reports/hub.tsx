import { useState, useMemo, useRef, useEffect, Fragment } from "react";
import { useLocation } from "wouter";
import {
  ChevronRight, ChevronLeft, ChevronUp, ChevronDown, ChevronsUpDown, Search, Calendar, RotateCcw, Download,
  Package, ListOrdered, History, Info, MapPin, X,
  QrCode, Users, Layers, CheckCircle2, Clock, Percent,
} from "lucide-react";
import { useGetStockReport, useGetProductReport, useGetMarkedByLog, useListProducts } from "@workspace/api-client-react";
import { ComboBox, DateField, toIso } from "@/components/ari/pickers";
import { exportCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";

/*
 * Reports — UI redesign (see UI-REDESIGN.md, "Reports").
 * One page, three REAL reports (same APIs the old report pages used):
 *   Stock by batch  → GET /api/reports/stock      (old pages/reports/stock.tsx)
 *   Code runs       → GET /api/reports/product    (old pages/reports/product.tsx)
 *   Mapping log     → GET /api/reports/marked-by  (old pages/reports/marked-by.tsx; latest 500 only)
 * The old /reports page (pages/reports/index.tsx) showed hard-coded sample data and is no longer routed
 * (file kept). Search, sorting and paging here are client-side.
 */

type Tab = "stock" | "runs" | "log";
const PER_PAGE = 10;
const nfmt = new Intl.NumberFormat("en-IN");
const TAB_PATH: Record<Tab, string> = { stock: "/reports", runs: "/reports/product", log: "/reports/marked-by" };
const tabFromPath = (p: string): Tab => (p.startsWith("/reports/product") ? "runs" : p.startsWith("/reports/marked-by") ? "log" : "stock");
const fromIsoLocal = (s: string) => new Date(`${s}T00:00:00`);
const fmtDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const fmtTime = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const toDate = (s?: string | null) => {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
};
const pctOf = (m: number, t: number) => (t ? Math.round((m / t) * 100) : 0);
/** Serial (AI 21) or SSCC (AI 00) from a stored code string; separators may be "<GS>" text or ASCII 29. */
const idOf = (raw: string) => {
  const r = raw.replace(/\s+/g, "");
  if (/^00\d{18}$/.test(r)) return r.slice(2);
  const m = r.match(/^01\d{14}21([^<\u001d]+)/) || r.match(/(?:<GS>|\u001d)21([^<\u001d]+)$/) || r.match(/^21([^<\u001d]+)/);
  return m ? m[1] : r.replace(/<GS>|\u001d/g, "");
};

interface Row {
  key: string;
  productId?: number;
  productName: string;
  sku: string;
  batch: string;
  total: number;
  mapped: number;
  unmapped: number;
  size?: string;
  at?: Date | null;
  // log
  user?: string;
  level?: string;
  code?: string;
  location?: string;
}

const LABEL: Record<Tab, { title: string; noun: string; date: string; note: string }> = {
  stock: { title: "Stock by batch", noun: "batches", date: "Codes generated", note: "Mapped codes count as in stock. One row per batch." },
  runs: { title: "Code runs", noun: "runs", date: "Generated", note: "One row per generation: a batch generated twice shows two rows." },
  log: { title: "Mapping log", noun: "mapped codes", date: "Mapped", note: "Shows the latest 500 mapped codes. Older mappings are not listed here." },
};

export default function ReportsHub() {
  const [location, setLocation] = useLocation();
  const tab = tabFromPath(location);

  const [search, setSearch] = useState("");
  const [productId, setProductId] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const [sortKey, setSortKey] = useState<string>("");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [page, setPage] = useState(1);
  const popRef = useRef<HTMLDivElement>(null);

  const { data: products = [] } = useListProducts();
  const pid = productId !== "all" ? Number(productId) : undefined;
  const range = { from: dateFrom || undefined, to: dateTo || undefined };
  // Same calls and parameters as the old report pages
  const stockQ = useGetStockReport({ productId: pid, ...range }, { query: { enabled: tab === "stock" } as any });
  const runsQ = useGetProductReport(range, { query: { enabled: tab === "runs" } as any });
  const logQ = useGetMarkedByLog({ query: { enabled: tab === "log" } as any });
  const active = tab === "stock" ? stockQ : tab === "runs" ? runsQ : logQ;
  const isLoading = active.isLoading;

  useEffect(() => {
    if (!dateOpen) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setDateOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [dateOpen]);

  const skuOf = useMemo(() => {
    const m = new Map<number, string>();
    (products as any[]).forEach((p) => m.set(p.id, p.skuId || ""));
    return (id?: number) => (id != null ? m.get(id) || "" : "");
  }, [products]);
  const prodName = useMemo(() => {
    const p = (products as any[]).find((x) => String(x.id) === productId);
    return p ? String(p.name).toLowerCase() : null;
  }, [products, productId]);

  const rowsAll: Row[] = useMemo(() => {
    if (tab === "stock") {
      return ((stockQ.data as any[]) || []).map((r, i) => ({
        key: `s${r.batchId ?? i}`, productId: r.productId, productName: r.productName, sku: skuOf(r.productId),
        batch: r.batchNumber, total: Number(r.totalCodes) || 0, mapped: Number(r.mapped) || 0, unmapped: Number(r.unmapped) || 0,
      }));
    }
    if (tab === "runs") {
      return ((runsQ.data as any[]) || []).map((r, i) => ({
        key: `r${r.batchId}-${r.createdAt}-${i}`, productId: r.productId, productName: r.productName, sku: skuOf(r.productId),
        batch: r.batchNumber, total: Number(r.total) || 0, mapped: Number(r.mapped) || 0, unmapped: Number(r.unmapped) || 0,
        size: r.size, at: toDate(r.createdAt),
      }));
    }
    return ((logQ.data as any[]) || []).map((r, i) => ({
      key: `l${r.codeId ?? i}`, productName: r.productName, sku: "", batch: r.batchNumber || "—", total: 0, mapped: 0, unmapped: 0,
      at: toDate(r.mappedAt), user: r.mappedByUsername || "—", level: r.level, code: r.rawString || "", location: r.locationName || "",
    }));
  }, [tab, stockQ.data, runsQ.data, logQ.data, skuOf]);

  const defaultKey = tab === "stock" ? "mapped" : "at";
  const key = sortKey || defaultKey;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rowsAll
      .filter((r) => {
        // Runs and log have no server product filter: same product match done here
        if (tab !== "stock" && productId !== "all") {
          if (r.productId != null ? String(r.productId) !== productId : r.productName.toLowerCase() !== prodName) return false;
        }
        // Log has no server date filter: filter the latest 500 here
        if (tab === "log" && (dateFrom || dateTo)) {
          const d = r.at ? toIso(r.at) : "";
          if (!d || (dateFrom && d < dateFrom) || (dateTo && d > dateTo)) return false;
        }
        if (!q) return true;
        return [r.productName, r.sku, r.batch, r.user, r.code, r.location].some((v) => v && String(v).toLowerCase().includes(q));
      })
      .sort((a, b) => {
        let v: number;
        if (key === "pct") v = pctOf(a.mapped, a.total) - pctOf(b.mapped, b.total);
        else if (key === "at") v = (a.at?.getTime() || 0) - (b.at?.getTime() || 0);
        else {
          const x = (a as any)[key], y = (b as any)[key];
          v = typeof x === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""));
        }
        return v * sortDir;
      });
  }, [rowsAll, search, tab, productId, prodName, dateFrom, dateTo, key, sortDir]);

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const curPage = Math.min(page, pages);
  const pageRows = filtered.slice((curPage - 1) * PER_PAGE, curPage * PER_PAGE);
  const L = LABEL[tab];
  const dateCount = [dateFrom, dateTo].filter(Boolean).length;
  const isFiltered = !!(search || dateFrom || dateTo || productId !== "all");

  const goTab = (t: Tab) => {
    setLocation(TAB_PATH[t]);
    // The date range means a different thing on each tab (generated vs mapped), so it is cleared; search and product stay.
    setDateFrom("");
    setDateTo("");
    setSortKey("");
    setSortDir(-1);
    setPage(1);
    setDateOpen(false);
  };
  const resetAll = () => {
    setSearch(""); setProductId("all"); setDateFrom(""); setDateTo(""); setPage(1);
  };
  const toggleSort = (k: string) => {
    if (key === k) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(k);
      setSortDir(["productName", "batch", "size", "user", "location"].includes(k) ? 1 : -1);
    }
  };

  const handleExport = () => {
    if (!filtered.length) return;
    const day = new Date().toISOString().split("T")[0];
    if (tab === "stock") {
      exportCsv(`stock-report-${day}.csv`, filtered.map((r) => ({
        Product: r.productName, SKU: r.sku, Batch: r.batch, "Total Codes": r.total, "Mapped (In Stock)": r.mapped, Unmapped: r.unmapped,
      })));
    } else if (tab === "runs") {
      exportCsv(`code-runs-${day}.csv`, filtered.map((r) => ({
        Product: r.productName, SKU: r.sku, Batch: r.batch, Generated: r.at ? r.at.toISOString() : "", "Pack Size": r.size ?? "",
        "Total Codes": r.total, Mapped: r.mapped, Unmapped: r.unmapped,
      })));
    } else {
      exportCsv(`mapping-log-${day}.csv`, filtered.map((r) => ({
        "Mapped At": r.at ? r.at.toISOString() : "", User: r.user ?? "", Level: r.level ?? "", Code: r.code ?? "",
        Product: r.productName, Batch: r.batch, Location: r.location ?? "",
      })));
    }
  };

  const productOptions = [
    { value: "all", label: "All Products", isAll: true },
    ...(products as any[]).map((p) => ({ value: String(p.id), label: p.name, sub: p.skuId })),
  ];

  const kpis = useMemo(() => {
    if (tab === "log") {
      return {
        a: filtered.length,
        users: new Set(filtered.map((r) => r.user).filter((u) => u && u !== "—")).size,
        batches: new Set(filtered.map((r) => r.batch)).size,
        locs: new Set(filtered.map((r) => r.location).filter(Boolean)).size,
      };
    }
    const t = filtered.reduce((s, r) => s + r.total, 0);
    const m = filtered.reduce((s, r) => s + r.mapped, 0);
    return { t, m, p: pctOf(m, t) };
  }, [filtered, tab]);

  const SortHead = ({ k, label, right }: { k: string; label: string; right?: boolean }) => (
    <th className={right ? "r" : undefined}>
      <button type="button" className={cn("srt", key === k && "on")} onClick={() => toggleSort(k)}>
        {label}
        {key === k ? (sortDir === 1 ? <ChevronUp /> : <ChevronDown />) : <ChevronsUpDown />}
      </button>
    </th>
  );
  const Bar = ({ r }: { r: Row }) => {
    const p = pctOf(r.mapped, r.total);
    return (
      <div className={cn("mpc", p >= 100 && "done", p === 0 && "none")}>
        <div className="prg"><i style={{ width: `${p}%` }} /></div>
        <b>{p}%</b>
      </div>
    );
  };
  const NameCell = ({ r }: { r: Row }) => (
    <td><div className="nm"><div><b>{r.productName}</b>{r.sku && <span className="sku">{r.sku}</span>}</div></div></td>
  );
  const cols = tab === "stock" ? 6 : tab === "runs" ? 7 : 5;
  const dateFilter = (label: string, value: string, set: (v: string) => void, bound: { min?: string; max?: string }) => (
    <div className="fld">
      <label>{label}</label>
      <DateField
        ariaLabel={label}
        value={value ? fromIsoLocal(value) : null}
        onChange={(d) => { set(d ? toIso(d) : ""); setPage(1); }}
        isDisabled={(d) => Boolean((bound.min && toIso(d) < bound.min) || (bound.max && toIso(d) > bound.max))}
        disabledMessage={bound.min ? "“To” can't be before “From”" : "“From” can't be after “To”"}
      />
    </div>
  );

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        {/* v3/v4: breadcrumb removed (the eyebrow shows the section, the tabs show the report). Was:
        <nav className="bc" aria-label="Breadcrumb">
          <a href="#" onClick={(e) => { e.preventDefault(); goTab("stock"); }}>Reports</a>
          <ChevronRight />
          <span>{L.title}</span>
        </nav>
        */}
        {/* v4 (owner, 2026-12-07): light hero card with title, report tabs and KPI cards. */}
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Production</span>
              <h1>Reports</h1>
              <p>Stock, code runs and mapping history. Export any view as CSV.</p>
            </div>
          </div>
          <div className="sg rtabs" role="tablist" aria-label="Report">
            {([["stock", <Package key="i" />], ["runs", <ListOrdered key="i" />], ["log", <History key="i" />]] as const).map(([t, icon]) => (
              <button type="button" key={t} role="tab" aria-selected={tab === t} className={cn(tab === t && "on")} onClick={() => goTab(t)}>
                {icon}{LABEL[t].title}
              </button>
            ))}
          </div>

          {/* Same numbers and the same "only when rows" condition; v4 KPI cards with icons, moved into the hero.
              Was: <div className="kp sum"> at the top of .body; "users / devices" was a small note inside the number. */}
          {!isLoading && filtered.length > 0 && (
            tab === "log" ? (
              <section className="kpis" aria-label="Overview">
                <div className="kpi"><i className="ki" aria-hidden="true"><QrCode /></i><span>{isFiltered ? "Mapped codes · filtered" : "Latest mapped codes"}</span><b>{nfmt.format((kpis as any).a)}</b></div>
                <div className="kpi"><i className="ki" aria-hidden="true"><Users /></i><span>By</span><b>{(kpis as any).users}</b><small>Users / devices</small></div>
                <div className="kpi"><i className="ki" aria-hidden="true"><Layers /></i><span>Batches</span><b>{(kpis as any).batches}</b></div>
                <div className="kpi"><i className="ki" aria-hidden="true"><MapPin /></i><span>Locations</span><b>{(kpis as any).locs}</b></div>
              </section>
            ) : (
              <section className="kpis" aria-label="Overview">
                <div className="kpi"><i className="ki" aria-hidden="true"><QrCode /></i><span>Codes generated{isFiltered ? " · filtered" : ""}</span><b>{nfmt.format((kpis as any).t)}</b></div>
                <div className="kpi"><i className="ki" aria-hidden="true"><CheckCircle2 /></i><span>{tab === "stock" ? "Mapped (in stock)" : "Mapped"}</span><b className="ok">{nfmt.format((kpis as any).m)}</b></div>
                <div className="kpi"><i className="ki" aria-hidden="true"><Clock /></i><span>Not mapped</span><b className="wa">{nfmt.format((kpis as any).t - (kpis as any).m)}</b></div>
                <div className="kpi"><i className="ki" aria-hidden="true"><Percent /></i><span>Overall mapped</span><b>{(kpis as any).p}%</b><span className="kbar" aria-hidden="true"><i style={{ width: `${Math.min(100, (kpis as any).p)}%` }} /></span></div>
              </section>
            )
          )}
        </div>
      </header>

      <section className="body ent">
        <div className="tb">
          <label className="srch wide">
            <Search />
            <input
              type="text"
              placeholder={tab === "log" ? "Search code, user, product or batch..." : "Search product, SKU or batch no..."}
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              aria-label="Search"
            />
          </label>
          <div className="tbp">
            <ComboBox
              ariaLabel="Product"
              options={productOptions}
              value={productId}
              onChange={(v) => { setProductId(v); setPage(1); }}
              placeholder="All Products"
              searchPlaceholder="Search by name or SKU..."
              countNoun="products"
              countNounOne="product"
              emptyText="No products found"
            />
          </div>
          <div className="pop" ref={popRef}>
            <button type="button" className={cn("btn2", (dateOpen || dateCount > 0) && "on")} onClick={() => setDateOpen(!dateOpen)} aria-expanded={dateOpen}>
              <Calendar />
              {dateCount > 0
                ? `${dateFrom ? fmtDay(fromIsoLocal(dateFrom)) : "…"} – ${dateTo ? fmtDay(fromIsoLocal(dateTo)) : "…"}`
                : L.date}
            </button>
            {dateOpen && (
              <div className="popm" role="dialog" aria-label="Date range" style={{ width: 380 }}>
                <h4>{L.date} between</h4>
                <div className="two">
                  {dateFilter("From", dateFrom, setDateFrom, { max: dateTo || undefined })}
                  {dateFilter("To", dateTo, setDateTo, { min: dateFrom || undefined })}
                </div>
                <div className="pf">
                  {dateCount > 0 ? (
                    <button type="button" className="lnk" onClick={() => { setDateFrom(""); setDateTo(""); setPage(1); }}><X /> Clear dates</button>
                  ) : (
                    <span />
                  )}
                  <button type="button" className="btn" style={{ height: 36 }} onClick={() => setDateOpen(false)}>Done</button>
                </div>
              </div>
            )}
          </div>
          <button type="button" className="btn2" onClick={resetAll} title="Reset filters"><RotateCcw /> Reset</button>
          <span className="sp" />
          <button type="button" className="btn2" onClick={handleExport} disabled={!filtered.length}>
            <Download /> <span>Export CSV ({filtered.length})</span>
          </button>
        </div>

        <div className="tw">
          <table className="tbl">
            <thead>
              <tr>
                {tab === "stock" && (
                  <>
                    <SortHead k="productName" label="Product · SKU" />
                    <SortHead k="batch" label="Batch" />
                    <SortHead k="total" label="Codes generated" right />
                    <SortHead k="mapped" label="Mapped (in stock)" right />
                    <SortHead k="unmapped" label="Not mapped" right />
                    <SortHead k="pct" label="Mapped %" />
                  </>
                )}
                {tab === "runs" && (
                  <>
                    <SortHead k="productName" label="Product · SKU" />
                    <SortHead k="batch" label="Batch" />
                    <SortHead k="at" label="Generated" />
                    <SortHead k="size" label="Pack size" />
                    <SortHead k="total" label="Codes" right />
                    <SortHead k="mapped" label="Mapped" right />
                    <SortHead k="pct" label="Mapped %" />
                  </>
                )}
                {tab === "log" && (
                  <>
                    <SortHead k="at" label="Mapped at" />
                    <SortHead k="user" label="By" />
                    <th>Code</th>
                    <SortHead k="productName" label="Product · batch" />
                    <SortHead k="location" label="Location" />
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 7 }).map((_, i) => (
                  <tr key={i} aria-hidden="true"><td colSpan={cols}><span className="sk" style={{ width: "65%" }} /></td></tr>
                ))
              ) : rowsAll.length === 0 ? (
                <tr>
                  <td colSpan={cols} className="et">
                    <div className="empty">
                      <div className="ei">{tab === "log" ? <History /> : <Package />}</div>
                      <p>{tab === "log" ? "No codes mapped yet" : isFiltered ? "Nothing for these filters" : "No codes generated yet"}</p>
                      <span>{tab === "log" ? "Mapped codes show up here as the line maps them." : isFiltered ? "Try another product or date range." : "Reports fill in once codes are generated for a batch."}</span>
                      {isFiltered && <button type="button" className="btn2" onClick={resetAll}><RotateCcw /> Reset filters</button>}
                    </div>
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={cols} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>Nothing matches these filters</p>
                      <span>Try another search, product or date range.</span>
                      <button type="button" className="btn2" onClick={resetAll}><RotateCcw /> Reset filters</button>
                    </div>
                  </td>
                </tr>
              ) : tab === "stock" ? (
                pageRows.map((r) => (
                  <tr key={r.key}>
                    <NameCell r={r} />
                    <td><span className="bno sm">{r.batch}</span></td>
                    <td className="r"><span className="qn">{nfmt.format(r.total)}</span></td>
                    <td className="r"><span className="dn">{nfmt.format(r.mapped)}</span></td>
                    <td className="r"><span className="pdn">{nfmt.format(r.unmapped)}</span></td>
                    <td><Bar r={r} /></td>
                  </tr>
                ))
              ) : tab === "runs" ? (
                pageRows.map((r) => (
                  <tr key={r.key}>
                    <NameCell r={r} />
                    <td><span className="bno sm">{r.batch}</span></td>
                    <td>{r.at ? <div className="cu"><b className="fw5">{fmtDay(r.at)}</b><span className="muted">{fmtTime(r.at)}</span></div> : <span className="muted">—</span>}</td>
                    <td><span className="muted">{r.size || "—"}</span></td>
                    <td className="r"><span className="qn">{nfmt.format(r.total)}</span></td>
                    <td className="r"><span className="dn">{nfmt.format(r.mapped)}</span></td>
                    <td><Bar r={r} /></td>
                  </tr>
                ))
              ) : (
                pageRows.map((r) => (
                  <tr key={r.key}>
                    <td>{r.at ? <div className="cu"><b className="fw5">{fmtDay(r.at)}</b><span className="muted">{fmtTime(r.at)}</span></div> : <span className="muted">—</span>}</td>
                    <td><div className="cuv"><span className="av2">{(r.user || "?").slice(0, 2).toUpperCase()}</span><b className="fw5">{r.user}</b></div></td>
                    <td><div className="cdc">{r.level && <span className="lvl">{r.level}</span>}<span className="qrp" title={r.code}>…{idOf(r.code || "").slice(-6)}</span></div></td>
                    <td><div className="cu"><b className="fw5">{r.productName}</b><span className="muted mono">{r.batch}</span></div></td>
                    <td>{r.location ? <span className="city"><MapPin />{r.location}</span> : <span className="muted">—</span>}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {!isLoading && filtered.length > 0 && (
            <div className="pgr">
              <span>Showing <b>{(curPage - 1) * PER_PAGE + 1}–{Math.min(filtered.length, curPage * PER_PAGE)}</b> of <b>{nfmt.format(filtered.length)}</b> {L.noun}</span>
              <div className="pgb">
                <button type="button" className="pgn" disabled={curPage === 1} onClick={() => setPage(curPage - 1)} title="Previous"><ChevronLeft /></button>
                {Array.from({ length: pages }, (_, i) => i + 1)
                  .filter((n) => pages <= 7 || n === 1 || n === pages || Math.abs(n - curPage) <= 1)
                  .map((n, i, arr) => (
                    <Fragment key={n}>
                      {i > 0 && n - arr[i - 1] > 1 && <span className="pge">…</span>}
                      <button type="button" className={cn("pgn", n === curPage && "on")} onClick={() => setPage(n)} aria-current={n === curPage ? "page" : undefined}>{n}</button>
                    </Fragment>
                  ))}
                <button type="button" className="pgn" disabled={curPage === pages} onClick={() => setPage(curPage + 1)} title="Next"><ChevronRight /></button>
              </div>
            </div>
          )}
        </div>
        <p className="srcn"><Info /> {L.note}</p>
      </section>
    </div>
  );
}
