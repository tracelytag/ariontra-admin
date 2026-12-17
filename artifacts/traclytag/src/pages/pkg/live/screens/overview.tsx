/** Packages (live): 15. Billing for all companies, 16. Emails (real log + example of each email). */
import { useState } from "react";
import { Link } from "wouter";
import { usePkg, type BillingOverviewResp, type EmailsResp } from "../api";
import { date, dateTime, inr, num, monthName, EMAIL_KINDS } from "../fmt";
import { CompaniesHeader, Ini, PackageChip, Pager, RowsState } from "../ui";

const BILL_FILTERS: [string, string][] = [["", "All"], ["due", "Balance due"], ["pack", "Pack 80%+"], ["amc", "AMC due"], ["ending", "Ending soon"], ["nodeal", "Prices not set"]];

export function BillingAll() {
  const { data, isLoading, error } = usePkg<BillingOverviewResp>("/pkg/billing");
  const [f, setF] = useState("");
  const amcBy = new Map<number, BillingOverviewResp["amcDueThisMonth"]>();
  for (const a of data?.amcDueThisMonth ?? []) amcBy.set(a.companyId, [...(amcBy.get(a.companyId) ?? []), a]);
  const rows = (data?.companies ?? []).filter((c) =>
    f === "due" ? c.balance > 0 : f === "pack" ? (c.thisMonth?.packUsedPct ?? 0) >= 80 : f === "amc" ? amcBy.has(c.id) : f === "ending" ? c.state === "ending" : f === "nodeal" ? !c.dealSet : true);

  return (
    <section className="scr on">
      <CompaniesHeader tab="billing" />
      <div className="body pad" style={{ paddingTop: 16, display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="ph-r" style={{ alignItems: "center" }}>
          <div className="seg">{BILL_FILTERS.map(([k, l]) => <button key={k} className={f === k ? "on" : undefined} onClick={() => setF(k)}>{l}</button>)}</div>
          {data ? <span className="hlp">Billed {inr(data.totals.billed)} · paid {inr(data.totals.paid)} · due <b style={{ color: "var(--navy)" }}>{inr(data.totals.due)}</b></span> : null}
        </div>
        <div>
          <div className="tw"><table className="cmp">{/* QC 17/12/2026: was minWidth 1000, which cut the action column at 1366 */}
            <thead><tr><th>Company</th><th>Package</th><th className="money">QR this month</th><th className="money">{data ? `${monthName(data.month).split(" ")[0]} so far` : "This month"}</th><th className="money">Balance due</th><th>Attention</th><th /></tr></thead>
            <tbody>
              {rows.map((c) => {
                const amc = amcBy.get(c.id);
                return (
                  <tr key={c.id}>
                    <td><div className="nm"><Ini name={c.name} /><div><b>{c.name}</b><span>{c.validTo ? `Valid till ${date(c.validTo)}` : ""}</span></div></div></td>
                    <td><PackageChip p={c.package} /></td>
                    <td className="money">{c.thisMonth ? <>{num(c.thisMonth.codes)}{c.thisMonth.packUsedPct !== null ? <div className="hlp" style={c.thisMonth.packUsedPct >= 80 ? { color: "var(--wa)" } : undefined}>{c.thisMonth.packUsedPct}% of pack</div> : null}</> : "—"}</td>
                    <td className="money">{c.thisMonth ? inr(c.thisMonth.subtotal) : "—"}</td>
                    <td className="money">{!c.dealSet ? "—" : c.balance > 0 ? <b style={{ color: "var(--wa)" }}>{inr(c.balance)}</b> : inr(c.balance)}</td>
                    <td>
                      {!c.dealSet ? <span className="chip c-wa">Prices not set</span>
                        : c.state === "expired" ? <span className="chip c-bad">Expired</span>
                        : c.codesStopped ? <span className="chip c-bad">Codes stopped</span>
                        : c.state === "ending" ? <span className="chip c-wa">Ends {date(c.validTo)}</span>
                        : (c.thisMonth?.packUsedPct ?? 0) >= 80 ? <span className="chip c-wa">Pack {c.thisMonth!.packUsedPct}%</span>
                        : amc ? <span className="chip c-wa">AMC due {date(amc[0]!.due).slice(0, 5)}</span>
                        : <span className="chip c-ne">—</span>}
                    </td>
                    <td className="r" style={{ whiteSpace: "nowrap" }}><Link href={`/pkg/company/${c.id}/billing`}>{c.dealSet ? "Open ›" : "Set prices ›"}</Link></td>
                  </tr>
                );
              })}
              <RowsState
                cols={7} loading={isLoading} error={error} empty={!!data && rows.length === 0}
                emptyTitle={f ? "No companies in this filter" : "No companies with a package yet"}
                emptyText={f ? "Nothing needs attention here." : "Legacy companies are not billed here. Give a company a package and its prices first."}
                action={f ? <button className="btn2 sm" onClick={() => setF("")}>Reset filters</button> : null}
              />
            </tbody>
          </table></div>
          {rows.length ? <Pager page={1} pages={1} total={rows.length} word={["company", "companies"]} onPage={() => {}} /> : null}
        </div>
      </div>
    </section>
  );
}

const KINDS: [string, string][] = [["", "All"], ...Object.entries(EMAIL_KINDS)];

export function Emails() {
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const [ex, setEx] = useState("ok");
  const q = new URLSearchParams({ page: String(page), pageSize: "25", ...(kind ? { kind } : {}) });
  const { data, isLoading, error } = usePkg<EmailsResp>(`/pkg/emails?${q}`);
  return (
    <section className="scr on">
      <CompaniesHeader tab="emails" />
      <div className="body pad" style={{ paddingTop: 16, display: "flex", flexDirection: "column", gap: 16 }}>
        <section className="card">
          <div className="fs-h"><div className="fs-t"><h3>Emails sent<span className="dsc">Every email the packages system sends: to whom, when and whether it went out. Sent from info@ariontra.com.</span></h3></div></div>
          <div className="fs-b" style={{ paddingBottom: 0 }}><div className="seg">{KINDS.map(([k, l]) => <button key={k} className={kind === k ? "on" : undefined} onClick={() => { setKind(k); setPage(1); }}>{l}</button>)}</div></div>
          <div className="tw" style={{ border: 0, borderRadius: 0 }}><table>
            <thead><tr><th>Sent</th><th>Company</th><th>Email</th><th>To</th><th>Status</th></tr></thead>
            <tbody>
              {(data?.items ?? []).map((e) => (
                <tr key={e.id}>
                  <td className="num">{dateTime(e.at)}</td><td>{e.company ?? "—"}</td>
                  <td><b style={{ fontWeight: 600, color: "var(--navy)" }}>{EMAIL_KINDS[e.kind] ?? e.kind}</b><div className="hlp">{e.subject}</div></td>
                  <td>{e.to}</td>
                  <td>{e.status === "sent" ? <span className="chip c-ok"><span className="d" />Sent</span> : <span className="chip c-bad" title={e.error ?? undefined}><span className="d" />Failed</span>}</td>
                </tr>
              ))}
              <RowsState
                cols={5} loading={isLoading} error={error} empty={!!data && data.items.length === 0}
                emptyTitle={kind ? "No emails of this kind" : "No emails sent yet"} emptyText={kind ? "Try another kind." : "Emails start with approvals and statements."}
                action={kind ? <button className="btn2 sm" onClick={() => setKind("")}>Reset filters</button> : null}
              />
            </tbody>
          </table></div>
          {data && data.total > 0 ? <Pager page={data.page} pages={data.pages} total={data.total} word={["email", "emails"]} onPage={setPage} /> : null}
        </section>
        <section className="card">
          <div className="fs-h"><div className="fs-t"><h3>What the company gets<span className="dsc">Example of each email. The real one has the company's own name, dates and amounts.</span></h3></div></div>
          <div className="fs-b">
            <div className="seg" style={{ marginBottom: 16 }}>{[["ok", "Approved"], ["no", "Not approved"], ["st", "Monthly statement"], ["ex", "Ending soon"]].map(([k, l]) => <button key={k} className={ex === k ? "on" : undefined} onClick={() => setEx(k!)}>{l}</button>)}</div>
            <div style={{ maxWidth: 720 }}>
              {ex === "ok" ? <Mail to="the company Admin" subject="Your ARIONTRA account is ready" body={<><p>Hello [name],</p><p>[Company] is approved on the <b>[package]</b> package, valid from [start] to [end].</p><p>Sign in with [login email]. You can see your package any time in Settings → Your package.</p></>} />
                : ex === "no" ? <Mail to="the person who signed up" subject="Your ARIONTRA request was not approved" body={<><p>Hello [name],</p><p>Thank you for signing up [Company]. We could not approve the request this time.</p><p><b>Reason:</b> [your reason]</p></>} />
                : ex === "st" ? <Mail to="the company Admin" subject="ARIONTRA statement · [month] · [total]" foot="Sent on the 1st of every month. Only the company Admin gets it." body={<><p>Hello [name],</p><p>Your statement for [month] is ready: QR made, total before GST, GST 18% (approx), total with GST and the balance due today.</p><p>The PDF is attached. The GST invoice comes separately from Unique Techno Mech.</p></>} />
                : <Mail to="the company Admin" subject="Your ARIONTRA package ends on [end date]" foot="Sent 30, 7 and 1 day before the end date." body={<><p>Hello [name],</p><p>Your [package] package ends on <b>[end date]</b>. After that you can still sign in and see your data, but new codes stop until it is renewed.</p><p>To renew, call or WhatsApp +91 83208 06645.</p></>} />}
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}

function Mail({ to, subject, body, foot = "ARIONTRA · WhatsApp +91 83208 06645" }: { to: string; subject: string; body: React.ReactNode; foot?: string }) {
  return <div className="mail"><div className="mh"><span>To <b>{to}</b></span><span>Subject <b>{subject}</b></span></div><div className="mb">{body}</div><div className="mf">{foot}</div></div>;
}
