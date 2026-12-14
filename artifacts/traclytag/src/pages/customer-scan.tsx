import { useState, useEffect, useRef, useMemo, Fragment, type ReactNode } from "react";
import {
  ChevronRight, ChevronLeft, Search, Calendar, AlertTriangle, CheckCircle2, MapPin, History, Download,
  Eye, EyeOff, RotateCcw, ScanLine, X, Info,
} from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useListProducts } from "@workspace/api-client-react";
import { ComboBox, DateField, toIso } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";

/*
 * UI redesign (see UI-REDESIGN.md). Same data as before: GET /api/codes/scans.
 * Removed from the old screen because they had no data or no handler behind them (git history keeps them):
 *   - "Geographical Scan Distribution" map (static picture, no real data) → replaced by "Top cities" from real scans
 *   - "More Filters" button, fixed "Last 7 Days" button, fixed "1–15 of 1,248" pagination
 *   - "Generate Audit Report" and "View N previous events" buttons in the drawer
 *   - The made-up "14 Jun 2024" first-scan date shown when a code had no event list
 */

// Final QC (14/12/2026): show scan dates like the rest of the app ("14 Nov 2026"). The stored value and the CSV stay YYYY-MM-DD.
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayLabel = (d?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || "");
  return m ? `${Number(m[3])} ${MON[Number(m[2]) - 1]} ${m[1]}` : d || "";
};
const PER_PAGE = 10;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const nfmt = new Intl.NumberFormat("en-IN");

type Kind = "one" | "rep" | "sus";
type Status = "all" | "rep" | "sus" | "mc";
interface ScanEvent { customer?: string; city?: string; mobile?: string; time?: string; date?: string; id?: number }
interface ScanRow {
  product?: string; batch?: string; batchDate?: string; qr?: string; customer?: string; city?: string; mobile?: string;
  scanTime?: string; scanDate?: string; count: number; type?: string; codeId?: number; level?: string; events?: ScanEvent[];
}

/* Same thresholds the server uses (count > 5, count > 1). Only the labels are new. */
const kindOf = (r: ScanRow): Kind => (r.count > 5 ? "sus" : r.count > 1 ? "rep" : "one");
const KIND_LABEL: Record<Kind, string> = { one: "First scan", rep: "Repeated", sus: "Suspicious" };

/** Server sends dates like "15 Jun 2024". Returns "2024-06-15" or "" */
function scanIso(s?: string): string {
  if (!s) return "";
  const m = s.trim().match(/^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/);
  if (m) {
    const mi = MONTHS.indexOf(m[2].toLowerCase());
    if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? "" : toIso(d);
}
const fromIsoLocal = (s: string) => new Date(`${s}T00:00:00`);
const fmtIso = (s: string) => (s ? fromIsoLocal(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "");

const eventsOf = (r: ScanRow): ScanEvent[] =>
  r.events && r.events.length > 0
    ? r.events
    : [{ customer: r.customer, city: r.city, mobile: r.mobile, time: r.scanTime, date: r.scanDate }];
const lastOf = (r: ScanRow) => eventsOf(r)[0];
const distinct = (r: ScanRow, f: "city" | "mobile") =>
  new Set(eventsOf(r).map((e) => String(e[f] || "").trim().toLowerCase()).filter(Boolean)).size;
const isMultiCity = (r: ScanRow) => distinct(r, "city") > 1;

const initials = (name?: string) =>
  (name || "")
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || "")
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

function maskMobile(m: string | undefined, show: boolean) {
  if (!m) return "—";
  if (show) return m;
  const d = m.replace(/\D/g, "");
  if (d.length < 6) return m;
  const local = d.length > 10 ? d.slice(-10) : d;
  return `${d.length > 10 ? "+" + d.slice(0, d.length - 10) + " " : ""}${local.slice(0, 2)}•••••${local.slice(-3)}`;
}

/* CSV helpers. Text that starts with = + - @ is prefixed so spreadsheet apps do not run it as a formula. */
function csvCell(v: unknown) {
  let s = v === undefined || v === null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^\+?[\d\s()-]+$/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}
function downloadScansCsv(rows: ScanRow[], fileTag: string) {
  const header = ["Product", "Batch", "Batch date", "QR (suffix)", "Total scans of this code", "Status", "Scan date", "Scan time", "Customer", "Mobile", "City"];
  const lines: string[] = [header.map(csvCell).join(",")];
  let n = 0;
  for (const r of rows) {
    const k = kindOf(r);
    for (const e of eventsOf(r)) {
      lines.push([r.product, r.batch, r.batchDate, r.qr, r.count, KIND_LABEL[k], e.date, e.time, e.customer, e.mobile, e.city].map(csvCell).join(","));
      n++;
    }
  }
  const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `customer_scans_${fileTag}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return n;
}

export default function CustomerScan() {
  const { data: products = [] } = useListProducts();
  const [selectedProductId, setSelectedProductId] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [scans, setScans] = useState<ScanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedScan, setSelectedScan] = useState<ScanRow | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // v2 presentation state
  const [status, setStatus] = useState<Status>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const [showNumbers, setShowNumbers] = useState(false);
  const [page, setPage] = useState(1);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/codes/scans")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setScans(data);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch scans:", err);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!dateOpen) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setDateOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [dateOpen]);

  const handleViewScan = (scan: ScanRow) => {
    setSelectedScan(scan);
    setSheetOpen(true);
  };

  /* Product + date only — the KPI cards count inside this set, so their numbers stay stable while you switch cards. */
  const baseScans = useMemo(() => {
    const prodObj = selectedProductId !== "all" ? (products as any[]).find((p) => p.id.toString() === selectedProductId) : null;
    return scans.filter((row) => {
      if (prodObj && row.product && row.product.toLowerCase() !== String(prodObj.name).toLowerCase()) return false;
      if (dateFrom || dateTo) {
        const d = scanIso(lastOf(row).date);
        if (!d) return false;
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
      }
      return true;
    });
  }, [scans, products, selectedProductId, dateFrom, dateTo]);

  const filteredScans = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return baseScans.filter((row) => {
      if (status === "mc" ? !isMultiCity(row) : status !== "all" && kindOf(row) !== status) return false;
      if (!term) return true;
      const last = lastOf(row);
      return [row.product, row.customer, row.city, row.mobile, row.qr, last.customer, last.city, last.mobile]
        .some((v) => String(v || "").toLowerCase().includes(term));
    });
  }, [baseScans, status, searchTerm]);

  const kpi = useMemo(() => ({
    codes: baseScans.length,
    scans: baseScans.reduce((a, r) => a + (Number(r.count) || 0), 0),
    rep: baseScans.filter((r) => kindOf(r) === "rep").length,
    sus: baseScans.filter((r) => kindOf(r) === "sus").length,
    mc: baseScans.filter(isMultiCity).length,
  }), [baseScans]);

  const topCities = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>();
    for (const r of filteredScans) {
      for (const e of eventsOf(r)) {
        const name = String(e.city || "").trim();
        if (!name) continue;
        const key = name.toLowerCase();
        const cur = m.get(key);
        if (cur) cur.n++;
        else m.set(key, { name, n: 1 });
      }
    }
    return Array.from(m.values()).sort((a, b) => b.n - a.n).slice(0, 7);
  }, [filteredScans]);

  const pages = Math.max(1, Math.ceil(filteredScans.length / PER_PAGE));
  const curPage = Math.min(page, pages);
  const pageRows = filteredScans.slice((curPage - 1) * PER_PAGE, curPage * PER_PAGE);

  const productOptions = [
    { value: "all", label: "All products", isAll: true },
    ...(products as any[]).map((p) => ({ value: String(p.id), label: p.name, sub: p.skuId })),
  ];
  const dateCount = [dateFrom, dateTo].filter(Boolean).length;
  const todayIso = toIso(new Date());
  const resetAll = () => {
    setSearchTerm(""); setSelectedProductId("all"); setStatus("all"); setDateFrom(""); setDateTo(""); setPage(1);
  };
  const quickRange = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() - (days - 1));
    setDateFrom(toIso(d)); setDateTo(todayIso); setPage(1);
  };
  const exportRows = (rows: ScanRow[], tag: string) => {
    if (rows.length === 0) { toast.error("Nothing to export"); return; }
    const n = downloadScansCsv(rows, tag);
    toast.success(`Exported ${nfmt.format(n)} scans of ${nfmt.format(rows.length)} codes`);
  };

  const dateFilter = (label: string, value: string, set: (v: string) => void, bound: { min?: string; max?: string }) => (
    <div className="fld">
      <label>{label}</label>
      <DateField
        ariaLabel={label}
        value={value ? fromIsoLocal(value) : null}
        onChange={(d) => { set(d ? toIso(d) : ""); setPage(1); }}
        isDisabled={(d) => Boolean((bound.min && toIso(d) < bound.min) || (bound.max && toIso(d) > bound.max))}
        disabledMessage={bound.min ? "“To” can't be before “From”" : "“From” can't be in the future or after “To”"}
      />
    </div>
  );

  const card = (k: Status, icon: ReactNode, label: string, n: number, sub: string, tone: "n" | "w" | "b") => (
    <button type="button" className={cn("kc", `k-${tone}`, status === k && "on")} aria-pressed={status === k} onClick={() => { setStatus(k); setPage(1); }}>
      <span className="kc-i">{icon}</span>
      <span className="kc-t"><span>{label}</span><b>{nfmt.format(n)}</b><small>{sub}</small></span>
    </button>
  );

  const sel = selectedScan;
  const selEvents = sel ? eventsOf(sel) : [];
  const selKind = sel ? kindOf(sel) : "one";

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        {/* v3/v4: breadcrumb removed (the eyebrow shows the section). Was:
        <nav className="bc" aria-label="Breadcrumb">
          <a href="#">Production</a>
          <ChevronRight />
          <span>Customer scan</span>
        </nav>
        */}
        {/* v4 (owner, 2026-12-07): light hero card with title, actions and the status cards. */}
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Production</span>
              {/* Was: "Customer Scan Log" */}
              <h1>Customer scan log</h1>
              <p>Who scanned your products, where, and how often.</p>
            </div>
            <div className="ph-a">
              <button type="button" className="btn2" onClick={() => setShowNumbers((v) => !v)} title={`${showNumbers ? "Hide" : "Show"} full mobile numbers`}>
                {showNumbers ? <EyeOff /> : <Eye />} {showNumbers ? "Hide numbers" : "Show numbers"}
              </button>
              <button type="button" className="btn" onClick={() => exportRows(scans, "all")} disabled={loading} title="Download every scan as CSV (ignores filters)">
                <Download /> Export all scans
              </button>
            </div>
          </div>

          {!loading && scans.length > 0 && (
            // Same 4 cards, same numbers, same click-to-filter and the same "only when scans" condition; moved into the hero (was at the top of .body).
            <div className="kcs">
              {card("all", <ScanLine />, "Scanned codes", kpi.codes, `${nfmt.format(kpi.scans)} scans in total`, "n")}
              {card("rep", <History />, "Repeated", kpi.rep, "Scanned 2–5 times", "w")}
              {card("sus", <AlertTriangle />, "Suspicious", kpi.sus, "Scanned 6+ times", "b")}
              {card("mc", <MapPin />, "Multiple cities", kpi.mc, "Same code, different cities", "b")}
            </div>
          )}
        </div>
      </header>

      <section className="body ent">

        <div className="tb">
          <label className="srch">
            <Search />
            <input
              type="text"
              placeholder="Name, mobile or QR" /* Final QC: was "Search customer, mobile or QR suffix..." (cut at 1366) */
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
              aria-label="Search customer, mobile or QR suffix"
            />
          </label>
          <div className="tbp">
            <ComboBox
              ariaLabel="Product"
              options={productOptions}
              value={selectedProductId}
              onChange={(v) => { setSelectedProductId(v); setPage(1); }}
              placeholder="All products"
              searchPlaceholder="Search by name or SKU..."
              countNoun="products"
              countNounOne="product"
              emptyText="No products found"
            />
          </div>
          <div className="pop" ref={popRef}>
            <button type="button" className={cn("btn2", (dateOpen || dateCount > 0) && "on")} onClick={() => setDateOpen(!dateOpen)} aria-expanded={dateOpen} title="Filter by last scan date">
              <Calendar /> {dateCount > 0 ? `${dateFrom ? fmtIso(dateFrom) : "…"} – ${dateTo ? fmtIso(dateTo) : "…"}` : "Date range"}
            </button>
            {dateOpen && (
              <div className="popm" role="dialog" aria-label="Scan date" style={{ width: 380 }}>
                <h4>Last scan date</h4>
                <div className="two">
                  {dateFilter("From", dateFrom, setDateFrom, { max: dateTo || todayIso })}
                  {dateFilter("To", dateTo, setDateTo, { min: dateFrom || undefined, max: todayIso })}
                </div>
                <div className="qd">
                  {[7, 30, 90].map((d) => (
                    <button type="button" key={d} onClick={() => quickRange(d)}>Last {d} days</button>
                  ))}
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
          <button type="button" className="btn2" onClick={() => exportRows(filteredScans, "filtered")} disabled={loading} title="Download the scans shown by the current filters as CSV">
            <Download /> <span>Export filtered ({filteredScans.length})</span>
          </button>
        </div>

        {!loading && topCities.length > 0 && (
          <div className="tcs">
            <span className="tcs-l"><MapPin /> Top cities</span>
            {topCities.map((c, i) => (
              <span key={c.name} className={cn("tcp", i === 0 && "top")} title={`${c.n} scan${c.n > 1 ? "s" : ""} in ${c.name}`}>
                <b>{c.name}</b>
                <i style={{ ["--w" as any]: `${Math.round((c.n / topCities[0].n) * 100)}%` }} />
                <em>{c.n}</em>
              </span>
            ))}
          </div>
        )}

        <div className="tw cs-tw">
          <table className="tbl">
            <thead>
              <tr>
                <th>Product · batch</th>
                <th>QR (suffix)</th>
                <th>Customer · mobile</th>
                <th>City</th>
                <th>Last scan</th>
                <th>Scans</th>
                <th className="r"><span className="vh">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} aria-hidden="true">
                    <td colSpan={7}><span className="sk" style={{ width: "70%" }} /></td>
                  </tr>
                ))
              ) : scans.length === 0 ? (
                <tr>
                  <td colSpan={7} className="et">
                    <div className="empty">
                      <div className="ei"><ScanLine /></div>
                      <p>No customer scans yet</p>
                      <span>When customers scan a product QR and verify it, the scan shows up here.</span>
                    </div>
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>No scans match your filters</p>
                      <span>Try a different search, date range or status.</span>
                      <button type="button" className="btn2" onClick={resetAll}><RotateCcw /> Reset filters</button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((row, i) => {
                  const k = kindOf(row);
                  const last = lastOf(row);
                  const mc = isMultiCity(row);
                  const cities = distinct(row, "city");
                  const people = distinct(row, "mobile");
                  return (
                    <tr key={row.codeId ?? i} className={cn("sr", k, mc && "mcity")}>
                      <td>
                        <div className="nm">
                          <div>
                            <b>{k !== "one" && <span className={cn("kic", k)}><AlertTriangle /></span>}{row.product || "—"}</b>
                            <span className="sku">{row.batch || "N/A"}{row.batchDate && row.batchDate !== "N/A" ? ` · ${row.batchDate}` : ""}</span>
                          </div>
                        </div>
                      </td>
                      <td><span className="qrp">{row.qr || "N/A"}</span></td>
                      <td>
                        <div className="cuv">
                          <span className="av2">{initials(last.customer)}</span>
                          <div className="cu"><b>{last.customer || "—"}</b><span className="mono">{maskMobile(last.mobile, showNumbers)}</span></div>
                        </div>
                      </td>
                      <td><span className="city"><MapPin />{last.city || "—"}</span></td>
                      <td>
                        <div className="cu"><b className="fw5">{dayLabel(last.date) || "—"}</b><span className="muted">{last.time || ""}</span></div>
                      </td>
                      <td>
                        <div className="cu">
                          <span className={cn("cnt2", k)} title={KIND_LABEL[k]}>{row.count}<em>{KIND_LABEL[k]}</em></span>
                          {mc ? (
                            <span className="who"><em className="mct" title={`Same code scanned in ${cities} different cities`}>{cities} cities</em> · {people} customer{people === 1 ? "" : "s"}</span>
                          ) : row.count > 1 ? (
                            <span className="who">{people} customer{people === 1 ? "" : "s"} · {Math.max(cities, 1)} city</span>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <div className="ra on">
                          <button type="button" className="btn2 sm" onClick={() => handleViewScan(row)} title="See every scan of this code"><History /> History</button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {!loading && filteredScans.length > 0 && (
            <div className="pgr">
              <span>
                Showing <b>{(curPage - 1) * PER_PAGE + 1}–{Math.min(filteredScans.length, curPage * PER_PAGE)}</b> of <b>{nfmt.format(filteredScans.length)}</b> scanned codes
              </span>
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
        <p className="srcn"><Info /> Repeated = the same QR scanned 2–5 times. Suspicious = 6 or more times. A code scanned in different cities may have been copied.</p>
      </section>

      {/* Scan Detail History drawer */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="ari-pg ari-dlg cs-drw drw4 w-full sm:max-w-[440px] p-0 flex flex-col h-full gap-0 border-0">
          {/* v4 drawer (2026-12-09): eyebrow, QR chip, 3 summary cards. Same data as before (count, kind, saved scans);
              Customers / Cities use the same distinct() count as the multi-city note. Old header + strip kept below, commented out. */}
          <div className="dlg-h drw-h">
            <div>
              <span className="drw-eb">Customer scan</span>
              <SheetTitle asChild><h3>Scan history</h3></SheetTitle>
              <SheetDescription asChild>
                <p className="drw-sub">
                  <span className="drw-qr">QR <span className="mono">{sel?.qr}</span></span>
                  {sel?.product ? <span className="drw-pr">{sel.product}</span> : null}
                </p>
              </SheetDescription>
            </div>
          </div>
          {sel && (
            <div className="drw-k">
              <div>
                <span>Scans</span>
                <b>{sel.count}</b>
                <span className={cn("cnt2", selKind)}><em>{KIND_LABEL[selKind]}</em></span>
              </div>
              <div>
                <span>Customers</span>
                <b>{distinct(sel, "mobile")}</b>
              </div>
              <div className={isMultiCity(sel) ? "bad" : undefined}>
                <span>Cities</span>
                <b>{distinct(sel, "city")}</b>
              </div>
            </div>
          )}
          {sel && isMultiCity(sel) && (
            <div className="note bad2">
              <AlertTriangle />
              <div><b>Scanned by {distinct(sel, "mobile")} customers in {distinct(sel, "city")} cities.</b> The same code in different places can mean the code was copied.</div>
            </div>
          )}
          {sel && sel.count > selEvents.length && (
            <p className="drw-n">Showing the {selEvents.length} saved of {sel.count} scans</p>
          )}
          {/* Old v2 header + summary strip:
          <div className="dlg-h">
            <div>
              <SheetTitle asChild><h3>Scan history</h3></SheetTitle>
              <SheetDescription asChild>
                <p>QR <span className="mono b">{sel?.qr}</span>{sel?.product ? ` · ${sel.product}` : ""}</p>
              </SheetDescription>
            </div>
          </div>
          {sel && isMultiCity(sel) && (
            <div className="note bad2">
              <AlertTriangle />
              <div><b>Scanned by {distinct(sel, "mobile")} customers in {distinct(sel, "city")} cities.</b> The same code in different places can mean the code was copied.</div>
            </div>
          )}
          {sel && (
            <div className="drw-s">
              <span className={cn("cnt2 big", selKind)}>{sel.count}<em>{KIND_LABEL[selKind]}</em></span>
              <span className="muted">
                {sel.count > selEvents.length ? `Showing the ${selEvents.length} saved of ${sel.count} scans` : `${sel.count} scan${sel.count > 1 ? "s" : ""}`}
              </span>
            </div>
          )}
          */}
          <ol className="tl">
            {selEvents.map((e, idx) => {
              const first = idx === selEvents.length - 1 && sel!.count <= selEvents.length;
              return (
                <li key={e.id ?? idx} className={first ? "one" : selKind}>
                  <span className="dot">{first ? <CheckCircle2 /> : <AlertTriangle />}</span>
                  <div className="tl-c">
                    <div className="tl-h"><b>{first ? "First scan" : "Repeated scan"}</b><span className="muted">{[dayLabel(e.date), e.time].filter(Boolean).join(" · ")}</span></div>
                    <div className="tl-b">
                      <span>{e.customer || "—"}</span>
                      <span className="mono">{maskMobile(e.mobile, showNumbers)}</span>
                      <span><MapPin />{e.city || "—"}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </SheetContent>
      </Sheet>
    </div>
  );
}
