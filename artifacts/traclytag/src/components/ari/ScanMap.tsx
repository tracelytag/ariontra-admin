import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { cityKeyForMap, cityLatLng } from "@/components/ari/IndiaMap";

/*
 * Customer scan map for the Dashboard (design v5, owner chose Leaflet + free map on 2026-12-09).
 * Leaflet draws a real street map (OpenStreetMap tiles, free, no API key) that zooms like Google Maps.
 * Cities are placed from the same fixed city list as IndiaMap plus a short list of cities abroad (approximate centres); a city that is in neither is not drawn,
 * it is still in the scan locations table. Pincode-level points need the pincode and its position from the backend (UI-REDESIGN.md section 4).
 * Display only: nothing is sent to our server. The map tiles are loaded from CARTO's servers.
 */
export interface ScanPoint { city: string; scans: number; risk?: 0 | 1 | 2; codes?: number; repeated?: number; suspicious?: number }

/* v5 QC (2026-12-10): CARTO tiles showed an "API key required" watermark, so the standard OpenStreetMap tiles are used
 * (free, no key, attribution required, light use only). Still to change before going live: India boundary, UI-REDESIGN.md section 4. */
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
// const TILES = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"; // CARTO, before the QC fix
const INDIA: [[number, number], [number, number]] = [[7.5, 68.5], [36.5, 97.0]];

/* Cities outside India that customers often scan from (approximate centres). Indian cities come from IndiaMap's list. */
const ABROAD: Record<string, [number, number]> = {
  "singapore": [1.35, 103.82], "dubai": [25.2, 55.27], "abu dhabi": [24.45, 54.38], "sharjah": [25.35, 55.42], "doha": [25.29, 51.53],
  "muscat": [23.59, 58.41], "riyadh": [24.71, 46.68], "jeddah": [21.49, 39.19], "kuwait": [29.38, 47.99], "kuwait city": [29.38, 47.99],
  "manama": [26.23, 50.59], "kathmandu": [27.72, 85.32], "dhaka": [23.81, 90.41], "colombo": [6.93, 79.86], "male": [4.18, 73.51],
  "thimphu": [27.47, 89.64], "bangkok": [13.76, 100.5], "kuala lumpur": [3.14, 101.69], "hong kong": [22.32, 114.17], "jakarta": [-6.21, 106.85],
  "tokyo": [35.68, 139.69], "london": [51.51, -0.13], "new york": [40.71, -74.01], "toronto": [43.65, -79.38], "sydney": [-33.87, 151.21],
  "melbourne": [-37.81, 144.96], "nairobi": [-1.29, 36.82], "johannesburg": [-26.2, 28.05], "lagos": [6.52, 3.38],
};
const geo = (city: string): [number, number] | null => cityLatLng(city) ?? ABROAD[cityKeyForMap(city)] ?? null;
/* true when the city can be drawn on this map (India list or the cities abroad above) */
export const hasScanMapCity = (city: string) => !!geo(city);
const RISK = [{ c: "#056B69", l: "Low" }, { c: "#F59E0B", l: "Medium" }, { c: "#D92D20", l: "High" }] as const;

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
const fmt = (n: number) => n.toLocaleString("en-IN");

function tipHtml(p: ScanPoint, on: boolean, canPick: boolean): string {
  const rows = [`<div><span>Scans</span><span>${fmt(p.scans)}</span></div>`];
  if (p.codes != null && p.codes >= 0) rows.push(`<div><span>Codes scanned</span><span>${fmt(p.codes)}</span></div>`);
  if (p.codes != null && p.codes > 0 && p.repeated != null && p.suspicious != null) {
    rows.push(`<div><span>Scanned 2+ times</span><span>${Math.round(((p.repeated + p.suspicious) / p.codes) * 100)}%</span></div>`);
  }
  if (p.risk != null) rows.push(`<div><span>Risk</span><span class="r${p.risk}">${RISK[p.risk].l}</span></div>`);
  const hint = canPick ? `<small>${on ? "Click to show all cities" : "Click to filter by this city"}</small>` : "";
  return `<b>${esc(p.city.split(",")[0])}</b>${rows.join("")}${hint}`;
}

export function ScanMap({ points, selected, onPick, className }: { points: ScanPoint[]; selected?: string; onPick?: (city: string) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  /* India plus every drawn city; the first draw and the reset button show this area */
  const home = useRef<L.LatLngBounds>(L.latLngBounds(INDIA));
  const framed = useRef(false);

  /* create the map once */
  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { zoomControl: false, minZoom: 3, maxZoom: 18, zoomSnap: 0.5, wheelPxPerZoomLevel: 90 });
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTR }).addTo(m);
    L.control.zoom({ position: "topright" }).addTo(m);
    m.attributionControl.setPrefix(false);
    m.fitBounds(INDIA);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; layer.current = null; framed.current = false; };
  }, []);

  /* draw the city circles (redrawn only when the numbers or the picked city change) */
  const sig = JSON.stringify(points) + "|" + (selected || "");
  useEffect(() => {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const merged = new Map<string, ScanPoint & { ll: [number, number] }>();
    for (const p of points) {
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
    const list = [...merged.values()].sort((a, b) => b.scans - a.scans);
    const area = L.latLngBounds(INDIA);
    list.forEach((p) => area.extend(p.ll));
    home.current = area;
    if (!framed.current) { m.fitBounds(area, { padding: [24, 24] }); framed.current = true; }
    const max = Math.max(1, ...list.map((c) => c.scans));
    const selKey = selected ? cityKeyForMap(selected) : "";
    list.forEach((p, i) => {
      const key = cityKeyForMap(p.city);
      const on = key === selKey;
      const radius = 6 + Math.sqrt(p.scans / max) * 18;
      const mk = L.circleMarker(p.ll, {
        radius, color: on ? "#071A38" : "#FFFFFF", weight: on ? 3 : 2,
        fillColor: RISK[p.risk ?? 0].c, fillOpacity: selKey && !on ? 0.35 : 0.85, bubblingMouseEvents: false,
      });
      mk.bindTooltip(tipHtml(p, on, !!pick.current), { direction: "top", offset: [0, -radius], className: "smap-tip", opacity: 1 });
      mk.on("click", () => pick.current?.(p.city));
      g.addLayer(mk);
      if (i < 6 || on) {
        g.addLayer(L.marker(p.ll, {
          interactive: false, keyboard: false,
          icon: L.divIcon({ className: "smap-lbl", html: `<span>${esc(p.city.split(",")[0])}</span>`, iconSize: [0, 0], iconAnchor: [-radius - 5, 9] }),
        }));
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  /* picking a city (on the map or in the list) flies to it */
  useEffect(() => {
    const m = map.current;
    const ll = selected ? geo(selected) : null;
    if (m && ll) m.flyTo(ll, Math.max(m.getZoom(), 10), { duration: 0.8 });
  }, [selected]);

  return (
    <div className={cn("smap", className)}>
      <div ref={box} className="smap-m" role="region" aria-label="Map of customer scans by city" />
      <div className="smap-lg" aria-label="Circle colour shows scan risk">
        {RISK.map((r) => <span key={r.l}><i style={{ background: r.c }} />{r.l === "High" ? "High risk" : r.l}</span>)}
      </div>
      <button type="button" className="smap-rs" onClick={() => map.current?.flyToBounds(home.current, { duration: 0.8, padding: [24, 24] })} title="Show all cities" aria-label="Show all cities"><RotateCcw /></button>
    </div>
  );
}
