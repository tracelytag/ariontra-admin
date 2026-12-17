/** Packages (live): 3. Review request (3 steps, owner 17/12/2026: request → package and limits → prices and validity) with Approve, 4. Reject request. Phase 3b: saves to /api/pkg. */
import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { usePkg, usePkgSave, type RequestsResp, type TemplatesResp, type CompanyResp, isoOf, dateOf, todayIso, endOf, parseAmount } from "../api";
import { date, dateTime, initials, waited } from "../fmt";
import { useDraft, PackageCards, LimitsEditor, ModulesEditor, ChangeList, onCount, type Draft } from "../editor";
import { I, PageState, SaveError, toast, PDate, Wrap } from "../ui";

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
  return <ReviewForm req={req} company={company!} templates={templates.filter((t) => t.isActive)} />;
}

const LENGTHS: [string, number][] = [["1 month", 1], ["3 months", 3], ["6 months", 6], ["1 year", 12]];

/** Validity: start date + length (or a custom end date). Shared with "Give a package". */
export function useValidity() {
  const [start, setStart] = useState<Date | null>(dateOf(todayIso()));
  const [months, setMonths] = useState<number | "custom">(12);
  const [customEnd, setCustomEnd] = useState<Date | null>(null);
  const from = isoOf(start);
  const to = months === "custom" ? isoOf(customEnd) : from ? endOf(from, months) : null;
  const ok = !!from && !!to && to >= from;
  return { start, setStart, months, setMonths, customEnd, setCustomEnd, from, to, ok };
}
export type Validity = ReturnType<typeof useValidity>;

export function ValidityFields({ v }: { v: Validity }) {
  return (
    <div className="grid2">
      <div className="ff"><span className="fl">Start date <i className="rq">*</i></span><PDate value={v.start} onChange={v.setStart} ariaLabel="Start date" /></div>
      <div className="ff full"><span className="fl">Length</span><div className="seg">
        {LENGTHS.map(([l, m]) => <button key={l} className={v.months === m ? "on" : undefined} onClick={() => v.setMonths(m)}>{l}</button>)}
        <button className={v.months === "custom" ? "on" : undefined} onClick={() => v.setMonths("custom")}>Custom</button>
      </div></div>
      {v.months === "custom"
        ? <div className="ff"><span className="fl">End date <i className="rq">*</i></span><PDate value={v.customEnd} onChange={v.setCustomEnd} ariaLabel="End date" isDisabled={(d) => !!v.start && d < v.start} disabledMessage="The end date cannot be before the start date" /></div>
        : <div className="ff"><span className="fl">End date</span><div className="in trg" style={{ background: "var(--soft2)" }}><b className="num">{date(v.to)}</b><span className="hlp">{v.from && v.to ? `${Math.round((Date.parse(v.to) - Date.parse(v.from)) / 86400000) + 1} days` : ""}</span></div></div>}
    </div>
  );
}

function ReviewForm({ req, company, templates }: { req: NonNullable<ReturnType<typeof useRequest>["req"]>; company: CompanyResp; templates: TemplatesResp["templates"] }) {
  const [, go] = useLocation();
  const asked = req.requested?.templateId ?? templates.find((t) => t.mostChosen)?.id ?? templates[0]?.id ?? null;
  const initial: Draft = useMemo(() => {
    const t = templates.find((x) => x.id === asked);
    return { templateId: asked, modules: t ? [...t.modules] : [], limits: { products: t?.limits.products ?? null, skus: t?.limits.skus ?? null, users: t?.limits.users ?? null, plants: t?.limits.plants ?? null } };
  }, [asked, templates]);
  const dr = useDraft(initial, templates);
  const v = useValidity();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [why, setWhy] = useState("");
  const [codeMode, setCodeMode] = useState<"pack" | "per_code">("pack");
  const [deal, setDeal] = useState({ softwareMonthly: "", packSize: "", packPrice: "", extraCodeRate: "", perCodeRate: "" });
  const setD = (k: keyof typeof deal) => (e: React.ChangeEvent<HTMLInputElement>) => setDeal({ ...deal, [k]: e.target.value });
  const save = usePkgSave("POST", `/pkg/requests/${req.companyId}/approve`);
  const person = req.signupBy;
  // Owner decision D (17/12/2026): prices are required at approval, unless "Set prices later" is ticked.
  const [later, setLater] = useState(false);
  const filledP = (k: keyof typeof deal) => parseAmount(deal[k]) !== null;
  const missing = later ? [] : [
    ...(filledP("softwareMonthly") ? [] : ["software price"]),
    ...(codeMode === "pack"
      ? [...(filledP("packSize") ? [] : ["pack size"]), ...(filledP("packPrice") ? [] : ["pack price"]), ...(filledP("extraCodeRate") ? [] : ["extra code rate"])]
      : (filledP("perCodeRate") ? [] : ["rate per code"])),
  ];
  const dealGiven = !later;
  const pricesState = later ? "Set later" : missing.length ? "Incomplete" : "Set";
  const needWhy = dr.changes.length > 0;
  const blockers = [...(v.ok ? [] : ["validity dates"]), ...missing, ...(needWhy && !why.trim() ? ["why the package differs"] : [])];
  const canApprove = blockers.length === 0 && !save.isPending;

  const approve = () => {
    const n = (s: string) => parseAmount(s);
    save.mutateAsync({
      templateId: dr.d.templateId, modules: dr.d.modules, limits: dr.d.limits, validFrom: v.from, validTo: v.to,
      ...(needWhy ? { reason: why.trim() } : {}),
      ...(dealGiven ? { deal: codeMode === "pack"
        ? { softwareMonthly: n(deal.softwareMonthly), codeMode, packSize: n(deal.packSize), packPrice: n(deal.packPrice), extraCodeRate: n(deal.extraCodeRate) }
        : { softwareMonthly: n(deal.softwareMonthly), codeMode, perCodeRate: n(deal.perCodeRate) } } : {}),
    }).then((r: any) => { // QC 17/12/2026: the server sends the email in the background, so the screen cannot know it arrived. Was: "Email sent to …".
      toast(r?.emailTo ? `${req.name} approved. Approval email going to ${r.emailTo} (Packages → Emails shows if it failed).` : `${req.name} approved. No Admin email on file, so no email was sent.`); go(`/pkg/company/${req.companyId}/machines?next=1`); }, () => {});
  };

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
            <div className="stepbar" role="tablist" aria-label="Steps">
              <button className={step === 1 ? "sb-st on" : "sb-st"} onClick={() => setStep(1)}><b>1</b>Request</button><span className="ln" />
              <button className={step === 2 ? "sb-st on" : "sb-st"} onClick={() => setStep(2)}><b>2</b>Package and limits</button><span className="ln" />
              <button className={step === 3 ? "sb-st on" : "sb-st"} onClick={() => setStep(3)}><b>3</b>Prices and validity</button>
            </div>
            {step === 1 ? (
              <>
                <section className="card">
                  <div className="fs-h"><span className="fs-n ok"><I n="chk" /></span><div className="fs-t"><h3>Who signed up<span className="dsc">From the sign-up form.</span></h3></div></div>
                  <div className="fs-b"><div className="facts">
                    <Fact k="Company name" v={company.details.name} />
                    <Fact k="GSTIN" v={company.details.gstin} mono />
                    <Fact k="Website" v={company.details.companyUrl} />
                    <Fact k="Person" v={person ? (person.fullName ? `${person.fullName} (${person.username})` : person.username) : null} />
                    <Fact k="Login email" v={person?.email} />
                    <Fact k="Phone" v={person?.phone} />
                  </div></div>
                </section>
                {/* QC 17/12/2026: removed, the header already shows "Asked for <package>" and when it was sent.
                    <section className="card">
                    <div className="fs-h"><div className="fs-t"><h3>What they asked for<span className="dsc">The package chosen at sign-up. You set the real package, limits and prices in the next steps.</span></h3></div></div>
                    <div className="fs-b"><div className="facts">
                    <Fact k="Package asked for" v={req.requested?.name ?? null} />
                    <Fact k="Sent" v={`${date(req.requestedAt)} (${waited(req.requestedAt) === "Today" ? "today" : `${waited(req.requestedAt)} ago`})`} />
                    </div></div>
                    </section> */}
                <div className="step-nav"><button className="btn" onClick={() => setStep(2)}>Next: package and limits<I n="chev" /></button></div>
              </>
            ) : step === 2 ? (
              <>
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>Package<span className="dsc">Sets the modules and limits below. You can change any of them.</span></h3></div></div>
                  <div className="fs-b"><PackageCards templates={templates} value={dr.d.templateId} onPick={dr.setPackage} askedFor={req.requested?.templateId ?? null} /></div>
                </section>
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>Limits<span className="dsc">Stops new items only. Nothing that exists is locked or deleted. Users = everyone in the company, Admin included. Plants = locations. QR codes have no limit; they are billed (see Billing after approval).</span></h3></div><button className="lnk" style={{ fontSize: 12.5 }} onClick={dr.resetToPackage}>Reset to package</button></div>
                  <div className="fs-b"><LimitsEditor dr={dr} /></div>
                </section>
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>Modules<span className="dsc">Only modules that are on appear for the company. Off = hidden everywhere (menu, pages, scan page, API, devices). Data is kept.</span></h3></div><span className="chip c-in" style={{ marginLeft: "auto" }}>{onCount(dr)}</span><button className="lnk" style={{ fontSize: 12.5 }} onClick={dr.resetToPackage}>Reset to package</button></div>
                  <div className="fs-b"><ModulesEditor dr={dr} compact /></div>
                </section>
                <div className="step-nav"><button className="btn2" onClick={() => setStep(1)}><I n="back" />Back to request</button><button className="btn" onClick={() => setStep(3)}>Next: prices and validity<I n="chev" /></button></div>
              </>
            ) : (
              <>
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>Validity<span className="dsc">After the end date: sign-in and data stay, new codes stop.</span></h3></div></div>
                  <div className="fs-b"><ValidityFields v={v} /></div>
                </section>
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>Software price<span className="dsc">Per month, as agreed with this company. PDF list prices are only hints.</span></h3></div></div>
                  <div className="fs-b"><div className="grid2">
                    <div className="ff"><span className="fl">Software, per month {later ? null : <i className="rq">*</i>}</span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={deal.softwareMonthly} onChange={setD("softwareMonthly")} placeholder="As agreed with this company" /></div></div>
                  </div></div>
                </section>
                <section className="card">
                  <div className="fs-h"><div className="fs-t"><h3>QR code price<span className="dsc">QR codes have no limit; they are billed. A monthly pack with a rate above it, or a rate per code. Machines, station software and AMC come next, on the Machines page.</span></h3></div></div>
                  <div className="fs-b"><div className="grid2">
                    <div className="ff full"><span className="fl">How codes are billed</span><div className="seg"><button className={codeMode === "pack" ? "on" : undefined} onClick={() => setCodeMode("pack")}>Monthly pack + extra rate</button><button className={codeMode === "per_code" ? "on" : undefined} onClick={() => setCodeMode("per_code")}>Per code only</button></div></div>
                    {codeMode === "pack" ? (
                      <>
                        <div className="ff"><span className="fl">Pack size (codes per month) {later ? null : <i className="rq">*</i>}</span><div className="in"><input inputMode="numeric" value={deal.packSize} onChange={setD("packSize")} placeholder="e.g. 50,000" /></div></div>
                        <div className="ff"><span className="fl">Pack price, per month {later ? null : <i className="rq">*</i>}</span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={deal.packPrice} onChange={setD("packPrice")} placeholder="As agreed" /></div></div>
                        <div className="ff"><span className="fl">Extra code rate {later ? null : <i className="rq">*</i>}</span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={deal.extraCodeRate} onChange={setD("extraCodeRate")} placeholder="Per code above the pack" /></div></div>
                      </>
                    ) : (
                      <div className="ff"><span className="fl">Rate per code {later ? null : <i className="rq">*</i>}</span><div className="in"><span className="hlp">₹</span><input inputMode="decimal" value={deal.perCodeRate} onChange={setD("perCodeRate")} placeholder="As agreed" /></div></div>
                    )}
                  </div>
                  <label className="later"><input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} /> <span><b>Set prices later</b> — the company shows "Prices not set" and no statement is made until you set them in Billing.</span></label>
                  </div>
                </section>
                <SaveError error={save.error} />
                <div className="step-nav"><button className="btn2" onClick={() => setStep(2)}><I n="back" />Back</button><button className="btn" disabled={!canApprove} onClick={approve}><I n="chk" />{save.isPending ? "Approving…" : "Approve company"}</button></div>
                {blockers.length ? <p className="hlp" style={{ textAlign: "right", margin: "-6px 0 0" }}>To approve, add: {blockers.join(", ")}.</p> : null}
              </>
            )}
          </div>
          <aside className="rail">
            <div className="card rc">
              <h5>Summary<span className="dsc">{person?.fullName || person?.username || "The person"} gets an email when you approve.</span></h5>
              <div className="sumr"><span>Package</span><b>{dr.base?.name ?? "—"}</b></div>
              {/* QC 17/12/2026: validity and prices show from step 3, where they are chosen (they showed defaults on step 1). */}
              {step === 3 ? <div className="sumr"><span>Valid</span><b className="num">{v.ok ? `${date(v.from)} – ${date(v.to)}` : "Pick the dates"}</b></div> : null}
              {step === 3 ? <div className="sumr"><span>Prices</span><b style={pricesState === "Set" ? undefined : { color: "var(--wa)" }}>{pricesState}</b></div> : null}
              <div className="sumr"><span>Next</span><b>Machines (optional)</b></div>
              {step === 1 ? null : <div className="sumr" style={{ display: "block" }}><span>{dr.changes.length ? `${dr.changes.length} change${dr.changes.length > 1 ? "s" : ""} from ${dr.base?.name}` : `No changes from ${dr.base?.name ?? "the package"}`}</span><ChangeList changes={dr.changes} /></div>}
              {needWhy ? <div className="ff" style={{ marginTop: 14 }}><span className="fl">Why the changes? <i className="rq">*</i></span><div className="in ta"><textarea value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. 3 shifts, no warranty for Ayurveda" /></div></div> : null}
              {step < 3
                ? <button className="btn wide" style={{ marginTop: 14 }} onClick={() => setStep(step === 1 ? 2 : 3)}>{step === 1 ? "Next: package and limits" : "Next: prices and validity"}<I n="chev" /></button>
                : <button className="btn wide" style={{ marginTop: 14 }} disabled={!canApprove} onClick={approve}><I n="chk" />{save.isPending ? "Approving…" : "Approve company"}</button>}
              {step === 3 && blockers.length ? <p className="hlp" style={{ marginTop: 8 }}>To approve, add: {blockers.join(", ")}.</p> : null}
            </div>
            <div className="card rc"><h5>Not this company?<span className="dsc">Rejecting asks for a reason; {person?.username ?? "the person"} gets it by email.</span></h5><Link className="btn3 wide" href={`/pkg/requests/${req.companyId}/reject`}><I n="x" />Reject request</Link></div>
          </aside>
        </div>
      </div>
    </section>
  );
}

function Fact({ k, v, mono }: { k: string; v: string | null | undefined; mono?: boolean }) {
  return <div className="fact"><small>{k}</small>{v ? <b className={mono ? "mono" : undefined} style={mono ? { fontSize: 13 } : undefined}><Wrap text={v} /></b> : <b className="no">Not added</b>}</div>;
}

export function RejectRequest({ id }: { id: number }) {
  const { req, company, loading, error, ready } = useRequest(id);
  const [reason, setReason] = useState("");
  const [, go] = useLocation();
  const save = usePkgSave("POST", `/pkg/requests/${id}/reject`);
  if (!ready) return <section className="scr on"><PageState loading={loading} error={error} /></section>;
  if (!req || req.status !== "pending") return <section className="scr on"><NotWaiting name={company?.name} /></section>;
  const who = req.signupBy?.username ?? "The person who signed up";
  const reject = () => save.mutateAsync({ reason: reason.trim() })
    .then((r: any) => { toast(r?.emailTo ? `Request rejected. Email going to ${r.emailTo} (Packages → Emails shows if it failed).` : "Request rejected. No email on file, so no email was sent."); go("/pkg/requests"); }, () => {});
  return (
    <section className="scr on">
      <header className="ph pad">
        <nav className="bc" aria-label="Breadcrumb"><span>Master data</span><I n="chev" s={false} /><Link href="/pkg/requests">Requests</Link><I n="chev" s={false} /><Link href={`/pkg/requests/${id}`}>{req.name}</Link><I n="chev" s={false} /><span>Reject request</span></nav>
        <div className="ph-r"><div><h1>Reject request<span className="dsc">{req.name} will not be able to sign in. {who} gets your reason by email.</span></h1></div>
          <div className="ph-a"><span className="rqn" style={{ fontSize: 12.5, color: "var(--muted)" }}><i className="rq">*</i> Required</span><Link className="btn2" href={`/pkg/requests/${id}`}>Cancel</Link><button className="btn3" disabled={!reason.trim() || save.isPending} onClick={reject}><I n="x" />{save.isPending ? "Rejecting…" : "Reject request"}</button></div></div>
      </header>
      <div className="body pad">
        <div className="flay">
          <div className="fcol">
            <SaveError error={save.error} />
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
            <li><span className="b y"><I n="clock" s={false} /></span>Stays in Requests as Rejected</li></ul>
            <p className="hlp" style={{ marginTop: 10 }}>Sent {dateTime(req.requestedAt)}</p>
          </div></aside>
        </div>
      </div>
    </section>
  );
}
