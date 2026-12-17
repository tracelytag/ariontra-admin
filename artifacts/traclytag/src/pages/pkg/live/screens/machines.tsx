/** Packages (live): 10. Machines & devices, 11. Add machine, 12. Edit machine + station key. Saving in Phase 3. */
import { useState } from "react";
import { usePkg, usePkgSave, type MachinesResp, type PackageResp, isoOf, dateOf, todayIso, parseAmount } from "../api";
import { date, dateTime, inr, num } from "../fmt";
import { CompanyHeader, Confirm, FormHeader, I, KeyShown, PageState, RowsState, SaveError, toast, PDate, PCombo, useCompany } from "../ui";
import { Link, useLocation } from "wouter";

type Machine = MachinesResp["machines"][number];

const TYPE: Record<string, string> = { print: "Print station", aggregation: "Aggregation station" };
const val = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

function keyState(k: MachinesResp["machines"][number]["keys"][number] | undefined) {
  if (!k) return { chip: <span className="chip c-ne">No key yet</span>, sub: "Made when the machine is saved" };
  if (k.revokedAt) return { chip: <span className="chip c-bad"><span className="d" />Revoked</span>, sub: `Revoked ${date(k.revokedAt)}` };
  return { chip: <span className="chip c-ok"><span className="d" />Active</span>, sub: k.lastUsedAt ? `Used ${dateTime(k.lastUsedAt)}` : "Not used yet" };
}

export function Machines({ id }: { id: number }) {
  const m = usePkg<MachinesResp>(`/pkg/companies/${id}/machines`);
  const p = usePkg<PackageResp>(`/pkg/companies/${id}/package`);
  const machines = m.data?.machines ?? [];
  const active = machines.filter((x) => x.status === "active");
  const aggregationOn = p.data && !p.data.legacy ? p.data.modules.some((x) => x.key === "aggregation" && x.on) : null;
  const legacy = p.data?.legacy;
  const nextAmc = active.map((x) => x.amcNextDue).filter(Boolean).sort()[0] ?? null;
  const justApproved = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("next") === "1";
  const setup = justApproved && machines.length === 0;

  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="machines" />
      {!m.data || !p.data ? <PageState loading={m.isLoading || p.isLoading} error={m.error || p.error} /> : (
        <div className="body pad"><div className="flay">
          <div className="fcol">
            {/* Right after Approve with no machines yet: the last setup step only (owner 17/12/2026: the page was confusing:
                two Add buttons, an easy-to-miss grey note, an unclear Skip, empty tables). Was: a grey note above the full page. */}
            {setup ? <SetupStep id={id} /> : null}
            {justApproved && !setup ? (
              <div className="note n-in" style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <I n="chk" /><span style={{ flex: 1 }}><b>Machines added.</b> Add another, or finish the setup.</span>
                <Link className="btn sm" href={`/pkg/company/${id}/overview`}>Finish setup ›</Link>
              </div>
            ) : null}
            {setup ? null : <>
            <section className="card">
              <div className="fs-h"><div className="fs-t"><h3>Machines<span className="dsc">Each machine: price (one time), station software per month (from the month it was installed, full month), AMC and its station key.</span></h3></div>{legacy ? null : <Link className="btn sm" style={{ marginLeft: "auto" }} href={`/pkg/company/${id}/machines/new${justApproved ? "?next=1" : ""}`}><I n="plus" />Add machine</Link>}</div>
              <div className="tw" style={{ border: 0, borderRadius: 0 }}><table><thead><tr><th>Machine</th><th className="money">Station software</th><th>AMC</th><th>Station key</th><th /></tr></thead><tbody>
                {machines.map((x) => {
                  const ks = keyState(x.keys[0]);
                  return (
                    <tr key={x.id} style={x.status !== "active" ? { background: "var(--soft)" } : undefined}>
                      <td style={{ whiteSpace: "nowrap" }}><div className="nm"><span className="ini"><I n="prn" s={false} /></span><div>
                        <b>{x.name}<span className="dsc">{[x.serialNo ? `serial ${x.serialNo}` : null, x.installedOn ? `installed ${date(x.installedOn)}` : null, x.machinePrice !== null ? `machine price ${inr(x.machinePrice)}, one time` : null].filter(Boolean).join(" · ")}</span></b>
                        <span>{[TYPE[x.type] ?? x.type, x.plant?.name].filter(Boolean).join(" · ")}{x.status !== "active" ? ` · removed ${date(x.removedOn)}` : ""}</span>
                      </div></div></td>
                      <td className="money" style={{ whiteSpace: "nowrap" }}>{x.stationMonthly === null ? "—" : `${inr(x.stationMonthly)} / month`}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{x.amcAmount === null ? <span className="hlp">Not taken</span> : <>{inr(x.amcAmount)} / year<div className="hlp" style={x.amcDueThisMonth ? { color: "var(--wa)" } : undefined}>Due {date(x.amcNextDue)}</div></>}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{ks.chip}<div className="hlp">{ks.sub}</div></td>
                      <td className="r" style={{ whiteSpace: "nowrap" }}><Link href={`/pkg/company/${id}/machines/${x.id}`}>Edit</Link></td>
                    </tr>
                  );
                })}
                <RowsState cols={5} empty={machines.length === 0} emptyTitle="No machines yet" emptyText={legacy ? "A Legacy company has no machines here. Give it a package first." : "Add the print and aggregation stations this company uses."} />
              </tbody></table></div>
            </section>
            <section className="card">
              <div className="fs-h"><div className="fs-t"><h3>Mobile devices<span className="dsc">Phones for the mapping app. Covered by the station software, no extra charge.</span></h3></div></div>
              {aggregationOn === false || legacy ? (
                <div className="fs-b"><div className="note n-in"><I n="info" /><span>{legacy ? "A Legacy company has no package, so mobile devices are not listed here." : "Aggregation is off for this company, so mobile devices cannot be added."}</span></div></div>
              ) : (
                <div className="tw" style={{ border: 0, borderRadius: 0 }}><table><thead><tr><th>Device</th><th>Paired</th><th>Status</th></tr></thead><tbody>
                  {m.data.devices.map((d) => (
                    <tr key={d.id}><td><div className="nm"><span className="ini"><I n="phone" s={false} /></span><div><b>{d.name}</b><span>{d.deviceRef ?? ""}</span></div></div></td><td className="num">{date(d.pairedAt)}</td>
                      <td>{d.revokedAt ? <span className="chip c-bad"><span className="d" />Removed</span> : <span className="chip c-ok"><span className="d" />Active</span>}<div className="hlp">{d.lastSeenAt ? `Used ${dateTime(d.lastSeenAt)}` : ""}</div></td></tr>
                  ))}
                  <RowsState cols={3} empty={m.data.devices.length === 0} emptyTitle="No devices yet" emptyText="Today's mobile sign-in does not record devices. They appear here once pairing is built." />
                </tbody></table></div>
              )}
            </section>
            </>}
          </div>
          <aside className="rail">
            {setup ? <SetupChecklist id={id} /> : <div className="card rc"><h5>This company</h5>
              <div className="sumr"><span>Machines</span><b>{num(active.length)}</b></div>
              <div className="sumr"><span>Station software</span><b>{inr(active.reduce((s, x) => s + (x.stationMonthly ?? 0), 0))} / month</b></div>
              <div className="sumr"><span>Next AMC due</span><b className="num">{nextAmc ? date(nextAmc) : "—"}</b></div>
            </div>}
          </aside>
        </div></div>
      )}
    </section>
  );
}

/** Add machine (no machineId) or Edit machine (+ station key, remove). */
/** Last setup step after Approve: what was set, and one clear question about machines. */
function SetupStep({ id }: { id: number }) {
  const c = useCompany(id).data;
  return (
    <>
      <section className="card">
        <div className="fs-h"><span className="fs-n ok"><I n="chk" /></span><div className="fs-t"><h3>{c ? c.name : "Company"} is approved<span className="dsc">The company Admin can sign in now. You can change any of this later from the company's tabs.</span></h3></div></div>
        <div className="fs-b"><div className="facts">
          <div className="fact"><small>Package</small><b>{c?.package?.name ?? "—"}{c?.package?.changes ? ` + ${c.package.changes} change${c.package.changes > 1 ? "s" : ""}` : ""}</b></div>
          <div className="fact"><small>Valid till</small><b className="num">{date(c?.validTo)}</b></div>
          <div className="fact"><small>Prices</small>{c?.dealSet ? <b>Set</b> : <b style={{ color: "var(--wa)" }}>Not set yet</b>}</div>
        </div></div>
      </section>
      <section className="card">
        <div className="fs-h"><span className="fs-n">4</span><div className="fs-t"><h3>Last step: machines <span className="opt" style={{ fontWeight: 500, color: "#646E84", fontSize: 12.5 }}>Optional</span><span className="dsc">Does this company take print or aggregation machines from you? Each machine has its price, station software per month and AMC, and they go on the bill.</span></h3></div></div>
        <div className="fs-b" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link className="btn" href={`/pkg/company/${id}/machines/new?next=1`}><I n="plus" />Yes, add a machine</Link>
          <Link className="btn2" href={`/pkg/company/${id}/overview`}>No machines, finish setup</Link>
        </div>
      </section>
    </>
  );
}

function SetupChecklist({ id }: { id: number }) {
  const c = useCompany(id).data;
  const items: [string, boolean | null][] = [["Request reviewed", true], ["Package and limits", true], ["Prices", c ? c.dealSet : null], ["Machines (optional)", null]];
  return (
    <div className="card rc"><h5>Setup</h5>
      <ul className="chk">
        {items.map(([t, ok]) => <li key={t}><span className={ok ? "b y" : "b n"}><I n={ok ? "chk" : ok === false ? "x" : "plus"} s={false} /></span>{t}{ok === false ? <span className="hlp">· set in Billing</span> : null}</li>)}
      </ul>
    </div>
  );
}

export function MachineForm({ id, machineId }: { id: number; machineId?: number }) {
  const m = usePkg<MachinesResp>(machineId ? `/pkg/companies/${id}/machines` : null);
  const back = `/pkg/company/${id}/machines`;
  const edit = !!machineId;
  const x = machineId ? m.data?.machines.find((y) => y.id === machineId) : undefined;
  if (edit && !m.data) return <section className="scr on"><FormHeader id={id} section="Machines & devices" sectionHref={back} title="Edit machine" dsc="" saveLabel="Save machine" /><PageState loading={m.isLoading} error={m.error} /></section>;
  if (edit && !x) return <section className="scr on"><FormHeader id={id} section="Machines & devices" sectionHref={back} title="Edit machine" dsc="" saveLabel="Save machine" /><PageState error={{ status: 404, data: { error: "This machine was not found for this company." } }} /></section>;
  return <MachineFields key={x?.id ?? 0} id={id} x={x} />;
}

type Loc = { id: number; name: string; city: string | null; type: string | null };

function MachineFields({ id, x }: { id: number; x?: Machine }) {
  const edit = !!x;
  // In the setup flow after Approve (?next=1) Save / Cancel return to the setup step.
  const back = `/pkg/company/${id}/machines${typeof window !== "undefined" && new URLSearchParams(window.location.search).get("next") === "1" ? "?next=1" : ""}`;
  const [, go] = useLocation();
  const locs = usePkg<Loc[]>(`/pkg/companies/${id}/locations`);
  const s = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  const [name, setName] = useState(x?.name ?? "");
  const [type, setType] = useState<"print" | "aggregation">(x?.type ?? "print");
  const [plant, setPlant] = useState(x?.plant ? String(x.plant.id) : "");
  const [serial, setSerial] = useState(x?.serialNo ?? "");
  const [installed, setInstalled] = useState<Date | null>(x ? dateOf(x.installedOn) : dateOf(todayIso()));
  const [price, setPrice] = useState("");
  const [station, setStation] = useState(s(x?.stationMonthly));
  const [amc, setAmc] = useState(x ? x.amcAmount !== null : true);
  const [amcAmount, setAmcAmount] = useState(s(x?.amcAmount));
  const [amcDue, setAmcDue] = useState<Date | null>(x?.amcNextDue ? dateOf(x.amcNextDue) : null);
  const [ask, setAsk] = useState<null | "key" | "revoke" | "remove">(null);
  const [shownKey, setShownKey] = useState<string | null>(null);
  const save = usePkgSave(edit ? "PUT" : "POST", edit ? `/pkg/companies/${id}/machines/${x!.id}` : `/pkg/companies/${id}/machines`);
  const keySave = usePkgSave("POST", edit ? `/pkg/companies/${id}/machines/${x!.id}/keys` : "/none");
  const k = x?.keys[0];
  const activeKey = x?.keys.find((y) => !y.revokedAt);
  const revoke = usePkgSave("POST", activeKey ? `/pkg/companies/${id}/keys/${activeKey.id}/revoke` : "/none");
  const remove = usePkgSave("PUT", edit ? `/pkg/companies/${id}/machines/${x!.id}` : "/none");
  const n = parseAmount;
  const valid = !!name.trim() && (edit || !!installed) && (!amc || (n(amcAmount) !== null && !!amcDue));
  // Edit: Save turns on only when something is different from the saved machine.
  const changed = !edit || [
    name.trim() !== x!.name, (plant || null) !== (x!.plant ? String(x!.plant.id) : null), (serial.trim() || null) !== (x!.serialNo ?? null),
    n(station) !== x!.stationMonthly, amc !== (x!.amcAmount !== null),
    amc && n(amcAmount) !== x!.amcAmount, amc && isoOf(amcDue) !== (x!.amcNextDue ?? null),
  ].some(Boolean);
  const ok = valid && changed;

  const submit = () => {
    const amcPart = amc ? { amcAmount: n(amcAmount), amcFirstDue: isoOf(amcDue) } : { amcAmount: null, amcFirstDue: null };
    const body = edit
      ? { name: name.trim(), locationId: plant ? Number(plant) : null, serialNo: serial.trim() || null, stationMonthly: n(station), ...amcPart }
      : { name: name.trim(), type, locationId: plant ? Number(plant) : null, serialNo: serial.trim() || null, installedOn: isoOf(installed), machinePrice: n(price), stationMonthly: n(station), ...amcPart };
    save.mutateAsync(body).then(() => { toast(edit ? "Machine saved." : "Machine added."); go(back); }, () => {});
  };

  return (
    <section className="scr on">
      <FormHeader
        id={id} section="Machines & devices" sectionHref={back} title={edit ? "Edit machine" : "Add machine"} saveLabel="Save machine" onSave={submit} canSave={ok} busy={save.isPending}
        dsc={edit ? `${x!.name}${x!.installedOn ? ` · installed ${date(x!.installedOn)}` : ""}. Price changes apply from the next statement. Make a new key when the PC is replaced. The old key stops at once; other machines keep working.`
          : "Added to this month's statement. Station software is charged for the full month it is installed in."}
      />
      <div className="body pad"><div className="flay" style={{ gridTemplateColumns: "minmax(0px, 1fr)" }}>
        <div className="fcol">
          <SaveError error={save.error} />
          <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Machine</h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff full"><span className="fl">Name <i className="rq">*</i></span><div className="in"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Line 1 printer" /></div></div>
              {edit ? <div className="ff"><span className="fl">Type</span><div className="in trg" style={{ background: "var(--soft2)" }}><b>{TYPE[x!.type] ?? x!.type}</b><span className="hlp">Locked</span></div></div>
                : <div className="ff"><span className="fl">Type <i className="rq">*</i></span><div className="seg"><button className={type === "print" ? "on" : undefined} onClick={() => setType("print")}>Print station</button><button className={type === "aggregation" ? "on" : undefined} onClick={() => setType("aggregation")}>Aggregation station</button></div></div>}
              <div className="ff"><span className="fl">Plant <span className="opt">Optional</span><span className="dsc">From the company's locations.</span></span>
                <PCombo options={[...(plant ? [{ value: "none", label: "No plant" }] : []), ...(locs.data ?? []).map((l) => ({ value: String(l.id), label: l.name, sub: l.city ?? undefined }))]} value={plant} onChange={(v) => setPlant(v === "none" ? "" : v)}
                  placeholder={locs.data && !locs.data.length ? "No locations yet" : "Pick a plant"} searchPlaceholder="Search plant" countNoun="plants" countNounOne="plant" emptyText="No plant found" ariaLabel="Plant" />
              </div>
              <div className="ff"><span className="fl">Serial no. <span className="opt">Optional</span></span><div className="in"><input className="mono" value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="e.g. ATM-24-0117" /></div></div>
              {edit ? <div className="ff"><span className="fl">Installed on</span><div className="in trg" style={{ background: "var(--soft2)" }}><b className="num">{date(x!.installedOn)}</b><span className="hlp">Locked, already billed</span></div></div>
                : <div className="ff"><span className="fl">Installed on <i className="rq">*</i></span><PDate value={installed} onChange={setInstalled} ariaLabel="Installed on" /></div>}
            </div></div>
          </section>
          <section className="card"><div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Price and AMC<span className="dsc">{edit ? "The machine price was billed once and cannot change here; use an adjustment if needed." : "As agreed with this company. 0 is allowed."}</span></h3></div></div>
            <div className="fs-b"><div className="grid2">
              {edit ? <div className="ff"><span className="fl">Machine price, one time</span><div className="in trg" style={{ background: "var(--soft2)" }}><b className="num">{inr(x!.machinePrice)}</b><span className="hlp">Locked</span></div></div>
                : <div className="ff"><span className="fl">Machine price, one time</span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="As agreed" /></div></div>}
              <div className="ff"><span className="fl">Station software, per month</span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={station} onChange={(e) => setStation(e.target.value)} placeholder="As agreed" /></div></div>
              <div className="ff"><span className="fl">AMC</span><div className="seg"><button className={amc ? "on" : undefined} onClick={() => setAmc(true)}>Taken</button><button className={!amc ? "on" : undefined} onClick={() => setAmc(false)}>Not taken</button></div></div>
              {amc ? (
                <>
                  <div className="ff"><span className="fl">Amount, per year <i className="rq">*</i></span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={amcAmount} onChange={(e) => setAmcAmount(e.target.value)} placeholder="As agreed" /></div></div>
                  <div className="ff"><span className="fl">{edit ? "Next AMC due on" : "First AMC due on"} <i className="rq">*</i></span><PDate value={amcDue} onChange={setAmcDue} ariaLabel="AMC due on" /></div>
                </>
              ) : null}
            </div></div>
          </section>
          {edit ? (
            <section className="card"><div className="fs-h"><span className="fs-n">3</span><div className="fs-t"><h3>Station key<span className="dsc">The station software signs in with this key. It is shown only once, when it is made. Checking the key on the station comes with the new station software.</span></h3></div></div>
              <div className="fs-b"><div className="mr" style={{ padding: 0 }}>
                <div className="t"><b>{!k ? "No key yet" : activeKey ? "Key active" : "Key revoked"}</b><span>{k ? `Made ${date(k.createdAt)} · starts ${k.prefix}… · ${k.lastUsedAt ? `last used ${dateTime(k.lastUsedAt)}` : "not used yet"}${k.revokedAt ? ` · revoked ${date(k.revokedAt)}` : ""}` : "Make a key so the station software can sign in."}</span></div>
                <button className="btn2 sm" onClick={() => setAsk("key")}><I n="refresh" />{k ? "Make new key" : "Make key"}</button>
                {activeKey ? <button className="btn3 sm" onClick={() => setAsk("revoke")}><I n="x" />Revoke key</button> : null}
              </div></div>
            </section>
          ) : null}
          {edit ? (
            <section className="card"><div className="fs-h"><div className="fs-t"><h3>Remove machine<span className="dsc">For a machine taken back. Its station key stops at once. Its history and past statements stay.</span></h3></div><button className="btn3 sm" style={{ marginLeft: "auto" }} onClick={() => setAsk("remove")}><I n="x" />Remove machine</button></div></section>
          ) : null}
        </div>
      </div></div>
      {ask === "key" ? <Confirm title={`${k ? "Make a new key" : "Make a key"} for ${x!.name}?`} text={k ? "The old key stops at once. The new key is shown once; copy it into the station software." : "The key is shown once; copy it into the station software."} okLabel="Make key" okIcon="key"
        onOk={() => keySave.mutateAsync({}).then((r: any) => setShownKey(r.key))} onClose={() => setAsk(null)} /> : null}
      {ask === "revoke" ? <Confirm title="Revoke this key?" text="The station using it stops signing in at once. You can make a new key later." okLabel="Revoke key" okIcon="x" danger reason="optional" reasonPlaceholder="e.g. PC replaced"
        onOk={(why) => revoke.mutateAsync(why ? { reason: why } : {}).then(() => toast("Key revoked."))} onClose={() => setAsk(null)} /> : null}
      {ask === "remove" ? <Confirm title={`Remove ${x!.name}?`} text="Station software stops being billed from next month and its key stops now. This cannot be undone here." okLabel="Remove machine" okIcon="x" danger reason="optional" reasonPlaceholder="e.g. Machine taken back"
        onOk={(why) => remove.mutateAsync({ remove: true, ...(why ? { reason: why } : {}) }).then(() => { toast("Machine removed."); go(back); })} onClose={() => setAsk(null)} /> : null}
      {shownKey ? <KeyShown title={`New station key · ${x!.name}`} keyText={shownKey} onClose={() => setShownKey(null)} /> : null}
    </section>
  );
}
