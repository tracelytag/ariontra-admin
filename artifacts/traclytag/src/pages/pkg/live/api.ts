/**
 * Packages (live): reads the new /api/pkg routes (Phase 2a, read only).
 * Uses the same customFetch as the generated client (same cookies / auth), without touching the generated client.
 */
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";

export function usePkg<T>(path: string | null) {
  return useQuery<T>({
    queryKey: ["pkg", path],
    queryFn: () => customFetch<T>(`/api${path}`, { method: "GET" }),
    enabled: !!path,
    staleTime: 30_000,
    retry: (count, err: any) => count < 1 && !(err?.status >= 400 && err?.status < 500),
  });
}

// ---- Response types (match artifacts/api-server/src/lib/pkg-read.ts) ----

export type PkgState = "legacy" | "pending" | "rejected" | "active" | "ending" | "expired";
export type PkgRef = { templateId: number | null; key: string | null; name: string | null; changes: number } | null;

export type CompanyRow = {
  id: number; name: string; email: string; companyUrl: string | null; city: string | null; createdAt: string;
  state: PkgState; daysLeft: number | null; legacy: boolean; package: PkgRef;
  validFrom: string | null; validTo: string | null; codesStopped: boolean; dealSet: boolean; machines: number;
  users: { used: number; limit: number | null }; billed: number; paid: number; balance: number;
};
export type Paged<T> = { page: number; pageSize: number; pages: number; items: T[] };
export type CompaniesResp = Paged<CompanyRow> & {
  total: number; matched: number;
  kpis: { companies: number; legacy: number; requests: number; dueFromClients: number; needsAttention: number };
};
export type Person = { id: number; username: string; email: string; phone: string | null; createdAt: string } | null;
export type RequestRow = {
  companyId: number; name: string; email: string; companyUrl: string | null; gstin: string | null;
  status: "pending" | "rejected"; requestedAt: string; decidedAt: string | null; rejectReason: string | null;
  requested: { templateId: number; key: string; name: string } | null; signupBy: Person;
};
export type RequestsResp = { pending: number; items: RequestRow[] };
export type CompanyResp = CompanyRow & {
  details: {
    name: string; email: string; address: string; gstin: string | null; pan: string | null; cin: string | null;
    msmeRegistrationNo: string | null; fssaiLicenseNo: string | null; drugLicenseNo: string | null;
    iecCode: string | null; companyPrefix: string | null; companyUrl: string | null; createdAt: string;
  };
  admin: Person;
};
export type LimitKey = "products" | "skus" | "users" | "plants";
export type LimitUse = { limit: number | null; used: number; templateLimit: number | null; full: boolean };
export type ModuleRow = { key: string; code: string; name: string; group: string; needs: string[]; on: boolean; inTemplate: boolean | null };
export type PackageResp =
  | { legacy: true; state: "legacy"; used: Record<LimitKey, number> }
  | {
      legacy: false; state: PkgState; daysLeft: number | null; status: string;
      package: NonNullable<PkgRef>; requested: { templateId: number; name: string } | null;
      validFrom: string | null; validTo: string | null; codesStopped: boolean; codesStoppedReason: string | null;
      rejectReason: string | null; billingVisibleToUsers: boolean;
      modules: ModuleRow[]; limits: Record<LimitKey, LimitUse>;
    };
export type Deal = {
  id: number; effectiveFrom: string; softwareMonthly: number | null; codeMode: "pack" | "per_code";
  packSize: number | null; packPrice: number | null; extraCodeRate: number | null; perCodeRate: number | null;
  reason: string | null; createdAt: string;
};
export type BillingResp = {
  dealSet: boolean; currentDeal: Deal | null; upcomingDeal: Deal | null; deals: Deal[];
  extras: { id: number; label: string; amount: number; frequency: string; startDate: string; endDate: string | null; note: string | null; active: boolean }[];
  statements: { id: number; month: string; status: string; subtotal: number; gst: number; total: number; emailedAt: string | null }[];
  payments: { id: number; receivedOn: string; amount: number; mode: string; reference: string | null; note: string | null; by: string | null }[];
  adjustments: { id: number; month: string; amount: number; reason: string; createdAt: string }[];
  billed: number; paid: number; balance: number;
};
export type StatementResp = {
  id: number; month: string; status: string; lines: { label: string; amount: number; detail?: string }[];
  subtotal: number; gst: number; total: number; emailedAt: string | null; adjustments: { id: number; amount: number; reason: string }[];
};
export type Machine = {
  id: number; name: string; type: "print" | "aggregation"; serialNo: string | null;
  plant: { id: number; name: string; city: string | null } | null; installedOn: string | null;
  machinePrice: number | null; stationMonthly: number | null; amcAmount: number | null; amcFirstDue: string | null;
  amcNextDue: string | null; amcDueThisMonth: boolean; status: string; removedOn: string | null;
  keys: { id: number; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null }[];
};
export type MachinesResp = {
  machines: Machine[];
  devices: { id: number; machineId: number | null; name: string; deviceRef: string | null; pairedAt: string | null; lastSeenAt: string | null; revokedAt: string | null }[];
};
export type HistoryItem = { id: number; area: string; action: string; before: unknown; after: unknown; reason: string | null; by: string | null; at: string };
export type HistoryResp = Paged<HistoryItem> & { total: number };
export type BillingOverviewResp = {
  totals: { billed: number; paid: number; due: number };
  companies: { id: number; name: string; package: PkgRef; state: PkgState; daysLeft: number | null; validTo: string | null; dealSet: boolean; codesStopped: boolean; billed: number; paid: number; balance: number }[];
  amcDueThisMonth: { companyId: number; machineId: number; machine: string; amount: number; due: string; company: string }[];
  endingSoon: { id: number; name: string; validTo: string; daysLeft: number }[];
};
export type EmailItem = { id: number; companyId: number | null; company: string | null; kind: string; to: string; subject: string; status: string; error: string | null; month: string | null; at: string };
export type EmailsResp = Paged<EmailItem> & { total: number };
export type Template = {
  id: number; key: string; name: string; signupName: string | null; showOnSignup: boolean; mostChosen: boolean;
  sortOrder: number; modules: string[]; limits: Partial<Record<LimitKey, number | null>>; isActive: boolean; updatedAt: string; companies: number;
};
export type TemplatesResp = {
  moduleCount: number; templates: Template[];
  recentChanges: { id: number; templateId: number | null; template: string | null; action: string; reason: string | null; by: string | null; at: string }[];
};
export type TemplateResp = Template & {
  companyList: { id: number; name: string; validTo: string | null }[];
  catalogue: { key: string; code: string; name: string; group: string; needs: string[]; on: boolean }[];
};
