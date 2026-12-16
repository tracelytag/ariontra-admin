/* Kept on purpose (CLAUDE.md: removed UI is kept so it can come back). This is the v4 dashboard layout before the v5 redesign of 2026-12-09. It is not on any route; /dashboard uses pages/dashboard-v4.tsx. */
import { useState, useMemo, useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  RefreshCw, Package, Layers, QrCode, ScanLine, Building2, Search, ChevronLeft, ChevronRight, RotateCcw, MapPin,
  AlertTriangle, CheckCircle2, ArrowRight, ArrowUp, ArrowDown, Info, Plus, Mail, Check, Users as UsersIcon, Clock, Lightbulb, Building,
} from "lucide-react";
import { useGetCurrentUser, useListProducts, useListBatches, useListCompanies } from "@workspace/api-client-react";
import { ComboBox, SelectMenu, DateField, toIso } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { IndiaMap, hasCityOnMap } from "@/components/ari/IndiaMap";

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
interface ScanEvent { city?: string; date?: string }
interface ScanRow { product?: string; batch?: string; count: number; codeId?: number; events?: ScanEvent[]; city?: string; scanDate?: string }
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
interface HotCode { id: number; product: string; batch: string; scans: number; cities: number }
interface Extras { series: TrendPoint[]; cities: { name: string; n: number }[]; products: { name: string; n: number }[]; batches: { name: string; n: number }[]; risk: RiskRow[]; hot: HotCode[] }
function computeExtras(rows: ScanRow[], f: Filters): Extras {
  const day = new Map<string, number>(), cit = new Map<string, number>(), prd = new Map<string, number>(), bat = new Map<string, number>();
  const rk = new Map<string, RiskRow>();
  const hot: HotCode[] = [];
  const dateOn = !!(f.from || f.to);
  let maxIso = "";
  rows.forEach((r, idx) => {
    if (f.productName && r.product !== f.productName) return;
    if (f.batchNumber && r.batch !== f.batchNumber) return;
    const all: ScanEvent[] = r.events && r.events.length > 0 ? r.events : [{ city: r.city, date: r.scanDate }];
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
    if (count > 1) hot.push({ id: r.codeId ?? -idx - 1, product: pn, batch: r.batch || "", scans: count, cities: cs.size });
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
  return { series, cities: top(cit, 10), products: top(prd, 6), batches: top(bat, 6), risk, hot: hot.slice(0, 20) };
}

/* ---------- small pieces ---------- */
function Card({ title, sub, aside, children, className }: { title: string; sub?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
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
    if (worst) parts.push(`Most suspicious scans: ${titleCase(worst.city)}.`);
    const topC = [...(cityStats || [])].sort((a, b) => b.scans - a.scans)[0];
    if (topC) parts.push(`Most scans: ${titleCase(topC.city)} (${nfmt.format(topC.scans)}).`);
    if (insights.multiCityCodes > 0) parts.push(`${nfmt.format(insights.multiCityCodes)} ${insights.multiCityCodes === 1 ? "code was" : "codes were"} scanned in more than one city.`);
    return parts.join(" ");
  })();
  const CO_PER = 6, BA_PER = 6;
  const coPages = Math.max(1, Math.ceil((companyRows?.length || 0) / CO_PER)), coCur = Math.min(coPage, coPages);
  const baPages = Math.max(1, Math.ceil((batchRows?.length || 0) / BA_PER)), baCur = Math.min(baPage, baPages);
  const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((t, x) => t + f(x), 0);
  const unmapped = cityStats ? cityStats.filter((c) => !hasCityOnMap(c.city)).length : 0;

  const SortTh = ({ k, label, cls }: { k: typeof sortKey; label: string; cls?: string }) => (
    <th className={cn(cls, sortKey === k && "sorted")} aria-sort={sortKey === k ? (sortDir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => toggleSort(k)}>{label}{sortKey === k && (sortDir === 1 ? <ArrowUp /> : <ArrowDown />)}</button>
    </th>
  );

  return (
    <div className="ari-pg v4 sheet-sc dsh">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">{ROLE_NAME[role] || "Dashboard"}{user?.companyName ? ` · ${user.companyName}` : isMaster ? " · All companies" : ""}</span>
              <h1>{greet}{user?.username ? `, ${user.username}` : ""}</h1>
              <p>{isMaster ? "Codes, scans and companies across the platform." : "Your codes and what customers are scanning."}</p>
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

          <section className="kpis" aria-label="Overview" style={{ gridTemplateColumns: `repeat(${Math.min(5, kpis.length)},minmax(0,1fr))`, maxWidth: kpis.length < 4 ? kpis.length * 320 : undefined }}>
            {kpis.map((k) => (
              <div className={cn("kpi", k.to && "lk")} key={k.label} onClick={k.to ? () => go(k.to!) : undefined} role={k.to ? "link" : undefined} tabIndex={k.to ? 0 : undefined}
                onKeyDown={k.to ? (e) => { if (e.key === "Enter") go(k.to!); } : undefined}>
                <i className="ki" aria-hidden="true">{k.icon}</i>
                <span>{k.label}</span>
                {loading || (k.label === "Customer scans" && scansLoading && !summary) ? <span className="sk" style={{ width: 56, height: 22 }} /> : <b>{nfmt.format(k.value)}</b>}
                <small title={k.note}>{loading ? " " : k.note}</small>
                {!loading && k.spark && <Spark values={k.spark} />}
              </div>
            ))}
          </section>
          {insightText && (
            <p className="dins"><Lightbulb aria-hidden="true" /><span><b>Insight</b> {insightText}</span></p>
          )}
        </div>
      </header>

      <section className="body ent">
        {summaryQ.isError && !summary && (
          <div className="dbanner bad" role="alert"><AlertTriangle /> The dashboard could not be loaded. <button type="button" onClick={refreshNow}>Try again</button></div>
        )}

        {/* filters */}
        <div className="tb dfl">
          <div className="tbp dd"><SelectMenu options={PRESETS} value={preset} onChange={(v) => { setPreset(v as Preset); setPage(1); }} placeholder="Date" ariaLabel="Date range" /></div>
          {preset === "custom" && (
            <>
              <div className="dpk"><DateField value={cFrom} onChange={setCFrom} ariaLabel="From date" /></div>
              <span className="dto">to</span>
              <div className="dpk"><DateField value={cTo} onChange={setCTo} ariaLabel="To date" /></div>
            </>
          )}
          {has("products") && productOptions.length > 0 && (
            <div className="tbp dd">
              <ComboBox ariaLabel="Product" options={productOptions} value={productId} onChange={(v) => { setProductId(v); setBatchId(""); }} placeholder="All products" searchPlaceholder="Search product..." countNoun="products" countNounOne="product" emptyText="No products found" />
            </div>
          )}
          {has("batches") && batchOptions.length > 0 && (
            <div className="tbp dd">
              <ComboBox ariaLabel="Batch" options={batchOptions} value={batchId} onChange={setBatchId} placeholder="All batches" searchPlaceholder="Search batch..." countNoun="batches" countNounOne="batch" emptyText="No batches found" />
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
          <button type="button" className="btn2" onClick={resetAll} disabled={!filtersOn} title="Reset filters"><RotateCcw /> Reset</button>
        </div>
        {totalsNote && (
          <p className="dnote"><Info /> Scan numbers follow your filters. Totals at the top (products, batches, codes) still show everything until the server supports these filters.</p>
        )}

        {/* needs attention */}
        {has("customer_scan") || has("batches") || isSuper ? (
          <section className="datt" aria-label="Needs attention">
            <div className="datt-h"><h3>Needs attention</h3>{attentionReady && attention.length > 0 && <span className="chip-n">{attention.length}</span>}</div>
            {!attentionReady ? (
              <div className="datt-g">{[0, 1, 2].map((i) => <span key={i} className="sk" style={{ height: 62, borderRadius: 12 }} />)}</div>
            ) : attention.length === 0 ? (
              <div className="dclear"><CheckCircle2 /><div><b>All clear</b><span>{insights && insights.codesScanned === 0 ? "No scans to review yet." : "No repeated or suspicious scans, and no expiring batches."}</span></div></div>
            ) : (
              <div className="datt-g">
                {attention.map((a) => (
                  <button type="button" key={a.k} className={cn("dat", a.tone)} onClick={() => go(a.to)}>
                    <i aria-hidden="true">{a.icon}</i>
                    <span>{a.n != null && <b>{nfmt.format(a.n)}</b>} {a.text}</span>
                    <ArrowRight aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {/* onboarding */}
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

        {/* row: mapping + scan mix / trend */}
        {topCount > 0 && <div className={cn("dgrid", topCount === 2 && "two")}>
          {showMapping && (
            <Card title="Code mapping" sub="How many generated codes are linked to a product pack" aside={has("mapping_code") ? <button type="button" className="dlink" onClick={() => go("/mapping-code")}>Open <ArrowRight /></button> : undefined}>
              {loading ? <span className="sk" style={{ height: 150 }} /> : (summary?.totalCodes ?? 0) === 0 ? (
                <div className="dempty"><QrCode /><p>No codes generated yet</p><span>Mapping progress appears here after your first batch of codes.</span></div>
              ) : (
                <div className="dprog">
                  <Ring value={summary?.totalMapped ?? 0} total={summary?.totalCodes ?? 0} />
                  <div className="dleg">
                    <div><span><i style={{ background: "#056B69" }} />Mapped</span><b>{nfmt.format(summary?.totalMapped ?? 0)}</b></div>
                    <div><span><i style={{ background: "#D5DCE8" }} />Not mapped yet</span><b>{nfmt.format(summary?.totalUnmapped ?? 0)}</b></div>
                    <div className="tot"><span>Total generated</span><b>{nfmt.format(summary?.totalCodes ?? 0)}</b></div>
                  </div>
                </div>
              )}
            </Card>
          )}

          {showScanMix && (
            <Card title="How scanned codes look" sub="Each code is counted once, by how many times customers scanned it"
              aside={insights ? <span className="chip-n">{nfmt.format(insights.codesScanned)} codes</span> : undefined}>
              {scansLoading && !insights ? <span className="sk" style={{ height: 150 }} /> : !insights || insights.codesScanned === 0 ? (
                <div className="dempty"><ScanLine /><p>{filtersOn ? "No scans match these filters" : "No customer scans yet"}</p><span>{filtersOn ? "Try a wider date range or remove a filter." : "Scans show up here as soon as a customer verifies a product."}</span></div>
              ) : (() => {
                const once = Math.max(0, insights.codesScanned - insights.repeatedCodes - insights.suspiciousCodes);
                const seg = [
                  { k: "once", label: "Scanned once", n: once, c: "#056B69", hint: "Normal" },
                  { k: "rep", label: "Scanned 2 to 5 times", n: insights.repeatedCodes, c: "#E0A93B", hint: "Worth a look" },
                  { k: "sus", label: "Scanned 6+ times", n: insights.suspiciousCodes, c: "#C2410C", hint: "Suspicious" },
                ];
                return (
                  <div className="dmix">
                    <div className="dstack" role="img" aria-label="Share of codes by number of scans">
                      {seg.filter((s) => s.n > 0).map((s) => <i key={s.k} style={{ width: `${(s.n / insights.codesScanned) * 100}%`, background: s.c }} />)}
                    </div>
                    <div className="drows">
                      {seg.map((s) => (
                        <div key={s.k}><span><i style={{ background: s.c }} />{s.label}<em>{s.hint}</em></span><b>{nfmt.format(s.n)}</b><small>{pct(s.n, insights.codesScanned)}%</small></div>
                      ))}
                    </div>
                    <div className="dmc"><MapPin /><span><b>{nfmt.format(insights.multiCityCodes)}</b> {insights.multiCityCodes === 1 ? "code was" : "codes were"} scanned in more than one city</span>
                      {insights.multiCityCodes > 0 && <button type="button" className="dlink" onClick={() => go("/customer-scan")}>Review <ArrowRight /></button>}</div>
                  </div>
                );
              })()}
            </Card>
          )}
        </div>}

        {/* scans over time + top cities / products (counted in the browser from real scans) */}
        {showScanMix && !scansLoading && extras && insights && insights.codesScanned > 0 && (
          <>
            {!trendScans && extras.series.length > 1 && (
              <div className="dgrid"><Card title="Scans over time" sub="Customer scans per day"><Trend points={extras.series} k="scans" label="scans in this period" /></Card></div>
            )}
            <div className={cn("dgrid", extras.products.length > 0 && "two")}>
              <Card title="Scan map" sub="Bigger circle, more scans. Click a city to filter">
                <div className="dmap">
                  <IndiaMap points={(cityStats || []).map((c) => ({ city: c.city, scans: c.scans, risk: cityRisk(c) }))} onPick={(c) => { setCity(c); setPage(1); }} />
                  <div className="dmap-r">
                    {detailed && (
                      <p className="dleg2" aria-label="Circle colour shows scan risk">
                        <span><i className="lo" />Low</span><span><i className="md" />Medium</span><span><i className="hi" />High</span>
                        <em>Colour = how many codes in the city were scanned many times</em>
                      </p>
                    )}
                  <ol className="dmap-l">
                    {extras.cities.slice(0, 6).map((c, i) => (
                      <li key={c.name}><em>{i + 1}</em><span title={c.name}>{titleCase(c.name)}</span><b>{nfmt.format(c.n)}</b></li>
                    ))}
                    {unmapped > 0 && <li className="note">{unmapped} {unmapped === 1 ? "city is" : "cities are"} not on the map. See the table below.</li>}
                  </ol>
                  </div>
                </div>
              </Card>
              {/* Top cities treemap, replaced by the Scan map above (kept so it can come back)
              <Card title="Top cities" sub="Bigger box, more scans">
                <div className="dtree">
                  {extras.cities.map((c, i) => (
                    <button type="button" key={c.name} className={cn("dtl", i === 0 && "first")} style={{ flexGrow: Math.max(1, c.n), flexBasis: `${Math.max(16, Math.round((c.n / extras.cities[0].n) * 44))}%` }} onClick={() => { setCity(c.name); setPage(1); }} title={`Show only ${titleCase(c.name)}`}>
                      <b>{titleCase(c.name)}</b><span>{nfmt.format(c.n)} scans</span>
                    </button>
                  ))}
                </div>
              </Card>
              */}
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

        {/* product-wise risk and most scanned codes (counted in the browser from real scans) */}
        {showScanMix && !scansLoading && extras && insights && insights.codesScanned > 0 && (
          <div className={cn("dgrid", extras.hot.length > 0 && "two")}>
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
            {extras.hot.length > 0 && (
              <Card title="Most scanned codes" sub="Codes that customers scanned more than once"
                aside={<button type="button" className="dlink" onClick={() => go("/customer-scan")}>Customer scan <ArrowRight /></button>}>
                <ul className="dact">
                  {extras.hot.slice(0, 6).map((h) => (
                    <li key={h.id}>
                      <i aria-hidden="true" className={h.scans > 5 ? "bad" : "warn"}><AlertTriangle /></i>
                      <div><b title={h.product}>{h.product}</b><span>{h.batch ? `Batch ${h.batch} · ` : ""}{nfmt.format(h.scans)} scans{h.cities > 1 ? ` in ${h.cities} cities` : ""}</span></div>
                      <div className="r"><span className={cn("gchip", h.scans > 5 ? "bd" : "wa")}>{h.scans > 5 ? "High" : "Medium"}</span></div>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}

        {/* codes by location (needs locationStats from the backend; sample only in ?preview=1) */}
        {locRows && (
          <Card className="dprod" title="Codes by location" sub="Where the codes are right now: factories, warehouses and depots"
            aside={locSample ? <span className="chip-n smp">Sample data</span> : undefined}>
            <MiniTotals items={[
              { label: "Locations", value: nfmt.format(locRows.length) },
              { label: "Codes", value: nfmt.format(sum(locRows, (l) => l.codes)) },
              { label: "Mapped", value: nfmt.format(sum(locRows, (l) => l.mapped)), tone: "ok" },
              { label: "Not mapped yet", value: nfmt.format(sum(locRows, (l) => l.unmapped)) },
            ]} />
            <div className="tw3">
              <table className="tbl tbl3 dtbl">
                <colgroup><col style={{ width: "34%" }} /><col style={{ width: "14%" }} /><col style={{ width: "13%" }} /><col style={{ width: "13%" }} /><col style={{ width: "26%" }} /></colgroup>
                <thead><tr><th>Location</th><th>Type</th><th className="r">Codes</th><th className="r">Not mapped</th><th>Mapped share</th></tr></thead>
                <tbody>
                  {locRows.slice((loCur - 1) * LO_PER, loCur * LO_PER).map((l) => (
                    <tr key={l.locationName}>
                      <td><b className="dcn" title={l.locationName}><Building className="dloci" />{l.locationName}</b></td>
                      <td>{l.locationType ? <span className="gchip no">{l.locationType}</span> : <span className="muted">-</span>}</td>
                      <td className="r dnum">{nfmt.format(l.codes)}</td>
                      <td className="r dnum">{nfmt.format(l.unmapped)}</td>
                      <td><div className="dbar"><Stack3 a={l.mapped} b={0} total={l.codes} /><em>{pct(l.mapped, l.codes)}%</em></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={loCur} pages={loPages} total={locRows.length} noun={locRows.length === 1 ? "location" : "locations"} per={LO_PER} onPage={setLoPage} />
          </Card>
        )}

        {/* production: codes by company (Master) and printing / machine checks by batch. Real data when the server sends it. */}
        {companyRows && (
          <Card className="dprod" title="Codes by company" sub="Generated, verified and rejected codes for each company"
            aside={companySample ? <span className="chip-n smp">Sample data</span> : undefined}>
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

        {batchRows && (
          <Card className="dprod" title="Batches: printed and machine checks" sub="For each product batch: codes printed, and how many the machine verified or rejected"
            aside={batchSample ? <span className="chip-n smp">Sample data</span> : undefined}>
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

        {/* scan locations */}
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
                    <tr><td colSpan={detailed ? 7 : 4} className="et"><div className="empty"><div className="ei"><MapPin /></div><p>{filtersOn ? "No scans match these filters" : "No customer scans yet"}</p><span>{filtersOn ? "Try a wider date range or remove a filter." : "Cities appear here as customers verify your products."}</span>{filtersOn && <button type="button" className="btn2" onClick={resetAll}><RotateCcw /> Reset filters</button>}</div></td></tr>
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

        {/* trends (only when the server sends them) */}
        {(trendScans || trendGen) && (
          <div className={cn("dgrid", trendScans && trendGen && "two")}>
            {trendScans && <Card title="Scans over time" sub="Customer scans per day"><Trend points={trendScans} k="scans" label="scans in this period" /></Card>}
            {trendGen && <Card title="Codes generated over time" sub="Codes created per day"><Trend points={trendGen} k="generated" label="codes in this period" /></Card>}
          </div>
        )}

        {/* bottom row */}
        {bottomCount > 0 && <div className={cn("dgrid", bottomCount === 2 && "two")}>
          {showRecent && (
            <Card title="Latest code activity" sub="The newest codes created" aside={has("generate_codes") ? <button type="button" className="dlink" onClick={() => go("/production/codes")}>All codes <ArrowRight /></button> : undefined}>
              {loading ? <span className="sk" style={{ height: 150 }} /> : recent.length === 0 ? (
                <div className="dempty"><QrCode /><p>No codes yet</p><span>Codes you generate will be listed here.</span></div>
              ) : (
                <ul className="dact">
                  {recent.map((c) => (
                    <li key={c.id}>
                      <i aria-hidden="true"><QrCode /></i>
                      <div><b title={c.productName}>{c.productName}</b><span>{c.batchNumber ? `Batch ${c.batchNumber}` : "No batch"} · {String(c.level || "unit").toUpperCase()}</span></div>
                      <div className="r">{c.mapped ? <span className="gchip gs">Mapped</span> : <span className="gchip no">Not mapped</span>}<span>{c.createdAt ? new Date(c.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</span></div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {isMaster ? (
            <Card title="Platform" sub="Companies and people on ARIONTRA">
              <div className="dplat">
                <div><span>Companies</span><b>{nfmt.format(summary?.totalCompanies ?? 0)}</b></div>
                <div><span>Users</span><b>{nfmt.format(summary?.totalUsers ?? 0)}</b></div>
                <div><span>Locations</span><b>{nfmt.format(summary?.totalLocations ?? 0)}</b></div>
                {summary?.platform?.newCompanies30d != null && <div><span>New companies, last 30 days</span><b>{nfmt.format(summary.platform.newCompanies30d)}</b></div>}
                {summary?.platform?.inactiveCompanies != null && <div><span>Inactive companies</span><b>{nfmt.format(summary.platform.inactiveCompanies)}</b></div>}
                {summary?.platform?.companiesWithoutCodes != null && <div><span>Companies with no codes yet</span><b>{nfmt.format(summary.platform.companiesWithoutCodes)}</b></div>}
              </div>
              <div className="dsc">
                {has("companies") && <button type="button" onClick={() => go("/companies/new")}><Plus /> Add company</button>}
                {has("users") && <button type="button" onClick={() => go("/users")}><UsersIcon /> Users</button>}
              </div>
            </Card>
          ) : shortcuts.length > 0 ? (
            <Card title="Shortcuts" sub="Jump to the usual jobs">
              <div className="dsc big">
                {shortcuts.map((s) => <button type="button" key={s.k} onClick={() => go(s.to)}>{s.icon} {s.label}</button>)}
              </div>
            </Card>
          ) : null}
        </div>}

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
