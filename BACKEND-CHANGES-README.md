# ARIONTRA admin: backend changes needed (everything except the Dashboard)

Date: **8 December 2026**. Branch: `ui-upgrade-07-12-2026`. Checked against the code on this date.

The UI redesign is look-only, so none of the items below is done by the frontend. They are things the backend, database, printer / EXE or infrastructure team has to change or decide.
The Dashboard has its own list in `DASHBOARD-README.md` on branch `dashboard-ui-07-12-2026`; it is not repeated here.

Priority: **P1** before going live, **P2** soon, **P3** later or needs a decision.
The same items with extra context are in `design-previews/backend-team-list.html` (PDF: `design-previews/ARIONTRA-backend-team-list.pdf`). The owner's per-screen notes are in `UI-REDESIGN.md` section 4.

## How to keep this file up to date
- When a screen needs a new backend change, add a row here with the date.
- When the backend team finishes an item, change its row to "Done" and write the date.

## Already in this branch (deploy note)

The redesign branch already contains backend changes the owner approved on 28 Nov. Deploy the frontend and the api-server from the same branch, never the frontend alone.

- `routes/auth.ts`: the person who registers becomes Admin (was Manager).
- `routes/companies.ts`: add company is Master and Super Master only; delete company is Super Master only.
- `routes/users.ts`: all /users routes return 403 for Manager and Operator (except own profile and impersonation); non-masters cannot change the company of a user.

## A. Security (fix before going live)

These are risks, not UI issues.

| # | Item | What is wrong today | What is needed | Priority |
|---|---|---|---|---|
| 1 | Anyone can become Super Master | middlewares/loadUser.ts accepts Authorization: Bearer &lt;anything&gt;. A token containing 'supermaster' logs in as Super Master, 'master' as Master, 'admin' as demo_admin, anything else as demo_op. No password. The mobile app uses this. | Real per-device API tokens (the companies.api_key column already exists). Until then, allow this only when an explicit dev env flag is set. | P1 |
| 2 | Session cookie secret has a default | If SESSION_SECRET is not set it falls back to 'dev-insecure-secret' (lib/session.ts, app.ts). The cookie is only the signed user id, so anyone can forge a login as any user. | Set SESSION_SECRET in production and refuse to start without it. | P1 |
| 3 | System info leaks secrets | GET /api/system/info returns all environment variables (DB URL, SESSION_SECRET, SMTP_PASS). The UI only hides them on screen. | Return a safe list only (Node version, uptime, memory, a few non-secret keys). | P1 |
| 4 | Simulated OTP shown to everyone | The sign-in OTP is shown in a toast ('OTP sent! (Simulated: ...)'). | Remove it before live. | P1 |
| 5 | Company API key is never checked | Sending it as Authorization: Bearer logs the call in as demo_op. | Use it properly (for example X-Api-Key on partner endpoints) or hide the API key tab. | P2 |
| 6 | Sign-up has no verification | Anyone can create a company and an Admin, with no email check or approval. | Owner to choose: (a) email OTP before the company is active, or (b) ARIONTRA approval (for example a GSTIN check) while the company is 'Pending'. | P2 |
| 7 | Email OTP can be skipped | The OTP only runs when an email is typed (owner accepted 'email optional'). | If OTP must protect every scan, add another factor (for example mobile OTP). | P3 |

## B. Roles and access (from the roles guide)

The UI already follows what the API does today; these are the gaps.

| # | Item | What is wrong today | What is needed | Priority |
|---|---|---|---|---|
| 1 | Plan limits are not enforced | The sidebar plan lock never shows (a ticked module counts as allowed) and the API checks modules, not plans, so a Free company can call code generation directly. | Add an endpoint-to-plan list, then check the plan on the server. Careful: some pages share APIs (for example Mapping code, a Standard page, calls /reports/product under the Enterprise 'reports' module). | P2 |
| 2 | Manager and Operator are identical | Both are blocked from Users and Companies and everything else is by tick. The role is only a label. | Owner to decide what should differ, then add a role rule on the server. | P2 |
| 3 | Admin can tick modules for himself | An Admin can tick any module for every user of the company, himself included, so ARIONTRA cannot limit a company with ticks. Admins should also only tick modules their plan includes. | Server rule: an Admin cannot change his own modules, and can only give modules his plan includes. | P2 |
| 4 | Marketed by has no module check | /marketed-by has no requireModule. | Add requireModule('companies'). | P2 |
| 5 | Settings access | The page and its saves are Super Master only, but the role plan says Master gets Settings and Admin gets 'own company settings'. Per-company settings do not exist. | Backend decision. The UI keeps Super Master only for now. | P3 |
| 6 | Login-page switches are per browser | 'Show developer and demo options' and 'Show Microsoft / GitHub sign-in' are saved only in the browser of the Super Master (localStorage), so other visitors still see Demo Credentials. | Move both to /api/system-config so they apply to everyone. | P1 |
| 7 | Settings save errors are swallowed | The Settings saves use catch {}, so a failed save looks like it worked. | Return an error so the UI can show it. | P3 |
| 8 | Better user invites | The Admin types the passwords of other users. | Admin enters name, email and role; the user gets an email link to set their own password (the reset-password flow exists). | P3 |

## C. Data that is entered but not saved or not shown

Owner rule: everything entered in the admin must be stored and shown on the customer verify page (except packing ratio, shipper and pallet).

| # | Item | What is wrong today | What is needed | Priority |
|---|---|---|---|---|
| 1 | Product fields never saved | Antidote statement and Leaflet PDF are lost on save. Shipper and Pallet request quantities live only in page state. | Add columns to products and to POST/PUT /api/products and the OpenAPI spec, or hide them. | P1 |
| 2 | Verify API misses fields | GET /api/codes/public/:serial does not send skuId, unit, weightValue and weightUnit, hsnCode, cautionLogoUrl, labelPdfUrl. The product logo is a hard-coded SQL null. The company website is not sent. Companies have no logo field. | Add them to the select, return productsTable.productLogoUrl and companiesTable.companyUrl, and add companies.logoUrl if a company logo is wanted. | P1 |
| 3 | Product edit locks | Only SAP Description, Caution Logo, packing ratio, Product Logo and Label PDF may be edited. PUT /api/products/:id still accepts every field. | Reject changes to the locked fields. Allow the packing ratio only while no codes exist, or store the ratio per batch. | P1 |
| 4 | Register form fields not stored | Full name, GST number and company address are collected but not stored (the website is saved in 'address'). | Add fullName, gstNumber, companyAddress to RegisterBody (OpenAPI), the route and the DB. | P2 |
| 5 | Locations fields not stored | Contact person, email, country, ZIP and licence number have no DB columns (hidden in the UI). | Add the columns or keep them hidden. Also decide whether to store the location pincode. | P3 |
| 6 | Batch facility location not saved | The 'Facility location' field is shown but is not in the create payload. | Add it to POST /api/batches and the DB, or hide it. | P3 |
| 7 | Customer email not stored | logCustomerScan ignores the email that is sent. | Store it, or stop asking for it. | P3 |
| 8 | Packaging field meaning mismatch | The API and DB describe l1Size as 'units per 1st level inner pack' and shipperSize as '2nd level packs per shipper', and there is an l2Size the form never shows. The form uses l1Size as QR codes per shipper and shipperSize as shippers per pallet. | Align the schema descriptions or the form. | P3 |

## D. Customer scans and data quality

| # | Item | What is wrong today | What is needed | Priority |
|---|---|---|---|---|
| 1 | Customer city is guessed wrongly | getCityFromZip() knows 7 cities and 7 pincode prefixes. Any other pincode is saved as 'Singapore'. Unknown text gets a random city. Every stored city is unreliable (Customer Scan page, Dashboard map). | Accept city and pincode as separate fields and store them as sent, or use a real pincode lookup. Old rows cannot be fixed. | P1 |
| 2 | Unknown codes land under another company | A scan of an unknown code inserts a placeholder code under the first product in the database, whatever its company. | Store these in their own table (unknown_code_scans) and tie them to a company by the domain the page was opened on. | P1 |
| 3 | Scan date is text | customer_scans.scan_date is text ('15 Jun 2024'), so date filters run in the browser. | Filter and group on created_at. Add indexes: codes(created_at), codes(mapped_at), customer_scans(created_at), customer_scans(code_id). | P2 |
| 4 | Scans API returns too little, and everything at once | /api/codes/scans sends only the last 6 characters of the QR, does not return the pincode (stored as zipCode), and returns every scan of the company in one response. | Return the full serial and the pincode if needed, and add server paging. | P2 |
| 5 | Every verify call counts as a scan | Each call to GET /api/codes/public/:serial writes a scan. A customer who taps 'Try again' after a network error turns a genuine pack into 'Repeated'. | Count once per code and mobile number within a short window. | P2 |
| 6 | Support widget saves scans | Every widget check is saved as a customer scan ('WidgetScan', 9999999999). | Add a widget flag or a lookup-only endpoint. | P3 |

## E. Codes, batches and generation limits

| # | Item | What is wrong today | What is needed | Priority |
|---|---|---|---|---|
| 1 | Expired batches are not blocked | POST /api/codes and POST /api/codes/:id/map never check the batch expiry. POST /api/batches does not check that expiry is after the manufacturing date. | Reject code generation and mapping when expiryDate < today, and validate expiryDate >= mfgDate. | P1 |
| 2 | Generation limit is 5,000 per request | The OpenAPI spec says quantity.maximum: 5000. The owner wants 1,00,000 per request. One insert of 1,00,000 rows exceeds the PostgreSQL limit of 65,535 bind parameters. | Raise the max in the spec (regenerate the clients) and insert in chunks (for example 5,000 rows each). | P1 |
| 3 | Large runs are heavy | The CSV download and the View codes popup load up to 1,00,000 and 5,000 rows at once; the mapping status popup loads all codes of a batch (limit=1000000). | Stream or page on the server. | P3 |
| 4 | Product delete cascades | DELETE /api/products/:id deletes all batches and codes (onDelete: cascade). The UI has no delete button. | Block deletion of products that have codes. | P2 |
| 5 | Marketed by data | Products store the marketed by name as text. Delete does not warn when products use it. Duplicate names are allowed. | Store marketed_by_id, warn or block on delete, and reject a duplicate name in the same company. | P3 |

## F. Code format, printing and shipper / pallet (needs EXE and printer team)

Owner walkthrough of 28 Nov. Nothing here was changed by the redesign.

| # | Item | What is wrong today | What is needed | Priority |
|---|---|---|---|---|
| 1 | Separator is text, not FNC1 | The GS1 string uses the 4-character text '&lt;GS&gt;' instead of ASCII 29. If the printer template does not convert it, every printed GS1 code is a non-GS1 DataMatrix and a GS1 scanner rejects it. | First check: scan one printed pack with a GS1 scanner app; it must report ]d2 with FNC1. Then use real GS (ASCII 29) or an agreed printer token. | P1 |
| 2 | Verify URL and GS1 data never together | URL mode ON gives a plain DataMatrix with a URL (not GS1). OFF gives GS1 data (a phone camera opens nothing). It is one system-wide switch. | Choose the format per product: GS1 products get a GS1 Digital Link URL (/01/&lt;GTIN&gt;/21/&lt;serial&gt;?10=&lt;batch&gt;&17=&lt;YYMMDD&gt;); non-GS1 products get a plain DataMatrix with the verify URL. The verify page must accept both URL forms. | P1 |
| 3 | No-GTIN codes look like GS1 but are not | GS1 needs AI (21) serial together with AI (01) GTIN. | Use the plain verify-URL format for non-GS1 products. | P2 |
| 4 | The download is not the printer file | The CSV has no Batch No, MFG, Exp Date, MRP or URL columns. | A printer export in the exact column layout the TIJ template uses. Confirm which file really goes to the printer today. | P2 |
| 5 | SSCC numbers can repeat | The 9-digit reference is random. A repeat makes the insert fail because raw_string is unique. | Issue SSCCs from a per-company counter. | P1 |
| 6 | No aggregation data | There is no table linking pack, shipper and pallet, so 'which packs are in shipper X', 'Shipper No. 12 of 40' and the Summary report cannot be built. | Add an aggregation table (parent_code_id, child_code_id, level, station, created_at), on-demand shipper SSCC from the EXE, partial last shipper, label reprint, unpack. Copy the packing ratio onto the batch when its first codes are generated. | P2 |
| 7 | GS1 company prefix | companies.companyPrefix is needed for SSCC. | Fill it for every GS1 client (admin data). | P2 |
| 8 | Custom company domains | Each client domain needs DNS and SSL pointing to the app, and companies.companyUrl filled, otherwise the QR link falls back to the ARIONTRA domain. | Infrastructure task. | P2 |

## G. Reports v2 (approved direction)

New APIs, all company-scoped and taking from, to, productId. They depend on D1, D2, D3 and F6 being done first.

| # | Item | What is wrong today | What is needed | Priority |
|---|---|---|---|---|
| 1 | Brand protection | Where are copies of my product? | GET /api/reports/brand-protection | P3 |
| 2 | Batch trace | The full story of one batch, as a one-page PDF. | GET /api/reports/batch-trace/:batchId | P3 |
| 3 | Production summary | Generated and mapped per day, week or month, with the previous period. | GET /api/reports/production?groupBy=day/week/month | P3 |
| 4 | Audit log | Who mapped what, when and where. | Extend GET /api/reports/marked-by with from, to, userId, locationId, productId, page, pageSize and return { rows, total }. | P3 |
| 5 | Market reach | Where customers scan the product. | GET /api/reports/market (by state, city, month). | P3 |

## H. Questions for the product / dev team

- Does the passkeys table have any rows? If yes, real users sign in with passkeys and "Sign In with Passkey" must stay reachable.
- Does any app or device outside this repo (the mobile app, scanners, terminals) use the device-code login (/api/auth/device/* and /activate)? If yes, /activate must stay.
- Which file actually goes to the printer today (see F4)?
- Dashboard: the map uses india_states.json (GADM data), which cuts off Jammu & Kashmir and Ladakh. Replace it with an official Survey of India boundary file (for example india-soi.geojson from datameet/maps). This is a legal and reputational risk in India. The Dashboard date filter also needs backend from and to.

## Change log of this file
| Date | Change |
|---|---|
| 2026-12-08 | First version: items A to H, from the redesign review and the roles guide. |
