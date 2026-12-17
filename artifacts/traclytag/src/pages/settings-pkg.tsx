/**
 * Client screens page 3 (owner approved 15/12/2026): Settings → "Your package" and "Billing" tabs for company users.
 * Reads only /api/pkg/my/* (read only, except the Admin's "Show billing to other users" switch).
 * Same card look as the Settings page (.card.fs, .fs-h, .fs-b); small extras in settings-pkg.css. No prices of
 * packages are shown anywhere; billing amounts are the company's own deal.
 */
import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch, useGetCurrentUser } from "@workspace/api-client-react";
import { MessageCircle } from "lucide-react";
import { MODULES } from "@/pages/pkg/live/editor";
import "./settings-pkg.css";

type LimitUse = { limit: number | null; used: number; full: boolean };
type MyPackage = {
  legacy: boolean; state?: string; daysLeft?: number | null; validTo?: string | null; codesStopped?: boolean; billingVisibleToUsers?: boolean;
  package?: { name: string | null; changes: number };
  modules?: { key: string; name: string; on: boolean }[];
  limits?: Record<"products" | "skus" | "users" | "plants", LimitUse>;
  contract?: { gs1Consulting: string | null; dataRetentionYears: number | null; hosting: string | null } | null;
};
type Line = { label: string; amount: number; detail?: string };
type MyBilling = {
  legacy: boolean; billed: number; paid: number; balance: number;
  current: null | { month: string; lines: Line[]; subtotal: number; gst: number; total: number; codes: number; packSize: number | null; extraCodes: number; packUsedPct: number | null };
  currentDeal: null | { codeMode: string; extraCodeRate: number | null; packSize: number | null };
  statements: { id: number; month: string; status: string; total: number; emailedAt: string | null }[];
  payments: { id: number; receivedOn: string; amount: number; mode: string; reference: string | null }[];
  machines: { id: number; name: string; type: string; plant: { name: string } | null; amcAmount: number | null; amcNextDue: string | null }[];
};

const WHATSAPP = "https://wa.me/918320806645";
const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inr = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n < 0 ? "−" : ""}₹${Number.isInteger(Math.round(Math.abs(n) * 100) / 100) ? inr0.format(Math.abs(n)) : inr2.format(Math.abs(n))}`);
const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("en-IN"));
const dmy = (d?: string | null) => (d ? (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata" }).format(new Date(d))) : "—");
const monthName = (m: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1));
const MODES: Record<string, string> = { neft_rtgs: "NEFT / RTGS", upi: "UPI", cheque: "Cheque", cash: "Cash" };

function useMy<T>(path: string | null) {
  return useQuery<T>({ queryKey: ["pkg", path], queryFn: () => customFetch<T>(`/api${path}`, { method: "GET" }), enabled: !!path, retry: false, staleTime: 30_000 });
}

/** Which Settings tabs this user gets. Company users with a package only; Admin always sees Billing. */
export function usePkgSettingsTabs() {
  const { data: user } = useGetCurrentUser();
  const isCompanyUser = !!user?.companyId && user.role !== "super_master";
  const { data: p } = useMy<MyPackage>(isCompanyUser ? "/pkg/my/package" : null);
  const show = isCompanyUser && !!p && !p.legacy && p.state !== "pending" && p.state !== "rejected";
  return { show, billing: show && (user?.role === "admin" || !!p?.billingVisibleToUsers), isAdmin: user?.role === "admin" };
}

export function SettingsTabs({ tab }: { tab: "general" | "package" | "billing" }) {
  const t = usePkgSettingsTabs();
  // QC 17/12/2026: with General hidden, a user without billing has one tab only: no tab bar then.
  if (!t.show || !t.billing) return null;
  return (
    <nav className="spk-tabs" aria-label="Settings sections">
      {/* <Link href="/settings" className={tab === "general" ? "on" : undefined}>General</Link>  QC 17/12/2026: empty for company users (only a lock), so hidden */}
      <Link href="/settings/package" className={tab === "package" ? "on" : undefined}>Your package</Link>
      {t.billing ? <Link href="/settings/billing" className={tab === "billing" ? "on" : undefined}>Billing</Link> : null}
    </nav>
  );
}

function Card({ title, dsc, right, children }: { title: string; dsc?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card fs spk-card">
      <div className="fs-h"><div className="fs-t"><h3>{title}</h3>{dsc ? <p>{dsc}</p> : null}</div>{right ? <div className="spk-right">{right}</div> : null}</div>
      <div className="fs-b">{children}</div>
    </section>
  );
}

const STATE: Record<string, [string, string]> = {
  active: ["Active", "ok"], ending: ["Ends soon", "wa"], expired: ["Expired", "bad"],
};

export function YourPackageTab() {
  const { data: p, isLoading } = useMy<MyPackage>("/pkg/my/package");
  if (isLoading || !p) return <div className="spk-load">Loading…</div>;
  if (p.legacy || !p.limits || !p.modules) return <div className="spk-load">No package to show.</div>;
  const [label, tone] = p.codesStopped && p.state !== "expired" ? ["Codes stopped", "bad"] : STATE[p.state ?? "active"] ?? ["Active", "ok"];
  const on = p.modules.filter((m) => m.on);
  const off = p.modules.filter((m) => !m.on);
  const desc = Object.fromEntries(MODULES.map((m) => [m.key, m.desc]));
  const c = p.contract;
  return (
    <div className="spk-grid">
      <Card title="Your package">
        <div className="spk-head">
          <div><small>Package</small><b>{p.package?.name ?? "—"}{p.package?.changes ? <span className="spk-x"> + {p.package.changes} extra{p.package.changes > 1 ? "s" : ""}</span> : null}</b></div>
          <div><small>Valid till</small><b className="num">{dmy(p.validTo)}</b></div>
          <div><small>Status</small><span className={`spk-chip ${tone}`}>{label}</span></div>
        </div>
      </Card>
      <Card title="Limits" dsc="Limits stop new items only. Nothing you already have is locked.">
        <div className="spk-lims">
          {(["products", "skus", "users", "plants"] as const).map((k) => {
            const l = p.limits![k];
            const pc = l.limit ? Math.min(100, Math.round((l.used / l.limit) * 100)) : 0;
            return (
              <div key={k} className="spk-lim">
                <div><b>{k === "skus" ? "SKUs" : k[0]!.toUpperCase() + k.slice(1)}</b><span className="num">{l.limit === null ? `${num(l.used)} · no fixed limit` : `${num(l.used)} of ${num(l.limit)}`}</span></div>
                {l.limit !== null ? <div className={`spk-bar${pc >= 100 ? " b" : pc >= 80 ? " w" : ""}`}><i style={{ width: `${pc}%` }} /></div> : null}
              </div>
            );
          })}
        </div>
      </Card>
      <Card title="Modules">
        <h4 className="spk-h4">In your package</h4>
        <ul className="spk-mods">
          <li><b>Codes, batches, consumer scan</b><span>Product codes (QR, GS1 DataMatrix), batches and the page customers see when they scan.</span></li>
          <li><b>Dashboard, reports, export</b><span>Basic dashboard and reports, Excel / CSV export.</span></li>
          <li><b>Users and rights</b><span>Add users and choose what each one can see.</span></li>
          {on.map((m) => <li key={m.key}><b>{m.name}</b><span>{desc[m.key] ?? ""}</span></li>)}
        </ul>
        {off.length ? (
          <>
            <h4 className="spk-h4 off">Not in your package</h4>
            <ul className="spk-mods off">
              {off.slice(0, 5).map((m) => <li key={m.key}><b>{m.name}</b><span>{desc[m.key] ?? ""}</span></li>)}
            </ul>
            {off.length > 5 ? <p className="spk-more">and {off.length - 5} more</p> : null}
          </>
        ) : null}
      </Card>
      {/* QC 17/12/2026: the company saw "Not set" three times; the card shows only once ARIONTRA has filled something. */}
      {c?.gs1Consulting || c?.dataRetentionYears || c?.hosting ? <Card title="Contract">
        <div className="spk-head">
          <div><small>GS1 consulting</small><b>{c?.gs1Consulting ? c.gs1Consulting[0]!.toUpperCase() + c.gs1Consulting.slice(1) : "Not set"}</b></div>
          <div><small>Data retention</small><b>{c?.dataRetentionYears ? `${c.dataRetentionYears} year${c.dataRetentionYears > 1 ? "s" : ""}` : "Not set"}</b></div>
          <div><small>Hosting</small><b>{c?.hosting === "dedicated" ? "Dedicated" : c?.hosting === "shared" ? "Shared cloud" : "Not set"}</b></div>
        </div>
      </Card> : null}
      <Card title="Need more?" dsc="More modules, higher limits or a longer validity: ARIONTRA sets it up for you.">
        <a className="spk-btn" href={WHATSAPP} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" />Contact ARIONTRA</a>
      </Card>
    </div>
  );
}

export function BillingTab() {
  const { data: b, isLoading, error } = useMy<MyBilling>("/pkg/my/billing");
  const { data: p } = useMy<MyPackage>("/pkg/my/package");
  const t = usePkgSettingsTabs();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (isLoading) return <div className="spk-load">Loading…</div>;
  if (error || !b || b.legacy) return <div className="spk-load">Billing is not shared with your account.</div>;
  const cur = b.current;
  const shareSwitch = t.isAdmin ? (
    <span className="spk-share">
      <span>Show billing to other users</span>
      {/* Same switch as the other Settings rows (.swt / .sw). */}
      <span className="swt">
        <em className={p?.billingVisibleToUsers ? "on" : undefined}>{p?.billingVisibleToUsers ? "On" : "Off"}</em>
        <button type="button" role="switch" aria-checked={!!p?.billingVisibleToUsers} aria-label="Show billing to other users" disabled={busy}
          className={p?.billingVisibleToUsers ? "sw on" : "sw"} onClick={async () => {
            setBusy(true);
            try {
              await customFetch("/api/pkg/my/billing-visibility", { method: "PUT", body: JSON.stringify({ visible: !p?.billingVisibleToUsers }), headers: { "content-type": "application/json" } });
              await qc.invalidateQueries({ queryKey: ["pkg"] });
            } finally { setBusy(false); }
          }}><i /></button>
      </span>
    </span>
  ) : null;
  return (
    <div className="spk-grid">
      <p className="spk-note">Amounts with GST are approximate. The GST invoice comes separately from Unique Techno Mech. Unused pack codes do not carry over to the next month.</p>
      {cur ? (
        <Card title={`${monthName(cur.month)} so far`} dsc="The final statement comes by email on the 1st of next month." right={shareSwitch}>
          <div className="spk-kv">
            <div><small>QR codes made</small><b className="num">{num(cur.codes)}</b><span>{cur.packSize ? `of ${num(cur.packSize)} in your pack · ${num(Math.max(0, cur.packSize - cur.codes))} left` : "per-code price"}</span></div>
            <div><small>Extra codes</small><b className="num">{num(cur.extraCodes)}</b><span>{b.currentDeal?.extraCodeRate ? `₹${Number(b.currentDeal.extraCodeRate).toFixed(2)} each above the pack` : ""}</span></div>
            <div><small>So far, before GST</small><b className="num">{inr(cur.subtotal)}</b><span>≈ {inr(cur.total)} with GST</span></div>
          </div>
          <table className="spk-tbl lines"><tbody>
            {cur.lines.map((l, i) => <tr key={i}><td>{l.label}{l.detail ? <small>{l.detail}</small> : null}</td><td className="r">{inr(l.amount)}</td></tr>)}
            <tr className="tot"><td>Total so far</td><td className="r">{inr(cur.subtotal)}</td></tr>
          </tbody></table>
        </Card>
      ) : <Card title="This month" right={shareSwitch}><p className="spk-muted">Your monthly bill starts once ARIONTRA sets your prices.</p></Card>}
      <Card title="Balance">
        <div className="spk-kv">
          <div><small>Billed</small><b className="num">{inr(b.billed)}</b><span>Final statements, with GST (approx)</span></div>
          <div><small>Paid</small><b className="num">{inr(b.paid)}</b><span>{b.payments[0] ? `Last: ${inr(b.payments[0].amount)} on ${dmy(b.payments[0].receivedOn)}` : "No payments yet"}</span></div>
          <div><small>Balance due</small><b className="num" style={b.balance > 0 ? { color: "#B54708" } : undefined}>{inr(b.balance)}</b><span>{b.balance > 0 ? "Please pay by NEFT / UPI" : "Nothing due"}</span></div>
        </div>
      </Card>
      <Card title="Statements">
        {b.statements.length ? (
          <table className="spk-tbl"><thead><tr><th>Month</th><th className="r">With GST (approx)</th><th>Emailed</th><th /></tr></thead><tbody>
            {b.statements.map((s) => (
              <Statement key={s.id} s={s} open={open === s.month} onToggle={() => setOpen(open === s.month ? null : s.month)} />
            ))}
          </tbody></table>
        ) : <p className="spk-muted">No statements yet. The first one comes on the 1st of the month after your prices start.</p>}
      </Card>
      <Card title="Your machines">
        {b.machines.length ? (
          <table className="spk-tbl"><thead><tr><th>Machine</th><th>Plant</th><th>AMC</th></tr></thead><tbody>
            {b.machines.map((m) => <tr key={m.id}><td><b>{m.name}</b><small>{m.type === "aggregation" ? "Aggregation station" : "Print station"}</small></td><td>{m.plant?.name ?? "—"}</td>
              <td>{m.amcAmount === null ? "Not taken" : `${inr(m.amcAmount)} / year · next due ${dmy(m.amcNextDue)}`}</td></tr>)}
          </tbody></table>
        ) : <p className="spk-muted">No machines yet.</p>}
      </Card>
      <Card title="Payments">
        {b.payments.length ? (
          <table className="spk-tbl"><thead><tr><th>Date</th><th className="r">Amount</th><th>Mode</th><th>Reference</th></tr></thead><tbody>
            {b.payments.map((x) => <tr key={x.id}><td className="num">{dmy(x.receivedOn)}</td><td className="r">{inr(x.amount)}</td><td>{MODES[x.mode] ?? x.mode}</td><td className="mono">{x.reference ?? "—"}</td></tr>)}
          </tbody></table>
        ) : <p className="spk-muted">No payments recorded yet.</p>}
      </Card>
    </div>
  );
}

function Statement({ s, open, onToggle }: { s: MyBilling["statements"][number]; open: boolean; onToggle: () => void }) {
  const { data } = useMy<{ lines: Line[]; adjustments: { amount: number; reason: string }[]; subtotal: number; gst: number; total: number }>(open ? `/pkg/my/statements/${s.month}` : null);
  return (
    <>
      <tr><td><b>{monthName(s.month)}</b></td><td className="r">{inr(s.total)}</td><td>{s.emailedAt ? dmy(s.emailedAt) : "—"}</td>
        <td className="r"><button type="button" className="spk-lnk" onClick={onToggle}>{open ? "Close" : "View"}</button></td></tr>
      {open ? (
        <tr className="spk-open"><td colSpan={4}>
          {!data ? "Loading…" : (
            <table className="spk-tbl lines"><tbody>
              {data.lines.map((l, i) => <tr key={i}><td>{l.label}{l.detail ? <small>{l.detail}</small> : null}</td><td className="r">{inr(l.amount)}</td></tr>)}
              <tr className="tot"><td>Total before GST</td><td className="r">{inr(data.subtotal)}</td></tr>
              <tr><td>GST 18% (approx)</td><td className="r">{inr(data.gst)}</td></tr>
              <tr className="tot"><td>Total with GST (approx)</td><td className="r">{inr(data.total)}</td></tr>
            </tbody></table>
          )}
        </td></tr>
      ) : null}
    </>
  );
}
