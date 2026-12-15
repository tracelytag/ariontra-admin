/**
 * Packages: the toggle modules and default packages, from MODULES-CATALOG.md (Dec 2026).
 * Core modules (products, codes, batches, scan page, dashboard, account, users and rights,
 * marketed by) are always on and are not listed here.
 * No prices: prices are agreed per company (pkg_deals).
 */
import type { PkgLimits } from "@workspace/db";

export type PkgModule = { key: string; code: string; name: string; group: string; needs?: string[] };

export const PKG_MODULES: PkgModule[] = [
  { key: "duplicate_detection", code: "V1", name: "Duplicate detection", group: "verification" },
  { key: "suspicious_flags", code: "V2", name: "Suspicious-scan flags", group: "verification" },
  { key: "scan_map", code: "V3", name: "Counterfeit cluster map", group: "verification" },
  { key: "hindi_scan_page", code: "V4", name: "Hindi and English scan page", group: "verification" },
  { key: "sms_verification", code: "V5", name: "SMS verification", group: "verification" },
  { key: "aggregation", code: "T1", name: "Aggregation", group: "traceability" },
  { key: "track_trace", code: "T2", name: "Track & trace", group: "traceability", needs: ["aggregation"] },
  { key: "warranty", code: "W1", name: "Warranty", group: "warranty" },
  { key: "warranty_registration", code: "W2", name: "Consumer warranty registration", group: "warranty", needs: ["warranty"] },
  { key: "loyalty", code: "N1", name: "Loyalty and rewards", group: "engagement" },
  { key: "feedback_surveys", code: "N2", name: "Feedback and surveys", group: "engagement" },
  { key: "queries_campaigns", code: "N3", name: "Queries and campaigns", group: "engagement" },
  { key: "customer_data", code: "N4", name: "Customer data platform", group: "engagement" },
  { key: "marketing_automation", code: "N5", name: "Marketing automation", group: "engagement", needs: ["queries_campaigns", "customer_data"] },
  { key: "standard_analytics", code: "R1", name: "Standard analytics", group: "analytics" },
  { key: "advanced_analytics", code: "R2", name: "Advanced analytics", group: "analytics", needs: ["standard_analytics"] },
  // R3 needs C6 (station and line data), which is a core module, so no toggle dependency.
  { key: "oee_analytics", code: "R3", name: "OEE analytics", group: "analytics" },
  { key: "custom_reports", code: "R4", name: "Custom reports", group: "analytics" },
  { key: "audit_trail", code: "P1", name: "Audit trail", group: "platform" },
];

const ALL = PKG_MODULES.map((m) => m.key);

export type PkgDefaultTemplate = {
  key: string; name: string; signupName: string; sortOrder: number; mostChosen: boolean;
  modules: string[]; limits: PkgLimits;
};

// null limit = "Set per company" (Enterprise: tailored).
export const PKG_DEFAULT_TEMPLATES: PkgDefaultTemplate[] = [
  {
    key: "starter", name: "Starter", signupName: "Starter", sortOrder: 1, mostChosen: false,
    modules: ["warranty"],
    limits: { products: 3, skus: 10, users: 5, plants: 1 },
  },
  {
    key: "growth", name: "Growth", signupName: "Growth", sortOrder: 2, mostChosen: true,
    modules: [
      "duplicate_detection", "suspicious_flags", "scan_map", "hindi_scan_page", "aggregation", "track_trace",
      "warranty", "warranty_registration", "loyalty", "feedback_surveys", "standard_analytics", "audit_trail",
    ],
    limits: { products: 10, skus: 50, users: 15, plants: 2 },
  },
  {
    key: "enterprise", name: "Enterprise", signupName: "Enterprise", sortOrder: 3, mostChosen: false,
    modules: ALL,
    limits: { products: null, skus: null, users: null, plants: null },
  },
];
