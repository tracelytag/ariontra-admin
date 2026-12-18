import { useState, useMemo, useEffect, Fragment, type ReactNode, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  RefreshCw, Package, Layers, QrCode, ScanLine, Building2, Search, ChevronLeft, ChevronRight, RotateCcw, MapPin,
  AlertTriangle, CheckCircle2, ArrowRight, ArrowUp, ArrowDown, Info, Plus, Mail, Check, Users as UsersIcon, Clock, Lightbulb, Building,
  Printer, Link2, Hourglass, Factory, Warehouse, MessageSquare,
} from "lucide-react";
import { useGetCurrentUser, useListProducts, useListBatches, useListCompanies, customFetch } from "@workspace/api-client-react";
import { ComboBox, SelectMenu, DateField, toIso } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { hasCityOnMap } from "@/components/ari/IndiaMap";
import { ScanMap, hasScanMapCity } from "@/components/ari/ScanMap";
import { PkgBanner } from "@/components/pkg/PkgBanner"; // client screens page 2 (owner 15/12/2026)

/*
 * UI redesign (see UI-REDESIGN.md, Dashboard). This page replaces pages/dashboard.tsx on the /dashboard route
 * (the old file is kept untouched). Data comes from the same two endpoints that already exist:
 *   GET /api/reports/dashboard   (totals, scans by city, recent codes)
 *   GET /api/codes/scans         (every scanned code with its scan events; used for repeated / suspicious / multi-city)
 * Everything the backend does not send yet is OPTIONAL here and simply hidden when missing (see design-previews/dashboard-api-contract.html):
 *   filtersApplied, scanInsights, scansByCityDetailed, trend, platform, setup.
 * Nothing is faked: no invented numbers, no placeholder charts.
 */

const nfmt = new Intl.NumberFormat("en-IN");
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const PER_PAGE = 8;
const REFRESH_KEY = "traclytag_dashboard_refresh";

/* ---------- types ---------- */
/* time ("HH:MM:SS") and qr (last 6 characters) are already in the /api/codes/scans response; v5 shows them */
interface ScanEvent { city?: string; date?: string; time?: string }
interface ScanRow { product?: string; batch?: string; count: number; codeId?: number; events?: ScanEvent[]; city?: string; scanDate?: string; scanTime?: string; qr?: string }
interface CityStat { city: string; scans: number; codesScanned: number; repeatedCodes: number; suspiciousCodes: number }
interface Insights { codesScanned: number; repeatedCodes: number; suspiciousCodes: number; multiCityCodes: number; totalScans: number }
interface TrendPoint { date: string; scans?: number; generated?: number; mapped?: number }
interface RecentCode { id: number; productName?: string; batchNumber?: string | null; level?: string; mapped?: boolean; createdAt?: string; locationName?: string | null }
interface Summary {
  totalProducts?: number; totalBatches?: number; totalCodes?: number; totalMapped?: number; totalUnmapped?: number;
  totalLocations?: number; totalUsers?: number; totalCompanies?: number; totalCustomerScans?: number;
  customerScansByCity?: { city: string | null; count: number }[];
  recentCodes?: RecentCode[];
  /* optional, backend to add */
  filtersApplied?: boolean;
  scanInsights?: { codesScanned: number; repeatedCodes: number; suspiciousCodes: number; multiCityCodes: number };
  scansByCityDetailed?: { city: string; state?: string; scans: number; codesScanned: number; repeatedCodes: number; suspiciousCodes: number }[];
  trend?: TrendPoint[];
  platform?: { newCompanies30d?: number; inactiveCompanies?: number; companiesWithoutCodes?: number };
  /* optional, backend to add later (see UI-REDESIGN.md section 4): hidden until the server sends them */
  companyStats?: CompanyStat[];
  locationStats?: LocationStat[];
  batchStats?: BatchStat[];
}
interface LocationStat { locationName: string; locationType?: string; codes: number; mapped: number; unmapped: number }
interface CompanyStat { name: string; generated: number; verified: number; rejected: number }
interface BatchStat { productName: string; batchNumber: string; printed: number; machineVerified: number; machineRejected: number }

/*
 * SAMPLE DATA, PREVIEW ONLY. Shown only when the page is opened as /dashboard?preview=1, and always with a "Sample data" tag,
 * so the owner can see the Production sections before the backend sends companyStats / batchStats.
 * Normal users never see it. Remove SAMPLE_* and PREVIEW when the backend fields exist.
 */
const PREVIEW = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("preview") === "1";
const SAMPLE_COMPANIES: CompanyStat[] = [
  { name: "Glow Labs Pvt Ltd", generated: 182000, verified: 164300, rejected: 3100 },
  { name: "Herbal Roots India", generated: 121500, verified: 99800, rejected: 4200 },
  { name: "Aqua Pure Beverages", generated: 96400, verified: 90100, rejected: 650 },
  { name: "Sunrise Foods", generated: 52300, verified: 31200, rejected: 2750 },
  { name: "Vita Care Pharma", generated: 30100, verified: 29400, rejected: 120 },
];
const SAMPLE_LOCATIONS: LocationStat[] = [
  { locationName: "Plant 1, Pune", locationType: "Factory", codes: 148000, mapped: 131000, unmapped: 17000 },
  { locationName: "Plant 2, Ahmedabad", locationType: "Factory", codes: 96000, mapped: 90500, unmapped: 5500 },
  { locationName: "Central warehouse, Bhiwandi", locationType: "Warehouse", codes: 121000, mapped: 88000, unmapped: 33000 },
  { locationName: "North hub, Delhi", locationType: "Warehouse", codes: 64500, mapped: 41200, unmapped: 23300 },
  { locationName: "South depot, Chennai", locationType: "Distributor", codes: 36800, mapped: 25400, unmapped: 11400 },
  { locationName: "East depot, Kolkata", locationType: "Distributor", codes: 16000, mapped: 9100, unmapped: 6900 },
];
const SAMPLE_BATCHES: BatchStat[] = [
  { productName: "Aqua Glow Serum", batchNumber: "B-2611", printed: 60000, machineVerified: 58700, machineRejected: 1300 },
  { productName: "Aqua Glow Serum", batchNumber: "B-2610", printed: 45000, machineVerified: 44100, machineRejected: 900 },
  { productName: "Vitamin C Cream", batchNumber: "B-2609", printed: 38000, machineVerified: 35900, machineRejected: 2100 },
  { productName: "Vitamin C Cream", batchNumber: "B-2608", printed: 30000, machineVerified: 29800, machineRejected: 200 },
  { productName: "Herbal Shampoo", batchNumber: "B-2607", printed: 52000, machineVerified: 49400, machineRejected: 2600 },
  { productName: "Herbal Shampoo", batchNumber: "B-2606", printed: 41000, machineVerified: 40500, machineRejected: 500 },
  { productName: "Aloe Face Wash", batchNumber: "B-2605", printed: 27000, machineVerified: 26100, machineRejected: 900 },
];

const ROLE_NAME: Record<string, string> = { super_master: "Super Master", /* master: "Master", (role removed 16/12/2026) */ admin: "Admin", client_admin: "Manager", operator: "Operator" };

/* ---------- helpers ---------- */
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
const cityKey = (c?: string | null) => (c || "").trim().toLowerCase();
const cityLabel = (c?: string | null) => (c || "").trim() || "Unknown";
const titleCase = (s: string) => s.replace(/\b\w/g, (ch) => ch.toUpperCase());
const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);
const clock = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

type Preset = "all" | "today" | "yesterday" | "7d" | "30d" | "90d" | "month" | "lastmonth" | "year" | "custom";
const PRESETS: { value: Preset; label: string }[] = [
  { value: "all", label: "All time" }, { value: "today", label: "Today" }, { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" }, { value: "30d", label: "Last 30 days" }, { value: "90d", label: "Last 90 days" },
  { value: "month", label: "This month" }, { value: "lastmonth", label: "Last month" }, { value: "year", label: "This year" },
  { value: "custom", label: "Custom range" },
];
function presetRange(p: Preset): { from: string; to: string } {
  const now = new Date();
  const d = (y: number, m: number, day: number) => new Date(y, m, day);
  const y = now.getFullYear(), m = now.getMonth(), day = now.getDate();
  switch (p) {
    case "today": return { from: toIso(now), to: toIso(now) };
    case "yesterday": { const t = d(y, m, day - 1); return { from: toIso(t), to: toIso(t) }; }
    case "7d": return { from: toIso(d(y, m, day - 6)), to: toIso(now) };
    case "30d": return { from: toIso(d(y, m, day - 29)), to: toIso(now) };
    case "90d": return { from: toIso(d(y, m, day - 89)), to: toIso(now) };
    case "month": return { from: toIso(d(y, m, 1)), to: toIso(now) };
    case "lastmonth": return { from: toIso(d(y, m - 1, 1)), to: toIso(d(y, m, 0)) };
    case "year": return { from: toIso(d(y, 0, 1)), to: toIso(now) };
    default: return { from: "", to: "" };
  }
}

const REFRESH_OPTIONS = [
  { value: "0", label: "Auto refresh: off" }, { value: "5000", label: "Refresh every 5 seconds" }, { value: "30000", label: "Refresh every 30 seconds" },
  { value: "300000", label: "Refresh every 5 minutes" }, { value: "900000", label: "Refresh every 15 minutes" },
  { value: "1800000", label: "Refresh every 30 minutes" }, { value: "3600000", label: "Refresh every hour" },
];

const pageList = (pages: number, cur: number) => {
  const out: (number | "…")[] = [];
  for (let n = 1; n <= pages; n++) {
    if (pages <= 7 || n === 1 || n === pages || Math.abs(n - cur) <= 1) out.push(n);
    else if (out[out.length - 1] !== "…") out.push("…");
  }
  return out;
};

async function getJson(url: string): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(url, { credentials: "include" });
  let data: any = null;
  try { data = await res.json(); } catch { /* not json */ }
  return { ok: res.ok, status: res.status, data };
}

/* ---------- scans → numbers, in the browser (used until the backend sends scanInsights / scansByCityDetailed) ---------- */
interface Filters { from: string; to: string; productName: string; batchNumber: string; city: string }
function computeFromScans(rows: ScanRow[], f: Filters): { insights: Insights; cities: CityStat[] } {
  const byCity = new Map<string, CityStat & { codes: Set<number> }>();
  let codesScanned = 0, repeated = 0, suspicious = 0, multiCity = 0, totalScans = 0;
  const dateOn = !!(f.from || f.to);
  rows.forEach((r, idx) => {
    if (f.productName && r.product !== f.productName) return;
    if (f.batchNumber && r.batch !== f.batchNumber) return;
    const all: ScanEvent[] = r.events && r.events.length > 0 ? r.events : [{ city: r.city, date: r.scanDate }];
    const ev = all.filter((e) => {
      if (f.city && cityKey(e.city) !== cityKey(f.city)) return false;
      if (dateOn) {
        const iso = scanIso(e.date);
        if (!iso) return false;
        if (f.from && iso < f.from) return false;
        if (f.to && iso > f.to) return false;
      }
      return true;
    });
    if (ev.length === 0) return;
    const count = f.city || dateOn ? ev.length : Math.max(r.count || 0, ev.length);
    const id = r.codeId ?? -idx - 1;
    codesScanned++; totalScans += ev.length;
    if (count > 5) suspicious++; else if (count > 1) repeated++;
    if (new Set(ev.map((e) => cityKey(e.city)).filter(Boolean)).size > 1) multiCity++;
    const seen = new Set<string>();
    for (const e of ev) {
      const k = cityKey(e.city);
      let c = byCity.get(k);
      if (!c) { c = { city: cityLabel(e.city), scans: 0, codesScanned: 0, repeatedCodes: 0, suspiciousCodes: 0, codes: new Set() }; byCity.set(k, c); }
      c.scans++;
      if (!seen.has(k)) {
        seen.add(k);
        c.codes.add(id); c.codesScanned++;
        if (count > 5) c.suspiciousCodes++; else if (count > 1) c.repeatedCodes++;
      }
    }
  });
  const cities = [...byCity.values()].map(({ codes: _c, ...rest }) => rest);
  return { insights: { codesScanned, repeatedCodes: repeated, suspiciousCodes: suspicious, multiCityCodes: multiCity, totalScans }, cities };
}

/* scans per day, top cities / products / batches, counted in the browser from the same scan rows (real data only) */
interface RiskRow { name: string; codes: number; repeated: number; suspicious: number; scans: number }
interface HotCode { id: number; product: string; batch: string; scans: number; cities: number; qr?: string }
/* heat[weekday 0 = Monday][hour 0..23] = scans, from the scan date and time */
interface Extras { series: TrendPoint[]; cities: { name: string; n: number }[]; products: { name: string; n: number }[]; batches: { name: string; n: number }[]; risk: RiskRow[]; hot: HotCode[]; heat: number[][]; heatN: number }
function computeExtras(rows: ScanRow[], f: Filters): Extras {
  const day = new Map<string, number>(), cit = new Map<string, number>(), prd = new Map<string, number>(), bat = new Map<string, number>();
  const rk = new Map<string, RiskRow>();
  const hot: HotCode[] = [];
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
  let heatN = 0;
  const dateOn = !!(f.from || f.to);
  let maxIso = "";
  rows.forEach((r, idx) => {
    if (f.productName && r.product !== f.productName) return;
    if (f.batchNumber && r.batch !== f.batchNumber) return;
    const all: ScanEvent[] = r.events && r.events.length > 0 ? r.events : [{ city: r.city, date: r.scanDate, time: r.scanTime }];
    let n = 0;
    const cs = new Set<string>();
    for (const e of all) {
      if (f.city && cityKey(e.city) !== cityKey(f.city)) continue;
      const iso = scanIso(e.date);
      if (f.from && (!iso || iso < f.from)) continue;
      if (f.to && (!iso || iso > f.to)) continue;
      n++;
      if (cityKey(e.city)) cs.add(cityKey(e.city));
      if (iso) { day.set(iso, (day.get(iso) || 0) + 1); if (iso > maxIso) maxIso = iso; }
      const hh = parseInt((e.time || "").slice(0, 2), 10);
      if (iso && hh >= 0 && hh < 24) { heat[(new Date(iso + "T00:00:00").getDay() + 6) % 7][hh]++; heatN++; }
      const c = cityLabel(e.city); cit.set(c, (cit.get(c) || 0) + 1);
      if (r.product) prd.set(r.product, (prd.get(r.product) || 0) + 1);
      if (r.batch) bat.set(r.batch, (bat.get(r.batch) || 0) + 1);
    }
    if (n === 0) return;
    const count = f.city || dateOn ? n : Math.max(r.count || 0, n);
    const pn = r.product || "Unknown";
    const row = rk.get(pn) || { name: pn, codes: 0, repeated: 0, suspicious: 0, scans: 0 };
    row.codes++; row.scans += n;
    if (count > 5) row.suspicious++; else if (count > 1) row.repeated++;
    rk.set(pn, row);
    if (count > 1) hot.push({ id: r.codeId ?? -idx - 1, product: pn, batch: r.batch || "", scans: count, cities: cs.size, qr: r.qr && r.qr !== "N/A" ? r.qr : undefined });
  });
  const series: TrendPoint[] = [];
  if (maxIso) {
    const end = new Date((f.to || maxIso) + "T00:00:00");
    const start = f.from ? new Date(f.from + "T00:00:00") : new Date(end.getFullYear(), end.getMonth(), end.getDate() - 29);
    const days = Math.min(90, Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1));
    const s0 = new Date(end.getFullYear(), end.getMonth(), end.getDate() - days + 1);
    for (let i = 0; i < days; i++) {
      const d = new Date(s0.getFullYear(), s0.getMonth(), s0.getDate() + i);
      series.push({ date: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), scans: day.get(toIso(d)) || 0 });
    }
  }
  const top = (m: Map<string, number>, n: number) => [...m.entries()].map(([name, c]) => ({ name, n: c })).sort((a, b) => b.n - a.n).slice(0, n);
  const risk = [...rk.values()].sort((a, b) => b.suspicious - a.suspicious || b.repeated - a.repeated || b.codes - a.codes);
  hot.sort((a, b) => b.scans - a.scans || b.cities - a.cities);
  return { series, cities: top(cit, 10), products: top(prd, 6), batches: top(bat, 6), risk, hot: hot.slice(0, 20), heat, heatN };
}

/* ---------- small pieces ---------- */
function Card({ title, sub, aside, children, className }: { title: ReactNode; sub?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("dcard", className)}>
      <div className="dhd">
        <div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2 || Math.max(...values) === 0) return null;
  const W = 100, H = 26, max = Math.max(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * W},${H - 2 - (v / max) * (H - 4)}`).join(" ");
  return <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"><polyline points={pts} fill="none" stroke="#056B69" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>;
}

function Stack3({ a, b, total }: { a: number; b: number; total: number }) {
  const rest = Math.max(0, total - a - b);
  const w = (n: number) => `${total > 0 ? (n / total) * 100 : 0}%`;
  return (
    <div className="dstack sm" role="img" aria-label={`${pct(a, total)} percent verified, ${pct(b, total)} percent rejected`}>
      {a > 0 && <i style={{ width: w(a), background: "#056B69" }} />}
      {b > 0 && <i style={{ width: w(b), background: "#C2410C" }} />}
      {rest > 0 && <i style={{ width: w(rest), background: "#D5DCE8" }} />}
    </div>
  );
}

function MiniTotals({ items }: { items: { label: string; value: string; tone?: "ok" | "bad" }[] }) {
  return (
    <div className="dmt">
      {items.map((i) => <div key={i.label} className={i.tone}><span>{i.label}</span><b>{i.value}</b></div>)}
    </div>
  );
}

function Pager({ page, pages, total, noun, per, onPage }: { page: number; pages: number; total: number; noun: string; per: number; onPage: (n: number) => void }) {
  if (total === 0) return null;
  return (
    <div className="pgr">
      <span>Showing <b>{(page - 1) * per + 1}–{Math.min(total, page * per)}</b> of <b>{nfmt.format(total)}</b> {noun}</span>
      {pages > 1 && (
        <div className="pgb">
          <button type="button" className="pgn" disabled={page === 1} onClick={() => onPage(page - 1)} title="Previous"><ChevronLeft /></button>
          {pageList(pages, page).map((n, i) => n === "…" ? <span key={`e${i}`} className="pge">…</span> : (
            <button type="button" key={n} className={cn("pgn", n === page && "on")} onClick={() => onPage(n)} aria-current={n === page ? "page" : undefined}>{n}</button>
          ))}
          <button type="button" className="pgn" disabled={page === pages} onClick={() => onPage(page + 1)} title="Next"><ChevronRight /></button>
        </div>
      )}
    </div>
  );
}

function Ring({ value, total }: { value: number; total: number }) {
  const r = 60, c = 2 * Math.PI * r;
  const p = total > 0 ? value / total : 0;
  return (
    <div className="dring" role="img" aria-label={`${pct(value, total)} percent mapped`}>
      <svg viewBox="0 0 150 150">
        <circle cx="75" cy="75" r={r} fill="none" stroke="#E7ECF3" strokeWidth="14" />
        {total > 0 && <circle cx="75" cy="75" r={r} fill="none" stroke="#056B69" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} />}
      </svg>
      <div className="dt"><b>{total > 0 ? `${pct(value, total)}%` : "0%"}</b><small>mapped</small></div>
    </div>
  );
}

function Trend({ points, k, label }: { points: TrendPoint[]; k: "scans" | "generated" | "mapped"; label: string }) {
  const vals = points.map((p) => p[k] ?? 0);
  const max = Math.max(1, ...vals);
  const total = vals.reduce((a, b) => a + b, 0);
  const W = 100, H = 44, bw = W / Math.max(1, vals.length);
  return (
    <div className="dtr">
      <div className="dtr-t"><b>{nfmt.format(total)}</b><span>{label}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {vals.map((v, i) => <rect key={i} x={i * bw + bw * 0.15} width={bw * 0.7} y={H - (v / max) * (H - 2) - 1} height={Math.max(1, (v / max) * (H - 2))} rx="1" fill={i === vals.length - 1 ? "#056B69" : "#9FD6D3"} />)}
      </svg>
      <div className="dtr-a"><span>{points[0]?.date}</span><span>{points[points.length - 1]?.date}</span></div>
    </div>
  );
}

/* ---------- design v5 pieces (display only) ---------- */
/* "Live" = real data from the API; "Backend needed" = the API does not send this yet, so the section shows an empty state */
function Tag({ need, children }: { need?: boolean; children: ReactNode }) {
  return <span className={cn("v5-tag", need ? "need" : "live")}>{children}</span>;
}

function Sec({ title, sub, tag }: { title: string; sub?: string; tag?: ReactNode }) {
  return <div className="v5-sec"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{tag}</div>;
}

function NeedBackend({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return <div className="v5-need"><i aria-hidden="true">{icon}</i><b>{title}</b><span>{text}</span></div>;
}

/* the axis top is rounded up so the four steps are whole numbers */
const niceTop = (m: number) => {
  const step = Math.max(1, Math.ceil(m / 4));
  const mag = 10 ** Math.floor(Math.log10(step));
  return Math.ceil(step / mag) * mag * 4;
};

function LineChart({ points, k, label, unit }: { points: TrendPoint[]; k: "scans" | "generated" | "mapped"; label: string; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = points.map((p) => p[k] ?? 0);
  const n = vals.length;
  const total = vals.reduce((a, b) => a + b, 0);
  const top = niceTop(Math.max(1, ...vals));
  const X = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  const Y = (v: number) => 100 - (v / top) * 100;
  const line = vals.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(2)} ${Y(v).toFixed(2)}`).join("");
  const ticks = [4, 3, 2, 1, 0].map((s) => (top / 4) * s);
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };
  if (n === 0) return null;
  return (
    <div className="v5-lc">
      <div className="v5-lc-t"><b>{nfmt.format(total)}</b><span>{label}</span></div>
      <div className="v5-lc-b">
        <div className="v5-lc-y" aria-hidden="true">{ticks.map((t, i) => <span key={i}>{nfmt.format(t)}</span>)}</div>
        <div className="v5-lc-p" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`${label}: ${nfmt.format(total)}`}>
            {ticks.map((t, i) => <line key={i} x1="0" x2="100" y1={Y(t)} y2={Y(t)} className="gl" vectorEffect="non-scaling-stroke" />)}
            <path d={`${line}L${X(n - 1)} 100L${X(0)} 100Z`} className="ar" />
            <path d={line} className="ln" vectorEffect="non-scaling-stroke" />
            {hover != null && <line x1={X(hover)} x2={X(hover)} y1="0" y2="100" className="xh" vectorEffect="non-scaling-stroke" />}
          </svg>
          {hover != null && (
            <>
              <i className="v5-lc-d" style={{ left: `${X(hover)}%`, top: `${Y(vals[hover])}%` }} />
              <div className={cn("v5-lc-tip", X(hover) > 70 && "l")} style={{ left: `${X(hover)}%`, top: `${Y(vals[hover])}%` }}>
                <b>{points[hover].date}</b>{nfmt.format(vals[hover])} {unit}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="v5-lc-x" aria-hidden="true"><span>{points[0]?.date}</span>{n > 2 && <span>{points[Math.floor((n - 1) / 2)]?.date}</span>}<span>{points[n - 1]?.date}</span></div>
    </div>
  );
}

function Donut({ segs, center, sub, size = 140, stroke = 16, label }: { segs: { n: number; c: string }[]; center: string; sub: string; size?: number; stroke?: number; label: string }) {
  const total = segs.reduce((a, s) => a + s.n, 0);
  const r = (size - stroke) / 2, C = 2 * Math.PI * r;
  const shown = segs.filter((s) => s.n > 0);
  let off = 0;
  return (
    <div className="v5-dn" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEF1F5" strokeWidth={stroke} />
        {total > 0 && shown.map((s, i) => {
          const len = (s.n / total) * C;
          const gap = shown.length > 1 ? Math.min(2, len / 2) : 0;
          const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.c} strokeWidth={stroke} strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-off} />;
          off += len;
          return el;
        })}
      </svg>
      <div className="v5-dn-c"><b>{center}</b><small>{sub}</small></div>
    </div>
  );
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function Heat({ grid }: { grid: number[][] }) {
  const max = Math.max(1, ...grid.flat());
  const lvl = (v: number) => (v === 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  return (
    <>
      <div className="v5-hm" role="img" aria-label="Customer scans by weekday and hour">
        <span />
        {Array.from({ length: 24 }, (_, h) => <span key={h} className="hx">{h % 3 === 0 ? h : ""}</span>)}
        {grid.map((row, d) => (
          <Fragment key={d}>
            <span>{WEEKDAYS[d]}</span>
            {row.map((v, h) => <i key={h} className={`l${lvl(v)}`} title={`${WEEKDAYS[d]} ${String(h).padStart(2, "0")}:00 · ${nfmt.format(v)} ${v === 1 ? "scan" : "scans"}`} />)}
          </Fragment>
        ))}
      </div>
      <div className="v5-hml" aria-hidden="true"><span>0</span><i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" /><span>{nfmt.format(max)} {max === 1 ? "scan" : "scans"} an hour (most)</span></div>
    </>
  );
}

const fmtDate = (s?: string) => {
  if (!s) return "-";
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
const RISK_C = ["#056B69", "#F59E0B", "#D92D20"];
const AV = [["#E6F4F3", "#056B69"], ["#EAF0FA", "#103158"], ["#FFF3DC", "#B45309"], ["#F1F4F8", "#55607A"]];
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

/* ---------- page ---------- */
export default function DashboardV4() {
  const [, setLocation] = useLocation();
  const { data: user } = useGetCurrentUser();
  const role = String(user?.role || "");
  const isMaster = role === "super_master";
  const isSuper = role === "super_master";
  const isAdminRole = role === "admin";
  const modules = useMemo(() => {
    const list = (user?.enabledModules || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (role === "admin" && !list.includes("companies")) list.push("companies");
    return list;
  }, [user?.enabledModules, role]);
  const has = (m: string) => isMaster || modules.includes(m);

  /* filters */
  const [preset, setPreset] = useState<Preset>("all");
  const [cFrom, setCFrom] = useState<Date | null>(null);
  const [cTo, setCTo] = useState<Date | null>(null);
  const [productId, setProductId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [city, setCity] = useState("");
  const [companyId, setCompanyId] = useState("");
  const range = preset === "custom" ? { from: cFrom ? toIso(cFrom) : "", to: cTo ? toIso(cTo) : "" } : presetRange(preset);
  const filtersOn = !!(range.from || range.to || productId || batchId || city || companyId);
  const resetAll = () => { setPreset("all"); setCFrom(null); setCTo(null); setProductId(""); setBatchId(""); setCity(""); setCompanyId(""); setPage(1); };

  /* auto refresh (paused by react-query while the tab is hidden) */
  const [refreshMs, setRefreshMs] = useState<number>(() => {
    const v = Number(localStorage.getItem(REFRESH_KEY));
    return REFRESH_OPTIONS.some((o) => o.value === String(v)) ? v : 0;
  });
  const setRefresh = (v: string) => { setRefreshMs(Number(v)); localStorage.setItem(REFRESH_KEY, v); };
  const refetchInterval = refreshMs > 0 ? refreshMs : false;

  /* lists for the filters and the attention strip (same hooks the other pages use) */
  const { data: products = [] } = useListProducts({ query: { enabled: has("products") } } as any);
  const { data: batchesAll = [] } = useListBatches(undefined as any, { query: { enabled: has("batches") } } as any);
  const { data: companies = [] } = useListCompanies({ query: { enabled: isMaster } } as any);

  const productOptions = useMemo(() => (products as any[]).map((p) => ({ value: String(p.id), label: p.name, sub: p.skuId })), [products]);
  const batchOptions = useMemo(
    () => (batchesAll as any[]).filter((b) => !productId || String(b.productId) === productId).map((b) => ({ value: String(b.id), label: b.batchNumber, sub: b.productName })),
    [batchesAll, productId],
  );
  const companyOptions = useMemo(() => (companies as any[]).map((c) => ({ value: String(c.id), label: c.name })), [companies]);
  const productName = (products as any[]).find((p) => String(p.id) === productId)?.name || "";
  const batchNumber = (batchesAll as any[]).find((b) => String(b.id) === batchId)?.batchNumber || "";

  /* data */
  const params = new URLSearchParams();
  if (range.from) params.set("from", range.from);
  if (range.to) params.set("to", range.to);
  if (productId) params.set("productId", productId);
  if (batchId) params.set("batchId", batchId);
  if (city) params.set("city", city);
  if (companyId) params.set("companyId", companyId);
  const qs = params.toString();

  const summaryQ = useQuery({
    queryKey: ["dash-v4-summary", qs],
    queryFn: async () => {
      const r = await getJson(`/api/reports/dashboard${qs ? `?${qs}` : ""}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.data as Summary;
    },
    refetchInterval, retry: 1,
  });
  const scansQ = useQuery({
    queryKey: ["dash-v4-scans"],
    enabled: has("customer_scan"),
    queryFn: async () => {
      const r = await getJson("/api/codes/scans");
      if (r.status === 403) return { rows: [] as ScanRow[], denied: true };
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return { rows: (Array.isArray(r.data) ? r.data : []) as ScanRow[], denied: false };
    },
    refetchInterval, retry: 1,
  });
  const smtpQ = useQuery({
    queryKey: ["dash-v4-smtp"],
    enabled: isSuper,
    queryFn: async () => {
      const r = await getJson("/api/system/smtp-status");
      return r.ok ? (r.data as { configured?: boolean; status?: string }) : null;
    },
    refetchInterval, retry: 0,
  });

  const summary = summaryQ.data;
  const loading = summaryQ.isLoading;
  const scanRows = scansQ.data?.rows;
  const scansDenied = !!scansQ.data?.denied;
  const scansLoading = has("customer_scan") && scansQ.isLoading;

  const computed = useMemo(
    () => (scanRows ? computeFromScans(scanRows, { from: range.from, to: range.to, productName, batchNumber, city }) : null),
    [scanRows, range.from, range.to, productName, batchNumber, city],
  );

  const extras = useMemo(
    () => (scanRows ? computeExtras(scanRows, { from: range.from, to: range.to, productName, batchNumber, city }) : null),
    [scanRows, range.from, range.to, productName, batchNumber, city],
  );

  /* prefer what the server sends, else what we count in the browser */
  const insights: Insights | null = summary?.scanInsights
    ? { ...summary.scanInsights, totalScans: summary.totalCustomerScans ?? 0 }
    : computed ? computed.insights : null;
  const cityStats: CityStat[] | null = summary?.scansByCityDetailed
    ? summary.scansByCityDetailed
    : computed && computed.cities.length > 0 ? computed.cities
    : summary?.customerScansByCity ? summary.customerScansByCity.map((c) => ({ city: cityLabel(c.city), scans: c.count, codesScanned: -1, repeatedCodes: -1, suspiciousCodes: -1 })) : null;
  const detailed = !!cityStats && cityStats.length > 0 && cityStats[0].codesScanned >= 0;
  const totalScans = summary?.totalCustomerScans ?? insights?.totalScans ?? 0;

  const cityOptions = useMemo(() => {
    const names = new Map<string, string>();
    (scanRows || []).forEach((r) => (r.events && r.events.length ? r.events : [{ city: r.city }]).forEach((e) => { if (cityKey(e.city)) names.set(cityKey(e.city), cityLabel(e.city)); }));
    (summary?.customerScansByCity || []).forEach((c) => { if (cityKey(c.city)) names.set(cityKey(c.city), cityLabel(c.city)); });
    return [...names.values()].sort((a, b) => a.localeCompare(b)).map((c) => ({ value: c, label: titleCase(c) }));
  }, [scanRows, summary?.customerScansByCity]);

  const serverFiltered = !!summary?.filtersApplied;
  const totalsNote = filtersOn && !loading && !serverFiltered;

  /* "recent code runs" switch from Settings (browser only) */
  const [hideRecent, setHideRecent] = useState(() => localStorage.getItem("traclytag_hide_recent_serialization") === "true");
  useEffect(() => {
    const sync = () => setHideRecent(localStorage.getItem("traclytag_hide_recent_serialization") === "true");
    window.addEventListener("traclytag_recent_serialization_visibility_changed", sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("traclytag_recent_serialization_visibility_changed", sync); window.removeEventListener("storage", sync); };
  }, []);

  /* locations table */
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<"city" | "scans" | "codesScanned" | "repeatedCodes" | "suspiciousCodes">("scans");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [page, setPage] = useState(1);
  const [coPage, setCoPage] = useState(1);
  const [baPage, setBaPage] = useState(1);
  const [loPage, setLoPage] = useState(1);
  const [rkPage, setRkPage] = useState(1);
  const toggleSort = (k: typeof sortKey) => {
    if (sortKey === k) setSortDir((d) => (d === 1 ? -1 : 1));
    else { setSortKey(k); setSortDir(k === "city" ? 1 : -1); }
    setPage(1);
  };
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (cityStats || []).filter((c) => !q || c.city.toLowerCase().includes(q));
    return [...list].sort((a, b) => {
      const x = sortKey === "city" ? a.city.localeCompare(b.city) : (a[sortKey] as number) - (b[sortKey] as number);
      return x * sortDir || a.city.localeCompare(b.city);
    });
  }, [cityStats, search, sortKey, sortDir]);
  const totalPages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageRows = shown.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);
  const maxScans = Math.max(1, ...(cityStats || []).map((c) => c.scans));
  const cityTotal = (cityStats || []).reduce((a, c) => a + c.scans, 0);

  /* batches: expired / expiring */
  const batchHealth = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let expired = 0, soon = 0;
    (batchesAll as any[]).forEach((b) => {
      const d = new Date(b.expiryDate);
      if (isNaN(d.getTime())) return;
      const days = Math.floor((d.getTime() - today.getTime()) / 86400000);
      if (days < 0) expired++; else if (days <= 30) soon++;
    });
    return { expired, soon };
  }, [batchesAll]);

  /* needs attention */
  type Att = { k: string; tone: "bad" | "warn" | "info"; n?: number; text: string; to: string; icon: ReactNode };
  const attention: Att[] = [];
  if (insights && insights.suspiciousCodes > 0) attention.push({ k: "sus", tone: "bad", n: insights.suspiciousCodes, text: insights.suspiciousCodes === 1 ? "code scanned 6 or more times" : "codes scanned 6 or more times", to: "/customer-scan", icon: <AlertTriangle /> });
  if (insights && insights.repeatedCodes > 0) attention.push({ k: "rep", tone: "warn", n: insights.repeatedCodes, text: insights.repeatedCodes === 1 ? "code scanned 2 to 5 times" : "codes scanned 2 to 5 times", to: "/customer-scan", icon: <ScanLine /> });
  if (insights && insights.multiCityCodes > 0) attention.push({ k: "mc", tone: "warn", n: insights.multiCityCodes, text: insights.multiCityCodes === 1 ? "code scanned in more than one city" : "codes scanned in more than one city", to: "/customer-scan", icon: <MapPin /> });
  if (has("batches") && batchHealth.expired > 0) attention.push({ k: "exp", tone: "warn", n: batchHealth.expired, text: batchHealth.expired === 1 ? "batch has expired" : "batches have expired", to: "/production/batches", icon: <Layers /> });
  if (has("batches") && batchHealth.soon > 0) attention.push({ k: "soon", tone: "info", n: batchHealth.soon, text: batchHealth.soon === 1 ? "batch expires in the next 30 days" : "batches expire in the next 30 days", to: "/production/batches", icon: <Clock /> });
  if (isSuper && smtpQ.data && (!smtpQ.data.configured || smtpQ.data.status === "error")) attention.push({ k: "smtp", tone: "bad", text: smtpQ.data.status === "error" ? "Email (SMTP) cannot connect. OTP emails will not be sent." : "Email (SMTP) is not set up. OTP emails will not be sent.", to: "/system", icon: <Mail /> });
  const attentionReady = !loading && !scansLoading;

  /* onboarding checklist (Admin / Manager, only until the first code exists) */
  const setupSteps = [
    { k: "p", label: "Add your first product", done: (summary?.totalProducts ?? 0) > 0, to: "/products/new", show: has("products") },
    { k: "b", label: "Add a batch for it", done: (summary?.totalBatches ?? 0) > 0, to: "/production/batches/new", show: has("batches") },
    { k: "c", label: "Generate codes", done: (summary?.totalCodes ?? 0) > 0, to: "/production/codes/new", show: has("generate_codes") },
    { k: "s", label: "Get the first customer scan", done: totalScans > 0, to: "/customer-scan", show: has("customer_scan") },
  ].filter((s) => s.show);
  const setupDone = setupSteps.filter((s) => s.done).length;
  const showSetup = !isMaster && !loading && !!summary && setupSteps.length > 0 && setupDone < setupSteps.length && (summary.totalCodes ?? 0) === 0;

  /* kpis */
  const kpis: { label: string; value: number; note: string; icon: ReactNode; to?: string; spark?: number[] }[] = [];
  if (isMaster && has("companies")) kpis.push({ label: "Companies", value: summary?.totalCompanies ?? 0, note: "On the platform", icon: <Building2 />, to: "/companies" });
  if (has("products")) kpis.push({ label: "Products", value: summary?.totalProducts ?? 0, note: "In the catalogue", icon: <Package />, to: "/products" });
  if (has("batches")) kpis.push({ label: "Batches", value: summary?.totalBatches ?? 0, note: "Production batches", icon: <Layers />, to: "/production/batches" });
  if (has("generate_codes") || has("mapping_code") || has("batches")) kpis.push({ label: "Codes generated", value: summary?.totalCodes ?? 0, note: `${nfmt.format(summary?.totalMapped ?? 0)} mapped`, icon: <QrCode />, to: "/production/codes" });
  if (has("customer_scan")) kpis.push({ label: "Customer scans", value: totalScans, note: insights ? `${nfmt.format(insights.codesScanned)} codes${insights.codesScanned > 0 ? ` · ${pct(insights.suspiciousCodes, insights.codesScanned)}% flagged` : " scanned"}` : "Verifications by customers", icon: <ScanLine />, to: "/customer-scan", spark: extras?.series.map((p) => p.scans ?? 0) });
  if (kpis.length === 0) kpis.push({ label: "Codes", value: summary?.totalCodes ?? 0, note: "Generated", icon: <QrCode /> });

  const hr = new Date().getHours();
  const greet = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  const fetching = summaryQ.isFetching || scansQ.isFetching;
  const refreshNow = () => { summaryQ.refetch(); if (has("customer_scan")) scansQ.refetch(); if (isSuper) smtpQ.refetch(); };
  const go = (to: string) => setLocation(to);

  const recent = (summary?.recentCodes || []).slice(0, 6);
  const trendScans = summary?.trend && summary.trend.some((p) => p.scans != null) ? summary.trend : null;
  const trendGen = summary?.trend && summary.trend.some((p) => p.generated != null) ? summary.trend : null;
  const showMapping = has("generate_codes") || has("mapping_code") || has("batches");
  /* Layout guards: a role or module that hides a card must never leave an empty column, an empty card or a lonely half-width card */
  const showScanMix = has("customer_scan") && !scansDenied;
  const topCount = (showMapping ? 1 : 0) + (showScanMix ? 1 : 0);
  const showRecent = !hideRecent && (has("generate_codes") || has("batches") || isMaster);
  const shortcuts: { k: string; label: string; to: string; icon: ReactNode }[] = [
    has("products") && { k: "p", label: "Add product", to: "/products/new", icon: <Package /> },
    has("batches") && { k: "b", label: "Add batch", to: "/production/batches/new", icon: <Layers /> },
    has("generate_codes") && { k: "c", label: "Generate codes", to: "/production/codes/new", icon: <QrCode /> },
    has("customer_scan") && { k: "s", label: "Customer scan", to: "/customer-scan", icon: <ScanLine /> },
    has("reports") && { k: "r", label: "Reports", to: "/reports", icon: <Search /> },
    isAdminRole && has("users") && { k: "u", label: "Add user", to: "/users/new", icon: <UsersIcon /> },
  ].filter(Boolean) as { k: string; label: string; to: string; icon: ReactNode }[];
  const showSide = isMaster || shortcuts.length > 0;
  const bottomCount = (showRecent ? 1 : 0) + (showSide ? 1 : 0);
  /* Production sections: real data when the server sends it, sample data only in ?preview=1 */
  const companyReal = summary?.companyStats && summary.companyStats.length > 0 ? summary.companyStats : null;
  const batchReal = summary?.batchStats && summary.batchStats.length > 0 ? summary.batchStats : null;
  const companyRows = isMaster ? (companyReal ?? (PREVIEW ? SAMPLE_COMPANIES : null)) : null;
  const batchRows = has("batches") || has("generate_codes") || isMaster ? (batchReal ?? (PREVIEW ? SAMPLE_BATCHES : null)) : null;
  const companySample = !!companyRows && !companyReal;
  const batchSample = !!batchRows && !batchReal;
  const locReal = summary?.locationStats && summary.locationStats.length > 0 ? summary.locationStats : null;
  const locRows = has("generate_codes") || has("batches") || isMaster ? (locReal ?? (PREVIEW ? SAMPLE_LOCATIONS : null)) : null;
  const locSample = !!locRows && !locReal;
  const LO_PER = 6, RK_PER = 5;
  const loPages = Math.max(1, Math.ceil((locRows?.length || 0) / LO_PER)), loCur = Math.min(loPage, loPages);
  const rkRows = extras?.risk || [];
  const rkPages = Math.max(1, Math.ceil(rkRows.length / RK_PER)), rkCur = Math.min(rkPage, rkPages);
  /* map risk per city and the one-line insight, both from real scan counts */
  const cityRisk = (c: CityStat): 0 | 1 | 2 | undefined => {
    if (c.codesScanned <= 0) return undefined;
    const sus = c.suspiciousCodes / c.codesScanned, rep = c.repeatedCodes / c.codesScanned;
    return sus >= 0.1 ? 2 : c.suspiciousCodes > 0 || rep >= 0.25 ? 1 : 0;
  };
  const insightText = (() => {
    if (!showScanMix || !insights || insights.codesScanned === 0) return "";
    const parts: string[] = [];
    const rate = pct(insights.suspiciousCodes, insights.codesScanned);
    parts.push(insights.suspiciousCodes > 0 ? `${rate}% of scanned codes were scanned 6 or more times (${nfmt.format(insights.suspiciousCodes)} ${insights.suspiciousCodes === 1 ? "code" : "codes"}).` : "No code has been scanned 6 or more times.");
    const worst = [...(cityStats || [])].filter((c) => c.suspiciousCodes > 0).sort((a, b) => b.suspiciousCodes - a.suspiciousCodes)[0];
    const topC = [...(cityStats || [])].sort((a, b) => b.scans - a.scans)[0];
    /* v5 QC: one line when the busiest city is also the most suspicious one (was said twice) */
    if (worst && topC && cityKey(worst.city) === cityKey(topC.city)) {
      parts.push(`${titleCase(topC.city)} has the most scans (${nfmt.format(Number(topC.scans))}) and the most suspicious ones.`);
    } else {
      if (worst) parts.push(`Most suspicious scans: ${titleCase(worst.city)}.`);
      if (topC) parts.push(`Most scans: ${titleCase(topC.city)} (${nfmt.format(Number(topC.scans))}).`);
    }
    if (insights.multiCityCodes > 0) parts.push(`${nfmt.format(insights.multiCityCodes)} ${insights.multiCityCodes === 1 ? "code was" : "codes were"} scanned in more than one city.`);
    return parts.join(" ");
  })();
  const CO_PER = 6, BA_PER = 6;
  const coPages = Math.max(1, Math.ceil((companyRows?.length || 0) / CO_PER)), coCur = Math.min(coPage, coPages);
  const baPages = Math.max(1, Math.ceil((batchRows?.length || 0) / BA_PER)), baCur = Math.min(baPage, baPages);
  /* Number(): the API sends some counts as strings ("12"); adding strings would join them ("0" + "12" = "012") */
  const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  const unmapped = cityStats ? cityStats.filter((c) => !hasCityOnMap(c.city)).length : 0;

  /* ===== design v5 (2026-12-09): same data as above, shown in the new layout ===== */
  /* the API sends these counts as strings, so they are turned into numbers before any maths (donut, sums) */
  const totalCodes = Number(summary?.totalCodes ?? 0) || 0, totalMapped = Number(summary?.totalMapped ?? 0) || 0, totalUnmapped = Number(summary?.totalUnmapped ?? 0) || 0;
  const scansTotal = Number(totalScans) || 0;
  /* printed codes only exist when the server sends batchStats (sample only in ?preview=1); until then Printed is not shown */
  const printedTotal = batchRows ? sum(batchRows, (b) => b.printed) : null;

  type Kpi5 = { label: string; value: number | null; note: string; icon: ReactNode; tone: string; to?: string; spark?: number[]; tag?: ReactNode };
  const kpis5: Kpi5[] = [];
  if (showMapping) {
    kpis5.push({ label: "Codes generated", value: totalCodes, note: "All batches", icon: <QrCode />, tone: "nv", to: "/production/codes" });
    if (printedTotal != null) {
      kpis5.push({
        label: "Printed", value: printedTotal, icon: <Printer />, tone: "am",
        note: `${pct(printedTotal, totalCodes)}% of generated`,
        tag: batchSample ? <Tag need>Sample data</Tag> : undefined,
      });
    }
    kpis5.push({ label: "Mapped", value: totalMapped, note: `${pct(totalMapped, totalCodes)}% of generated`, icon: <Link2 />, tone: "te", to: has("mapping_code") ? "/mapping-code" : undefined });
    kpis5.push({ label: "Not mapped yet", value: totalUnmapped, note: `${pct(totalUnmapped, totalCodes)}% still to map`, icon: <Hourglass />, tone: "gy", to: has("mapping_code") ? "/mapping-code" : undefined });
  }
  if (has("customer_scan")) {
    kpis5.push({ label: "Customer scans", value: scansTotal, note: insights ? `Scans by customers · ${nfmt.format(insights.codesScanned)} ${insights.codesScanned === 1 ? "code" : "codes"}` : "Verifications by customers", icon: <ScanLine />, tone: "tq", to: "/customer-scan", spark: extras?.series.map((p) => p.scans ?? 0) });
  }
  if (kpis5.length === 0) {
    if (has("products")) kpis5.push({ label: "Products", value: summary?.totalProducts ?? 0, note: "In the catalogue", icon: <Package />, tone: "nv", to: "/products" });
    if (has("batches")) kpis5.push({ label: "Batches", value: summary?.totalBatches ?? 0, note: "Production batches", icon: <Layers />, tone: "te", to: "/production/batches" });
    if (kpis5.length === 0) kpis5.push({ label: "Codes", value: totalCodes, note: "Generated", icon: <QrCode />, tone: "nv" });
  }

  /* batches: real list from /api/batches (product, batch, mfg, expiry). Codes / mapped per batch are not sent yet. */
  const [btPage, setBtPage] = useState(1);
  const BT_PER = 6;
  const batchList = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return (batchesAll as any[])
      .filter((b) => (!productId || String(b.productId) === productId) && (!batchId || String(b.id) === batchId))
      .map((b) => {
        const d = new Date(b.expiryDate);
        const days = isNaN(d.getTime()) ? null : Math.floor((d.getTime() - today.getTime()) / 86400000);
        return { id: b.id as number, product: String(b.productName || ""), batch: String(b.batchNumber || ""), mfg: b.mfgDate as string, exp: b.expiryDate as string, days };
      })
      .sort((a, b) => {
        const rank = (d: number | null) => (d == null ? 2e9 : d < 0 ? 1e9 - d : d);
        return rank(a.days) - rank(b.days);
      });
  }, [batchesAll, productId, batchId]);
  const btPages = Math.max(1, Math.ceil(batchList.length / BT_PER)), btCur = Math.min(btPage, btPages);
  const productCount = new Set(batchList.map((b) => b.product)).size;

  /* map and city list show every city even when one city is picked, so the user can switch; the picked one is highlighted */
  const allCityStats = useMemo(
    () => (scanRows && !summary?.scansByCityDetailed ? computeFromScans(scanRows, { from: range.from, to: range.to, productName, batchNumber, city: "" }).cities : null),
    [scanRows, summary?.scansByCityDetailed, range.from, range.to, productName, batchNumber],
  );
  const mapCities: CityStat[] = (allCityStats && allCityStats.length > 0 ? allCityStats : cityStats) || [];
  const mapPoints = useMemo(
    () => mapCities.map((c) => ({ city: c.city, scans: Number(c.scans) || 0, risk: cityRisk(c), codes: c.codesScanned, repeated: c.repeatedCodes, suspicious: c.suspiciousCodes })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(mapCities)],
  );
  const topCities = [...mapCities].sort((a, b) => b.scans - a.scans).slice(0, 7);
  const topMax = Math.max(1, ...topCities.map((c) => c.scans));
  const pickCity = (c: string) => { setCity(cityKey(c) === cityKey(city) ? "" : c); setPage(1); };
  const selStat = city ? mapCities.find((c) => cityKey(c.city) === cityKey(city)) || null : null;
  const offMap = mapCities.filter((c) => !hasScanMapCity(c.city)).length;
  const once = insights ? Math.max(0, insights.codesScanned - insights.repeatedCodes - insights.suspiciousCodes) : 0;
  const scanSeries = trendScans || (extras && extras.series.length > 1 ? extras.series : null);
  const showScans = showScanMix && !scansLoading && !!extras && !!insights && insights.codesScanned > 0;
  const showProduction = showMapping || has("batches") || isMaster;
  const attSub: Record<string, string> = { "/customer-scan": "Review in Customer scan", "/production/batches": "Open Batches", "/system": "Open System settings" };

  /* v5 QC: latest activity shows codes made together (same product, batch, level and minute) as one line */
  const recentGroups = useMemo(() => {
    const out: { key: string; product: string; batch: string; level: string; at?: string; n: number; mapped: number }[] = [];
    for (const c of summary?.recentCodes || []) {
      const at = c.createdAt ? c.createdAt.slice(0, 16) : "";
      const key = `${c.productName}|${c.batchNumber || ""}|${c.level || "unit"}|${at}`;
      const last = out[out.length - 1];
      if (last && last.key === key) { last.n++; if (c.mapped) last.mapped++; continue; }
      out.push({ key, product: c.productName || "-", batch: c.batchNumber || "", level: String(c.level || "unit").toUpperCase(), at: c.createdAt, n: 1, mapped: c.mapped ? 1 : 0 });
    }
    return out.slice(0, 6);
  }, [summary?.recentCodes]);
  /* display only: first letter in capitals ("supermaster" → "Supermaster") */
  // QC 17/12/2026: greet by the person's full name from sign-up when there is one ("Lakshmi Rao"); else the username as
  // it is (it was capitalised: "Test_growth_admin"). Same GET /api/pkg/my/package the package banner reads (shared cache key).
  const isCompanyUser = !!user && !!user.companyId && user.role !== "super_master";
  const { data: myPkg } = useQuery<{ fullName?: string | null }>({
    queryKey: ["pkg", "/pkg/my/package", "banner"],
    queryFn: () => customFetch<{ fullName?: string | null }>("/api/pkg/my/package", { method: "GET" }),
    enabled: isCompanyUser, retry: false, staleTime: 60_000,
  });
  const shownName = myPkg?.fullName || user?.username || "";
  // Was: user?.username ? user.username.charAt(0).toUpperCase() + user.username.slice(1) : ""
  /* features that wait for server data: one compact "Coming soon" card instead of several empty cards */
  const soon: { k: string; label: string; text: string; icon: ReactNode }[] = [
    ...(showMapping && has("batches") ? [{ k: "bm", label: "Codes per batch", text: "Codes, mapped and left for each batch", icon: <Layers /> }] : []),
    ...(showProduction && !locRows ? [{ k: "lo", label: "Codes by location", text: "Codes at each factory, warehouse and depot", icon: <Factory /> }] : []),
    ...(showProduction && !batchRows ? [{ k: "pr", label: "QR printing", text: "Printed and machine-checked codes per batch", icon: <Printer /> }] : []),
    ...(showProduction ? [{ k: "wh", label: "Warehouse stock", text: "Stock on hand per warehouse and product", icon: <Warehouse /> }] : []),
    ...(has("customer_scan") || isMaster ? [{ k: "cq", label: "Customer messages", text: "Queries and suggestions from the scan page", icon: <MessageSquare /> }] : []),
  ];

  const SortTh = ({ k, label, cls }: { k: typeof sortKey; label: string; cls?: string }) => (
    <th className={cn(cls, sortKey === k && "sorted")} aria-sort={sortKey === k ? (sortDir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => toggleSort(k)}>{label}{sortKey === k && (sortDir === 1 ? <ArrowUp /> : <ArrowDown />)}</button>
    </th>
  );

  return (
    <div className="ari-pg v4 sheet-sc dsh v5">
      {/* v4 background glows: not used in design v5 (no glows in the palette). Kept so they can come back.
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>
      */}

      <header className="ph ent v5-hd">
        {/* Package banner (client screens page 2): one at a time; renders nothing for Master / Super Master / Legacy. */}
        <PkgBanner />
        <div className="ph-r">
          <div>
            <span className="v5-eb"><i aria-hidden="true" />{ROLE_NAME[role] || "Dashboard"}{user?.companyName ? ` · ${user.companyName}` : isMaster ? " · All companies" : ""}</span>
            <h1>{greet}{shownName ? `, ${shownName}` : ""}</h1>
            <p>{isMaster ? "Codes, batches, scans and companies across the platform." : "How your codes, batches and customer scans are doing."}</p>
          </div>
          <div className="ph-a dsh-ra">
            <span className="dupd" aria-live="polite">{summaryQ.dataUpdatedAt ? `Updated ${clock(summaryQ.dataUpdatedAt)}` : "Loading…"}</span>
            <div className="tbp sm dsh-auto" title="Refresh the dashboard by itself">
              <SelectMenu options={REFRESH_OPTIONS} value={String(refreshMs)} onChange={setRefresh} placeholder="Auto refresh" ariaLabel="Auto refresh" />
            </div>
            <button type="button" className="btn2" onClick={refreshNow} disabled={fetching}>
              <RefreshCw className={cn(fetching && "spin-i")} /> Refresh
            </button>
          </div>
        </div>
      </header>

      <section className="body ent">
        {summaryQ.isError && !summary && (
          <div className="dbanner bad" role="alert"><AlertTriangle /> The dashboard could not be loaded. <button type="button" onClick={refreshNow}>Try again</button></div>
        )}

        {/* filters (same filters as v4). "All time" shows as the grey default, like the other filters. */}
        <div className="tb dfl">
          <div className="tbp dd"><SelectMenu options={PRESETS} value={preset === "all" ? "" : preset} onChange={(v) => { setPreset((v || "all") as Preset); setPage(1); }} placeholder="All time" ariaLabel="Date range" /></div>
          {preset === "custom" && (
            <>
              <div className="dpk"><DateField value={cFrom} onChange={setCFrom} ariaLabel="From date" /></div>
              <span className="dto">to</span>
              <div className="dpk"><DateField value={cTo} onChange={setCTo} ariaLabel="To date" /></div>
            </>
          )}
          {has("products") && productOptions.length > 0 && (
            <div className="tbp dd">
              <ComboBox ariaLabel="Product" options={productOptions} value={productId} onChange={(v) => { setProductId(v); setBatchId(""); setBtPage(1); }} placeholder="All products" searchPlaceholder="Search product..." countNoun="products" countNounOne="product" emptyText="No products found" />
            </div>
          )}
          {has("batches") && batchOptions.length > 0 && (
            <div className="tbp dd">
              <ComboBox ariaLabel="Batch" options={batchOptions} value={batchId} onChange={(v) => { setBatchId(v); setBtPage(1); }} placeholder="All batches" searchPlaceholder="Search batch..." countNoun="batches" countNounOne="batch" emptyText="No batches found" />
            </div>
          )}
          {cityOptions.length > 0 && (
            <div className="tbp dd">
              <ComboBox ariaLabel="City" options={cityOptions} value={city} onChange={(v) => { setCity(v); setPage(1); }} placeholder="All cities" searchPlaceholder="Search city..." countNoun="cities" countNounOne="city" emptyText="No cities found" />
            </div>
          )}
          {isMaster && companyOptions.length > 0 && (
            <div className="tbp dd">
              <ComboBox ariaLabel="Company" options={companyOptions} value={companyId} onChange={setCompanyId} placeholder="All companies" searchPlaceholder="Search company..." countNoun="companies" countNounOne="company" emptyText="No companies found" />
            </div>
          )}
          <button type="button" className="btn2" onClick={() => { resetAll(); setBtPage(1); }} disabled={!filtersOn} title="Reset filters"><RotateCcw /> Reset</button>
        </div>
        {totalsNote && (
          <p className="dnote"><Info /> Scan numbers follow your filters. Totals (codes, mapped, batches) still show everything until the server supports these filters.</p>
        )}

        {/* Needs attention: removed from view (owner, 2026-12-10). Kept so it can come back.
        {has("customer_scan") || has("batches") || isSuper ? (
          <section className="v5-att" aria-label="Needs attention">
            <div className="v5-att-h"><h3>Needs attention</h3>{attentionReady && attention.length > 0 && <span className="chip-n">{attention.length}</span>}</div>
            {!attentionReady ? (
              <div className="v5-al-g">{[0, 1, 2].map((i) => <span key={i} className="sk" style={{ height: 64, borderRadius: 14 }} />)}</div>
            ) : attention.length === 0 ? (
              <div className="dclear"><CheckCircle2 /><div><b>All clear</b><span>{insights && insights.codesScanned === 0 ? "No scans to review yet." : "No repeated or suspicious scans, and no expiring batches."}</span></div></div>
            ) : (
              <div className="v5-al-g">
                {attention.map((a) => (
                  <button type="button" key={a.k} className={cn("v5-al", a.tone)} onClick={() => go(a.to)}>
                    <i aria-hidden="true">{a.icon}</i>
                    <span><b>{a.n != null && `${nfmt.format(a.n)} `}{a.text}</b><small>{attSub[a.to] || "Open"}</small></span>
                    <ChevronRight aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : null}
        */}

        {insightText && (
          <p className="v5-ins">
            <i aria-hidden="true"><Lightbulb /></i>
            <span><b>Insight:</b> {insightText}</span>
            {insights && insights.suspiciousCodes > 0 && has("customer_scan") && <button type="button" className="dlink" onClick={() => go("/customer-scan")}>Review <ArrowRight /></button>}
          </p>
        )}

        {/* KPIs */}
        <section className="v5-kpis" aria-label="Overview" style={{ ["--kc" as string]: Math.min(5, kpis5.length) } as CSSProperties}>
          {kpis5.map((k) => (
            <div className={cn("v5-kpi", k.to && "lk")} key={k.label} onClick={k.to ? () => go(k.to!) : undefined} role={k.to ? "link" : undefined} tabIndex={k.to ? 0 : undefined}
              onKeyDown={k.to ? (e) => { if (e.key === "Enter") go(k.to!); } : undefined}>
              <div className="top"><span className="lab"><i className={cn("ic", k.tone)} aria-hidden="true">{k.icon}</i>{k.label}</span>{k.tag}</div>
              {loading || (k.label === "Customer scans" && scansLoading && !summary)
                ? <span className="sk" style={{ width: 90, height: 28, marginTop: 12 }} />
                : <b className={cn("v", k.value == null && "na")}>{k.value == null ? "—" : nfmt.format(k.value)}</b>}
              <small title={k.note}>{loading ? " " : k.note}</small>
              {!loading && k.spark && <Spark values={k.spark} />}
            </div>
          ))}
        </section>

        {/* onboarding (Admin / Manager, only until the first code exists) */}
        {showSetup && (
          <section className="dcard dsetup">
            <div className="dhd"><div><h3>Get started</h3><p>{setupDone} of {setupSteps.length} done. Follow these in order to see your first scan here.</p></div></div>
            <ol>
              {setupSteps.map((s) => (
                <li key={s.k} className={cn(s.done && "done")}>
                  <i aria-hidden="true">{s.done ? <Check /> : null}</i>
                  <span>{s.label}</span>
                  {!s.done && <button type="button" className="btn2 sm" onClick={() => go(s.to)}>Open <ArrowRight /></button>}
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* ===== production ===== */}
        {showMapping && (
          <>
            <Sec title="Code journey" sub="From generation to the customer's phone. Click a step to open it." />
            {loading ? <span className="sk" style={{ height: 118, borderRadius: 18, marginTop: 14 }} /> : (() => {
              const steps = [
                { k: "g", label: "Generated", v: totalCodes, p: totalCodes > 0 ? 100 : 0, foot: "All codes", icon: <QrCode />, tone: "nv", to: "/production/codes" as string | undefined },
                ...(printedTotal != null ? [{ k: "p", label: "Printed", v: printedTotal, p: pct(printedTotal, totalCodes), foot: "of generated", icon: <Printer />, tone: "am", to: undefined as string | undefined }] : []),
                { k: "m", label: "Mapped", v: totalMapped, p: pct(totalMapped, totalCodes), foot: "of generated", icon: <Link2 />, tone: "te", to: has("mapping_code") ? "/mapping-code" : undefined },
                ...(has("customer_scan") && insights ? [{ k: "s", label: "Codes scanned", v: insights.codesScanned, p: Math.min(100, pct(insights.codesScanned, totalMapped)), foot: "of mapped codes", icon: <ScanLine />, tone: "tq", to: "/customer-scan" as string | undefined }] : []),
              ];
              return (
                <div className="v5-jr" style={{ ["--jc" as string]: steps.length } as CSSProperties}>
                  {steps.map((s) => {
                    const body = (
                      <>
                        <span className="h"><i className={cn("ic", s.tone)} aria-hidden="true">{s.icon}</i>{s.label}</span>
                        <b className="v">{nfmt.format(s.v)}</b>
                        <span className="bar"><i className={s.k === "p" ? "am" : undefined} style={{ width: `${Math.min(100, s.p)}%` }} /></span>
                        <span className="ft"><span>{s.foot}</span><b>{`${s.p}%`}</b></span>
                      </>
                    );
                    return s.to
                      ? <button type="button" key={s.k} className="st lk" onClick={() => go(s.to!)}>{body}</button>
                      : <div key={s.k} className="st">{body}</div>;
                  })}
                </div>
              );
            })()}
          </>
        )}

        {(has("batches") || showMapping) && (
          <>
            <Sec title="Batches and mapping" sub="Every batch with its product and expiry, and how many codes are mapped." />
            <div className={cn("v5-g", has("batches") && showMapping && "c21")}>
              {has("batches") && (
                <Card title="Batches"
                  sub={`${nfmt.format(batchList.length)} ${batchList.length === 1 ? "batch" : "batches"} · ${nfmt.format(productCount)} ${productCount === 1 ? "product" : "products"} · soonest expiry first`}
                  aside={<button type="button" className="dlink" onClick={() => go("/production/batches")}>All batches <ArrowRight /></button>}>
                  {batchList.length === 0 ? (
                    <div className="dempty"><Layers /><p>{productId || batchId ? "No batches match these filters" : "No batches yet"}</p><span>{productId || batchId ? "Try another product or batch." : "Batches you add will be listed here."}</span></div>
                  ) : (
                    <>
                      {/* v5 QC: developer note "Backend needed" removed from the user's view; codes per batch is listed in the Coming soon card.
                      <p className="v5-note"><Tag need>Backend needed</Tag><span>Codes, mapped and left for each batch will show here once the server sends them.</span></p>
                      */}
                      <div className="tw3">
                        <table className="tbl tbl3 dtbl v5-bt">
                          <colgroup><col style={{ width: "46%" }} /><col style={{ width: "18%" }} /><col style={{ width: "20%" }} /><col style={{ width: "16%" }} /></colgroup>
                          <thead><tr><th>Product and batch</th><th>Mfg date</th><th>Expiry</th><th>Status</th></tr></thead>
                          <tbody>
                            {batchList.slice((btCur - 1) * BT_PER, btCur * BT_PER).map((b) => {
                              const av = AV[b.product.length % AV.length];
                              return (
                                <tr key={b.id}>
                                  <td><div className="v5-pr"><span className="v5-pa" style={{ background: av[0], color: av[1] }} aria-hidden="true">{initials(b.product)}</span><div><b title={b.product}>{b.product || "-"}</b><small>{b.batch}</small></div></div></td>
                                  <td className="dnum">{fmtDate(b.mfg)}</td>
                                  <td><span className="dnum">{fmtDate(b.exp)}</span>{b.days != null && b.days >= 0 && b.days <= 30 && <small className="v5-soon">{b.days === 0 ? "Expires today" : `Expires in ${b.days} ${b.days === 1 ? "day" : "days"}`}</small>}</td>
                                  <td>{b.days != null && b.days < 0 ? <span className="v5-pill gy">Expired</span> : <span className="v5-pill ok">Activated</span>}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <Pager page={btCur} pages={btPages} total={batchList.length} noun={batchList.length === 1 ? "batch" : "batches"} per={BT_PER} onPage={setBtPage} />
                    </>
                  )}
                </Card>
              )}
              {showMapping && (
                <Card title="Mapping overall" sub="How many generated codes are linked to a product pack"
                  aside={has("mapping_code") ? <button type="button" className="dlink" onClick={() => go("/mapping-code")}>Open <ArrowRight /></button> : undefined}>
                  {loading ? <span className="sk" style={{ height: 200 }} /> : totalCodes === 0 ? (
                    <div className="dempty"><QrCode /><p>No codes generated yet</p><span>Mapping progress appears here after your first batch of codes.</span></div>
                  ) : (
                    <div className="v5-mo">
                      <Donut segs={[{ n: totalMapped, c: "#056B69" }, { n: totalUnmapped, c: "#D5DCE8" }]} center={`${pct(totalMapped, totalCodes)}%`} sub="mapped" size={168} stroke={18} label={`${pct(totalMapped, totalCodes)} percent of codes mapped`} />
                      <div className="v5-lg">
                        <div><span><i style={{ background: "#056B69" }} />Mapped</span><b>{nfmt.format(totalMapped)}</b></div>
                        <div><span><i style={{ background: "#D5DCE8" }} />Not mapped yet</span><b>{nfmt.format(totalUnmapped)}</b></div>
                        <div className="tot"><span>Total generated</span><b>{nfmt.format(totalCodes)}</b></div>
                      </div>
                    </div>
                  )}
                </Card>
              )}
            </div>
            {trendGen && (
              <div className="v5-g"><Card title="Codes generated over time" sub="Codes created per day"><LineChart points={trendGen} k="generated" label="codes in this period" unit="codes" /></Card></div>
            )}
          </>
        )}

        {/* factories and printing: shown only when the server sends the data (or ?preview=1 sample). Until then they are in the Coming soon card. */}
        {showProduction && (locRows || batchRows || companyRows) && (
          <>
            <Sec title="Factories and printing" sub="Codes at each location and QR printing by batch." />
            {locRows && (
              <Card title={<>Codes by location {locSample && <Tag need>Sample data</Tag>}</>} sub="Where the codes are right now: factories, warehouses and depots">
                <div className="v5-loc">
                  {locRows.slice((loCur - 1) * LO_PER, loCur * LO_PER).map((l) => {
                    const t = (l.locationType || "").toLowerCase();
                    return (
                      <div className="v5-lcard" key={l.locationName}>
                        <div className="h">
                          <i aria-hidden="true">{t.includes("ware") ? <Warehouse /> : t.includes("factory") || t.includes("plant") ? <Factory /> : <Building />}</i>
                          <div><b title={l.locationName}>{l.locationName}</b><small>{l.locationType || "Location"}</small></div>
                        </div>
                        <div className="nums">
                          <div><small>Codes</small><b>{nfmt.format(l.codes)}</b></div>
                          <div><small>Mapped</small><b>{nfmt.format(l.mapped)}</b></div>
                          <div><small>Not mapped</small><b>{nfmt.format(l.unmapped)}</b></div>
                        </div>
                        <span className="v5-trk"><i style={{ width: `${pct(l.mapped, l.codes)}%` }} /></span>
                        <div className="ft"><span>Mapped share</span><b>{pct(l.mapped, l.codes)}%</b></div>
                      </div>
                    );
                  })}
                </div>
                <Pager page={loCur} pages={loPages} total={locRows.length} noun={locRows.length === 1 ? "location" : "locations"} per={LO_PER} onPage={setLoPage} />
              </Card>
            )}

            {batchRows && (
              <Card className="dprod" title={<>QR printing by batch {batchSample && <Tag need>Sample data</Tag>}</>} sub="For each product batch: codes printed, and how many the machine verified or rejected">
                <MiniTotals items={[
                  { label: "Printed", value: nfmt.format(sum(batchRows, (b) => b.printed)) },
                  { label: "Machine verified", value: nfmt.format(sum(batchRows, (b) => b.machineVerified)), tone: "ok" },
                  { label: "Machine rejected", value: nfmt.format(sum(batchRows, (b) => b.machineRejected)), tone: "bad" },
                  { label: "Reject rate", value: `${(sum(batchRows, (b) => b.printed) > 0 ? (sum(batchRows, (b) => b.machineRejected) / sum(batchRows, (b) => b.printed)) * 100 : 0).toFixed(1)}%` },
                ]} />
                <div className="tw3">
                  <table className="tbl tbl3 dtbl">
                    <colgroup><col style={{ width: "24%" }} /><col style={{ width: "12%" }} /><col style={{ width: "13%" }} /><col style={{ width: "15%" }} /><col style={{ width: "15%" }} /><col style={{ width: "21%" }} /></colgroup>
                    <thead><tr><th>Product</th><th>Batch</th><th className="r">Printed</th><th className="r">Machine verified</th><th className="r">Machine rejected</th><th>Verified, rejected, waiting</th></tr></thead>
                    <tbody>
                      {batchRows.slice((baCur - 1) * BA_PER, baCur * BA_PER).map((b) => (
                        <tr key={b.productName + b.batchNumber}>
                          <td><b className="dcn" title={b.productName}>{b.productName}</b></td>
                          <td className="mono-s">{b.batchNumber}</td>
                          <td className="r dnum">{nfmt.format(b.printed)}</td>
                          <td className="r dnum">{nfmt.format(b.machineVerified)}</td>
                          <td className="r dnum">{b.machineRejected > 0 ? <span className="gchip bd">{nfmt.format(b.machineRejected)}</span> : <span className="muted">0</span>}</td>
                          <td><div className="dbar"><Stack3 a={b.machineVerified} b={b.machineRejected} total={b.printed} /><em>{pct(b.machineVerified, b.printed)}%</em></div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager page={baCur} pages={baPages} total={batchRows.length} noun={batchRows.length === 1 ? "batch" : "batches"} per={BA_PER} onPage={setBaPage} />
              </Card>
            )}

            {companyRows && (
              <Card className="dprod" title={<>Codes by company {companySample && <Tag need>Sample data</Tag>}</>} sub="Generated, verified and rejected codes for each company">
                <MiniTotals items={[
                  { label: "Generated", value: nfmt.format(sum(companyRows, (c) => c.generated)) },
                  { label: "Verified", value: nfmt.format(sum(companyRows, (c) => c.verified)), tone: "ok" },
                  { label: "Rejected", value: nfmt.format(sum(companyRows, (c) => c.rejected)), tone: "bad" },
                  { label: "Verified share", value: `${pct(sum(companyRows, (c) => c.verified), sum(companyRows, (c) => c.generated))}%` },
                ]} />
                <div className="tw3">
                  <table className="tbl tbl3 dtbl">
                    <colgroup><col style={{ width: "30%" }} /><col style={{ width: "14%" }} /><col style={{ width: "14%" }} /><col style={{ width: "13%" }} /><col style={{ width: "29%" }} /></colgroup>
                    <thead><tr><th>Company</th><th className="r">Generated</th><th className="r">Verified</th><th className="r">Rejected</th><th>Verified, rejected, waiting</th></tr></thead>
                    <tbody>
                      {companyRows.slice((coCur - 1) * CO_PER, coCur * CO_PER).map((c) => (
                        <tr key={c.name}>
                          <td><b className="dcn" title={c.name}>{c.name}</b></td>
                          <td className="r dnum">{nfmt.format(c.generated)}</td>
                          <td className="r dnum">{nfmt.format(c.verified)}</td>
                          <td className="r dnum">{c.rejected > 0 ? <span className="gchip bd">{nfmt.format(c.rejected)}</span> : <span className="muted">0</span>}</td>
                          <td><div className="dbar"><Stack3 a={c.verified} b={c.rejected} total={c.generated} /><em>{pct(c.verified, c.generated)}%</em></div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager page={coCur} pages={coPages} total={companyRows.length} noun={companyRows.length === 1 ? "company" : "companies"} per={CO_PER} onPage={setCoPage} />
              </Card>
            )}
          </>
        )}

        {/* ===== customer scans ===== */}
        {showScanMix && (
          <>
            <Sec title="Customer scans" sub="Where and when customers scan your codes. Zoom the map and click a city to filter the page." />
            {scansLoading && !insights ? (
              <div className="v5-g c21"><span className="sk" style={{ height: 460, borderRadius: 18 }} /><span className="sk" style={{ height: 460, borderRadius: 18 }} /></div>
            ) : !showScans || !extras || !insights ? (
              <div className="dcard"><div className="dempty"><ScanLine /><p>{filtersOn ? "No scans match these filters" : "No customer scans yet"}</p><span>{filtersOn ? "Try a wider date range or remove a filter." : "Scans show up here as soon as a customer verifies a product."}</span>{filtersOn && <button type="button" className="btn2" onClick={() => { resetAll(); setBtPage(1); }}><RotateCcw /> Reset filters</button>}</div></div>
            ) : (
              <>
                <div className="v5-g c21 v5-scan">
                  <section className="dcard v5-mapc" aria-label="Scan map">
                    <ScanMap points={mapPoints} selected={city || undefined} onPick={pickCity} />
                    {offMap > 0 && <p className="v5-off"><Info /> {offMap} {offMap === 1 ? "city is" : "cities are"} not on the map yet (not in the map's city list). {offMap === 1 ? "It is" : "They are"} in Scan locations below.</p>}
                  </section>
                  <div className="v5-col">
                    {(() => {
                      const allScans = sum(mapCities, (c) => c.scans);
                      const codes = selStat ? Number(selStat.codesScanned) : insights.codesScanned;
                      const many = selStat ? Number(selStat.repeatedCodes) + Number(selStat.suspiciousCodes) : insights.repeatedCodes + insights.suspiciousCodes;
                      const scans = selStat ? Number(selStat.scans) || 0 : insights.totalScans || scansTotal;
                      const risk = selStat ? cityRisk(selStat) : undefined;
                      return (
                        <Card title={selStat ? titleCase(selStat.city) : "All cities"} sub={selStat ? `${pct(scans, allScans)}% of all scans` : "Pick a city on the map or in the list"}
                          aside={selStat ? <button type="button" className="dlink" onClick={() => pickCity(selStat.city)}>Show all <RotateCcw /></button> : undefined}>
                          {risk != null && <span className={cn("v5-pill", risk === 2 ? "bad" : risk === 1 ? "warn" : "ok")}>{risk === 2 ? "High" : risk === 1 ? "Medium" : "Low"} risk</span>}
                          <div className="v5-cg">
                            <div><small>Scans</small><b>{nfmt.format(scans)}</b></div>
                            <div><small>{selStat ? "Codes scanned" : "Cities"}</small><b>{selStat ? (codes >= 0 ? nfmt.format(codes) : "-") : nfmt.format(mapCities.length)}</b></div>
                            <div><small>Codes scanned 2+ times</small><b>{codes > 0 ? `${pct(many, codes)}%` : "-"}</b></div>
                            <div><small>Scans per code</small><b>{codes > 0 ? (scans / codes).toFixed(1) : "-"}</b></div>
                          </div>
                          {extras.products[0] && <p className="v5-tp">Most scanned product{city ? " here" : ""}: <b>{extras.products[0].name}</b></p>}
                        </Card>
                      );
                    })()}
                    <Card title="Scan quality" sub="How often each scanned code was scanned" aside={<span className="chip-n">{nfmt.format(insights.codesScanned)} codes</span>}>
                      <div className="v5-sq">
                        <Donut segs={[{ n: once, c: "#056B69" }, { n: insights.repeatedCodes, c: "#F59E0B" }, { n: insights.suspiciousCodes, c: "#D92D20" }]}
                          center={`${pct(once, insights.codesScanned)}%`} sub="scanned once" size={124} stroke={15} label="Share of codes by number of scans" />
                        <div className="v5-lg">
                          <div><span><i style={{ background: "#056B69" }} />Scanned once</span><b>{nfmt.format(once)}</b></div>
                          <div><span><i style={{ background: "#F59E0B" }} />2 to 5 times</span><b>{nfmt.format(insights.repeatedCodes)}</b></div>
                          <div><span><i style={{ background: "#D92D20" }} />6 or more</span><b>{nfmt.format(insights.suspiciousCodes)}</b></div>
                        </div>
                      </div>
                      <div className="dmc"><MapPin /><span><b>{nfmt.format(insights.multiCityCodes)}</b> {insights.multiCityCodes === 1 ? "code was" : "codes were"} scanned in more than one city</span>
                        {insights.multiCityCodes > 0 && <button type="button" className="dlink" onClick={() => go("/customer-scan")}>Review <ArrowRight /></button>}</div>
                    </Card>
                  </div>
                </div>

                <div className={cn("v5-g", scanSeries && "c21")}>
                  {scanSeries && (
                    <Card title="Scans over time" sub="Customer scans per day"><LineChart points={scanSeries} k="scans" label="scans in this period" unit="scans" /></Card>
                  )}
                  <Card title="Top cities" sub="Click a city to filter the page" aside={<span className="chip-n">{nfmt.format(mapCities.length)} {mapCities.length === 1 ? "city" : "cities"}</span>}>
                    <div className="v5-rank">
                      {topCities.map((c, i) => (
                        <button type="button" key={c.city} className={cn("v5-rk", cityKey(c.city) === cityKey(city) && "on")} onClick={() => pickCity(c.city)} aria-pressed={cityKey(c.city) === cityKey(city)}>
                          <em>{i + 1}</em>
                          <span className="t"><span title={c.city}>{titleCase(c.city)}</span><span className="v5-trk"><i style={{ width: `${Math.max(3, (Number(c.scans) / topMax) * 100)}%`, background: RISK_C[cityRisk(c) ?? 0] }} /></span></span>
                          <b>{nfmt.format(Number(c.scans))}</b>
                        </button>
                      ))}
                    </div>
                  </Card>
                </div>

                {(extras.heatN > 0 || extras.hot.length > 0) && (
                  <div className={cn("v5-g", extras.heatN > 0 && extras.hot.length > 0 && "c21")}>
                    {extras.heatN > 0 && (
                      <Card title="When customers scan" sub="Scans by weekday and hour. Point at a square to see its count.">
                        <Heat grid={extras.heat} />
                      </Card>
                    )}
                    {extras.hot.length > 0 && (
                      <Card title="Most scanned codes" sub="Codes that customers scanned more than once"
                        aside={<button type="button" className="dlink" onClick={() => go("/customer-scan")}>Customer scan <ArrowRight /></button>}>
                        <ul className="v5-codes">
                          {extras.hot.slice(0, 6).map((h) => (
                            <li key={h.id}>
                              <div>
                                <b className={cn(h.qr && "mono")} title={h.product}>{h.qr ? `Code ${h.qr}` : h.product}</b>
                                <small>{h.qr ? h.product : ""}{h.batch && h.batch !== "N/A" ? `${h.qr ? " · " : ""}Batch ${h.batch}` : ""}{h.cities > 1 ? ` · ${h.cities} cities` : ""}</small>
                              </div>
                              <span className="n">{nfmt.format(h.scans)}<small>scans</small><span className={cn("v5-pill", h.scans > 5 ? "bad" : "warn")}>{h.scans > 5 ? "High" : "Medium"}</span></span>
                            </li>
                          ))}
                        </ul>
                      </Card>
                    )}
                  </div>
                )}

                <div className={cn("v5-g", extras.products.length > 0 && "c11")}>
                  <Card className="drisk" title="Product-wise risk" sub="Codes scanned many times, by product"
                    aside={<span className="chip-n">{nfmt.format(rkRows.length)} {rkRows.length === 1 ? "product" : "products"}</span>}>
                    <div className="tw3">
                      <table className="tbl tbl3 dtbl">
                        <colgroup><col style={{ width: "34%" }} /><col style={{ width: "16%" }} /><col style={{ width: "16%" }} /><col style={{ width: "16%" }} /><col style={{ width: "18%" }} /></colgroup>
                        <thead><tr><th>Product</th><th className="r">Codes</th><th className="r">2 to 5</th><th className="r">6+</th><th className="r">Risk</th></tr></thead>
                        <tbody>
                          {rkRows.slice((rkCur - 1) * RK_PER, rkCur * RK_PER).map((r) => {
                            const lvl = r.suspicious / r.codes >= 0.1 ? "High" : r.suspicious > 0 || r.repeated / r.codes >= 0.25 ? "Medium" : "Low";
                            return (
                              <tr key={r.name}>
                                <td><b className="dcn" title={r.name}>{r.name}</b></td>
                                <td className="r dnum">{nfmt.format(r.codes)}</td>
                                <td className="r dnum">{r.repeated > 0 ? <span className="gchip wa">{nfmt.format(r.repeated)}</span> : <span className="muted">0</span>}</td>
                                <td className="r dnum">{r.suspicious > 0 ? <span className="gchip bd">{nfmt.format(r.suspicious)}</span> : <span className="muted">0</span>}</td>
                                <td className="r"><span className={cn("gchip", lvl === "High" ? "bd" : lvl === "Medium" ? "wa" : "gs")}>{lvl}</span></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <Pager page={rkCur} pages={rkPages} total={rkRows.length} noun={rkRows.length === 1 ? "product" : "products"} per={RK_PER} onPage={setRkPage} />
                  </Card>
                  {extras.products.length > 0 && (
                    <Card title="Top products and batches" sub="By customer scans">
                      <div className="dtop">
                        {extras.products.map((p) => (
                          <div key={"p" + p.name}><span title={p.name}>{p.name}</span><div className="dbar"><span><i style={{ width: `${Math.max(3, (p.n / extras.products[0].n) * 100)}%` }} /></span><em>{nfmt.format(p.n)}</em></div></div>
                        ))}
                      </div>
                      {extras.batches.length > 0 && (
                        <>
                          <p className="dsub">Batches</p>
                          <div className="dtop">
                            {extras.batches.map((b) => (
                              <div key={"b" + b.name}><span title={b.name}>{b.name}</span><div className="dbar"><span><i style={{ width: `${Math.max(3, (b.n / extras.batches[0].n) * 100)}%` }} /></span><em>{nfmt.format(b.n)}</em></div></div>
                            ))}
                          </div>
                        </>
                      )}
                    </Card>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* scan locations table (same as v4) */}
        {has("customer_scan") && (cityStats !== null || scansLoading) && (
          <Card
            className="dloc"
            title="Scan locations"
            sub={cityStats ? `${nfmt.format(cityStats.length)} ${cityStats.length === 1 ? "city" : "cities"} · ${nfmt.format(cityTotal)} scans` : "Where customers scan your products"}
            aside={
              <label className="srch s3 dloc-s">
                <Search />
                <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search city" aria-label="Search city" />
              </label>
            }
          >
            <div className="tw3">
              <table className="tbl tbl3 dtbl">
                <colgroup>
                  {detailed ? (
                    <><col style={{ width: "5%" }} /><col style={{ width: "24%" }} /><col style={{ width: "11%" }} /><col style={{ width: "14%" }} /><col style={{ width: "12%" }} /><col style={{ width: "13%" }} /><col style={{ width: "21%" }} /></>
                  ) : (
                    <><col style={{ width: "6%" }} /><col style={{ width: "34%" }} /><col style={{ width: "20%" }} /><col style={{ width: "40%" }} /></>
                  )}
                </colgroup>
                <thead>
                  <tr>
                    <th>#</th>
                    <SortTh k="city" label="City" />
                    <SortTh k="scans" label="Scans" cls="r" />
                    {detailed && <SortTh k="codesScanned" label="Codes scanned" cls="r" />}
                    {detailed && <SortTh k="repeatedCodes" label="Repeated" cls="r" />}
                    {detailed && <SortTh k="suspiciousCodes" label="Suspicious" cls="r" />}
                    <th>Share of scans</th>
                  </tr>
                </thead>
                <tbody>
                  {scansLoading && !cityStats ? (
                    Array.from({ length: 5 }).map((_, i) => <tr key={i} aria-hidden="true"><td colSpan={detailed ? 7 : 4}><span className="sk" style={{ width: "70%" }} /></td></tr>)
                  ) : !cityStats || cityStats.length === 0 ? (
                    <tr><td colSpan={detailed ? 7 : 4} className="et"><div className="empty"><div className="ei"><MapPin /></div><p>{filtersOn ? "No scans match these filters" : "No customer scans yet"}</p><span>{filtersOn ? "Try a wider date range or remove a filter." : "Cities appear here as customers verify your products."}</span>{filtersOn && <button type="button" className="btn2" onClick={() => { resetAll(); setBtPage(1); }}><RotateCcw /> Reset filters</button>}</div></td></tr>
                  ) : shown.length === 0 ? (
                    <tr><td colSpan={detailed ? 7 : 4} className="et"><div className="empty"><div className="ei g"><Search /></div><p>No city matches your search</p><span>Try a different spelling.</span><button type="button" className="btn2" onClick={() => setSearch("")}><RotateCcw /> Clear search</button></div></td></tr>
                  ) : (
                    pageRows.map((c, i) => (
                      <tr key={c.city + i}>
                        <td className="mono-s">{(safePage - 1) * PER_PAGE + i + 1}</td>
                        <td><b className="dcn" title={c.city}>{titleCase(c.city)}</b></td>
                        <td className="r dnum">{nfmt.format(c.scans)}</td>
                        {detailed && <td className="r dnum">{nfmt.format(c.codesScanned)}</td>}
                        {detailed && <td className="r dnum">{c.repeatedCodes > 0 ? <span className="gchip wa">{nfmt.format(c.repeatedCodes)}</span> : <span className="muted">0</span>}</td>}
                        {detailed && <td className="r dnum">{c.suspiciousCodes > 0 ? <span className="gchip bd">{nfmt.format(c.suspiciousCodes)}</span> : <span className="muted">0</span>}</td>}
                        <td>
                          <div className="dbar"><span><i style={{ width: `${Math.max(2, (c.scans / maxScans) * 100)}%` }} /></span><em>{pct(c.scans, cityTotal)}%</em></div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {shown.length > 0 && (
              <div className="pgr">
                <span>Showing <b>{(safePage - 1) * PER_PAGE + 1}–{Math.min(shown.length, safePage * PER_PAGE)}</b> of <b>{nfmt.format(shown.length)}</b> {shown.length === 1 ? "city" : "cities"}</span>
                {totalPages > 1 && (
                  <div className="pgb">
                    <button type="button" className="pgn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)} title="Previous"><ChevronLeft /></button>
                    {pageList(totalPages, safePage).map((n, i) =>
                      n === "…" ? <span key={`e${i}`} className="pge">…</span> : (
                        <button type="button" key={n} className={cn("pgn", n === safePage && "on")} onClick={() => setPage(n)} aria-current={n === safePage ? "page" : undefined}>{n}</button>
                      ),
                    )}
                    <button type="button" className="pgn" disabled={safePage === totalPages} onClick={() => setPage(safePage + 1)} title="Next"><ChevronRight /></button>
                  </div>
                )}
              </div>
            )}
            {!detailed && cityStats && cityStats.length > 0 && !scansDenied && !scansLoading && (
              <p className="dnote in"><Info /> Repeated and suspicious counts per city appear once scan details are available.</p>
            )}
          </Card>
        )}

        {/* ===== latest activity + platform / shortcuts ===== */}
        {(showRecent || showSide) && (
          <>
            <Sec title={showRecent ? "Latest activity" : isMaster ? "Platform" : "Shortcuts"} sub={showRecent ? "The newest codes, grouped when they were made together." : undefined} />
            <div className={cn("v5-g", showRecent && showSide && "c11")}>
              {showRecent && (
                <Card title="Latest code activity" sub="Newest first" aside={has("generate_codes") ? <button type="button" className="dlink" onClick={() => go("/production/codes")}>All codes <ArrowRight /></button> : undefined}>
                  {loading ? <span className="sk" style={{ height: 150 }} /> : recentGroups.length === 0 ? (
                    <div className="dempty"><QrCode /><p>No codes yet</p><span>Codes you generate will be listed here.</span></div>
                  ) : (
                    <ul className="v5-feed">
                      {recentGroups.map((g) => (
                        <li key={g.key + g.n}>
                          <i aria-hidden="true" className={g.mapped === g.n ? "te" : "nv"}>{g.mapped === g.n ? <Link2 /> : <QrCode />}</i>
                          <div>
                            <p>{nfmt.format(g.n)} {g.level} {g.n === 1 ? "code" : "codes"} for <b>{g.product}</b></p>
                            <small>{g.batch ? `Batch ${g.batch}` : "No batch"}{g.at ? ` · ${new Date(g.at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}</small>
                          </div>
                          {g.mapped === g.n ? <span className="v5-pill ok">Mapped</span> : g.mapped === 0 ? <span className="v5-pill gy">Not mapped</span> : <span className="v5-pill warn">{g.mapped} of {g.n} mapped</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )}
              {showSide && (isMaster ? (
                <Card title="Platform" sub="Companies, people and catalogue on ARIONTRA">
                  <div className="v5-pl">
                    {[
                      { k: "co", label: "Companies", n: summary?.totalCompanies, to: has("companies") ? "/companies" : undefined },
                      { k: "us", label: "Users", n: summary?.totalUsers, to: has("users") ? "/users" : undefined },
                      { k: "lo", label: "Locations", n: summary?.totalLocations, to: has("locations") ? "/locations" : undefined },
                      { k: "pr", label: "Products", n: summary?.totalProducts, to: has("products") ? "/products" : undefined },
                      { k: "ba", label: "Batches", n: summary?.totalBatches, to: has("batches") ? "/production/batches" : undefined },
                      ...(summary?.platform?.newCompanies30d != null ? [{ k: "nw", label: "New companies, last 30 days", n: summary.platform.newCompanies30d, to: undefined }] : []),
                      ...(summary?.platform?.inactiveCompanies != null ? [{ k: "in", label: "Inactive companies", n: summary.platform.inactiveCompanies, to: undefined }] : []),
                      ...(summary?.platform?.companiesWithoutCodes != null ? [{ k: "nc", label: "Companies with no codes yet", n: summary.platform.companiesWithoutCodes, to: undefined }] : []),
                    ].map((x) => x.to
                      ? <button type="button" key={x.k} onClick={() => go(x.to!)}><span>{x.label}</span><b>{nfmt.format(Number(x.n ?? 0))}</b><ChevronRight aria-hidden="true" /></button>
                      : <div key={x.k}><span>{x.label}</span><b>{nfmt.format(Number(x.n ?? 0))}</b></div>)}
                  </div>
                  <div className="dsc">
                    {has("companies") && <button type="button" onClick={() => go("/companies/new")}><Plus /> Add company</button>}
                    {/* v5 QC: "Users" button removed from view, the Users count above now opens the Users page.
                    {has("users") && <button type="button" onClick={() => go("/users")}><UsersIcon /> Users</button>}
                    */}
                  </div>
                </Card>
              ) : (
                <Card title="Shortcuts" sub="Jump to the usual jobs">
                  <div className="dsc big">
                    {shortcuts.map((s) => <button type="button" key={s.k} onClick={() => go(s.to)}>{s.icon} {s.label}</button>)}
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}

        {/* coming soon: features that wait for server data, in one compact card (v5 QC; was several empty "Backend needed" cards) */}
        {soon.length > 0 && (
          <section className="v5-soonc" aria-label="Coming soon">
            <div className="v5-soonc-h"><b>Coming soon</b><span>These appear here once the data is available.</span></div>
            <div className="v5-soonc-g">
              {soon.map((s) => (
                <div key={s.k}><i aria-hidden="true">{s.icon}</i><span><b>{s.label}</b><small>{s.text}</small></span></div>
              ))}
            </div>
          </section>
        )}

        <p className="srcn">
          <Info />
          {refreshMs > 0
            ? refreshMs <= 30000
              ? "Fast refresh is on. It asks the server for fresh numbers every few seconds, so use it only on a screen you are watching."
              : "This page refreshes by itself. It pauses while this tab is in the background."
            : "Numbers update when you open this page or press Refresh. Turn on Auto refresh to keep a screen live."}
        </p>
      </section>
    </div>
  );
}
