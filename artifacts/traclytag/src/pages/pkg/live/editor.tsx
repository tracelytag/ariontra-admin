/**
 * Packages (live): package cards + limits steppers + module toggles, shared by
 * Review request, Package & limits and Edit package. Local draft only: nothing is saved in Phase 2b.
 */
import { useMemo, useState } from "react";
import type { LimitKey, Template } from "./api";
import { num } from "./fmt";
import { I, toast } from "./ui";

export const LIMIT_KEYS: LimitKey[] = ["products", "skus", "users", "plants"];
export const LIMIT_LABEL: Record<LimitKey, [string, string]> = { products: ["product", "Products"], skus: ["SKU", "SKUs"], users: ["user", "Users"], plants: ["plant", "Plants"] };

/** Module list in screen order, with the descriptions from the approved screens. */
export const MODULES: { key: string; name: string; group: string; needs?: string[]; desc: string }[] = [
  { key: "duplicate_detection", name: "Duplicate detection", group: "Verification", desc: "Flags a code that was scanned before. Shows 'Scanned before' on the scan page and the Repeated count in Customer scan." },
  { key: "suspicious_flags", name: "Suspicious-scan flags", group: "Verification", desc: "Alerts on unusual scanning, e.g. one code scanned many times or in many cities." },
  { key: "scan_map", name: "Counterfeit cluster map", group: "Verification", desc: "Map of where suspected fakes are being scanned." },
  { key: "hindi_scan_page", name: "Hindi and English scan page", group: "Verification", desc: "Consumer scan page and leaflet in Hindi and English. Off = English only." },
  { key: "sms_verification", name: "SMS verification", group: "Verification", desc: "Customers verify by SMS where mobile data is weak." },
  { key: "aggregation", name: "Aggregation", group: "Traceability", desc: "Links unit → carton → pallet with SSCC. Off hides Mapping code, Summary, SSCC level, pallet, shipper reports, aggregation station and the mobile app." },
  { key: "track_trace", name: "Track & trace", group: "Traceability", needs: ["aggregation"], desc: "Movement history of every code and batch." },
  { key: "warranty", name: "Warranty", group: "Warranty", desc: "Warranty starts per unit, warranty period per product, expiry tracking, records." },
  { key: "warranty_registration", name: "Consumer warranty registration", group: "Warranty", needs: ["warranty"], desc: "Customers register their warranty by scanning." },
  { key: "loyalty", name: "Loyalty and rewards", group: "Consumer engagement", desc: "Points or cashback for every genuine scan." },
  { key: "feedback_surveys", name: "Feedback and surveys", group: "Consumer engagement", desc: "Ask customers questions right after the scan." },
  { key: "queries_campaigns", name: "Queries and campaigns", group: "Consumer engagement", desc: "Answer customer questions and run campaigns from the scan page." },
  { key: "customer_data", name: "Customer data platform", group: "Consumer engagement", desc: "Customer data from every scan in one place." },
  { key: "marketing_automation", name: "Marketing automation", group: "Consumer engagement", needs: ["queries_campaigns", "customer_data"], desc: "Automatic follow-ups to people who scan." },
  { key: "standard_analytics", name: "Standard analytics", group: "Analytics and platform", desc: "Trends by product, batch and time." },
  { key: "advanced_analytics", name: "Advanced analytics", group: "Analytics and platform", needs: ["standard_analytics"], desc: "Deeper analysis across plants and products." },
  { key: "oee_analytics", name: "OEE analytics", group: "Analytics and platform", desc: "Output, rejects and changeovers by shift, from station data." },
  { key: "custom_reports", name: "Custom reports", group: "Analytics and platform", desc: "Reports built for this company." },
  { key: "audit_trail", name: "Audit trail", group: "Analytics and platform", desc: "Who did what and when. Roles and user rights stay in every package." },
];
const NAME = Object.fromEntries(MODULES.map((m) => [m.key, m.name]));

export type Limits = Record<LimitKey, number | null>;
export type Draft = { templateId: number | null; modules: string[]; limits: Limits };
export type Base = { name: string; modules: string[]; limits: Limits };

const toLimits = (l: Partial<Record<LimitKey, number | null>> | undefined): Limits =>
  Object.fromEntries(LIMIT_KEYS.map((k) => [k, l?.[k] ?? null])) as Limits;

export function templateBase(t: Template | undefined): Base | null {
  return t ? { name: t.name, modules: t.modules, limits: toLimits(t.limits) } : null;
}

/**
 * Draft state. `base(templateId)` says what "from package" means for the chosen package
 * (on Package & limits: the copy taken at approval while the package is unchanged).
 */
export function useDraft(initial: Draft, templates: Template[], base?: (templateId: number | null) => Base | null) {
  const [d, setD] = useState<Draft>(initial);
  const baseOf = (tid: number | null) => (base ? base(tid) : null) ?? templateBase(templates.find((t) => t.id === tid));
  const b = baseOf(d.templateId);

  const changes = useMemo(() => {
    if (!b) return [] as string[];
    const out: string[] = [];
    for (const k of LIMIT_KEYS) if (b.limits[k] !== null && d.limits[k] !== b.limits[k]) out.push(`${LIMIT_LABEL[k][1]}|${num(b.limits[k])}|${d.limits[k] === null ? "not set" : num(d.limits[k])}`);
    for (const m of MODULES) {
      const was = b.modules.includes(m.key), now = d.modules.includes(m.key);
      if (was !== now) out.push(`${m.name}|${was ? "on" : "off"}|${now ? "on" : "off"}`);
    }
    return out;
  }, [d, b]);

  const unsaved = useMemo(() => {
    let n = d.templateId !== initial.templateId ? 1 : 0;
    for (const k of LIMIT_KEYS) if (d.limits[k] !== initial.limits[k]) n++;
    for (const m of MODULES) if (d.modules.includes(m.key) !== initial.modules.includes(m.key)) n++;
    return n;
  }, [d, initial]);

  return {
    d, base: b, changes, unsaved,
    setPackage(tid: number) {
      const nb = baseOf(tid);
      setD({ templateId: tid, modules: nb ? [...nb.modules] : d.modules, limits: nb ? { ...nb.limits } : d.limits });
    },
    resetToPackage() { if (b) setD({ ...d, modules: [...b.modules], limits: { ...b.limits } }); },
    discard() { setD(initial); },
    setLimit(k: LimitKey, v: number | null) { setD({ ...d, limits: { ...d.limits, [k]: v } }); },
    toggle(key: string) {
      const on = d.modules.includes(key);
      let next = on ? d.modules.filter((m) => m !== key) : [...d.modules, key];
      if (on) {
        // Turning a module off also turns off what needs it.
        for (const m of MODULES) if (m.needs?.includes(key) && next.includes(m.key)) {
          next = next.filter((x) => x !== m.key);
          toast(`${m.name} needs ${NAME[key]}, so it was turned off too.`);
        }
      }
      setD({ ...d, modules: next });
    },
  };
}
export type DraftApi = ReturnType<typeof useDraft>;

export function PackageCards({ templates, value, onPick, askedFor }: { templates: Template[]; value: number | null; onPick: (id: number) => void; askedFor?: number | null }) {
  return (
    <div className="pks" role="radiogroup" aria-label="Package">
      {templates.filter((t) => t.isActive || t.id === value).map((t) => {
        const l = toLimits(t.limits);
        const setPerCompany = LIMIT_KEYS.every((k) => l[k] === null);
        return (
          <button key={t.id} className={t.id === value ? "pk on" : "pk"} role="radio" aria-checked={t.id === value} onClick={() => onPick(t.id)}>
            <span className="rd" />
            {askedFor !== undefined ? (askedFor === t.id ? <span className="chip c-wa tag">Asked for</span> : <span className="chip tag" style={{ visibility: "hidden" }}>.</span>) : null}
            <h4>{t.name}</h4>
            <span className="lm">
              {setPerCompany ? <span>Your own limits</span> : LIMIT_KEYS.map((k) => (
                <span key={k}>{l[k] === null ? <>Set per company</> : <><b>{num(l[k])}</b> {l[k] === 1 ? LIMIT_LABEL[k][0] : LIMIT_LABEL[k][0] + "s"}</>}</span>
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function LimitsEditor({ dr, used }: { dr: DraftApi; used?: Partial<Record<LimitKey, number>> }) {
  return (
    <div className="lims">
      {LIMIT_KEYS.map((k) => {
        const v = dr.d.limits[k];
        const def = dr.base?.limits[k] ?? null;
        const changed = def !== null && v !== def;
        const u = used?.[k];
        const pc = u !== undefined && v ? Math.min(100, Math.round((u / v) * 100)) : u !== undefined && v === 0 ? 100 : 0;
        return (
          <div key={k} className={changed ? "lim ch" : "lim"}>
            <div className="h"><b>{LIMIT_LABEL[k][1]}</b>{changed ? <span className="chip c-wa">Changed</span> : <span className="hlp">{def === null ? "You set it" : "From package"}</span>}</div>
            <div className="stp">
              <button aria-label="Less" onClick={() => dr.setLimit(k, Math.max(0, (v ?? 0) - 1))}>−</button>
              <input
                aria-label={LIMIT_LABEL[k][1]} inputMode="numeric" placeholder="Set"
                value={v === null ? "" : String(v)}
                onChange={(e) => { const t = e.target.value.replace(/[^\d]/g, ""); dr.setLimit(k, t === "" ? null : Math.min(999999, Number(t))); }}
              />
              <button aria-label="More" onClick={() => dr.setLimit(k, (v ?? 0) + 1)}>+</button>
            </div>
            {u !== undefined && v !== null ? <div className={pc >= 100 ? "bar b" : pc >= 80 ? "bar w" : "bar"}><i style={{ width: `${pc}%` }} /></div> : null}
            <div className="f">
              {u !== undefined ? <span className="num">{num(u)} used{v !== null ? ` of ${num(v)}${u >= v ? " · full" : ""}` : ""}</span> : null}
              <span>{def === null ? `${dr.base?.name ?? "Package"}: set by you` : `${dr.base?.name} gives ${num(def)}`}</span>
              {changed ? <a href="#" onClick={(e) => { e.preventDefault(); dr.setLimit(k, def); }}>Undo</a> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Module toggles. `compact`: show only modules that are on or changed, with "Show all". */
export function ModulesEditor({ dr, compact, core = true }: { dr: DraftApi; compact?: boolean; core?: boolean }) {
  const [all, setAll] = useState(!compact);
  const b = dr.base;
  const isOn = (k: string) => dr.d.modules.includes(k);
  const changed = (k: string) => !!b && b.modules.includes(k) !== isOn(k);
  const shown = all ? MODULES : MODULES.filter((m) => isOn(m.key) || changed(m.key));
  let lastGroup = "";
  return (
    <>
      {compact ? (
        <div style={{ display: "flex", justifyContent: "flex-end", padding: "0 0 6px" }}>
          <button className="lnk" style={{ fontSize: 12.5 }} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${MODULES.length}`}</button>
        </div>
      ) : null}
      <div className="mods">
        {core && all ? (
          <>
            <div className="mg">Always on · every package</div>
            <div className="mr"><div className="t"><b>Products, codes, batches, consumer scan, dashboard, reports, users, marketed by<span className="dsc">Always on in every package. Product identity, serialization, QR, GS1 DataMatrix, scan page, basic reports, export, station and line data, users and rights.</span></b></div><span className="src">Core</span><button className="tg on lk" disabled aria-label="Core: products, codes, batches" /></div>
          </>
        ) : null}
        {shown.map((m) => {
          const on = isOn(m.key), ch = changed(m.key);
          const blocked = !!m.needs && !m.needs.every(isOn);
          const head = all && m.group !== lastGroup ? <div className="mg">{m.group}</div> : null;
          lastGroup = m.group;
          return (
            <div key={m.key} style={{ display: "contents" }}>
              {head}
              <div className={`mr${ch ? " ch" : ""}${on ? "" : " off"}`}>
                <div className="t">
                  <b>{m.name}<span className="dsc">{m.desc}</span></b>
                  {m.needs ? <span className="dep"><I n="info" />Needs {m.needs.map((n) => NAME[n]).join(" + ")}</span> : null}
                </div>
                <span className={ch ? "src ch" : "src"}>{b ? (ch ? `Changed · ${b.name}: ${b.modules.includes(m.key) ? "on" : "off"}` : `${b.name}: ${on ? "on" : "off"}`) : ""}</span>
                <button
                  className={`tg${on ? " on" : ""}${blocked && !on ? " lk" : ""}`} aria-label={m.name} aria-pressed={on}
                  disabled={blocked && !on} onClick={() => dr.toggle(m.key)}
                />
              </div>
            </div>
          );
        })}
        {shown.length === 0 ? <p className="hlp" style={{ padding: "8px 0" }}>No modules on. Use “Show all” to see the list.</p> : null}
      </div>
    </>
  );
}

/** "Products 3 → 15" list for the rail. */
export function ChangeList({ changes }: { changes: string[] }) {
  return (
    <ul className="chg">
      {changes.length ? changes.map((c) => { const [what, from, to] = c.split("|"); return <li key={c}><i />{what} <s>{from}</s> → <b>{to}</b></li>; })
        : <li style={{ color: "var(--muted)" }}>None. Same as the package.</li>}
    </ul>
  );
}

export const onCount = (dr: DraftApi) => {
  const on = dr.d.modules.length;
  const ch = MODULES.filter((m) => dr.base && dr.base.modules.includes(m.key) !== dr.d.modules.includes(m.key)).length;
  return `${on} of ${MODULES.length} on${ch ? ` · ${ch} changed` : ""}`;
};
