/**
 * Packages & billing — Super Master screens with REAL data (Phase 2b, read only).
 * Same look as the approved v5 preview (pages/pkg/admin.css + overrides.css); each screen is now a React component
 * that reads /api/pkg. Saving comes in Phase 3. The sample-data preview stays at /pkg-preview.
 */
import { Switch, Route, Redirect, useParams } from "wouter";
import { useGetCurrentUser } from "@workspace/api-client-react";
import { Info } from "lucide-react";
import "../admin.css";
import "../overrides.css";
import "./live.css";
import { Sprite } from "../admin-markup";
import { Toast } from "./ui";
import { AllCompanies, Requests } from "./screens/companies";
import { ReviewRequest, RejectRequest } from "./screens/requests";
import { PackageLimits } from "./screens/package";
import { Billing, RecordPayment, AddAdjustment, ChangeDeal, Statement } from "./screens/billing";
import { QrCodes } from "./screens/codes";
import { CompanyOverview } from "./screens/company-overview";
import { Machines, MachineForm } from "./screens/machines";
import { CompanyDetails, History } from "./screens/details";
import { BillingAll, Emails } from "./screens/overview";
import { Packages, EditPackage } from "./screens/packages";

const idOf = (v: string | undefined) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

/** Wraps a screen that needs a company id from the URL. */
function WithId({ c: C }: { c: React.ComponentType<{ id: number }> }) {
  const p = useParams<{ id: string }>();
  return <C id={idOf(p.id)} />;
}

export default function PkgLive() {
  const { data: user } = useGetCurrentUser();
  if (user && user.role !== "super_master") {
    return (
      <div className="ari-pg v4 sheet-sc">
        <div className="empty pf-load">
          <div className="ei g"><Info /></div>
          <p>Access denied</p>
          <span>Only the Super Master can open Packages.</span>
        </div>
      </div>
    );
  }
  if (!user) return null;

  return (
    <div className="pkg-a pkg-live sheet-sc">
      <Sprite />
      <div className="sheet">
        <Switch>
          <Route path="/pkg"><AllCompanies /></Route>
          <Route path="/pkg/requests"><Requests /></Route>
          <Route path="/pkg/requests/:id"><WithId c={ReviewRequest} /></Route>
          <Route path="/pkg/requests/:id/reject"><WithId c={RejectRequest} /></Route>
          <Route path="/pkg/company/:id"><WithIdRedirect /></Route>
          <Route path="/pkg/company/:id/overview"><WithId c={CompanyOverview} /></Route>
          <Route path="/pkg/company/:id/package"><WithId c={PackageLimits} /></Route>
          <Route path="/pkg/company/:id/billing"><WithId c={Billing} /></Route>
          <Route path="/pkg/company/:id/billing/payment"><WithId c={RecordPayment} /></Route>
          <Route path="/pkg/company/:id/billing/adjustment"><WithId c={AddAdjustment} /></Route>
          <Route path="/pkg/company/:id/billing/deal"><WithId c={ChangeDeal} /></Route>
          <Route path="/pkg/company/:id/billing/codes"><WithId c={QrCodes} /></Route>
          <Route path="/pkg/company/:id/billing/:month"><StatementRoute /></Route>
          <Route path="/pkg/company/:id/machines"><WithId c={Machines} /></Route>
          <Route path="/pkg/company/:id/machines/new"><WithId c={(p) => <MachineForm id={p.id} />} /></Route>
          <Route path="/pkg/company/:id/machines/:mid"><MachineRoute /></Route>
          <Route path="/pkg/company/:id/details"><WithId c={CompanyOverview} /></Route>{/* was CompanyDetails: the tab is part of Overview since 17/12/2026 */}
          <Route path="/pkg/company/:id/history"><WithId c={History} /></Route>
          <Route path="/pkg/billing"><BillingAll /></Route>
          <Route path="/pkg/emails"><Emails /></Route>
          <Route path="/pkg/packages"><Packages /></Route>
          <Route path="/pkg/packages/new"><EditPackage id={0} /></Route>
          <Route path="/pkg/packages/:id"><WithId c={EditPackage} /></Route>
          <Route><Redirect to="/pkg" /></Route>
        </Switch>
      </div>
      <Toast />
    </div>
  );
}

function WithIdRedirect() {
  const p = useParams<{ id: string }>();
  return <Redirect to={`/pkg/company/${idOf(p.id)}/overview`} />; // was /package (Overview is the first tab since 17/12/2026)
}
function StatementRoute() {
  const p = useParams<{ id: string; month: string }>();
  return <Statement id={idOf(p.id)} month={p.month ?? ""} />;
}
function MachineRoute() {
  const p = useParams<{ id: string; mid: string }>();
  return <MachineForm id={idOf(p.id)} machineId={idOf(p.mid)} />;
}
