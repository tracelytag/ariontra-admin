/*
 * UI redesign v4 (see UI-REDESIGN.md §3a). Presentation helpers for the module tick-boxes on Users → Add / Edit.
 * Nothing here changes what the server enforces: the list of modules is the same 11 ids the API already uses (users.enabled_modules).
 */

export const AVAILABLE_MODULES = [
  { id: "dashboard", label: "Dashboard" },
  { id: "companies", label: "Companies" },
  { id: "users", label: "Users" },
  { id: "products", label: "Products" },
  { id: "locations", label: "Locations" },
  { id: "batches", label: "Batches" },
  { id: "generate_codes", label: "Generate Codes" },
  { id: "mapping_code", label: "Mapping Code" },
  { id: "customer_scan", label: "Customer Scan" },
  { id: "summary", label: "Summary" },
  { id: "reports", label: "Reports" },
];

/** Roles where Master / Super Master ignore the ticks (they always see every module). */
export const ROLES_IGNORING_MODULES = ["master", "super_master"];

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
