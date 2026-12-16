# TracelyTag (ARIONTRA) — System Documentation

> **Note for branch `packages-entitlements` (16/12/2026):** this file comes from the production repo. On this branch
> a few things differ on purpose: the sign-in OTP is kept hashed on the server (not in a cookie) and is never sent
> back in the answer; the customer verify page keeps email **optional** (code only when an email is typed; the code
> cookie holds an HMAC, not the code); the login alert email is off; Jenkins purge never deletes PVCs; Super Master emails come from the `SUPERMASTER_EMAILS` /
> `SUPERMASTER_OTP_EMAIL` settings (not the code) and extra accounts are switched off, not deleted. Packages &
> billing (`/api/pkg`, `pkg_*` tables) and the security fixes are described in `BACKEND-HANDOFF.md` and `UI-REDESIGN.md`.

Comprehensive reference for the **TracelyTag / ARIONTRA** platform: architecture, user roles, authentication & OTP flows, database schema, core modules, SMTP setup, and all important local/development commands.

> **Note:** VPS / K3s / Jenkins server setup and Kubernetes deployment commands are maintained separately in `docs/vps-and-infra/`.

---

## 1. Architecture & Monorepo Structure

TracelyTag is a **pnpm** workspace monorepo using **TypeScript**, **Node.js (v20.x)**, **Express 5**, **Drizzle ORM (PostgreSQL)**, and **React + Vite + Tailwind CSS**.

```text
tracly-tag-final/
├── artifacts/
│   ├── api-server/          # Express 5 REST API (compiled via esbuild to dist/index.mjs & dist/seed.mjs)
│   └── traclytag/           # React + Vite + Tailwind web client (Nginx in Docker)
├── lib/
│   ├── db/                  # Drizzle ORM schema (src/schema/*.ts) & SQL migrations (drizzle/)
│   ├── api-spec/            # OpenAPI specification
│   ├── api-zod/             # Generated Zod request/response schemas
│   └── api-client-react/    # Generated React Query hooks & custom fetch client
├── scripts/                 # Workspace utility scripts
├── k8s/                     # Kubernetes manifests (for VPS deployment)
├── docs/                    # Organized documentation, specs, and assets
├── docker-compose.yml       # Local Docker stack (PostgreSQL 18, Mailpit, Backend, Frontend)
├── run-localhost.bat        # One-click Windows Docker runner for localhost
└── package.json             # Workspace scripts
```

---

## 2. User Roles & Access Control

The system has **4 user roles** (`lib/api-zod/src/generated/api.ts` & `artifacts/api-server/src/lib/session.ts`):

| Role | Display Name | Scope | Capabilities |
| :--- | :--- | :--- | :--- |
| `super_master` | **Super Master** | Global (`companyId: null`) | Full platform owner access: all companies, subscriptions, user management, user impersonation, `/system` settings, DB reset, SMTP diagnostics. Restricted strictly to 3 authorized owner emails. |
| `admin` | **Admin** | Single Company (`companyId`) | Company owner/administrator: manages own company profile, products, locations, batches, codes, and company users (`admin`, `client_admin`, `operator`). |
| `client_admin` | **Manager** | Single Company (`companyId`) | Company staff (production/QA): accesses only modules enabled in `enabledModules`. |
| `operator` | **Operator** | Single Company (`companyId`) | Line/facility operator: accesses only modules enabled in `enabledModules` (e.g. code mapping); cannot manage users. |

### Super Master Governance (`artifacts/api-server/src/lib/supermasters.ts`)
- Only the emails in the **`SUPERMASTER_EMAILS`** server setting (comma-separated) are authorized for `super_master`
  (this branch: the emails are a setting, not written in the code; empty setting = rule off).
- No fixed/default password is set for `super_master` accounts. On startup/seed, any `super_master` without a password receives a password-setup link (`/reset-password?token=...`) in their own Gmail inbox.
- Creating or promoting any other email to `super_master` is blocked (`403 Forbidden`). Any other `super_master` and the old `master` accounts are **switched off** (not deleted) by `ensureSupermasterAccounts()` on this branch.

---

## 3. Authentication, OTP & Email Notifications

### Login Flow (`POST /api/auth/login` → `POST /api/auth/verify-otp`)
Every user login requires 6-digit email OTP verification:
- **`super_master` login**:
  - Password is verified against the user's personal bcrypt hash.
  - A 6-digit OTP is **always** sent to the inbox in the **`SUPERMASTER_OTP_EMAIL`** setting (empty = the owner's own email), with the requesting owner's email shown in the email.
- **All other users (`admin`, `client_admin`, `operator`)**:
  - A 6-digit OTP is **always** sent to the user's own email address (`user.email`).
  - Login alert email (to `ADMIN_NOTIFICATION_EMAIL`) after OTP verification: **off on this branch** (owner, 16/12/2026).

### Signup Flow (`POST /api/auth/register` → `POST /api/auth/verify-otp`)
- **This branch (checked against the code, 16/12/2026):** `POST /api/auth/register` creates the company and its Admin and
  the sign-up then **waits for Super Master approval** (Packages: request → approve / reject); there is no sign-up OTP
  step and no new-user alert email. (The production text described a sign-up OTP flow that is not in the code.)

### Password Reset (`POST /api/auth/forgot-password` → `/reset-password`)
- Generates a 32-byte reset token + 6-digit code in `password_resets` (15-minute expiry for user requests; 24-hour expiry for initial `super_master` setup) and emails the reset link to the user's registered email.

---

## 4. Database Schema & Bootstrap (`lib/db`)

PostgreSQL holds **14 tables** defined in `lib/db/src/schema/`:

| Table | Purpose |
| :--- | :--- |
| `companies` | Tenant organizations, GSTIN/PAN/CIN/FSSAI/Drug License, `company_prefix`, `company_url`, `api_key`, subscription plan/status |
| `users` | User accounts, bcrypt `password_hash`, `role`, `company_id`, `is_active`, `enabled_modules` |
| `products` | SKU catalog, GTIN, MRP, HSN, GST rate, packaging hierarchy (`l1_size`, `l2_size`, `shipper_size`), GS1 flag, logos/PDFs |
| `locations` | Facilities (`Manufacturing Plant`, `Warehouse`, `Distributor`, `Retailer`), city/state/address, `gln` |
| `marketed_by` | Marketing entity records linked to `companies` |
| `batches` | Production batches per product (`batch_number`, `mfg_date`, `expiry_date`) |
| `codes` | Generated unit/L1/L2/shipper/pallet codes (`raw_string`, `serial_number`, `sscc_code`, `mapped`, `location_id`) |
| `customer_scans` | End-consumer scan records (`customer_name`, `mobile_number`, `zip_code`, `city`, `scan_date`, `scan_time`) |
| `counter` | Per-code scan counter (`scan_count`, `first_scanned_at`, `last_scanned_at`) |
| `passkeys` | WebAuthn passkey credentials |
| `device_codes` | OAuth-style device authorization codes |
| `password_resets` | Password reset & `super_master` setup tokens/OTPs |
| `sso_requests` | Pending SSO onboarding requests |
| `system_configs` | Key-value runtime flags (`enableOtpSystem`, `enableCustomerScanOtp`, etc.) |

### Automatic Startup Bootstrap (`artifacts/api-server/src/lib/bootstrap.ts`)
On backend startup (`start()`), `bootstrapDatabase()` automatically:
1. Applies pending Drizzle SQL migrations (`lib/db/drizzle/`), continuing safely if tables already exist.
2. Ensures `password_resets` and `marketed_by` tables exist (`CREATE TABLE IF NOT EXISTS`).
3. Calls `ensureSupermasterAccounts(db)` to enforce the 3 authorized `super_master` accounts and clean up legacy accounts.
4. Seeds demo company, locations, products, batches, and demo users (`demo_admin`, `demo_manager`, `demo_op`) if the `users` table has no non-supermaster rows or on fresh DB initialization.

---

## 5. SMTP / Email Configuration (`artifacts/api-server/src/lib/mail.ts`)

`getTransporter()` reads environment variables (via `dotenv` in `src/index.ts` or container env):
- **User:** `SMTP_USER` or `GMAIL_USER` (automatically `.trim()`med)
- **Password:** `SMTP_PASS` or `GMAIL_APP_PASSWORD` (all whitespace stripped via `.replace(/\s+/g, "")` so `xxxx xxxx xxxx xxxx` App Passwords work directly)
- **Host / Port / Secure:**
  - Defaults to `smtp.gmail.com` (`port: 587`, `secure: false` for STARTTLS; or `secure: true` if `port: 465`) when credentials are provided.
  - Defaults to `mailpit:1025` (Docker Compose) / `localhost:1025` when no SMTP credentials are set.
- `verifySmtpStartup()` runs at server boot, and `transporter.verify()` runs before `sendMail()` to surface connection/auth diagnostics without exposing secrets.

---

## 6. Core API & Frontend Routes

- **Auth:** `/api/auth/register`, `/api/auth/login`, `/api/auth/verify-otp`, `/api/auth/send-otp`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/impersonate/:userId`, `/api/auth/send-test-email`
- **Master Data:** `/api/companies`, `/api/marketed-by`, `/api/users`, `/api/locations`, `/api/products`, `/api/upload`
- **Production & Verification:** `/api/batches`, `/api/codes`, `/api/codes/:id/map`, `/api/codes/scans`, `/api/codes/check/:serial`, `/api/codes/public/:serial` (public `/code/:serial` page)
- **Analytics & System:** `/api/reports/*`, `/api/subscription/set`, `/api/system-config`, `/api/system/*`, `/api/health`, `/api/healthz`

---

## 7. Important Commands (Local & Development)

### A. One-Click Localhost Stack (Windows)
```bat
run-localhost.bat
```
- Creates `.env` from `.env.example` (if missing), builds & starts PostgreSQL, Mailpit, Backend (`:3000`), and Frontend (`:80`), and waits for `/api/health`.
- Local endpoints:
  - Web UI: `http://localhost`
  - API Health: `http://localhost:3000/api/health`
  - Mailpit UI: `http://localhost:8025`
  - PostgreSQL: `localhost:5432` (DB: `tracelytag`, User: `tracelytag`)

### B. Docker Compose Commands (Local)
```powershell
# Start / rebuild all local containers
docker compose up --build -d

# Check container status
docker compose ps

# Follow backend logs
docker compose logs -f backend

# Restart only backend (e.g. after .env SMTP change)
docker compose up -d backend

# Stop containers (keeps DB volume)
docker compose down

# Stop containers AND wipe local DB volume (destructive!)
docker compose down -v
```

### C. Local PostgreSQL Inspection
```powershell
# List all tables
docker exec -i traclytag-db psql -U tracelytag -d tracelytag -c "\dt"

# List users
docker exec -i traclytag-db psql -U tracelytag -d tracelytag -c "SELECT id, username, email, role, is_active FROM users ORDER BY id;"

# Manually run seed script inside backend container
docker exec -it traclytag-backend node ./artifacts/api-server/dist/seed.mjs
```

### D. Monorepo Build, Typecheck & Database (pnpm)
```powershell
# Install dependencies
pnpm install

# Full workspace typecheck (libs + api-server + traclytag + scripts)
pnpm run typecheck

# Build all packages
pnpm run build

# Build only backend (dist/index.mjs, dist/seed.mjs, api/index.js)
pnpm --filter @workspace/api-server run build

# Build only frontend (artifacts/traclytag/dist)
pnpm --filter @workspace/traclytag run build

# Drizzle schema push / generate / studio
pnpm --filter @workspace/db run generate
pnpm --filter @workspace/db run push
pnpm run db:studio
```

### E. Security & Knowledge Graph
```powershell
# Check dependency vulnerabilities
pnpm audit

# Update local Graphify knowledge graph after code changes
graphify update .

# Query architecture with Graphify
graphify query "<topic>"
```
