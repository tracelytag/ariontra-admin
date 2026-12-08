import { useState } from "react";
import { useGetCurrentUser, useLogout, getGetCurrentUserQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, Redirect } from "wouter";
import { toast } from "sonner";
import { ChevronRight, ArrowLeft, AlertCircle, ShieldAlert, Trash2 } from "lucide-react";
import { DEFAULT_SEED_DATA } from "@/pages/system";

/*
 * UI redesign v4 (owner, 2026-12-08: "no popups, forms are pages"). This is the old "Reset database?" popup of system.tsx as its own page.
 * Same Super-Master-only gate, same typed text ("reset database"), same optional seed JSON, same POST /api/system/reset-database,
 * same logout and redirect to /login afterwards.
 */

export default function SystemReset() {
  const { data: user, isLoading: isUserLoading } = useGetCurrentUser();
  const logoutMutation = useLogout();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const [confirmText, setConfirmText] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [customSeedJson, setCustomSeedJson] = useState(() => JSON.stringify(DEFAULT_SEED_DATA, null, 2));
  const [showSeedEditor, setShowSeedEditor] = useState(false);

  const goBack = () => setLocation("/system");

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
      // Perform logout to force session refresh and login redirection
      logoutMutation.mutate(undefined, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
          setLocation("/login");
        },
      });
    } catch (err: any) {
      toast.error(err.message || "Database reset failed");
    } finally {
      setIsResetting(false);
    }
  };

  if (isUserLoading) {
    return (
      <div className="ari-pg f3 sheet-sc">
        <div className="empty pf-load"><i className="spin dk" aria-hidden="true" /><p>Loading...</p></div>
      </div>
    );
  }
  // Gated: only supermaster (same as the System page)
  if (!user || user.role !== "super_master") {
    return <Redirect to="/dashboard" />;
  }

  const canReset = confirmText === "reset database" && !isResetting;

  return (
    <form onSubmit={(e) => { e.preventDefault(); handleResetDatabase(); }} className="ari-pg f3 sheet-sc" noValidate>
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph sticky">
        <nav className="bc" aria-label="Breadcrumb">
          <span>Super Master</span>
          <ChevronRight />
          <a href="/system" onClick={(e) => { e.preventDefault(); goBack(); }}>System</a>
          <ChevronRight />
          <span>Reset database</span>
        </nav>
        <div className="ph-r">
          <div>
            <h1>Reset database</h1>
            <p>This is destructive and deletes all custom records. The database goes back to the template seed data.</p>
          </div>
          <div className="ph-a">
            <button type="button" className="btn2" onClick={goBack}><ArrowLeft /> Back to System</button>
            <button type="submit" className="btn danger" disabled={!canReset}>
              {isResetting ? <span className="spin lt" /> : <Trash2 />} {isResetting ? "Resetting..." : "Confirm reset"}
            </button>
          </div>
        </div>
      </header>

      <section className="body">
        <div className="flay">
          <div className="fcol">
            <section className="card fs">
              <div className="fs-h"><span className="fs-n"><ShieldAlert /></span><div className="fs-t"><h3>Confirm the reset</h3><p>Nothing is deleted until you press Confirm reset</p></div></div>
              <div className="fs-b">
                <div className="note warn">
                  <AlertCircle />
                  <div>This clears all companies, users, products, batches, locations, codes and scans, and puts back the clean seed data (default master, demo admin and demo operator accounts). You will be logged out and sent to the login page.</div>
                </div>
                <div className="grid2">
                  <div className="ff full">
                    <label className="fl" htmlFor="confirm-reset-text">Confirmation text</label>
                    <div className="in">
                      <input id="confirm-reset-text" placeholder="Type 'reset database'" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
                    </div>
                    <p className="hlp">To confirm, type <b>reset database</b> in the box above.</p>
                  </div>
                </div>
              </div>
            </section>

            <section className="card fs">
              <div className="fs-h"><span className="fs-n">2</span><div className="fs-t"><h3>Seed data</h3><p>Optional. What the database is filled with after the wipe</p></div></div>
              <div className="fs-b">
                <div className="grid2">
                  <div className="ff full">
                    <button type="button" className="lnk" style={{ justifySelf: "start" }} onClick={() => setShowSeedEditor(!showSeedEditor)}>
                      {showSeedEditor ? "Hide seeding data editor" : "Configure custom seeding data (JSON)"}
                    </button>
                    {showSeedEditor && (
                      <>
                        <label className="fl" htmlFor="seed-json">JSON seeding template</label>
                        <div className="in ta">
                          <textarea id="seed-json" className="mono seedj" rows={14} value={customSeedJson} onChange={(e) => setCustomSeedJson(e.target.value)} spellCheck={false} />
                        </div>
                        <p className="hlp">Edit the organisation name, roles or default product SKUs before the wipe.</p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>

          <aside className="rail" aria-label="About this action">
            <div className="card rc">
              <div className="rc-h"><span>Before you reset</span></div>
              <p className="hlp">This cannot be undone. Use it only on a test or demo system, never on live data.</p>
            </div>
          </aside>
        </div>
      </section>
    </form>
  );
}
