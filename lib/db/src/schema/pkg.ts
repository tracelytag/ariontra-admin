/**
 * Packages & billing (new tables only, all named pkg_*). See BACKEND-HANDOFF.md.
 * Nothing here changes an existing table. Things that already exist are read from
 * their own tables (company details -> companies, people -> users, plants -> locations,
 * codes per "Generate" press -> codes). Every table is linked by company_id.
 *
 * The same tables are created at server start by artifacts/api-server/src/lib/pkg-tables.ts
 * (CREATE TABLE IF NOT EXISTS, for Docker where `db push` does not run). Keep both in step:
 * the pkg-test schema check fails if they differ.
 *
 * Money: numeric (exact), never float. Amounts numeric(14,2), per-code rates numeric(12,4).
 */
import { sql } from "drizzle-orm";
import {
  pgTable, serial, integer, text, boolean, date, numeric, jsonb, timestamp, index, uniqueIndex, unique,
} from "drizzle-orm/pg-core";
import { companiesTable } from "./companies";
import { usersTable } from "./users";
import { locationsTable } from "./locations";

export type PkgLimits = { products?: number | null; skus?: number | null; users?: number | null; plants?: number | null };

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const companyId = () => integer("company_id").notNull().references(() => companiesTable.id, { onDelete: "cascade" });
const userRef = (name: string) => integer(name).references(() => usersTable.id, { onDelete: "set null" });
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
const rate = (name: string) => numeric(name, { precision: 12, scale: 4 });

// 1. Package templates (Starter / Growth / Enterprise / new ones). Changing a template never
//    changes companies already approved (they keep a copy in pkg_company_packages).
export const pkgTemplatesTable = pgTable("pkg_templates", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  signupName: text("signup_name"),
  showOnSignup: boolean("show_on_signup").notNull().default(true),
  mostChosen: boolean("most_chosen").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  modules: jsonb("modules").$type<string[]>().notNull().default([]),
  limits: jsonb("limits").$type<PkgLimits>().notNull().default({}),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  updatedByUserId: userRef("updated_by_user_id"),
}, (t) => [
  uniqueIndex("pkg_templates_one_most_chosen").on(t.mostChosen).where(sql`${t.mostChosen} = true`),
]);

// 2. One row per company that has a package. No row = "Legacy" (works as today).
export const pkgCompanyPackagesTable = pgTable("pkg_company_packages", {
  id: serial("id").primaryKey(),
  companyId: companyId().unique(),
  templateId: integer("template_id").references(() => pkgTemplatesTable.id, { onDelete: "set null" }),
  requestedTemplateId: integer("requested_template_id").references(() => pkgTemplatesTable.id, { onDelete: "set null" }),
  status: text("status").notNull().default("pending"), // pending | active | rejected
  validFrom: date("valid_from"),
  validTo: date("valid_to"),
  modules: jsonb("modules").$type<string[]>().notNull().default([]),
  limits: jsonb("limits").$type<PkgLimits>().notNull().default({}),
  templateModules: jsonb("template_modules").$type<string[]>(),
  templateLimits: jsonb("template_limits").$type<PkgLimits>(),
  codesStopped: boolean("codes_stopped").notNull().default(false),
  codesStoppedReason: text("codes_stopped_reason"),
  rejectReason: text("reject_reason"),
  billingVisibleToUsers: boolean("billing_visible_to_users").notNull().default(false),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  decidedByUserId: userRef("decided_by_user_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// 3. Deal (rates). Never updated: each change is a new row with its own "from" date.
export const pkgDealsTable = pgTable("pkg_deals", {
  id: serial("id").primaryKey(),
  companyId: companyId(),
  effectiveFrom: date("effective_from").notNull(),
  softwareMonthly: money("software_monthly"),
  codeMode: text("code_mode").notNull(), // pack | per_code
  packSize: integer("pack_size"),
  packPrice: money("pack_price"),
  extraCodeRate: rate("extra_code_rate"),
  perCodeRate: rate("per_code_rate"),
  reason: text("reason"),
  createdByUserId: userRef("created_by_user_id"),
  createdAt: createdAt(),
}, (t) => [index("pkg_deals_company_idx").on(t.companyId, t.effectiveFrom)]);

// 4. Recurring extras (hosting, service).
export const pkgExtrasTable = pgTable("pkg_extras", {
  id: serial("id").primaryKey(),
  companyId: companyId(),
  label: text("label").notNull(),
  amount: money("amount").notNull(),
  frequency: text("frequency").notNull(), // monthly | yearly
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  note: text("note"),
  createdByUserId: userRef("created_by_user_id"),
  createdAt: createdAt(),
}, (t) => [index("pkg_extras_company_idx").on(t.companyId)]);

// 5. Machines (stations) with price, station software and AMC.
export const pkgMachinesTable = pgTable("pkg_machines", {
  id: serial("id").primaryKey(),
  companyId: companyId(),
  name: text("name").notNull(),
  type: text("type").notNull(), // print | aggregation
  serialNo: text("serial_no"),
  locationId: integer("location_id").references(() => locationsTable.id, { onDelete: "set null" }),
  installedOn: date("installed_on"),
  machinePrice: money("machine_price"),
  stationMonthly: money("station_monthly"),
  amcAmount: money("amc_amount"),
  amcFirstDue: date("amc_first_due"),
  status: text("status").notNull().default("active"), // active | removed
  removedOn: date("removed_on"),
  createdByUserId: userRef("created_by_user_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("pkg_machines_company_idx").on(t.companyId)]);

// 6. Station keys: only a hash and a short prefix are stored, never the key itself.
export const pkgStationKeysTable = pgTable("pkg_station_keys", {
  id: serial("id").primaryKey(),
  companyId: companyId(),
  machineId: integer("machine_id").notNull().references(() => pkgMachinesTable.id, { onDelete: "cascade" }),
  keyPrefix: text("key_prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  createdByUserId: userRef("created_by_user_id"),
  createdAt: createdAt(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  revokedByUserId: userRef("revoked_by_user_id"),
}, (t) => [index("pkg_station_keys_company_idx").on(t.companyId)]);

// 7. Mobile devices (mapping app).
export const pkgMobileDevicesTable = pgTable("pkg_mobile_devices", {
  id: serial("id").primaryKey(),
  companyId: companyId(),
  machineId: integer("machine_id").references(() => pkgMachinesTable.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  deviceRef: text("device_ref"),
  pairedAt: timestamp("paired_at", { withTimezone: true }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  revokedByUserId: userRef("revoked_by_user_id"),
  createdAt: createdAt(),
}, (t) => [index("pkg_mobile_devices_company_idx").on(t.companyId)]);

// 8. Monthly statements (calendar month; month = first day of the month).
export const pkgStatementsTable = pgTable("pkg_statements", {
  id: serial("id").primaryKey(),
  companyId: companyId(),
  month: date("month").notNull(),
  status: text("status").notNull().default("draft"), // draft | final
  lines: jsonb("lines").$type<unknown[]>().notNull().default([]),
  subtotal: money("subtotal").notNull().default("0"),
  gst: money("gst").notNull().default("0"),
  total: money("total").notNull().default("0"),
  emailedAt: timestamp("emailed_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [unique("pkg_statements_company_month").on(t.companyId, t.month)]);

// 9. Payments received (recorded by hand).
export const pkgPaymentsTable = pgTable("pkg_payments", {
  id: serial("id").primaryKey(),
  companyId: companyId(),
  receivedOn: date("received_on").notNull(),
  amount: money("amount").notNull(),
  mode: text("mode").notNull(), // neft_rtgs | upi | cheque | cash
  reference: text("reference"),
  note: text("note"),
  createdByUserId: userRef("created_by_user_id"),
  createdAt: createdAt(),
}, (t) => [index("pkg_payments_company_idx").on(t.companyId, t.receivedOn)]);

// 10. Statement adjustments: + extra charge, - discount (before GST), always with a reason.
export const pkgAdjustmentsTable = pgTable("pkg_adjustments", {
  id: serial("id").primaryKey(),
  companyId: companyId(),
  month: date("month").notNull(),
  amount: money("amount").notNull(),
  reason: text("reason").notNull(),
  createdByUserId: userRef("created_by_user_id"),
  createdAt: createdAt(),
}, (t) => [index("pkg_adjustments_company_idx").on(t.companyId, t.month)]);

// 11. History: who, when, what (before -> after), why. Company or template changes.
export const pkgHistoryTable = pgTable("pkg_history", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companiesTable.id, { onDelete: "cascade" }),
  templateId: integer("template_id").references(() => pkgTemplatesTable.id, { onDelete: "set null" }),
  area: text("area").notNull(), // request | package | billing | machines | details | template
  action: text("action").notNull(),
  before: jsonb("before"),
  after: jsonb("after"),
  reason: text("reason"),
  userId: userRef("user_id"),
  username: text("username"),
  createdAt: createdAt(),
}, (t) => [index("pkg_history_company_idx").on(t.companyId, t.createdAt)]);

// 12. Every email sent (or failed).
export const pkgEmailLogTable = pgTable("pkg_email_log", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companiesTable.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // approved | rejected | ending_soon | statement | pack_80 | new_request
  toEmail: text("to_email").notNull(),
  subject: text("subject").notNull(),
  status: text("status").notNull(), // sent | failed
  error: text("error"),
  relatedMonth: date("related_month"),
  createdAt: createdAt(),
}, (t) => [index("pkg_email_log_company_idx").on(t.companyId, t.createdAt)]);

// 13. Contract terms shown to the company (Phase 3, owner 15/12/2026). A separate table, so no
//     existing pkg_* table needs a new column.
export const pkgContractsTable = pgTable("pkg_contracts", {
  id: serial("id").primaryKey(),
  companyId: companyId().unique(),
  gs1Consulting: text("gs1_consulting"), // none | basic | full
  dataRetentionYears: integer("data_retention_years"),
  hosting: text("hosting"), // shared | dedicated
  updatedByUserId: userRef("updated_by_user_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// 14. What Phase 4 took away from a company's users, so it can give back exactly that (owner 15/12/2026).
//     kind "login": the user was switched off (request pending / not approved).
//     kind "module": one module was taken out of users.enabled_modules (aggregation off, codes stopped, package expired).
//     A hold is released (released_at) when the reason ends; only held things are ever given back.
export const pkgHoldsTable = pgTable("pkg_holds", {
  id: serial("id").primaryKey(),
  companyId: companyId(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // login | module
  module: text("module"),
  reason: text("reason").notNull(), // pending | rejected | aggregation_off | codes_stopped | expired
  createdAt: createdAt(),
  releasedAt: timestamp("released_at", { withTimezone: true }),
}, (t) => [index("pkg_holds_company_idx").on(t.companyId, t.releasedAt)]);

// 15. What the sign-up form asked for that the old register does not store (owner 15/12/2026): the person's full
//     name (users has no column for it). GSTIN, address and website go to the companies table itself.
export const pkgSignupsTable = pgTable("pkg_signups", {
  id: serial("id").primaryKey(),
  companyId: companyId().unique(),
  userId: integer("user_id").references(() => usersTable.id, { onDelete: "set null" }),
  fullName: text("full_name"),
  createdAt: createdAt(),
});

// 16. Sign-in sessions (security fix M1, owner 15/12/2026). The login cookie holds a long random token; only its
// SHA-256 hash is stored here. Logout, a password change and switching a user off end sessions on the server.
// kind 'otp' = a sign-in waiting for the email OTP (the OTP itself is stored hashed here, never in a cookie).
export const pkgSessionsTable = pgTable("pkg_sessions", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("login"),
  impersonatedBy: userRef("impersonated_by"),
  otpHash: text("otp_hash"),
  otpTries: integer("otp_tries").notNull().default(0),
  ip: text("ip"),
  userAgent: text("user_agent"),
  createdAt: createdAt(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [index("pkg_sessions_user_idx").on(t.userId)]);
