import { useLocation } from "wouter";
import { LayoutDashboard, MapPin, ScanLine, RefreshCw, SlidersHorizontal, ArrowRight } from "lucide-react";
import { useGetCurrentUser } from "@workspace/api-client-react";

/*
 * Dashboard "Coming soon" page (owner, 2026-12-08).
 * The full dashboard is built on the branch `dashboard-ui-07-12-2026` (pages/dashboard-v4.tsx, see DASHBOARD-README.md there)
 * and will come back here when the backend has the new numbers. Until then this branch shows only this page on /dashboard.
 * The old pages/dashboard.tsx (with its made-up default numbers) is kept in the code but is no longer on the route.
 * No data, no API calls except the signed-in user (for the greeting and the shortcuts).
 */
const SOON = [
  { icon: MapPin, title: "Scan locations", text: "Every city where customers scan your products." },
  { icon: ScanLine, title: "Repeated scans", text: "Which codes were scanned many times, and from which city." },
  { icon: SlidersHorizontal, title: "Filters", text: "Date range, product, batch and city." },
  { icon: RefreshCw, title: "Live refresh", text: "Keep the screen updated every few seconds or minutes." },
];

export default function DashboardComingSoon() {
  const [, setLocation] = useLocation();
  const { data: user } = useGetCurrentUser();
  const isMaster = user?.role === "master" || user?.role === "super_master";
  const modules = (user?.enabledModules || "").split(",").map((s) => s.trim());
  const has = (m: string) => isMaster || modules.includes(m);
  const links = [
    { to: "/customer-scan", label: "Customer scan", show: has("customer_scan") },
    { to: "/reports", label: "Reports", show: has("reports") },
    { to: "/products", label: "Products", show: has("products") },
  ].filter((l) => l.show);

  return (
    <div className="ari-pg v4 sheet-sc dsh-soon">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Dashboard</span>
              <h1>{user?.username ? `Welcome, ${user.username}` : "Welcome"}</h1>
              <p>Your new dashboard is on its way.</p>
            </div>
          </div>
        </div>
      </header>

      <section className="body ent">
        <div className="soon">
          <div className="soon-i" aria-hidden="true"><LayoutDashboard /></div>
          <span className="soon-t">Coming soon</span>
          <h2>The new dashboard is being built</h2>
          <p>It will show how your codes are mapped and where customers scan them. Until then, everything you need is in the menu on the left.</p>
          {links.length > 0 && (
            <div className="soon-a">
              {links.map((l) => (
                <button type="button" className="btn2" key={l.to} onClick={() => setLocation(l.to)}>{l.label} <ArrowRight /></button>
              ))}
            </div>
          )}
        </div>

        <h3 className="soon-h">What is coming</h3>
        <div className="soon-g">
          {SOON.map((s) => (
            <div className="soon-c" key={s.title}>
              <i aria-hidden="true"><s.icon /></i>
              <b>{s.title}</b>
              <span>{s.text}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
