/*
 * UI redesign v4 (see UI-REDESIGN.md §3a). Presentation helpers for the module tick-boxes on Users → Add / Edit.
 * Nothing here changes what the server enforces: the list of modules is the same 11 ids the API already uses (users.enabled_modules).
 */

export const AVAILABLE_MODULES = [
  { id: "dashboard", label: "Dashboard", desc: "Home screen with totals" },
  { id: "companies", label: "Companies", desc: "Company details and GS1 setup" },
  { id: "users", label: "Users", desc: "People who can sign in" },
  { id: "products", label: "Products", desc: "Product master data and SKUs" },
  { id: "locations", label: "Locations", desc: "Warehouses and distributors" },
  { id: "batches", label: "Batches", desc: "Batches and expiry dates" },
  { id: "generate_codes", label: "Generate codes", desc: "Create QR / DataMatrix codes" },
  { id: "mapping_code", label: "Mapping code", desc: "See which codes are mapped" },
  { id: "customer_scan", label: "Customer scan", desc: "What customers scanned" },
  { id: "summary", label: "Summary", desc: "Production totals" },
  { id: "reports", label: "Reports", desc: "Downloadable reports" },
];

/** Roles where Master / Super Master ignore the ticks (they always see every module). */
export const ROLES_IGNORING_MODULES = ["super_master"]; // "master" role removed (owner, 16/12/2026)

/** Modules that have no effect for a role, because the sidebar and the API already block that role (Users and Companies are for Admin and above). */
export const BLOCKED_MODULES: Record<string, string[]> = {
  client_admin: ["users", "companies"],
  operator: ["users", "companies"],
};
export const isBlockedModule = (role: string, id: string) => (BLOCKED_MODULES[role] || []).includes(id);

/** Tick-boxes that start ticked on Add user for each role (the person adding the user can change them). Was: every module for every role. */
export const ROLE_PRESETS: Record<string, string[]> = {
  admin: AVAILABLE_MODULES.map((m) => m.id),
  client_admin: ["dashboard", "products", "locations", "batches", "generate_codes", "mapping_code", "customer_scan", "summary", "reports"],
  operator: ["dashboard", "products", "batches", "generate_codes", "mapping_code"],
};
