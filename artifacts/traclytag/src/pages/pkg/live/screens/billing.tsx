/** Packages (live): 6. Billing (+ statement), 7. Record payment, 8. Add adjustment, 9. Change deal. Saving in Phase 3. */
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { usePkg, type BillingResp, type StatementResp, type Deal, type PackageResp } from "../api";
import { date, inr, monthName, rate, num, PAY_MODES } from "../fmt";
import { CompanyHeader, FormHeader, I, LaterNote, PageState, RowsState, SAVE_LATER } from "../ui";

/** This month and the 1st of next month, in India time. */
function months() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const [y, m] = today.split("-").map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { thisMonth: today.slice(0, 7), nextMonth: next, nextFirst: `${next}-01` };
}

function dealLines(d: Deal | null): [string, string][] {
  if (!d) return [];
  const out: [string, string][] = [["Software", d.softwareMonthly === null ? "Not set" : `${inr(d.softwareMonthly)} / month`]];
  if (d.codeMode === "pack") {
    out.push(["QR pack", `${num(d.packSize)} = ${inr(d.packPrice)} / month`], ["Extra code", rate(d.extraCodeRate)]);
  } else out.push(["QR codes", `${rate(d.perCodeRate)} per code`]);
  out.push(["Stations", "On Machines tab"], ["Since", date(d.effectiveFrom)]);
  return out;
}

export function Statement({ id, month }: { id: number; month: string }) {
  return <Billing id={id} open={month} />;
}

export function Billing({ id, open }: { id: number; open?: string }) {
  const b = usePkg<BillingResp>(`/pkg/companies/${id}/billing`);
  const p = usePkg<PackageResp>(`/pkg/companies/${id}/package`);
  const [, go] = useLocation();
  const { thisMonth } = months();
  const data = b.data;
  const legacy = p.data?.legacy;

  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="billing" />
      {!data || !p.data ? <PageState loading={b.isLoading || p.isLoading} error={b.error || p.error} /> : (
        <div className="body pad">
          <div className="flay">
            <div className="fcol">
              {legacy ? (
                <section className="card"><div className="fs-h"><div className="fs-t"><h3>Legacy company<span className="dsc">No package and no deal yet, so no statement is made. Billing starts when you give it a package and set the deal.</span></h3></div></div></section>
              ) : (
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>{monthName(thisMonth)} so far<span className="dsc">The running bill for this month is worked out from Generate codes, the deal and the machines once monthly statements start (billing phase). Nothing is counted yet.</span></h3></div><span className="chip c-ne" style={{ marginLeft: "auto" }}>{data.dealSet ? "Not counted yet" : "Deal not set"}</span></div>
                  {!data.dealSet ? <div className="fs-b"><p className="hlp" style={{ margin: 0 }}>Set the deal first. Until then the company shows “Deal not set” and no statement is made.</p></div> : null}
                </section>
              )}
              <section className="card">
                <div className="fs-h"><div className="fs-t"><h3>Statements<span className="dsc">One per calendar month. Unused pack codes do not carry over. The GST invoice is issued separately by Unique Techno Mech.</span></h3></div>{legacy ? null : <Link className="btn2 sm" style={{ marginLeft: "auto" }} href={`/pkg/company/${id}/billing/adjustment`}><I n="plus" />Add adjustment</Link>}</div>
                <div className="tw" style={{ border: 0, borderRadius: 0 }}><table>
                  <thead><tr><th>Month</th><th className="money">Before GST</th><th className="money">With GST (approx)</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {data.statements.map((s) => (
                      <tr key={s.id}>
                        <td><b style={{ color: "var(--navy)" }}>{monthName(s.month)}</b></td>
                        <td className="money">{inr(s.subtotal)}</td>
                        <td className="money"><b style={{ color: "var(--navy)" }}>{inr(s.total)}</b></td>
                        <td className="hlp">{s.status === "final" ? (s.emailedAt ? `Emailed ${date(s.emailedAt)}` : "Final") : "Draft"}</td>
                        <td className="r"><a href="#" onClick={(e) => { e.preventDefault(); go(open === s.month ? `/pkg/company/${id}/billing` : `/pkg/company/${id}/billing/${s.month}`); }}>{open === s.month ? "Close" : "Open"}</a></td>
                      </tr>
                    ))}
                    <RowsState cols={5} empty={data.statements.length === 0} emptyTitle="No statements yet" emptyText="The first statement is made on the 1st of the month after the deal starts." />
                  </tbody>
                </table></div>
                {open ? <StatementPanel id={id} month={open} /> : null}
              </section>
              <section className="card">
                <div className="fs-h"><div className="fs-t"><h3>Payments received<span className="dsc">The company Admin always sees Settings → Billing. Admin decides if other users see it.</span></h3></div></div>
                <div className="tw" style={{ border: 0, borderRadius: 0 }}><table>
                  <thead><tr><th>Date</th><th className="money">Amount</th><th>Mode</th><th>Reference</th><th>Recorded by</th></tr></thead>
                  <tbody>
                    {data.payments.map((x) => (
                      <tr key={x.id}><td className="num">{date(x.receivedOn)}</td><td className="money"><b style={{ color: "var(--ok)" }}>{inr(x.amount)}</b></td><td>{PAY_MODES[x.mode] ?? x.mode}</td><td className="mono">{x.reference ?? "—"}</td><td className="hlp">{x.by ?? "—"}</td></tr>
                    ))}
                    <RowsState cols={5} empty={data.payments.length === 0} emptyTitle="No payments yet" emptyText="Payments you record appear here." />
                  </tbody>
                </table></div>
              </section>
              {data.adjustments.length ? (
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>Adjustments<span className="dsc">Discounts (−) and extra charges (+) on a month's statement, before GST.</span></h3></div></div>
                  <div className="tw" style={{ border: 0, borderRadius: 0 }}><table>
                    <thead><tr><th>Month</th><th className="money">Amount</th><th>Reason</th></tr></thead>
                    <tbody>{data.adjustments.map((a) => <tr key={a.id}><td>{monthName(a.month)}</td><td className="money">{inr(a.amount)}</td><td>{a.reason}</td></tr>)}</tbody>
                  </table></div>
                </section>
              ) : null}
            </div>
            <aside className="rail">
              <div className="bal">
                <small>Balance due</small>
                <div className="big num">{inr(data.balance)}</div>
                <small>Billed {inr(data.billed)} − paid {inr(data.paid)} (approx, with GST)</small>
                <div className="row2"><span>Last payment</span><span className="num">{data.payments[0] ? `${inr(data.payments[0].amount)} · ${date(data.payments[0].receivedOn)}` : "None yet"}</span></div>
                {legacy ? null : <Link className="btn" href={`/pkg/company/${id}/billing/payment`}>Record payment</Link>}
              </div>
              {legacy ? null : (
                <div className="card rc">
                  <h5>Deal<span className="dsc">A changed rate asks "from which date". Past months never change.</span></h5>
                  {data.currentDeal ? dealLines(data.currentDeal).map(([k, v]) => <div key={k} className="sumr"><span>{k}</span><b className={k === "Since" ? "num" : undefined}>{v}</b></div>)
                    : <div className="sumr"><span>Deal</span><b style={{ color: "var(--wa)" }}>Not set</b></div>}
                  {data.upcomingDeal ? <p className="hlp" style={{ marginTop: 8 }}>New rates from {date(data.upcomingDeal.effectiveFrom)}.</p> : null}
                  {data.extras.filter((e) => e.active).map((e) => <div key={e.id} className="sumr"><span>{e.label}</span><b>{inr(e.amount)} / {e.frequency === "yearly" ? "year" : "month"}</b></div>)}
                  <Link className="btn2 wide" style={{ marginTop: 12 }} href={`/pkg/company/${id}/billing/deal`}><I n="pen" />{data.dealSet ? "Change deal" : "Set deal"}</Link>
                </div>
              )}
            </aside>
          </div>
        </div>
      )}
    </section>
  );
}

function StatementPanel({ id, month }: { id: number; month: string }) {
  const s = usePkg<StatementResp>(`/pkg/companies/${id}/statements/${month}`);
  return (
    <div className="fs-b" style={{ borderTop: "1px solid var(--line2)" }}>
      {!s.data ? <p className="hlp">{s.isLoading ? "Loading…" : "Could not load this statement."}</p> : (
        <>
          <div className="ph-r" style={{ alignItems: "center" }}><h3 style={{ margin: "0 0 4px", fontSize: 14, color: "var(--navy)" }}>{monthName(month)}</h3><span className="hlp">{s.data.emailedAt ? `Emailed ${date(s.data.emailedAt)}` : "Not emailed yet"}</span><span style={{ flex: 1 }} />
            <button className="btn2 sm" disabled title={SAVE_LATER}><I n="mail" />Email again</button><button className="btn2 sm" disabled title="PDF comes with the billing phase."><I n="dl" />PDF</button></div>
          <table className="stl"><tbody>
            {s.data.lines.map((l, i) => <tr key={i}><td>{l.label}{l.detail ? <small>{l.detail}</small> : null}</td><td className="money">{inr(l.amount)}</td></tr>)}
            {s.data.adjustments.map((a) => <tr key={`a${a.id}`}><td>Adjustment<small>{a.reason}</small></td><td className="money">{inr(a.amount)}</td></tr>)}
            <tr className="gr"><td>Total before GST</td><td className="money">{inr(s.data.subtotal)}</td></tr>
            <tr className="gst"><td>GST 18% (approx)</td><td className="money">{inr(s.data.gst)}</td></tr>
            <tr className="grand"><td>Total with GST (approx)</td><td className="money">{inr(s.data.total)}</td></tr>
          </tbody></table>
        </>
      )}
    </div>
  );
}

export function RecordPayment({ id }: { id: number }) {
  const b = usePkg<BillingResp>(`/pkg/companies/${id}/billing`);
  const [mode, setMode] = useState("upi");
  const [amount, setAmount] = useState("");
  const amt = Number(amount.replace(/,/g, "")) || 0;
  return (
    <section className="scr on">
      <FormHeader id={id} section="Billing" sectionHref={`/pkg/company/${id}/billing`} title="Record payment" dsc="Money received from this company outside the app." saveLabel="Save payment" />
      <div className="body pad"><div className="flay">
        <div className="fcol">
          <LaterNote />
          <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Payment</h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff"><span className="fl">Date received <i className="rq">*</i></span><div className="in trg"><input className="num" placeholder="DD/MM/YYYY" aria-label="Date received" /><I n="cal" style={{ color: "var(--muted)" }} /></div></div>
              <div className="ff"><span className="fl">Amount <i className="rq">*</i></span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={b.data && b.data.balance > 0 ? num(b.data.balance) : "e.g. 20,000"} /></div></div>
              <div className="ff"><span className="fl">Mode <i className="rq">*</i></span><div className="seg">{Object.entries(PAY_MODES).map(([k, v]) => <button key={k} className={mode === k ? "on" : undefined} onClick={() => setMode(k)}>{v}</button>)}</div></div>
              <div className="ff"><span className="fl">UTR / cheque no. <span className="opt">Optional</span></span><div className="in"><input className="mono" placeholder="e.g. 4519 2231 0098" /></div></div>
              <div className="ff full"><span className="fl">Note <span className="opt">Optional</span></span><div className="in"><input placeholder="e.g. Balance for January" /></div></div>
            </div></div>
          </section>
        </div>
        <aside className="rail"><div className="card rc"><h5>After saving<span className="dsc">The company sees this payment in Settings → Billing.</span></h5>
          <div className="sumr"><span>Balance now</span><b className="num">{b.data ? inr(b.data.balance) : "–"}</b></div>
          <div className="sumr"><span>Balance after</span><b className="num" style={{ color: "var(--ok)" }}>{b.data ? inr(Math.round((b.data.balance - amt) * 100) / 100) : "–"}</b></div>
        </div></aside>
      </div></div>
    </section>
  );
}

export function AddAdjustment({ id }: { id: number }) {
  const { thisMonth } = months();
  const [type, setType] = useState<"minus" | "plus">("minus");
  return (
    <section className="scr on">
      <FormHeader id={id} section="Billing" sectionHref={`/pkg/company/${id}/billing`} title="Add adjustment" dsc="A discount or an extra charge on this month's statement. Past statements never change." saveLabel="Save adjustment" />
      <div className="body pad"><div className="flay">
        <div className="fcol">
          <LaterNote />
          <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Adjustment</h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff"><span className="fl">Statement</span><div className="in trg" style={{ background: "var(--soft2)" }}><b>{monthName(thisMonth)}</b><span className="hlp">Open month</span></div></div>
              <div className="ff"><span className="fl">Type <i className="rq">*</i></span><div className="seg"><button className={type === "minus" ? "on" : undefined} onClick={() => setType("minus")}>Discount (−)</button><button className={type === "plus" ? "on" : undefined} onClick={() => setType("plus")}>Extra charge (+)</button></div></div>
              <div className="ff"><span className="fl">Amount, before GST <i className="rq">*</i></span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" placeholder="e.g. 1,500" /></div></div>
              <div className="ff full"><span className="fl">Reason <i className="rq">*</i><span className="dsc">Printed on the statement the company sees.</span></span><div className="in"><input placeholder="e.g. Line 2 down for 6 days" /></div></div>
            </div></div>
          </section>
        </div>
        <aside className="rail"><div className="card rc"><h5>{monthName(thisMonth)}</h5>
          <p className="hlp" style={{ marginTop: 4 }}>GST is worked out after the adjustment.</p></div></aside>
      </div></div>
    </section>
  );
}

export function ChangeDeal({ id }: { id: number }) {
  const b = usePkg<BillingResp>(`/pkg/companies/${id}/billing`);
  const { thisMonth, nextMonth, nextFirst } = months();
  const d = b.data?.currentDeal ?? null;
  const [mode, setMode] = useState<"pack" | "per_code" | null>(null);
  const [from, setFrom] = useState<"next" | "date">("next");
  const m = mode ?? d?.codeMode ?? "pack";
  const val = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  if (!b.data) return <section className="scr on"><FormHeader id={id} section="Billing" sectionHref={`/pkg/company/${id}/billing`} title="Change deal" dsc="" saveLabel="Save deal" /><PageState loading={b.isLoading} error={b.error} /></section>;

  return (
    <section className="scr on">
      <FormHeader id={id} section="Billing" sectionHref={`/pkg/company/${id}/billing`} title={d ? "Change deal" : "Set deal"} dsc="New rates start on the date you pick. Months before it keep the old rates." saveLabel="Save deal" />
      <div className="body pad"><div className="flay">
        <div className="fcol" key={d?.id ?? 0}>
          <LaterNote />
          <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Rates<span className="dsc">Prices are agreed per company. PDF list prices are only hints.</span></h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff"><span className="fl">Software, per month <i className="rq">*</i>{d ? <span className="dsc">Now {inr(d.softwareMonthly)}</span> : null}</span><div className="in"><span className="hlp">₹</span><input defaultValue={val(d?.softwareMonthly)} placeholder="As agreed" /></div></div>
              <div className="ff"><span className="fl">QR codes <i className="rq">*</i></span><div className="seg"><button className={m === "pack" ? "on" : undefined} onClick={() => setMode("pack")}>Monthly pack + extra rate</button><button className={m === "per_code" ? "on" : undefined} onClick={() => setMode("per_code")}>Per code only</button></div></div>
              {m === "pack" ? (
                <>
                  <div className="ff"><span className="fl">Pack size (codes per month)</span><div className="in"><input defaultValue={val(d?.packSize)} placeholder="e.g. 50,000" /></div></div>
                  <div className="ff"><span className="fl">Pack price, per month</span><div className="in"><span className="hlp">₹</span><input defaultValue={val(d?.packPrice)} placeholder="As agreed" /></div></div>
                  <div className="ff"><span className="fl">Extra code rate</span><div className="in"><span className="hlp">₹</span><input defaultValue={val(d?.extraCodeRate)} placeholder="Per code above the pack" /></div></div>
                </>
              ) : <div className="ff"><span className="fl">Rate per code</span><div className="in"><span className="hlp">₹</span><input defaultValue={val(d?.perCodeRate)} placeholder="As agreed" /></div></div>}
            </div></div>
          </section>
          <section className="card"><div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>From when</h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff"><span className="fl">New rates start <i className="rq">*</i></span><div className="seg"><button className={from === "next" ? "on" : undefined} onClick={() => setFrom("next")}>1st of next month</button><button className={from === "date" ? "on" : undefined} onClick={() => setFrom("date")}>Pick a date</button></div></div>
              {from === "next"
                ? <div className="ff"><span className="fl">Start date</span><div className="in trg" style={{ background: "var(--soft2)" }}><b className="num">{date(nextFirst)}</b><span className="hlp">{monthName(nextMonth).split(" ")[0]} statement</span></div></div>
                : <div className="ff"><span className="fl">Start date<span className="dsc">Today or later. Statements already made never change.</span></span><div className="in trg"><input className="num" placeholder="DD/MM/YYYY" aria-label="Start date" /><I n="cal" style={{ color: "var(--muted)" }} /></div></div>}
              <div className="ff full"><span className="fl">Reason <i className="rq">*</i></span><div className="in"><input placeholder="e.g. Volume deal for 2027-28" /></div></div>
            </div></div>
          </section>
        </div>
        <aside className="rail"><div className="card rc"><h5>What changes<span className="dsc">The company sees the new rates in Settings → Billing. It is written to History.</span></h5>
          <div className="sumr"><span>{monthName(thisMonth)}</span><b>{d ? "Old rates" : "No deal"}</b></div>
          <div className="sumr"><span>{from === "next" ? `${monthName(nextMonth)} on` : "From the date you pick"}</span><b style={{ color: "var(--int)" }}>New rates</b></div>
        </div></aside>
      </div></div>
    </section>
  );
}
