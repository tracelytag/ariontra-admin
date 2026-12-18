# Backend handoff: packages & billing (written 14/12/2026)

For the next session that builds the backend for the 29 packages / billing screens.
Read this file, `START-PROMPT.md`, `CLAUDE.md`, `END-TO-END-FLOW.md`, `MODULES-CATALOG.md`, `PACKAGES-PLAN.md`
and `BACKEND-CHANGES-README.md` before anything else.

## Owner rules (do not break)
1. **No add, edit or delete of anything (code, database, files) without the owner's approval in the chat.**
   First explain the step in simple Hinglish (what, why, risk, how you test it), then wait for "yes".
2. **The existing backend is not changed.** Old API routes, middleware, tables and columns stay exactly as they are.
   Only ADD: new tables, new API routes (e.g. under `/api/pkg/...`), and wiring the new screens to them.
3. **Nothing that works today may stop working** (login, products, batches, generate codes, mapping,
   scans, reports, users, companies, mobile app, printer EXE).
4. **One source of truth.** The new API reads and writes the SAME existing tables where the thing already exists
   (companies, users, products, batches, codes, scans, `subscription_*`, `users.enabled_modules`, `users.is_active`).
   New tables only for things that do not exist yet. Old screens and new screens must always show the same data.
5. Think like a senior backend / full-stack developer (10+ years). Think three times before every decision.
6. After every phase: run the whole app and re-test the old flows and the new screens, every role, 1366 and 1920.
7. Commit per phase; push only when the owner writes "push".

## What the backend looks like (read on 14/12/2026)
- Express API: `artifacts/api-server/src/routes/*.ts` (14 files, ~60 routes), registered in `routes/index.ts`.
- PostgreSQL + Drizzle. Table definitions: `lib/db/src/schema/*.ts`. OpenAPI spec `lib/api-spec/openapi.yaml`
  → generated client `lib/api-client-react` (frontend hooks) and `lib/api-zod`.
- Login: signed cookie `connect.sid` = user id (`middlewares/loadUser.ts`). Bearer fallback maps any token to a
  demo user (`supermaster` / `master` / `admin` / else `demo_op`). **The mobile app uses this, so do not touch it.**
- Roles: super_master, master, admin, client_admin (shown as "Manager"), operator.
- `requireModule(name)` (lib/session.ts) blocks a user whose `users.enabled_modules` does not contain the module.
  Master / Super Master bypass. This is REAL server enforcement that already exists.
- `loadUser` ignores users with `is_active = false` (cookie cleared, cannot log in).
- `companies` already has `subscription_plan` (free / standard / enterprise), `subscription_status`,
  `subscription_expires_at`, `api_key`. Old `POST /api/subscription/set` (master only) sets them.
  The old frontend locks pages by `subscription_plan` (App.tsx / AppLayout.tsx `getRequiredPlan`): free blocks
  Batches, Generate codes, Customer scan; only enterprise opens Generate codes, Summary, Reports.
- `POST /api/auth/register` creates the company + an Admin user and logs them in immediately (no pending state).
- `POST /api/codes`: one press inserts all codes with the SAME `created_at` (one `generationTime`) for one batch
  and level. Unknown-code scans on the public page insert placeholder rows whose serial / raw string starts with
  `INVALID_` on the first product in the database (any company). `codes` has no `company_id`
  (code → product → company).
- Schema on real databases is made with `pnpm --filter db push` (`scripts/post-merge.sh`). Docker start runs the old
  migration folder (only `0000`, no `marketed_by`), which fails on an existing database and is skipped with a warning.
  `bootstrap.ts` already creates `password_resets` with `CREATE TABLE IF NOT EXISTS`.

## Plan agreed so far (each phase needs its own "yes")
- **Phase 0 – foundation:** new tables defined in `lib/db/src/schema/pkg*.ts` (so `db push` creates them) AND created
  by the new API module at start with `CREATE TABLE IF NOT EXISTS` (so Docker works too). Only additive.
  One added line in `routes/index.ts` to register the new router (adding, not changing). A test database with
  sample companies and an automatic test of the old flows.
  - **Status: done 15/12/2026** (owner "let's start"). `routes/pkg.ts` (`GET /api/pkg/health`, Super Master only),
    `lib/pkg-tables.ts` (`ensurePkgTables()`, empty list, refuses names without `pkg_`), one line each in
    `routes/index.ts` and `index.ts`. Test kit in `artifacts/api-server/pkg-test/` (README there): baseline of
    107 old checks recorded on the unchanged code; after Phase 0: 107 checks, 0 changed; `/api/pkg/health`
    401 / 403 / 200 as expected. Backend typecheck passes after `pnpm run typecheck:libs`.
- **Phase 1 – tables:** package templates (modules, limits, sign-up name, most chosen), company package
  (package, validity, status pending / active / rejected, module and limit overrides, reason), deal (rates with
  "from" date), machines, station keys (hash only), mobile devices, statements, payments, adjustments,
  history (who, when, what, why), email log. Everything linked by `company_id`.
  - **Status: done 15/12/2026** (owner "Phase 1 shuru kar"). `lib/db/src/schema/pkg.ts` (12 tables, all `pkg_*`,
    linked by `company_id`; money as numeric; dates as date; times as timestamptz) + one export line in
    `schema/index.ts`. `lib/pkg-tables.ts` creates the same tables at start (SQL generated by drizzle-kit from
    that file) and adds the 3 default packages if missing (never overwrites an edited one).
    `lib/pkg-catalog.ts`: the 19 toggle modules (V1–P1) and Starter / Growth / Enterprise defaults from
    `MODULES-CATALOG.md` (Starter 1 module, Growth 12, Enterprise all 19; limits 3/10/5/1, 10/50/15/2,
    Enterprise "set per company"); no prices. A company with no `pkg_company_packages` row = Legacy.
    Tests: old flows 107 checks, 0 changed; second server start changes nothing; `schema-check.sh` server-made
    vs `db push`-made: same (138 columns, 44 constraints, 26 indexes); `db push` on the server-made database:
    "No changes detected". No ALTER / DROP on any old table. Rollback: revert the commit and drop the 12
    `pkg_*` tables (old data untouched).
    Known limits: station keys are stored but nothing checks them until a new EXE exists; mobile devices
    start empty (today's device login does not record devices); "who pressed Generate" is not in `codes`.
- **Phase 2 – read API:** the 29 screens show real data instead of sample data (read only).
  - **Phase 2a status: done 15/12/2026** (owner "Phase 2a shuru kar, Legacy chip ke saath dikhao"). 16 read-only
    routes in `routes/pkg.ts`, logic in `lib/pkg-read.ts` (no writes). Super Master: `GET /pkg/companies` (all
    companies, Legacy included; pending / rejected only in Requests; search, filters ending / expired / stopped /
    nodeal / legacy, pagination, KPIs), `/pkg/requests`, `/pkg/companies/:id` (+ `/package`, `/billing`,
    `/statements/:month`, `/machines`, `/history`), `/pkg/billing`, `/pkg/emails`, `/pkg/templates`, `/pkg/templates/:id`.
    Company users: `GET /pkg/my/package` (banners), `GET /pkg/my/billing` (Admin always, others only if shared);
    company from the login only. Public: `GET /pkg/public/signup-packages` (names only),
    `POST /pkg/public/signin-status` (needs the right username + password; says pending / rejected).
    Rules in the read layer: balance = final statements − payments; products = distinct product names,
    SKUs = product rows, users = all users of the company, plants = locations (PACKAGES-PLAN question 8 still
    open); package dates in India time; "ending" = 30 days or less. Station key hashes are never returned.
    Tests: `pkg-read-test.ts` 81 / 81; old flows 107 checks, 0 changed; typecheck passes.
    Note: `signin-status` checks a password like the old login does, and like it has no rate limit (Phase S).
  - **Phase 2b status: done 15/12/2026** (owner "Phase 2b shuru kar"). `/pkg` is now real React screens with real
    data: `artifacts/traclytag/src/pages/pkg/live/` (`PkgLive.tsx` router, `api.ts` hooks via the existing
    `customFetch`, `fmt.ts`, `ui.tsx`, `editor.tsx` package / limits / module editor, `screens/*`). Same classes as
    the approved v5 screens (`admin.css`, `overrides.css`). Real URLs: `/pkg`, `/pkg/requests[/:id[/reject]]`,
    `/pkg/company/:id/{package,billing[/payment|/adjustment|/deal|/:month],machines[/new|/:mid],details,history}`,
    `/pkg/billing`, `/pkg/emails`, `/pkg/packages[/new|/:id]`. The sample-data preview moved to `/pkg-preview`
    (old `/pkg` routes commented out in `App.tsx`). Sidebar label "Packages (preview)" → "Packages".
    Read only: every Save / Approve / Reject / Renew / Stop / key button is disabled with "Saving starts in the
    next phase"; edits (toggles, steppers, package cards) work locally so the change list and save bar show.
    Legacy companies: "Legacy" chip, filter, and a Legacy panel on Package & limits / Billing / Machines.
    Checked: frontend typecheck; headless browser at 1366×768 opened all 31 routes as Super Master on the test
    database: no script errors, no sideways scroll, right empty / not-found states.
    Gaps found (need the owner, Phase 3): (1) the Contract card (GS1 consulting, data retention, hosting) has no
    table or column yet; (2) date fields take DD/MM/YYYY typing, the calendar picker comes with saving;
    (3) the plant picker on Add machine needs the company's locations (Phase 3, read from `locations`);
    (4) "This month so far" has no live count until billing (Phase 5).
- **Phase 2b – the 18 `/pkg` screens on real data:** see status above.
- **Phase 3a status: done 15/12/2026** (owner "Phase 3a shuru kar, pkg_contracts aur email abhi bhejo").
  `routes/pkg-write.ts` (mounted from `routes/pkg.ts`): 23 write routes + `GET /pkg/companies/:id/locations`.
  Request (`POST /pkg/my/request`: company Admin, company ≤ 24 h old, no package row yet), approve / reject,
  Legacy → package, package change (reason required; optional `expectedUpdatedAt` → 409 if someone saved since),
  renew, stop / start codes, company details (writes the OLD `companies` table, same columns as the old Companies
  page; the only old table written), contract (`pkg_contracts`, new table 13), deal (from today or later), extras,
  payment, adjustment (this month), machines (type / installed on / price locked), station keys (`stk_…`, shown once,
  sha256 hash stored, older key of the machine stops), key / device revoke, templates (one "Most chosen"), billing
  visibility (company Admin). Each change: one transaction + a `pkg_history` row. Checks in `lib/pkg-validate.ts`
  (no new dependency). Emails: `lib/pkg-mail.ts` uses the same SMTP settings as `lib/mail.ts` (unchanged); sent after
  the save, result in `pkg_email_log` (sent / failed / skipped); `PKG_EMAILS=off` turns sending off.
  Fixed on the way: per-code rates were rounded to 2 decimals in the read API (now 4).
  Tests on a fresh test database: read 81 / 81, write 108 / 108 (repeat run 107 / 107), old flows 107 checks 0 changed,
  schema-check server-made vs `db push`: same (146 columns, 48 constraints, 28 indexes), `db push` "No changes".
  Still Phase 4: nothing here changes what old screens, the mobile app or code generation do.
- **Phase 3b status: done 15/12/2026** (owner "Phase 3b shuru kar"). The `/pkg` screens now save through the
  Phase 3a routes: Approve (2 steps, validity with the shared `DateField`, optional deal), Reject, Give a Legacy
  company a package, Package & limits save (reason + stale-page lock), Renew (+3 / +6 months, +1 year, custom),
  Stop / start codes (small confirm with reason), Record payment, Add adjustment, Change / set deal, Add / edit /
  remove machine (plant `ComboBox` from the company's locations), Make station key (shown once in a read-only popup
  with Copy) and revoke, Company details (Edit per card → Save section), Contract, New / edit package.
  `api.ts` `usePkgSave` reloads every /pkg screen after a save; saves use `mutateAsync` so the toast and the next
  page still happen when the form leaves the screen (found in the browser test: Approve saved but stayed).
  The "Read only for now" note is gone. Screenshot check (6 screens, 1366) found and fixed: the shared calendar /
  dropdown are styled only under `.ari-pg`, so they opened unstyled; `PDate` / `PCombo` in `ui.tsx` wrap them in that
  scope (pickers and ari-v2.css not changed). Money with paise now always shows 2 digits (₹3,459.50). Not wired (no screen in the approved design): extras add / end, mobile
  device revoke (no devices recorded yet), statement "Email again" (Phase 5).
  Checked: typecheck; headless browser on a fresh test database: 25 / 25 real click flows (approve, reject, package
  save, renew, stop codes, payment, adjustment, deal, machine + key + revoke, details, contract, new package, Legacy →
  package, history); all routes open with no script errors; old flows 107 checks 0 changed.
- **QC of Phases 0–3b (15/12/2026, owner "1–9 fix kar, sirf active users gin"):** fixed (1) a renamed package kept
  its old name on the sign-up page (the sign-up name now follows the name unless set on its own); (2) two saves at the
  same moment gave 500, now 409; (3) a "Not in use" package could be given (now refused, a company already on it may keep
  it); (4) a deal set on approval could start in the past (now from the start date or today, whichever is later);
  (5) history and email log are paged in the database (the companies list stays paged after the KPIs are worked out);
  (6) machine edit: plant can be cleared, Save only when something changed; (7) Package & limits: Renew / Stop codes wait
  until unsaved package changes are saved or discarded; (8) company search waits for typing to stop; (9) "In use / Not in
  use" on Edit package. Users limit now counts ACTIVE users only (owner decision). Tests: read 81/81, write 115/115
  (repeat 114/114), old flows 107 checks 0 changed, browser flows 25/25, all routes without script errors.
  Still open (old code, Phase S): S1 Bearer bypass also reaches the /api/pkg routes ("Bearer supermaster" = full
  packages and billing access); CORS reflects any origin with credentials; no rate limit on sign-in; S7 OTP in the
  login answer. Do not put this branch on a public server before Phase S. (Closed by Phase S, see below.)
- **Owner decisions 15/12/2026:** Phase S (security) is done LAST: order now Phase 4 → Phase 5 → client screens →
  Phase S → station / mobile keys. Until Phase S this branch must NOT go on a public server (S1 Bearer bypass reaches
  /api/pkg). Sign-up pending = sign-in off until approved (option a). Approve writes `subscription_plan = enterprise`.
- **Phase 4 status: done 15/12/2026** (owner "Phase 4 shuru kar"). `lib/pkg-enforce.ts` `applyPackage(tx, companyId)`
  makes the OLD app follow a package through data only (no old code changed):
  request pending / rejected → the company's users `is_active = false`; approved → back on + `subscription_plan
  'enterprise'`, `subscription_status 'active' | 'expired'`, `subscription_expires_at` = end date (23:59 IST);
  aggregation off → `mapping_code`, `summary` out of `users.enabled_modules`; codes stopped or package expired →
  `generate_codes` out (the old `requireModule` then answers 403). Legacy companies and Master / Super Master users are
  never touched. Everything taken is recorded in the new table `pkg_holds` (table 14) and only that is given back.
  Runs inside every package write (request, approve, reject, give, package change, renew, codes stop / start) and in
  the hourly check `lib/pkg-jobs.ts` (1 minute after start, then hourly; Postgres advisory lock so one server copy runs
  it; `PKG_JOBS=off`). `POST /api/pkg/check-now` (Super Master) runs it at once. Switches: `PKG_ENFORCE=off` = change
  nothing, only log. Emergency undo: `pkg-tools/release-all-holds.ts --yes` (with PKG_ENFORCE=off).
  One line added in `index.ts` (`startPkgJobs()`).
  Note: pending only starts when the sign-up page sends the package request (client screens); until then new
  sign-ups stay Legacy as today. A pending user who signs in gets a cookie but every next call is 401 (the old
  login does not check is_active); the "request under review" message comes with the client screens.
  Tests on a fresh test database: enforce 42/42 (dry run, aggregation off/on, codes stop/start with the OLD POST /codes,
  expiry/renew, pending/approve, Admin-switched-off user stays off, re-ticked module taken again, Legacy and demo
  untouched, release-all), read 81/81, write 114/114, old flows 107 checks 0 changed, browser flows 25/25,
  two check-now at once → one runs, the hourly check ran by itself after 1 minute, schema same (154 columns).
- **Phase 5 status: done 15/12/2026** (owner "1 tarikh wali deal, Phase 5 shuru kar"). Owner rules: billed QR codes =
  Generate codes with a batch, levels unit / L1 / L2 (GS1 and non-GS1); NOT shipper / pallet SSCC labels and NOT the
  public scan page's `INVALID_` rows; code import is a later, separate feature. A month uses the deal in force on its 1st
  (a mid-month deal starts next month), except a company's FIRST deal, which counts from its own date. SKUs are counted
  by SKU ID; products by name. `lib/pkg-billing.ts` `computeStatement()` (pack + extra / per code, software, station
  software full month from install, machine price once, AMC when due, extras monthly / yearly, adjustments, GST 18%
  approx; package ended → software, pack and stations stop from the next month). `lib/pkg-billing-jobs.ts` in the hourly
  check: final statement for every ended month (once, never changed; last 12 caught up) + statement email to the company
  Admin; ending-soon emails 30 / 7 / 1 day (each once per end date); 80% pack email once a month (Admin + Super Master);
  new-request email to the Super Master; `POST /pkg/companies/:id/statements/:month/email` (Email again). Read API:
  `current` (this month live) on company billing and `/pkg/my/billing`, `thisMonth` per company on `/pkg/billing`.
  Screens: "Month so far" card, overview "QR this month" / "Month so far" + "Pack 80%+" filter, Email again, deal date
  hint. Tests: billing 32/32 (exact rupee amounts over three months), enforce 42/42, read 81/81, write 115/115, old flows
  107 checks 0 changed, browser flows 25/25. Not done: statement PDF.
- **Client screens backend: done 15/12/2026** (owner "Client screens ka work start kar de"). Additive fields on
  `GET /pkg/my/package`: `contract` (GS1 consulting, retention, hosting; null when not set), `blockedModules` (old
  modules the package keeps off, with the reason; from `blockedOldModules()` in `lib/pkg-enforce.ts`, the same function
  Phase 4 acts on), banners `pack_80` / `pack_full` (company Admin always, others when billing is shared). New
  `GET /pkg/my/statements/:month` (final statements only, own company, Admin or shared billing). Test
  `pkg-client-api-test.ts` 22/22; read 81, write 115, enforce 42, billing 32, old flows 107 / 0 changed.
- **Client screens page 1 (Login / Sign-up): done 15/12/2026.** `pages/login.tsx`: package step, Request sent, sign-in
  blocked note; old register / login / OTP / passkey APIs and fields unchanged (only what happens after success).
  Pages 2–4 (dashboard banners, Settings → Your package / Billing, Users rights + limit full) wait for their own yes.
- **Sign-up details fix (owner approved 15/12/2026):** the old register drops full name, GSTIN and company address and
  puts the website into `companies.address`. The old register is NOT changed; `POST /pkg/my/request` (only the new
  company's Admin, within 24 h) now also takes `fullName`, `gstin`, `address`, `website` and fills `companies.gstin` (if
  empty), `companies.address` (if empty or holding the website), `companies.company_url` (if empty); the full name goes to
  the new table `pkg_signups` (table 15, users has no column for it) and is used in Requests and in emails. Not saved
  when no package is offered at sign-up (no request is sent then). Tests: write 119/119 (+4), browser sign-up 15/15.
- **Client screens page 2 (Dashboard banners): done 15/12/2026.** `components/pkg/PkgBanner.tsx` (+ `pkg-banner.css`),
  added inside the dashboard header (`pages/dashboard-v4.tsx`: 1 import + 1 line). One banner, most important first:
  package ended > codes stopped > pack full > ends soon > pack 80%; "Contact ARIONTRA" opens WhatsApp. Nothing for
  Master / Super Master / Legacy or when the call fails. "See billing" / "Your package" links wait for page 3.
  Browser 9/9, screenshots 1366 / 1920.
- **Client screens page 3 (Settings → Your package / Billing): done 15/12/2026.** `pages/settings-pkg.tsx` (+ css):
  tabs General / Your package / Billing for company users with a package (`/settings`, `/settings/package`,
  `/settings/billing`; 2 routes in `App.tsx`; `isV2Page` now `startsWith("/settings")`). Your package: name + extras,
  valid till, status, limits with bars, modules in / not in the package, contract, Contact ARIONTRA. Billing: month so
  far, balance, statements with View (lines), machines + AMC, payments; Admin switch "Show billing to other users".
  General tab and the Super Master page unchanged. Dashboard banner links "See billing" / "Your package" now on.
  Browser 14/14, screenshots 1366 / 1920.
- **Client screens page 4 (Users rights + limit full): done 15/12/2026.** `components/pkg/PkgLimits.tsx`
  (`usePkgLimits`, `PkgLimitStrip`): Users, Locations and Products lists show "X of Y used" (amber "contact
  ARIONTRA" note when full) and the Add button turns off when full; Add user / Add location Save off when full
  (Edit location never blocked); Add / Edit user rights: modules not in the package are greyed out with the reason
  and never sent. Legacy, Master and Super Master unchanged. **Limits are checked in the screens only**: the old
  server routes do not check them (server-side checks are a later, separate step). Browser 17/17.
- **Phase S (security): done 15/12/2026** (owner "Phase S shuru kar"; owner: admin panel is live on `main` with no
  clients yet, mobile app and EXE are work in progress). New `lib/security.ts`. Old API answers changed ON PURPOSE
  (owner-approved exception): S1 Bearer shortcut commented out in `middlewares/loadUser.ts` (any "Bearer x" = 401;
  sign-in only by cookie; app / EXE get proper keys later); S2 `/system/info` hides secret values ("(hidden on
  server)": passwords, keys, database URL, session secret; harmless values stay); S3 `reset-database` and
  `reset-id-sequence` answer 403 unless `ALLOW_DB_RESET=on`; S4 in production the server does not start without a
  `SESSION_SECRET` of 24+ characters (not the dev default); S5 `/codes/debug/recent` Super Master only; S7 login no
  longer returns `otpCode` (login page shows "OTP sent to your email."; the OTP is still printed in the server log);
  CORS only `ALLOWED_ORIGINS` + localhost (requests without Origin unchanged); sign-in limit on `/auth/login` and
  `/auth/verify-otp`: 10 failed tries per address + account, 100 per address, in 15 minutes, then 429 (in memory).
  Tests: security 35/35; old flows 107, 0 changed (+3 Bearer checks now 401 on purpose); read 81, write 119,
  enforce 42, billing 32, client API 22. **The live `main` is NOT fixed by this**: it gets these fixes only when
  this branch is deployed (owner decides). Until then, on the live server: set a long random `SESSION_SECRET` and
  block `/api/system/*` and `/api/codes/debug/*` at the server / proxy if possible.
  **Server settings needed when deploying this branch:** `SESSION_SECRET` (24+ random characters, required in
  production), `ALLOWED_ORIGINS` (only if the admin panel and the API are on different web addresses, e.g.
  `https://admin.example.com`), `ALLOW_DB_RESET=on` only on test machines.
- **Second QC + security fixes: done 15/12/2026** (owner "sab fix kar, sign-up hamesha pending rakh"). Found by a full
  API / code review; all of these are ALSO on the live `main` until this branch is deployed. Each was first shown to
  work, then closed, and `pkg-test/security-test.ts` (73 checks) proves it:
  - C1 passkey register: `username: "supermaster"` alone added the caller's passkey to that account and signed them
    in (proved on the test database: 2 requests = Super Master). C2 passkey login never checked the signature.
    Now all 4 passkey routes answer 403 unless `PASSKEYS=on`, and never in production; adding a passkey needs a
    sign-in and goes to your OWN account. A real WebAuthn check is a later, separate job (passkeys are on hold).
  - C3 password reset by the 6-digit code alone (any user, no limit): now the link token, or the code + username /
    email; 10 failed tries per 15 min; strong random code; a new reset stops older ones. Sign-in page and
    /reset-password send the username (`?id=`).
  - H1 reset link followed the request's Origin: now `FRONTEND_URL` / `ALLOWED_ORIGINS` (else localhost).
  - H2 upload took any file (an .html page ran on the panel's address): now PNG / JPG / WEBP / GIF / PDF only, the
    first bytes are checked, `/api/uploads` sends nosniff + a sandbox (not for PDFs).
  - H3 `/codes/:id/map` worked on any company's code: now own company's code and location only.
  - H4 **sign-up is ALWAYS pending** (owner): `/auth/register` writes a pending package row at once (users off);
    a signed `pkg_signup` cookie (1 hour) lets the sign-up page still send the package request. If the pending mark
    fails, the new user is switched off anyway. With no packages on the sign-up page it shows "Request sent" too.
    Note: with `PKG_ENFORCE=off` (dry run) sign-in is NOT switched off.
  - H5 `/pkg/public/signin-status` (mine) and `/auth/send-test-email` checked passwords with no limit: now the
    sign-in limit (signin-status answers 401 for a wrong password).
  - M2 public scan / check: 120 a minute per address. M4 security headers on the API (+ `vercel.json` for the panel).
    M5 profile email change needs the current password; no duplicate emails. M6 sign-up 5 an hour per address;
    reset emails 5 per 15 minutes per address.
  - Still open (bigger, later): M3 limits are checked in the screens only. (M1: done, see below.)
- **M1 sign-in sessions on the server: done 15/12/2026** (owner "M1 shuru kar, sab dobara login karein"). New table
  `pkg_sessions` (made at server start like the other pkg_* tables; schema check: same). New `lib/auth-sessions.ts`.
  The login cookie now holds `v2.<random token>`; the table keeps only its SHA-256 hash, 7 days at most. Logout,
  password change (other browsers), password reset (all), a user switched off (Users page or the package rules)
  end sessions on the server. **Old cookies (a bare user number) are refused: everyone signs in once more after
  deploy** (owner's choice). Also found and fixed in the same code: the email OTP travelled INSIDE the temp_otp
  cookie (anyone signing in with the password could read it there) and never expired; now it is stored hashed in
  `pkg_sessions` (kind 'otp', 5 minutes, 5 tries, one use). Impersonation is a session of the target that remembers
  the Super Master (the `impersonator_id` cookie, which never expired and alone gave a Super Master sign-in through
  stop-impersonation, is no longer used); the Super Master's own session ends while impersonating and a new one
  starts on Return. Hourly check removes sessions that ended 30+ days ago. Tests: security 93/93, all suites
  passing, browser sessions 9/9 (sign in, log out, copied cookie dead, impersonate + Return). Not done (owner: later):
  a Super Master "sign everyone out" button.
  **New server settings:** `FRONTEND_URL` (the panel's web address, for reset links: set it when deploying),
  `PASSKEYS=on` (test machines only), `RATE_LIMITS=off` (test machines only: the test suites other than
  security-test need it, see `pkg-test/README.md`).
- **Phase 3 – write API:** approve / reject, package & limits, renew, stop codes, deal, payment, adjustment,
  machines, keys, devices, templates. Every change with a reason goes to history.
- **Phase 4 – enforcement using only existing mechanisms (data, not code):**
  - modules off in the package → removed from the company users' `enabled_modules` (old server blocks them);
  - "stop codes" and expiry → remove `generate_codes` from those users; give it back on renew;
  - approval → write `subscription_status` / `subscription_expires_at`; write `subscription_plan = 'enterprise'`
    for every approved package so the OLD frontend lock never blocks a paying company (the real package lives in
    the new tables);
  - existing companies stay "Legacy" (nothing changes) until the Super Master gives them a package.
- **Phase 5 – billing:** monthly statement from the codes per press (group `codes` by batch + `created_at` + level,
  skip `INVALID_` rows), software / station / extras / adjustments, payments and balance, 1st-of-month email,
  80% pack alert.
- **QC 18/12/2026 (owner approved, "take it to 9"):** `GET /pkg/my/package` also returns `fullName` (the signed-in
  person's name from `pkg_signups`); `POST /pkg/my/request` no longer writes a plain website into `companies.company_url`
  (the verify domain) — only a verify.* address; the website goes into the request's history entry and
  `GET /pkg/requests` returns it as `website`. No table or column added; the old register route is unchanged.
- **Phase 5c – first month by days (owner decision A, 17/12/2026, approved):** when a company's FIRST prices start
  after the 1st, that month's software price and QR pack (price and codes) are charged by days (start date to month
  end ÷ days in month). Station software, machine price, AMC, extras and per-code prices are not split. In
  `computeStatement` and `getCodePresses` (same `firstMonthShare`). Tests: pkg-billing-test 32/32, qr-codes-test 24/24.
- **Phase 5b – QR codes day by day (owner approved 17/12/2026, read only):** `GET /api/pkg/companies/:id/codes?month=YYYY-MM`
  (Super Master). Every Generate press of the month (same grouping and filters as the statement), newest first, with
  time, product, batch, level, codes, month total after, billed or not (no deal / no package / before the deal's start),
  codes above the pack and their charge (or per-code charge). Only `SELECT`s; nothing written; no table or column added.
  `getCodePresses` in `lib/pkg-billing.ts`; test `pkg-test/qr-codes-test.ts` (18 checks, its totals match `computeStatement`).

## Known limits (because old code is not changed) — tell the owner, do not work around
- Limits (products / SKUs / users / plants) can be shown and alerted, but not blocked.
- A company Admin can re-tick modules for its users in the old Users page; the new system re-applies the package
  on every package change and on a daily check.
- Security holes S1–S5 and S7: closed by Phase S on this branch (15/12/2026); still open on the live `main`.

## New finding (Phase 0, 15/12/2026) — fixed by Phase S on this branch
- **S7:** `POST /api/auth/login` sends the OTP back in the answer (`otpCode`, "fallback for developer/offline
  testing", `routes/auth.ts`). Anyone with a user's password can skip the email OTP. Owner decides (with Phase S).

## Open questions for the owner (ask before the phase that needs them)
1. Sign-up "pending": (a) new sign-ups' users set inactive until Approve (recommended, matches the agreed flow),
   or (b) login stays open and the company only shows in Requests.
2. ~~Is the app live on the internet now?~~ Answered 15/12/2026: the admin panel is live (no clients yet); app and EXE are work in progress.
3. Is `subscription_plan = 'enterprise'` for every approved package OK (recommended)?

## Where the screens are
- React screens with sample data: `artifacts/traclytag/src/pages/pkg-admin.tsx` (`/pkg`, 18 screens) and
  `pkg-client.tsx` (`/pkg-client`, 11 screens); markup per screen in `pages/pkg/admin|client/*.tsx`,
  clicks in `pages/pkg/*-behaviour.ts`, fixes in `pages/pkg/overrides.css`.
- Generated from `design-previews/packages-*-v5.html` by `design-previews/tools/`. Once a screen gets real data,
  edit its React file directly and stop regenerating it.
