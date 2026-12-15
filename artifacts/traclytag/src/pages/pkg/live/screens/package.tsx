/** Packages (live): 5. Package & limits. Phase 3b: save, renew, stop / start codes, give a Legacy company a package. */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { usePkg, usePkgSave, type PackageResp, type TemplatesResp, isoOf, endOf, todayIso } from "../api";
import { date, num } from "../fmt";
import { useDraft, PackageCards, LimitsEditor, ModulesEditor, ChangeList, onCount, type Draft, type Base, LIMIT_KEYS } from "../editor";
import { CompanyHeader, Confirm, I, PageState, SaveError, toast, PDate } from "../ui";
import { useValidity, ValidityFields } from "./requests";

export function PackageLimits({ id }: { id: number }) {
  const p = usePkg<PackageResp>(`/pkg/companies/${id}/package`);
  const t = usePkg<TemplatesResp>("/pkg/templates");
  const ready = p.data && t.data;
  const templates = (t.data?.templates ?? []).filter((x) => x.isActive || (p.data && !p.data.legacy && x.id === p.data.package.templateId));
  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="package" />
      {!ready ? <PageState loading={p.isLoading || t.isLoading} error={p.error || t.error} />
        : p.data!.legacy ? <LegacyPackage id={id} used={p.data!.used} templates={templates} />
        : p.data!.state === "pending" || p.data!.state === "rejected" ? <NotApproved state={p.data!.state} id={id} />
        : <Editor key={p.data!.updatedAt} id={id} p={p.data!} templates={templates} />}
    </section>
  );
}

/** A Legacy company: show its use, and a form to give it its first package. */
function LegacyPackage({ id, used, templates }: { id: number; used: Record<string, number>; templates: TemplatesResp["templates"] }) {
  const [open, setOpen] = useState(false);
  const first = templates.find((t) => t.mostChosen) ?? templates[0];
  const initial: Draft = useMemo(() => ({
    templateId: first?.id ?? null, modules: first ? [...first.modules] : [],
    limits: { products: first?.limits.products ?? null, skus: first?.limits.skus ?? null, users: first?.limits.users ?? null, plants: first?.limits.plants ?? null },
  }), [first]);
  const dr = useDraft(initial, templates);
  const v = useValidity();
  const [why, setWhy] = useState("");
  const save = usePkgSave("POST", `/pkg/companies/${id}/package`);
  const give = () => save.mutateAsync({ templateId: dr.d.templateId, modules: dr.d.modules, limits: dr.d.limits, validFrom: v.from, validTo: v.to, reason: why.trim() }).then(() => toast("Package saved. The company is no longer Legacy."), () => {});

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
          {open ? (
            <>
              <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Package<span className="dsc">Sets the modules and limits below. You can change any of them.</span></h3></div></div>
                <div className="fs-b"><PackageCards templates={templates} value={dr.d.templateId} onPick={dr.setPackage} /></div></section>
              <section className="card"><div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Limits and use<span className="dsc">A full limit only stops new items; nothing that exists is locked.</span></h3></div></div>
                <div className="fs-b"><LimitsEditor dr={dr} used={used as never} /></div></section>
              <section className="card"><div className="fs-h"><span className="fs-n">3</span><div className="fs-t"><h3>Modules</h3></div><span className="chip c-in" style={{ marginLeft: "auto" }}>{onCount(dr)}</span></div>
                <div className="fs-b"><ModulesEditor dr={dr} /></div></section>
              <section className="card"><div className="fs-h"><span className="fs-n">4</span><div className="fs-t"><h3>Validity<span className="dsc">After the end date: sign-in and data stay, new codes stop.</span></h3></div></div>
                <div className="fs-b"><ValidityFields v={v} /></div></section>
              <SaveError error={save.error} />
            </>
          ) : null}
        </div>
        <aside className="rail">
          <div className="card rc">
            <h5>Give it a package<span className="dsc">Choose a package, limits and validity. Old data stays; the company keeps working.</span></h5>
            {open ? (
              <>
                <div className="sumr"><span>Package</span><b>{dr.base?.name ?? "—"}</b></div>
                <div className="sumr"><span>Valid</span><b className="num">{v.ok ? `${date(v.from)} – ${date(v.to)}` : "Pick the dates"}</b></div>
                <div className="sumr" style={{ display: "block" }}><span>{dr.changes.length ? `${dr.changes.length} change${dr.changes.length > 1 ? "s" : ""} from ${dr.base?.name}` : `No changes from ${dr.base?.name ?? "the package"}`}</span><ChangeList changes={dr.changes} /></div>
                <div className="ff" style={{ marginTop: 14 }}><span className="fl">Reason <i className="rq">*</i></span><div className="in ta"><textarea value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. Moving old clients to packages" /></div></div>
                <button className="btn wide" style={{ marginTop: 14 }} disabled={!v.ok || !why.trim() || !dr.d.templateId || save.isPending} onClick={give}><I n="chk" />{save.isPending ? "Saving…" : "Save package"}</button>
                <button className="btn2 wide" style={{ marginTop: 8 }} disabled={save.isPending} onClick={() => setOpen(false)}>Cancel</button>
              </>
            ) : <button className="btn wide" onClick={() => setOpen(true)}><I n="plus" />Give a package</button>}
          </div>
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
const RENEW: [string, number][] = [["+3 months", 3], ["+6 months", 6], ["+1 year", 12]];

function Editor({ id, p, templates }: { id: number; p: Approved; templates: TemplatesResp["templates"] }) {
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
  const [renew, setRenew] = useState<number | "custom">(12);
  const [customEnd, setCustomEnd] = useState<Date | null>(null);
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(false);
  const used = { products: p.limits.products.used, skus: p.limits.skus.used, users: p.limits.users.used, plants: p.limits.plants.used };

  const save = usePkgSave("PUT", `/pkg/companies/${id}/package`);
  const renewSave = usePkgSave("POST", `/pkg/companies/${id}/renew`);
  const codes = usePkgSave("POST", `/pkg/companies/${id}/codes/${p.codesStopped ? "start" : "stop"}`);
  const base = p.validTo ?? null;
  // Renewal continues from the day after the current end (or from today if it has already ended).
  const renewFrom = (() => { if (!base) return todayIso(); const d = new Date(`${base}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); const next = d.toISOString().slice(0, 10); return next > todayIso() ? next : todayIso(); })();
  const renewTo = renew === "custom" ? isoOf(customEnd) : endOf(renewFrom, renew);

  return (
    <div className="body pad">
      <div className="flay">
        <div className="fcol">
          <SaveError error={save.error} />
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
              <button className="btn2" disabled={save.isPending} onClick={() => { dr.discard(); setReason(""); save.reset(); }}>Discard</button>
              <button className="btn" disabled={!reason.trim() || save.isPending} onClick={() => save.mutateAsync(
                { templateId: dr.d.templateId, modules: dr.d.modules, limits: dr.d.limits, reason: reason.trim(), expectedUpdatedAt: p.updatedAt },
              ).then(() => toast("Package saved. Written to History."), () => {})}>{save.isPending ? "Saving…" : "Save changes"}</button>
            </div>
          ) : null}
          {dr.unsaved && dr.changes.length ? <div className="card rc"><h5>Changes from {dr.base?.name}</h5><ChangeList changes={dr.changes} /></div> : null}
        </div>
        <aside className="rail">
          <div className="card rc">
            <h5>Validity</h5>
            <div className="big num">{date(p.validTo)}</div>
            <p className="hlp" style={{ margin: "2px 0 14px" }}>{p.daysLeft === null ? "No end date" : p.daysLeft < 0 ? `Ended ${num(-p.daysLeft)} days ago` : `${num(p.daysLeft)} days left`}</p>
            <div className="ff"><span className="fl">Renew</span><div className="seg">{RENEW.map(([l, m]) => <button key={l} className={renew === m ? "on" : undefined} onClick={() => setRenew(m)}>{l}</button>)}<button className={renew === "custom" ? "on" : undefined} onClick={() => setRenew("custom")}>Custom</button></div></div>
            {renew === "custom" ? <div className="ff" style={{ marginTop: 12 }}><span className="fl">New end date</span><PDate value={customEnd} onChange={setCustomEnd} ariaLabel="New end date" /></div> : null}
            <div className="ff" style={{ marginTop: 12 }}><span className="fl">Payment note <span className="opt">Optional</span></span><div className="in"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="UTR or cheque no." /></div></div>
            {renewSave.error ? <div style={{ marginTop: 10 }}><SaveError error={renewSave.error} /></div> : null}
            {dr.unsaved ? <p className="hlp" style={{ marginTop: 10 }}>Save or discard the package changes first.</p> : null}
            <button className="btn2 wide" style={{ marginTop: 12 }} disabled={!renewTo || renewSave.isPending || dr.unsaved > 0} onClick={() => renewSave.mutateAsync({ validTo: renewTo, ...(note.trim() ? { note: note.trim() } : {}) }).then(() => { toast(`Renewed to ${date(renewTo)}.`); setNote(""); }, () => {})}>
              <I n="refresh" />{renewSave.isPending ? "Saving…" : renewTo ? `Renew to ${date(renewTo)}` : "Renew"}
            </button>
          </div>
          <div className="card rc">
            <h5>Code generation<span className="dsc">{p.codesStopped ? "New codes are stopped for this company. Sign-in and data stay; the company sees a banner." : "Stop new codes for this company (for example, payment overdue). Sign-in and data stay; the company sees a banner."}</span></h5>
            {p.codesStopped && p.codesStoppedReason ? <p className="hlp" style={{ margin: "0 0 10px" }}>Reason: {p.codesStoppedReason}</p> : null}
            <button className={p.codesStopped ? "btn2 wide" : "btn3 wide"} disabled={dr.unsaved > 0} title={dr.unsaved ? "Save or discard the package changes first." : undefined} onClick={() => setConfirm(true)}><I n="lock" />{p.codesStopped ? "Start code generation again" : "Stop code generation"}</button>
            <p className="hlp" style={{ marginTop: 8 }}>Works at once: the company's users lose Generate codes until you start it again (Master and Super Master are not affected).</p>
          </div>
        </aside>
      </div>
      {confirm ? (
        <Confirm
          title={p.codesStopped ? "Start code generation again?" : "Stop code generation?"}
          text={p.codesStopped ? "The company can make new codes again. Written to History." : "The company cannot make new codes until you start them again. Sign-in, data and scans keep working; the company sees a red banner."}
          okLabel={p.codesStopped ? "Start codes" : "Stop codes"} okIcon="lock" danger={!p.codesStopped} reason="required"
          reasonPlaceholder={p.codesStopped ? "e.g. Payment received" : "e.g. Payment overdue since January"}
          onOk={(why) => codes.mutateAsync({ reason: why }).then(() => toast(p.codesStopped ? "Code generation started again." : "Code generation stopped."))}
          onClose={() => setConfirm(false)}
        />
      ) : null}
    </div>
  );
}
