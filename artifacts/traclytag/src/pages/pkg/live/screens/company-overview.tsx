/**
 * Packages (live): company Overview tab (owner, 17/12/2026: "everything the company has, in one place").
 * One look at the package, validity, limits use, prices, this month's QR codes, machines and AMC, extras, balance and
 * contract. Read only; every card links to the tab where it is changed. No new API: the same calls the other tabs use.
 * Since 17/12/2026 (owner: "Overview and Company details, both?") the company's identity cards (name, tax, GS1, domain,
 * contract) are at the bottom of this page, editable in place; the separate Company details tab is gone.
 */
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useDeleteCompany, getListCompaniesQueryKey } from "@workspace/api-client-react";
import { usePkg, type BillingResp, type MachinesResp, type PackageResp, type LimitKey } from "../api";
import { date, inr, monthName, num } from "../fmt";
import { CompanyHeader, Confirm, I, PageState, toast, useCompany, Wrap } from "../ui";
import { dealLines } from "./billing";
// import { QrCodesCard } from "./codes"; (QC 17/12/2026: Billing tab only)
import { CompanyDetailsCards, ReadyCard } from "./details";

const LIMITS: [LimitKey, string][] = [["products", "Products"], ["skus", "SKUs"], ["users", "Users"], ["plants", "Plants"]];
const TYPE: Record<string, string> = { print: "Print station", aggregation: "Aggregation station" };

function Head({ title, dsc, href, link }: { title: string; dsc?: string; href: string; link: string }) {
  return (
    <div className="fs-h"><div className="fs-t"><h3>{title}{dsc ? <span className="dsc">{dsc}</span> : null}</h3></div>
      <Link className="btn2 sm" style={{ marginLeft: "auto" }} href={href}>{link} ›</Link></div>
  );
}

export function CompanyOverview({ id }: { id: number }) {
  const c = useCompany(id);
  const p = usePkg<PackageResp>(`/pkg/companies/${id}/package`);
  const b = usePkg<BillingResp>(`/pkg/companies/${id}/billing`);
  const m = usePkg<MachinesResp>(`/pkg/companies/${id}/machines`);
  const ready = c.data && p.data && b.data && m.data;
  const base = `/pkg/company/${id}`;

  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="overview" />
      {!ready ? <PageState loading={c.isLoading || p.isLoading || b.isLoading || m.isLoading} error={c.error || p.error || b.error || m.error} /> : (() => {
        const pk = p.data!;
        const bill = b.data!;
        const co = c.data!;
        const machines = m.data!.machines.filter((x) => x.status === "active");
        const deal = bill.currentDeal ?? bill.upcomingDeal;
        const extras = bill.extras.filter((e) => e.active);
        const amcNext = machines.filter((x) => x.amcNextDue).sort((x, y) => String(x.amcNextDue).localeCompare(String(y.amcNextDue)))[0];
        return (
          <div className="body pad"><div className="flay">
            <div className="fcol">
              {pk.legacy ? (
                <section className="card">
                  <Head title="Legacy company" dsc="No package yet: it works as today. Give it a package to set limits, prices and billing." href={`${base}/package`} link="Give a package" />
                </section>
              ) : (
                <>
                  <section className="card">
                    <Head title="Package and limits" dsc="A full limit only stops new items." href={`${base}/package`} link="Change" />
                    <div className="fs-b"><div className="facts">
                      <div className="fact"><small>Package</small><b>{pk.package.name ?? "—"}{pk.package.changes ? ` + ${pk.package.changes} change${pk.package.changes > 1 ? "s" : ""}` : ""}</b></div>
                      <div className="fact"><small>Valid</small><b className="num">{date(pk.validFrom)} – {date(pk.validTo)}</b></div>
                      <div className="fact"><small>Days left</small><b className="num" style={pk.daysLeft !== null && pk.daysLeft <= 15 ? { color: "var(--wa)" } : undefined}>{pk.daysLeft === null ? "—" : pk.daysLeft < 0 ? "Ended" : num(pk.daysLeft)}</b></div>
                      <div className="fact"><small>Modules on</small><b className="num">{pk.modules.filter((x) => x.on).length} of {pk.modules.length}</b></div>
                      <div className="fact"><small>Code generation</small><b style={pk.codesStopped ? { color: "var(--bad)" } : undefined}>{pk.codesStopped ? "Stopped" : "On"}</b></div>
                      <div className="fact"><small>Billing seen by users</small><b>{pk.billingVisibleToUsers ? "Yes" : "Admin only"}</b></div>
                    </div>
                    <div className="kv lims4">
                      {LIMITS.map(([k, label]) => {
                        const l = pk.limits[k];
                        const pct = l.limit ? Math.min(100, Math.round((l.used / l.limit) * 100)) : 0;
                        return (
                          <div key={k}><small>{label}</small><b className="num">{num(l.used)}<span className="of"> / {l.limit === null ? "No limit" : num(l.limit)}</span></b>
                            {l.limit !== null ? <div className={l.full ? "bar b" : pct >= 80 ? "bar w" : "bar"} style={{ marginTop: 8 }}><i style={{ width: `${pct}%` }} /></div> : null}</div>
                        );
                      })}
                    </div></div>
                  </section>

{/* QC 17/12/2026: limits moved into the Package card (was its own card). */}

                  <section className="card">
                    <Head title="Prices and this month" dsc={bill.upcomingDeal && bill.currentDeal ? `New prices from ${date(bill.upcomingDeal.effectiveFrom)}.` : undefined} href={`${base}/billing/deal`} link={bill.dealSet ? "Change" : "Set prices"} />
                    <div className="fs-b">
                      {deal ? (
                        <div className="facts">
                          {dealLines(deal).filter(([k]) => k !== "Stations").map(([k, v]) => <div key={k} className="fact"><small>{k === "Since" && !bill.currentDeal ? "Starts" : k}</small><b className="num">{v}</b></div>)}
                        </div>
                      ) : <div className="note n-wa"><I n="warn" /><span>Prices not set. Until they are, no statement is made.</span></div>}
                      {/* This month in one line (QC 17/12/2026: was the full QR codes card, which is on the Billing tab). */}
                      <div className="month-line">
                        <span><b>{monthName(bill.current.month)} so far</b></span>
                        <span><b className="num">{num(bill.current.codes)}</b> QR codes{bill.current.packSize ? ` of ${num(bill.current.packSize)} pack` : ""}</span>
                        <span>{bill.current.status === "ok" ? <><b className="num">{inr(bill.current.subtotal)}</b> before GST</> : "Not billed"}</span>
                        <Link href={`${base}/billing/codes`}>Day by day ›</Link>
                      </div>
                    </div>
                  </section>
                </>
              )}

              {/* <QrCodesCard id={id} />  QC 17/12/2026: on the Billing tab only; one line in Prices above. */}

              <section className="card">
                <Head title="Machines and AMC" dsc={machines.length ? `${machines.length} machine${machines.length > 1 ? "s" : ""}${amcNext ? ` · next AMC ${date(amcNext.amcNextDue)} (${amcNext.name})` : ""}` : undefined} href={`${base}/machines`} link={machines.length ? "Open" : "Add machine"} />
                {machines.length ? (
                  <div className="tw" style={{ border: 0, borderRadius: 0 }}><table>
                    <thead><tr><th>Machine</th><th className="money">Machine price</th><th className="money">Station software</th><th>AMC</th></tr></thead>
                    <tbody>{machines.map((x) => (
                      <tr key={x.id}>
                        <td><div className="nm"><div><b>{x.name}</b><span>{[TYPE[x.type] ?? x.type, x.plant?.name, x.installedOn ? `installed ${date(x.installedOn)}` : null].filter(Boolean).join(" · ")}</span></div></div></td>
                        <td className="money">{x.machinePrice === null ? "—" : inr(x.machinePrice)}</td>
                        <td className="money">{x.stationMonthly === null ? "—" : `${inr(x.stationMonthly)} / month`}</td>
                        <td>{x.amcAmount === null ? <span className="hlp">Not taken</span> : <>{inr(x.amcAmount)} / year<div className="hlp" style={x.amcDueThisMonth ? { color: "var(--wa)" } : undefined}>Due {date(x.amcNextDue)}</div></>}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                ) : <div className="fs-b"><p className="hlp" style={{ margin: 0 }}>No machines. Add one if you give this company hardware.</p></div>}
              </section>

              {extras.length ? (
                <section className="card">
                  <Head title="Extras" dsc="Running now." href={`${base}/billing`} link="Open" />
                  <div className="fs-b">{extras.map((e) => <div key={e.id} className="sumr"><span>{e.label}{e.endDate ? ` · till ${date(e.endDate)}` : ""}</span><b className="num">{inr(e.amount)} / {e.frequency === "yearly" ? "year" : "month"}</b></div>)}</div>
                </section>
              ) : null}

              <CompanyDetailsCards id={id} c={co} one />
              {/* Delete (QC 17/12/2026: it was only on the old Companies page). Same DELETE /api/companies/:id, at the bottom
                  of the company, not on every list row, with a confirm that says all data goes. */}
              <DeleteCompany id={id} name={co.name} />
            </div>

            <aside className="rail">
              <div className="card rc"><h5>Money</h5>
                <div className="sumr"><span>Billed</span><b className="num">{inr(bill.billed)}</b></div>
                <div className="sumr"><span>Paid</span><b className="num">{inr(bill.paid)}</b></div>
                <div className="sumr"><span>Balance due</span><b className="num" style={bill.balance > 0 ? { color: "var(--wa)" } : undefined}>{inr(bill.balance)}</b></div>
                <Link className="btn2 wide" style={{ marginTop: 12 }} href={`${base}/billing`}>Open billing ›</Link>
              </div>
              <ReadyCard c={co} />
              {co.admin ? (
                <div className="card rc"><h5>Company Admin</h5>
                  <div className="sumr"><span>Name</span><b>{co.admin.fullName || co.admin.username}</b></div>
                  <div className="sumr"><span>Email</span><b><Wrap text={co.admin.email} /></b></div>
                  {co.admin.phone ? <div className="sumr"><span>Phone</span><b>{co.admin.phone}</b></div> : null}
                </div>
              ) : null}
            </aside>
          </div></div>
        );
      })()}
    </section>
  );
}

function DeleteCompany({ id, name }: { id: number; name: string }) {
  const [ask, setAsk] = useState(false);
  const del = useDeleteCompany();
  const qc = useQueryClient();
  const [, go] = useLocation();
  return (
    <section className="card danger-zone">
      <div className="fs-h"><div className="fs-t"><h3>Delete company<span className="dsc">Permanently deletes {name} and all its data: products, batches, codes, users, billing. It cannot be undone.</span></h3></div>
        <button className="btn3 sm" style={{ marginLeft: "auto" }} onClick={() => setAsk(true)}><I n="x" />Delete company</button></div>
      {ask ? (
        <Confirm danger title={`Delete ${name}?`} okLabel="Delete" okIcon="x"
          text="This permanently deletes the company and all its data. It cannot be undone."
          onOk={() => del.mutateAsync({ id }).then(() => {
            qc.invalidateQueries({ queryKey: ["pkg"] });
            qc.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
            toast(`${name} deleted.`);
            go("/pkg");
          })}
          onClose={() => setAsk(false)} />
      ) : null}
    </section>
  );
}
