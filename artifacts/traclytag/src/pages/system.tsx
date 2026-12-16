import { useState, useEffect } from "react";
import { useGetCurrentUser, useLogout, getGetCurrentUserQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, Redirect } from "wouter";
import { toast } from "sonner";
import {
  Cpu, Activity, Database, Search, ShieldAlert,
  Terminal, RefreshCw, AlertCircle, Copy, Check, Info, Eye, EyeOff, Trash2, X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same API calls (GET /api/system/info, POST /api/system/reset-database),
 * same Super-Master-only gate, same reset confirmation text ("reset database") and the same seed JSON.
 * Old v1 screen (Tailwind cards, dark reset popup) replaced by the v4 hero, KPI cards, table and a light dialog.
 * Presentation only: environment values are hidden until "Show" (the API still sends them, see UI-REDESIGN.md §4).
 */

export const DEFAULT_SEED_DATA = {
  company: {
    name: "Demo Pharma Pvt Ltd",
    email: "ops@demopharma.in",
    address: "Plot 14, MIDC Industrial Area, Pune, Maharashtra 411019",
    gstin: "27AABCD1234E1Z5"
  },
  users: [
    { username: "supermaster", email: "supermaster@tracelytag.com", phone: "+91 8000000000", password: "super123", role: "super_master" }, // kept only when SUPERMASTER_EMAILS is empty (seed filters super_master rows by the setting; owner, 16/12/2026)
    // { username: "master", email: "master@tracelytag.com", phone: "+91 9000000000", password: "master123", role: "master" }, // "master" role removed (owner, 16/12/2026)
    { username: "demo_admin", email: "admin@demopharma.in", phone: "+91 9111111111", password: "admin123", role: "admin" },
    { username: "demo_manager", email: "manager@demopharma.in", phone: "+91 9155555555", password: "manager123", role: "client_admin" },
    { username: "demo_op", email: "op@demopharma.in", phone: "+91 9222222222", password: "op123", role: "operator" }
  ],
  locations: [
    { locationType: "Warehouse", uniqueName: "WH-PUNE-01", locationName: "Pune Central Warehouse", contactNo: "+91 2027451234", state: "Maharashtra", city: "Pune", address: "Plot 14, MIDC Industrial Area, Pune 411019" },
    { locationType: "Distributor", uniqueName: "DST-MUM-04", locationName: "Mumbai Distributor Hub", contactNo: "+91 2261234500", state: "Maharashtra", city: "Mumbai", address: "Andheri East, Mumbai 400069" },
    { locationType: "Retailer", uniqueName: "RTL-DEL-12", locationName: "Connaught Place Pharmacy", contactNo: "+91 1141234567", state: "Delhi", city: "New Delhi", address: "Block A, Connaught Place, New Delhi 110001" }
  ],
  products: [
    { skuId: "PARA-500-10S", name: "Paracetamol 500mg", skuSize: "10x10 Tablets", marketedBy: "Demo Pharma Pvt Ltd", sapDescription: "PARACETAMOL TABLETS IP 500MG", gtin: "08901234567896", mrp: 45, registrationNo: "MH/DRUGS/2023/0451", l1Size: 10, l2Size: 100, shipperSize: 1000, expiryDate: "2028-04-30" },
    { skuId: "VITC-1000-30S", name: "Vitamin C 1000mg Effervescent", skuSize: "30 Tablets Tube", marketedBy: "Demo Pharma Pvt Ltd", sapDescription: "ASCORBIC ACID 1000MG EFFERVESCENT", gtin: "08907654321094", mrp: 299, registrationNo: "MH/DRUGS/2023/0892", l1Size: 6, l2Size: 36, shipperSize: 216, expiryDate: "2027-12-31" }
  ],
  batches: [
    { productSkuId: "PARA-500-10S", batchNumber: "PCM2604A", mfgDate: "2026-04-01", expiryDate: "2028-04-30" },
    { productSkuId: "VITC-1000-30S", batchNumber: "VTC2604B", mfgDate: "2026-04-15", expiryDate: "2027-12-31" }
  ]
};

interface SystemInfo {
  env: Record<string, string>;
  nodeVersion: string;
  platform: string;
  arch: string;
  uptime: number;
  memory: {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
  };
  cwd: string;
}

export default function System() {
  const { data: user, isLoading: isUserLoading } = useGetCurrentUser();
  const logoutMutation = useLogout();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [isInfoLoading, setIsInfoLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [customSeedJson, setCustomSeedJson] = useState(() => JSON.stringify(DEFAULT_SEED_DATA, null, 2));
  const [showSeedEditor, setShowSeedEditor] = useState(false);
  // v4 presentation state: environment values are hidden until the owner shows them
  const [showAll, setShowAll] = useState(false);
  const [shownKeys, setShownKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (user && user.role === "super_master") {
      fetchSystemInfo();
    }
  }, [user]);

  const fetchSystemInfo = async () => {
    setIsInfoLoading(true);
    try {
      const res = await fetch("/api/system/info");
      if (!res.ok) {
        throw new Error("Failed to fetch system info");
      }
      const data = await res.json();
      setSystemInfo(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to load system information");
    } finally {
      setIsInfoLoading(false);
    }
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success("Value copied to clipboard");
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleResetDatabase = async () => {
    if (confirmText !== "reset database") {
      toast.error("Confirmation text does not match");
      return;
    }

    let parsedSeed = null;
    try {
      parsedSeed = JSON.parse(customSeedJson);
    } catch (e: any) {
      toast.error(`Invalid JSON seeding data: ${e.message}`);
      return;
    }

    setIsResetting(true);
    try {
      const res = await fetch("/api/system/reset-database", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedData: parsedSeed }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to reset database");
      }

      toast.success("Database reset and seeded successfully!");
      setConfirmOpen(false);
      
      // Perform logout to force session refresh and login redirection
      logoutMutation.mutate(undefined, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
          setLocation("/login");
        }
      });
    } catch (err: any) {
      toast.error(err.message || "Database reset failed");
    } finally {
      setIsResetting(false);
    }
  };

  if (isUserLoading) {
    return (
      <div className="ari-pg v4 sheet-sc">
        <div className="empty pf-load">
          <i className="spin dk" aria-hidden="true" />
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  // Gated: only supermaster
  if (!user || user.role !== "super_master") {
    return <Redirect to="/dashboard" />;
  }

  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor((seconds % (3600 * 24)) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (m > 0) parts.push(`${m}m`);
    parts.push(`${s}s`);
    return parts.join(" ");
  };

  const formatMB = (bytes: number) => {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const filteredKeys = systemInfo
    ? Object.keys(systemInfo.env)
        .filter(
          (key) =>
            key.toLowerCase().includes(search.toLowerCase()) ||
            String(systemInfo.env[key]).toLowerCase().includes(search.toLowerCase())
        )
        .sort()
    : [];

  const kpis = systemInfo
    ? [
        { label: "Runtime", value: `Node.js ${systemInfo.nodeVersion}`, note: `Platform: ${systemInfo.platform} (${systemInfo.arch})`, icon: Cpu },
        { label: "Uptime", value: formatUptime(systemInfo.uptime), note: "Server process running time", icon: Activity },
        { label: "Memory in use", value: formatMB(systemInfo.memory.heapUsed), note: `Heap total: ${formatMB(systemInfo.memory.heapTotal)}`, icon: Terminal },
        { label: "RSS memory", value: formatMB(systemInfo.memory.rss), note: "Resident set size", icon: Database },
      ]
    : [];
  const isShown = (key: string) => showAll || !!shownKeys[key];

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        {/* v4: eyebrow instead of the breadcrumb. Was:
        <div className="mb-4 flex items-center gap-2 text-slate-500">Super Master › System</div>
        */}
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Super Master</span>
              {/* Was: "System Administration" / "Unified monitoring and developer console for the TraclyTag platform." */}
              <h1>System</h1>
              <p>How the server is running, its environment settings, and the reset tool.</p>
            </div>
            <div className="ph-a">
              {/* Was: "Refresh Stats" */}
              <button type="button" className="btn2" onClick={fetchSystemInfo} disabled={isInfoLoading}>
                {isInfoLoading ? <span className="spin" /> : <RefreshCw />} Refresh
              </button>
            </div>
          </div>

          {systemInfo && (
            <section className="kpis" aria-label="Server overview">
              {kpis.map((k) => (
                <div className="kpi" key={k.label}>
                  <i className="ki" aria-hidden="true"><k.icon /></i>
                  <span>{k.label}</span>
                  <b className="kv">{k.value}</b>
                  <small title={k.note}>{k.note}</small>
                </div>
              ))}
            </section>
          )}
        </div>
      </header>

      <section className="body ent">
        {isInfoLoading && !systemInfo ? (
          <div className="empty">
            <i className="spin dk" aria-hidden="true" />
            <p>Loading system metrics...</p>
          </div>
        ) : systemInfo ? (
          <>
            <div className="note full cwd">
              <Info />
              <div>Working directory: <span className="mono-s">{systemInfo.cwd}</span></div>
            </div>

            <div className="tb">
              <label className="srch s3">
                <Search />
                <input
                  type="text"
                  placeholder="Search keys or values..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search environment variables"
                />
              </label>
              <button type="button" className="btn2" onClick={() => { setSearch(""); setShowAll(false); setShownKeys({}); }} title="Clear search and hide values">
                <X /> Reset
              </button>
              <span className="sp" />
              <button type="button" className={cn("btn2", showAll && "on")} onClick={() => setShowAll((v) => !v)} aria-pressed={showAll}>
                {showAll ? <EyeOff /> : <Eye />} {showAll ? "Hide all values" : "Show all values"}
              </button>
            </div>

            <div className="tw3">
              <table className="tbl tbl3">
                <colgroup>
                  <col style={{ width: "32%" }} />
                  <col style={{ width: "56%" }} />
                  <col style={{ width: "12%" }} />
                </colgroup>
                <thead>
                  <tr>
                    {/* Was: "Environment Configuration" card, "Key" / "Value" */}
                    <th>Key</th>
                    <th>Value</th>
                    <th className="r"><span className="vh">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredKeys.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="et">
                        <div className="empty">
                          <div className="ei g"><Search /></div>
                          <p>No matching environment variables</p>
                          <span>Try a different search.</span>
                          <button type="button" className="btn2" onClick={() => setSearch("")}><X /> Clear search</button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredKeys.map((key) => {
                      const val = systemInfo.env[key];
                      const shown = isShown(key);
                      return (
                        <tr key={key}>
                          <td><span className="mono-s envk" title={key}>{key}</span></td>
                          <td>
                            {shown ? (
                              <span className="mono-s envv" title={val}>{val === "" ? "(empty)" : val}</span>
                            ) : (
                              <span className="mono-s envv mask" aria-label="Hidden value">••••••••••••</span>
                            )}
                          </td>
                          <td>
                            <div className="ra on">
                              <button
                                type="button" className="ib" onClick={() => setShownKeys((m) => ({ ...m, [key]: !m[key] }))}
                                title={shown ? "Hide value" : "Show value"} aria-label={`${shown ? "Hide" : "Show"} ${key}`} disabled={showAll}
                              >
                                {shown ? <EyeOff /> : <Eye />}
                              </button>
                              <button type="button" className="ib" onClick={() => handleCopy(val, key)} title="Copy value" aria-label={`Copy ${key}`}>
                                {copiedKey === key ? <Check /> : <Copy />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <p className="srcn"><Info /> {new Intl.NumberFormat("en-IN").format(filteredKeys.length)} variable{filteredKeys.length === 1 ? "" : "s"} shown. Values stay hidden until you choose Show. Copy always copies the real value.</p>

            {/* Danger zone (same action, same text as before; v4 card) */}
            <section className="dnz" aria-label="Danger zone">
              <div className="dnz-i"><ShieldAlert /></div>
              <div className="dnz-t">
                <h3>Reset system database</h3>
                <p>
                  This clears all companies, users, products, batches, locations, codes, and scans from the system, and resets the database back to the clean seed dataset templates (with default master, demo admin, and demo operator accounts). You will be logged out and redirected.
                </p>
              </div>
              <button type="button" className="btn danger" onClick={() => setLocation("/system/reset")}>
                <Trash2 /> Reset database
              </button>
            </section>
          </>
        ) : null}
      </section>

      {/* Reset popup REMOVED (owner, 2026-12-08: no popups). The reset form is now the page /system/reset (pages/system-reset.tsx). Old code kept commented out. Reset popup: light dialog instead of the dark one (same confirmation text, same seed JSON, same POST)
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className={cn("ari-pg ari-dlg dgd w-[calc(100vw-56px)] max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden rounded-[18px] border-0", showSeedEditor ? "sm:max-w-[680px]" : "sm:max-w-[520px]")}>
          <DialogHeader className="dlg-h text-left space-y-0">
            <div>
              <DialogTitle asChild><h3><ShieldAlert />Reset database?</h3></DialogTitle>
              <DialogDescription asChild><p>This is destructive and deletes all custom records. The database goes back to the template seed data.</p></DialogDescription>
            </div>
          </DialogHeader>

          <div className="dlg-b sc2">
            <div className="note warn">
              <AlertCircle />
              <div>To confirm, type <b>reset database</b> in the box below.</div>
            </div>
            <div className="ff">
              <label className="fl" htmlFor="confirm-reset-text">Confirmation text</label>
              <div className="in">
                <input id="confirm-reset-text" placeholder="Type 'reset database'" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
              </div>
            </div>
            <div className="ff">
              <button type="button" className="lnk" style={{ justifySelf: "start" }} onClick={() => setShowSeedEditor(!showSeedEditor)}>
                {showSeedEditor ? "Hide seeding data editor" : "Configure custom seeding data (JSON)"}
              </button>
              {showSeedEditor && (
                <>
                  <label className="fl" htmlFor="seed-json">JSON seeding template</label>
                  <div className="in ta">
                    <textarea id="seed-json" className="mono seedj" rows={10} value={customSeedJson} onChange={(e) => setCustomSeedJson(e.target.value)} spellCheck={false} />
                  </div>
                  <p className="hlp">Edit the organisation name, roles or default product SKUs before the wipe.</p>
                </>
              )}
            </div>
          </div>

          <DialogFooter className="dlg-f">
            <button type="button" className="btn2" onClick={() => setConfirmOpen(false)}>Cancel</button>
            <button type="button" className="btn danger" onClick={handleResetDatabase} disabled={confirmText !== "reset database" || isResetting}>
              {isResetting ? <span className="spin lt" /> : <Trash2 />} {isResetting ? "Resetting..." : "Confirm reset"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      */}
    </div>
  );
}
