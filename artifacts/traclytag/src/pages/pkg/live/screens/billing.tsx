/** Packages (live): 6. Billing (+ statement), 7. Record payment, 8. Add adjustment, 9. Change deal. Saving in Phase 3. */
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { usePkg, usePkgSave, type BillingResp, type StatementResp, type Deal, type PackageResp, type CurrentMonth, isoOf, dateOf, todayIso, parseAmount, errorText } from "../api";
import { date, inr, monthName, rate, num, PAY_MODES } from "../fmt";
import { CompanyHeader, FormHeader, I, PageState, RowsState, SaveError, toast, PDate, PCombo } from "../ui";
import { QrCodesCard } from "./codes";

/** This month and the 1st of next month, in India time. */
function months() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const [y, m] = today.split("-").map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { thisMonth: today.slice(0, 7), nextMonth: next, nextFirst: `${next}-01` };
}

export function dealLines(d: Deal | null): [string, string][] {
  if (!d) return [];
  const out: [string, string][] = [["Software", d.softwareMonthly === null ? "Not set" : `${inr(d.softwareMonthly)} / month`]];
  if (d.codeMode === "pack") {
    out.push(["QR pack", `${num(d.packSize)} = ${inr(d.packPrice)} / month`], ["Extra code", rate(d.extraCodeRate)]);
  } else out.push(["QR codes", `${rate(d.perCodeRate)} per code`]);
  out.push(["Stations", "On Machines tab"], ["Since", date(d.effectiveFrom)]);
  return out;
}

/* Billing period (owner, 17/12/2026: "see the data for a year, a month, any period"). Indian financial year
   (April to March), a single month, or all time. Filters the statements, payments and adjustments lists below. */
const fyOf = (ym: string) => { const [y, m] = ym.split("-").map(Number) as [number, number]; return m >= 4 ? y : y - 1; };
const fyLabel = (y: number) => `FY ${y}–${String(y + 1).slice(2)} (Apr ${y} – Mar ${y + 1})`;
function inPeriod(ym: string, period: string) {
  if (period === "all") return true;
  if (period.startsWith("fy:")) return fyOf(ym) === Number(period.slice(3));
  return ym === period.slice(6);
}
function periodOptions(months: string[], nowYm: string) {
  const fys = Array.from(new Set([fyOf(nowYm), ...months.map(fyOf)])).sort((a, b) => b - a);
  const ms = Array.from(new Set([nowYm, ...months])).sort().reverse();
  return [
    ...fys.map((y) => ({ value: `fy:${y}`, label: fyLabel(y) })),
    ...ms.map((m) => ({ value: `month:${m}`, label: monthName(m) })),
    { value: "all", label: "All time" },
  ];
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
  const [period, setPeriod] = useState(`fy:${fyOf(thisMonth)}`);
  const pStatements = (data?.statements ?? []).filter((s) => inPeriod(s.month, period));
  const pPayments = (data?.payments ?? []).filter((x) => inPeriod(String(x.receivedOn).slice(0, 7), period));
  const pAdjustments = (data?.adjustments ?? []).filter((a) => inPeriod(String(a.month).slice(0, 7), period));
  const pBilled = Math.round(pStatements.reduce((t, s) => t + s.total, 0) * 100) / 100;
  const pPaid = Math.round(pPayments.reduce((t, x) => t + x.amount, 0) * 100) / 100;

  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="billing" />
      {!data || !p.data ? <PageState loading={b.isLoading || p.isLoading} error={b.error || p.error} /> : (
        <div className="body pad">
          <div className="flay">
            <div className="fcol">
              {legacy ? (
                <section className="card"><div className="fs-h"><div className="fs-t"><h3>Legacy company<span className="dsc">No package and no prices yet, so no statement is made. Billing starts when you give it a package and set its prices.</span></h3></div></div></section>
              ) : (
                <MonthSoFar c={data.current} dealSet={data.dealSet} month={thisMonth} />
              )}
              {/* QR codes day by day (owner, 17/12/2026): shown also for a legacy company, codes are listed as not billed. */}
              <QrCodesCard id={id} />
              {/* QC 17/12/2026: a company with no statements, payments or adjustments yet sees one card here (was Period,
                  Statements and Payments cards, all empty). */}
              {!data.statements.length && !data.payments.length && !data.adjustments.length ? (
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>Statements and payments<span className="dsc">Nothing billed or paid yet.</span></h3></div>{legacy ? null : <Link className="btn2 sm" style={{ marginLeft: "auto" }} href={`/pkg/company/${id}/billing/adjustment`}><I n="plus" />Add adjustment</Link>}</div>
                  <div className="fs-b"><p className="hlp" style={{ margin: 0 }}>{legacy ? "A Legacy company is not billed." : data.dealSet ? `The first statement is made on the 1st of next month and emailed to the company Admin. Payments you record show here.` : "Set the prices first: the first statement is made on the 1st of the month after they start."}</p></div>
                </section>
              ) : <>
              <section className="card">
                <div className="fs-h"><div className="fs-t"><h3>Period<span className="dsc">The statements, payments and adjustments below are for this period. Balance due (right) is always all time.</span></h3></div>
                  <div style={{ marginLeft: "auto", width: 300 }}><PCombo options={periodOptions([...data.statements.map((s) => s.month), ...data.payments.map((x) => String(x.receivedOn).slice(0, 7))], thisMonth)} value={period} onChange={(v) => setPeriod(v || `fy:${fyOf(thisMonth)}`)} placeholder="Pick a period" searchPlaceholder="Search year or month" countNoun="periods" countNounOne="period" ariaLabel="Billing period" /></div></div>
                <div className="fs-b"><div className="kv">
                  <div><small>Billed, with GST (approx)</small><b className="num">{inr(pBilled)}</b><span>{pStatements.length} statement{pStatements.length === 1 ? "" : "s"}</span></div>
                  <div><small>Paid</small><b className="num" style={{ color: "var(--ok)" }}>{inr(pPaid)}</b><span>{pPayments.length} payment{pPayments.length === 1 ? "" : "s"}</span></div>
                  <div><small>Billed − paid in this period</small><b className="num" style={pBilled - pPaid > 0 ? { color: "var(--wa)" } : undefined}>{inr(Math.round((pBilled - pPaid) * 100) / 100)}</b><span>This month's live bill is not included until it is final</span></div>
                </div></div>
              </section>
              <section className="card">
                <div className="fs-h"><div className="fs-t"><h3>Statements<span className="dsc">One per calendar month. Unused pack codes do not carry over. The GST invoice is issued separately by Unique Techno Mech.</span></h3></div>{legacy ? null : <Link className="btn2 sm" style={{ marginLeft: "auto" }} href={`/pkg/company/${id}/billing/adjustment`}><I n="plus" />Add adjustment</Link>}</div>
                <div className="tw" style={{ border: 0, borderRadius: 0 }}><table>
                  <thead><tr><th>Month</th><th className="money">Before GST</th><th className="money">With GST (approx)</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {pStatements.map((s) => (
                      <tr key={s.id}>
                        <td><b style={{ color: "var(--navy)" }}>{monthName(s.month)}</b></td>
                        <td className="money">{inr(s.subtotal)}</td>
                        <td className="money"><b style={{ color: "var(--navy)" }}>{inr(s.total)}</b></td>
                        <td className="hlp">{s.status === "final" ? (s.emailedAt ? `Emailed ${date(s.emailedAt)}` : "Final") : "Draft"}</td>
                        <td className="r"><a href="#" onClick={(e) => { e.preventDefault(); go(open === s.month ? `/pkg/company/${id}/billing` : `/pkg/company/${id}/billing/${s.month}`); }}>{open === s.month ? "Close" : "Open"}</a></td>
                      </tr>
                    ))}
                    <RowsState cols={5} empty={pStatements.length === 0} emptyTitle={data.statements.length ? "No statements in this period" : "No statements yet"} emptyText={data.statements.length ? "Pick another period above." : "The first statement is made on the 1st of the month after the prices start."} />
                  </tbody>
                </table></div>
                {open ? <StatementPanel id={id} month={open} /> : null}
              </section>
              <section className="card">
                <div className="fs-h"><div className="fs-t"><h3>Payments received<span className="dsc">The company Admin always sees Settings → Billing. Admin decides if other users see it.</span></h3></div></div>
                <div className="tw" style={{ border: 0, borderRadius: 0 }}><table>
                  <thead><tr><th>Date</th><th className="money">Amount</th><th>Mode</th><th>Reference</th><th>Recorded by</th></tr></thead>
                  <tbody>
                    {pPayments.map((x) => (
                      <tr key={x.id}><td className="num">{date(x.receivedOn)}</td><td className="money"><b style={{ color: "var(--ok)" }}>{inr(x.amount)}</b></td><td>{PAY_MODES[x.mode] ?? x.mode}</td><td className="mono">{x.reference ?? "—"}</td><td className="hlp">{x.by ?? "—"}</td></tr>
                    ))}
                    <RowsState cols={5} empty={pPayments.length === 0} emptyTitle={data.payments.length ? "No payments in this period" : "No payments yet"} emptyText={data.payments.length ? "Pick another period above." : "Payments you record appear here."} />
                  </tbody>
                </table></div>
              </section>
              {pAdjustments.length ? (
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>Adjustments<span className="dsc">Discounts (−) and extra charges (+) on a month's statement, before GST.</span></h3></div></div>
                  <div className="tw" style={{ border: 0, borderRadius: 0 }}><table>
                    <thead><tr><th>Month</th><th className="money">Amount</th><th>Reason</th></tr></thead>
                    <tbody>{pAdjustments.map((a) => <tr key={a.id}><td>{monthName(a.month)}</td><td className="money">{inr(a.amount)}</td><td>{a.reason}</td></tr>)}</tbody>
                  </table></div>
                </section>
              ) : null}
              </>}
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
                  <h5>Prices<span className="dsc">A change asks "from which date". Past months never change.</span></h5>
                  {data.currentDeal ? dealLines(data.currentDeal).filter(([k]) => k !== "Stations").map(([k, v]) => <div key={k} className="sumr"><span>{k}</span><b className={k === "Since" ? "num" : undefined}>{v}</b></div>)
                    // Bug fix (16/12/2026): a saved deal that starts later (e.g. 1st of next month) showed "Not set", as if nothing was saved.
                    // Now it shows the saved rates and when they start. Was: <b style={{ color: "var(--wa)" }}>Not set</b> whenever there was no deal today.
                    : data.upcomingDeal ? <>
                      <div className="sumr"><span>Prices</span><b style={{ color: "var(--int)" }}>Saved, starts {date(data.upcomingDeal.effectiveFrom)}</b></div>
                      {dealLines(data.upcomingDeal).filter(([k]) => k !== "Since" && k !== "Stations").map(([k, v]) => <div key={k} className="sumr"><span>{k}</span><b>{v}</b></div>)}
                    </>
                    : <div className="sumr"><span>Prices</span><b style={{ color: "var(--wa)" }}>Not set</b></div>}
                  {data.currentDeal && data.upcomingDeal ? <p className="hlp" style={{ marginTop: 8 }}>New prices from {date(data.upcomingDeal.effectiveFrom)}.</p> : null}
                  {data.extras.filter((e) => e.active).map((e) => <div key={e.id} className="sumr"><span>{e.label}</span><b>{inr(e.amount)} / {e.frequency === "yearly" ? "year" : "month"}</b></div>)}
                  <Link className="btn2 wide" style={{ marginTop: 12 }} href={`/pkg/company/${id}/billing/deal`}><I n="pen" />{data.dealSet ? "Change prices" : "Set prices"}</Link>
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
  const again = usePkgSave("POST", `/pkg/companies/${id}/statements/${month}/email`);
  return (
    <div className="fs-b" style={{ borderTop: "1px solid var(--line2)" }}>
      {!s.data ? <p className="hlp">{s.isLoading ? "Loading…" : "Could not load this statement."}</p> : (
        <>
          <div className="ph-r" style={{ alignItems: "center" }}><h3 style={{ margin: "0 0 4px", fontSize: 14, color: "var(--navy)" }}>{monthName(month)}</h3><span className="hlp">{s.data.emailedAt ? `Emailed ${date(s.data.emailedAt)}` : "Not emailed yet"}</span><span style={{ flex: 1 }} />
            {s.data.status === "final" ? <button className="btn2 sm" disabled={again.isPending} onClick={() => again.mutateAsync({}).then((r: any) => toast(`Statement email going again to ${r?.emailTo ?? "the company Admin"} (Packages → Emails shows if it failed).`), (e) => toast(errorText(e)))}><I n="mail" />{again.isPending ? "Sending…" : "Email again"}</button> : null}</div>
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
  const [, go] = useLocation();
  const [mode, setMode] = useState("upi");
  const [when, setWhen] = useState<Date | null>(dateOf(todayIso()));
  const [amount, setAmount] = useState("");
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const save = usePkgSave("POST", `/pkg/companies/${id}/payments`);
  const amt = parseAmount(amount);
  const ok = !!when && amt !== null && Number.isFinite(amt) && amt > 0;
  const back = `/pkg/company/${id}/billing`;
  const submit = () => save.mutateAsync({ receivedOn: isoOf(when), amount: amt, mode, ...(ref.trim() ? { reference: ref.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}) }).then(() => { toast(`Payment of ${inr(amt)} saved.`); go(back); }, () => {});
  return (
    <section className="scr on">
      <FormHeader id={id} section="Billing" sectionHref={back} title="Record payment" dsc="Money received from this company outside the app." saveLabel="Save payment" onSave={submit} canSave={ok} busy={save.isPending} />
      <div className="body pad"><div className="flay">
        <div className="fcol">
          <SaveError error={save.error} />
          <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Payment</h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff"><span className="fl">Date received <i className="rq">*</i></span><PDate value={when} onChange={setWhen} ariaLabel="Date received" isDisabled={(d) => d > new Date()} disabledMessage="The date cannot be in the future" /></div>
              <div className="ff"><span className="fl">Amount <i className="rq">*</i></span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={b.data && b.data.balance > 0 ? num(b.data.balance) : "e.g. 20,000"} /></div></div>
              <div className="ff"><span className="fl">Mode <i className="rq">*</i></span><div className="seg">{Object.entries(PAY_MODES).map(([k, v]) => <button key={k} className={mode === k ? "on" : undefined} onClick={() => setMode(k)}>{v}</button>)}</div></div>
              <div className="ff"><span className="fl">UTR / cheque no. <span className="opt">Optional</span></span><div className="in"><input className="mono" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. 4519 2231 0098" /></div></div>
              <div className="ff full"><span className="fl">Note <span className="opt">Optional</span></span><div className="in"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Balance for January" /></div></div>
            </div></div>
          </section>
        </div>
        <aside className="rail"><div className="card rc"><h5>After saving<span className="dsc">The company sees this payment in Settings → Billing.</span></h5>
          <div className="sumr"><span>Balance now</span><b className="num">{b.data ? inr(b.data.balance) : "–"}</b></div>
          <div className="sumr"><span>Balance after</span><b className="num" style={{ color: "var(--ok)" }}>{b.data ? inr(Math.round((b.data.balance - (amt && amt > 0 ? amt : 0)) * 100) / 100) : "–"}</b></div>
        </div></aside>
      </div></div>
    </section>
  );
}

export function AddAdjustment({ id }: { id: number }) {
  const { thisMonth } = months();
  const [, go] = useLocation();
  const [type, setType] = useState<"minus" | "plus">("minus");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const save = usePkgSave("POST", `/pkg/companies/${id}/adjustments`);
  const amt = parseAmount(amount);
  const ok = amt !== null && Number.isFinite(amt) && amt > 0 && !!reason.trim();
  const back = `/pkg/company/${id}/billing`;
  const submit = () => save.mutateAsync({ amount: type === "minus" ? -amt! : amt, reason: reason.trim() }).then(() => { toast(`${type === "minus" ? "Discount" : "Extra charge"} added to ${monthName(thisMonth)}.`); go(back); }, () => {});
  return (
    <section className="scr on">
      <FormHeader id={id} section="Billing" sectionHref={back} title="Add adjustment" dsc="A discount or an extra charge on this month's statement. Past statements never change." saveLabel="Save adjustment" onSave={submit} canSave={ok} busy={save.isPending} />
      <div className="body pad"><div className="flay">
        <div className="fcol">
          <SaveError error={save.error} />
          <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Adjustment</h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff"><span className="fl">Statement</span><div className="in trg" style={{ background: "var(--soft2)" }}><b>{monthName(thisMonth)}</b><span className="hlp">Open month</span></div></div>
              <div className="ff"><span className="fl">Type <i className="rq">*</i></span><div className="seg"><button className={type === "minus" ? "on" : undefined} onClick={() => setType("minus")}>Discount (−)</button><button className={type === "plus" ? "on" : undefined} onClick={() => setType("plus")}>Extra charge (+)</button></div></div>
              <div className="ff"><span className="fl">Amount, before GST <i className="rq">*</i></span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 1,500" /></div></div>
              <div className="ff full"><span className="fl">Reason <i className="rq">*</i><span className="dsc">Printed on the statement the company sees.</span></span><div className="in"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Line 2 down for 6 days" /></div></div>
            </div></div>
          </section>
        </div>
        <aside className="rail"><div className="card rc"><h5>{monthName(thisMonth)}</h5>
          <div className="sumr"><span>Adjustment</span><b className="num">{amt && amt > 0 ? inr(type === "minus" ? -amt : amt) : "—"}</b></div>
          <p className="hlp" style={{ marginTop: 10 }}>GST is worked out after the adjustment.</p></div></aside>
      </div></div>
    </section>
  );
}

export function ChangeDeal({ id }: { id: number }) {
  const b = usePkg<BillingResp>(`/pkg/companies/${id}/billing`);
  if (!b.data) return <section className="scr on"><FormHeader id={id} section="Billing" sectionHref={`/pkg/company/${id}/billing`} title="Change prices" dsc="" saveLabel="Save prices" /><PageState loading={b.isLoading} error={b.error} /></section>;
  return <DealForm id={id} d={b.data.currentDeal} up={b.data.upcomingDeal} />;
}

/* Bug fix (16/12/2026): the form filled only from the deal in force today. A deal saved to start later (the default,
   "1st of next month") was not shown: Edit opened empty, titled "Set prices", with "Prices not set" on the side, as if the save
   had failed. Now the form fills from the saved upcoming deal (else today's), with its start date. Saving again with
   the same date replaces it (the backend uses the latest deal saved for a date; no backend change). */
function DealForm({ id, d, up }: { id: number; d: Deal | null; up: Deal | null }) {
  const { thisMonth, nextMonth, nextFirst } = months();
  const [, go] = useLocation();
  const s = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  const src = up ?? d; // the deal the form starts from
  const [mode, setMode] = useState<"pack" | "per_code">((src?.codeMode as "pack" | "per_code") ?? "pack");
  const [f, setF] = useState({ softwareMonthly: s(src?.softwareMonthly), packSize: s(src?.packSize), packPrice: s(src?.packPrice), extraCodeRate: s(src?.extraCodeRate), perCodeRate: s(src?.perCodeRate) });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const upFrom = up ? String(up.effectiveFrom).slice(0, 10) : "";
  const [from, setFrom] = useState<"next" | "date">(upFrom && upFrom !== nextFirst ? "date" : "next");
  const [pick, setPick] = useState<Date | null>(upFrom && upFrom !== nextFirst ? new Date(`${upFrom}T00:00:00`) : null);
  const [reason, setReason] = useState("");
  const save = usePkgSave("POST", `/pkg/companies/${id}/deals`);
  const effective = from === "next" ? nextFirst : isoOf(pick);
  // Which month's bill the new rates reach: that month if they start on its 1st (or it is the first deal), else the next.
  const billFrom = !effective ? null : effective.endsWith("-01") || !d ? effective.slice(0, 7)
    : (() => { const [y, m] = effective.split("-").map(Number) as [number, number]; return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; })();
  const n = (k: keyof typeof f) => parseAmount(f[k]);
  const filled = n("softwareMonthly") !== null && (mode === "pack" ? n("packSize") !== null && n("packPrice") !== null && n("extraCodeRate") !== null : n("perCodeRate") !== null);
  const ok = filled && !!effective && !!reason.trim();
  const back = `/pkg/company/${id}/billing`;
  const submit = () => save.mutateAsync({
    softwareMonthly: n("softwareMonthly"), codeMode: mode, effectiveFrom: effective, reason: reason.trim(),
    ...(mode === "pack" ? { packSize: n("packSize"), packPrice: n("packPrice"), extraCodeRate: n("extraCodeRate") } : { perCodeRate: n("perCodeRate") }),
  }).then(() => { toast(`Prices saved. New prices from ${date(effective)}.`); go(back); }, () => {});

  return (
    <section className="scr on">
      <FormHeader id={id} section="Billing" sectionHref={back} title={d || up ? "Change prices" : "Set prices"} dsc="New prices start on the date you pick. Months before it keep the old prices." saveLabel="Save prices" onSave={submit} canSave={ok} busy={save.isPending} />
      <div className="body pad"><div className="flay">
        <div className="fcol">
          <SaveError error={save.error} />
          <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Rates<span className="dsc">Prices are agreed per company. PDF list prices are only hints.</span></h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff"><span className="fl">Software, per month <i className="rq">*</i>{up ? <span className="dsc">Saved {inr(up.softwareMonthly)} from {date(up.effectiveFrom)}</span> : d ? <span className="dsc">Now {inr(d.softwareMonthly)}</span> : null}</span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={f.softwareMonthly} onChange={set("softwareMonthly")} placeholder="As agreed" /></div></div>
              <div className="ff"><span className="fl">QR codes <i className="rq">*</i></span><div className="seg"><button className={mode === "pack" ? "on" : undefined} onClick={() => setMode("pack")}>Monthly pack + extra rate</button><button className={mode === "per_code" ? "on" : undefined} onClick={() => setMode("per_code")}>Per code only</button></div></div>
              {mode === "pack" ? (
                <>
                  <div className="ff"><span className="fl">Pack size (codes per month) <i className="rq">*</i></span><div className="in"><input inputMode="numeric" value={f.packSize} onChange={set("packSize")} placeholder="e.g. 50,000" /></div></div>
                  <div className="ff"><span className="fl">Pack price, per month <i className="rq">*</i></span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={f.packPrice} onChange={set("packPrice")} placeholder="As agreed" /></div></div>
                  <div className="ff"><span className="fl">Extra code rate <i className="rq">*</i></span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={f.extraCodeRate} onChange={set("extraCodeRate")} placeholder="Per code above the pack" /></div></div>
                </>
              ) : <div className="ff"><span className="fl">Rate per code <i className="rq">*</i></span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={f.perCodeRate} onChange={set("perCodeRate")} placeholder="As agreed" /></div></div>}
            </div></div>
          </section>
          <section className="card"><div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>From when</h3></div></div>
            <div className="fs-b"><div className="grid2">
              <div className="ff"><span className="fl">New prices start <i className="rq">*</i></span><div className="seg"><button className={from === "next" ? "on" : undefined} onClick={() => setFrom("next")}>1st of next month</button><button className={from === "date" ? "on" : undefined} onClick={() => setFrom("date")}>Pick a date</button></div></div>
              {from === "next"
                ? <div className="ff"><span className="fl">Start date</span><div className="in trg" style={{ background: "var(--soft2)" }}><b className="num">{date(nextFirst)}</b><span className="hlp">{monthName(nextMonth).split(" ")[0]} statement</span></div></div>
                : <div className="ff"><span className="fl">Start date<span className="dsc">Today or later. A month is billed with the prices in force on its 1st, so a date after the 1st starts on the next month's statement (a company's first prices start on its own date).</span></span><PDate value={pick} onChange={setPick} ariaLabel="Start date" isDisabled={(x) => isoOf(x)! < todayIso()} disabledMessage="The start date cannot be in the past" /></div>}
              <div className="ff full"><span className="fl">Reason <i className="rq">*</i></span><div className="in"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Volume prices for 2027-28" /></div></div>
            </div></div>
          </section>
        </div>
        <aside className="rail"><div className="card rc"><h5>What changes<span className="dsc">The company sees the new prices in Settings → Billing. It is written to History.</span></h5>
          <div className="sumr"><span>{monthName(thisMonth)}</span><b>{d ? "Old prices" : "Prices not set"}</b></div>
          {up ? <p className="hlp" style={{ marginTop: 4 }}>A deal from {date(up.effectiveFrom)} is already saved (filled in above). Saving with the same start date replaces it.</p> : null}
          <div className="sumr"><span>{billFrom ? `${monthName(billFrom)} on` : "From the date you pick"}</span><b style={{ color: "var(--int)" }}>New prices</b></div>
          {effective && d && !effective.endsWith("-01") ? <p className="hlp" style={{ marginTop: 8 }}>Starts {date(effective)}; a month is billed with the deal in force on its 1st, so the bill changes from {monthName(billFrom)}.</p> : null}
        </div></aside>
      </div></div>
    </section>
  );
}

/** "This month so far": live bill from Generate codes, the deal on the 1st, machines, extras and adjustments. */
function MonthSoFar({ c, dealSet, month }: { c: CurrentMonth; dealSet: boolean; month: string }) {
  const ok = c.status === "ok";
  const pct = c.packUsedPct;
  return (
    <section className="card">
      <div className="fs-h"><div className="fs-t"><h3>{monthName(month)} so far<span className="dsc">Live. Becomes the final statement on the 1st of next month and is emailed to the company Admin. Codes counted from Generate codes only (unit, L1, L2; not shipper / pallet labels).</span></h3></div>
        <span className={ok && c.expired ? "chip c-bad" : "chip c-ne"} style={{ marginLeft: "auto" }}>{!dealSet ? "Prices not set" : ok ? (c.expired ? "Expired" : "Running") : c.status === "not_started" ? "Starts later" : "Not billed"}</span></div>
      {!dealSet ? <div className="fs-b"><p className="hlp" style={{ margin: 0 }}>Set the prices first. Until then the company shows “Prices not set” and no statement is made.</p></div> : !ok ? (
        <div className="fs-b"><p className="hlp" style={{ margin: 0 }}>{c.status === "not_started" ? "The package starts after this month." : "No prices apply to this month yet (new prices start on the 1st after their date)."}</p></div>
      ) : (
        <div className="fs-b">
          <div className="kv">
            <div className={pct !== null && pct >= 80 ? "hl" : undefined}><small>QR codes made</small><b className="num">{num(c.codes)}</b>
              <span>{c.packSize ? `of ${num(c.packSize)} pack · ${pct}% used` : `${num(c.presses)} Generate press${c.presses === 1 ? "" : "es"}`}</span>
              {c.packSize ? <div className={pct! >= 100 ? "bar b" : pct! >= 80 ? "bar w" : "bar"} style={{ marginTop: 8 }}><i style={{ width: `${Math.min(100, pct ?? 0)}%` }} /></div> : null}</div>
            <div><small>Extra codes</small><b className="num">{num(c.extraCodes)}</b><span>{c.packSize ? "above the pack" : "per-code price"}</span></div>
            <div><small>Bill so far, before GST</small><b className="num">{inr(c.subtotal)}</b><span>≈ {inr(c.total)} with GST</span></div>
          </div>
          <table className="stl" style={{ marginTop: 16 }}><tbody>
            {c.lines.map((l, i) => <tr key={i}><td>{l.label}{l.detail ? <small>{l.detail}</small> : null}</td><td className="money">{inr(l.amount)}</td></tr>)}
            <tr className="gr"><td>Total so far</td><td className="money">{inr(c.subtotal)}</td></tr>
          </tbody></table>
        </div>
      )}
    </section>
  );
}
