/** Packages (live): 5. Package & limits. Real modules, limits and use. Save / renew / stop come in Phase 3. */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { usePkg, type PackageResp, type TemplatesResp } from "../api";
import { date, num } from "../fmt";
import { useDraft, PackageCards, LimitsEditor, ModulesEditor, onCount, type Draft, type Base, LIMIT_KEYS } from "../editor";
import { CompanyHeader, I, LaterNote, PageState, SAVE_LATER } from "../ui";

export function PackageLimits({ id }: { id: number }) {
  const p = usePkg<PackageResp>(`/pkg/companies/${id}/package`);
  const t = usePkg<TemplatesResp>("/pkg/templates");
  const ready = p.data && t.data;
  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="package" />
      {!ready ? <PageState loading={p.isLoading || t.isLoading} error={p.error || t.error} />
        : p.data!.legacy ? <LegacyPackage id={id} used={p.data!.used} />
        : p.data!.state === "pending" || p.data!.state === "rejected" ? <NotApproved state={p.data!.state} id={id} />
        : <Editor p={p.data!} templates={t.data!.templates} />}
    </section>
  );
}

function LegacyPackage({ id, used }: { id: number; used: Record<string, number> }) {
  return (
    <div className="body pad">
      <div className="flay">
        <div className="fcol">
          <section className="card">
            <div className="fs-h"><div className="fs-t"><h3>Legacy company<span className="dsc">This company was here before packages. It works exactly as today (same modules, no limits, no bill) until you give it a package.</span></h3></div></div>
            <div className="fs-b"><div className="facts">
              {LIMIT_KEYS.map((k) => <div key={k} className="fact"><small>{k === "skus" ? "SKUs" : k[0]!.toUpperCase() + k.slice(1)} in use</small><b className="num">{num(used[k] ?? 0)}</b></div>)}
            </div></div>
          </section>
        </div>
        <aside className="rail">
          <div className="card rc"><h5>Give it a package<span className="dsc">Choose a package, limits and validity. Saving starts in the next phase.</span></h5><button className="btn wide" disabled title={SAVE_LATER}><I n="plus" />Give a package</button></div>
          <div className="card rc"><h5>Billing<span className="dsc">A Legacy company has no deal and no statement.</span></h5><Link className="btn2 wide" href={`/pkg/company/${id}/billing`}>Open billing</Link></div>
        </aside>
      </div>
    </div>
  );
}

function NotApproved({ state, id }: { state: string; id: number }) {
  return (
    <div className="body pad">
      <div className="card" style={{ padding: 32, textAlign: "center" }}>
        <b style={{ color: "var(--navy)", display: "block", marginBottom: 4 }}>{state === "pending" ? "This company is waiting for approval" : "This request was not approved"}</b>
        <span className="hlp">{state === "pending" ? "Review the request to choose its package." : "It has no package."}</span>
        {state === "pending" ? <div style={{ marginTop: 12 }}><Link className="btn sm" href={`/pkg/requests/${id}`}>Review request</Link></div> : null}
      </div>
    </div>
  );
}

type Approved = Extract<PackageResp, { legacy: false }>;

function Editor({ p, templates }: { p: Approved; templates: TemplatesResp["templates"] }) {
  const initial: Draft = useMemo(() => ({
    templateId: p.package.templateId,
    modules: p.modules.filter((m) => m.on).map((m) => m.key),
    limits: { products: p.limits.products.limit, skus: p.limits.skus.limit, users: p.limits.users.limit, plants: p.limits.plants.limit },
  }), [p]);
  // "From package" = the copy taken at approval, while the package stays the same.
  const snapshot: Base | null = p.modules.some((m) => m.inTemplate !== null)
    ? {
        name: p.package.name ?? "Package",
        modules: p.modules.filter((m) => m.inTemplate).map((m) => m.key),
        limits: { products: p.limits.products.templateLimit, skus: p.limits.skus.templateLimit, users: p.limits.users.templateLimit, plants: p.limits.plants.templateLimit },
      }
    : null;
  const dr = useDraft(initial, templates, (tid) => (tid === p.package.templateId ? snapshot : null));
  const [reason, setReason] = useState("");
  const [renew, setRenew] = useState("+1 year");
  const used = { products: p.limits.products.used, skus: p.limits.skus.used, users: p.limits.users.used, plants: p.limits.plants.used };

  return (
    <div className="body pad">
      <div className="flay">
        <div className="fcol">
          <LaterNote />
          <section className="card">
            <div className="fs-h"><div className="fs-t"><h3>Package<span className="dsc">Changing the package resets modules and limits to it; the list of changes shows before you save. Modules change now; a new software price starts on the 1st of next month.</span></h3></div></div>
            <div className="fs-b"><PackageCards templates={templates} value={dr.d.templateId} onPick={dr.setPackage} /></div>
          </section>
          <section className="card">
            <div className="fs-h"><div className="fs-t"><h3>Limits and use<span className="dsc">Use is counted from the company's products, users and locations. A full limit only stops new items.</span></h3></div></div>
            <div className="fs-b"><LimitsEditor dr={dr} used={used} /></div>
          </section>
          <section className="card">
            <div className="fs-h"><div className="fs-t"><h3>Modules<span className="dsc">Same list as on approval. Shown: what is on or differs from {dr.base?.name ?? "the package"}.</span></h3></div><span className="chip c-in" style={{ marginLeft: "auto" }}>{onCount(dr)}</span></div>
            <div className="fs-b"><ModulesEditor dr={dr} compact /></div>
          </section>
          {dr.unsaved ? (
            <div className="savebar" role="region" aria-label="Unsaved changes">
              <span className="msg"><i />{dr.unsaved} unsaved change{dr.unsaved > 1 ? "s" : ""}</span>
              <label className="rsn"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required), e.g. Trial of mapping for 1 month" /></label>
              <button className="btn2" onClick={() => { dr.discard(); setReason(""); }}>Discard</button>
              <button className="btn" disabled title={SAVE_LATER}>Save changes</button>
            </div>
          ) : null}
        </div>
        <aside className="rail">
          <div className="card rc">
            <h5>Validity</h5>
            <div className="big num">{date(p.validTo)}</div>
            <p className="hlp" style={{ margin: "2px 0 14px" }}>{p.daysLeft === null ? "No end date" : p.daysLeft < 0 ? `Ended ${num(-p.daysLeft)} days ago` : `${num(p.daysLeft)} days left`}</p>
            <div className="ff"><span className="fl">Renew</span><div className="seg">{["+3 months", "+6 months", "+1 year", "Custom"].map((x) => <button key={x} className={renew === x ? "on" : undefined} onClick={() => setRenew(x)}>{x}</button>)}</div></div>
            {renew === "Custom" ? <div className="ff" style={{ marginTop: 12 }}><span className="fl">New end date</span><div className="in trg"><input className="num" placeholder="DD/MM/YYYY" aria-label="New end date" /><I n="cal" style={{ color: "var(--muted)" }} /></div></div> : null}
            <div className="ff" style={{ marginTop: 12 }}><span className="fl">Payment note <span className="opt">Optional</span></span><div className="in"><input placeholder="UTR or cheque no." /></div></div>
            <button className="btn2 wide" style={{ marginTop: 12 }} disabled title={SAVE_LATER}><I n="refresh" />Renew</button>
          </div>
          <div className="card rc">
            <h5>Code generation<span className="dsc">{p.codesStopped ? "New codes are stopped for this company. Sign-in and data stay; the company sees a banner." : "Stop new codes for this company (for example, payment overdue). Sign-in and data stay; the company sees a banner."}</span></h5>
            {p.codesStopped && p.codesStoppedReason ? <p className="hlp" style={{ margin: "0 0 10px" }}>Reason: {p.codesStoppedReason}</p> : null}
            <button className="btn3 wide" disabled title={SAVE_LATER}><I n="lock" />{p.codesStopped ? "Start code generation again" : "Stop code generation"}</button>
          </div>
        </aside>
      </div>
    </div>
  );
}
