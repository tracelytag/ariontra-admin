/**
 * Production summary — redesign (owner, 14/12/2026: "Production summary redesign karna hai").
 * Same data and actions as before (old page: summary-legacy.tsx):
 *   - same API calls: useGetShipperSummary / useGetPalletSummary with { from, to } (YYYY-MM-DD), one date range per tab
 *   - same columns: Product, Product ID, Batch, Total, Size, Mapped, Unmapped
 *   - same CSV files and columns (shipper-summary-YYYY-MM-DD.csv / pallet-summary-YYYY-MM-DD.csv)
 * Look only: Reports-style hero with tabs and KPI cards (sums of the rows shown), date range in a popover with
 * DD/MM/YYYY fields + calendar (was native mm/dd/yyyy inputs), mapped % bar, count + pagination, two empty states.
 */
import { useState, useMemo, useRef, useEffect, Fragment } from "react";
import { useGetShipperSummary, useGetPalletSummary } from "@workspace/api-client-react";
import {
  PackageCheck, Layers, Download, Calendar, RotateCcw, X, Search, CheckCircle2, Clock, Percent, Boxes, Info,
  ChevronLeft, ChevronRight,
} from "lucide-react";
import { exportCsv } from "@/lib/csv";
import { DateField, toIso } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";

type Tab = "shipper" | "pallet";
type DateRange = { from?: string; to?: string };
type Row = { key: string; productName: string; productId: any; batchNumber: string; total: number; size: string; mapped: number; unmapped: number };

const PER_PAGE = 10;
const nfmt = new Intl.NumberFormat("en-IN");
const fromIsoLocal = (s: string) => new Date(`${s}T00:00:00`);
const fmtDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const pctOf = (m: number, t: number) => (t > 0 ? Math.round((m / t) * 100) : 0);

export default function Summary() {
  const [tab, setTab] = useState<Tab>("shipper");
  const [shipperRange, setShipperRange] = useState<DateRange>({});
  const [palletRange, setPalletRange] = useState<DateRange>({});
  const { data: shippers = [], isLoading: isShippersLoading } = useGetShipperSummary({ from: shipperRange.from, to: shipperRange.to });
  const { data: pallets = [], isLoading: isPalletsLoading } = useGetPalletSummary({ from: palletRange.from, to: palletRange.to });

  const [page, setPage] = useState(1);
  const [dateOpen, setDateOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!dateOpen) return;
    const onDown = (e: MouseEvent) => { if (popRef.current && !popRef.current.contains(e.target as Node)) setDateOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDateOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [dateOpen]);

  const isShipper = tab === "shipper";
  const range = isShipper ? shipperRange : palletRange;
  const setRange = isShipper ? setShipperRange : setPalletRange;
  const isLoading = isShipper ? isShippersLoading : isPalletsLoading;
  const noun = isShipper ? "shippers" : "pallets";
  const dateCount = (range.from ? 1 : 0) + (range.to ? 1 : 0);

  const rows: Row[] = useMemo(() => {
    const src: any[] = isShipper ? (shippers as any[]) : (pallets as any[]);
    return src.map((r, i) => ({
      key: `${r.productId}-${r.batchNumber}-${i}`,
      productName: r.productName,
      productId: r.productId,
      batchNumber: r.batchNumber,
      total: Number(r.total) || 0,
      size: r.size ?? "",
      mapped: Number(isShipper ? r.shipperMapped : r.palletMapped) || 0,
      unmapped: Number(isShipper ? r.shipperUnmapped : r.palletUnmapped) || 0,
    }));
  }, [isShipper, shippers, pallets]);

  const kpis = useMemo(() => {
    const t = rows.reduce((s, r) => s + r.total, 0);
    const m = rows.reduce((s, r) => s + r.mapped, 0);
    const u = rows.reduce((s, r) => s + r.unmapped, 0);
    return { t, m, u, p: pctOf(m, m + u) };
  }, [rows]);

  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const curPage = Math.min(page, pages);
  const pageRows = rows.slice((curPage - 1) * PER_PAGE, curPage * PER_PAGE);

  const goTab = (t: Tab) => { setTab(t); setPage(1); setDateOpen(false); };
  const resetDates = () => { setRange({}); setPage(1); };

  // Same CSV as before (file names, columns, values).
  const exportShippers = () => {
    if (!shippers.length) return;
    exportCsv(`shipper-summary-${new Date().toISOString().split("T")[0]}.csv`, shippers.map((r) => ({
      Product: r.productName,
      "Product ID": r.productId,
      Batch: r.batchNumber,
      "Total Number": r.total,
      Size: r.size ?? "",
      "Shipper Mapped": r.shipperMapped,
      "Shipper Unmapped": r.shipperUnmapped,
    })));
  };
  const exportPallets = () => {
    if (!pallets.length) return;
    exportCsv(`pallet-summary-${new Date().toISOString().split("T")[0]}.csv`, pallets.map((r) => ({
      Product: r.productName,
      "Product ID": r.productId,
      Batch: r.batchNumber,
      "Total Number": r.total,
      Size: r.size ?? "",
      "Pallet Mapped": r.palletMapped,
      "Pallet Unmapped": r.palletUnmapped,
    })));
  };

  const dateField = (label: string, key: "from" | "to", bound: { min?: string; max?: string }) => (
    <div className="fld">
      <label>{label}</label>
      <DateField
        ariaLabel={label}
        value={range[key] ? fromIsoLocal(range[key]!) : null}
        onChange={(d) => { setRange({ ...range, [key]: d ? toIso(d) : undefined }); setPage(1); }}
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
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Production</span>
              {/* Was: "Production Summary" / "Aggregation of highest-level packaging mapped in the system" */}
              <h1>Production summary</h1>
              <p>Shippers and pallets packed for each batch, and how many are mapped.</p>
            </div>
          </div>
          <div className="sg rtabs" role="tablist" aria-label="Summary">
            <button type="button" role="tab" aria-selected={isShipper} className={cn(isShipper && "on")} onClick={() => goTab("shipper")}><PackageCheck /> Shipper summary</button>
            <button type="button" role="tab" aria-selected={!isShipper} className={cn(!isShipper && "on")} onClick={() => goTab("pallet")}><Layers /> Pallet summary</button>
          </div>

          {!isLoading && rows.length > 0 && (
            <section className="kpis" aria-label="Overview">
              <div className="kpi"><i className="ki" aria-hidden="true"><Boxes /></i><span>Total {noun}{dateCount ? " · filtered" : ""}</span><b>{nfmt.format(kpis.t)}</b><small>{nfmt.format(rows.length)} {rows.length === 1 ? "batch" : "batches"}</small></div>
              <div className="kpi"><i className="ki" aria-hidden="true"><CheckCircle2 /></i><span>Mapped</span><b className="ok">{nfmt.format(kpis.m)}</b></div>
              <div className="kpi"><i className="ki" aria-hidden="true"><Clock /></i><span>Unmapped</span><b className="wa">{nfmt.format(kpis.u)}</b></div>
              <div className="kpi"><i className="ki" aria-hidden="true"><Percent /></i><span>Overall mapped</span><b>{kpis.p}%</b><span className="kbar" aria-hidden="true"><i style={{ width: `${Math.min(100, kpis.p)}%` }} /></span></div>
            </section>
          )}
        </div>
      </header>

      <section className="body ent">
        <div className="tb">
          <div className="pop" ref={popRef}>
            <button type="button" className={cn("btn2", (dateOpen || dateCount > 0) && "on")} onClick={() => setDateOpen(!dateOpen)} aria-expanded={dateOpen}>
              <Calendar />
              {dateCount > 0
                ? `${range.from ? fmtDay(fromIsoLocal(range.from)) : "…"} – ${range.to ? fmtDay(fromIsoLocal(range.to)) : "…"}`
                : "Date range"}
            </button>
            {dateOpen && (
              <div className="popm" role="dialog" aria-label="Date range" style={{ width: 380 }}>
                <h4>Date range</h4>
                <div className="two">
                  {dateField("From", "from", { max: range.to })}
                  {dateField("To", "to", { min: range.from })}
                </div>
                <div className="pf">
                  {dateCount > 0 ? (
                    <button type="button" className="lnk" onClick={resetDates}><X /> Clear dates</button>
                  ) : (
                    <span />
                  )}
                  <button type="button" className="btn" style={{ height: 36 }} onClick={() => setDateOpen(false)}>Done</button>
                </div>
              </div>
            )}
          </div>
          <button type="button" className="btn2" onClick={resetDates} disabled={!dateCount} title="Reset filters"><RotateCcw /> Reset</button>
          <span className="sp" />
          {/* Was: "Download Report" (same export). */}
          <button type="button" className="btn2" onClick={isShipper ? exportShippers : exportPallets} disabled={!rows.length}>
            <Download /> <span>Export CSV ({rows.length})</span>
          </button>
        </div>

        <div className="tw">
          <table className="tbl">
            <thead>
              <tr>
                <th>Product</th>
                <th>Batch</th>
                <th className="r">{isShipper ? "Total shippers" : "Total pallets"}</th>
                <th>Size</th>
                <th className="r">Mapped</th>
                <th className="r">Unmapped</th>
                <th>Mapped %</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} aria-hidden="true"><td colSpan={7}><span className="sk" style={{ width: "65%" }} /></td></tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="et">
                    {dateCount > 0 ? (
                      <div className="empty">
                        <div className="ei g"><Search /></div>
                        <p>Nothing in these dates</p>
                        <span>Try another date range.</span>
                        <button type="button" className="btn2" onClick={resetDates}><RotateCcw /> Reset filters</button>
                      </div>
                    ) : (
                      <div className="empty">
                        <div className="ei">{isShipper ? <PackageCheck /> : <Layers />}</div>
                        {/* Was: "No shipper data available." / "No pallet data available." */}
                        <p>{isShipper ? "No shippers packed yet" : "No pallets packed yet"}</p>
                        <span>{isShipper ? "Shippers show up here once codes are mapped into them on the line." : "Pallets show up here once shippers are mapped into them on the line."}</span>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                pageRows.map((r) => {
                  const p = pctOf(r.mapped, r.mapped + r.unmapped);
                  return (
                    <tr key={r.key}>
                      <td><div className="nm"><div><b title={r.productName}>{r.productName}</b><span className="sku">ID {r.productId}</span></div></div></td>
                      <td><span className="bno sm">{r.batchNumber}</span></td>
                      <td className="r"><span className="qn">{nfmt.format(r.total)}</span></td>
                      <td><span className="muted">{r.size || "—"}</span></td>
                      <td className="r"><span className="dn">{nfmt.format(r.mapped)}</span></td>
                      <td className="r"><span className="pdn">{nfmt.format(r.unmapped)}</span></td>
                      <td>
                        <div className={cn("mpc", p >= 100 && "done", p === 0 && "none")}>
                          <div className="prg"><i style={{ width: `${p}%` }} /></div>
                          <b>{p}%</b>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {!isLoading && rows.length > 0 && (
            <div className="pgr">
              <span>Showing <b>{(curPage - 1) * PER_PAGE + 1}–{Math.min(rows.length, curPage * PER_PAGE)}</b> of <b>{nfmt.format(rows.length)}</b> {rows.length === 1 ? "batch" : "batches"}</span>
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
        <p className="note"><Info /> Mapped means the codes are packed into the {isShipper ? "shipper" : "pallet"} on the line (mobile app or mapping device).</p>
      </section>
    </div>
  );
}
