import { useState, useEffect, type ReactNode } from "react";
import { ChevronRight, Info, Lock } from "lucide-react";
import { useMappingCodeVisibility } from "@/hooks/use-mapping-code-visibility";
import { useDevOptionsVisibility } from "@/hooks/use-dev-options-visibility";
import { useDatamatrixUrlMode } from "@/hooks/use-datamatrix-url-mode";
import { useGetCurrentUser } from "@workspace/api-client-react";
import { usePackagingHierarchyVisibility } from "@/hooks/use-packaging-hierarchy-visibility";
import { usePackagingLevelVisibility } from "@/hooks/use-packaging-level-visibility";
import { useConfirmAlerts } from "@/hooks/useConfirmAlerts";
import { SelectMenu } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { useLocation } from "wouter";
import { SettingsTabs, YourPackageTab, BillingTab, usePkgSettingsTabs } from "./settings-pkg"; // client screens page 3

// ---------- v2 presentation helpers (layout only; same settings, hooks and API) ----------

/** "all" = saved on the server (/api/system-config); "me" = saved in this browser only (localStorage). */
type Scope = "all" | "me";

function Toggle({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <span className="swt">
      <em className={cn(checked && "on")}>{checked ? "On" : "Off"}</em>
      <button type="button" id={id} role="switch" aria-checked={checked} className={cn("sw", checked && "on")} onClick={() => onChange(!checked)}>
        <i />
      </button>
    </span>
  );
}

function Row({ id, title, desc, scope, control }: { id: string; title: string; desc?: string; scope: Scope; control: ReactNode }) {
  return (
    <div className="tgr">
      <div>
        <label htmlFor={id}>{title}</label>
        {desc && <span>{desc}</span>}
        {/* v4 QC: the "who it affects" chip always sits on its own line under the text, so long titles do not push it around */}
        <span className={cn("scp", scope)}>{scope === "all" ? "Affects all users" : "This browser only"}</span>
      </div>
      {control}
    </div>
  );
}

function Group({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="card fs">
      <div className="fs-h">
        <span className="fs-n">{n}</span>
        <div className="fs-t">
          <h3>{title}</h3>
        </div>
      </div>
      <div className="fs-b sl">{children}</div>
    </section>
  );
}

const CONFIRM_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n === 1 ? "1 time" : `${n} times` }));

export default function Settings() {
  const { hideMappingCode, toggleVisibility } = useMappingCodeVisibility();
  const { hideDevOptions, hideSsoOptions, setDevVisibility, setSsoVisibility } = useDevOptionsVisibility();
  const { datamatrixUrlMode, setUrlMode } = useDatamatrixUrlMode();
  const { hidePackagingHierarchy, toggleVisibility: togglePackagingHierarchyVisibility } = usePackagingHierarchyVisibility();
  const { hidePackagingLevel, toggleVisibility: togglePackagingLevelVisibility } = usePackagingLevelVisibility();
  const { confirmCount, updateConfirmCount } = useConfirmAlerts();
  const { data: currentUser } = useGetCurrentUser();

  const [enableOtpSystem, setEnableOtpSystem] = useState(true);
  const [enableCustomerScanOtp, setEnableCustomerScanOtp] = useState(true);

  useEffect(() => {
    fetch("/api/system-config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          if (typeof data.enableOtpSystem === "boolean") {
            setEnableOtpSystem(data.enableOtpSystem);
          }
          if (typeof data.enableCustomerScanOtp === "boolean") {
            setEnableCustomerScanOtp(data.enableCustomerScanOtp);
          }
        }
      })
      .catch(() => {});
  }, []);

  const toggleOtpSystem = async (enabled: boolean) => {
    setEnableOtpSystem(enabled);
    try {
      await fetch("/api/system-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enableOtpSystem: enabled }),
      });
    } catch (err) {
      // ignore
    }
  };

  const toggleCustomerScanOtp = async (enabled: boolean) => {
    setEnableCustomerScanOtp(enabled);
    try {
      await fetch("/api/system-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enableCustomerScanOtp: enabled }),
      });
    } catch (err) {
      // ignore
    }
  };

  const [hideRecentSerialization, setHideRecentSerialization] = useState(() => {
    return localStorage.getItem("traclytag_hide_recent_serialization") === "true";
  });

  const toggleRecentSerialization = (checked: boolean) => {
    localStorage.setItem("traclytag_hide_recent_serialization", String(checked));
    setHideRecentSerialization(checked);
    window.dispatchEvent(new Event("traclytag_recent_serialization_visibility_changed"));
  };

  const isSuperMaster = currentUser?.role === "super_master";
  // Client screens page 3: /settings/package and /settings/billing for company users with a package.
  const [loc] = useLocation();
  const pkgTabs = usePkgSettingsTabs();
  // QC 17/12/2026: company users never land on the empty "General" tab (it only said "Only the Super Master can change
  // these settings"): with a package, /settings opens Your package. Was: "general" unless the address said package / billing.
  const tab: "general" | "package" | "billing" = !pkgTabs.show ? "general" : loc.startsWith("/settings/billing") && pkgTabs.billing ? "billing" : "package";

  // v4: settings keep the v3 card look (.f3) and the sticky header, no hero (see UI-REDESIGN.md).
  const header = (subtitle: string) => (
    <header className="ph sticky">
      <nav className="bc" aria-label="Breadcrumb">
        <span>Account</span>
        <ChevronRight />
        <span>Settings</span>
      </nav>
      <div className="ph-r">
        <div>
          <h1>Settings</h1>
          <p>{subtitle}</p>
        </div>
      </div>
    </header>
  );

  if (!isSuperMaster) {
    return (
      <div className="ari-pg f3 sheet-sc">
        {/* QC 17/12/2026: plain words for each role (everyone saw the rule about who sees billing). */}
        {header(!pkgTabs.show ? "Settings are managed by ARIONTRA." : pkgTabs.isAdmin ? "Your company's package and billing. You choose if other users see billing." : "Your company's package: what it includes and its limits.")}
        <section className="body ent">
          <SettingsTabs tab={tab} />
          {tab === "package" ? <div style={{ marginTop: 18 }}><YourPackageTab /></div>
            : tab === "billing" ? <div style={{ marginTop: 18 }}><BillingTab /></div>
            : (
          <div className="empty bx">
            <div className="ei"><Lock /></div>
            <p>Only the Super Master can change these settings</p>
            <span>Ask the ARIONTRA team if something needs to change.</span>
          </div>
            )}
        </section>
      </div>
    );
  }

  return (
    <div className="ari-pg f3 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      {header("Platform settings. Each change saves straight away.")}

      <section className="body ent">
        <div className="sgrid">
          <Group n={1} title="Login page">
            <Row
              id="dev-options-toggle"
              title="Show developer & demo options"
              desc="On: the login page shows Device Sim, Passkey sign-in, Demo credentials and SMTP test. Meant for testing; keep it off on a live system."
              scope="me"
              control={<Toggle id="dev-options-toggle" checked={!hideDevOptions} onChange={(on) => setDevVisibility(!on)} />}
            />
            <Row
              id="sso-options-toggle"
              title="Show Microsoft & GitHub sign-in"
              desc="On: the login page shows the Microsoft and GitHub buttons."
              scope="me"
              control={<Toggle id="sso-options-toggle" checked={!hideSsoOptions} onChange={(on) => setSsoVisibility(!on)} />}
            />
            {/* Owner, 16/12/2026: email OTP at sign-in is now always on for every user (server no longer reads this switch).
            <Row
              id="otp-system-toggle"
              title="Email OTP at sign-in"
              desc="On: every user must enter the code sent to their email when signing in. Off: sign-in skips the OTP step."
              scope="all"
              control={<Toggle id="otp-system-toggle" checked={enableOtpSystem} onChange={toggleOtpSystem} />}
            />
            */}
          </Group>

          <Group n={2} title="Customer verify page">
            <Row
              id="customer-scan-otp-toggle"
              title="Email OTP for customers"
              desc="On: a customer must enter the code sent to their email before seeing the verify result. Off: the result shows straight away."
              scope="all"
              control={<Toggle id="customer-scan-otp-toggle" checked={enableCustomerScanOtp} onChange={toggleCustomerScanOtp} />}
            />
          </Group>

          <Group n={3} title="Codes & products">
            <Row
              id="datamatrix-url-toggle"
              title="Verify link inside DataMatrix codes"
              desc="On: scanning a code with a phone camera opens the product verify page. Off: the code holds only the code text."
              scope="all"
              control={<Toggle id="datamatrix-url-toggle" checked={datamatrixUrlMode} onChange={setUrlMode} />}
            />
            <Row
              id="packaging-hierarchy-toggle"
              title="Show packaging hierarchy in Add product"
              desc="On: Add product shows the shipper and pallet inputs. Off: they are hidden."
              scope="all"
              control={<Toggle id="packaging-hierarchy-toggle" checked={!hidePackagingHierarchy} onChange={(on) => togglePackagingHierarchyVisibility(!on)} />}
            />
            <Row
              id="packaging-level-toggle"
              title="Show packaging level in Generate codes"
              desc="On: Generate codes shows the packaging level dropdown. Off: it is hidden and the level stays Unit."
              scope="all"
              control={<Toggle id="packaging-level-toggle" checked={!hidePackagingLevel} onChange={(on) => togglePackagingLevelVisibility(!on)} />}
            />
          </Group>

          <Group n={4} title="Sidebar & dashboard">
            <Row
              id="mapping-code-toggle"
              title="Show Mapping code in the sidebar"
              desc="On: the Mapping code page (status of mapped codes) is in the left menu. Off: it is hidden for everyone."
              scope="all"
              control={<Toggle id="mapping-code-toggle" checked={!hideMappingCode} onChange={(on) => toggleVisibility(!on)} />}
            />
            <Row
              id="recent-serialization-toggle"
              title="Show recent serialization on the dashboard"
              desc="On: the dashboard lists the latest code runs. Off: that list is hidden."
              scope="me"
              control={<Toggle id="recent-serialization-toggle" checked={!hideRecentSerialization} onChange={(on) => toggleRecentSerialization(!on)} />}
            />
          </Group>

          <Group n={5} title="Editing">
            <Row
              id="confirm-alerts-count"
              title="Confirmations before saving a section"
              desc="How many times a user must confirm when saving changes on an Edit page (for example Edit company)."
              scope="all"
              control={
                <div className="tbp sm" style={{ width: 140 }}>
                  <SelectMenu
                    options={CONFIRM_OPTIONS}
                    value={String(confirmCount)}
                    onChange={(v) => updateConfirmCount(Number(v))}
                    placeholder="Select"
                    ariaLabel="Confirmations before saving a section"
                  />
                </div>
              }
            />
          </Group>
        </div>

        <p className="srcn">
          <Info />
          “This browser only” settings are kept in this browser, not on the server. Other users and other browsers do not see them.
        </p>
      </section>
    </div>
  );
}
