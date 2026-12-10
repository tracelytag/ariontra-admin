import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { cityKeyForMap, cityLatLng } from "@/components/ari/IndiaMap";

/*
 * Customer scan map for the Dashboard (design v5, owner chose Leaflet + free map on 2026-12-09).
 * Leaflet draws a real street map (CARTO "Voyager" tiles on OpenStreetMap data, free, no API key) that zooms like Google Maps.
 * Cities are placed from the same fixed city list as IndiaMap (approximate centres); a city that is not in the list is not drawn,
 * it is still in the scan locations table. Pincode-level points need the pincode and its position from the backend (UI-REDESIGN.md section 4).
 * Display only: nothing is sent to our server. The map tiles are loaded from CARTO's servers.
 */
export interface ScanPoint { city: string; scans: number; risk?: 0 | 1 | 2; codes?: number; repeated?: number; suspicious?: number }

const TILES = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>';
const INDIA: L.LatLngBoundsExpression = [[7.5, 68.5], [36.5, 97.0]];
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

  /* create the map once */
  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { zoomControl: false, minZoom: 3, maxZoom: 18, zoomSnap: 0.5, wheelPxPerZoomLevel: 90 });
    L.tileLayer(TILES, { subdomains: "abcd", maxZoom: 19, attribution: ATTR }).addTo(m);
    L.control.zoom({ position: "topright" }).addTo(m);
    m.attributionControl.setPrefix(false);
    m.fitBounds(INDIA);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; layer.current = null; };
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
      const ll = cityLatLng(p.city);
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
    const ll = selected ? cityLatLng(selected) : null;
    if (m && ll) m.flyTo(ll, Math.max(m.getZoom(), 10), { duration: 0.8 });
  }, [selected]);

  return (
    <div className={cn("smap", className)}>
      <div ref={box} className="smap-m" role="region" aria-label="Map of customer scans by city" />
      <div className="smap-lg" aria-label="Circle colour shows scan risk">
        {RISK.map((r) => <span key={r.l}><i style={{ background: r.c }} />{r.l === "High" ? "High risk" : r.l}</span>)}
      </div>
      <button type="button" className="smap-rs" onClick={() => map.current?.flyToBounds(INDIA, { duration: 0.8 })} title="Show all of India" aria-label="Show all of India"><RotateCcw /></button>
    </div>
  );
}
