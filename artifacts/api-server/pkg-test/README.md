# Packages work: test database + old-flows test

Made in Phase 0 (15/12/2026). Use it after **every** backend phase to prove the old app still works.

## Files
- `make-requests.mjs` (17/12/2026): makes 10–15 sample sign-up requests on a LOCAL backend through the real sign-up API
  (`/auth/register` + `/pkg/my/request`), so they show in Packages → Requests. Backend with `RATE_LIMITS=off`. Refuses a non-localhost API.
  `node artifacts/api-server/pkg-test/make-requests.mjs 12`. Names end in "(demo NN)", logins `demo_req_<run>_NN` / `Demo@1234`.
- `setup-test-db.ts`: fills a TEST database with the normal demo data (supermaster, master, demo_admin,
  demo_manager, demo_op) and 5 sample companies: `[TEST] Starter Co`, `[TEST] Growth Co`, `[TEST] Enterprise Co`,
  `[TEST] Expired Co` (expiry 10 days ago), `[TEST] Legacy Co` (default columns, like old companies).
  Each has an Admin login `test_<key>_admin` / `test123`. Refuses to run if the database name has no "test".
  Only inserts; safe to run again. Phase 2a: also `[TEST] Pending Co` and `[TEST] Rejected Co` (requests),
  sample package / deal / machine / statement / payment / history rows, and `test_starter_op` (Operator).
- `old-flows-test.ts`: calls the running API as all 5 roles. It checks login, wrong password, no-login 401s,
  every list (companies, users, products, batches, locations, marketed by, codes, scans, all reports, system
  config), the old mobile Bearer path (closed by Phase S: those 3 checks must now be 401), and the write flow (add product, add batch, generate codes as Admin and as
  Operator, public scan, check). It saves or compares the HTTP status + answer shape of each check.
- `pkg-read-test.ts` (Phase 2a): 81 checks on the read-only `/api/pkg` routes: who may call them (401 / 403 / 200),
  the data, a company sees only its own data, and no secret (station key hash, deal reason, stop reason) leaks.
- `pkg-write-test.ts` (Phase 3a): 108 checks on the write routes (sign-up with the OLD register route → request →
  approve / reject, Legacy → package, package change with reason and the stale-page lock, renew, stop / start codes,
  company details written to the old `companies` table and seen by the old API, contract, deal, payment, adjustment,
  extras, machines, station keys, templates, billing visibility). Safe to run again on the same test database.
- `pkg-enforce-test.ts` (Phase 4): 42 checks that the old app follows the packages and Legacy companies do not change.
  Run it on a FRESH test database with the API started with `PKG_JOBS=off` (so the hourly check does not run first).
- `pkg-billing-test.ts` (Phase 5): 32 checks with exact amounts over three months (pack / extra / per code, machine,
  AMC, extras, discount, first-deal rule, expiry, final statements, ending-soon and 80% emails once, SKU count by ID).
  Fresh test database, API with `PKG_JOBS=off PKG_EMAILS=off`. `billing-test-helpers.ts` is used by it.
- `pkg-client-api-test.ts` (client screens backend): 22 checks on contract, blocked old modules, pack banners and the
  client statement detail. Fresh test database, API with `PKG_JOBS=off PKG_EMAILS=off`.
- `security-test.ts` (Phase S + second QC + M1 sessions): 93 checks that S1–S5, S7, CORS and the sign-in limit are closed and normal cookie
  sign-in / OTP still work, plus the second QC (passkeys, reset by code, upload, mapping, sign-up always pending,
  password-check limits, headers, profile email, scan / sign-up limits). Test database, API without
  `ALLOW_DB_RESET` and WITHOUT `RATE_LIMITS=off`, with `API_LOG=<server log file>` (the OTP and reset-link checks
  read what the server prints when no mail server is set);
  restart the API before running it again
  (the sign-in limit lives in memory for 15 minutes). Needs the built server (`dist/index.mjs`) for the S4 check.
- `schema-check.sh` (Phase 1): proves the pkg_* tables made by the server at start and the ones made by
  `db push` are the same (columns, types, defaults, constraints, indexes). Usage:
  `bash pkg-test/schema-check.sh <url of database A> <url of database B>` (both names must contain "test").
- `baseline.json`: the result recorded on the UNCHANGED code (107 checks). Do not re-save it after a
  backend change: that would hide a break. Re-save only on old code (e.g. `git stash`).

**Since 16/12/2026 (every sign-in needs the email OTP, "master" removed):** start the API for EVERY suite with
`API_LOG=<server log file>` (stdout + stderr of the server) and run the suites with the same `API_LOG`:
`otp-login.ts` reads the OTP the server prints when no mail server is set. Use test addresses for the Super Master settings, for both `setup-test-db.ts` and the API, e.g.
`SUPERMASTER_EMAILS=sm1@test.invalid,sm2@test.invalid SUPERMASTER_OTP_EMAIL=otp-inbox@test.invalid` (or leave both empty:
the rule is then off and the old demo `supermaster` is seeded). `setup-test-db.ts` gives the first authorized
Super Master the test login `supermaster` / `kp_dk@2026` (test database only). The `master` checks are commented
out; old-flows now shows 18 changed checks, all of them `master` ones (expected).

**Since the second QC (15/12/2026):** start the API with `RATE_LIMITS=off` for every suite except
`security-test.ts` (the sign-up limit, 5 an hour, would stop the suites that sign up several companies).

## Run (Linux / Git Bash; on Windows PowerShell use `pnpm.cmd` and `$env:DATABASE_URL="..."`)
Never point this at the real database.
```
DATABASE_URL=postgresql://USER:PASS@localhost:5432/ariontra_pkg_test pnpm --filter @workspace/db run push
DATABASE_URL=postgresql://USER:PASS@localhost:5432/ariontra_pkg_test pnpm --filter @workspace/api-server exec tsx pkg-test/setup-test-db.ts
# start the API on the test database, port 3100 (PORT=3100), then:
API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/old-flows-test.ts
API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/pkg-read-test.ts
API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/pkg-write-test.ts
# Phase 4 (fresh test database, API started with PKG_JOBS=off):
DATABASE_URL=... API_URL=http://localhost:3100 pnpm --filter @workspace/api-server exec tsx pkg-test/pkg-enforce-test.ts
```
Run the read test BEFORE the write test on a fresh test database (the write test changes the [TEST] companies).
Result: `Old flows: 107 checks, 0 changed.` plus PASS lines for the new `/api/pkg` checks. Exit code 1 = something changed.
Running the API rebuilds `artifacts/api-server/api/`: run `git restore artifacts/api-server/api` afterwards.
