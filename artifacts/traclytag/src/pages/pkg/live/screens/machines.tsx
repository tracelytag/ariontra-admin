/** Packages (live): 10. Machines & devices, 11. Add machine, 12. Edit machine + station key. Saving in Phase 3. */
import { useState } from "react";
import { usePkg, type MachinesResp, type PackageResp } from "../api";
import { date, dateTime, inr, num } from "../fmt";
import { CompanyHeader, FormHeader, I, LaterNote, PageState, RowsState, SAVE_LATER } from "../ui";
import { Link } from "wouter";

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

  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="machines" />
      {!m.data || !p.data ? <PageState loading={m.isLoading || p.isLoading} error={m.error || p.error} /> : (
        <div className="body pad"><div className="flay">
          <div className="fcol">
            <section className="card">
              <div className="fs-h"><div className="fs-t"><h3>Machines<span className="dsc">Each machine: price (one time), station software per month (from the month it was installed, full month), AMC and its station key.</span></h3></div>{legacy ? null : <Link className="btn sm" style={{ marginLeft: "auto" }} href={`/pkg/company/${id}/machines/new`}><I n="plus" />Add machine</Link>}</div>
              <div className="tw" style={{ border: 0, borderRadius: 0 }}><table><thead><tr><th>Machine</th><th className="money">Station software</th><th>AMC</th><th>Station key</th><th /></tr></thead><tbody>
                {machines.map((x) => {
                  const ks = keyState(x.keys[0]);
                  return (
                    <tr key={x.id} style={x.status !== "active" ? { background: "var(--soft)" } : undefined}>
                      <td style={{ whiteSpace: "nowrap" }}><div className="nm"><span className="ini"><I n="prn" s={false} /></span><div>
                        <b>{x.name}<span className="dsc">{[TYPE[x.type] ?? x.type, x.serialNo ? `serial ${x.serialNo}` : null, x.installedOn ? `installed ${date(x.installedOn)}` : null, x.machinePrice !== null ? `machine price ${inr(x.machinePrice)}, one time` : null].filter(Boolean).join(" · ")}</span></b>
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
          </div>
          <aside className="rail">
            <div className="card rc"><h5>This company</h5>
              <div className="sumr"><span>Machines</span><b>{num(active.length)}</b></div>
              <div className="sumr"><span>Station software</span><b>{inr(active.reduce((s, x) => s + (x.stationMonthly ?? 0), 0))} / month</b></div>
              <div className="sumr"><span>Next AMC due</span><b className="num">{nextAmc ? date(nextAmc) : "—"}</b></div>
            </div>
          </aside>
        </div></div>
      )}
    </section>
  );
}

/** Add machine (no machineId) or Edit machine. */
export function MachineForm({ id, machineId }: { id: number; machineId?: number }) {
  const m = usePkg<MachinesResp>(machineId ? `/pkg/companies/${id}/machines` : null);
  const x = machineId ? m.data?.machines.find((y) => y.id === machineId) : undefined;
  const [type, setType] = useState<"print" | "aggregation">("print");
  const [amc, setAmc] = useState<boolean | null>(null);
  const amcOn = amc ?? (x ? x.amcAmount !== null : true);
  const back = `/pkg/company/${id}/machines`;
  const edit = !!machineId;

  if (edit && !m.data) return <section className="scr on"><FormHeader id={id} section="Machines & devices" sectionHref={back} title="Edit machine" dsc="" saveLabel="Save machine" /><PageState loading={m.isLoading} error={m.error} /></section>;
  if (edit && !x) return <section className="scr on"><FormHeader id={id} section="Machines & devices" sectionHref={back} title="Edit machine" dsc="" saveLabel="Save machine" /><PageState error={{ status: 404, data: { error: "This machine was not found for this company." } }} /></section>;
  const k = x?.keys[0];

  return (
    <section className="scr on">
      <FormHeader
        id={id} section="Machines & devices" sectionHref={back} title={edit ? "Edit machine" : "Add machine"} saveLabel="Save machine"
        dsc={edit ? `${x!.name}${x!.installedOn ? ` · installed ${date(x!.installedOn)}` : ""}. Price changes apply from the next statement. Make a new key when the PC is replaced. The old key stops at once; other machines keep working.`
          : "Added to this month's statement. Station software is charged for the full month it is installed in."}
      />
      <div className="body pad"><div className="flay" style={{ gridTemplateColumns: "minmax(0px, 1fr)" }}>
        <div className="fcol" key={x?.id ?? 0}>
          <LaterNote />
          <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Machine</h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff full"><span className="fl">Name <i className="rq">*</i></span><div className="in"><input defaultValue={x?.name ?? ""} placeholder="e.g. Line 1 printer" /></div></div>
              {edit ? <div className="ff"><span className="fl">Type</span><div className="in trg" style={{ background: "var(--soft2)" }}><b>{TYPE[x!.type] ?? x!.type}</b><span className="hlp">Locked</span></div></div>
                : <div className="ff"><span className="fl">Type <i className="rq">*</i></span><div className="seg"><button className={type === "print" ? "on" : undefined} onClick={() => setType("print")}>Print station</button><button className={type === "aggregation" ? "on" : undefined} onClick={() => setType("aggregation")}>Aggregation station</button></div></div>}
              <div className="ff"><span className="fl">Plant <i className="rq">*</i></span><div className="in trg" style={{ background: "var(--soft2)" }}><span>{x?.plant?.name ?? "Picked from the company's locations"}</span><I n="down" /></div></div>
              <div className="ff"><span className="fl">Serial no. <span className="opt">Optional</span></span><div className="in"><input className="mono" defaultValue={x?.serialNo ?? ""} placeholder="e.g. ATM-24-0117" /></div></div>
              {edit ? <div className="ff"><span className="fl">Installed on</span><div className="in trg" style={{ background: "var(--soft2)" }}><b className="num">{date(x!.installedOn)}</b><span className="hlp">Locked, already billed</span></div></div>
                : <div className="ff"><span className="fl">Installed on <i className="rq">*</i></span><div className="in trg"><input className="num" placeholder="DD/MM/YYYY" aria-label="Installed on" /><I n="cal" style={{ color: "var(--muted)" }} /></div></div>}
            </div></div>
          </section>
          <section className="card"><div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Price and AMC<span className="dsc">{edit ? "The machine price was billed once and cannot change here; use an adjustment if needed." : "As agreed with this company. 0 is allowed."}</span></h3></div></div>
            <div className="fs-b"><div className="grid2">
              {edit ? <div className="ff"><span className="fl">Machine price, one time</span><div className="in trg" style={{ background: "var(--soft2)" }}><b className="num">{inr(x!.machinePrice)}</b><span className="hlp">Locked</span></div></div>
                : <div className="ff"><span className="fl">Machine price, one time</span><div className="in"><span className="hlp">₹</span><input placeholder="As agreed" /></div></div>}
              <div className="ff"><span className="fl">Station software, per month</span><div className="in"><span className="hlp">₹</span><input defaultValue={val(x?.stationMonthly)} placeholder="As agreed" /></div></div>
              <div className="ff"><span className="fl">AMC</span><div className="seg"><button className={amcOn ? "on" : undefined} onClick={() => setAmc(true)}>Taken</button><button className={!amcOn ? "on" : undefined} onClick={() => setAmc(false)}>Not taken</button></div></div>
              {amcOn ? (
                <>
                  <div className="ff"><span className="fl">Amount, per year</span><div className="in"><span className="hlp">₹</span><input defaultValue={val(x?.amcAmount)} placeholder="As agreed" /></div></div>
                  <div className="ff"><span className="fl">{edit ? "Next AMC due on" : "First AMC due on"}</span><div className="in trg"><input className="num" defaultValue={x?.amcNextDue ? date(x.amcNextDue) : ""} placeholder="DD/MM/YYYY" aria-label="AMC due on" /><I n="cal" style={{ color: "var(--muted)" }} /></div></div>
                </>
              ) : null}
            </div></div>
          </section>
          {edit ? (
            <section className="card"><div className="fs-h"><span className="fs-n">3</span><div className="fs-t"><h3>Station key<span className="dsc">The station software signs in with this key. It is shown only once, when it is made.</span></h3></div></div>
              <div className="fs-b"><div className="mr" style={{ padding: 0 }}>
                <div className="t"><b>{!k ? "No key yet" : k.revokedAt ? "Key revoked" : "Key active"}</b><span>{k ? `Made ${date(k.createdAt)} · starts ${k.prefix}… · ${k.lastUsedAt ? `last used ${dateTime(k.lastUsedAt)}` : "not used yet"}` : "Make a key so the station software can sign in."}</span></div>
                <button className="btn2 sm" disabled title={SAVE_LATER}><I n="refresh" />Make new key</button>
                <button className="btn3 sm" disabled title={SAVE_LATER}><I n="x" />Revoke key</button>
              </div></div>
            </section>
          ) : null}
        </div>
      </div></div>
    </section>
  );
}
