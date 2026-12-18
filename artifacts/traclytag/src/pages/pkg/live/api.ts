/**
 * Packages (live): reads the new /api/pkg routes (Phase 2a, read only).
 * Uses the same customFetch as the generated client (same cookies / auth), without touching the generated client.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

/**
 * Phase 3b: save to /api/pkg. On success every /pkg screen reloads its data, so lists, headers and history agree.
 * `errorText(e)` gives the server's plain message ("Reason is required", "Someone else saved this…").
 */
export function usePkgSave<TBody = unknown, TResp = any>(method: "POST" | "PUT", path: string) {
  const qc = useQueryClient();
  return useMutation<TResp, unknown, TBody>({
    mutationFn: (body) => customFetch<TResp>(`/api${path}`, { method, body: JSON.stringify(body ?? {}), headers: { "content-type": "application/json" } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pkg"] }),
  });
}
export function errorText(e: unknown): string {
  const any = e as { status?: number; data?: { error?: string } } | null;
  if (any?.data?.error) return any.data.error;
  if (any?.status === 403) return "You are not allowed to do this.";
  return "Could not save. Please check your connection and try again.";
}

/** Date <-> "YYYY-MM-DD" (calendar dates, no time zone shift). */
export const isoOf = (d: Date | null | undefined) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null);
export const dateOf = (iso: string | null | undefined) => { if (!iso) return null; const [y, m, d] = iso.split("-").map(Number); return new Date(y!, m! - 1, d!); };
export const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
/** End date of a length that starts on `from` (inclusive): 1 year from 01/03/2027 = 29/02/2028. */
export function endOf(from: string, months: number): string {
  const [y, m, d] = from.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}
/** "1,23,456.50" -> 123456.5; "" -> null. */
export const parseAmount = (s: string): number | null => { const t = s.replace(/[,\s₹]/g, ""); return t === "" ? null : Number(t); };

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
export type Person = { id: number; username: string; fullName?: string | null; email: string; phone: string | null; createdAt: string } | null;
export type RequestRow = {
  companyId: number; name: string; email: string; companyUrl: string | null; website?: string | null; gstin: string | null;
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
  contract: { gs1Consulting: string | null; dataRetentionYears: number | null; hosting: string | null; updatedAt: string } | null;
};
export type LimitKey = "products" | "skus" | "users" | "plants";
export type LimitUse = { limit: number | null; used: number; templateLimit: number | null; full: boolean };
export type ModuleRow = { key: string; code: string; name: string; group: string; needs: string[]; on: boolean; inTemplate: boolean | null };
export type PackageResp =
  | { legacy: true; state: "legacy"; used: Record<LimitKey, number> }
  | {
      legacy: false; state: PkgState; daysLeft: number | null; status: string; updatedAt: string;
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
  current: CurrentMonth;
};
/** QR codes day by day (GET /pkg/companies/:id/codes?month=YYYY-MM, read only, owner approved 17/12/2026). Presses newest first. */
export type CodesResp = {
  month: string; status: "no_package" | "no_deal" | "not_started" | "ok"; expired: boolean; billedFrom: string | null;
  codeMode: string | null; packSize: number | null; extraRate: number | null; perCodeRate: number | null;
  totals: { presses: number; codes: number; billedCodes: number; extraCodes: number; charge: number };
  presses: { at: string; productName: string; batchNumber: string | null; level: string; codes: number; billed: boolean; monthTotalAfter: number; extraCodes: number; charge: number | null }[];
};
/** This month so far (live, worked out on each load; becomes final on the 1st of next month). */
export type CurrentMonth = {
  month: string; status: "no_package" | "no_deal" | "not_started" | "ok"; expired: boolean;
  lines: { label: string; amount: number; detail?: string }[]; subtotal: number; gst: number; total: number;
  codes: number; presses: number; packSize: number | null; extraCodes: number; packUsedPct: number | null;
  deal: { id: number; codeMode: string; from: string } | null;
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
  month: string;
  companies: { id: number; name: string; package: PkgRef; state: PkgState; daysLeft: number | null; validTo: string | null; dealSet: boolean; codesStopped: boolean; billed: number; paid: number; balance: number;
    thisMonth: { subtotal: number; codes: number; packSize: number | null; packUsedPct: number | null } | null }[];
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
