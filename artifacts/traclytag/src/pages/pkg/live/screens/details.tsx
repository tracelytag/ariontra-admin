/** Packages (live): 13. Company details (from the existing companies table), 14. History. Editing in Phase 3. */
import { useState } from "react";
import { usePkg, type HistoryResp } from "../api";
import { date, HISTORY_AREAS } from "../fmt";
import { CompanyHeader, I, LaterNote, PageState, Pager, SAVE_LATER, useCompany } from "../ui";

function Fact({ k, v, mono }: { k: string; v: string | null | undefined; mono?: boolean }) {
  return <div className="fact"><small>{k}</small>{v ? <b className={mono ? "mono" : undefined}>{v}</b> : <b className="no">Not added</b>}</div>;
}
function CardHead({ title, dsc }: { title: string; dsc?: string }) {
  return (
    <div className="fs-h">
      <div className="fs-t"><h3>{title}{dsc ? <span className="dsc">{dsc}</span> : null}</h3></div>
      <button className="btn2 sm" style={{ marginLeft: "auto" }} disabled title={SAVE_LATER}><I n="pen" />Edit</button>
    </div>
  );
}

export function CompanyDetails({ id }: { id: number }) {
  const { data: c, isLoading, error } = useCompany(id);
  const d = c?.details;
  const done = d ? [!!d.gstin, !!d.companyPrefix, !!d.companyUrl] : [];
  const n = done.filter(Boolean).length;
  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="details" />
      {!d ? <PageState loading={isLoading} error={error} /> : (
        <div className="body pad"><div className="flay">
          <div className="fcol">
            <LaterNote />
            <section className="card"><CardHead title="Company" />
              <div className="fs-b"><div className="facts"><Fact k="Company name" v={d.name} /><Fact k="Email" v={d.email} /><Fact k="Address" v={d.address} /></div></div>
            </section>
            <section className="card"><CardHead title="Tax and licences" dsc="GSTIN is required; add the others only if the company has them." />
              <div className="fs-b"><div className="facts">
                <Fact k="GSTIN" v={d.gstin} mono /><Fact k="PAN" v={d.pan} mono /><Fact k="CIN" v={d.cin} mono />
                <Fact k="MSME registration" v={d.msmeRegistrationNo} mono /><Fact k="FSSAI licence" v={d.fssaiLicenseNo} mono /><Fact k="Drug licence" v={d.drugLicenseNo} mono />
                <Fact k="IEC code" v={d.iecCode} mono />
              </div></div>
            </section>
            <section className="card"><CardHead title="GS1 company prefix" />
              <div className="fs-b">{d.companyPrefix ? <div className="facts"><Fact k="GS1 company prefix" v={d.companyPrefix} mono /></div>
                : <div className="note n-wa"><I n="warn" /><span>Not added. Without it, ARIONTRA cannot read the GTINs on this company's products.</span></div>}</div>
            </section>
            <section className="card"><CardHead title="Verify domain" dsc="The web address customers open when they scan." />
              <div className="fs-b"><div className="facts" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}><Fact k="Domain" v={d.companyUrl} mono /></div></div>
            </section>
            <section className="card">
              <div className="fs-h"><div className="fs-t"><h3>Contract<span className="dsc">GS1 consulting, data retention and hosting. Not stored yet: these fields come with the write phase.</span></h3></div></div>
            </section>
          </div>
          <aside className="rail"><div className="card rc"><h5>Ready to make codes</h5>
            <div className="big num">{n} <span style={{ fontSize: 15, color: "var(--muted)", fontWeight: 500 }}>of 3 done</span></div>
            <div className={n === 3 ? "bar" : "bar w"} style={{ margin: "10px 0 16px" }}><i style={{ width: `${Math.round((n / 3) * 100)}%` }} /></div>
            <ul className="chk">
              {[["GSTIN added", done[0]], ["GS1 company prefix", done[1]], ["Verify domain added", done[2]]].map(([t, ok]) => (
                <li key={String(t)}><span className={ok ? "b y" : "b n"}><I n={ok ? "chk" : "x"} s={false} /></span>{t}</li>
              ))}
            </ul>
            <p className="hlp" style={{ marginTop: 14 }}>Missing items do not stop saving. Added on {date(d.createdAt)}.</p>
          </div></aside>
        </div></div>
      )}
    </section>
  );
}

const AREA_FILTERS: [string, string][] = [["", "All"], ["package", "Package"], ["billing", "Billing"], ["machines", "Machines"], ["details", "Details"], ["request", "Request"]];
const AREA_ICON: Record<string, [string, string]> = { billing: ["wal", ""], package: ["pen", " w"], machines: ["prn", ""], details: ["bld", " n"], request: ["usr", " n"], template: ["box", " n"] };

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
                {data.items.map((h) => {
                  const [icon, tone] = AREA_ICON[h.area] ?? ["info", " n"];
                  return (
                    <li key={h.id}><span className="dt">{date(h.at)}</span><span className={`ic2${tone}`}><I n={icon} /></span>
                      <div><b>{h.action}</b><p>{[HISTORY_AREAS[h.area], h.reason ? `Reason: "${h.reason}"` : null, h.by ? `by ${h.by}` : null].filter(Boolean).join(" · ")}</p></div></li>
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
