/**
 * Packages & billing: creates the NEW pkg_* tables at server start with
 * CREATE TABLE / INDEX IF NOT EXISTS (so Docker, where `db push` does not run, works too),
 * then adds the 3 default packages if they are missing.
 * The same tables are defined in lib/db/src/schema/pkg.ts for `db push`. The SQL below was
 * generated from that file by drizzle-kit (same names for columns, constraints and indexes);
 * pkg-test/schema-check.sh proves both give the same database.
 *
 * Rules: only new tables named pkg_*; never ALTER / DROP / rename an existing table.
 * Every step has its own try/catch: a failure is logged and never stops the server
 * or the old bootstrap. Running it again changes nothing.
 */
import { sql } from "drizzle-orm";
import { db, pkgTemplatesTable } from "@workspace/db";
import { logger } from "./logger.js";
import { PKG_DEFAULT_TEMPLATES } from "./pkg-catalog.js";

// Order matters: a table comes after the tables it points to.
export const PKG_TABLES: { name: string; create: string[] }[] = [
  {
    name: "pkg_templates",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_templates" (
  "id" serial PRIMARY KEY NOT NULL,
  "key" text NOT NULL,
  "name" text NOT NULL,
  "signup_name" text,
  "show_on_signup" boolean DEFAULT true NOT NULL,
  "most_chosen" boolean DEFAULT false NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "modules" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "limits" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by_user_id" integer,
  CONSTRAINT "pkg_templates_key_unique" UNIQUE("key"),
  CONSTRAINT "pkg_templates_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "pkg_templates_one_most_chosen" ON "pkg_templates" USING btree ("most_chosen") WHERE "pkg_templates"."most_chosen" = true;`,
    ],
  },
  {
    name: "pkg_company_packages",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_company_packages" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "template_id" integer,
  "requested_template_id" integer,
  "status" text DEFAULT 'pending' NOT NULL,
  "valid_from" date,
  "valid_to" date,
  "modules" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "limits" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "template_modules" jsonb,
  "template_limits" jsonb,
  "codes_stopped" boolean DEFAULT false NOT NULL,
  "codes_stopped_reason" text,
  "reject_reason" text,
  "billing_visible_to_users" boolean DEFAULT false NOT NULL,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "decided_at" timestamp with time zone,
  "decided_by_user_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_company_packages_company_id_unique" UNIQUE("company_id"),
  CONSTRAINT "pkg_company_packages_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_company_packages_template_id_pkg_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."pkg_templates"("id") ON DELETE set null ON UPDATE no action,
  CONSTRAINT "pkg_company_packages_requested_template_id_pkg_templates_id_fk" FOREIGN KEY ("requested_template_id") REFERENCES "public"."pkg_templates"("id") ON DELETE set null ON UPDATE no action,
  CONSTRAINT "pkg_company_packages_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
    ],
  },
  {
    name: "pkg_deals",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_deals" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "effective_from" date NOT NULL,
  "software_monthly" numeric(14, 2),
  "code_mode" text NOT NULL,
  "pack_size" integer,
  "pack_price" numeric(14, 2),
  "extra_code_rate" numeric(12, 4),
  "per_code_rate" numeric(12, 4),
  "reason" text,
  "created_by_user_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_deals_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_deals_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_deals_company_idx" ON "pkg_deals" USING btree ("company_id","effective_from");`,
    ],
  },
  {
    name: "pkg_extras",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_extras" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "label" text NOT NULL,
  "amount" numeric(14, 2) NOT NULL,
  "frequency" text NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date,
  "note" text,
  "created_by_user_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_extras_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_extras_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_extras_company_idx" ON "pkg_extras" USING btree ("company_id");`,
    ],
  },
  {
    name: "pkg_machines",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_machines" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "name" text NOT NULL,
  "type" text NOT NULL,
  "serial_no" text,
  "location_id" integer,
  "installed_on" date,
  "machine_price" numeric(14, 2),
  "station_monthly" numeric(14, 2),
  "amc_amount" numeric(14, 2),
  "amc_first_due" date,
  "status" text DEFAULT 'active' NOT NULL,
  "removed_on" date,
  "created_by_user_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_machines_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_machines_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action,
  CONSTRAINT "pkg_machines_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_machines_company_idx" ON "pkg_machines" USING btree ("company_id");`,
    ],
  },
  {
    name: "pkg_station_keys",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_station_keys" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "machine_id" integer NOT NULL,
  "key_prefix" text NOT NULL,
  "key_hash" text NOT NULL,
  "created_by_user_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_used_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "revoked_by_user_id" integer,
  CONSTRAINT "pkg_station_keys_key_hash_unique" UNIQUE("key_hash"),
  CONSTRAINT "pkg_station_keys_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_station_keys_machine_id_pkg_machines_id_fk" FOREIGN KEY ("machine_id") REFERENCES "public"."pkg_machines"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_station_keys_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
  CONSTRAINT "pkg_station_keys_revoked_by_user_id_users_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_station_keys_company_idx" ON "pkg_station_keys" USING btree ("company_id");`,
    ],
  },
  {
    name: "pkg_mobile_devices",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_mobile_devices" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "machine_id" integer,
  "name" text NOT NULL,
  "device_ref" text,
  "paired_at" timestamp with time zone,
  "last_seen_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "revoked_by_user_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_mobile_devices_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_mobile_devices_machine_id_pkg_machines_id_fk" FOREIGN KEY ("machine_id") REFERENCES "public"."pkg_machines"("id") ON DELETE set null ON UPDATE no action,
  CONSTRAINT "pkg_mobile_devices_revoked_by_user_id_users_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_mobile_devices_company_idx" ON "pkg_mobile_devices" USING btree ("company_id");`,
    ],
  },
  {
    name: "pkg_statements",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_statements" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "month" date NOT NULL,
  "status" text DEFAULT 'draft' NOT NULL,
  "lines" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "subtotal" numeric(14, 2) DEFAULT '0' NOT NULL,
  "gst" numeric(14, 2) DEFAULT '0' NOT NULL,
  "total" numeric(14, 2) DEFAULT '0' NOT NULL,
  "emailed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_statements_company_month" UNIQUE("company_id","month"),
  CONSTRAINT "pkg_statements_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action
);`,
    ],
  },
  {
    name: "pkg_payments",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_payments" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "received_on" date NOT NULL,
  "amount" numeric(14, 2) NOT NULL,
  "mode" text NOT NULL,
  "reference" text,
  "note" text,
  "created_by_user_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_payments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_payments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_payments_company_idx" ON "pkg_payments" USING btree ("company_id","received_on");`,
    ],
  },
  {
    name: "pkg_adjustments",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_adjustments" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "month" date NOT NULL,
  "amount" numeric(14, 2) NOT NULL,
  "reason" text NOT NULL,
  "created_by_user_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_adjustments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_adjustments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_adjustments_company_idx" ON "pkg_adjustments" USING btree ("company_id","month");`,
    ],
  },
  {
    name: "pkg_history",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_history" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer,
  "template_id" integer,
  "area" text NOT NULL,
  "action" text NOT NULL,
  "before" jsonb,
  "after" jsonb,
  "reason" text,
  "user_id" integer,
  "username" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_history_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_history_template_id_pkg_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."pkg_templates"("id") ON DELETE set null ON UPDATE no action,
  CONSTRAINT "pkg_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_history_company_idx" ON "pkg_history" USING btree ("company_id","created_at");`,
    ],
  },
  {
    name: "pkg_email_log",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_email_log" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer,
  "kind" text NOT NULL,
  "to_email" text NOT NULL,
  "subject" text NOT NULL,
  "status" text NOT NULL,
  "error" text,
  "related_month" date,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_email_log_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_email_log_company_idx" ON "pkg_email_log" USING btree ("company_id","created_at");`,
    ],
  },
  {
    name: "pkg_contracts",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_contracts" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "gs1_consulting" text,
  "data_retention_years" integer,
  "hosting" text,
  "updated_by_user_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_contracts_company_id_unique" UNIQUE("company_id"),
  CONSTRAINT "pkg_contracts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_contracts_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
    ],
  },
  {
    name: "pkg_holds",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_holds" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "user_id" integer NOT NULL,
  "kind" text NOT NULL,
  "module" text,
  "reason" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "released_at" timestamp with time zone,
  CONSTRAINT "pkg_holds_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_holds_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_holds_company_idx" ON "pkg_holds" USING btree ("company_id","released_at");`,
    ],
  },
  {
    name: "pkg_signups",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_signups" (
  "id" serial PRIMARY KEY NOT NULL,
  "company_id" integer NOT NULL,
  "user_id" integer,
  "full_name" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pkg_signups_company_id_unique" UNIQUE("company_id"),
  CONSTRAINT "pkg_signups_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_signups_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
    ],
  },
  {
    // Security fix M1 (owner 15/12/2026): server-side sign-in sessions (and the email-OTP step).
    name: "pkg_sessions",
    create: [
      `CREATE TABLE IF NOT EXISTS "pkg_sessions" (
  "id" serial PRIMARY KEY NOT NULL,
  "token_hash" text NOT NULL,
  "user_id" integer NOT NULL,
  "kind" text DEFAULT 'login' NOT NULL,
  "impersonated_by" integer,
  "otp_hash" text,
  "otp_tries" integer DEFAULT 0 NOT NULL,
  "ip" text,
  "user_agent" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  CONSTRAINT "pkg_sessions_token_hash_unique" UNIQUE("token_hash"),
  CONSTRAINT "pkg_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "pkg_sessions_impersonated_by_users_id_fk" FOREIGN KEY ("impersonated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);`,
      `CREATE INDEX IF NOT EXISTS "pkg_sessions_user_idx" ON "pkg_sessions" USING btree ("user_id");`,
    ],
  },
];

export async function ensurePkgTables(): Promise<void> {
  for (const t of PKG_TABLES) {
    if (!t.name.startsWith("pkg_")) {
      logger.error({ table: t.name }, "pkg: refusing to create a table without the pkg_ prefix");
      continue;
    }
    try {
      for (const statement of t.create) await db.execute(sql.raw(statement));
    } catch (err) {
      logger.warn({ err, table: t.name }, "pkg: could not create table (server continues)");
    }
  }

  // Default packages: only added when missing (by key); an edited template is never overwritten.
  try {
    for (const t of PKG_DEFAULT_TEMPLATES) {
      await db
        .insert(pkgTemplatesTable)
        .values({
          key: t.key, name: t.name, signupName: t.signupName, sortOrder: t.sortOrder,
          mostChosen: t.mostChosen, modules: t.modules, limits: t.limits,
        })
        .onConflictDoNothing();
    }
  } catch (err) {
    logger.warn({ err }, "pkg: could not add default packages (server continues)");
  }
}
