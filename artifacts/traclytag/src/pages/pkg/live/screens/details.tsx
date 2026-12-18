/** Packages (live): 13. Company details (from the existing companies table), 14. History. Editing in Phase 3. */
import { Fragment, useState } from "react";
import { usePkg, usePkgSave, type HistoryResp, type CompanyResp } from "../api";
import { date, HISTORY_AREAS } from "../fmt";
import { CompanyHeader, I, PageState, Pager, SaveError, toast, useCompany, Wrap } from "../ui";
import { FIELD_CHECKS, gstinPanMismatch, panFromGstin, tidy } from "@/lib/validators";

/* Format checks (owner, 16/12/2026): the same rules as the Companies form (lib/validators.ts), checked only for the
   fields that were changed, so old values can stay. The verify domain follows the Companies form rule (verify.*). */
const MAXLEN: Record<string, number> = { gstin: 15, pan: 10, cin: 21, msmeRegistrationNo: 19, fssaiLicenseNo: 14, iecCode: 10, companyPrefix: 11 };
const domainError = (v: unknown) => {
  const d = String(v ?? "").trim().toLowerCase();
  return !d || (d.startsWith("verify.") && d.split(".").filter(Boolean).length >= 3) ? null : "Must start with verify. (e.g. verify.company.com), without https://";
};

function Fact({ k, v, mono, hint }: { k: string; v: string | null | undefined; mono?: boolean; hint?: string }) {
  return <div className="fact"><small>{k}</small>{v ? <b className={mono ? "mono" : undefined}><Wrap text={v} /></b> : <b className="no">Not added</b>}{hint ? <span className="hlp" style={{ display: "block", marginTop: 2 }}>{hint}</span> : null}</div>;
}

type Field = { key: string; label: string; required?: boolean; mono?: boolean; full?: boolean; placeholder?: string; dsc?: string; upper?: boolean };
type Details = CompanyResp["details"];

/** One card of facts with its own Edit / Cancel / Save section (writes only this card's fields). */
function EditCard({ id, title, dsc, fields, d, empty, addLabel, note, inner }: { id: number; title: string; dsc?: string; fields: Field[]; d: Details; empty?: React.ReactNode; addLabel?: boolean; note?: string; inner?: boolean }) {
  const [editing, setEditing] = useState(false);
  const val = (k: string) => ((d as Record<string, unknown>)[k] as string | null) ?? "";
  const [f, setF] = useState<Record<string, string>>({});
  const save = usePkgSave("PUT", `/pkg/companies/${id}/details`);
  // An empty PAN is filled from the GSTIN when Edit opens (sign-up stores the GSTIN only); Save writes it.
  const panInGstin = fields.some((x) => x.key === "pan") && !val("pan") ? panFromGstin(val("gstin")) : "";
  const start = () => { setF({ ...Object.fromEntries(fields.map((x) => [x.key, val(x.key)])), ...(panInGstin ? { pan: panInGstin } : {}) }); setTouched({}); save.reset(); setEditing(true); };
  const changed = fields.filter((x) => (f[x.key] ?? "").trim() !== val(x.key));
  // Errors of the changed fields only (shown under each field; Save stays off while any is left).
  const errs: Record<string, string> = {};
  for (const x of changed) {
    const check = x.key === "companyUrl" ? domainError : FIELD_CHECKS[x.key];
    const m = check ? check(f[x.key]) : null;
    if (m) errs[x.key] = m;
  }
  if (!errs.pan && fields.some((x) => x.key === "pan") && changed.some((x) => x.key === "gstin" || x.key === "pan")) {
    const mm = gstinPanMismatch(f.gstin, f.pan);
    if (mm) errs.pan = mm;
  }
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const ok = changed.length > 0 && fields.every((x) => !x.required || (f[x.key] ?? "").trim()) && Object.keys(errs).length === 0;
  const submit = () => save.mutateAsync(Object.fromEntries(changed.map((x) => [x.key, tidy(x.key, f[x.key] ?? "") || null]))).then(() => { toast(`${title} saved.`); setEditing(false); }, () => {});
  const onType = (x: Field, raw: string) => {
    const v = x.upper ? raw.toUpperCase() : raw;
    const next = { ...f, [x.key]: v };
    // Auto-fill: a valid GSTIN fills an empty PAN (characters 3 to 12 of the GSTIN).
    if (x.key === "gstin" && "pan" in f && !String(f.pan ?? "").trim() && panFromGstin(v)) {
      next.pan = panFromGstin(v);
      toast(`PAN ${next.pan} filled from the GSTIN.`);
    }
    setF(next);
  };
  const isEmpty = fields.every((x) => !val(x.key));
  return (
    <section className={`${inner ? "cd-sec" : "card"}${editing ? " editing" : ""}`}>
      <div className="fs-h">
        <div className="fs-t"><h3>{title}{dsc ? <span className="dsc">{dsc}</span> : null}</h3></div>
        {editing ? <span className="chip c-wa" style={{ marginLeft: "auto" }}>Editing</span>
          : <button className="btn2 sm" style={{ marginLeft: "auto" }} onClick={start}><I n={addLabel && isEmpty ? "plus" : "pen"} />{addLabel && isEmpty ? "Add" : "Edit"}</button>}
      </div>
      {!editing ? (
        // QC 17/12/2026: only the filled fields as facts; the empty ones in one "Not added" line (was a grid of "Not added").
        <div className="fs-b">{isEmpty && empty ? empty : (() => {
          const filled = fields.filter((x) => val(x.key));
          const missing = fields.filter((x) => !val(x.key));
          return (
            <>
              {filled.length ? <div className="facts">{filled.map((x) => <Fact key={x.key} k={x.label} v={val(x.key)} mono={x.mono} />)}</div> : null}
              {note ? <div className="note n-wa" style={{ marginTop: 12 }}><I n="warn" /><span>{note}</span></div> : null}
              {missing.length ? (
                <p className="hlp" style={filled.length ? { marginTop: 14 } : undefined}>
                  <b style={{ color: "var(--body)", fontWeight: 600 }}>Not added:</b> {missing.map((x) => x.label).join(", ")}.
                  {panInGstin ? <> The PAN is in the GSTIN ({panInGstin}): Edit fills it.</> : null}
                </p>
              ) : null}
            </>
          );
        })()}</div>
      ) : (
        <div className="fs-b">
          <div className="grid2">
            {fields.map((x) => (
              <div key={x.key} className={x.full ? "ff full" : "ff"}>
                <span className="fl">{x.label} {x.required ? <i className="rq">*</i> : <span className="opt">Optional</span>}{x.dsc ? <span className="dsc">{x.dsc}</span> : null}</span>
                <div className="in" style={touched[x.key] && errs[x.key] ? { borderColor: "var(--bad)" } : undefined}><input className={x.mono ? "mono" : undefined} value={f[x.key] ?? ""} placeholder={x.placeholder} maxLength={MAXLEN[x.key]} onChange={(e) => onType(x, e.target.value)} onBlur={() => setTouched((t) => ({ ...t, [x.key]: true }))} /></div>
                {touched[x.key] && errs[x.key] ? <span className="hlp" style={{ color: "var(--bad)" }}>{errs[x.key]}</span> : null}
              </div>
            ))}
          </div>
          {save.error ? <div style={{ marginTop: 12 }}><SaveError error={save.error} /></div> : null}
          <div className="ed-acts" style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 14 }}>
            <button className="btn2" disabled={save.isPending} onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn" disabled={!ok || save.isPending} onClick={submit}><I n="chk" />{save.isPending ? "Saving…" : "Save section"}</button>
          </div>
        </div>
      )}
    </section>
  );
}

const GS1C: [string, string][] = [["none", "None"], ["basic", "Basic"], ["full", "Full"]];
const YEARS = [1, 3, 5, 10];
const HOST: [string, string][] = [["shared", "Shared cloud"], ["dedicated", "Dedicated"]];

function ContractCard({ id, c, inner }: { id: number; c: CompanyResp["contract"]; inner?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [gs1, setGs1] = useState(c?.gs1Consulting ?? "");
  const [years, setYears] = useState<number | null>(c?.dataRetentionYears ?? null);
  const [host, setHost] = useState(c?.hosting ?? "");
  const save = usePkgSave("PUT", `/pkg/companies/${id}/contract`);
  const label = (list: [string, string][], v: string | null | undefined) => list.find(([k]) => k === v)?.[1] ?? null;
  return (
    <section className={`${inner ? "cd-sec" : "card"}${editing ? " editing" : ""}`}>
      <div className="fs-h"><div className="fs-t"><h3>Contract<span className="dsc">GS1 consulting, data retention and hosting from the agreement. Shown to the company in Settings → Your package.</span></h3></div>
        {editing ? <span className="chip c-wa" style={{ marginLeft: "auto" }}>Editing</span> : <button className="btn2 sm" style={{ marginLeft: "auto" }} onClick={() => { save.reset(); setEditing(true); }}><I n="pen" />Edit</button>}</div>
      {!editing ? (
        c?.gs1Consulting || c?.dataRetentionYears || c?.hosting ? (
        <div className="fs-b"><div className="facts"><Fact k="GS1 consulting" v={label(GS1C, c?.gs1Consulting)} /><Fact k="Data retention" v={c?.dataRetentionYears ? `${c.dataRetentionYears} year${c.dataRetentionYears > 1 ? "s" : ""}` : null} /><Fact k="Hosting" v={label(HOST, c?.hosting)} /></div></div>
        ) : <div className="fs-b"><p className="hlp" style={{ margin: 0 }}>Not set yet: GS1 consulting, data retention and hosting from the agreement.</p></div>
      ) : (
        <div className="fs-b">
          <div className="grid2">
            <div className="ff"><span className="fl">GS1 consulting</span><div className="seg">{GS1C.map(([k, l]) => <button key={k} className={gs1 === k ? "on" : undefined} onClick={() => setGs1(k)}>{l}</button>)}</div></div>
            <div className="ff"><span className="fl">Data retention</span><div className="seg">{YEARS.map((y) => <button key={y} className={years === y ? "on" : undefined} onClick={() => setYears(y)}>{y} year{y > 1 ? "s" : ""}</button>)}</div></div>
            <div className="ff"><span className="fl">Hosting<span className="dsc">A dedicated hosting charge goes in the prices.</span></span><div className="seg">{HOST.map(([k, l]) => <button key={k} className={host === k ? "on" : undefined} onClick={() => setHost(k)}>{l}</button>)}</div></div>
          </div>
          {save.error ? <div style={{ marginTop: 12 }}><SaveError error={save.error} /></div> : null}
          <div className="ed-acts" style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 14 }}>
            <button className="btn2" disabled={save.isPending} onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn" disabled={save.isPending} onClick={() => save.mutateAsync({ gs1Consulting: gs1 || null, dataRetentionYears: years, hosting: host || null }).then(() => { toast("Contract saved."); setEditing(false); }, () => {})}><I n="chk" />{save.isPending ? "Saving…" : "Save section"}</button>
          </div>
        </div>
      )}
    </section>
  );
}

/** The company's identity cards (editable), used on the Overview tab (owner, 17/12/2026: one page, not two). */
export function CompanyDetailsCards({ id, c, one }: { id: number; c: CompanyResp; one?: boolean }) {
  const d = c.details;
  const inner = !!one;
  const body = (
    <>
      <EditCard inner={inner} id={id} title="Company" d={d} fields={[
        { key: "name", label: "Company name", required: true }, { key: "email", label: "Email", required: true }, { key: "address", label: "Address", full: true },
      ]} />
      <EditCard inner={inner} id={id} title="Tax and licences" dsc="Add only the ones the company has." d={d} fields={[
        { key: "gstin", label: "GSTIN", mono: true, upper: true, placeholder: "e.g. 24AAACA1234F1ZG" }, { key: "pan", label: "PAN", mono: true, upper: true, placeholder: "e.g. AAACA1234F" },
        { key: "cin", label: "CIN", mono: true, upper: true, placeholder: "21 characters" }, { key: "msmeRegistrationNo", label: "MSME registration", mono: true, upper: true, placeholder: "e.g. UDYAM-GJ-01-1234567" }, { key: "fssaiLicenseNo", label: "FSSAI licence", mono: true, placeholder: "14 digits" },
        { key: "drugLicenseNo", label: "Drug licence", mono: true, upper: true }, { key: "iecCode", label: "IEC code", mono: true, upper: true, placeholder: "PAN or 10 digits" },
      ]} />
      <EditCard inner={inner} id={id} title="GS1 company prefix" d={d} addLabel
        fields={[{ key: "companyPrefix", label: "GS1 company prefix", mono: true, placeholder: "e.g. 8901234", dsc: "7 to 11 digits, from the GS1 India certificate." }]}
        empty={<div className="note n-wa"><I n="warn" /><span>Not added. Without it, ARIONTRA cannot read the GTINs on this company's products.</span></div>} />
      <EditCard inner={inner} id={id} title="Verify domain" dsc="The web address customers open when they scan." d={d} fields={[{ key: "companyUrl", label: "Domain", mono: true, full: true, placeholder: "e.g. verify.company.in" }]}
        note={d.companyUrl && !/^verify\./i.test(String(d.companyUrl).replace(/^https?:\/\//i, "")) ? "This looks like the company website from sign-up, not a verify domain. A verify domain starts with verify. (e.g. verify.company.in)." : undefined} />
      <ContractCard inner={inner} id={id} c={c.contract} />
    </>
  );
  // QC 17/12/2026: on the Overview the five parts sit in ONE "Company details" card (was five cards, ~900px).
  return one ? (
    <section className="card cd-one">
      <div className="fs-h"><div className="fs-t"><h3>Company details<span className="dsc">The same details the Companies page shows; a change here shows there too.</span></h3></div></div>
      {body}
    </section>
  ) : body;
}

/** "Ready to make codes" checklist (GSTIN, GS1 prefix, verify domain). */
export function ReadyCard({ c }: { c: CompanyResp }) {
  const d = c.details;
  // QC 17/12/2026: only a real verify domain counts (sign-up used to put the company website here).
  const isVerify = /^verify\./i.test(String(d.companyUrl ?? "").replace(/^https?:\/\//i, ""));
  const done = [!!d.gstin, !!d.companyPrefix, isVerify];
  const n = done.filter(Boolean).length;
  return (
    <div className="card rc"><h5>Ready to make codes</h5>
      <div className="big num">{n} <span style={{ fontSize: 15, color: "var(--muted)", fontWeight: 500 }}>of 3 done</span></div>
      <div className={n === 3 ? "bar" : "bar w"} style={{ margin: "10px 0 16px" }}><i style={{ width: `${Math.round((n / 3) * 100)}%` }} /></div>
      <ul className="chk">
        {[["GSTIN added", done[0]], ["GS1 company prefix", done[1]], ["Verify domain added", done[2]]].map(([t, ok]) => (
          <li key={String(t)}><span className={ok ? "b y" : "b n"}><I n={ok ? "chk" : "x"} s={false} /></span>{t}</li>
        ))}
      </ul>
      <p className="hlp" style={{ marginTop: 14 }}>Missing items do not stop saving. Added on {date(d.createdAt)}.</p>
    </div>
  );
}

/* Was the "Company details" tab (kept, not linked: its route now opens the Overview, owner 17/12/2026). */
export function CompanyDetails({ id }: { id: number }) {
  const { data: c, isLoading, error } = useCompany(id);
  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="overview" />
      {!c ? <PageState loading={isLoading} error={error} /> : (
        <div className="body pad"><div className="flay">
          <div className="fcol">
            <p className="hlp" style={{ margin: 0 }}>These details are the same ones the Companies page shows; a change here shows there too.</p>
            <CompanyDetailsCards id={id} c={c} />
          </div>
          <aside className="rail"><ReadyCard c={c} /></aside>
        </div></div>
      )}
    </section>
  );
}

const AREA_FILTERS: [string, string][] = [["", "All"], ["request", "Request"], ["package", "Package"], ["billing", "Billing"], ["machines", "Machines"], ["details", "Company details"]];
const AREA_ICON: Record<string, [string, string]> = { billing: ["wal", ""], package: ["pen", " w"], machines: ["prn", ""], details: ["bld", " n"], request: ["usr", " n"], template: ["box", " n"] };

/* History (owner 17/12/2026: "change anything that needs it"): grouped by day with the time on each row; the
   automatic "Access updated" entries (written by the sign-in / modules sync) in plain words, marked Automatic; the
   internal "old plan: free/active → enterprise/active" part is not shown (it is the old app's columns, not the
   company's package); the reason on its own line. The stored history is not changed. */
const dayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
const timeOf = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const weekday = (day: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
function plainAccess(action: string): string | null {
  if (!action.startsWith("Access updated: ")) return null;
  const parts = action.slice("Access updated: ".length).split(" · ").filter((x) => !x.startsWith("old plan:"));
  if (!parts.length) return "Package applied to the old app's plan columns (no change for the company)";
  return parts.map((x) => {
    const m = x.match(/^(.+?): (.+)$/);
    if (!m) return x;
    const [, who, what] = m;
    if (what === "sign-in on") return `${who} can sign in now`;
    const off = what.match(/^sign-in off(?: \((.+)\))?$/);
    if (off) return `${who} cannot sign in${off[1] ? ` (${off[1] === "pending" ? "waiting for approval" : off[1]})` : ""}`;
    return `${who}: ${what}`;
  }).join(" · ");
}

export function History({ id }: { id: number }) {
  const [area, setArea] = useState("");
  const [page, setPage] = useState(1);
  const q = new URLSearchParams({ page: String(page), pageSize: "25", ...(area ? { area } : {}) });
  const { data, isLoading, error } = usePkg<HistoryResp>(`/pkg/companies/${id}/history?${q}`);
  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="history" />
      <div className="body pad"><div className="flay" style={{ gridTemplateColumns: "minmax(0px, 1fr)" }}><div className="fcol">
        <section className="card">
          <div className="fs-h"><div className="fs-t"><h3>History<span className="dsc">Every change to this company: who, when and why. Nothing here can be edited. History is kept for as long as the company exists, even after the package ends.</span></h3></div></div>
          <div className="fs-b">
            <div className="ph-r" style={{ alignItems: "center", marginBottom: 6 }}>
              <div className="seg">{AREA_FILTERS.map(([f, label]) => <button key={f} className={area === f ? "on" : undefined} onClick={() => { setArea(f); setPage(1); }}>{label}</button>)}</div>
              <span className="hlp"><b style={{ color: "var(--navy)" }}>{data ? data.total : "–"}</b> {data?.total === 1 ? "entry" : "entries"}</span>
            </div>
            {!data ? <p className="hlp">{isLoading ? "Loading…" : "Could not load the history."}{error ? "" : ""}</p> : data.items.length === 0 ? (
              <div style={{ textAlign: "center", padding: "28px 0", color: "var(--muted)" }}>
                <b style={{ display: "block", color: "var(--navy)", marginBottom: 4 }}>{area ? "Nothing in this group yet" : "No history yet"}</b>
                {area ? <button className="btn2 sm" onClick={() => setArea("")}>Reset filters</button> : "Changes made from the Packages screens appear here."}
              </div>
            ) : (
              <ul className="tl">
                {data.items.map((h, i) => {
                  const [icon, tone] = AREA_ICON[h.area] ?? ["info", " n"];
                  const day = dayOf(h.at);
                  const newDay = i === 0 || dayOf(data.items[i - 1]!.at) !== day;
                  const sys = plainAccess(h.action);
                  return (
                    <Fragment key={h.id}>
                      {newDay ? <li className="tl-day"><b>{date(day)}</b> · {weekday(day)}</li> : null}
                      <li className={sys ? "auto" : undefined}><span className="dt">{timeOf(h.at)}</span><span className={`ic2${sys ? " n" : tone}`}><I n={sys ? "info" : icon} /></span>
                        <div><b>{sys ? sys : h.action.replace(/^Deal set from/, "Prices set from").replace(/\bdeal\b/g, "prices")}{sys ? <span className="chip c-ne" style={{ marginLeft: 8, height: 20, fontSize: 11 }}>Automatic</span> : null}</b>
                          <p>{[HISTORY_AREAS[h.area], h.by ? (sys ? `after a change by ${h.by}` : `by ${h.by}`) : null].filter(Boolean).join(" · ")}</p>
                          {h.reason ? <p className="why">Why: “{h.reason}”</p> : null}</div></li>
                    </Fragment>
                  );
                })}
              </ul>
            )}
          </div>
          {data && data.total > 0 ? <Pager page={data.page} pages={data.pages} total={data.total} word={["entry", "entries"]} onPage={setPage} /> : null}
        </section>
      </div></div></div>
    </section>
  );
}
