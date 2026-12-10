import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { cityKeyForMap, cityLatLng } from "@/components/ari/IndiaMap";

/*
 * Customer scan map for the Dashboard (design v5).
 * Map: Mappls (MapmyIndia) Web SDK, India boundary as the Survey of India draws it (UI-REDESIGN.md section 4).
 * The SDK loads with the key from VITE_MAPPLS_KEY (.env.local, never committed). Without the key the map shows a short note.
 * Cities are placed from the same fixed city list as IndiaMap plus a short list of cities abroad (approximate centres); a city that is in neither is not drawn,
 * it is still in the scan locations table. Pincode-level points need the pincode and its position from the backend (UI-REDESIGN.md section 4).
 * Display only: nothing is sent to our server.
 */
export interface ScanPoint { city: string; scans: number; risk?: 0 | 1 | 2; codes?: number; repeated?: number; suspicious?: number }

const KEY = import.meta.env.VITE_MAPPLS_KEY as string | undefined;
const INDIA_CENTER = { lat: 22.6, lng: 79.6 };
/* [lng, lat] pairs as the Mappls fitBounds call takes them */
const INDIA_BOUNDS: [number, number][] = [[68.5, 7.5], [97.0, 36.5]];

/* Cities outside India that customers often scan from (approximate centres). Indian cities come from IndiaMap's list. */
const ABROAD: Record<string, [number, number]> = {
  "singapore": [1.35, 103.82], "dubai": [25.2, 55.27], "abu dhabi": [24.45, 54.38], "sharjah": [25.35, 55.42], "doha": [25.29, 51.53],
  "muscat": [23.59, 58.41], "riyadh": [24.71, 46.68], "jeddah": [21.49, 39.19], "kuwait": [29.38, 47.99], "kuwait city": [29.38, 47.99],
  "manama": [26.23, 50.59], "kathmandu": [27.72, 85.32], "dhaka": [23.81, 90.41], "colombo": [6.93, 79.86], "male": [4.18, 73.51],
  "thimphu": [27.47, 89.64], "bangkok": [13.76, 100.5], "kuala lumpur": [3.14, 101.69], "hong kong": [22.32, 114.17], "jakarta": [-6.21, 106.85],
  "tokyo": [35.68, 139.69], "london": [51.51, -0.13], "new york": [40.71, -74.01], "toronto": [43.65, -79.38], "sydney": [-33.87, 151.21],
  "melbourne": [-37.81, 144.96], "nairobi": [-1.29, 36.82], "johannesburg": [-26.2, 28.05], "lagos": [6.52, 3.38],
};
const geo = (city: string): { lat: number; lng: number } | null => {
  const ll = cityLatLng(city) ?? ABROAD[cityKeyForMap(city)];
  return ll ? { lat: ll[0], lng: ll[1] } : null;
};
/* true when the city can be drawn on this map (India list or the cities abroad above) */
export const hasScanMapCity = (city: string) => !!geo(city);
const RISK = [{ c: "#056B69", l: "Low" }, { c: "#F59E0B", l: "Medium" }, { c: "#D92D20", l: "High" }] as const;

const fmt = (n: number) => n.toLocaleString("en-IN");

type CityPoint = ScanPoint & { ll: { lat: number; lng: number } };
/* one entry per drawable city (same city written differently is merged), most scans first */
function mergePoints(pts: ScanPoint[]): CityPoint[] {
  const merged = new Map<string, CityPoint>();
  for (const p of pts) {
    const k = cityKeyForMap(p.city);
    const ll = geo(p.city);
    if (!ll) continue;
    const ex = merged.get(k);
    if (ex) {
      ex.scans += p.scans;
      if (p.risk != null) ex.risk = Math.max(ex.risk ?? 0, p.risk) as 0 | 1 | 2;
      if (p.codes != null) ex.codes = (ex.codes ?? 0) + p.codes;
      if (p.repeated != null) ex.repeated = (ex.repeated ?? 0) + p.repeated;
      if (p.suspicious != null) ex.suspicious = (ex.suspicious ?? 0) + p.suspicious;
      continue;
    }
    merged.set(k, { ...p, ll });
  }
  return [...merged.values()].sort((a, b) => b.scans - a.scans);
}

/* Mappls SDK is loaded once per page; the promise is kept so a remount does not add the script again */
let sdk: Promise<any> | null = null;
function loadMappls(): Promise<any> {
  if (sdk) return sdk;
  sdk = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://apis.mappls.com/advancedmaps/api/${KEY}/map_sdk?v=3.0&layer=vector`;
    s.async = true;
    s.onload = () => ((window as any).mappls ? resolve((window as any).mappls) : reject(new Error("Mappls SDK missing")));
    s.onerror = () => { sdk = null; reject(new Error("Mappls SDK failed to load")); };
    document.head.appendChild(s);
  });
  return sdk;
}

export function ScanMap({ points, selected, onPick, className }: { points: ScanPoint[]; selected?: string; onPick?: (city: string) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const mp = useRef<any>(null);
  const circles = useRef<any[]>([]);
  const pick = useRef(onPick);
  pick.current = onPick;
  const data = useRef({ points, selected });
  data.current = { points, selected };
  /* India plus every drawn city; the first draw and the reset button show this area */
  const home = useRef<[number, number][]>(INDIA_BOUNDS);
  const framed = useRef(false);
  const [noMap, setNoMap] = useState(!KEY);

  /* draws the city circles from the latest points (called after the map loads and when the numbers change) */
  const draw = () => {
    const m = map.current, sdkNs = mp.current;
    if (!m || !sdkNs) return;
    circles.current.forEach((c) => sdkNs.remove({ map: m, layer: c }));
    circles.current = [];
    const { points: pts, selected: sel } = data.current;
    const list = mergePoints(pts);
    const lngs = [INDIA_BOUNDS[0][0], INDIA_BOUNDS[1][0], ...list.map((p) => p.ll.lng)];
    const lats = [INDIA_BOUNDS[0][1], INDIA_BOUNDS[1][1], ...list.map((p) => p.ll.lat)];
    home.current = [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
    if (!framed.current) { new sdkNs.fitBounds({ map: m, cType: 0, bounds: home.current, options: { padding: 24, duration: 0 } }); framed.current = true; }
    const max = Math.max(1, ...list.map((c) => c.scans));
    const selKey = sel ? cityKeyForMap(sel) : "";
    list.forEach((p) => {
      const on = cityKeyForMap(p.city) === selKey;
      const c = new sdkNs.Circle({
        map: m, center: p.ll,
        radius: 15000 + Math.sqrt(p.scans / max) * 85000,
        strokeColor: on ? "#071A38" : "#FFFFFF", strokeOpacity: 1, strokeWeight: on ? 3 : 2,
        fillColor: RISK[p.risk ?? 0].c, fillOpacity: selKey && !on ? 0.35 : 0.85,
      });
      c.addListener("click", () => pick.current?.(p.city));
      circles.current.push(c);
    });
  };

  /* create the map once */
  useEffect(() => {
    if (!KEY) return;
    let alive = true;
    loadMappls().then((ns) => {
      if (!alive || !box.current) return;
      mp.current = ns;
      const m = new ns.Map(box.current, { center: INDIA_CENTER, zoom: 4 });
      map.current = m;
      m.addListener("load", () => draw());
    }).catch(() => { if (alive) setNoMap(true); });
    return () => { alive = false; map.current = null; mp.current = null; circles.current = []; framed.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* redraw when the numbers or the picked city change */
  const sig = JSON.stringify(points) + "|" + (selected || "");
  useEffect(() => { draw(); }, [sig]);

  /* picking a city (on the map or in the list) moves to it */
  useEffect(() => {
    const m = map.current;
    const ll = selected ? geo(selected) : null;
    if (m && ll) { m.setCenter(ll); m.setZoom(Math.max(m.getZoom?.() ?? 4, 10)); }
  }, [selected]);

  /* the picked city's numbers (the Leaflet hover card showed the same rows; the Mappls SDK has no circle tooltip) */
  const info = selected ? mergePoints(points).find((p) => cityKeyForMap(p.city) === cityKeyForMap(selected)) : undefined;

  return (
    <div className={cn("smap", className)}>
      {noMap
        ? <div ref={box} className="smap-m smap-off" role="region" aria-label="Map of customer scans by city">Map is not available right now.</div>
        : <div ref={box} className="smap-m" role="region" aria-label="Map of customer scans by city" />}
      <div className="smap-lg" aria-label="Circle colour shows scan risk">
        {RISK.map((r) => <span key={r.l}><i style={{ background: r.c }} />{r.l === "High" ? "High risk" : r.l}</span>)}
      </div>
      {info && (
        <div className="smap-tip smap-info" aria-live="polite">
          <b>{info.city.split(",")[0]}</b>
          <div><span>Scans</span><span>{fmt(info.scans)}</span></div>
          {info.codes != null && info.codes >= 0 && <div><span>Codes scanned</span><span>{fmt(info.codes)}</span></div>}
          {info.codes != null && info.codes > 0 && info.repeated != null && info.suspicious != null && (
            <div><span>Scanned 2+ times</span><span>{Math.round(((info.repeated + info.suspicious) / info.codes) * 100)}%</span></div>
          )}
          {info.risk != null && <div><span>Risk</span><span className={`r${info.risk}`}>{RISK[info.risk].l}</span></div>}
          {onPick && <small>Click the circle again to show all cities</small>}
        </div>
      )}
      <button type="button" className="smap-rs" onClick={() => { const m = map.current; if (m && mp.current) new mp.current.fitBounds({ map: m, cType: 0, bounds: home.current, options: { padding: 24, duration: 800 } }); }} title="Show all cities" aria-label="Show all cities"><RotateCcw /></button>
    </div>
  );
}
