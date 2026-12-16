import { useState, useEffect } from "react";
import { 
  useGetMyCompany, 
  useGetCurrentUser,
  useListCompanies
} from "@workspace/api-client-react";
import { toast } from "sonner";
import {
  HelpCircle, Globe, Code2, Key, Copy, Check, RefreshCw, BookOpen, ArrowRight, ShieldCheck, Server, Loader2, Eye, EyeOff, Mail, Info, AlertTriangle,
} from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";
import { ComboBox } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
/* v4: the old Card / Button / Input / Tabs / native Select imports are no longer used (Support now uses the v4 look and the shared ComboBox). */

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same API calls (my-company GET / PUT, regenerate-api-key POST, send-test-email POST), same roles and rules.
 * Hidden (commented out, not deleted): the made-up status lines ("ONLINE", "Wildcard TLS certificate verified active",
 * "DNS validation server running at 142.250.190.46", "Production Node 04"), the dead "Open API Docs" link (href="#"),
 * and the "API Authorization Token" in the company portal (it is a login shortcut, owner to confirm). Regenerate uses a popup instead of the browser confirm().
 */

export default function Support() {
  const { data: currentUser } = useGetCurrentUser();
  const isSuperMaster = currentUser?.role === "super_master";

  const getApiBaseUrl = () => {
    if (typeof window === "undefined") return "";
    const { protocol, hostname, port } = window.location;
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return `${protocol}//${hostname}:3000/api`;
    }
    if (port && port !== "80" && port !== "443") {
      return `${protocol}//${hostname}:3000/api`;
    }
    return `${window.location.origin}/api`;
  };

  const getAuthToken = () => {
    if (!currentUser) return "";
    if (currentUser.role === "super_master") return "supermaster";
    // if (currentUser.role === "master") return "master"; // "master" role removed (owner, 16/12/2026)
    if (currentUser.role === "client_admin") return "demo_admin";
    return "demo_op";
  };

  const { data: companies = [] } = useListCompanies({
    query: {
      enabled: isSuperMaster,
    }
  } as any);

  const [selectedCompanyId, setSelectedCompanyId] = useState<number>(1);
  const [adminCompany, setAdminCompany] = useState<any>(null);
  const [isAdminCompanyLoading, setIsAdminCompanyLoading] = useState(false);

  const fetchAdminCompany = async (id: number) => {
    setIsAdminCompanyLoading(true);
    try {
      const res = await fetch(`/api/companies/my-company?companyId=${id}`);
      if (res.ok) {
        const data = await res.json();
        setAdminCompany(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsAdminCompanyLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperMaster) {
      fetchAdminCompany(selectedCompanyId);
    }
  }, [selectedCompanyId, isSuperMaster]);

  const { data: myCompany, refetch: refetchMyCompany, isLoading: isMyCompanyLoading } = useGetMyCompany({
    query: {
      enabled: !isSuperMaster && !!currentUser?.companyId,
    }
  } as any);

  const company = isSuperMaster ? adminCompany : myCompany;
  const isLoading = isSuperMaster ? isAdminCompanyLoading : isMyCompanyLoading;

  const refetchCompany = () => {
    if (isSuperMaster) {
      fetchAdminCompany(selectedCompanyId);
    } else {
      refetchMyCompany();
    }
  };

  const [supportMode, setSupportMode] = useState<"system" | "company">("system");

  // --- SMTP Test States ---
  const [smtpPassword, setSmtpPassword] = useState("");
  const [smtpRecipient, setSmtpRecipient] = useState("");
  const [isSendingSmtpTest, setIsSendingSmtpTest] = useState(false);
  const [smtpError, setSmtpError] = useState<string | null>(null);
  const [smtpSuccess, setSmtpSuccess] = useState<string | null>(null);

  const handleSendSmtpTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smtpPassword || !smtpRecipient) {
      toast.error("Please fill in both fields");
      return;
    }
    setIsSendingSmtpTest(true);
    setSmtpError(null);
    setSmtpSuccess(null);
    try {
      const res = await fetch("/api/auth/send-test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: smtpPassword, recipient: smtpRecipient })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send test email");
      }
      setSmtpSuccess(data.message || "Test email sent successfully!");
      toast.success("Test email sent successfully!");
    } catch (err: any) {
      setSmtpError(err.message || "An unknown error occurred");
      toast.error("Failed to send SMTP test email");
    } finally {
      setIsSendingSmtpTest(false);
    }
  };
  const [domainInput, setDomainInput] = useState("");
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedWidget, setCopiedWidget] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  const [isUpdatingDomain, setIsUpdatingDomain] = useState(false);
  const [isRegeneratingKey, setIsRegeneratingKey] = useState(false);

  useEffect(() => {
    if (company?.companyUrl) {
      setDomainInput(company.companyUrl);
    } else {
      setDomainInput("");
    }
  }, [company]);

  const handleSaveDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDomain = domainInput.trim().toLowerCase();
    if (trimmedDomain && (!trimmedDomain.startsWith("verify.") || trimmedDomain.split(".").filter(Boolean).length < 3)) {
      toast.error("Custom domain must use 'verify' as the subdomain (e.g., verify.company.com)");
      return;
    }
    setIsUpdatingDomain(true);
    try {
      const url = isSuperMaster ? `/api/companies/my-company?companyId=${selectedCompanyId}` : `/api/companies/my-company`;
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyUrl: trimmedDomain || null })
      });
      if (!res.ok) throw new Error("Failed to save domain");
      toast.success("Custom domain configuration saved successfully!");
      refetchCompany();
    } catch (err: any) {
      toast.error(err.message || "Failed to update custom domain");
    } finally {
      setIsUpdatingDomain(false);
    }
  };

  const [regenOpen, setRegenOpen] = useState(false);
  const [tab, setTab] = useState<"overview" | "domain" | "widget" | "api">("overview");
  const handleRegenerateKey = async () => {
    // Was: if (confirm("Are you sure you want to regenerate your API Key? Any existing applications using this key will lose access immediately.")) {
    {
      setIsRegeneratingKey(true);
      try {
        const url = isSuperMaster ? `/api/companies/my-company/regenerate-api-key?companyId=${selectedCompanyId}` : `/api/companies/my-company/regenerate-api-key`;
        const res = await fetch(url, {
          method: "POST",
        });
        if (!res.ok) throw new Error("Failed to regenerate API key");
        toast.success("New API key generated successfully!");
        refetchCompany();
      } catch (err: any) {
        toast.error(err.message || "Failed to regenerate API key");
      } finally {
        setIsRegeneratingKey(false);
      }
    }
  };

  const copyToClipboard = (text: string, type: "key" | "widget") => {
    navigator.clipboard.writeText(text);
    if (type === "key") {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
      toast.success("API key copied to clipboard");
    } else {
      setCopiedWidget(true);
      setTimeout(() => setCopiedWidget(false), 2000);
      toast.success("Widget code copied to clipboard");
    }
  };

  const isMaster = currentUser?.role === "super_master";

  // Widget Code Generation
  const appOrigin = window.location.origin;
  const widgetCodeSnippet = `<!-- TraclyTag Verification Widget -->
<div id="traclytag-verification-widget"></div>
<script>
  (function() {
    var container = document.getElementById("traclytag-verification-widget");
    if (!container) return;
    
    container.innerHTML = \`
      <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 450px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background: #fff; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
        <div style="text-align: center; margin-bottom: 20px;">
          <h3 style="margin: 0 0 8px 0; color: #0f172a; font-size: 1.25rem; font-weight: 700;">Verify Product Authenticity</h3>
          <p style="margin: 0; color: #64748b; font-size: 0.875rem;">Enter secure barcode/serial code</p>
        </div>
        <div style="margin-bottom: 16px;">
          <input type="text" id="tt-serial-input" placeholder="Enter Serial Number" style="width: 100%; box-sizing: border-box; padding: 12px 16px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.875rem; outline: none;" />
        </div>
        <button id="tt-verify-btn" style="width: 100%; padding: 12px; background: #2563eb; color: #fff; border: none; border-radius: 8px; font-size: 0.875rem; font-weight: 600; cursor: pointer; transition: background 0.2s;">Verify Now</button>
        <div id="tt-result" style="margin-top: 20px; display: none;"></div>
      </div>
    \`;
    
    var btn = document.getElementById("tt-verify-btn");
    var input = document.getElementById("tt-serial-input");
    var resultDiv = document.getElementById("tt-result");
    
    btn.addEventListener("click", function() {
      var val = input.value.trim();
      if (!val) return;
      btn.disabled = true;
      btn.innerText = "Verifying...";
      
      fetch("${appOrigin}/api/codes/public/" + encodeURIComponent(val) + "?customerName=WidgetScan&mobileNumber=9999999999&zipCode=000000")
        .then(function(r) { return r.json(); })
        .then(function(data) {
          btn.disabled = false;
          btn.innerText = "Verify Now";
          resultDiv.style.display = "block";
          if (data.error) {
            resultDiv.innerHTML = '<div style="padding: 12px; border-radius: 8px; background: #fef2f2; color: #991b1b; font-size: 0.875rem; border: 1px solid #fee2e2;">❌ ' + data.error + '</div>';
          } else {
            resultDiv.innerHTML = \`
              <div style="padding: 16px; border-radius: 8px; background: #f0fdf4; color: #166534; font-size: 0.875rem; border: 1px solid #dcfce7; line-height: 1.5; text-align: left;">
                <div style="font-weight: 700; margin-bottom: 6px; font-size: 0.95rem;">✅ Authenticity Verified</div>
                <div><strong>Product:</strong> \\\${data.productName}</div>
                <div><strong>Batch:</strong> \\\${data.batchNumber || 'N/A'}</div>
                <div><strong>Mfg Date:</strong> \\\${data.mfgDate ? new Date(data.mfgDate).toLocaleDateString() : 'N/A'}</div>
                <div><strong>Expiry:</strong> \\\${data.expiryDate ? new Date(data.expiryDate).toLocaleDateString() : 'N/A'}</div>
                <div><strong>Owner:</strong> \\\${data.companyName}</div>
              </div>
            \`;
          }
        })
        .catch(function() {
          btn.disabled = false;
          btn.innerText = "Verify Now";
          resultDiv.style.display = "block";
          resultDiv.innerHTML = '<div style="padding: 12px; border-radius: 8px; background: #fef2f2; color: #991b1b; font-size: 0.875rem; border: 1px solid #fee2e2;">❌ Network error. Please try again.</div>';
        });
    });
  })();
</script>`;

  const copyText = (text: string, msg: string) => { navigator.clipboard.writeText(text); toast.success(msg); };
  const showSystem = isMaster && (!isSuperMaster || supportMode === "system");
  const companyOptions = [...(companies as any[])].sort((a, b) => String(a.name).localeCompare(String(b.name))).map((c: any) => ({ value: String(c.id), label: c.name }));

  const codeBox = (text: string, copyKey?: "widget") => (
    <div className="codeb">
      {copyKey && (
        <button type="button" className="btn2 sm cp" onClick={() => copyToClipboard(text, copyKey)}>
          {copiedWidget ? <><Check /> Copied</> : <><Copy /> Copy snippet</>}
        </button>
      )}
      <pre>{text}</pre>
    </div>
  );
  const ep = (label: string, value: string, msg: string) => (
    <div className="ff">
      <label className="fl">{label}</label>
      <div className="cprow">
        <span className="mono-s" title={value}>{value}</span>
        <button type="button" className="ib" title="Copy" aria-label={`Copy ${label}`} onClick={() => copyText(value, msg)}><Copy /></button>
      </div>
    </div>
  );

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Account</span>
              {/* Was: "Master Integrations Dashboard" / "Help, Support & Developer Integrations" */}
              <h1>Support</h1>
              <p>{showSystem ? "Domain, mail and API settings for the whole platform." : "Put product verification on your own website: custom domain, widget or API."}</p>
            </div>
            {isSuperMaster && (
              <div className="ph-a">
                <div className="chips2 seg" role="tablist" aria-label="Support view">
                  <button type="button" role="tab" aria-selected={supportMode === "system"} className={cn(supportMode === "system" && "on")} onClick={() => setSupportMode("system")}>System console</button>
                  <button type="button" role="tab" aria-selected={supportMode === "company"} className={cn(supportMode === "company" && "on")} onClick={() => setSupportMode("company")}>Company portal</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <section className="body ent">
        {isSuperMaster && supportMode === "company" && (
          <div className="ctxbar">
            <div><b>Company</b><span>Choose the company whose developer options you want to see or change.</span></div>
            <div className="tbp">
              <ComboBox
                ariaLabel="Company" options={companyOptions} value={String(selectedCompanyId)}
                onChange={(v) => v && setSelectedCompanyId(Number(v))}
                placeholder="Select company" searchPlaceholder="Search company..." countNoun="companies" countNounOne="company" emptyText="No companies found"
              />
            </div>
          </div>
        )}

        {showSystem ? (
          <div className="sup-grid">
            <div className="scard">
              <div className="sc-h"><ShieldCheck /><div><h3>Global integration console</h3><p>What every company's custom domain points to</p></div></div>
              <div className="sc-b">
                <h4 className="sc-t">DNS target for company domains</h4>
                <p className="dns-p">All company verify domains point to this one target. Keep your DNS routing it correctly:</p>
                <div className="dns-t">
                  <div className="dns-r h c3"><span>DNS hostname</span><span>Points to</span></div>
                  {/* Was a third "Status: ONLINE" column (nothing checked it). */}
                  <div className="dns-r c3">
                    <span className="mono-s">domains.tracelytag.com</span>
                    <span className="mono-s brk">tracly-tag-final-traclytag-ruddy.vercel.app</span>
                  </div>
                </div>
                <h4 className="sc-t sp">Server-side steps</h4>
                <div className="stp">
                  <div><span className="fs-n">1</span><div><b>Automatic SSL / TLS</b><p>Set up your reverse proxy (Nginx / Traefik) or host (Vercel Domains API, Cloudflare for SaaS) to issue SSL certificates for new company domains.</p></div></div>
                  <div><span className="fs-n">2</span><div><b>Host header detection</b><p>The backend and frontend must read the incoming <code>Host</code> header to find the company and show its branded verification page.</p></div></div>
                </div>
              </div>
            </div>

            <div className="sup-rail">
              <div className="scard">
                <div className="sc-h"><Server /><div><h3>Mobile app connection</h3><p>For the scanning app</p></div></div>
                <div className="sc-b">
                  {ep("Mobile API endpoint", getApiBaseUrl(), "Mobile API endpoint copied to clipboard")}
                  {ep("API authorization token", getAuthToken(), "API Authorization Token copied to clipboard")}
                  <div className="note warn"><AlertTriangle /><div>The token works like a login. Share it only with the app team.</div></div>
                </div>
                {/* Hidden: "Master Actions" card (made-up "Wildcard TLS certificate verified active" and "DNS validation server running at 142.250.190.46") and "Production Node 04". */}
              </div>

              <div className="scard">
                <div className="sc-h"><Mail /><div><h3>SMTP connection test</h3><p>Check that mail and OTP delivery work</p></div></div>
                <form onSubmit={handleSendSmtpTest} className="sc-b">
                  <div className="ff">
                    <label className="fl" htmlFor="smtp-pw">Super Master password</label>
                    <div className="in"><input id="smtp-pw" type="password" autoComplete="current-password" placeholder="Enter your password" value={smtpPassword} onChange={(e) => setSmtpPassword(e.target.value)} /></div>
                  </div>
                  <div className="ff">
                    <label className="fl" htmlFor="smtp-to">Test recipient email</label>
                    <div className="in"><input id="smtp-to" type="email" placeholder="recipient@example.com" value={smtpRecipient} onChange={(e) => setSmtpRecipient(e.target.value)} /></div>
                  </div>
                  {smtpError && <div className="note bad"><AlertTriangle /><div className="mono-s">{smtpError}</div></div>}
                  {smtpSuccess && <div className="note ok"><Check /><div>{smtpSuccess}</div></div>}
                  <button type="submit" className="btn" disabled={isSendingSmtpTest}>
                    {isSendingSmtpTest ? <><Loader2 className="spin-i" /> Sending...</> : <><Mail /> Send test email</>}
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : isLoading ? (
          <div className="empty pf-load">
            <i className="spin dk" aria-hidden="true" />
            <p>Loading...</p>
          </div>
        ) : (
          <div className="sup-grid">
            <div className="sup-main">
              <div className="chips2 seg" role="tablist" aria-label="Integration options">
                {([["overview", "Overview"], ["domain", "1. Custom domain"], ["widget", "2. Website widget"], ["api", "3. API key"]] as const).map(([k, label]) => (
                  <button type="button" key={k} role="tab" aria-selected={tab === k} className={cn(tab === k && "on")} onClick={() => setTab(k)}>{label}</button>
                ))}
              </div>

              {tab === "overview" && (
                <div className="scard">
                  <div className="sc-h"><BookOpen /><div><h3>Verify products on your own website</h3><p>Three ways to add authenticity checks to your domain or store page</p></div></div>
                  <div className="sc-b">
                    <div className="tri">
                      <button type="button" onClick={() => setTab("domain")}><i><Globe /></i><b>1. Custom domain</b><span>Point a domain like <code>verify.yourbrand.com</code> to ARIONTRA. Shows a branded verification page.</span></button>
                      <button type="button" onClick={() => setTab("widget")}><i><Code2 /></i><b>2. Website widget</b><span>Embed a small verification box on your Shopify, WordPress or custom pages.</span></button>
                      <button type="button" onClick={() => setTab("api")}><i><Key /></i><b>3. API key</b><span>Look up code details from your own server with the REST API.</span></button>
                    </div>
                    <h4 className="sc-t sp">Next steps: use your own domain</h4>
                    <div className="stp">
                      <div><span className="fs-n">1</span><div><b>Point a CNAME</b><p>In your DNS manager (Cloudflare, GoDaddy…) point a subdomain such as <code>verify.brand.com</code> to <code>domains.tracelytag.com</code>.</p></div></div>
                      <div><span className="fs-n">2</span><div><b>Save the domain</b><p>Enter that subdomain in "1. Custom domain" and save. SSL is set up on the server side.</p></div></div>
                      <div><span className="fs-n">3</span><div><b>Your products only</b><p>Visitors on your domain only see your products. Verifications and scans stay under your brand.</p></div></div>
                    </div>
                    <div className="note"><HelpCircle /><div><b>Need design changes?</b> The widget and the custom domain page can take your own styles. Contact support for themes or logos.</div></div>
                  </div>
                </div>
              )}

              {tab === "domain" && (
                <div className="scard">
                  <div className="sc-h"><Globe /><div><h3>Custom domain</h3><p>Show the verification page under your own address, e.g. verify.luphoni.com</p></div></div>
                  <div className="sc-b">
                    <form onSubmit={handleSaveDomain} className="dform">
                      <div className="ff">
                        <label className="fl" htmlFor="sup-domain">Domain name</label>
                        <div className="in"><span className="pfx">https://</span><input id="sup-domain" className="mono" placeholder="verify.luphoni.com" value={domainInput} onChange={(e) => setDomainInput(e.target.value)} /></div>
                        <p className="hlp">Must start with <b>verify.</b> (for example verify.company.com).</p>
                      </div>
                      <button type="submit" className="btn" disabled={isUpdatingDomain}>{isUpdatingDomain ? "Saving..." : <><Check /> Save domain</>}</button>
                    </form>
                    <h4 className="sc-t sp">Required DNS setup</h4>
                    <p className="dns-p">Add a CNAME record at your domain registrar (GoDaddy, Cloudflare, Namecheap…) to route traffic to ARIONTRA:</p>
                    <div className="dns-t">
                      <div className="dns-r h c3t"><span>Type</span><span>Host / name</span><span>Points to / value</span></div>
                      <div className="dns-r c3t">
                        <span className="mono-s"><b>CNAME</b></span>
                        <span className="mono-s">{domainInput.split(".")[0] || "verify"}</span>
                        <span className="mono-s brk">domains.tracelytag.com</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {tab === "widget" && (
                <div className="scard">
                  <div className="sc-h"><Code2 /><div><h3>Website widget</h3><p>Paste this code into any page so visitors can check a code</p></div></div>
                  <div className="sc-b">
                    {codeBox(widgetCodeSnippet, "widget")}
                    <div className="note"><Info /><div>Paste the snippet into your site builder's Custom HTML block or theme files. You can style the elements inside the container with your own CSS.</div></div>
                    <div className="note warn"><AlertTriangle /><div>Every check made through the widget is counted as a customer scan named "WidgetScan".</div></div>
                  </div>
                </div>
              )}

              {tab === "api" && (
                <div className="scard">
                  <div className="sc-h"><Key /><div><h3>API key</h3><p>Look up product verification data from your own server or app</p></div></div>
                  <div className="sc-b">
                    <div className="ff">
                      <label className="fl" htmlFor="sup-key">Company API key</label>
                      <div className="keyrow">
                        <div className="in">
                          <input id="sup-key" className="mono" type={showApiKey ? "text" : "password"} readOnly value={company?.apiKey || "No API key generated yet"} />
                          {company?.apiKey && (
                            <button type="button" className="ib" title={showApiKey ? "Hide" : "Show"} aria-label={showApiKey ? "Hide API key" : "Show API key"} onClick={() => setShowApiKey(!showApiKey)}>{showApiKey ? <EyeOff /> : <Eye />}</button>
                          )}
                        </div>
                        <button type="button" className="btn2" disabled={!company?.apiKey} onClick={() => company?.apiKey && copyToClipboard(company.apiKey, "key")}>
                          {copiedKey ? <><Check /> Copied</> : <><Copy /> Copy</>}
                        </button>
                        <button type="button" className="btn" disabled={isRegeneratingKey} onClick={() => setRegenOpen(true)}>
                          <RefreshCw className={isRegeneratingKey ? "spin-i" : undefined} /> {company?.apiKey ? "Regenerate" : "Generate key"}
                        </button>
                      </div>
                    </div>
                    <h4 className="sc-t sp">Example: fetch code details</h4>
                    {codeBox(`curl -X GET \\
  "${appOrigin}/api/codes/public/SERIAL_NUMBER_HERE" \\
  -H "Authorization: Bearer ${company?.apiKey || "YOUR_API_KEY"}"`)}
                    <div className="note warn"><AlertTriangle /><div>Today the server does not check this key on the public code lookup. Do not rely on it to restrict access.</div></div>
                  </div>
                </div>
              )}
            </div>

            <div className="sup-rail">
              <div className="scard">
                <div className="sc-h"><HelpCircle /><div><h3>Support and resources</h3><p>Need a hand?</p></div></div>
                <div className="sc-b">
                  {/* Hidden: "Developer Documentation / Open API Docs" (the link was href="#", it went nowhere). */}
                  <p className="dns-p">Our developer support team can help you map custom domains or build widgets.</p>
                  <a className="btn2" href="mailto:support@tracelytag.com"><Mail /> Contact support <ArrowRight /></a>
                </div>
              </div>
              <div className="scard">
                <div className="sc-h"><Server /><div><h3>Mobile app connection</h3><p>For the scanning app</p></div></div>
                <div className="sc-b">
                  {ep("Mobile API endpoint", getApiBaseUrl(), "Mobile API endpoint copied to clipboard")}
                  {/* Hidden: "API Authorization Token" (login shortcut shown to every company user) and "Instance: Production Node 04" (made-up). */}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <AlertDialog open={regenOpen} onOpenChange={setRegenOpen}>
        <AlertDialogContent className="ari-pg ari-dlg dgd sm:max-w-[540px] w-[calc(100vw-56px)] p-0 gap-0 overflow-hidden rounded-[18px] border-0">
          <AlertDialogHeader className="dlg-h text-left space-y-0">
            <div>
              <AlertDialogTitle asChild><h3><AlertTriangle />{company?.apiKey ? "Regenerate" : "Generate"} API key?</h3></AlertDialogTitle>
              <AlertDialogDescription asChild><p>{company?.apiKey ? "Any app using the current key will lose access immediately." : "A new API key will be created for this company."}</p></AlertDialogDescription>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="dlg-f">
            <button type="button" className="btn2" onClick={() => setRegenOpen(false)}>Cancel</button>
            <button type="button" className="btn danger" onClick={() => { setRegenOpen(false); handleRegenerateKey(); }}><RefreshCw /> {company?.apiKey ? "Regenerate" : "Generate"}</button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
