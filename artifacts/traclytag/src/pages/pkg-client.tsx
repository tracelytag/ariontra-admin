/**
 * Packages & billing — what a client company sees, in React (owner, 14/12/2026). 11 screens from the approved v5 preview
 * (design-previews/packages-client-v5.html), converted to JSX in pages/pkg/client/*. Sample data only, nothing is saved.
 * Shown full page with the client's own sidebar (it is another user's view), so it is outside the Super Master layout.
 * Super Master only. Route: /pkg-client or /pkg-client/:screen (b1 … b11).
 */
import { useEffect, useRef } from "react";
import { useParams, Link } from "wouter";
import { useGetCurrentUser } from "@workspace/api-client-react";
import { Info, ArrowLeft, Loader2 } from "lucide-react";
import "./pkg/client.css";
import "./pkg/overrides.css";
import { Sprite, Toolbar, TopScreens, ClientShell, SCREENS } from "./pkg/client-markup";
import { attachClient } from "./pkg/client-behaviour";

export default function PkgClient() {
  const { data: user, isLoading } = useGetCurrentUser();
  const params = useParams<{ screen?: string }>();
  const ref = useRef<HTMLDivElement>(null);
  const allowed = user?.role === "super_master";

  useEffect(() => {
    if (!allowed || !ref.current) return;
    const b = attachClient(ref.current, (id: string) => window.history.replaceState(null, "", `/pkg-client/${id}`));
    const start = SCREENS.some((s: any) => s.id === params.screen) ? params.screen : "b1";
    b.show(start);
    return b.cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  if (isLoading) return <div className="ari-v2 actv"><Loader2 className="actv-spin" /></div>;
  if (!allowed) {
    return (
      <div className="ari-v2" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <div className="ari-pg v4"><div className="empty"><div className="ei g"><Info /></div><p>Access denied</p><span>Only the Super Master can open the packages preview.</span></div></div>
      </div>
    );
  }

  return (
    <div className="pkg-c" ref={ref}>
      <div className="pkg-note">
        <Info /> <b>Client view preview, sample data.</b> This is what a company user will see. Nothing is saved.
        <Link href="/pkg-preview" className="pkg-note-l"><ArrowLeft /> Back to Super Master screens</Link>
      </div>
      <Sprite />
      <Toolbar />
      <TopScreens />
      <ClientShell />
    </div>
  );
}
