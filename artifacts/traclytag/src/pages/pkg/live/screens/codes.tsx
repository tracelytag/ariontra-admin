/**
 * Packages (live): QR codes day by day (owner, 16–17/12/2026; preview design-previews/billing-qr-codes-v1.html).
 * One row per Generate press, grouped by date, with its time, codes, the month total after it and what went above
 * the pack. Read only: GET /pkg/companies/:id/codes?month=YYYY-MM. Same counting as the month's statement.
 */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { usePkg, type CodesResp } from "../api";
import { date, inr, monthName, num, rate } from "../fmt";
import { CompanyHeader, PageState, Pager, RowsState } from "../ui";
import { exportCsv } from "@/lib/csv";

type Press = CodesResp["presses"][number];
const LEVEL: Record<string, string> = { unit: "Unit", l1: "L1", l2: "L2" };
const istDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
const istTime = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const weekday = (day: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
const thisMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()).slice(0, 7);
const addMonth = (m: string, n: number) => { const [y, mm] = m.split("-").map(Number) as [number, number]; return new Date(Date.UTC(y, mm - 1 + n, 1)).toISOString().slice(0, 7); };

type Day = { day: string; presses: Press[]; codes: number; extra: number; charge: number };
function byDay(list: Press[]): Day[] {
  const out: Day[] = [];
  for (const p of list) {
    const day = istDay(p.at);
    let d = out[out.length - 1];
    if (!d || d.day !== day) { d = { day, presses: [], codes: 0, extra: 0, charge: 0 }; out.push(d); }
    d.presses.push(p); d.codes += p.codes; d.extra += p.extraCodes; d.charge += p.charge ?? 0;
  }
  return out;
}

/** Why the month (or part of it) is not billed, or null. */
function notBilledText(c: CodesResp): string | null {
  if (c.status === "no_deal") return `No prices apply to ${monthName(c.month)}: these codes are shown but not billed.`;
  if (c.status === "no_package") return "The company has no active package: these codes are shown but not billed.";
  if (c.status === "not_started") return `The package starts after ${monthName(c.month)}: these codes are not billed.`;
  if (c.billedFrom && c.billedFrom > `${c.month}-01`) return `The prices start on ${date(c.billedFrom)}: codes made before that are not billed.`;
  return null;
}
const dayLine = (d: Day, c: CodesResp) =>
  d.extra > 0 ? <span className="ex">{num(d.extra)} above pack · {inr(Math.round(d.charge * 100) / 100)}</span>
    : c.codeMode === "per_code" && d.charge > 0 ? <span>{inr(Math.round(d.charge * 100) / 100)}</span>
    : d.presses.some((p) => p.billed) ? <span>within pack</span> : <span>not billed</span>;

/** Card on the Billing tab: this month's totals and the last 3 days. */
export function QrCodesCard({ id }: { id: number }) {
  const q = usePkg<CodesResp>(`/pkg/companies/${id}/codes`);
  const c = q.data;
  const days = useMemo(() => (c ? byDay(c.presses) : []), [c]);
  const note = c ? notBilledText(c) : null;
  const pct = c?.packSize ? Math.round((c.totals.billedCodes / c.packSize) * 100) : null;
  return (
    <section className="card">
      <div className="fs-h"><div className="fs-t"><h3>QR codes, day by day<span className="dsc">Every Generate press with its time. Counted from Generate codes only (unit, L1, L2; not shipper / pallet labels).</span></h3></div>
        <Link className="btn2 sm" style={{ marginLeft: "auto" }} href={`/pkg/company/${id}/billing/codes`}>See all presses ›</Link></div>
      {!c ? <PageState loading={q.isLoading} error={q.error} /> : (
        // QC 17/12/2026: an empty month is one line (was three boxes of 0 plus two notes).
        c.totals.presses === 0 ? (
          <div className="fs-b"><p className="hlp" style={{ margin: 0 }}>No QR codes made in {monthName(c.month)} yet.{c.status !== "ok" ? " Codes made now are not billed: prices are not set for this month." : c.packSize ? ` The pack this month is ${num(c.packSize)} codes.` : ""}</p></div>
        ) :
        <div className="fs-b">
          {note ? <div className="nodeal">{note}</div> : null}
          <div className="kv">
            <div className={pct !== null && pct >= 100 ? "hl" : undefined}><small>Made this month</small><b className="num">{num(c.totals.codes)}</b>
              <span>{c.packSize ? `${num(c.totals.billedCodes)} billed of ${num(c.packSize)} pack · ${pct}%` : `${num(c.totals.presses)} Generate press${c.totals.presses === 1 ? "" : "es"}`}</span>
              {c.packSize ? <div className={pct! >= 100 ? "bar b" : pct! >= 80 ? "bar w" : "bar"} style={{ marginTop: 8 }}><i style={{ width: `${Math.min(100, pct ?? 0)}%` }} /></div> : null}</div>
            <div><small>{c.codeMode === "per_code" ? "Billed codes" : "Above the pack"}</small><b className={c.totals.extraCodes > 0 ? "num ex" : "num"}>{num(c.codeMode === "per_code" ? c.totals.billedCodes : c.totals.extraCodes)}</b>
              <span>{c.codeMode === "per_code" ? `${rate(c.perCodeRate)} each` : c.extraRate !== null ? `${rate(c.extraRate)} each` : "Prices not set"}</span></div>
            <div><small>{c.codeMode === "per_code" ? "Codes charge" : "Extra charge"}</small><b className="num">{c.status === "ok" ? inr(c.totals.charge) : "Not billed"}</b><span>before GST</span></div>
          </div>
          {days.length ? (
            <div style={{ marginTop: 16 }}>
              {days.slice(0, 3).map((d) => (
                <div key={d.day} className="miniday"><span><b>{date(d.day)}</b> · {weekday(d.day)} · {d.presses.length} press{d.presses.length === 1 ? "" : "es"}</span>
                  <span><b className="num">{num(d.codes)}</b> codes · {dayLine(d, c)}</span></div>
              ))}
            </div>
          ) : <p className="hlp" style={{ marginTop: 14 }}>No codes made in {monthName(c.month)} yet.</p>}
        </div>
      )}
    </section>
  );
}

const PAGE = 50;

/** Full page: all presses of a month, grouped by date. */
export function QrCodes({ id }: { id: number }) {
  const now = thisMonth();
  const monthsList = [addMonth(now, -2), addMonth(now, -1), now];
  const [month, setMonth] = useState(now);
  const [onlyExtra, setOnlyExtra] = useState(false);
  const [page, setPage] = useState(1);
  const q = usePkg<CodesResp>(`/pkg/companies/${id}/codes?month=${month}`);
  const c = q.data;
  const list = useMemo(() => (c ? c.presses.filter((p) => !onlyExtra || p.extraCodes > 0) : []), [c, onlyExtra]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const shown = byDay(list.slice((page - 1) * PAGE, page * PAGE));
  const note = c ? notBilledText(c) : null;
  const perCode = c?.codeMode === "per_code";
  const download = () => c && exportCsv(`qr-codes-${c.month}.csv`, c.presses.map((p) => ({
    Date: date(istDay(p.at)), Time: istTime(p.at), Product: p.productName, Batch: p.batchNumber ?? "", Level: LEVEL[p.level] ?? p.level,
    Codes: p.codes, "Month total after": p.monthTotalAfter, Billed: p.billed ? "Yes" : "No", "Above pack": p.extraCodes, "Charge (before GST)": p.charge ?? "",
  })));

  return (
    <section className="scr on">
      <CompanyHeader id={id} tab="billing" crumb="QR codes" back={{ href: `/pkg/company/${id}/billing`, label: "Back to billing" }} />
      <div className="body pad"><div className="flay">
        <div className="fcol">
          <p className="hlp" style={{ margin: 0 }}>One row per Generate press. The month total after each press shows when the pack ran out.</p>
          {note ? <div className="nodeal">{note}</div> : null}
          <div className="flt">
            <div className="seg">{monthsList.map((m) => <button key={m} className={m === month ? "on" : undefined} onClick={() => { setMonth(m); setPage(1); }}>{monthName(m)}</button>)}</div>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              {perCode ? null : <div className="seg"><button className={!onlyExtra ? "on" : undefined} onClick={() => { setOnlyExtra(false); setPage(1); }}>All presses</button><button className={onlyExtra ? "on" : undefined} onClick={() => { setOnlyExtra(true); setPage(1); }}>Above the pack only</button></div>}
              <button className="btn2 sm" disabled={!c || !c.presses.length} onClick={download}>Export CSV</button>
            </div>
          </div>
          <div className="tw"><table>
            <thead><tr><th>Time</th><th>Product · batch</th><th>Level</th><th className="r">Codes</th><th className="r">Month total after</th>{perCode ? null : <th className="r">Above pack</th>}<th className="r">{perCode ? "Charge" : "Extra charge"}</th></tr></thead>
            <tbody>
              <RowsState cols={perCode ? 6 : 7} loading={q.isLoading} error={q.error} empty={!!c && !list.length}
                emptyTitle={c && c.presses.length ? "No press went above the pack" : `No codes made in ${monthName(month)}`}
                emptyText={c && c.presses.length ? "Every code this month is within the pack." : "Presses show here as soon as codes are generated."} />
              {c ? shown.map((d) => (
                <DayRows key={d.day} d={d} c={c} perCode={perCode} />
              )) : null}
            </tbody></table></div>
          {list.length > PAGE ? <Pager page={page} pages={pages} total={list.length} word={["press", "presses"]} onPage={setPage} /> : list.length ? <div className="pgr"><span>Showing <b>{num(list.length)}</b> press{list.length === 1 ? "" : "es"}</span></div> : null}
        </div>
        <aside className="rail"><div className="card rc"><h5>{monthName(month)}</h5>
          {c ? <>
            {c.packSize ? <div className="sumr"><span>Pack</span><b className="num">{num(c.packSize)} codes</b></div> : null}
            <div className="sumr"><span>Made</span><b className="num">{num(c.totals.codes)}</b></div>
            {c.totals.billedCodes !== c.totals.codes ? <div className="sumr"><span>Billed</span><b className="num">{num(c.totals.billedCodes)}</b></div> : null}
            {perCode ? null : <div className="sumr"><span>Above the pack</span><b className={c.totals.extraCodes ? "num ex" : "num"}>{num(c.totals.extraCodes)}</b></div>}
            <div className="sumr"><span>{perCode ? "Rate per code" : "Rate above the pack"}</span><b className="num">{c.status === "ok" ? rate(perCode ? c.perCodeRate : c.extraRate) : "—"}</b></div>
            <div className="sumr"><span>{perCode ? "Codes charge" : "Extra charge"}</span><b className="num">{c.status === "ok" ? inr(c.totals.charge) : "Not billed"}</b></div>
            <p className="hlp" style={{ marginTop: 10 }}>The same numbers go on the month's statement. Shipper / pallet labels are not counted.</p>
          </> : <p className="hlp">…</p>}
        </div></aside>
      </div></div>
    </section>
  );
}

function DayRows({ d, c, perCode }: { d: Day; c: CodesResp; perCode: boolean }) {
  return (
    <>
      <tr className="daygrp"><td colSpan={3}><b>{date(d.day)}</b> · {weekday(d.day)}</td>
        <td colSpan={perCode ? 3 : 4}><div className="dsum"><span>{d.presses.length} press{d.presses.length === 1 ? "" : "es"}</span><span><b className="num">{num(d.codes)}</b> codes</span>{dayLine(d, c)}</div></td></tr>
      {d.presses.map((p, i) => {
        const before = p.monthTotalAfter - p.codes;
        const crossed = !perCode && p.billed && c.packSize !== null && before < c.packSize && p.monthTotalAfter > c.packSize;
        return (
          <tr key={`${p.at}-${p.level}-${i}`} className="press">
            <td className="tm">{istTime(p.at)}</td>
            <td className="pr"><b>{p.productName}</b><span>{p.batchNumber ? `Batch ${p.batchNumber}` : "—"}</span></td>
            <td><span className="pill">{LEVEL[p.level] ?? p.level}</span></td>
            <td className="r num">{num(p.codes)}</td>
            <td className="r num">{num(p.monthTotalAfter)}{crossed ? <span className="split">pack full at {num(c.packSize)}</span> : null}</td>
            {perCode ? null : <td className={p.extraCodes ? "r num ex" : "r"}>{p.extraCodes ? num(p.extraCodes) : "–"}{crossed ? <span className="split">{num(p.codes - p.extraCodes)} in pack</span> : null}</td>}
            <td className="money">{!p.billed ? <span className="hlp">Not billed</span> : p.charge ? inr(p.charge) : "–"}</td>
          </tr>
        );
      })}
    </>
  );
}
