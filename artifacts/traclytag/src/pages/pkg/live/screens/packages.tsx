/** Packages (live): 17. Packages (templates), 18. Edit / New package. Saving templates comes in Phase 3. */
import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { usePkg, usePkgSave, type TemplatesResp, type TemplateResp, type Template } from "../api";
import { date, num } from "../fmt";
import { useDraft, LimitsEditor, ModulesEditor, onCount, templateBase, LIMIT_KEYS, LIMIT_LABEL, MODULES, type Draft } from "../editor";
import { CompaniesHeader, I, PageState, RowsState, SaveError, toast } from "../ui";

const limitsText = (t: Template) => {
  if (LIMIT_KEYS.every((k) => (t.limits[k] ?? null) === null)) return null;
  return LIMIT_KEYS.map((k) => { const v = t.limits[k] ?? null; return v === null ? `${LIMIT_LABEL[k][1]} per company` : `${num(v)} ${v === 1 ? LIMIT_LABEL[k][0] : LIMIT_LABEL[k][0] + "s"}`; }).join(" · ");
};

export function Packages() {
  const { data, isLoading, error } = usePkg<TemplatesResp>("/pkg/templates");
  const [, go] = useLocation();
  return (
    <section className="scr on">
      <CompaniesHeader tab="packages" right={<button className="btn" onClick={() => go("/pkg/packages/new")}><I n="plus" />New package</button>} />
      <div className="body pad" style={{ paddingTop: 16, display: "flex", flexDirection: "column", gap: 16 }}>
        <p className="hlp" style={{ margin: 0 }}>What a new company gets by default. Companies already approved keep their own settings.</p>
        <div className="tw"><table style={{ minWidth: 980 }}>
          <thead><tr><th style={{ width: "24%" }}>Package</th><th>Limits</th><th>Modules on</th><th>At sign-up</th><th>Companies</th><th>Last changed</th><th /></tr></thead>
          <tbody>
            {(data?.templates ?? []).map((t) => {
              const lt = limitsText(t);
              return (
                <tr key={t.id}>
                  <td><div className="nm"><span className="ini">{t.name[0]?.toUpperCase()}</span><div><b>{t.name}</b>{t.mostChosen ? <span><span className="chip c-in" style={{ height: 20, fontSize: 11 }}>Most chosen</span></span> : null}</div></div></td>
                  <td className={lt ? "num" : "hlp"}>{lt ?? "Set per company"}</td>
                  <td className="num">{num(t.modules.length)} of {num(data!.moduleCount)}</td>
                  <td>{!t.isActive ? <span className="chip c-ne">Not in use</span> : t.showOnSignup ? <span className="chip c-ok"><span className="d" />Shown</span> : <span className="chip c-ne">Hidden</span>}</td>
                  <td className="num">{num(t.companies)}</td>
                  <td className="num">{date(t.updatedAt)}</td>
                  <td className="r"><Link href={`/pkg/packages/${t.id}`}>Edit</Link></td>
                </tr>
              );
            })}
            <RowsState cols={7} loading={isLoading} error={error} empty={!!data && data.templates.length === 0} emptyTitle="No packages yet" emptyText="Starter, Growth and Enterprise are added when the server starts." />
          </tbody>
        </table></div>
        <section className="card"><div className="fs-h"><div className="fs-t"><h3>Recent changes<span className="dsc">Every template change with who, when and why. Companies already approved are never changed by a template.</span></h3></div></div>
          <div className="fs-b">
            {data?.recentChanges.length ? (
              <ul className="tl">{data.recentChanges.map((c) => (
                <li key={c.id}><span className="dt">{date(c.at)}</span><span className="ic2"><I n="pen" /></span><div><b>{c.template ? `${c.template}: ` : ""}{c.action}</b><p>{[c.reason ? `Reason: "${c.reason}"` : null, c.by ? `by ${c.by}` : null].filter(Boolean).join(" · ")}</p></div></li>
              ))}</ul>
            ) : <p className="hlp" style={{ margin: 0 }}>{isLoading ? "Loading…" : "No changes yet. Starter, Growth and Enterprise come from the Packages & Pricing PDF (Dec 2026)."}</p>}
          </div>
        </section>
      </div>
    </section>
  );
}

/** id = 0: New package. */
export function EditPackage({ id }: { id: number }) {
  const one = usePkg<TemplateResp>(id ? `/pkg/templates/${id}` : null);
  const all = usePkg<TemplatesResp>("/pkg/templates");
  if ((id && !one.data) || !all.data) return <section className="scr on"><PageState loading={one.isLoading || all.isLoading} error={one.error || all.error} /></section>;
  return <EditForm key={id} t={id ? one.data! : null} templates={all.data.templates} />;
}

function EditForm({ t, templates }: { t: TemplateResp | null; templates: Template[] }) {
  const [from, setFrom] = useState<number | 0>(templates[0]?.id ?? 0);
  const src = t ?? templates.find((x) => x.id === from) ?? null;
  const initial: Draft = useMemo(() => ({
    templateId: t?.id ?? -1,
    modules: src ? [...src.modules] : [],
    limits: Object.fromEntries(LIMIT_KEYS.map((k) => [k, src?.limits[k] ?? null])) as Draft["limits"],
  }), [t, src]);
  const saved = t ? { ...templateBase(t)!, name: "Saved" } : null;
  const dr = useDraft(initial, templates, () => saved ?? { name: "Start", modules: initial.modules, limits: initial.limits });
  const [name, setName] = useState(t?.name ?? "");
  const [shown, setShown] = useState(t?.showOnSignup ?? true);
  const [popular, setPopular] = useState(t?.mostChosen ?? false);
  const [inUse, setInUse] = useState(t?.isActive ?? true);
  const [perCompany, setPerCompany] = useState(t ? LIMIT_KEYS.every((k) => (t.limits[k] ?? null) === null) : false);
  const [reason, setReason] = useState("");
  const other = templates.find((x) => x.mostChosen && x.id !== t?.id);
  const tplPerCompany = (x: Template) => LIMIT_KEYS.every((k) => (x.limits[k] ?? null) === null);
  const unsavedCount = (x: Template) => dr.unsaved + Number(name !== x.name) + Number(shown !== x.showOnSignup) + Number(popular !== x.mostChosen) + Number(perCompany !== tplPerCompany(x)) + Number(inUse !== x.isActive);
  const unsaved = t ? unsavedCount(t) : 0;
  const [, go] = useLocation();
  const save = usePkgSave(t ? "PUT" : "POST", t ? `/pkg/templates/${t.id}` : "/pkg/templates");
  const nameTaken = templates.some((x) => x.id !== t?.id && x.name.trim().toLowerCase() === name.trim().toLowerCase());
  const canSave = !!name.trim() && !nameTaken && !!reason.trim() && (!t || unsavedCount(t) > 0) && !save.isPending;
  const submit = () => save.mutateAsync({
    name: name.trim(), showOnSignup: shown, mostChosen: popular, modules: dr.d.modules,
    limits: perCompany ? { products: null, skus: null, users: null, plants: null } : dr.d.limits,
    reason: reason.trim(), ...(t ? { expectedUpdatedAt: t.updatedAt, isActive: inUse } : {}),
  }).then((r: any) => { toast(t ? `${name.trim()} saved. New approvals use it.` : `${name.trim()} added.`); go(t ? "/pkg/packages" : `/pkg/packages/${r?.id ?? ""}`); }, () => {});

  return (
    <section className="scr on">
      <header className="ph pad">
        <nav className="bc" aria-label="Breadcrumb"><span>Master data</span><I n="chev" s={false} /><Link href="/pkg">Companies</Link><I n="chev" s={false} /><Link href="/pkg/packages">Packages</Link><I n="chev" s={false} /><span>{t ? t.name : "New package"}</span></nav>
        <div className="ph-r"><div><h1>{t ? `Edit package · ${t.name}` : "New package"}<span className="dsc">Changes apply to companies approved from now on. Companies already on this package keep their own settings.</span></h1></div>
          <div className="ph-a"><Link className="btn2" href="/pkg/packages">Back to packages</Link></div></div>
      </header>
      <div className="body pad"><div className="flay">
        <div className="fcol" key={from}>
          <SaveError error={save.error} />
          {!t ? (
            <section className="card"><div className="fs-h"><span className="fs-n">0</span><div className="fs-t"><h3>Start from<span className="dsc">Copies modules and limits from an existing package. You can change everything after.</span></h3></div></div>
              <div className="fs-b"><div className="seg">{templates.map((x) => <button key={x.id} className={from === x.id ? "on" : undefined} onClick={() => setFrom(x.id)}>{x.name}</button>)}<button className={from === 0 ? "on" : undefined} onClick={() => setFrom(0)}>Empty</button></div></div></section>
          ) : null}
          <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Package<span className="dsc">Name and how it shows on the sign-up page. Prices are not shown; they are agreed per company.</span></h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff"><span className="fl">Name <i className="rq">*</i>{nameTaken ? <span className="dsc" style={{ color: "var(--bad)" }}>A package with this name already exists.</span> : null}</span><div className="in"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Growth plus" /></div></div>
              <div className="ff"><span className="fl">On the sign-up page</span><div className="seg"><button className={shown ? "on" : undefined} onClick={() => setShown(true)}>Shown</button><button className={!shown ? "on" : undefined} onClick={() => setShown(false)}>Hidden</button></div></div>
              {t ? <div className="ff"><span className="fl">In use<span className="dsc">"Not in use" hides it at sign-up and from new approvals. Companies already on it keep it.</span></span><div className="seg"><button className={inUse ? "on" : undefined} onClick={() => setInUse(true)}>In use</button><button className={!inUse ? "on" : undefined} onClick={() => { setInUse(false); setShown(false); setPopular(false); }}>Not in use</button></div></div> : null}
              <div className="ff"><span className="fl">Most chosen tag<span className="dsc">Only one package can have it.{other ? ` Turning it on here removes it from ${other.name}.` : ""}</span></span><div className="seg"><button className={popular ? "on" : undefined} onClick={() => setPopular(true)}>On</button><button className={!popular ? "on" : undefined} onClick={() => setPopular(false)}>Off</button></div></div>
            </div></div>
          </section>
          <section className="card"><div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Default limits<span className="dsc">What a new company gets. Stops new items only. Users = everyone in the company, Admin included. Plants = locations.</span></h3></div>
            <div className="seg" style={{ marginLeft: "auto" }}><button className={!perCompany ? "on" : undefined} onClick={() => setPerCompany(false)}>Fixed</button><button className={perCompany ? "on" : undefined} onClick={() => setPerCompany(true)}>Set per company</button></div></div>
            <div className="fs-b">{perCompany ? <div className="note n-in"><I n="info" /><span>No default limits. You set them for each company when you approve it.</span></div> : <LimitsEditor dr={dr} />}</div>
          </section>
          <section className="card"><div className="fs-h"><span className="fs-n">3</span><div className="fs-t"><h3>Default modules<span className="dsc">Core modules are always on in every package and are not listed. Dependent modules turn off with the module they need.</span></h3></div><span className="chip c-in" style={{ marginLeft: "auto" }}>{onCount(dr)}</span></div>
            <div className="fs-b"><ModulesEditor dr={dr} core={false} /></div>
          </section>
          {unsaved || !t ? (
            <div className="savebar" role="region" aria-label="Unsaved changes">
              <span className="msg"><i />{t ? `${unsaved} unsaved change${unsaved > 1 ? "s" : ""}` : "New package"}</span>
              <label className="rsn"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required), e.g. Growth now includes SMS verification" /></label>
              {t ? <button className="btn2" disabled={save.isPending} onClick={() => { dr.discard(); setName(t.name); setShown(t.showOnSignup); setPopular(t.mostChosen); setPerCompany(tplPerCompany(t)); setInUse(t.isActive); setReason(""); save.reset(); }}>Discard</button> : <button className="btn2" onClick={() => go("/pkg/packages")}>Cancel</button>}
              <button className="btn" disabled={!canSave} onClick={submit}>{save.isPending ? "Saving…" : "Save package"}</button>
            </div>
          ) : null}
        </div>
        <aside className="rail"><div className="card rc"><h5>Companies on {t?.name ?? "this package"}</h5><div className="big num">{num(t?.companies ?? 0)}</div>
          {t?.companyList.length ? <ul className="chk" style={{ marginTop: 10 }}>{t.companyList.slice(0, 8).map((c) => <li key={c.id}><Link href={`/pkg/company/${c.id}/package`}>{c.name}</Link></li>)}</ul> : null}
          <ul className="chk" style={{ marginTop: 10 }}><li><span className="b y"><I n="chk" s={false} /></span>Not changed by this template</li><li><span className="b y"><I n="chk" s={false} /></span>New approvals use it</li><li><span className="b y"><I n="chk" s={false} /></span>Written to Recent changes</li></ul>
          <p className="hlp" style={{ marginTop: 10 }}>{MODULES.length} modules in the list.</p>
        </div></aside>
      </div></div>
    </section>
  );
}
