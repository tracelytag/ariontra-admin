/**
 * Packages (live): shared pieces with the SAME classes as the approved v5 screens (admin.css / overrides.css).
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { DateField, ComboBox } from "@/components/ari/pickers";
import { usePkg, type CompaniesResp, type CompanyResp, type PkgRef, type PkgState } from "./api";
import { date, initials, inr, num } from "./fmt";

export const I = ({ n, s = true, style }: { n: string; s?: boolean; style?: React.CSSProperties }) => (
  <svg className={s ? "i s" : "i"} style={style} aria-hidden="true"><use href={`#i-${n}`} /></svg>
);

/** Phase 2b: forms show real data, but nothing is saved until Phase 3. */
export const SAVE_LATER = "Saving starts in the next phase. Nothing is saved yet.";

export function Dsc({ children }: { children: ReactNode }) {
  return <span className="dsc">{children}</span>;
}

export function StateChip({ state, daysLeft, codesStopped }: { state: PkgState; daysLeft?: number | null; codesStopped?: boolean }) {
  if (codesStopped && state !== "expired") return <span className="chip c-bad"><span className="d" />Codes stopped</span>;
  switch (state) {
    case "legacy": return <span className="chip c-ne" title="No package yet. Works as today until you give it a package.">Legacy</span>;
    case "pending": return <span className="chip c-wa"><span className="d" />Waiting</span>;
    case "rejected": return <span className="chip c-bad"><span className="d" />Not approved</span>;
    case "expired": return <span className="chip c-bad"><span className="d" />Expired</span>;
    case "ending": return <span className="chip c-wa"><span className="d" />Ends in {daysLeft === 1 ? "1 day" : `${daysLeft} days`}</span>;
    default: return <span className="chip c-ok"><span className="d" />Active</span>;
  }
}

export function PackageChip({ p }: { p: PkgRef }) {
  if (!p) return <span className="chip c-ne">Legacy</span>;
  return <span className="chip c-in">{p.name ?? "Package"}{p.changes ? ` + ${p.changes} change${p.changes > 1 ? "s" : ""}` : ""}</span>;
}

export function Ini({ name, muted }: { name: string; muted?: boolean }) {
  return <span className="ini" style={muted ? { background: "#EEF2F8", color: "var(--navy)" } : undefined}>{initials(name)}</span>;
}

/** Loading / error / empty inside a table body. */
export function RowsState({ cols, loading, error, empty, emptyTitle, emptyText, action }: {
  cols: number; loading?: boolean; error?: unknown; empty?: boolean; emptyTitle?: string; emptyText?: string; action?: ReactNode;
}) {
  if (!loading && !error && !empty) return null;
  return (
    <tr className="empty-row">
      <td colSpan={cols}>
        {loading ? <><b>Loading…</b>Getting the latest data.</> : error ? <><b>Could not load this list</b>{errText(error)}</> : <><b>{emptyTitle}</b>{emptyText}</>}
        {!loading && !error && action ? <div style={{ marginTop: 10 }}>{action}</div> : null}
      </td>
    </tr>
  );
}

export function errText(e: unknown): string {
  const any = e as { status?: number; data?: { error?: string } } | null;
  if (any?.status === 403) return "Only the Super Master can open this.";
  if (any?.status === 404) return any.data?.error || "Not found.";
  return any?.data?.error || "Please check your connection and try again.";
}

/** Full-screen state for a page (loading / error). */
export function PageState({ loading, error }: { loading?: boolean; error?: unknown }) {
  return (
    <div className="body pad">
      <div className="card" style={{ padding: 32, textAlign: "center" }}>
        <b style={{ color: "var(--navy)", display: "block", marginBottom: 4 }}>{loading ? "Loading…" : "Could not load this page"}</b>
        <span className="hlp">{loading ? "Getting the latest data." : errText(error)}</span>
      </div>
    </div>
  );
}

export function Pager({ page, pages, total, word, onPage }: { page: number; pages: number; total: number; word: [string, string]; onPage: (p: number) => void }) {
  return (
    <div className="pgr">
      <span>Showing <b>{num(total)}</b> {total === 1 ? word[0] : word[1]}</span>
      <div className="pgb">
        <button className="pgn" disabled={page <= 1} title="Previous" onClick={() => onPage(page - 1)}><I n="back" s={false} /></button>
        {Array.from({ length: pages }, (_, i) => i + 1).filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1).map((p, i, a) => (
          <span key={p} style={{ display: "contents" }}>
            {i > 0 && p - a[i - 1]! > 1 ? <span className="hlp" style={{ padding: "0 4px" }}>…</span> : null}
            <button className={p === page ? "pgn on" : "pgn"} aria-current={p === page ? "page" : undefined} onClick={() => onPage(p)}>{p}</button>
          </span>
        ))}
        <button className="pgn" disabled={page >= pages} title="Next" onClick={() => onPage(page + 1)}><I n="chev" s={false} /></button>
      </div>
    </div>
  );
}

/** Small toast (same look as the preview), for "nothing saved yet" and similar notes. */
let showToast: (m: string) => void = () => {};
export const toast = (m: string) => showToast(m);
export function Toast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let h: ReturnType<typeof setTimeout>;
    showToast = (m) => { setMsg(m); clearTimeout(h); h = setTimeout(() => setMsg(null), 3200); };
    return () => { showToast = () => {}; clearTimeout(h); };
  }, []);
  return msg ? <div className="toast" role="status"><i /><span>{msg}</span></div> : null;
}

// ---- Companies area header (All companies / Requests / Billing / Packages) -------------------

export function CompaniesHeader({ tab, right }: { tab: "all" | "requests" | "billing" | "packages" | "emails"; right?: ReactNode }) {
  const { data } = usePkg<CompaniesResp>("/pkg/companies?pageSize=1");
  const k = data?.kpis;
  const v = (n: number | undefined, f: (n: number) => string = num) => (n === undefined ? "–" : f(n));
  return (
    <>
      <header className="ph pad" style={{ position: "static", boxShadow: "none" }}>
        <div className="hero">
          <div className="ph-r" style={{ alignItems: "flex-start" }}>
            <div><h1>Companies</h1><p>Every client company: its package, prices, billing and when it ends. New sign-ups wait in Requests.</p></div>
            <div className="ph-a"><Link className="btn" href="/companies/new"><I n="plus" />Add company</Link></div>
          </div>
          <div className="kpis">
            <div className="kpi"><span>Active companies</span><b className="num">{v(k?.companies)}</b><small>{k?.legacy ? `Plus ${num(k.legacy)} Legacy (no package yet)` : "With a package"}</small><span className="ki"><I n="bld" s={false} /></span></div>
            <Link className="kpi lnk-k" href="/pkg/requests"><span>Requests</span><b className="num" style={k?.requests ? { color: "var(--wa)" } : undefined}>{v(k?.requests)}</b><small>Waiting for your approval</small><span className="ki w"><I n="clock" s={false} /></span></Link>
            <div className="kpi"><span>Due from clients</span><b className="num">{v(k?.dueFromClients, inr)}</b><small>Billed but not paid yet</small><span className="ki"><I n="wal" s={false} /></span></div>
            <div className="kpi"><span>Needs attention</span><b className="num">{v(k?.needsAttention)}</b><small>Ending soon, prices not set, codes stopped</small><span className="ki w"><I n="warn" s={false} /></span></div>
          </div>
        </div>
      </header>
      <div className="body pad" style={{ paddingTop: 6, paddingBottom: 0 }}>
        <div className="ph-r" style={{ alignItems: "center" }}>
          <div className="vt" role="tablist">
            <TopTab href="/pkg" on={tab === "all"}>All companies <span style={{ color: "var(--muted)" }}>{data ? num(data.total) : ""}</span></TopTab>
            <TopTab href="/pkg/requests" on={tab === "requests"}>Requests {k?.requests ? <span className="cnt">{num(k.requests)}</span> : null}</TopTab>
            <TopTab href="/pkg/billing" on={tab === "billing"}>Billing</TopTab>
            <TopTab href="/pkg/packages" on={tab === "packages"}>Packages</TopTab>
            <TopTab href="/pkg/emails" on={tab === "emails"}>Emails</TopTab>
          </div>
          {right}
        </div>
      </div>
    </>
  );
}

function TopTab({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  const [, go] = useLocation();
  return <button role="tab" aria-selected={on} className={on ? "on" : undefined} onClick={() => !on && go(href)}>{children}</button>;
}

// ---- One company: breadcrumb, name, chips, tabs -------------------------------------------

export type CompanyTab = "overview" | "package" | "billing" | "machines" | "details" | "history";
// Overview first (owner, 17/12/2026): everything the company has, in one place. "Company details" is part of it
// (its cards are at the bottom of Overview). Was: ["details", "Company details"] between Machines and History.
const TABS: [CompanyTab, string][] = [["overview", "Overview"], ["package", "Package & limits"], ["billing", "Billing"], ["machines", "Machines & devices"], ["history", "History"]];

export function useCompany(id: number) {
  return usePkg<CompanyResp>(`/pkg/companies/${id}`);
}

export function CompanyHeader({ id, tab, crumb, back }: { id: number; tab?: CompanyTab; crumb?: string; back?: { href: string; label: string } }) {
  const { data: c, error } = useCompany(id);
  const name = c?.name ?? (error ? "Company not found" : "…");
  return (
    <header className="ph pad">
      <nav className="bc" aria-label="Breadcrumb">
        <span>Master data</span><I n="chev" s={false} /><Link href="/pkg">Companies</Link><I n="chev" s={false} />
        {crumb ? <><Link href={`/pkg/company/${id}/${tab ?? "overview"}`}>{name}</Link><I n="chev" s={false} /><span>{crumb}</span></> : <span>{name}</span>}
      </nav>
      <div className="ph-r">
        <div className="idn"><span className="lg">{c ? initials(c.name) : ""}</span>
          <div><h1>{crumb ?? name}</h1>
            {c ? (
              <div className="meta">
                <StateChip state={c.state} daysLeft={c.daysLeft} />
                {c.codesStopped ? <span className="chip c-bad"><span className="d" />Codes stopped</span> : null}
                {c.legacy ? null : <PackageChip p={c.package} />}
                {c.validTo ? <span>Valid till <b className="num" style={{ color: "var(--navy)" }}>{date(c.validTo)}</b></span> : null}
                {c.legacy ? <span className="hlp">No package yet. Works as today.</span> : <><span className="sep" /><span>Balance due <b className="num" style={c.balance > 0 ? { color: "var(--wa)" } : undefined}>{inr(c.balance)}</b></span></>}
              </div>
            ) : null}
          </div>
        </div>
        <div className="ph-a">
          <Link className="btn2" href={back?.href ?? "/pkg"}><I n="back" />{back?.label ?? "Back to companies"}</Link>
        </div>
      </div>
      {crumb ? null : (
        <nav className="tabs">
          {TABS.map(([t, label]) => <Link key={t} href={`/pkg/company/${id}/${t}`} className={t === tab ? "on" : undefined}>{label}</Link>)}
        </nav>
      )}
    </header>
  );
}

/** Note shown on forms in Phase 2b. */
export function LaterNote() {
  return (
    <div className="card" style={{ padding: "10px 14px", display: "flex", gap: 8, alignItems: "center", background: "#FFF8EC", borderColor: "#F3DDB3" }}>
      <I n="info" /><span style={{ fontSize: 13 }}><b>Read only for now.</b> This form shows the real data. Saving starts in the next phase.</span>
    </div>
  );
}

/** Header for a form page: breadcrumb, title + description, Cancel and the (Phase 3) save button. */
export function FormHeader({ id, section, sectionHref, title, dsc, saveLabel, onSave, canSave = true, busy }: {
  id: number; section: string; sectionHref: string; title: string; dsc: ReactNode; saveLabel: string;
  onSave?: () => void; canSave?: boolean; busy?: boolean;
}) {
  const { data: c } = useCompany(id);
  return (
    <header className="ph pad">
      <nav className="bc" aria-label="Breadcrumb">
        <span>Master data</span><I n="chev" s={false} /><Link href="/pkg">Companies</Link><I n="chev" s={false} />
        <Link href={`/pkg/company/${id}/package`}>{c?.name ?? "…"}</Link><I n="chev" s={false} />
        <Link href={sectionHref}>{section}</Link><I n="chev" s={false} /><span>{title}</span>
      </nav>
      <div className="ph-r">
        <div><h1>{title}<span className="dsc">{dsc}</span></h1></div>
        <div className="ph-a">
          <span className="rqn" style={{ fontSize: 12.5, color: "var(--muted)" }}><i className="rq">*</i> Required</span>
          <Link className="btn2" href={sectionHref}>Cancel</Link>
          <button className="btn" disabled={!onSave || !canSave || busy} title={onSave ? undefined : SAVE_LATER} onClick={onSave}><I n="chk" />{busy ? "Saving…" : saveLabel}</button>
        </div>
      </div>
    </header>
  );
}

/**
 * Small confirm popup (allowed: confirms only). Optional reason field; the OK button waits for it when required.
 * `onOk` returns a promise; the popup shows the server's message if it fails.
 */
export function Confirm({ title, text, okLabel, okIcon = "chk", danger, reason, reasonPlaceholder, onOk, onClose }: {
  title: string; text: ReactNode; okLabel: string; okIcon?: string; danger?: boolean;
  reason?: "required" | "optional"; reasonPlaceholder?: string;
  onOk: (reason: string) => Promise<unknown>; onClose: () => void;
}) {
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [busy, onClose]);
  const go = async () => {
    setBusy(true); setErr(null);
    try { await onOk(why.trim()); onClose(); } catch (e) { setErr(errorTextOf(e)); setBusy(false); }
  };
  return (
    <div className="mdl-bg" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="mdl" role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3><p>{text}</p>
        {reason ? (
          <div className="ff"><span className="fl">Reason {reason === "required" ? <i className="rq">*</i> : <span className="opt">Optional</span>}</span>
            <div className="in"><input autoFocus value={why} onChange={(e) => setWhy(e.target.value)} placeholder={reasonPlaceholder ?? "e.g. Payment overdue since January"} /></div></div>
        ) : null}
        {err ? <p style={{ color: "var(--bad)", margin: "10px 0 0", fontSize: 13 }}>{err}</p> : null}
        <div className="acts">
          <button className="btn2" disabled={busy} onClick={onClose}>Cancel</button>
          <button className={danger ? "btn3" : "btn"} disabled={busy || (reason === "required" && !why.trim())} onClick={go}><I n={okIcon} />{busy ? "Saving…" : okLabel}</button>
        </div>
      </div>
    </div>
  );
}

/** Read-only popup that shows a new station key once, with Copy. */
export function KeyShown({ title, keyText, onClose }: { title: string; keyText: string; onClose: () => void }) {
  return (
    <div className="mdl-bg">
      <div className="mdl" role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3><p>Copy it into the station software now. It is not shown again. The old key of this machine has stopped working.</p>
        <div className="keybox" style={{ userSelect: "all", wordBreak: "break-all" }}>{keyText}</div>
        <div className="acts">
          <button className="btn2" onClick={() => { void navigator.clipboard?.writeText(keyText).then(() => toast("Key copied."), () => toast("Could not copy. Select the key and copy it.")); }}><I n="key" />Copy key</button>
          <button className="btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

/** Red line under a form for a save error from the server. */
export function SaveError({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="note n-wa" role="alert"><I n="warn" /><span>{errorTextOf(error)}</span></div>;
}
function errorTextOf(e: unknown) {
  const any = e as { status?: number; data?: { error?: string } } | null;
  return any?.data?.error || (any?.status === 403 ? "You are not allowed to do this." : "Could not save. Please check your connection and try again.");
}

/**
 * The shared pickers (components/ari/pickers.tsx) are styled under `.ari-pg` (ari-v2.css). These wrappers put them
 * inside that scope so the calendar and the dropdown look the same as on every other page. Pickers are not changed.
 */
export function PDate(props: React.ComponentProps<typeof DateField>) {
  return <div className="ari-pg pkg-pick"><DateField {...props} /></div>;
}
export function PCombo(props: React.ComponentProps<typeof ComboBox>) {
  return <div className="ari-pg pkg-pick"><ComboBox {...props} /></div>;
}

/** Emails and web addresses: may break only after "@" or "." (QC 17/12/2026: they broke mid-word, "example.co / m").
 *  Uses <wbr>, so copying the text gives the plain address. */
export function Wrap({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  const parts = text.split(/(?<=[@.\/])/);
  return <>{parts.map((p, i) => <span key={i}>{p}{i < parts.length - 1 ? <wbr /> : null}</span>)}</>;
}
