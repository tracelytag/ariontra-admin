/** Packages (live): 3. Review request (2 steps), 4. Reject request. Approve / Reject are saved in Phase 3. */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { usePkg, type RequestsResp, type TemplatesResp, type CompanyResp } from "../api";
import { date, dateTime, initials, waited } from "../fmt";
import { useDraft, PackageCards, LimitsEditor, ModulesEditor, ChangeList, onCount, type Draft } from "../editor";
import { I, LaterNote, PageState, SAVE_LATER } from "../ui";

function useRequest(id: number) {
  const r = usePkg<RequestsResp>("/pkg/requests");
  const c = usePkg<CompanyResp>(id ? `/pkg/companies/${id}` : null);
  const t = usePkg<TemplatesResp>("/pkg/templates");
  const req = r.data?.items.find((x) => x.companyId === id);
  return { req, company: c.data, templates: t.data?.templates ?? [], loading: r.isLoading || c.isLoading || t.isLoading, error: r.error || c.error || t.error, ready: !!(r.data && c.data && t.data) };
}

function NotWaiting({ name }: { name?: string }) {
  return (
    <div className="body pad">
      <div className="card" style={{ padding: 32, textAlign: "center" }}>
        <b style={{ color: "var(--navy)", display: "block", marginBottom: 4 }}>{name ? `${name} is not waiting for approval` : "Request not found"}</b>
        <span className="hlp">It may be approved or rejected already.</span>
        <div style={{ marginTop: 12 }}><Link className="btn2 sm" href="/pkg/requests">Back to requests</Link></div>
      </div>
    </div>
  );
}

export function ReviewRequest({ id }: { id: number }) {
  const { req, company, templates, loading, error, ready } = useRequest(id);
  if (!ready) return <section className="scr on"><PageState loading={loading} error={error} /></section>;
  if (!req || req.status !== "pending") return <section className="scr on"><NotWaiting name={company?.name} /></section>;
  return <ReviewForm req={req} company={company!} templates={templates} />;
}

function ReviewForm({ req, company, templates }: { req: NonNullable<ReturnType<typeof useRequest>["req"]>; company: CompanyResp; templates: TemplatesResp["templates"] }) {
  const asked = req.requested?.templateId ?? templates.find((t) => t.mostChosen)?.id ?? templates[0]?.id ?? null;
  const initial: Draft = useMemo(() => {
    const t = templates.find((x) => x.id === asked);
    return { templateId: asked, modules: t ? [...t.modules] : [], limits: { products: t?.limits.products ?? null, skus: t?.limits.skus ?? null, users: t?.limits.users ?? null, plants: t?.limits.plants ?? null } };
  }, [asked, templates]);
  const dr = useDraft(initial, templates);
  const [step, setStep] = useState<1 | 2>(1);
  const [why, setWhy] = useState("");
  const [length, setLength] = useState("1 year");
  const [codeMode, setCodeMode] = useState<"pack" | "per_code">("pack");
  const person = req.signupBy;

  return (
    <section className="scr on">
      <header className="ph pad">
        <nav className="bc" aria-label="Breadcrumb"><span>Master data</span><I n="chev" s={false} /><Link href="/pkg">Companies</Link><I n="chev" s={false} /><Link href="/pkg/requests">Requests</Link><I n="chev" s={false} /><span>{req.name}</span></nav>
        <div className="ph-r">
          <div className="idn"><span className="lg">{initials(req.name)}</span>
            <div><h1>{req.name}</h1>
              <div className="meta"><span className="chip c-wa"><span className="d" />Waiting for approval</span><span>Sent {date(req.requestedAt)}, {waited(req.requestedAt) === "Today" ? "today" : `${waited(req.requestedAt)} ago`}</span><span className="sep" /><span>Asked for <b style={{ color: "var(--navy)" }}>{req.requested?.name ?? "no package"}</b></span></div>
            </div>
          </div>
          <div className="ph-a"><Link className="btn2" href="/pkg/requests"><I n="back" />Back to requests</Link></div>
        </div>
      </header>
      <div className="body pad">
        <div className="flay">
          <div className="fcol">
            <LaterNote />
            <div className="stepbar" role="tablist" aria-label="Steps">
              <button className={step === 1 ? "sb-st on" : "sb-st"} onClick={() => setStep(1)}><b>1</b>Package and access</button><span className="ln" />
              <button className={step === 2 ? "sb-st on" : "sb-st"} onClick={() => setStep(2)}><b>2</b>Validity and deal</button>
            </div>
            {step === 1 ? (
              <>
                <section className="card">
                  <div className="fs-h"><span className="fs-n ok"><I n="chk" /></span><div className="fs-t"><h3>Who signed up<span className="dsc">From the sign-up form.</span></h3></div></div>
                  <div className="fs-b"><div className="facts">
                    <Fact k="Company name" v={company.details.name} />
                    <Fact k="GSTIN" v={company.details.gstin} mono />
                    <Fact k="Website" v={company.details.companyUrl} />
                    <Fact k="Person (username)" v={person?.username} />
                    <Fact k="Login email" v={person?.email} />
                    <Fact k="Phone" v={person?.phone} />
                  </div></div>
                </section>
                <section className="card">
                  <div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Package<span className="dsc">Sets the modules and limits below. You can change any of them.</span></h3></div></div>
                  <div className="fs-b"><PackageCards templates={templates} value={dr.d.templateId} onPick={dr.setPackage} askedFor={req.requested?.templateId ?? null} /></div>
                </section>
                <section className="card">
                  <div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Limits<span className="dsc">Stops new items only. Nothing that exists is locked or deleted. Users = everyone in the company, Admin included. Plants = locations. QR codes have no limit; they are billed (see Billing after approval).</span></h3></div><button className="lnk" style={{ fontSize: 12.5 }} onClick={dr.resetToPackage}>Reset to package</button></div>
                  <div className="fs-b"><LimitsEditor dr={dr} /></div>
                </section>
                <section className="card">
                  <div className="fs-h"><span className="fs-n">3</span><div className="fs-t"><h3>Modules<span className="dsc">Only modules that are on appear for the company. Off = hidden everywhere (menu, pages, scan page, API, devices). Data is kept.</span></h3></div><span className="chip c-in" style={{ marginLeft: "auto" }}>{onCount(dr)}</span><button className="lnk" style={{ fontSize: 12.5 }} onClick={dr.resetToPackage}>Reset to package</button></div>
                  <div className="fs-b"><ModulesEditor dr={dr} /></div>
                </section>
                <div className="step-nav"><button className="btn" onClick={() => setStep(2)}>Next: validity and deal<I n="chev" /></button></div>
              </>
            ) : (
              <>
                <section className="card">
                  <div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Validity<span className="dsc">After the end date: sign-in and data stay, new codes stop.</span></h3></div></div>
                  <div className="fs-b"><div className="grid2">
                    <div className="ff"><span className="fl">Start date <i className="rq">*</i></span><div className="in trg"><input className="num" placeholder="DD/MM/YYYY" aria-label="Start date" /><I n="cal" style={{ color: "var(--muted)" }} /></div></div>
                    <div className="ff full"><span className="fl">Length</span><div className="seg">{["1 month", "3 months", "6 months", "1 year", "Custom"].map((x) => <button key={x} className={length === x ? "on" : undefined} onClick={() => setLength(x)}>{x}</button>)}</div></div>
                  </div></div>
                </section>
                <section className="card">
                  <div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Billing deal <span className="opt" style={{ fontWeight: 500, color: "#646E84", fontSize: 12.5 }}>Optional now</span><span className="dsc">The price you agreed. You can also fill it after approval in the Billing tab. Machines, station software and AMC are added on the Machines tab.</span></h3></div></div>
                  <div className="fs-b"><div className="grid2">
                    <div className="ff"><span className="fl">Software, per month</span><div className="in"><span className="hlp">₹</span><input placeholder="As agreed with this company" /></div></div>
                    <div className="ff"><span className="fl">QR codes</span><div className="seg"><button className={codeMode === "pack" ? "on" : undefined} onClick={() => setCodeMode("pack")}>Monthly pack + extra rate</button><button className={codeMode === "per_code" ? "on" : undefined} onClick={() => setCodeMode("per_code")}>Per code only</button></div></div>
                    {codeMode === "pack" ? (
                      <>
                        <div className="ff"><span className="fl">Pack size (codes per month)</span><div className="in"><input placeholder="e.g. 50,000" /></div></div>
                        <div className="ff"><span className="fl">Pack price, per month</span><div className="in"><span className="hlp">₹</span><input placeholder="As agreed" /></div></div>
                        <div className="ff"><span className="fl">Extra code rate</span><div className="in"><span className="hlp">₹</span><input placeholder="Per code above the pack" /></div></div>
                      </>
                    ) : (
                      <div className="ff"><span className="fl">Rate per code</span><div className="in"><span className="hlp">₹</span><input placeholder="As agreed" /></div></div>
                    )}
                  </div></div>
                </section>
                <div className="step-nav"><button className="btn2" onClick={() => setStep(1)}><I n="back" />Back to package and access</button></div>
              </>
            )}
          </div>
          <aside className="rail">
            <div className="card rc">
              <h5>Summary<span className="dsc">{person?.username ?? "The person"} gets an email and can sign in. Until the deal is set the company shows "Deal not set" and no statement is made.</span></h5>
              <div className="sumr"><span>Package</span><b>{dr.base?.name ?? "—"}</b></div>
              <div className="sumr"><span>Valid</span><b className="num">{length}</b></div>
              <div className="sumr"><span>Billing deal</span><b style={{ color: "var(--wa)" }}>Not set</b></div>
              <div className="sumr" style={{ display: "block" }}><span>{dr.changes.length ? `${dr.changes.length} change${dr.changes.length > 1 ? "s" : ""} from ${dr.base?.name}` : `No changes from ${dr.base?.name ?? "the package"}`}</span><ChangeList changes={dr.changes} /></div>
              {dr.changes.length ? <div className="ff" style={{ marginTop: 14 }}><span className="fl">Why the changes? <i className="rq">*</i></span><div className="in ta"><textarea value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. 3 shifts, no warranty for Ayurveda" /></div></div> : null}
              {step === 1
                ? <button className="btn wide" style={{ marginTop: 14 }} onClick={() => setStep(2)}>Next: validity and deal<I n="chev" /></button>
                : <button className="btn wide" style={{ marginTop: 14 }} disabled title={SAVE_LATER}><I n="chk" />Approve company</button>}
            </div>
            <div className="card rc"><h5>Not this company?<span className="dsc">Rejecting asks for a reason; {person?.username ?? "the person"} gets it by email.</span></h5><Link className="btn3 wide" href={`/pkg/requests/${req.companyId}/reject`}><I n="x" />Reject request</Link></div>
          </aside>
        </div>
      </div>
    </section>
  );
}

function Fact({ k, v, mono }: { k: string; v: string | null | undefined; mono?: boolean }) {
  return <div className="fact"><small>{k}</small>{v ? <b className={mono ? "mono" : undefined} style={mono ? { fontSize: 13 } : undefined}>{v}</b> : <b className="no">Not added</b>}</div>;
}

export function RejectRequest({ id }: { id: number }) {
  const { req, company, loading, error, ready } = useRequest(id);
  const [reason, setReason] = useState("");
  if (!ready) return <section className="scr on"><PageState loading={loading} error={error} /></section>;
  if (!req || req.status !== "pending") return <section className="scr on"><NotWaiting name={company?.name} /></section>;
  const who = req.signupBy?.username ?? "The person who signed up";
  return (
    <section className="scr on">
      <header className="ph pad">
        <nav className="bc" aria-label="Breadcrumb"><span>Master data</span><I n="chev" s={false} /><Link href="/pkg/requests">Requests</Link><I n="chev" s={false} /><Link href={`/pkg/requests/${id}`}>{req.name}</Link><I n="chev" s={false} /><span>Reject request</span></nav>
        <div className="ph-r"><div><h1>Reject request<span className="dsc">{req.name} will not be able to sign in. {who} gets your reason by email.</span></h1></div>
          <div className="ph-a"><span className="rqn" style={{ fontSize: 12.5, color: "var(--muted)" }}><i className="rq">*</i> Required</span><Link className="btn2" href={`/pkg/requests/${id}`}>Cancel</Link><button className="btn3" disabled title={SAVE_LATER}><I n="x" />Reject request</button></div></div>
      </header>
      <div className="body pad">
        <div className="flay">
          <div className="fcol">
            <LaterNote />
            <section className="card"><div className="fs-h"><span className="fs-n">1</span><div className="fs-t"><h3>Reason<span className="dsc">Shown in the email exactly as you write it. Keep it polite and short.</span></h3></div></div>
              <div className="fs-b"><div className="ff"><span className="fl">Why are you rejecting? <i className="rq">*</i><span className="dsc">The Reject button turns on once a reason is written.</span></span><div className="in ta"><textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. We could not confirm the GSTIN. Please sign up again with the correct GSTIN." /></div></div></div>
            </section>
            <section className="card"><div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Email {who} gets</h3></div></div>
              <div className="fs-b"><div className="mail"><div className="mh"><span>To <b>{req.signupBy?.email ?? req.email}</b></span><span>Subject <b>Your ARIONTRA request was not approved</b></span></div>
                <div className="mb"><p>Hello {who},</p><p>Thank you for signing up {req.name}. We could not approve the request this time.</p><p><b>Reason:</b> {reason.trim() ? reason : <span className="hlp">your reason appears here</span>}</p><p>Questions? WhatsApp +91 83208 06645 or reply to this email.</p></div></div></div>
            </section>
          </div>
          <aside className="rail"><div className="card rc"><h5>What happens<span className="dsc">No package, no codes and no bill for this company.</span></h5><ul className="chk">
            <li><span className="b n"><I n="x" s={false} /></span>Sign-in stays blocked</li>
            <li><span className="b y"><I n="mail" s={false} /></span>Email with your reason</li>
            <li><span className="b y"><I n="clock" s={false} /></span>Stays in Requests as Rejected for 30 days</li></ul>
            <p className="hlp" style={{ marginTop: 10 }}>Sent {dateTime(req.requestedAt)}</p>
          </div></aside>
        </div>
      </div>
    </section>
  );
}
