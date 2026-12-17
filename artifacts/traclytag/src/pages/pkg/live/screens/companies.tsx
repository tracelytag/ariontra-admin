/** Packages (live): 1. All companies, 2. Requests. Same look as the approved v5 screens a0 / a1. */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { usePkg, type CompaniesResp, type RequestsResp } from "../api";
import { date, num, inr, waited } from "../fmt";
import { CompaniesHeader, I, Ini, PackageChip, Pager, RowsState, StateChip } from "../ui";

const FILTERS: [string, string][] = [["", "All"], ["ending", "Ending in 30 days"], ["expired", "Expired"], ["stopped", "Codes stopped"], ["nodeal", "Deal not set"], ["legacy", "Legacy"]];

export function AllCompanies() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  // Ask the server only after typing stops for a moment.
  const [typed, setTyped] = useState("");
  useEffect(() => { const h = setTimeout(() => setTyped(search.trim()), 300); return () => clearTimeout(h); }, [search]);
  const q = new URLSearchParams({ page: String(page), pageSize: "25", ...(typed ? { search: typed } : {}), ...(filter ? { filter } : {}) });
  const { data, isLoading, error } = usePkg<CompaniesResp>(`/pkg/companies?${q}`);
  const items = data?.items ?? [];
  const searching = !!search.trim() || !!filter;

  return (
    <section className="scr on">
      <CompaniesHeader
        tab="all"
        right={
          <label className="in" style={{ width: 300 }}>
            <I n="srch" style={{ color: "var(--muted)" }} />
            <input placeholder="Search company or city" aria-label="Search companies" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </label>
        }
      />
      <div className="body pad" style={{ paddingTop: 16, display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="ph-r" style={{ alignItems: "center" }}>
          <div className="seg">
            {FILTERS.map(([f, label]) => (
              <button key={f} className={filter === f ? "on" : undefined} onClick={() => { setFilter(f); setPage(1); }}>{label}</button>
            ))}
          </div>
        </div>
        <div>
          <div className="tw">
            <table style={{ minWidth: 1000 }}>
              <thead><tr><th style={{ width: "28%" }}>Company</th><th>Package</th><th>Valid till</th><th>Users</th><th className="money">Balance due</th><th>Status</th><th /></tr></thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id}>
                    <td><div className="nm"><Ini name={c.name} muted={c.legacy} /><div><b>{c.name}</b><span>{[c.city, c.machines ? `${num(c.machines)} machine${c.machines > 1 ? "s" : ""}` : null].filter(Boolean).join(" · ") || c.email}</span></div></div></td>
                    <td><PackageChip p={c.package} /></td>
                    <td className="num">{c.validTo ? date(c.validTo) : "—"}</td>
                    <td className="num">{c.users.limit === null ? num(c.users.used) : `${num(c.users.used)} of ${num(c.users.limit)}`}</td>
                    <td className="money">{c.legacy ? "—" : c.balance > 0 ? <b style={{ color: "var(--wa)" }}>{inr(c.balance)}</b> : inr(c.balance)}</td>
                    <td>{!c.legacy && !c.dealSet && c.state === "active" && !c.codesStopped ? <span className="chip c-bad"><span className="d" />Deal not set</span> : <StateChip state={c.state} daysLeft={c.daysLeft} codesStopped={c.codesStopped} />}</td>
                    <td className="r">
                      {!c.legacy && !c.dealSet ? <Link href={`/pkg/company/${c.id}/billing`}>Set deal ›</Link> : <Link href={`/pkg/company/${c.id}/overview`}>Open ›</Link>}
                    </td>
                  </tr>
                ))}
                <RowsState
                  cols={7} loading={isLoading} error={error} empty={!!data && items.length === 0}
                  emptyTitle={searching ? "No companies match" : "No companies yet"}
                  emptyText={searching ? "Try another filter or clear the search." : "Companies appear here once they are added or approved."}
                  action={searching ? <button className="btn2 sm" onClick={() => { setSearch(""); setFilter(""); setPage(1); }}>Reset filters</button> : null}
                />
              </tbody>
            </table>
          </div>
          {data && data.matched > 0 ? <Pager page={data.page} pages={data.pages} total={data.matched} word={["company", "companies"]} onPage={setPage} /> : null}
        </div>
      </div>
    </section>
  );
}

export function Requests() {
  const [search, setSearch] = useState("");
  const { data, isLoading, error } = usePkg<RequestsResp>("/pkg/requests");
  const s = search.trim().toLowerCase();
  const items = (data?.items ?? []).filter((r) => !s || [r.name, r.email, r.signupBy?.username, r.signupBy?.email].some((x) => (x ?? "").toLowerCase().includes(s)));

  return (
    <section className="scr on">
      <CompaniesHeader
        tab="requests"
        right={
          <label className="in" style={{ width: 320 }}>
            <I n="srch" style={{ color: "var(--muted)" }} />
            <input placeholder="Search company, person or email" aria-label="Search requests" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
        }
      />
      <div className="body pad" style={{ paddingTop: 16, display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <div className="tw">
            <table style={{ minWidth: 920 }}>
              <thead><tr><th style={{ width: "30%" }}>Company</th><th>Signed up by</th><th>Asked for</th><th>Sent on</th><th>Waiting</th><th /></tr></thead>
              <tbody>
                {items.map((r) => r.status === "pending" ? (
                  <tr key={r.companyId}>
                    <td><div className="nm"><Ini name={r.name} /><div><b>{r.name}</b><span>{r.companyUrl || r.email}</span></div></div></td>
                    <td>{r.signupBy ? <><b style={{ fontWeight: 600, color: "var(--navy)" }}>{r.signupBy.fullName || r.signupBy.username}</b><div className="hlp">{[r.signupBy.fullName ? r.signupBy.username : null, r.signupBy.email, r.signupBy.phone].filter(Boolean).join(" · ")}</div></> : <span className="hlp">Not known</span>}</td>
                    <td>{r.requested ? <span className="chip c-in">{r.requested.name}</span> : <span className="hlp">Not chosen</span>}</td>
                    <td className="num">{date(r.requestedAt)}</td>
                    <td>{waited(r.requestedAt) === "Today" ? <span className="chip c-ne">Today</span> : <span className="chip c-wa"><span className="d" />{waited(r.requestedAt)}</span>}</td>
                    <td className="r"><Link className="btn sm" href={`/pkg/requests/${r.companyId}`}>Review <I n="chev" /></Link></td>
                  </tr>
                ) : (
                  <tr key={r.companyId} style={{ background: "var(--soft)" }}>
                    <td><div className="nm"><Ini name={r.name} muted /><div><b style={{ color: "var(--muted)" }}>{r.name}</b><span>{r.companyUrl || r.email}</span></div></div></td>
                    <td><span className="hlp">{[r.signupBy?.username, r.signupBy?.email].filter(Boolean).join(" · ") || "Not known"}</span></td>
                    <td>{r.requested ? <span className="chip c-ne">{r.requested.name}</span> : "—"}</td>
                    <td className="num">{date(r.requestedAt)}</td>
                    <td><span className="chip c-bad">Rejected {r.decidedAt ? date(r.decidedAt).slice(0, 5) : ""}</span></td>
                    <td className="r"><span className="hlp" title={r.rejectReason ?? undefined}>Reason sent</span></td>
                  </tr>
                ))}
                <RowsState
                  cols={6} loading={isLoading} error={error} empty={!!data && items.length === 0}
                  emptyTitle={s ? "No requests match" : "No requests yet"}
                  emptyText={s ? "Try another name or email." : "New sign-ups wait here until you approve them."}
                  action={s ? <button className="btn2 sm" onClick={() => setSearch("")}>Reset filters</button> : null}
                />
              </tbody>
            </table>
          </div>
          {items.length > 0 ? <Pager page={1} pages={1} total={items.length} word={["request", "requests"]} onPage={() => {}} /> : null}
        </div>
      </div>
    </section>
  );
}
