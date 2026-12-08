# ARIONTRA Dashboard: frontend and backend API list

Branch: `dashboard-ui-07-12-2026` (this branch only).
The branch `ui-upgrade-07-12-2026` has just a "Coming soon" page on `/dashboard`. The real dashboard lives here until the backend work below is done.

The frontend is finished and works today with the two endpoints that already exist. Everything that needs new backend data is **optional in the UI**: when the field is missing, that part is hidden or falls back. Nothing is faked.

## 1. Frontend (what was built)

| Item | Where |
|---|---|
| Page | `artifacts/traclytag/src/pages/dashboard-v4.tsx` (replaces the old `pages/dashboard.tsx` on the `/dashboard` route; the old file is untouched) |
| Route swap | `artifacts/traclytag/src/App.tsx` (`/dashboard` now loads `dashboard-v4`) |
| Layout flag | `components/layout/AppLayout.tsx` (`/dashboard` added to `isV2Page`) |
| Styles | `styles/ari-v2.css`, block "Dashboard v4", every rule starts with `.ari-pg.v4.dsh` so no other page changes |
| Design preview | `design-previews/dashboard-v4.html` |

What the page shows, per role and module (a section is shown only if the user has the module):

| Section | Needs module | Data |
|---|---|---|
| Hero with greeting, "Updated hh:mm:ss", Auto refresh, Refresh | dashboard | summary |
| KPI cards: Companies (masters), Products, Batches, Codes generated, Customer scans | companies / products / batches / generate_codes / customer_scan | summary |
| Filters: date range with presets and custom dates, Product, Batch, City, Company (masters) | products / batches / none / masters | see section 3 |
| Needs attention: 6+ scans, 2 to 5 scans, multi-city codes, expired batches, batches expiring in 30 days, SMTP not set up (Super Master) | customer_scan / batches / super master | scans + batches + smtp-status |
| Code mapping ring (mapped / not mapped) | generate_codes, mapping_code or batches | summary |
| How scanned codes look (once / 2 to 5 / 6+, multi-city count) | customer_scan | scans or `scanInsights` |
| Scan locations table: search, sort, pagination (built for 100+ cities), repeated and suspicious per city | customer_scan | scans or `scansByCityDetailed` |
| Trend cards (scans per day, codes per day) | customer_scan / generate_codes | only if `trend` is sent |
| Latest code activity (honours the Settings switch "Show recent serialization on the dashboard") | generate_codes / batches / master | summary `recentCodes` |
| Platform card (Companies, Users, Locations, optional 3 extra numbers) | Master and Super Master | summary + `platform` |
| Shortcuts (Add product, Add batch, Generate codes, Customer scan, Reports, Add user) | per module | none |
| Get started checklist | non-master, only while no code exists | summary |

Auto refresh: Off (default), 5 s, 30 s, 5 min, 15 min, 30 min, 1 hour. It is remembered in this browser (`localStorage: traclytag_dashboard_refresh`). It pauses while the tab is in the background. The page tells the user that fast refresh loads the server.

Not built on purpose: the India map (needs an official boundary file, see 4.5) and the "codes by packaging level" card (the old L1/L2 split had no reliable data).

## 2. APIs the page calls today (already exist, no change needed to run)

| # | Method and path | Module needed | Used for |
|---|---|---|---|
| 1 | `GET /api/auth/me` | any | role, company, enabled modules |
| 2 | `GET /api/reports/dashboard` | dashboard | totals, `customerScansByCity`, `recentCodes` |
| 3 | `GET /api/codes/scans` | customer_scan | every scanned code with its scan events; the page counts repeated (count 2 to 5), suspicious (count 6+) and multi-city codes per city in the browser. A 403 hides the scan sections. |
| 4 | `GET /api/products` | products | Product filter |
| 5 | `GET /api/batches` | batches | Batch filter, expired / expiring batches |
| 6 | `GET /api/companies` | masters | Company filter |
| 7 | `GET /api/system/smtp-status` | Super Master | "Email not set up" alert |

## 3. What the backend must add (the list for the backend team)

### 3.1 Query parameters on `GET /api/reports/dashboard`

All optional. The frontend already sends them when a filter is set.

| Param | Format | Meaning |
|---|---|---|
| `from` | `YYYY-MM-DD` | scans and codes from this date (inclusive) |
| `to` | `YYYY-MM-DD` | up to this date (inclusive) |
| `productId` | number | only this product |
| `batchId` | number | only this batch |
| `city` | text | only scans from this city (case-insensitive) |
| `companyId` | number | masters only; for any other role ignore it and use the user's own company |

Rules: apply the same company scoping as today (`companyScope`). Date filter applies to the scan date for scan numbers and to `created_at` for code numbers. Totals of products and batches ignore the date filter.

### 3.2 New fields in the response (all optional for the UI)

```json
{
  "filtersApplied": true,
  "scanInsights": {
    "codesScanned": 390,
    "repeatedCodes": 86,
    "suspiciousCodes": 43,
    "multiCityCodes": 15
  },
  "scansByCityDetailed": [
    { "city": "Mumbai", "state": "Maharashtra", "scans": 73, "codesScanned": 41, "repeatedCodes": 9, "suspiciousCodes": 5 }
  ],
  "trend": [
    { "date": "2026-12-01", "scans": 120, "generated": 5000, "mapped": 4200 }
  ],
  "platform": { "newCompanies30d": 3, "inactiveCompanies": 1, "companiesWithoutCodes": 2 }
}
```

| Field | Rule |
|---|---|
| `filtersApplied` | `true` when the server used the params above. If it is missing and a filter is set, the page shows a note that the top totals are not filtered. |
| `scanInsights` | Same thresholds as `/codes/scans`: repeated = scanned 2 to 5 times, suspicious = 6 or more, multi-city = scans of one code from more than one distinct city. Counts distinct codes, not scans. |
| `scansByCityDetailed` | One row per city, all cities (no top-N limit, the table paginates). `repeatedCodes` and `suspiciousCodes` = distinct codes with that status that have at least one scan from this city. Sort by `scans` descending. |
| `trend` | One row per day inside the filter range (last 30 days when no range). Keys `scans`, `generated`, `mapped` are each optional; the page draws a card only for a key that exists. |
| `platform` | Master and Super Master only. `inactiveCompanies` = companies with no user signed in or no code for 30 days (backend to define and tell the frontend). |

When `scanInsights` and `scansByCityDetailed` are sent the page uses them and no longer needs `/api/codes/scans`. That removes the heavy browser calculation, so **this is the most valuable item**.

### 3.3 Fixes needed so the numbers are right

1. **City quality**: `customer_scans.city` is guessed today. Store the city and state the customer actually scanned from (from the browser location or IP lookup) and keep one spelling per city, otherwise "Bengaluru" and "Bangalore" count as two cities.
2. **Real scan date**: the scans endpoint returns text dates like `15 Jun 2024`. Return an ISO timestamp (`scannedAt`) so date filters are exact.
3. **Indexes**: `customer_scans(code_id)`, `customer_scans(city)`, `customer_scans(created_at)`, `codes(product_id, batch_id)`.
4. **Load**: auto refresh can call the summary every 5 seconds from many open tabs. Cache the response for a few seconds per user and filter set, or return 429 on abuse. The frontend never refreshes faster than 5 seconds.
5. **Permissions**: keep `requireModule("dashboard")` on the summary. The page hides sections for users without `customer_scan`, `batches` or `products`; the API must still enforce it.

### 3.4 Optional later

Map by state (India map): needs `state` on each city row (3.2) **and** an official, correct India boundary file (with Jammu and Kashmir and Ladakh as per the Survey of India). Do not use a random open-source map. Until then the page shows the table only.

## 4. How the page behaves when data is missing

| Missing | What the user sees |
|---|---|
| `scanInsights` / `scansByCityDetailed` | numbers counted in the browser from `/api/codes/scans` |
| `/api/codes/scans` returns 403 | scan sections hidden; cities still listed with scans only (from `customerScansByCity`) |
| `filtersApplied` | grey note: top totals are not filtered |
| `trend` | no trend cards |
| `platform` | Platform card shows only Companies, Users, Locations |
| No data at all | clear empty states ("No customer scans yet", "No codes generated yet") and the Get started checklist for a new company |

## 5. Test with the real backend

1. Sign in as `supermaster`, `master`, `demo_admin`, `demo_manager`, `demo_op` and open `/dashboard`.
2. Super Master: Companies card, Platform card, SMTP alert (if SMTP is not set up).
3. Admin: all cards for the modules ticked in Users. Manager with fewer modules: only matching cards.
4. Change each filter. Check the scan numbers change. Without 3.1 the top totals stay unfiltered and the grey note appears.
5. Scan the same code 2 times and 6 times from two cities: the "Needs attention" counts and the city table move.
6. Turn Auto refresh to 5 seconds, watch "Updated hh:mm:ss"; switch to another browser tab: it must pause.
7. New company with no data: Get started checklist and empty states.
8. 1366×768: nothing overlaps; the page scrolls inside the white sheet.

## 6. How to bring this to the main UI branch

When the backend is ready: merge `dashboard-ui-07-12-2026` into `ui-upgrade-07-12-2026` and delete the "Coming soon" route swap in `App.tsx`. Frontend and api-server must be deployed together.
