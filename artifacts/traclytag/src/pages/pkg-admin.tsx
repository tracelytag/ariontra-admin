/**
 * Packages & billing — Super Master screens in React (owner, 14/12/2026: "React abhi se banana theek hai", all 29 screens).
 * The 18 screens are the approved v5 preview (design-previews/packages-admin-v5.html), converted to JSX in pages/pkg/admin/*.
 * Sample data only: nothing is read from or saved to the server yet. The backend phase wires each screen to real data.
 * Super Master only. Route: /pkg or /pkg/:screen (a0 … a17).
 */
import { useEffect, useRef } from "react";
import { useParams, Link } from "wouter";
import { useGetCurrentUser } from "@workspace/api-client-react";
import { Info } from "lucide-react";
import "./pkg/admin.css";
import "./pkg/overrides.css";
import { Sprite, Toolbar, AdminScreens, Modals, SCREENS } from "./pkg/admin-markup";
import { attachAdmin } from "./pkg/admin-behaviour";

export default function PkgAdmin() {
  const { data: user } = useGetCurrentUser();
  const params = useParams<{ screen?: string }>();
  const ref = useRef<HTMLDivElement>(null);
  const allowed = user?.role === "super_master";

  useEffect(() => {
    if (!allowed || !ref.current) return;
    const b = attachAdmin(ref.current, (id: string) => window.history.replaceState(null, "", `/pkg-preview/${id}`));
    const start = SCREENS.some((s: any) => s.id === params.screen) ? params.screen : "a0";
    b.show(start);
    return b.cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  if (!allowed) {
    return (
      <div className="ari-pg v4 sheet-sc">
        <div className="empty pf-load">
          <div className="ei g"><Info /></div>
          <p>Access denied</p>
          <span>Only the Super Master can open the packages preview.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="pkg-a sheet-sc" ref={ref}>
      <div className="pkg-note">
        <Info /> <b>Preview with sample data.</b> Nothing here is saved yet. These screens get real data in the backend phase.
        <Link href="/pkg-client" className="pkg-note-l">Open the client screens</Link>
      </div>
      <Sprite />
      <Toolbar />
      <div className="sheet"><AdminScreens /></div>
      <Modals />
    </div>
  );
}
