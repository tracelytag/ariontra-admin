# Dashboard v4 hand-off (2026-12-08)

Short note for whoever continues the Dashboard work. Read `CLAUDE.md`, `UI-REDESIGN.md` (Dashboard v4 sections) and `DASHBOARD-README.md` (file list and backend API list) first.

## Scope and rules
- This chat and this branch are for the **Dashboard only** (owner, 2026-12-08). Branch: `dashboard-ui-07-12-2026`. Do not touch other pages or branches, never `main`.
- UI only: same API calls, fields, routes, permissions. Nothing deleted (comment out). No native `<select>`, no dark mode, no browser checks without asking the owner.
- Push only when the owner says "push". Reply in Hinglish.

## What is done (all pushed, last commit `73debae`)
- Dashboard v4 page: `artifacts/traclytag/src/pages/dashboard-v4.tsx` (route `/dashboard` in `App.tsx`; old `pages/dashboard.tsx` kept untouched).
- Styles: `artifacts/traclytag/src/styles/ari-v2.css`, block "Dashboard v4", all scoped to `.ari-pg.v4.dsh`.
- Design preview: `design-previews/dashboard-v4.html`.
- Features: filters (date presets, custom range, product, batch, city, company), auto refresh, Needs attention, Get started checklist, code mapping ring, scan mix, Scan locations table (search, sort, pagination), trends (only if the server sends them), Latest code activity, Platform / Shortcuts. Role and module aware.
- Layout hardening (`73debae`): grids size to the cards a role actually sees (no empty column, no empty card), responsive from about 1024 to 1900+ wide (content max 1560px, centred), tighter spacing on 768px-high screens. Old CSS values are in comments.
- Typecheck passes (needs `tsc -b lib/api-client-react` first on a fresh machine).

## Not done / open
1. **Browser check pending** (about 8 to 12 screenshots): Super Master, Admin, Manager, Operator, plus a user with only 2 to 3 modules, at 1024, 1366, 1920. Look for gaps, empty cards, overflowing filters.
2. **Date filter needs backend `from` / `to`** on `GET /api/reports/dashboard` (other optional fields: `filtersApplied`, `scanInsights`, `scansByCityDetailed`, `trend`, `platform`). Until then scan numbers follow filters in the browser, totals do not. See `design-previews/dashboard-api-contract.html`.
3. Inline `<style>` is not used in v4; if any is found, move it into `ari-v2.css`.
4. Old `pages/dashboard.tsx` still has `dark:` classes. It is not used; leave it until the owner decides to clean up.
5. India map file switch (`india-soi.geojson`) is deferred (`UI-REDESIGN.md` notes).

## How to run (owner's Windows machine, PowerShell, use `pnpm.cmd`)
```
cd C:\ariontra-admin
git restore artifacts/api-server/api
git checkout dashboard-ui-07-12-2026
git pull origin dashboard-ui-07-12-2026
pnpm.cmd --filter @workspace/api-server run dev        # terminal 1, port 3000
pnpm.cmd --filter @workspace/traclytag run dev         # terminal 2, http://localhost:5173/dashboard
```
Logins: `supermaster` / `kp_dk@2026`, `demo_admin` / `admin123`, `demo_manager` / `manager123`, `demo_op` / `op123` (OTP is printed in the backend terminal). Never commit `.env` or the files in `artifacts/api-server/api/`.

## Before every commit
Review changed lines yourself (same API calls, routes, permissions, 1366x768 fit), run `pnpm.cmd --filter @workspace/traclytag run typecheck`, update `UI-REDESIGN.md` (section + change log), one topic per commit.
