# ARIONTRA Admin Panel: UI Redesign Log

This file is the single place to see what the UI redesign has changed, what is still pending, and what other teams need to decide or do. **Update it with every push to `ui-redesign`.**

- **Branch:** `ui-upgrade-07-12-2026` (Design System v3, from 2026-12-07; owner). `ui-redesign` holds the earlier v2 work (up to `eecc548`). `main` is the untouched baseline. Nothing is merged or deployed.
- **Scope (project rule):** UI/UX only. No backend, API, database or business-logic changes, no new modules, no removal of functionality. Any exception is listed under "Scope exceptions" below with the owner's approval.
- **Frontend:** `artifacts/traclytag` (React 19, Vite, Tailwind v4, shadcn/Radix).
- **Locked design reference:** https://claude.ai/artifact/WK4VEPRt2yF2z2L6BtW651

---

## 1. Status by screen

| Screen | Design | Approved | In code (branch) | Tested locally |
|---|---|---|---|---|
| Login: Sign In | ✅ | ✅ | ✅ `defe463` | ⏳ not yet |
| Login: Company Registration | ✅ | ✅ | ✅ `defe463` | ⏳ not yet |
| Login: OTP / Security Code | ✅ [preview](https://claude.ai/artifact/X1S1SgusepUgw5Gg3aq24R) | ✅ | ✅ `aa67c62` | ⏳ not yet |
| Forgot Password popup + Reset Password page | ✅ [preview](https://claude.ai/artifact/9uzdSL9XgrwvKKf5pnYDvC) | ✅ | ✅ `3ecc898` | ⏳ not yet |
| Passkey popup + Device Code drawer | ✅ [preview](https://claude.ai/artifact/EfVQPnBmwbhhK6kzpqf1CX) | ⏸ on hold (to be hidden, see §5) | ❌ | – |
| Activate Device page (`/activate`) | ✅ [preview](https://claude.ai/artifact/LuzUEgzew8G5gTjrjLX5B2) | ⏸ on hold (purpose to confirm, see §5) | ❌ | – |
| App Shell: Sidebar | ✅ [preview](https://claude.ai/artifact/AMKgjHVEGWnZwy6wTXHbLy) | ✅ | ✅ `f62f1af` → replaced by frame v2 | ⏳ not yet |
| **App frame v2** (light sidebar + workspace + user block, floating white sheet, top header removed on desktop) | ✅ [preview](https://claude.ai/artifact/JquT3c46TdQAtCZXPF7PHw) | ✅ | ✅ `a493ae2` | ⏳ not yet |
| **Products list** | ✅ [preview](https://claude.ai/artifact/JquT3c46TdQAtCZXPF7PHw) | ✅ | ✅ `77a4be6` | ⏳ not yet |
| **Design System v3: shell + Products list** (centred 1360px container, sidebar groups, KPI cards, v3 table) | ✅ `design-previews/products-shell-v3.html` (1440 + 2560) | ✅ owner, 2026-12-07 (KPI cards, sidebar groups, eyebrow, subtitle, sentence-case sidebar, real category names) | ✅ `afbad49` | ⏳ not yet (typecheck only; browser check batched at the end, owner) |
| **Design v4 "premium": shared styles + Products list** (light hero, icon KPI cards, roomier table, 1024–2560 sizes) | ✅ `design-previews/products-premium-v4.html` (light hero + screen switcher) | ✅ owner, 2026-12-07 (navy hero rejected → light; category stays a dropdown) | ✅ `b1fbb51` | ⏳ not yet (typecheck only) |
| **Add / Edit Product** | ✅ [preview](https://claude.ai/artifact/JJ6EEGJWoMUh791RJ5PAXp); v3 look from `design-previews/products-shell-v3.html` | ✅ (v3: owner working mode, 2026-12-07, no per-page preview) | ✅ `a2649d7` → v3 `1e61c0e` | ⏳ not yet (typecheck only; browser check batched at the end) |
| **Batches list** | ✅ [preview](https://claude.ai/artifact/8pwUrs1YrV1kAoV9nZUuYR); v3 look | ✅ (v3: owner working mode, 2026-12-07) | ✅ `c993ada` → v3 `99babe6` | ⏳ not yet (typecheck only) |
| **Add Batch** (no edit: batches are never edited) | ✅ (same preview); v3 look | ✅ (v3: owner working mode, 2026-12-07) | ✅ `f05ae86` → v3 `99babe6` | ⏳ not yet (typecheck only) |
| **Generate Codes list + View codes popup** | ✅ [preview](https://claude.ai/artifact/7h3xPTM28GMSgT71jKTtxz); v3 look | ✅ (v3: owner working mode, 2026-12-07) | ✅ `7089d69` → v3 `2967bdb` | ⏳ not yet (typecheck only) |
| **Generate Codes form** | ✅ (same preview); v3 look | ✅ (v3: owner working mode, 2026-12-07) | ✅ `ec86f64` → v3 `2967bdb` | ⏳ not yet (typecheck only) |
| **Mapping Code** (monitoring only) | ✅ [preview](https://claude.ai/artifact/GYHiQYUZqayCTZDRqp7YNf); v3 look | ✅ (browser-checked preview; v3: owner working mode, 2026-12-07) | ✅ `153d495` → v3 `8367f2e` | ⏳ not yet (typecheck only) |
| **Customer Scan Log** | ✅ [preview](https://claude.ai/artifact/513mM1T9gAaA9tgfD2fz4p) | ✅ (browser-checked preview) | ✅ `c6aeff9` → v4 `113a2fc` + v4 history drawer (2026-12-09) | ⏳ page: typecheck only; drawer: mock-data screenshots at 1366×768 (4 and 12 scans) |
| **Customer Verify page** (public, mobile only, `/code/:serial`, white-label, English/हिंदी) | ✅ [preview](https://claude.ai/artifact/1DsCe98TGe2avxc73dWopw) + PDF | ✅ | ✅ `e8cfbfa` | ✅ mobile QC 14/12/2026 (Playwright, 320–430, mock API; real phone still to do) |
| **Production Summary** (shipper only) | ✅ [preview](https://claude.ai/artifact/L1jqh75gbSgdfghjsFbqZ9) | ✅ design approved; **code waits for aggregation data** (§4) | ❌ | – |
| **Reports** (3 real reports in one page; fake page and fake header hidden) | ✅ [preview](https://claude.ai/artifact/7if49C47pJivEYpU2BJoxQ) | ✅ (option A) | ✅ `b694319` → v4 `1d4825b` | ⏳ not yet (v4: typecheck only) |
| **Companies** (list + Add / Edit / "My company" for Admin, DNS popup) | ✅ [preview](https://claude.ai/artifact/PeSN34T4tPWSyHsDAfTHd4) + `design-previews/companies-v2.html` | ✅ design approved | ✅ v4 `e28dfa6` | ⏳ mock-data screenshots only |
| **Marketed By** (list + Add / Edit popup) | ✅ [preview](https://claude.ai/artifact/5dasYrdzVqkVZeuCXPqxVq) + `design-previews/marketed-by-v2.html` | ✅ self-reviewed in a headless browser (owner asked); v4 owner working mode 2026-12-08 | ✅ v4 (this commit) | ⏳ not yet (typecheck + mock-data screenshots as Super Master and Admin) |
| **Users ✅ v4 `2b277ee`, Locations ✅ v4 `f9719ad`, Support ✅ v4 `46629f5` (mock-data screenshots only).** Settings, System done. (one preview) | ✅ [preview](https://claude.ai/artifact/4hPN437in8pbWK9XzgcDSc) + `design-previews/admin-pages-v2.html` | ⏳ owner review; self-reviewed in headless Chrome; code not started | ❌ | – |
| **Profile** (`/profile`) | ✅ same preview + `design-previews/admin-pages-v2.html` | ✅ (owner: "code it as per the preview") | ✅ `20e00cb` → `.f3` `44edbeb` | ⏳ not yet (headless screenshot with mock data only) |
| **Settings** (`/settings`) | ✅ same preview + `design-previews/admin-pages-v2.html` | ✅ (owner, 2026-11-29: code it as per the preview; save errors and Super-Master-only access stay as they are) | ✅ `ded4fde` → `.f3` `c103c0b` | ⏳ not yet (typecheck only) |
| **Reports v2** (meaningful reports, new functionality) | – | ✅ owner approved the direction; plan in §4 | ❌ | – |
| "Feature Locked" popup | ✅ (shell preview) | ⏸ not yet decided | ❌ | – |
| Dashboard | ✅ v5: `design-previews/dashboard-v5.html` | ✅ owner, 2026-12-09 ("Approve, code banao") | ✅ v5 on branch `dashboard-ui-07-12-2026` (see "Dashboard v5") | ⏳ not yet (typecheck + production build only). Map moved to Mappls on 2026-12-10 (India boundary, §4); map browser-checked with the key at 1024×768 |
| App Shell: Impersonation banner | ✅ (same preview) | ⏸ **on hold** (owner) | ❌ | – |
| Dashboard and all inner screens | – | – | – | – |

---

## 2. What is in the code so far

### Commit `defe463`: Login & Company Registration redesign
Files:
- `src/pages/login.tsx`: new split-card layout, field order, new fields, validation.
- `src/pages/login-redesign.css` (new): all styles, scoped to `.ari-login` so no other page is affected.
- `src/components/auth/authIllustrations.ts` (new): the two animated SVG illustrations (decorative).
- `public/ariontra-logo.png`, `public/ariontra-symbol.png` (new): the official ARIONTRA logo files.

Visual changes:
- **Layout:** a white split card on a warm background, with the ARIONTRA logo and `#056b69` primary buttons.
- **Fields:** labels sit above the inputs; each input has a leading icon; placeholders are 12px; errors show a red "!".
- **Illustrations:**
  - Sign In: an isometric conveyor and scanner, animated.
  - Registration: a hub-and-spoke network.
  - The two crossfade when the user switches between Sign In and Registration.
- **Headings:** the "Terminal Access" heading and the Sign In subtitle were removed; the "Company Registration" heading was added.
- **Forgot Password link:** moved beside the Password label.
- **Login page only:** the dark-mode toggle was removed. Theme switching inside the app is unchanged.

Behaviour kept as before: password login, OTP, passkey, device flow, forgot password, and the dev/demo options (hidden by default).

### Commit `65651d4`: text fixes
- "AES-255" → "AES-256" in the login footer.
- Email placeholder `admin@tracelytag.com` → `admin@ariontra.com`.

### Commit `aa67c62`: OTP / Security Code view
- `login.tsx`: the `otpRequired` view restyled: info panel with lock badge, six 54×58 digit boxes, expiry timer, Resend Code, "Verify & Authenticate" and Cancel buttons.
- New right-panel illustration (`OTP_SCENE_SVG`): a verification variant of the sign-in scene. Its digit cells and countdown follow the real timer and the typed code. This is decorative only, driven by a small `useEffect` in `login.tsx`.
- Unchanged: handlers, OTP API call, resend, cancel and redirect.

### Commit `3ecc898`: Forgot Password popup + Reset Password page
- **Popup** (`login.tsx`): light ARIONTRA dialog with a 2-step progress bar, styled fields and alerts. It still closes only with X or Cancel, as before.
- **Reset page** (`reset-password.tsx`): the same split card as the login, with a "Back to Sign In" pill, a checklist of rules and a success state. It has a new illustration (`RESET_SCENE_SVG`) and reuses `login-redesign.css`.
- Unchanged: all texts, validation, the API calls (`/api/auth/forgot-password`, `/api/auth/reset-password`), the `?token` / `?code` URL handling and the redirects.
- Kept as-is (rename needs approval): "TracelyTag Security Protocol", "TracelyTag terminal", "TracelyTag Industrial Security Panel…".

### Commit `f62f1af`: Desktop sidebar (App Shell)
- `components/layout/AppLayout.tsx`: the desktop `<aside>` restyled.
  - White sidebar with the ARIONTRA logo; the symbol replaces it when collapsed.
  - Soft teal active item, a divider between the two menu groups.
  - Locked items show an amber lock, or an amber dot when collapsed.
- `components/layout/sidebar-redesign.css` (new): scoped styles.
- `public/ariontra-logo.png` and `ariontra-symbol.png` are reused from the login.
- Icons were checked one by one against the code: all 16 menu icons are the same lucide icons as before.
- Unchanged:
  - items, order and icons;
  - role, module and plan filtering;
  - the locked item opening the upgrade popup;
  - the collapse state (`traclytag_sidebar_collapsed`);
  - native `title` tooltips when collapsed.
- **Not changed (on purpose):**
  - the header;
  - the impersonation banner (on hold);
  - the "Feature Locked" popup;
  - the mobile `Sheet` menu (the admin panel is desktop only).
- Dark mode: resolved, it was removed in the next commit.

### Commit `94d32dd`: Dark mode removed (owner decision)
- The owner decided the admin panel has **no dark mode anywhere**.
- Removed the theme toggle from the app header and from the Activate Device page, and deleted `ThemeToggle.tsx`.
- Toasts are always light now.
- Finding: the app never had a `ThemeProvider`, so the toggle did not actually work. The leftover `.dark` CSS and `dark:` classes can no longer be activated. They can be cleaned up page by page during the redesign.

### Commit `a493ae2`: App frame v2 (AppLayout)
- New shared stylesheet `src/styles/ari-v2.css`. Two scopes so old pages are not touched: `.ari-v2` = the app frame (AppLayout root), `.ari-pg` = the root of a page that is already redesigned.
- Desktop sidebar restyled: light sidebar on a cool grey background, active item = white pill with teal bar. **Same items, order, icons, role/module/plan rules, locked items + "Feature Locked" popup, collapse (and its localStorage key).**
- Collapse button moved from the old top header into the sidebar (next to the logo); in collapsed mode the symbol expands it again.
- **Workspace block** in the sidebar shows what the old header showed ("Company: …" / "Global Admin").
- **User block** at the bottom of the sidebar: username + role badge (link to `/profile`, as before) and the Logout button (same `handleLogout`).
- **Top header removed on desktop** (its content moved to the sidebar). Kept on mobile, and kept on desktop for `/reports` because that page puts extra controls there.
- Content sits in a floating white "sheet" that scrolls on its own. Pages not yet redesigned render inside it with the same padding and max width as before.
- Hidden (commented out, not deleted): the `v2.4` version tag.
- Old `sidebar-redesign.css` (from `f62f1af`) deleted; its rules are replaced by `ari-v2.css`.
- Impersonation banner: unchanged (on hold).

### Design System v3: shell + Products list (`afbad49`)
Owner rated the live v2 pages 4/10 (wide screens: content stuck left, no hierarchy, mixed sort arrows, button glow, sheet smudge). Handoff: `CLAUDE-CODE-HANDOFF.md` (owner's Downloads); preview `design-previews/products-shell-v3.html`.
- **Shell (all v2 pages, `ari-v2.css` v3 block + `AppLayout.tsx`):**
  - Canvas `#EEF2F8`, sheet radius 18 / 12px gap / soft shadow. Page header, body and footer keep full width (so the sticky header still covers the sheet) but their content sits in a centred **1360px** column (padding `max(40px, (100% - 1360px)/2 + 40px)`).
  - Sheet glow hidden (CSS commented out). Primary button flat (no shadow). Sort arrow always right of the label (the right-aligned columns had it on the left).
  - Sidebar: same items and the same role / module / plan rules, now in groups — Dashboard · **Master data** (Products, Companies, Marketed by, Users, Locations) · **Production** (Batches, Generate codes, Mapping code, Customer scan, Summary, Reports) · **Account** (Profile, Settings, System, Support). Labels in sentence case ("Marketed by", "Generate codes", "Mapping code", "Customer scan"). Company card kept (restyled). User block shows "Admin · Company". Mobile menu unchanged (labels follow).
  - JetBrains Mono added to the Google Fonts link in `index.html` (SKU / GTIN; it was not loaded before).
  - Not done yet: the other pages keep their breadcrumbs and old table style until each is re-skinned (order in `CLAUDE.md`).
- **Products list (`products.tsx`):** "Master data" eyebrow instead of the breadcrumb (breadcrumb commented out); subtitle "Every product you print codes for, with its GTIN, MRP and packing."; 4 KPI cards from the loaded list (Products — "All companies" for masters / "In your company"; With GTIN; Marketed by; Categories with the first 3 real category names); search 380px; **Category and Marketed By filters now use the shared SelectMenu / ComboBox (they were native `<select>`)**, same values; table in one rounded box with fixed widths 44/24/13/14/5 %, initials tile when there is no logo, SKU / GTIN in mono, MRP bold, edit icon → hover chevron (same action); pagination under the box.
- Same API, filters, sorting, pagination, row click, empty states, export (with count) and column labels.
- **Owner to decide:** the design shows the product GST **rate** ("12% GST", field `gstRate`); the column has always shown the **company GSTIN** (or the GTIN). The code keeps the GSTIN (data binding unchanged) and shows the GTIN under it.

### Design System v3: Add / Edit Product (`1e61c0e`)
- **Opt-in v3 form styles:** new `.ari-pg.f3` block at the end of `ari-v2.css`, set on the form root. Section cards radius 14, soft number tiles (`#EEF2F8`), white inputs with v3 borders and `#646E84` placeholders, wider rail (300px; 256px at ≤1400px), sentence-case rail titles ("QR codes needed", "Editable fields") and locked-details group titles. Forms not re-skinned yet (Add batch, Generate codes) keep the v2 look; they add `f3` when their turn comes.
- **Header:** "Add product" / "Edit product" (was "Add/Edit Product Master Data"), shorter subtitles, sentence-case buttons ("Save product", "Update product", "Back to products"). Breadcrumb kept (it is the way back to Products, with the same unsaved-changes check); its dead "Master Data" link (`href="#"`) is plain text now (old markup commented out).
- **Native `<select>` removed (4):** Company and Marketed by → shared ComboBox (searchable); Packaging type and the weight unit → shared SelectMenu (the unit stays inside the weight field). Same values, defaults ("Piece", "g") and onChange. Marketed by still shows the current value when it is not in the list; duplicate names in the list now show once.
- **Unchanged:** API calls, fields, zod validation, section saves and confirmations, edit locks, uploads, QR calculator, routes.
- **QC fix:** Edit → Locked details shows MRP in Indian format (₹ 1,00,000.00); it was `toFixed(2)` without grouping.
- **Left as is (behaviour):** section-save toasts say e.g. "Product Identification saved successfully" (Title Case) because the same name is the key the save logic uses; changing it needs a separate label map.
- **Decision taken without the owner (changes no data):** breadcrumb kept on this sub-page instead of the v3 eyebrow (the Products list uses the eyebrow because it is a top-level page).

### Design v4 "premium": shared styles + Products (`b1fbb51`)
Owner asked for a more premium look (v3 felt too subtle). Preview `design-previews/products-premium-v4.html`: first draft had a navy hero band, owner said it hurts the eyes → light hero. Must work from mini laptops (1024) to large Retina screens (e.g. iMac 4.5K = 2240–2560 CSS px wide) and look the same for every role. Category filter stays a dropdown (owner).
- **Shared (`ari-v2.css`, opt-in `.ari-pg.v4`):** light hero card (`.hero`) for eyebrow, title, subtitle, actions and KPI cards; KPI cards white with a teal icon tile (`.ki`) and optional share bar (`.kbar`); table rows 72px, 44px tiles in 3 palette tones, meta line, GS1 / No GTIN chips, category chip, two-line packing; illustration slot for empty states. Sizes: ≤1300px tighter; 768–1120px 4 compact KPI cards in one row (was 2 + 2 until the browser check), wrapping toolbar, 24px side padding, table scrolls sideways only if needed; wide screens keep the centred 1360px column.
- **Products:** hero with Export XLSX (moved from the toolbar, same handler and count) and Add product; the same 4 KPIs with icons (With GTIN shows its share of products). Table columns Product (tile + SKU · Marketed by), GTIN · GST, **Category** (shown, not sortable; same value the filter uses: packaging type or unit), MRP, Packing ("10 QR / shipper", "120 per pallet"). Column labels changed from "Name · SKU", "GST / GTIN", "Pack (L1/Shipper)" (approved preview). Same sort keys, filters, pagination, row click. Empty state with a small illustration; "No products match your filters"; "Clear all filters".
- **Sidebar on mini laptops (`99b3bfa`):** at 768–1120px wide the sidebar starts icons-only. The saved collapse preference is not changed; the expand button / symbol opens it for the current visit (resets when the window crosses the breakpoint). Wider screens behave as before.
- **Moved to v4:** Batches list (`d8f7342`), Generate codes list (`5f3448f`), Mapping code (`98997a3`): light hero with title + actions + the same KPI cards (icons added; Batches shows the Activated share, Mapping the overall mapped share as a bar), Export moved from the toolbar into the hero (same handler and count; old markup commented out), v4 table rows. Data, filters, popups and conditions unchanged.
- **Forms stay on the v3 card look (`.f3`), no hero** (decision taken without the owner, changes no data): Add / Edit Product, Add batch and Generate codes form have a sticky header; a tall hero card would take about half of a 768px-high laptop screen. Their card style already matches v4.
- **Customer scan log (`113a2fc`):** hero with eyebrow "Production", title "Customer scan log" (was "Customer Scan Log"), Show numbers and Export all scans (same handlers). The same 4 clickable status cards (same numbers, same click-to-filter, same "only when scans" condition) move into the hero and get the KPI card size (new CSS only under `.v4 .hero .kcs/.kc`, used by this page only); compact, no icons, at 768–1120px. Breadcrumb commented out. "Export filtered" stays in the toolbar (it follows the filters). Toolbar, top cities, table, pager and the history drawer unchanged.
- **Customer scan history drawer v4 (2026-12-09):** still a drawer (§3 exception 14 allows it). New look only, scoped to `.cs-drw.drw4` in `ari-v2.css`: light header band with eyebrow "Customer scan", 20px title, QR suffix in a mono chip + product name; 3 small KPI cards (Scans with the same Repeated / Suspicious / First scan chip, Customers, Cities — the same `distinct()` counts the multi-city note already used; Cities turns red when 2+); "Showing the N saved of M scans" as a small line only when some scans are not saved; timeline cards with 14px radius, a divider between time and customer line, ringed status dots. Fixes: the drawer had 24px of page padding from `.ari-pg` (header was not edge to edge) → 0; the shadcn close button was a small icon with a blue focus ring cut off at the corner → 34px light square, teal ring only for keyboard focus. Same data, same masking / Show numbers, same labels ("Repeated scan" / "First scan"); old header + strip kept commented out. Decision taken without the owner (changes no data): Customers / Cities cards added because the numbers were already worked out for the note.
- **Reports (`1d4825b`):** hero with eyebrow "Production", title, the same 3 report tabs (same routes) and the same 4 totals per tab as v4 KPI cards with icons (same values, same "only when rows" condition; "users / devices" moves from inside the number to the card note; Mapped shown in green like Mapping code). Breadcrumb commented out. Toolbar, table, pager and exports unchanged.
- **Profile (`44edbeb`) and Settings (`c103c0b`):** same rule as the other forms: sticky header, v3 card look (`.f3`), no hero (decision taken without the owner, changes no data). Same fields, validation, saves and Super-Master-only access.
- With this, every page that was already redesigned is on v4 / `.f3`. Not redesigned yet: Dashboard (last; its date filter needs backend `from`/`to`). Marketed By, System, Users, Locations, Companies and Support are done.
- **Smaller text (owner, 2026-12-08: "everything looks too big"; all v4 pages, `ari-v2.css` only):** page heading 32 → 26px (24px at ≤1300px, 22px at 768–1120px; the sticky form headers 28 → 24px), subtitle 14.5 → 13.5px, eyebrow 12px, KPI / status-card numbers 30 → 24px (22 / 20px on smaller screens), hero padding 28 / 30 → 22 / 26px, KPI padding 18 / 20 → 14 / 18px, hero buttons 42 → 40px, table text 13px with 13.5px names, rows 72 → 64px, tiles 44 → 40px. More rows fit on a 1366×768 screen. No markup or behaviour changed.
- **v4 QC by role (owner asked, code review; `39a9ab8`):** all v4 pages use only `ProtectedRoute` (login), no role guard; which pages a role sees comes from the sidebar's role / module / plan rules, which v4 did not change. Inside the pages the only role difference is on Products: Super Master / Master see "All companies" and each product's own company GSTIN, Admin / Manager / Operator see "In your company" and their company GSTIN. Hero, KPI cards, table and the 1024–2560 sizes are the same for every role. Plan-locked items (e.g. Batches / Mapping on the free plan) still open "Feature Locked". One fix: the empty-state illustration is now a centred block (no gap under it). Handlers on all four pages checked: only the Export buttons moved (same handler and count).
- **Browser check done (owner asked, 2026-12-07; fixes `16831cf`):** Super Master at 1366 (Products, Batches, Generate codes, Mapping), 1024 and 2560 (Products, Mapping); Admin at 1366 (Products, Batches); Manager at 1366 (Products, Generate codes). Same design for every role; sidebar shows each role's own items (Admin: no System; Manager: no Companies / Users); Products note "All companies" vs "In your company" as expected. Fixes: at 768–1120px the KPI cards are now one compact row (2 + 2 made the hero too tall on 700px-high screens); hero subtitle up to 72ch. At 1024 the sidebar is icons-only and the table fits. Not browser-checked: Master login, the forms (Add / Edit Product, Add batch, Generate form).

### Design System v3: Mapping Code (`8367f2e`)
- "Production" eyebrow instead of the breadcrumb (commented out); title "Mapping code" (was "Mapping Code"). Updated time + Refresh unchanged.
- The same 4 totals now sit in the v3 KPI cards with short notes ("Filtered list" / "All code runs", "Into shippers and pallets", "Not mapped yet", progress bar). Same values; still shown only when there are rows, as before.
- v3 search; sentence case "All products", "All batches", "Reset filters"; empty search text "No batches match your filters" (was "No active batch serialization data found matching criteria.").
- **Table:** one rounded box. With 7–8 columns, fixed widths do not fit at 1366, so this table sizes columns by content (`.tbl3.mp`): text cells may wrap (product, batch, generated), numbers / progress / View status stay on one line, progress bar 64px. Pagination under the box, count in Indian format.
- **Unchanged:** status chips, Group by product / All batches, View status popup, Export CSV, refresh, the hidden admin Map wizard (its native selects are never shown).

### Design System v3 QC pass (`99b72b3`)
Owner sent a screenshot of the Add batch calendar (empty white strip on the right, struck-through future dates) and asked for a line-by-line QC of every v3 page. Found and fixed:
- **Date picker (all pages):** the popup was stretched to the field width by `.ff .pkr .pkm{min-width:100%}`; it now hugs the calendar. Disabled days are grey only (no strike-through). Same date rules.
- **Pagination (Products, Batches):** one button per page could overflow at 1366 with many pages; now "1 … 4 5 6 … 40" like Generate codes.
- **Generate codes table:** batch cell may wrap so the Run / Expired tags are never cut off; actions column 12 %.
- **Add / Edit Product:** weight-unit menu at least 190px wide.
- **Products:** filter texts in sentence case ("Marketed by", "All marketed entities"); hover title on long product names. XLSX export column names unchanged (data).
- **Checked, no change needed:** sidebar groups contain all 16 menu items (no role loses an item); no native `<select>` on any v3 page; header height at 1366×768 does not cover the sticky rail; no API / route / permission changes in any v3 diff.
- **Limit of a code-only QC:** layout bugs like the calendar one only show in a real browser. The batched browser check at the end is still needed.

### Design System v3: Generate Codes list + form (`2967bdb`)
- **List:** "Production" eyebrow instead of the breadcrumb (commented out); title "Generate codes" (was "Generate Product Codes"), subtitle "Every QR code run, by product and batch. View or download the codes of any run."; **4 KPI cards** from the runs already loaded: Code runs, QR codes (sum of all runs), Batches and Products with generated codes. They show all runs, not the current filters (the filters work on the client only). v3 search, table in one rounded box (widths 33/26/13/17/11 %), pagination under the box. Sentence case: "All products", "All batches", "Reset filters"; empty search text "No code runs match your filters".
- **Form:** v3 form styles (`.f3`); title "Generate codes", subtitle "Create QR codes for one batch of a product." (old texts commented out).
- **Unchanged:** View codes popup, per-run CSV download, filters, sort, Export CSV, the 1,00,000 limit, hidden Packaging Level, API calls and routes.

### Design System v3: Batches list + Add Batch (`99babe6`)
- **Batches list:** "Production" eyebrow instead of the breadcrumb (commented out); title "Batches" (was "Batch Management"), subtitle "Every production lot, with its manufacturing and expiry dates."; **4 KPI cards** from the batches already loaded: Batches, Activated, Expired, Products (with at least one batch). They follow the product filter, because the list itself is loaded per product. v3 search (380px), table in one rounded box (fixed widths 18/25/13/13/12/19 %), hover titles on long batch numbers and product names, pagination under the box, count in Indian format. Sentence case: "All products", "Clear all filters".
- **Add Batch:** v3 form styles (`.f3`); "Add batch" / "Edit batch" (was "Add New Batch" / "Edit Batch Lot"), plain subtitle, "Save batch", "Back to batches". The "Compliance note" (GS1 auditing / Level 2 aggregation wording) now states the real rule: "Check before you save. A batch can't be edited or deleted after it is saved…". Old text commented out.
- **Shared fix in the v3 form CSS:** inside `.f3` forms the teal focus border and the green "valid batch no." border were overridden; both restored (this also fixes Add / Edit Product from `1e61c0e`).
- **Unchanged:** API calls, fields, validation, date rules, product / date filters, sorting, export columns, routes. Batches still cannot be edited or deleted.

### Commit `77a4be6`: Products list (`pages/products.tsx`)
- New page header (breadcrumb, title, "Add product"), toolbar (search, category, Filters popover, Export XLSX), active-filter chips, flush table, empty/loading states.
- **Same data, same search/category/Marketed By/MRP filters, same Export XLSX columns, same edit route.** Whole row now opens Edit (the edit icon still works).
- Category and Marketed By use native selects (same options).
- Client-side only additions (approved in the preview): column sorting and pagination (10 per page). Nothing new is sent to the API.
- Hidden (commented out): the static footer ("System Status: Optimal", "Last Sync: 2m ago", "© 2026 TracelyTag Systems Inc.").
- The unused create-dialog code and delete handler in this file are untouched (still not shown anywhere).

### Commit `a2649d7`: Add / Edit Product (`pages/new-product.tsx`)
- **Add:** single-column form with numbered sections (1 Product identification, 2 Regulatory information, 3 Tax & packaging, 4 Digital assets), a sticky header with Discard / Save Product, and a right rail with a section list (ticks when filled) and the **QR codes needed** card.
- Serialization mode: radio cards for super_master (same values); other roles see it read-only, as before.
- Weight value + unit shown as one field group (still two fields).
- Packaging hierarchy split into **Packing ratio** (`l1Size` = QR per shipper, `shipperSize` = shippers per pallet) and **QR calculator** (shipper/pallet request quantities). Still hidden when `usePackagingHierarchyVisibility` hides it.
- **QR codes needed** (display only, not saved): shippers are inside pallets, so QR codes are counted once — total = the larger of (shippers × QR per shipper) and (pallets × shippers per pallet × QR per shipper).
- Uploads keep the same `/api/upload` flow, spinners, and the remove (trash) buttons.
- Validation unchanged (same zod schema). Asterisks now shown on every field the schema already requires: Company (master), Product name, Marketed by, MRP.
- **Edit:** editable sections first (each with its section Save, same `handleSaveSection` + confirmations), then a read-only **Locked details** list. Right rail: editable-field chips + QR codes needed.
- Edit-mode locks now follow the owner decision (see §4): editable = SAP description, Caution logo, **Packing ratio**, Product logo, Label PDF. Company, Serialization mode and MRP are now locked too (they were editable before).
- The shipper/pallet **request quantities** can be typed in Edit too (they were disabled); they are never saved, they only feed the calculator.
- The section save button "Save Tax & Physical Metrics" is no longer shown: every field in that section is locked in Edit, so it had nothing to save.
- "Unsaved changes" badge: same logic as before (set after an upload in Edit).

### Commit `5bff63a`: Shared pickers (`components/ari/pickers.tsx`)
- **DateField:** type the date as `DD/MM/YYYY` (slashes added automatically, checked on Enter/blur) or open the calendar from the icon. The calendar keeps the same 4 steps as the old hierarchical picker (Range › Year › Month › Day) but **opens on the day view of the current month**, adds **Today** and **Clear**, and greys out dates the page's existing rule does not allow. Typed dates go through the same rule and show a clear message (e.g. "Manufacturing date can't be in the future").
- **ComboBox:** searchable dropdown (type name or SKU, ↑ ↓ Enter Esc, count of matches).
- **SelectMenu:** styled dropdown for short lists.
- Small in-house components (no new npm package). Popovers render inline so the `.ari-pg` styles apply. Styles are in `ari-v2.css`.
- `components/ui/hierarchical-date-picker.tsx` is no longer used by any page but is left in place (not deleted).

### Commit `c993ada`: Batches list (`pages/production/batches.tsx`)
- Same page header / toolbar / table / pagination pattern as Products.
- Same data, search, product filter (now a searchable dropdown), Mfg/Expiry date range filters (now DateFields in a "Date filters" popover with chips) and Export XLSX.
- **Status from the expiry date** (owner decision, see §3): Expired (red, expiry date also red) or Activated. Export XLSX uses the same value (`EXPIRED` / `ACTIVATED`).
- Product column shows the SKU under the name (looked up from the products list already loaded on this page).
- Client-side sorting + pagination (10/page). No row action: batches are never edited or deleted.
- Static footer commented out.

### Commit `f05ae86`: Add Batch (`pages/production/new-batch.tsx`)
- Same fields, validation (zod), payload and create call. Product = searchable dropdown; Mfg/Expiry = DateField with the same rules as before (mfg not in the future, expiry not before mfg); Facility location = SelectMenu.
- Right rail: **Selected product** (name, SKU, GTIN, MRP, Marketed by, packing ratio — from the products list already loaded) and **Batch preview** (what you typed).
- Compliance note kept. **"GS1 Aggregation" card hidden** (commented out, owner approved): its text was not meaningful ("…cryptographically inside node 04 registers").
- The old edit-mode code in this file is unreachable (no route, API returns 403) and is kept as it was.

### Commit `7089d69`: Generate Codes list + View popup (`pages/production/codes.tsx`)
- How it works (owner): codes are always generated **per batch**; one batch can be generated several times (e.g. 500 today, 700 later). Each generation is its **own row** with its date and time.
- Same report data, search, product/batch filters, reset, per-row View and Download, summary export.
- **Run tag:** when a batch has more than one generation, its rows show "Run 1", "Run 2"… (oldest = Run 1). Default order is **newest first**; columns are sortable. 10 rows per page.
- Search label now says what it searches ("product, SKU or batch no."). Batch filter lists **only batches that already have generated codes** (and only the chosen product's). Expired batches show a red tag.
- Summary export button now says **Export CSV** (it always produced a CSV).
- **Download per run = all codes** (owner decision): was capped at 5,000 (`limit=5000`); now asks for the run's total. The `/codes` API has no upper cap. Only the clicked run shows a spinner ("Preparing CSV…").
- View popup restyled (same Data Matrix rendering, GS1 text, copy, verification links, Grid/List, columns slider). Header shows the run and generation time; footer has **Download all N codes (CSV)**.
- The unused "Generate New" dialog code in this file is left untouched.

### Commit `ec86f64`: Generate Codes form (`pages/production/generate-codes.tsx`)
- **Product Name + SKU ID merged into one searchable field** (both always set the same `productId`). Same product↔batch sync rules (single batch auto-selected; choosing a batch selects its product).
- Batch list shows each batch's expiry; expired batches have a red tag and a **warning** is shown if one is picked (not blocked — see §4).
- **Quantity limit 1,00,000** per request (owner decision; was 50,000 in the form).
- **Packaging Level hidden** (owner decision). Requests keep the default level `unit`.
- **No double submit:** while the request runs, the button shows "Generating…", Cancel and the form are disabled, a status box explains it, and a second submit (e.g. Enter) is ignored.
- Right rail **Request summary** (quantity, product, SKU, batch, mfg/expiry, batch status, ≈ shippers/pallets from the product's packing ratio).
- "GS1 Standards" card and the external "Frankfurt Facility" photo commented out (owner approved).

### Commit `153d495`: Mapping Code (`pages/mapping-code.tsx`) — monitoring only
- How it works (owner): codes are printed on the line (PLC + Domino printer driven by an EXE), checked by a verify sensor, and **mapped QR → shipper → pallet on the mobile app or the mapping device**. The EXE sends the data to the admin panel. Example: 12 QR → 1 shipper, 5 shippers → 1 pallet = 60 of 5,000 QR mapped. One product can run several batches at the same time.
- So this page **only shows the result**. The admin-side **"Map" wizard** (fake operator login with pre-filled `OP-82914` / `password123`, fake Touch/Face ID, fixed "10 QR" shipper config, camera/scanner) is **hidden** (owner decision) behind `SHOW_ADMIN_MAPPING_WIZARD = false` — code kept, not deleted.
- List: summary boxes that follow the filters; search, product/batch filters, reset, Export CSV (was labelled XLSX); status chips (All / In progress / Not started / Fully mapped); **Group by product** (product header with totals, its batches below; single-batch products in one row) or All batches; newest first; Refresh + "Updated … ago"; expired batch tag.
- **View status** opens the mapping status popup (the old "Mapping Audit Log", which existed but was never opened): totals, All/Mapped/Pending tabs, serial search, Load more (50 at a time). It now loads **all codes of the batch** (was capped at 5,000).
- Date fallback "Oct 12, 2023" (fake) replaced by "—".

### Commit `c6aeff9`: Customer Scan Log (`pages/customer-scan.tsx`)
- What the page is (owner): when a customer scans the QR on a product, they verify it on the public page by entering name, mobile and location. Every verification is stored. This page shows those scans so the brand can spot **repeated** and **suspicious** codes.
- Same API as before (`GET /api/codes/scans`), one row per QR code with its scan events. No backend change.
- **4 KPI cards that are also filters:** Scanned codes (+ total scans), Repeated (2–5 scans), Suspicious (6+), Multiple cities (the same code scanned in more than one city — derived from the events the API already returns). Cards count inside the product + date filter.
- Thresholds are the server's own (`count > 5`, `count > 1`). Only the labels changed: the old drawer called a 2–5 count **"FAILED SCAN"**, which was wrong — now "Repeated scan".
- **Top cities** strip from the real scan events replaces the old "Geographical Scan Distribution" map (a static picture with no data).
- Searchable product filter, **working date range** on the last scan date (typed `DD/MM/YYYY`, quick 7/30/90 days), Reset, **real pagination** (10 per page; the old one was fixed text "1–15 of 1,248").
- Mobile numbers **masked by default** (`98•••••210`) with a "Show numbers" toggle.
- History drawer restyled; the made-up first-scan date "14 Jun 2024" (shown when a code had no event list) is gone.
- **Export all scans** (header) and **Export filtered (n)** (toolbar): CSV, one line per scan event, full mobile numbers, Excel-safe (UTF-8 BOM, formula guard). New on this page — see §3 item 12.
- Removed because they had no handler: "More Filters", "Generate Audit Report", "View N previous events".

### Customer Verify page (`pages/public-verify.tsx` + `pages/public-verify.css`)
- **What it is (owner):** the page a customer sees after scanning the QR on a pack. ARIONTRA is a **service**: the page belongs to the **client company** (white-label). The QR link opens on the company's own domain (e.g. `companyname.com/code/<code>`, built from `companies.companyUrl`), so the customer can see that the address bar and the company website in the product details are the same. ARIONTRA appears only as a small "Verification service by ARIONTRA" line.
- **Flow:** 0. Check the website address (arrow to the address bar; "Yes, it shows <domain>" / "No, something else" → "Don't enter your details here") → 1. Form → 2. Checking (address-bar highlight + step ticks, starting with "Website is <domain>") → 3. Result: Genuine / Scanned before / Genuine but expired / Not found.
- **Domain check:** frontend only, uses the existing `GET /api/companies/public/by-domain?domain=<hostname>`. The green "Official website of <company>" strip shows only when the hostname belongs to that product's company; otherwise a neutral "Verification for <company>, checked by ARIONTRA".
- **Form (owner decisions, 2026-11-23):** Full name, Mobile (+91), **Email optional**, **City + Pincode** (filled by "Use my current location", or typed). The location is sent as `"City, Pincode"` in the existing `zipCode` parameter so the server stores the right city without a backend change (see §4).
- **Hidden (commented out, owner):** "Terminal Login" / "Admin Sign In" links, "Verify Another Package" (re-submitting counted another scan of the same code and made genuine packs look "Repeated"). Removed fake/dead items: "AES-256 BIT / Scan session" line, footer links with `href="#"`.
- **Product details (owner):** show **every product detail entered in the admin** + the last 6 characters of the QR code. **No shipper/pallet / packing ratio** on the customer page.
- **Owner decisions (2026-11-23):**
  - Email optional is accepted, knowing the email OTP can then be skipped by leaving email empty (OTP asked only when an email is typed and the setting is ON).
  - **No separate "expired" result screen** (removed from the design). The page shows the expiry / best-before date as it does today.
  - **Mobile:** 10 digits starting with 6–9, fixed "+91" prefix (same rule as Company Registration). The number is sent without "+91".
- **Language switch (owner, 2026-11-23):** "English | हिंदी" button in the page header. **Only the page labels change**; product data (name, description, address, safety note…) stays as entered in the admin. Frontend only (translation file + Noto Sans Devanagari font), no admin setting and no backend change. The choice is remembered on the customer's phone. Hindi text should be read once by a native speaker before go-live.
- **In code:**
  - Same API calls as before (check, system-config, send/verify OTP, public verify). New read-only call to the existing `GET /api/companies/public/by-domain` to know if the page is on a company's own domain (2.5 s timeout, falls back to the neutral strip).
  - Steps: Check website (only on a company domain) → Wrong website → Details → Checking (min. 1.5 s so the ticks can be read) → Genuine / Scanned before → Not found (404) / Something went wrong (other errors).
  - Validation inline under each field (was a full-screen "Verification Failed" card for any missing field). Mobile sent as 10 digits (no +91). Email sent only if typed.
  - GPS uses the same browser + OpenStreetMap lookup, now filling **city** and **pincode** separately.
  - "Scanned before" text says **"Last scan"**: the API's `previousScan` is the most recent earlier scan, not the first one (the old page called it "First scanned on").
  - Product details: every field the API sends is shown; fields the API does not send yet (SKU, packaging type, weight, HSN, caution logo, label/leaflet PDF, antidote, company website, product logo) are read **if present** and hidden otherwise. No "N/A".
  - The arrow pointing at the address bar is not shown on iPhone (Safari's bar is usually at the bottom). The text says "top or bottom of the screen".
  - Hidden behind flags (code kept): `SHOW_ADMIN_LINKS = false` (admin sign-in), `SHOW_VERIFY_ANOTHER = false`.
  - Removed decoration: "SCAN SESSION #TT-…", "AES-256 BIT", "Verified dynamically via TraclyTag GS1 Registry", footer links to `#`, "Location Access" toggle (not sent anywhere; the location button does the same job).
  - Styles scoped to `.ari-cv` (own CSS file, Poppins + JetBrains Mono loaded from Google Fonts for Hindi and codes).

### Production Summary (`pages/production/summary.tsx`): design approved, not in code yet
- **Shipper only** (owner): pallets are not counted here; a pallet only holds shippers. The Pallet tab is hidden (commented out) when this is coded.
- **Expected shippers** = codes generated for the batch ÷ QR codes per shipper (packing ratio), rounded up (e.g. 105 codes ÷ 10 = 11; the last shipper is partial). Shown with the working under it ("1,488 codes ÷ 6"). Frontend can compute this today.
- **Done** = shipper SSCCs created for the batch; **Pending** = Expected − Done. Done needs §4 "Codes, printing and shipper / pallet aggregation", items 5–6. Until then the page cannot show real progress, so it is not coded yet.
- Layout (approved 2026-11-28, senior review 9/10):
  - Summary boxes: Expected, Done, Pending, Overall done (follow the filters).
  - Status chips: All · In progress · Not started · Complete (with counts).
  - **Group by product** (product row with totals and its batches below, open/close) or All batches.
  - Columns: Product · SKU, Batch, Expected, Done, Pending, Progress (bar; "Not started" at 0%, green "Complete" at 100%). Done/Pending are plain numbers; colour only on the progress bar.
  - Default order: In progress, then Not started, then Complete; newest batch first. All columns sortable, 10 rows per page.
  - Search (product, SKU, batch), "Codes generated" date range, Reset, Export CSV (SKU instead of the internal Product ID; Size dropped), Refresh + "Updated … ago".
  - Search, chips, grouping, sorting and paging are client-side (same as Products / Mapping Code).
- Today's API counts codes with level `shipper`; none are created any more (level is always `unit`), so the current page is always empty.

### Reports (`pages/reports/hub.tsx`)
- **Found:** the page behind the sidebar "Reports" link (`pages/reports/index.tsx`) showed **hard-coded sample data** (2024 batches, "Thermal/Laser" printers, "Line L-04"), with no API call, a fixed 5-page pager and toast-only buttons. The three real report pages (`stock.tsx`, `product.tsx`, `marked-by.tsx`) were not linked from anywhere (`/reports/stock` even opened the sample page). The desktop header shown only on `/reports` had dead controls (Overview / Deployments / Health, "Search terminal…", alerts bell, static avatar).
- **Now (owner: option A):** one Reports page with three tabs, each with its own URL and the same API as before:
  - **Stock by batch** — `/reports` and `/reports/stock` → `GET /api/reports/stock` (product + date filter on the server).
  - **Code runs** — `/reports/product` → `GET /api/reports/product` (one row per generation; product filter done in the browser).
  - **Mapping log** — `/reports/marked-by` → `GET /api/reports/marked-by` (latest 500 mapped codes; date filter done in the browser on those 500).
  - Every tab: summary boxes, search, product dropdown, date range, Reset, Export CSV (same columns as before, plus SKU), sorting, 10 rows per page. SKU comes from the products list already loaded.
- **Senior review fixes:** the date range is cleared when switching tabs (it means "generated" on two tabs and "mapped" on the log); the log's code column shows the **serial** (AI 21) or SSCC instead of the last characters of the raw string (which were the batch number); the log's first box says "Latest mapped codes" because the API returns 500 at most; missing users are not counted as a user; toolbar stays on one line at 1280 px.
- **Hidden, not deleted:** the sample-data page (route commented out in `App.tsx`, file kept); the `/reports` header (`SHOW_OLD_REPORTS_HEADER = false` in `AppLayout.tsx`). `/reports` now uses the same frame as the other redesigned pages.
- **Owner exception:** the sidebar "Reports" now opens real reports instead of the sample page; client-side search, sorting and paging.
- **Not meaningful enough yet** (owner): these three mostly repeat Mapping Code and Generate Codes. The real value is planned as **Reports v2** (§4).

### Companies (`pages/companies.tsx`, `pages/new-company.tsx`): coded in v4 (see "Locations, Companies, Support" above); the plan below is kept for reference
- **Status (owner, 2026-11-28):** the code was **not** changed. A rewrite was started and then reverted on the owner's request; the plan below is what will be done later, inside the existing files (classes and layout only, same fields, same API).
- **Found in today's code:**
  - List: Filter and Download buttons do nothing; every row shows a green "Live" badge that is not read from any data.
  - DNS popup shows an apex **A record `76.76.21.21`** (a hosting-provider IP), while the form only accepts domains starting with `verify.`, so that option can never apply.
  - Form: "Forensic Reliability" card claims the data is cryptographically hashed onto an audit trail; the system does not do this.
  - Form: the "Unsaved changes" mark never appears (`markSectionDirty` is never called), and a section Save does not validate that section's fields first.
  - Sign-up saves the **website into `address`**; GST and the real address are not saved (see §4 Backend).
- **Planned list page (masters):**
  - Columns: company (initials + name + email), GSTIN, plan, verify domain, setup (3 checks: GSTIN, GS1 prefix, verify domain), created; sortable, 10 rows per page, search.
  - Export CSV (real columns only); dead Filter button removed; the fake "Live" badge removed.
  - Row menu: Edit, DNS setup; **Delete only for Super Master**, with "type the company name" confirmation.
  - "Add company" only for Master / Super Master.
  - Warning when the address looks like a website (sign-up saved it there). No "Sign-up" tag: the database has no field that says how a company was created.
- **Planned form (Add / Edit):**
  - Same layout as Add Product: 5 numbered cards (Company, Contact, Tax & licences, GS1, Verify domain), each with its own Save in edit mode; right rail with section links and a "Ready to generate codes" checklist (GSTIN, GS1 prefix, verify domain). Missing items do not block saving.
  - Admin sees **"My company"** (opens own company edit page; no add, no delete, no back to the list).
  - Verify domain field with `https://` prefix and a live line: "Customers will open https://verify…/code/…".
  - "Forensic Reliability" card commented out.
  - Fixes in presentation logic: section Save checks only that section's fields; "Unsaved changes" mark works.
- **Planned DNS popup:** one **CNAME** row (host = first part of the domain, points to the admin's own hostname) with Copy; the A-record option commented out; note that DNS can take 24–48 h and SSL must be issued before the green "official website" strip shows.

### Marketed By (`pages/marketed-by.tsx`): coded in v4 (2026-12-08)
- **What it is (owner):** the product is made by one company (manufacturer) and sold by another (e.g. Mfg: Gopal, Marketed by: TATA). The only use of this page is the list of marketed by names; the same list fills **Add Product › Marketed by**. Showing the marketed by address / GSTIN on the customer verify page is **not needed** (owner); the verify page already shows the name.
- **Checked in code:** the page and Add Product both call `GET /api/marketed-by`, so the dropdown link works today. The product saves the marketed by **name as text** (`products.marketed_by`), not an ID.
- **Found:**
  - Master / Super Master: the Add Product dropdown lists marketed by names of **all companies**, not only the company of the product, so a name from another company can be picked. UI fix: show only entries of the selected company.
  - Renaming an entry does not update products that use it (they keep the old text). Deleting an entry does not check if products use it. Both are backend / data-model items (§4).
  - The list header shows a static "Active" badge (no data behind it).
  - API `/marketed-by` has no `requireModule("companies")` check; the page is hidden from users without that module only in the UI.
  - No duplicate-name check: the same name can be added twice for one company.
- **Owner change, 2026-12-08:** (1) the 4 KPI cards are **not wanted** on this page: hidden (commented out in `marketed-by.tsx`, not deleted). (2) The Add / Edit **popup became its own page** `pages/new-marketed-by.tsx` (routes `/marketed-by/new` and `/marketed-by/:id/edit`, frontend only; scope exception in §3). Everything else stays as coded below; Delete stays a popup.
- **New page:** sticky header with breadcrumb (Master data › Marketed by › name), `.f3` form look like Add / Edit Product, 4 numbered sections (Brand, Tax IDs, Licences, Contact), a side card "Where it is used" (edit: how many products use the name, from the products list). Same POST / PUT, payload, required name, uppercase GSTIN / PAN / CIN, default company (masters: first company; others: own, read-only). Edit loads the entry from the same `GET /api/marketed-by` list; a name that does not exist shows "not found". After saving it goes back to the list.
- **In code (v4):** v4 hero (eyebrow "Master data", "Marketed by", Export CSV + Add marketed by), ~~the 4 KPI cards~~, All / Used / Not used chips, search (name, GSTIN, email, company), Company filter (masters, shared ComboBox instead of the native Select), Reset, v4 table with sortable Marketed by / Company / GSTIN / Products, Licence column, 10 rows per page with count, two empty states. Add / Edit stays a popup (same fields, same POST / PUT, same required name and native email check, uppercase GSTIN / PAN / CIN) in 4 numbered sections; Admin sees the company read-only. Delete popup (same DELETE) says how many products use the name. "Products" count is worked out in the browser from `GET /api/products` (same call as Add Product, matched by company + name text). Export CSV is built in the browser from the filtered list (formula-safe). The static "Active" badge is gone. Route added to `isV2Page`. Not done: inline "Enter the marketed by name" error (the native required check stays so validation is unchanged); Master-only "show names of the selected company in Add Product" and the rename / delete data fixes stay in §4.
- **Planned design (preview):**
  - Header: "Marketed By" with one line explaining the use and that names appear in Add Product › Marketed by; "Add marketed by" button.
  - Summary boxes (4, like the other lists): Names, Used in products, Not used yet, Last added. Chips: All · Used · Not used.
  - Search (name, GSTIN, email, company for masters), Company filter (masters only), Reset, Export CSV.
  - Columns: Marketed by (+ PAN), Company (masters only), GSTIN, Contact (email + phone; address on hover), Licence (FSSAI or Drug licence, already stored but not shown today), **Products** (count of products with that name in the same company, worked out in the browser from the products list; needs the existing products list call), row menu Edit / Delete. Sortable, 10 rows per page.
  - Only the existing list classes are used (same cells as Products / Companies); no new badge styles.
  - Add / Edit stays a popup (a full page would be a new route). Same API, same fields, grouped in numbered sections like the Companies form: 1 Brand, 2 Tax IDs, 3 Licences, 4 Contact. Admin sees the company read-only. In edit, a note when products use the name: renaming does not change them.
  - Delete popup says how many products use the name and that they keep it; only the list entry is removed.
  - Static "Active" badge removed.
- **Senior review (headless Chrome screenshots, side by side with Companies), fixed in the preview:**
  - Popups were drawn with the wrong dialog class: header and footer had no white panel. Now the same dialog frame as Generate Codes / View codes. **The Companies preview had the same bug (DNS and Delete popups); fixed there too.**
  - Badges made only for this page removed; cells use the same name / sub-line pattern as Products and Companies; the product count is a plain number like MRP.
  - Name row without a PAN was not vertically centred (empty sub-line); fixed.
  - Header text cut to one line; "Drug lic." spelled out; company dropdown in the popup now full width.
  - 4 summary boxes like the other lists; popup sections numbered like the Companies form.

### Locations, Companies, Support: coded in v4 (2026-12-08)
All three: mock-data screenshots only (Super Master and Admin), typecheck passes, same API calls, same routes, same validation. Old v1 markup replaced (git history has it); things that were hidden are commented out in the code.
- **Locations (`locations.tsx`, `new-location.tsx`):** v4 hero (eyebrow "Master data", "Locations", Export CSV + Add location), 4 KPI cards (Locations, Factories, Warehouses, With GLN), chips by type + With GLN, search, Company filter (masters, shared ComboBox), sortable table with count + pagination, Delete popup. Add / Edit is the `.f3` page (3 sections: Basic details, Contact, Address; side card with the read-only company GSTIN); Edit keeps the per-section Save with the same confirmations. **Hidden because nothing is saved for them (no DB column):** contact person, email, country, ZIP, licence number and the "Map location" placeholder (state kept in the code, inputs commented out). Type and Company use SelectMenu / ComboBox instead of the native Select.
- **Companies (`companies.tsx`, `new-company.tsx`):** v4 hero, 4 KPI cards (Companies, With GSTIN, With GS1 prefix, With verify domain), chips All / Setup complete / Needs setup, search, sortable table (Company, GSTIN + GCP, Setup checks GST / GS1 / URL, Verify domain, Created), pagination. "Add company" only for Master / Super Master and Delete only for Super Master, exactly as the API already allows (owner 2026-11-28). Admin sees "My company" (a list with their one company, Edit only). DNS popup is one **CNAME** row with Copy; the apex A record `76.76.21.21` is commented out. Delete popup says all company data goes with it. The form has 5 numbered sections, a "Ready to generate codes" checklist (GSTIN, GS1 prefix, verify domain; missing items do not block saving) and per-section Save in Edit; the "Forensic Reliability" card is commented out. **Not done from the plan:** the warning when the address looks like a website (needs sign-up data we cannot check); the live "Customers will open https://verify…" line (the https:// prefix is shown instead).
- **Support (`support.tsx`):** v4 hero; Super Master switches between **System console** and **Company portal** (company picker is the shared ComboBox); other roles see the company portal. Company portal tabs: Overview, 1. Custom domain, 2. Website widget, 3. API key. Same calls (`my-company` GET / PUT, `regenerate-api-key`, `send-test-email`). Regenerate / Generate uses a popup instead of the browser `confirm()`. **Commented out:** the made-up statuses ("ONLINE", "Wildcard TLS certificate verified active", "DNS validation server running at 142.250.190.46", "Production Node 04"), the dead "Open API Docs" link, and — **owner to confirm** — the "API Authorization Token" in the company portal (it is a login shortcut, see §3a; it is still shown to Super Master / Master in the System console with a warning). Honest notes added: the widget counts every check as a "WidgetScan" customer scan; the server does not check the API key today. Code blocks are light (no dark mode). DNS target is still `domains.tracelytag.com` (owner to pick one hostname for Companies and Support); support email still `support@tracelytag.com`.

### Users (`pages/users.tsx`, `pages/new-user.tsx`): coded in v4 (2026-12-08)
- **List:** v4 hero (eyebrow "Master data", "Users", Export CSV + Add user), 4 KPI cards (Users, Active, Inactive, Admins; counted from the loaded list), chips by role, search (name, email, phone), Company filter for masters (shared ComboBox), Reset, sortable columns, count + pagination. Same `GET` list calls as before.
- **Edit** stays a popup (3 sections: Account, Role and company, Access), same PUT payload; a blank new password keeps the old one. **Delete** is a light popup that suggests turning "Can sign in" off instead. "Login as" keeps the same call and rules.
- **Add user** is the `.f3` page `new-user.tsx` (same route, same zod rules, same POST); role options depend on your role, company is a ComboBox for masters and read-only for others. The old "Identity Controls" card is commented out.
- **Decisions for the owner (no data/behaviour change):** (1) "Add user" button now shows for Admin as well as masters, because the API already allows it (Manager and Operator do not see it, and see the access-denied empty state on the Add page). (2) The "Can sign in" switch is disabled on your own account. (3) Edit could become its own page like Marketed by; tell me if you want that.
- **Checked:** typecheck, mock-data screenshots as Super Master and Admin (list, edit, delete, add). Not tested with the real DB.

### Users, Locations, Profile, Settings, System, Support: design ready, code not started
One preview for all six pages ([preview](https://claude.ai/artifact/4hPN437in8pbWK9XzgcDSc), `design-previews/admin-pages-v2.html`).
- **Dropdowns (senior review, 2026-11-29):** the first preview used plain browser `<select>` boxes. They did not match the rest of the redesign, and in the toolbar the arrow sat outside the box (7 px on Users / Marketed By, 37 px on Support); in Settings the box overflowed. All dropdowns now use the shared pickers from `components/ari/pickers.tsx`, the same as Batches / Generate Codes:
  - Company lists: searchable **ComboBox**, A–Z, "All companies" / "No company" first, footer "N companies".
  - Short lists (role, location type, confirmations): **SelectMenu**.
  - The Support company menu opens to the left so it stays on the page; menus inside popups scroll into view.
  - The Marketed By preview is updated the same way.
- Your own user: the "Can sign in" switch is disabled, so you cannot lock yourself out. Switch the role at the top: Super Master, Master, Admin. Same API and fields as today; nothing new is saved. Self-reviewed with headless Chrome screenshots against Companies / Marketed By.

**Users (`users.tsx`, `new-user.tsx`)**
- Found:
  - "Add User" shows for **Manager** (who now gets 403 from the API) but **not for Admin**, who owns the company (§3a).
  - Filter and Download buttons do nothing, and the "Active" badge is static.
  - New users get **all 11 modules** (DB default); modules can only be limited later in Edit.
  - The "Identity Controls" card says OTP is always sent at login; it depends on the Settings switch.
- Plan:
  - List: 4 summary boxes (Users, Active, Inactive, Admins); role chips plus Inactive.
  - Search, company filter (masters), Export CSV, sorting, paging.
  - Columns: user + ID, role, status, contact, company (masters).
  - "Login as" (Super Master) and a row menu with Edit / Delete.
  - "Add user" shows for Master / Super Master / Admin.
  - Edit popup in 3 numbered sections:
    - Account: email, phone, new password.
    - Role & company: a one-line meaning of the role.
    - Access: a "Can sign in" switch and module tiles.
  - Delete popup points to "Can sign in" as the softer option.
  - Add user page in the Add Product layout. The rail says new users get all modules and how to limit them. The MFA card is hidden.

**Locations (`locations.tsx`, `new-location.tsx`)**
- Found:
  - The page is named three ways: "Admin Terminal", "Facilities" and "Factory Location"; the sidebar says Locations.
  - **Contact person, email, country, ZIP and licence no. are not saved** (local state only).
  - The "Map location" card is a placeholder with no map.
  - The "Unsaved changes" mark never shows (`markSectionDirty` is never called).
  - GLN is saved but not shown in the list. Filter and Download do nothing; the "Active" badge is static.
  - `locations.tsx` still holds an unused create dialog.
- Plan:
  - List titled "Locations"; summary boxes for Locations, Factories, Warehouses, With GLN.
  - Type chips, search (name, code, city, GLN), company filter (masters, plus "System locations"), Export CSV.
  - Columns: name + code, company, type, GLN, contact no., city/state + street.
  - Form in 3 numbered sections with per-section Save in edit:
    - Location: type, code, name, GLN, company.
    - Contact: phone.
    - Address: street, city, state.
  - Unsaved marks work. The fields that are not saved, the map card and the read-only GSTIN box are commented out.
  - Rail: "used when you add a batch".

**Profile (`profile.tsx`)** — ✅ **in code** (`20e00cb`)
- Same form, zod rules, `PUT /api/users/profile` call, toasts and fields (username, email, phone, current / new / confirm password).
- Sticky header with **Save changes**; 2 numbered sections; rail with user card (role badge + one-line access text from §3a) and the plan card.
- Texts from the preview: "Profile" (was "Account Profile"), "Email", "Phone", "Confirm new password", placeholder `+91 98765 43210`.
- Plan card only when the user belongs to a company **and** the company has a plan; real plan / status, end date or "No end date set".
- `AppLayout.tsx`: `/profile` added to the v2 page list (own sticky header and scroll area, no legacy wrapper). `ari-v2.css`: avatar, role badge, plan chip, profile card.
- Checks: `tsc` on `profile.tsx` with stub types (no `node_modules` in the review workspace) → no errors; headless screenshots with mock data (Admin with plan, Super Master, Manager with errors) match the preview. Full `pnpm run typecheck` and a real-browser check still needed (§7).
- Found (before the redesign):
  - With no plan data the page shows **"Standard"** and **"Never (Lifetime)"**, values that are not in the data.
  - "Standard operations permissions" says nothing about the real role.
- Plan:
  - 2 numbered sections: Account, Change password. One Save, same API.
  - Rail: user card with role and company, plus the role's meaning from §3a.
  - Plan card only for company users; it shows the real plan / status / end date or "No end date set", and is hidden when there is no plan.

**Settings (`settings.tsx`)** — ✅ **in code** (`ded4fde`; the earlier unpushed Settings commits `5f280ef` / `bab7d07` were lost and this is a fresh redo)
- Same 10 settings, same hooks, same `/api/system-config` calls and the same localStorage keys; nothing new is saved.
- Sticky header "Account › Settings"; 5 numbered cards in 2 columns; each row has a switch and an **All users** (server) or **This browser only** (localStorage: dev options, SSO, recent serialization) tag; note at the bottom explains "This browser only".
- "Confirmations before saving a section" uses the shared **SelectMenu** (was a native `<select>`), options "1 time" … "5 times".
- Others (not Super Master) see a lock empty state: "Only the Super Master can change these settings".
- Owner decisions (2026-11-29): save errors stay silent as today (no new toast); access stays Super Master only even though §3a lists Master / Admin. Both are noted in §4.
- `AppLayout.tsx`: `/settings` added to the v2 page list. `ari-v2.css`: switch (`.sw`), toggle row (`.tgr`), scope tag (`.scp`), 2-column grid (`.sgrid`), boxed empty state (`.empty.bx`).
- Checks: `pnpm run typecheck:libs` + frontend typecheck → no errors. Real-browser check still needed (§7, 8o).
- Found:
  - 🔴 **"Hide developer & demo options", "Hide SSO" and "Hide recent serialization" are kept only in the Super Master's own browser (localStorage).** Every other visitor still sees Demo Credentials, Device Sim and SMTP Test on the login page.
  - Save errors are ignored silently.
- Plan:
  - Same 10 settings in 5 numbered groups: Login page, Customer verify, Codes & products, Sidebar & dashboard, Editing.
  - Each setting is tagged **All users** or **This browser only**.
  - Others see "Only the Super Master can change these settings".

**System (`system.tsx`)**
- Found:
  - 🔴 **`GET /api/system/info` sends the whole `process.env` to the browser:** database URL, session secret, SMTP password. Together with the Bearer-token hole (§3a) anyone can read them.
  - Reset Database is available in production.
- **In code (v4, 2026-12-08):** hero (eyebrow "Super Master", "System", Refresh), the 4 KPI cards (Runtime, Uptime, Memory in use, RSS memory), a working-directory strip, search + "Show all values", environment table (Key / Value, **values hidden as dots until the eye icon or "Show all values"**, copy always copies the real value), danger-zone card with Reset database, and the **reset popup in the light dialog** (type "reset database"; the seed JSON editor stays as an optional link). Same GET `/api/system/info`, same POST `/api/system/reset-database`, same Super-Master-only redirect, same logout after reset. `/system` added to `isV2Page`. Masking is display only; the API still sends the real values (§4).
- Plan (as designed):
  - Summary boxes (runtime, uptime, heap, RSS); working directory.
  - Environment table with **values hidden until "Show"**, plus copy and search.
  - Danger zone card. The reset popup moves to the standard dialog (it was dark): type "reset database" to confirm; the seed JSON editor is optional.
  - Masking in the UI does not stop the API from sending the values; the backend fix is in §4.

**Support (`support.tsx`)**
- Found:
  - Hard-coded statuses that are not checked: "ONLINE", "Wildcard TLS certificate verified active", "DNS validation server running at 142.250.190.46", "Production Node 04".
  - The company portal shows an **"API Authorization Token"** (`supermaster` / `demo_admin` / `demo_op`), which is the Bearer backdoor (§3a), to every company user.
  - **The company API key is never checked by the server** (no route reads `apiKey`). The curl example sends it as a Bearer token, which `loadUser` treats as `demo_op`.
  - The widget snippet sends every check as a customer scan named "WidgetScan", mobile 9999999999.
  - "Open API Docs" links to `#`. Regenerate uses the browser `confirm()`.
  - The DNS target is `domains.tracelytag.com` here, but the Companies preview shows the admin hostname. **Owner to pick one.**
  - The support email is still `support@tracelytag.com`.
- Plan:
  - Super Master: "System console" with two sections:
    - White-label domains: target + server steps.
    - SMTP test.
    - Rail: mobile endpoint + token with a warning.
  - "Company portal" (company picker for Super Master) with tabs: Overview, Custom domain, Website widget, API key.
    - Notes on the widget and the API key say exactly what happens.
    - Regenerate uses a popup.
  - Commented out: the fake statuses, "Production Node 04", the dead docs link, and the token in the company portal. **Owner to confirm hiding the token.**

### Dashboard v4: layout hardening (2026-12-08, owner: good on every screen, nothing breaks when a role hides cards)
- UI only; same API calls, fields, routes and permissions. Files: `pages/dashboard-v4.tsx`, `styles/ari-v2.css` (Dashboard v4 block, old values kept in comments).
- **Role / module safe:** grids now size to the cards actually shown. No empty column when a card is hidden (top row: Code mapping and How scanned codes look; bottom row: Latest code activity and Platform / Shortcuts), no empty grid, no empty Shortcuts card, KPI row capped in width when a role sees fewer than 4 cards. Shortcuts are one list, same buttons and same routes as before.
- **Screens:** mini laptop (1024) to wide monitor (1900+, content up to 1560px, centred). Needs attention, Platform and Shortcuts tiles wrap by width instead of fixed 3 / 2 columns; header controls wrap; filter dropdowns shrink; 768px-high screens use tighter spacing.
- Not browser-checked yet; typecheck passes. Test: log in as Super Master, Admin, Manager and Operator (and a user with only a few modules ticked) at 1024, 1366, 1920 and check there is no gap or empty card.

- **New sections (2026-12-08, real data only, no backend change):** Scans over time (per day), Top cities (box size = scans; click filters to that city), Top products and batches. All counted in the browser from the same `GET /api/codes/scans` rows; hidden when there are no scans. Scans over time is replaced by the server `trend` when the backend sends it. Scan locations rows are shorter. India map is not used (boundary issue); a state tile-map can come when the backend sends `state`.

- **India map (2026-12-09):** "Scan map" card replaces the Top cities boxes (those are kept as a comment). Circle size = scans per city; click a city to filter. Outline: Datameet `india-composite.geojson` (CC-0, official boundary with J&K and Ladakh), simplified to one SVG path inside `components/ari/IndiaMap.tsx` (no map library, no new file asset). City positions come from a fixed list of about 190 Indian cities (approximate centres); a city not in the list is not drawn on the map, a note says how many, and it stays in the table. State map can follow when the backend sends `state`.
- **Production sections (owner, 2026-12-09), data pending from backend:** (1) **Codes by company** (Master only): generated, verified, rejected per company, totals, stacked bar. (2) **Batches: printed and machine checks**: per product batch printed, machine verified, machine rejected, reject rate. Both are hidden until the server sends `companyStats` / `batchStats` on `GET /api/reports/dashboard`.
  - Backend fields (section 4): `companyStats: [{ name, generated, verified, rejected }]`, `batchStats: [{ productName, batchNumber, printed, machineVerified, machineRejected }]`. Both must respect the company scope and the date / product / batch filters.
  - **Preview only:** open `/dashboard?preview=1` to see both with sample data, always tagged "Sample data". Normal use never shows sample data. Remove `PREVIEW` and `SAMPLE_*` in `dashboard-v4.tsx` once the backend sends the real fields.

- **Premium pass (owner, 2026-12-09), all from real scan data, no backend change:** (1) one-line **Insight** under the KPIs, built from the real numbers (share of codes scanned 6+ times, worst and busiest city, multi-city codes); (2) **sparkline** and "% flagged" in the Customer scans KPI; (3) **risk colours on the scan map** (low teal, medium amber, high orange-red; per city from suspicious / repeated share, needs per-city detail); (4) **Product-wise risk** table (codes, 2 to 5 scans, 6+ scans, Low / Medium / High); (5) **Most scanned codes** list (product, batch, scans, cities, High if more than 5 scans). Same rule as the page: "suspicious" = scanned more than 5 times, "repeated" = 2 to 5.
- **Codes by location (owner idea, backend later):** where codes are right now (factory, warehouse, depot): codes, mapped, not mapped, mapped share. `codes.location_id` already exists, so this is a simple aggregate. Hidden until the server sends it; `/dashboard?preview=1` shows sample data tagged "Sample data". Only the current location is stored, not movement history.
  - Backend field (section 4): `locationStats: [{ locationName, locationType, codes, mapped, unmapped }]`, same company scope and filters as the rest of the summary.
- **Ideas seen on a competitor marketing page, not built (need new data or a workflow):** alert status (Open / Investigating), supply chain stage flow, invalid code scans, consumer fake reports, field investigations. Add to section 4 if the owner wants them.

### Dashboard v5 (2026-12-09/10, owner approved `design-previews/dashboard-v5.html`)
- UI only. Same API calls and hooks as v4 (`/api/reports/dashboard`, `/api/codes/scans`, `/api/system/smtp-status`, products / batches / companies lists), same filters, routes, permissions and role / module rules. Files: `pages/dashboard-v4.tsx` (still the `/dashboard` route), new `components/ari/ScanMap.tsx`, `styles/ari-v2.css` (block "Dashboard design v5", scoped to `.dsh.v5`), one helper `cityLatLng` in `components/ari/IndiaMap.tsx`.
- **Old v4 layout kept** (not deleted): `pages/dashboard-v4-legacy.tsx`, a copy of the v4 page, on no route. The v4 background glows are commented out (no glows in the palette).
- **Layout:** header (role · company, greeting, auto refresh, Refresh) → filters → Needs attention cards → Insight → 5 KPIs (Codes generated, Printed, Mapped, Not mapped yet, Customer scans) → **Code journey** (Generated → Printed → Mapped → Scanned by customers) → **Batches and mapping** (batch list + mapping donut) → **Factories, printing and stock** → **Customer scans** (map, city card, scan quality, scans over time, top cities, weekday × hour heatmap, most scanned codes, product-wise risk, top products and batches) → Scan locations table → **Customer voice and activity** → Platform / Shortcuts.
- **Real data, counted in the browser from the same responses (no backend change):** batch list with product, batch, Mfg date, expiry, status (only Activated / Expired; "Expires in N days" hint within 30 days), sorted by soonest expiry, paginated; scan time heatmap from the scan `time` already in `/api/codes/scans`; the short QR label (`qr`, last 6 characters) in Most scanned codes; city card (scans, codes scanned, share scanned 2+ times, scans per code, most scanned product).
- **"Backend needed" sections** show a tag and an empty state, never numbers: Printed (KPI and journey step), Codes by location, QR printing by batch, Warehouse stock, Customer queries and suggestions, and the codes / mapped / left columns per batch. When the server sends `locationStats` / `batchStats` / `companyStats` they fill in as before (`/dashboard?preview=1` still shows sample data tagged "Sample data").
- **Map (owner, 2026-12-09: "Leaflet + free map"):** Leaflet (`leaflet@1.9.4`, new frontend dependency) with CARTO "Voyager" tiles on OpenStreetMap data, no API key. Zoom like Google Maps (wheel, + / −, double click, drag) down to street level; circles keep their size; hover tooltip (scans, codes scanned, scanned 2+ times, risk); click a circle or a Top cities row to filter the page by that city (click again to clear); the picked city gets a ring and the map flies to it; reset button shows all of India. Same fixed city list as before; cities not in the list stay in the table with a note.
  - ⚠️ **India boundary (legal, see §4):** CARTO / OpenStreetMap tiles draw the international "on the ground" border, not the Survey of India boundary. Owner decision 2026-12-10: keep it on this branch for testing and **switch the tiles to Google Maps (region India) or Mappls before going live**. Only `TILES` / `ATTR` in `ScanMap.tsx` change for a raster provider.
  - Pincode-level points need backend data (§4).
  - **Moved to Mappls (owner, 2026-12-10).** Leaflet draws raster tiles only and Mappls gives a JS SDK (no plain tile URL), so `ScanMap.tsx` now uses the Mappls Web SDK (`apis.mappls.com/advancedmaps/api/<key>/map_sdk?v=3.0&layer=vector`, loaded once at runtime, not an npm package). Same props, same city list (India + cities abroad), same risk colours, legend and reset button; click a circle to filter by that city as before; picking a city moves the map to it.
    - Key: `VITE_MAPPLS_KEY` in `artifacts/traclytag/.env.local` (owner's free Mappls project, "REST / Map SDK Key"). `.env.local` is now in `.gitignore`; never commit it. Restrict the key to our domains in the Mappls console. Without the key the map card shows "Map is not available right now"; the rest of the Dashboard is unchanged.
    - Changes from the Leaflet map: the Mappls SDK has no hover tooltip for circles, so the same rows (scans, codes scanned, scanned 2+ times, risk) now show in a card at the bottom left for the picked city. The city name labels next to the 6 biggest circles are gone (the SDK labels cities itself). Zoom buttons are the Mappls ones. Circles keep the old on-screen size (6–24 px radius): Mappls sizes circles in metres, so they are redrawn after each zoom (a short flicker).
    - Browser check (2026-12-10, 1024×768, Super Master): map loads, first view frames India + Dubai + Singapore, circles in risk colours, click on a circle filters the page and shows the city card, reset works.
    - SDK quirks found in the check and handled in `ScanMap.tsx`: the map needs the container's **id** (given the element it returns a map with no methods); the `callback=` of the SDK script does not always fire, so `mappls.Map` is also checked after the script loads; the map's `load` event often never fires, so circles are drawn at once; the `mappls.fitBounds` helper does nothing before that event, so the map's own `fitBounds` is used.
    - The SDK's "a is not defined" error: 0.5 s after start the SDK sends a "visits" log (with the page URL) to `apis.mappls.com/map_v3/?visits`, gets back the text `a` and runs it as a script. In dev this opened the Vite error overlay. Fix (dev only): `window.mapplsLogs = true` before the SDK loads, which the SDK checks to skip that log. Live builds keep the SDK's normal behaviour (the log is sent and the same error shows only in the browser console, no overlay). Checked: no overlay, map loads, no visits request in dev.
    - `leaflet` stays in `package.json` (unused now) so the old map can come back without a package change; the Leaflet CSS rules in `ari-v2.css` are left in place.
    - Free plan limits are not known yet; check the Mappls console usage after testing.
- **QC fixes before commit:** KPI tag wraps instead of overflowing; heatmap cells fixed height (no giant squares when it is full width); journey percent capped at 100; "Latest activity" heading for roles that do not see customer scans.
- Not browser-checked yet. Typecheck and a production build pass.
- **QC round 2 (2026-12-10, owner's browser QC report), fixed and checked in the browser at 1024 and 1440:**
  - Mapping donut showed about 1% for 21%: the API sends counts as strings, so adding them joined the text. Counts are now turned into numbers (also in the `sum` helper used by printed / company totals).
  - Mapped icon looked broken and the journey bar was a blob: the class `tl` clashed with the shared timeline rule `.ari-pg .tl` (padding, scroll). Renamed to `te`.
  - Scans over time line ran out of its card: the chart area now has a fixed 210px row and the SVG fills it.
  - Map: CARTO showed an "API key required" watermark, so the tiles are now standard OpenStreetMap (free, no key, attribution shown, light use only). Cities abroad (Singapore, Dubai, Gulf, neighbours and a few more) are now drawn; the map first frames India plus every drawn city. The India boundary item in §4 still applies.
  - "Backend needed" and "Live" tags removed from the user's view. Printed (KPI and journey step) shows only when the server sends print data. Empty sections (codes per batch, codes by location, QR printing, warehouse stock, customer messages) are now one compact "Coming soon" card at the bottom; the real cards come back by themselves when the data arrives.
  - Journey step renamed "Codes scanned" (KPI stays "Customer scans" = scans). All journey bars teal (Printed amber).
  - Batches table: no sideways scroll (shared table minimum width removed for this card). The count line under lists stays (project rule).
  - Equal card heights in every two-column row; map card fills its row.
  - Latest code activity groups codes made together ("3 UNIT codes for …"), full product names, date on one line; it now sits next to Platform.
  - More space between the header and the filters; header controls centred. "All time" shows as the grey default like the other filters.
  - Insight says it once when the busiest city is also the most suspicious, with a Review link. Greeting shows the user name with a capital first letter (display only).
  - Heatmap: darker weekday labels, legend shows 0 and the highest count per hour; each square still shows its count on hover. Most scanned codes: no cut text, risk badge under the count.
  - Platform: the counts open their pages (Companies, Users, Locations, Products, Batches, when the user has that module). The separate "Users" button is commented out (the Users count opens the page).
  - Auto refresh menu was cut off behind the Insight banner (header and body were on the same layer); the header now sits above the body.
  - **Needs attention removed from view (owner, 2026-12-10)**, commented out in `dashboard-v4.tsx` so it can come back. Its warnings (codes scanned many times or in several cities, expired / expiring batches, Email (SMTP) not set up) no longer show on the Dashboard; codes scanned 6+ times are still in the Insight line, the rest are on Customer scan, Batches and System.
  - Not changed: tablet / mobile (desktop only by project rule).

### Dashboard: decisions so far (code deferred to the end)
- **Keep:** header and company row, 5 KPI cards (Total Products, Active Batches, QR Generated, Mapped Codes, Unmapped Codes), **Scan Locations** (the key section: city-wise customer scans of the company's products), and Mapping Status.
- **Comment out, don't delete** (owner): Active Locations card, Production Distribution, Serialization Velocity, Recent Serialized Code Activity, Live Master Data Stream, Live Database Statistics. Also the page's own search, bell, help and avatar, which are dead controls.
- **New: time filter** (Today, Yesterday, Last 7/30/90 days, This month, Last month, This year, Custom range) plus a Refresh button.
  - ⚠️ The dashboard summary API has **no date parameters**. Backend must add `from`/`to` to the summary endpoint; until then the filter cannot change the numbers.
- **Open decisions:**
  1. Add a frontend list of Indian city coordinates so every scanned city can appear on the map? Today only 12 cities are hard-coded.
  2. Comment out the fake defaults: Mumbai 32k, Delhi 28k…, threat level, devices, last scan and network lines. Show "No customer scans yet" instead.
  3. Company name fallback still says "TracelyTag Industries".

---

## 3. Scope exceptions (approved by owner)

These go beyond a pure UI change and were explicitly approved.

0. **Dark mode removed** from the whole admin panel. The toggle is gone and the app is light only.

1. **New registration fields:** User Full Name, GST Number, Company Address.
   - ⚠️ **These are NOT saved.** The register API (`RegisterBody`) does not accept them, so the backend silently drops them. A backend + DB change is needed (see §4).
2. **New validation:**
   - Mobile: 10 digits starting with 6–9, shown with a fixed "+91" prefix. The number is sent as typed, without "+91".
   - GST: 15-character format.
   - Location: 6-digit pincode, required on Registration and optional (validated only if filled) on Sign In.
   - ⚠️ Non-Indian phone numbers can no longer register.
3. **Location auto-fetch:** now fills the pincode instead of a full address. The value was only written to `localStorage` (`traclytag_login_location`) and is not read anywhere else.
4. **Products list:** client-side column sorting and pagination (10 per page); whole row opens Edit.
5. **Add / Edit Product:**
   - QR calculator "QR codes needed" (display only, not saved).
   - Edit locks changed per owner decision: Company, Serialization mode and MRP locked; Packing ratio editable; request quantities typeable in Edit.
6. **Batches list: real status from the expiry date (owner decision, 2026-11-23).**
   - Before: every batch showed a fixed "Activated" (also in Export XLSX).
   - Now (frontend only, no DB change): expiry date before today → **Expired**, otherwise **Activated**. Only these two states (no "expiring soon").
   - Export XLSX uses the same status.
7. **Date fields can be typed** (`DD/MM/YYYY`) as well as picked; the calendar opens on the current month and has Today / Clear. Same date rules as before.
8. **Searchable product dropdown** on Batches (filter + Add Batch).
9. **"GS1 Aggregation" card hidden** on Add Batch (text was not meaningful).
10. **Generate Codes (owner decisions, 2026-11-23):** Product + SKU in one field; Packaging Level hidden (level stays `unit`); quantity limit 1,00,000 in the form; per-run CSV download has no 5,000 cap; Run tags + newest first; GS1 Standards card and stock photo hidden.
11. **Mapping Code is monitoring only** (owner): admin Map wizard hidden; status popup opened by "View status"; status chips, group by product, refresh.
12. **Customer Scan export (owner, 2026-11-23):** new "Export all scans" + "Export filtered" CSV buttons. Frontend only, uses data the page already loads. Also: Repeated / Suspicious / Multiple cities labels, masked mobile numbers, Top cities instead of the fake map.
13. **Marketed by: Add / Edit as a page (owner, 2026-12-08):** the Add / Edit popup became the page `pages/new-marketed-by.tsx` with two new frontend routes, `/marketed-by/new` and `/marketed-by/:id/edit`. Same fields, same API calls (POST / PUT); no backend change.
14. **No popups for Edit / forms (owner, 2026-12-08, standing rule):** anything that is an Edit or a form must be a page, not a popup or a drawer. Done so far: Marketed by (13), **Users Edit** → new route `/users/:id/edit` (`pages/edit-user.tsx`), **Companies DNS popup** → folded into section 5 of the Edit company page (the globe icon on the list opens that page), **System reset database** → new route `/system/reset` (`pages/system-reset.tsx`). All frontend only: same fields, same API calls, same checks, same messages; the old popup code is kept commented out. Stay as popups: small Delete / Regenerate confirms (AlertDialog), read-only viewers (View codes, batch detail, report detail) and the Customer scan history drawer. The Generate Codes popup and the Mapping Code wizard were already unreachable (Generate is the page `/production/codes/new`; the wizard is hidden, exception 11), so nothing to convert there.


15. **Field format checks across forms (owner, 16/12/2026: "GST, PAN, MSME, CIN are examples; every field with a fixed format gets a check, with auto-fill where the data is already there").** Frontend only; backend not changed (no backend approval), so a direct API call can still save a wrong value.
   - One rule file: `artifacts/traclytag/src/lib/validators.ts`. Rules: GSTIN (15 chars, state code 01–38/97/99, PAN part, check character), PAN (10 chars, 4th letter = holder type), GSTIN and PAN must match, CIN (21 chars), MSME (Udyam `UDYAM-XX-00-0000000` or old Udyog Aadhaar), FSSAI (14 digits, starts 1 or 2), Drug licence (4–60 letters/digits and / - . , ( ) &: formats differ by state), IEC (10 digits or the PAN form, IECs since 2019), GLN (13 digits + GS1 check digit), GS1 prefix (7–11 digits), email, phone (10-digit mobile or landline with STD code; +91 and spaces allowed), pincode, website.
   - Forms: Add / Edit company, Add / Edit marketed by, Add / Edit location, Add / Edit user, Packages → Company details, Sign-up.
   - **Edit rule:** a field is checked only when it was changed, so records saved earlier with an old-format value still save (no surprise data change).
   - **Auto-fill:** a valid GSTIN fills an empty PAN (characters 3 to 12 of the GSTIN), with a small toast.
   - Typing stops at the longest allowed length (GSTIN 15, PAN 10, CIN 21, MSME 19, FSSAI 14, IEC 10, GLN 13). Identifiers are saved trimmed and in capitals; MSME typed with spaces is saved as `UDYAM-XX-00-0000000`.
   - Was: Company form had loose GSTIN / PAN / FSSAI / IEC (digits only) / GS1 checks; Location only GLN length; others none. Old rules are commented out in the code.

16. **Billing → QR codes day by day (owner, 16–17/12/2026; preview `design-previews/billing-qr-codes-v1.html` approved with the read-only backend).** New card on the Billing tab and a new page `/pkg/company/:id/billing/codes`: every Generate press grouped by date with time, product, batch, level, codes, month total after, codes above the pack and their charge; month switch, "Above the pack only", Export CSV. Months with no deal list the codes as "Not billed". New read-only API `GET /api/pkg/companies/:id/codes` (see `BACKEND-HANDOFF.md` Phase 5b). The pack stays per **month** (a daily limit would be a deal change: not done).

17. **Packages flow (owner, 17/12/2026: "code me hi kar", no preview).** Frontend only, same API calls.
   - Review request in 3 steps: **1 Request** (who signed up, what they asked for) → **2 Package and limits** → **3 Prices and validity** (validity, software price, QR code price in its own card). Same approve payload.
   - After Approve the **Machines** page opens as the last setup step: "<company> is approved" (package, valid till, prices set or not) and "Last step: machines (optional)" with **Yes, add a machine** / **No machines, finish setup** (→ Overview), a Setup checklist on the right; empty tables hidden. After a machine is saved the normal page shows with "Finish setup". (17/12/2026 owner: the first version, a grey note above the full page, was confusing.) Machines are not created before approval (a rejected request would leave machines and keys behind; it would also need a backend change).
   - New first company tab **Overview**: package, validity, limits use, prices, this month's QR codes, machines and AMC, extras, money, contract, company Admin; each card links to the tab where it is changed. Opening a company lands on Overview. **Company details is part of Overview** (owner 17/12/2026: "Overview and Company details, both?"): its editable cards (company, tax and licences, GS1 prefix, verify domain, contract) are at the bottom under a "Company details" heading, "Ready to make codes" is in the right column, and the separate tab is gone (its route opens Overview; the old component is kept). Tax and licences: an empty PAN shows the PAN inside the GSTIN and Edit fills it.
   - Billing **Period** picker: financial year (Apr–Mar, default this FY), a month, or all time; filters statements, payments, adjustments and shows billed / paid for the period. Balance due stays all time.

18. **Packages → History (owner, 17/12/2026: "change what needs changing").** Frontend only, the stored history is not changed: entries grouped by day with the time on each row; the automatic "Access updated" entries shown in plain words ("… can sign in now", "… cannot sign in (waiting for approval)") with an "Automatic" label, without the internal "old plan: free/active → enterprise/active" part; the reason on its own line ("Why: …"); filters in flow order (Request, Package, Billing, Machines, Company details); stray timeline dots removed.

19. **Packages QC (owner, 17/12/2026: "9/10 for Super Master, Admin and every user"; decisions A–D = Claude's recommendations, approved; every screen approved; code, do not push).**
   - **A. First month by days (backend, approved):** when a company's first prices start after the 1st, that month's software price and QR pack (price and codes) are charged by days. Station software, machines, AMC, extras and per-code prices are not split. `BACKEND-HANDOFF.md` Phase 5c.
   - **B. One word, "Prices":** every visible "deal / rates" in the live packages screens and client Settings says Prices (Set prices, Change prices, Prices not set). Routes, code names and the API are unchanged; stored history "Deal set from" is shown as "Prices set from".
   - **C. One place for companies:** for the Super Master, Master data → Companies opens the packages Companies screen; the Packages sidebar item and group are commented out. Admins keep the old Companies page. The old `/companies` list stays reachable by address (Delete and Export CSV live there only).
   - **D. Prices required at approval:** Approve stays off until software and code prices are filled, unless "Set prices later" is ticked; "To approve, add: …" shows next to the button.
   - P0 fixes: toasts no longer claim "Email sent" (the server sends in the background); Billing for all companies fits 1366; emails and web addresses break only after @ . /.
   - P1 / P2: approve step 2 compact modules, one numbering, summary shows only what is chosen, one Prices card in step 3; Overview with package + limits in one card, this month in one line, only filled detail fields plus one "Not added" line; Billing tab one card when nothing is billed yet, QR card one line when empty; Companies header compact (more rows at 1366×768), "Active companies" KPI, Requests KPI opens Requests; "Prices not set" amber; ₹0.10 not ₹0.1; client Settings opens Your package (General tab hidden for company users, no tab bar with one tab), Contract card only when filled, plain subtitle per role.
   - To reach 9/10 (owner 18/12/2026 "take it to 9", approved, backend in new packages routes only): the client dashboard greets by the full name from sign-up (`GET /pkg/my/package` returns `fullName`); a plain sign-up website is no longer saved as the verify domain (only verify.*; the website is kept in the request history and shown in Requests); "Verify domain added" ticks only for verify.*; Company details on the Overview is one card with five parts; Export CSV on the Companies list; Delete company at the bottom of the Overview (same DELETE API). Tests: pkg-write-test 115/115, pkg-client-api-test 22/22, pkg-billing-test 32/32, qr-codes-test 24/24.
---

## 3a. Roles & access (owner decisions, 2026-11-28)

> **16/12/2026 (owner): the `master` role is removed.** Only Super Master, Admin, Manager and Operator remain. Everything below that says "Master" now applies to Super Master only. Taken from Dhyey's production code (`original-production-dhyey-code-`) and applied to the whole current code, the Packages screens included. In the code every `master` check became `super_master`; role options, labels and the demo `master` user are commented out, not deleted. Old `master` rows in the database are handled by the 3-supermaster step (A2), which ships in the same push.

**Roles in the code:** `super_master`, `master`, `admin`, `client_admin` (shown as **Manager**), `operator` (exists in the code, not offered in the user form). Masters see every module; Admins and Managers see the modules ticked on their user (`users.enabled_modules`); some modules also need a plan (Free / Standard / Enterprise).

**Who is who**

| Role | Who | Scope |
|---|---|---|
| **Super Master** | ARIONTRA owner | Whole platform: all companies, plans, System settings |
| **Master** | ARIONTRA team (onboarding, support) | All companies; no destructive actions |
| **Admin** | Client company owner / IT head — **the person who signs up** | Own company only: company details, users, all modules of its plan |
| **Manager** | Client company staff (production, QA) | Own company; only the modules the Admin ticks |
| **Operator** | Line operator | Mapping app / device only, not the admin panel |

**Access by module** — ✅ full · ✏️ own company only · 🔧 Admin ticks it per user · ❌ hidden

| Module | Super Master | Master | Admin | Manager |
|---|---|---|---|---|
| Dashboard | ✅ all companies | ✅ all companies | ✏️ | 🔧 |
| Products, Batches, Generate Codes, Mapping Code, Customer Scan, Summary, Reports | ✅ | ✅ | ✏️ (plan permitting) | 🔧 (plan permitting) |
| **Companies** | ✅ add / edit / **delete** | ✅ add / edit, **no delete** | ✏️ **edit own company only** ("My company"); no add, no delete | ❌ |
| Marketed By | ✅ | ✅ | ✏️ | ❌ (today; can be opened later) |
| **Users** | ✅ all, can create Masters | ✅ Admins / Managers of any company | ✏️ Admins / Managers of own company | ❌ |
| Locations | ✅ | ✅ | ✏️ | 🔧 |
| Profile, Support | ✅ | ✅ | ✅ | ✅ |
| Settings | ✅ | ✅ | own company settings | ❌ |
| System | ✅ (only role) | ❌ | ❌ | ❌ |

Rules: a role that cannot use a module does not see it; a plan that does not include it shows it **locked** with an upgrade link (as today). Hiding a button is never the only protection — the API must refuse too.

**Checked against the code (2026-12-08): what the API and sidebar really do**

| Page / action | Super Master | Master | Admin | Manager | Operator |
|---|---|---|---|---|---|
| Dashboard, Products, Batches, Generate codes, Customer scan, Summary, Reports, Locations | ✅ always | ✅ always | 🔧 ticked | 🔧 ticked | 🔧 ticked |
| Mapping code | ✅* | ✅* | 🔧* | 🔧* | 🔧* |
| Companies | add / edit / delete | add / edit | edit own company only | ❌ | ❌ |
| Marketed by (sidebar) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Users | ✅ | ✅ | ✅ own company | ❌ | ❌ |
| Settings: change the system switches | ✅ | ❌ | ❌ | ❌ | ❌ |
| System page, "Login as" | ✅ | ❌ | ❌ | ❌ | ❌ |
| Assign a plan | ✅ | ✅ | ❌ | ❌ | ❌ |
| Official GS1 mode on Add product | ✅ | ✅ | ✅ | ✅ | ❌ (owner 2026-12-08; was Super Master only; the API accepts it from any role) |

\*hidden for everyone while the Settings switch "Hide Mapping Code" is on (default). Master and Super Master skip the sign-in OTP. Master / Super Master ignore the module ticks (see `requireModule`).

**Findings (not changed; backend items for §4):**
1. **Manager and Operator are the same in the API** (both blocked from Users and Companies, everything else by tick). The role is only a label. (The table above from 28 Nov says Operator is "mapping app only"; the code lets an Operator open the panel.)
2. **The plan lock in the sidebar never shows**: an item only appears when its module is ticked, and a ticked module counts as allowed (`isPlanSufficient || userModules.includes`). The server does not check the plan either.
3. **An Admin can tick modules for every user of the company, himself included**, so ARIONTRA cannot limit a company by ticks.
4. **Marketed by API has no module check** (already in §4).
5. The GS1 restriction was frontend-only; the API never checked it.

**UI changes made from this (owner "A", 2026-12-08, no new data):**
- **Users → Edit:** module boxes that do nothing for the role (Users and Companies for Manager / Operator) are greyed out with a note; the saved value is not touched.
- **Users → Add user:** new section "Access" with the same module boxes (same `enabledModules` field the API already takes), starting ticked with the usual pages for the role (`lib/user-modules.ts`): Admin = all 11; Manager = Dashboard, Products, Locations, Batches, Generate codes, Mapping code, Customer scan, Summary, Reports; Operator = Dashboard, Products, Batches, Generate codes, Mapping code. Was: every module for every role. The person adding can change the ticks. Not shown for Master / Super Master.
- **Add product:** the Standardized / Official GS1 choice is now visible to Super Master, Master, Admin and Manager, with the note "Cannot be changed after saving" (Edit product locks it). Operators still see Standardized only.

**On/off switches (where they live)**

| Where | Switch | Default |
|---|---|---|
| Settings, whole system (Super Master only; saved in the database) | Email OTP at sign-in · Email OTP for customers · Verify link inside DataMatrix codes · Show packaging hierarchy in Add product · Show packaging level in Generate codes · Show Mapping code in the sidebar · Confirmations before saving a section (dropdown) | OTP on, customer OTP on, DataMatrix link off, packaging hierarchy **off**, packaging level **off**, Mapping code **off** (the switches are now worded "Show …", so On = shown; the saved values are unchanged) |
| Settings, this browser only | Show developer and demo options on login · Show Microsoft and GitHub sign-in · Show recent serialization on the dashboard | developer options **on**, Microsoft / GitHub **on**, recent serialization **on** |
| Users → Edit, per user | Can sign in · the 11 module boxes (each shows its name and one line of what it opens) | all ticked |

*Naming rule (owner, 2026-12-08): every switch says what it does in plain words, On always means the feature is on or shown (no "Hide …" switches), shows an On / Off word next to it, and a chip says who it affects (All users / This browser only). Module boxes use the same names as the sidebar.*

**Sign-up (login page → Company Registration)**
- Creates the company (plan **Free**, status Active, no expiry) and its first user, and logs the user in straight away (no email check, no approval).
- The user is now an **Admin** of that company (was **Manager**, which could not even open its own company page).
- The Admin that sign-up creates gets all 11 modules (database default). Users added from Users → Add user now start with the usual pages for their role (see the checked-against-the-code section above).
- Users an Admin creates log in on the same Sign In page with the username/email and the password the Admin typed (OTP too when the setting is on).

**API changes made (owner exception: "fix it in the API", 2026-11-28)**

| File | Change | Why |
|---|---|---|
| `routes/auth.ts` (register + passkey register) | New user role `admin` instead of `client_admin` | The person who signs up owns the company |
| `routes/companies.ts` `POST /companies` | Master / Super Master only (was + Admin) | An Admin could create a company it could never see |
| `routes/companies.ts` `DELETE /companies/:id` | **Super Master only** (was Master, Super Master and Admin of that company) | Deleting a company deletes all its products, batches, codes, users and scans |
| `routes/users.ts` all `/users` routes (except own profile and impersonation) | Managers and Operators get 403 | A Manager could create an **Admin** and take over the company |
| `routes/users.ts` `PUT /users/:id` | Non-masters cannot change a user's company | An Admin could move users into another company |
| `components/layout/AppLayout.tsx` | "Users" menu item only for Master / Admin | Matches the API |

**Still open — needs a decision or backend work**
1. 🔴 **Anyone can become Super Master with one word.** `middlewares/loadUser.ts` accepts `Authorization: Bearer <anything>`: a token containing "supermaster" logs in as the Super Master, "master" as Master, "admin" as `demo_admin`, anything else as `demo_op`. No password. The mobile app uses this (`MOBILE_API_SYNC_GUIDE.md` lists the tokens `master`, `demo_admin`, `demo_op`). **Fix:** real per-device API tokens (the `companies.api_key` column already exists), and until then allow this only when an explicit env flag is set in development. **Owner (2026-11-28): leave as is in this branch; the backend team will fix it.**
2. 🔴 **Cookie secret falls back to `"dev-insecure-secret"`** when `SESSION_SECRET` is not set (`lib/session.ts`, `app.ts`). The login cookie is only the signed user id, so with the default secret anyone can forge a login as any user. Make sure production sets `SESSION_SECRET` (and refuse to start without it). **Owner: backend team to handle.**
3. **Plan limits are only in the UI.** The API checks modules, not plans, so a Free company can call code generation directly. Enforcing it needs an endpoint → plan list first: several pages share APIs (e.g. Mapping Code, a Standard page, calls `/reports/product` under the Enterprise "reports" module), so a blunt check would break Standard companies.
4. **Verify new sign-ups?** Today anyone can create a company. Options: (a) email OTP before the company is active, (b) ARIONTRA approval (e.g. GSTIN check) while the company stays "Pending" with only Dashboard and My company open. Owner to decide.
5. **Sign-up data:** the website is saved in `address`; full name, GST number and the real address are not saved (see §3 item 1 and the Companies section).
6. **Better user invites:** Admin enters name, email and role; the user gets an email link to set their own password (the reset-password flow exists). Admins should not know other users' passwords.
7. **Manager modules:** the frontend still shows the modules ticked on the user; Admins should only be able to tick modules their plan includes.

## 4. Needed from other teams

### Backend / API
- [ ] Add `fullName`, `gstNumber`, `companyAddress` to `RegisterBody` (OpenAPI spec → regenerate clients), the `/auth/register` route and the DB schema. Until then these fields are collected but not stored.
- [ ] Decide whether to store the location pincode.
- [ ] **Security:** the simulated OTP is shown to every user in a toast ("OTP sent! (Simulated: …)"). It must be removed before going live.

- [ ] **India map boundary is wrong (important, legal risk in India).**
  - The dashboard map uses `src/assets/india_states.json`, which comes from GADM-style international data. It shows Jammu & Kashmir/Ladakh cut off (PoK and Aksai Chin missing).
  - Publishing a map that does not match the official Survey of India boundary is a legal and reputational risk in India.
  - Fix: replace the map data with an official-boundary file, for example `india-soi.geojson` (Survey of India via Datameet, CC-BY-SA 2.5 / ODbL, attribution needed) or `india-composite.geojson` (CC-0), both from https://github.com/datameet/maps/tree/master/Country.
  - The Dashboard redesign preview already uses `india-soi.geojson`.
  - The switch is done in the Dashboard code commit, because the current file also holds the state shapes used by the ECharts map.

- [ ] **Dashboard v5 scan map: switch the map tiles before going live (legal, 2026-12-10).** The v5 map uses OpenStreetMap tiles (CARTO before QC round 2), which do not show the Survey of India boundary. The OpenStreetMap tile server is also for light use only. Use Google Maps (region India) or Mappls, both need an account and an API key from the owner.
  - 2026-12-10: owner chose **Mappls**; the map code now uses the Mappls Web SDK with the key from `.env.local`. Browser-checked with the key on 2026-12-10. Still open: the key's domain restriction, and the same key in the live server's environment (`VITE_MAPPLS_KEY` at build time).
- [ ] **Dashboard v5: data the new sections wait for (2026-12-10).**
  - Per batch: codes, mapped, not mapped (e.g. add `codes`, `mapped` to the batch list or a `batchMapping` list on `/api/reports/dashboard`).
  - Printing: printed count per batch and per factory, with time (`batchStats.printed` already planned; a factory per print is new).
  - Warehouse stock per warehouse and product (no table today).
  - Customer queries and suggestions from the scan page (no table or route today).
  - Pincode-level map: send `zipCode` in `/api/codes/scans` events and a position (lat / lon) per pincode, e.g. from a pincode table. Precise customer locations are personal data (DPDP Act): show them only aggregated.

- [ ] **Product edit locks (owner decision, updated 2026-11-22). Backend must enforce them.**
  - After a product is created, **only these can be edited:** SAP Description, Caution Logo, **Packing ratio (`l1Size`, `shipperSize`)**, Product Logo, Label PDF.
  - **Everything else is locked:** Product Name, SKU ID, GTIN, MRP, Company, Serialization mode (GS1 / non-GS1), Unit, Weight value/unit, Marketed By, Registration No, HSN Code and antidote text.
  - Why: batches and codes reference the product *live* (no snapshot). Editing name, MRP or GTIN rewrites the history of codes that are already printed, and changing company or serialization mode breaks code formats.
  - The redesigned edit form already follows this. `PUT /api/products/:id` still accepts **every** field: the API must reject changes to locked fields.
  - ⚠️ **Packing ratio is editable by owner decision, but it is risky:** if it changes after codes were generated, existing shipper/pallet mappings and reports no longer match the product. Suggested backend rule: allow changing `l1Size`/`shipperSize` only while the product has no generated codes, or store the ratio per batch.
  - Future (if MRP revisions are needed): store MRP per batch instead of editing the product.
  - Related: `DELETE /api/products/:id` cascades to all batches and codes (`onDelete: cascade`). The UI has no delete button today; keep it that way unless the backend blocks deletion of products that have codes.

- [ ] **Product fields shown in the form but never saved** (existing behaviour, not changed by the redesign): Antidote statement, Leaflet PDF, Shipper request and Pallet request quantities. They live only in page state. Either connect them to the API/DB or hide them.

- [ ] **Packaging field meaning mismatch:** the API/DB describe `l1Size` as "units per 1st level inner pack" and `shipperSize` as "2nd level packs per shipper", and there is an `l2Size` the form never shows. The form uses `l1Size` = QR codes per shipper and `shipperSize` = shippers per pallet. Please align the schema descriptions (or the form) so both mean the same thing.

- [ ] **Expired batches are not blocked anywhere (owner asked to flag this, 2026-11-23).**
  - Checked in `api-server/src/routes/codes.ts`: `POST /api/codes` (generate codes) and `POST /api/codes/:id/map` (mapping) never look at the batch expiry date. A batch whose expiry date has passed can still get new codes and be mapped.
  - Batch create (`POST /api/batches`) also does not check that expiry is after the manufacturing date (only the date picker in the UI does).
  - Suggested backend rule: reject code generation and mapping when `batch.expiryDate < today` with a clear error (e.g. "Batch IN-2026-OCT-0100 expired on 30 Jun 2025"), and validate `expiryDate >= mfgDate` on create/update.
  - UI side (redesign): the Batches list now shows **Expired** for these batches (see §3). The Generate Codes page can also hide or disable expired batches in its dropdown once the backend rule exists.

- [x] **Batches are never edited or deleted (owner rule, 2026-11-23). Already enforced. Nothing to do.**
  - Backend: `PUT /api/batches/:id` and `DELETE /api/batches/:id` already return 403 ("Batches cannot be edited/deleted once created").
  - Frontend: there is no edit route and no delete button. The redesigned Batches list has no edit/delete action and rows do not open anything.
  - `pages/production/new-batch.tsx` still contains old edit-mode code (section save buttons, `PUT` calls). It is unreachable (no route) and the API rejects it anyway. It is left untouched (no removal of code); the redesign only styles the Add batch form.

- [ ] **Batch "Facility location" is shown but never saved** (existing behaviour): it lives only in page state and is not in the create payload. Either add it to `POST /api/batches` + DB, or hide it.

- [ ] **Code generation limit: API allows only 5,000 per request (important).**
  - `lib/api-spec` (`GenerateCodesBody.quantity.maximum: 5000`) and the generated `generateCodesBodyQuantityMax = 5000`. The old form said 50,000, so anything above 5,000 already failed.
  - Owner wants **1,00,000 per request**. Needed: raise the max in the OpenAPI spec (regenerate clients) and **insert codes in chunks** in `POST /api/codes` (e.g. 5,000 rows per insert) — one insert of 1,00,000 rows exceeds PostgreSQL's 65,535 bind-parameter limit and will fail.
  - Until then the form accepts up to 1,00,000 but requests above 5,000 return the API error (shown as a toast).
- [ ] **Downloading very large runs:** the CSV download now asks `/api/codes` for all codes of a run in one response (up to 1,00,000 rows). Consider streaming or paging on the server for big runs.
- [ ] **View codes popup renders up to 5,000 barcodes at once** (`limit=5000`, unchanged). Large runs can make the browser slow. Suggest paging ("Load more") in a later UI pass or a server-side page size.

- [ ] **QR → shipper → pallet links are not stored.** `codes` has only `mapped`, `mappedAt`, `mappedByUserId`, `locationId`. There is no parent/child link, so "which 12 QR are in shipper X" cannot be shown. Please confirm where the mobile app / mapping device / EXE saves the aggregation, and expose shipper/pallet counts and printed/verified counts per batch (the owner says this comes from the EXE). The Mapping page will add those columns once the API has them.
- [ ] **Mapping status popup loads all codes of a batch in one request** (`/api/codes?batchId=…&limit=1000000`). For very large batches consider server-side paging.
- [ ] **Customer scans: QR is sent only as the last 6 characters** (`...ABC123`), so the export cannot contain the full serial. Expose the full serial (or code id) in `/api/codes/scans` if the brand needs it in the CSV.
- [ ] **Customer scans: pincode is stored (`zipCode`) but not returned** by `/api/codes/scans`. Add it if the page should show or filter by pincode (to be decided with the public verify page).
- [ ] **Customer scans: no paging on the server** — `/api/codes/scans` returns every scan of the company in one response, and `scanDate` is a text field ("15 Jun 2024"), so date filtering happens in the browser. Fine for now; needs server paging + a real date column as volume grows.

- [ ] **🔴 Product details must be SAVED and SHOWN — everything entered in the admin (owner requirement, 2026-11-23).**
  - Owner rule: every product detail added in the admin must be stored in the DB and shown on the customer verify page (except packing ratio / shipper / pallet).
  - **Entered in the admin but NEVER saved** (page state only, lost on save): **Antidote statement**, **Leaflet PDF**. Add columns to `products` + `POST/PUT /api/products` + OpenAPI.
  - **Saved but NOT sent by the verify API** (`GET /api/codes/public/:serial`): `skuId`, `unit` (packaging type), `weightValue` + `weightUnit`, `hsnCode`, `cautionLogoUrl`, `labelPdfUrl`. Add them to the select.
  - **Product logo is never sent:** the verify API returns `productLogoUrl` as a hard-coded SQL `null` (comment says "older deployed database"). Return `productsTable.productLogoUrl`.
  - **Company website not sent:** add `companiesTable.companyUrl` to the verify response so the page can show "Made by … · <website>".
  - **Company has no logo field.** The white-label page has no brand logo for the company itself; today it can only use the product logo or the company initials. Add `companies.logoUrl` (+ upload in Company settings) if the owner wants a company logo.
  - Until this is done the redesigned page **hides** missing fields (no "N/A").
- [ ] **🔴 Customer city is guessed wrongly by the server.** `getCityFromZip()` in `api-server/src/routes/codes.ts`:
  - only knows 7 city names and 7 pincode prefixes;
  - **any other 6-digit pincode is saved as "Singapore"** (e.g. 302001 Jaipur → Singapore);
  - unknown text gets a **random city** from Mumbai / Singapore / Dubai / New Delhi / Pune (string hash);
  - a full address uses its first comma part (often a street/area, not the city).
  - So every city already stored in `customer_scans` (Customer Scan page, Dashboard scan map) is unreliable. Fix: accept `city` and `pincode` as separate parameters and store them as sent (or use a real pincode lookup). The redesigned page sends `"City, Pincode"` meanwhile, which the current function parses correctly. Old rows cannot be fixed.
- [ ] **Customer email is sent but not stored** (`logCustomerScan` ignores it). Store it, or stop asking for it.
- [ ] **Email OTP can be skipped** (owner accepted "email optional"): OTP only runs when an email is typed. If OTP must protect every scan, the backend needs another factor (e.g. mobile OTP).
- [ ] **Custom company domains (white-label) need hosting setup:** each client domain (or subdomain) must point to the app with SSL, and `companies.companyUrl` must be filled, otherwise the QR link falls back to the ARIONTRA domain. Infra task, not UI.
- [ ] **Every submit counts a scan:** `GET /api/codes/check/:serial` (page open) only reads, but each verify call (`GET /api/codes/public/:serial`) writes a scan and increments the counter. If the same customer submits twice (e.g. "Try again" after a network error), a genuine pack turns "Repeated". Suggest counting once per code + mobile within a short window. (Corrected 2026-11-23: an earlier note said page open/refresh counts; it does not.)

- [ ] **Marketed By:** (1) products store the marketed by name as text; store `marketed_by_id` (or update products on rename) so a rename does not leave old names; (2) `DELETE /marketed-by/:id` should warn or block when products use the name; (3) add `requireModule("companies")` to `/marketed-by`; (4) reject a duplicate name in the same company.

- [ ] 🔴 **`GET /api/system/info` returns all environment variables** (DB URL, `SESSION_SECRET`, `SMTP_PASS`). Send only a safe list (Node version, uptime, memory, a few non-secret keys).
- [ ] 🔴 **Login-page "Hide developer & demo options" is per browser (localStorage).** Move it (and "Hide SSO") to `/api/system-config` so it applies to everyone; until then Demo Credentials show to all visitors.
- [ ] **Company API key is never checked.** Either use it (e.g. `X-Api-Key` on partner endpoints) or hide the API key tab. Sending it as `Authorization: Bearer` today logs the call in as `demo_op`.
- [ ] **Support widget** saves every check as a customer scan ("WidgetScan", 9999999999). Add a widget flag or a lookup-only endpoint.
- [ ] **Locations:** contact person, email, country, ZIP and licence no. have no DB columns. Add them or keep them hidden.
- [ ] **Settings save errors** are swallowed (`catch {}`); return an error so the UI can show it. (Owner, 2026-11-29: the redesign keeps this as it is for now.)
- [ ] **Settings access:** the page and its saves are Super Master only, but §3a says Master gets Settings and Admin gets "own company settings". Needs a backend decision (per-company settings do not exist today); the UI keeps Super Master only (owner, 2026-11-29).

### Codes, printing and shipper / pallet aggregation (owner walkthrough, 2026-11-28)

Not UI work: nothing below was changed by the redesign. It records how the system works today (checked in the code), what is wrong, and what has to be built.

**How the line works (owner)**
- Two services: **non-GS1** (client has no GTIN; ARIONTRA makes the codes) and **GS1** (client has a GTIN and its codes follow GS1).
- Unit level: a TIJ / Domino printer prints a DataMatrix on each pack from a spreadsheet (one row per code: code string + Batch No, MFG, Exp Date, MRP). Scanning it with a phone must open the customer verify page.
- Shipper: holds a fixed number of packs (example label: `01 × 144 × 10 × 10 NOS` → 144 packs per shipper). Its label has SSCC, GTIN, batch, mfg/exp, count, "Shipper No. __ of __", weights, and two GS1-128 barcodes.
- Pallet: holds shippers (example: Shipper Count 140). Label has SSCC, "Pallet No. __ of __", weight. A pallet is not mapped itself; scanning its barcode shows its shippers, scanning a shipper shows its packs.

**What the code does today**

| Where | What is produced | File |
|---|---|---|
| Stored code (`codes.rawString`) | GTIN product: `01<GTIN>21<serial><GS>10<batch><GS>11<mfg><GS>17<exp>`. No-GTIN product: `10<batch><GS>11<mfg><GS>17<exp><GS>21<serial>`. Serial = 9 random characters. | `api-server/src/lib/gs1.ts` |
| Separator | `FNC1 = "<GS>"` — the **4-character text** `<GS>`, not the GS / FNC1 control character (ASCII 29). | `gs1.ts` line 3 |
| SSCC (shipper/pallet) | `1` + 7-digit company prefix + **9 random digits** + check digit. | `gs1.ts` `generateSsccCode` |
| Per-run CSV download (Generate Codes) | Columns: Serial Number / SSCC, Level, Raw GS1 String (with the `<GS>` text), Created At, Mapped, Location. **No verify URL, no Batch/MFG/Exp/MRP columns.** | `pages/production/codes.tsx` `handleDownloadBatch` |
| DataMatrix shown in the admin (View codes) | URL mode OFF: `gs1datamatrix` (proper GS1, FNC1) — also used for no-GTIN codes. URL mode ON: plain `datamatrix` of `<companyUrl or site>/code/<GSTIN-BATCH-DDMMMYY-DDMMMYY-SERIAL>`. | `codes.tsx` `DataMatrixCanvas`, `getCustomFormattedCodeLink` |
| URL mode | One system-wide setting (`datamatrixUrlMode`), not per product or per company. | `hooks/use-datamatrix-url-mode.ts` |
| Shipper/pallet codes | Only created when Generate Codes uses level `shipper`/`pallet` (that field is now hidden; every new code is `unit`). No QR → shipper → pallet link is stored. | `routes/codes.ts`, `lib/db/src/schema/codes.ts` |

**Problems found**
1. **`<GS>` is text, not FNC1.** If the printer template does not turn `<GS>` into FNC1, every printed GS1 code is a non-GS1 DataMatrix (`]d1` instead of `]d2`), which a GS1 scanner rejects (ISO/IEC 15424). **To check now:** scan one printed pack with a GS1 scanner app; it must report `]d2` and FNC1 separators.
2. **The verify URL and the GS1 data are never in the same code.** URL mode ON → plain DataMatrix with a custom URL (phone opens the page, but it is not GS1). URL mode OFF → GS1 data only (a phone camera shows text and opens nothing). A GS1 client who also wants customer verification cannot get both today.
3. **No-GTIN codes are written in GS1 form but are not valid GS1.** GS1 requires AI (21) serial to go with AI (01) GTIN. These codes look like GS1 without being GS1.
4. **The download is not the printer file.** The printer sheet needs the code string plus Batch No, MFG, Exp Date, MRP columns (and the URL for customer scans). The CSV has none of these, so the printer file is being made by hand somewhere. To confirm with the team: which file actually goes to the printer.
5. **SSCC numbers can repeat.** The 9-digit serial reference is random (10⁹ values). With tens of thousands of shippers a repeat becomes likely; the insert then fails because `raw_string` is unique. SSCCs must come from a per-company counter.
6. **No aggregation data.** There is no table linking packs → shipper → pallet, so "which packs are in shipper X", "Shipper No. 12 of 40" and the Summary report cannot be produced.

**What to build**

| # | Work | Who |
|---|---|---|
| 1 | Code format chosen **per product** by its existing Serialization mode: **GS1** → GS1 Digital Link URL `https://<company domain>/01/<GTIN>/21/<serial>?10=<batch>&17=<YYMMDD>` (phone opens the verify page, GS1 scanners read the data) or a `]d2` GS1 string where no web page is needed; **non-GS1** → plain DataMatrix with the verify URL, no GS1 AIs. | Backend |
| 2 | Real FNC1 / GS (ASCII 29) in GS1 strings, or a printer-specific token agreed with the printer template — tested on a printed pack. | Backend + printer setup |
| 3 | Verify page accepts the new URL form (`/01/<GTIN>/21/<serial>` as well as `/code/<…>`). | Backend + UI |
| 4 | A **printer export** in the exact column layout the TIJ template uses (code string, URL, Batch No, MFG, Exp Date, MRP). | Backend (UI adds the button) |
| 5 | **On-demand shipper SSCC:** when the line has scanned N packs (N = packing ratio, e.g. 144), the server issues the next SSCC from a per-company counter, links the N pack codes to it, and returns the label data; the EXE prints the label. Same for pallets after M shippers (e.g. 140). | Backend + EXE |
| 6 | Aggregation table `parent_code_id, child_code_id, level, station, created_at`, plus: partial last shipper, label reprint (same SSCC), unpack (remove links). | Backend + EXE |
| 7 | Copy the packing ratio onto the batch when its first codes are generated, so a later product edit does not change a running batch. | Backend |
| 8 | Label data from the system: "Shipper No. X of Y" where Y = packs in the batch ÷ packing ratio (rounded up); `(02) GTIN + (37) count + (10) batch` barcode only for GS1 products. Weights stay manual until a scale is connected. | Backend + EXE |
| 9 | `companies.companyPrefix` must be filled for every GS1 client (needed for SSCC). | Admin data |

Do **not** pre-generate shipper codes when a product is added or edited: they belong to a batch, the real count is only known on the line (rejects, partial last shipper), and unused SSCCs are wasted.

### Reports v2 — meaningful reports (owner approved the direction, 2026-11-28)

**Why:** the operational pages answer "what is happening now". Reports must answer what a brand owner pays for: *where are fakes, what happened to a batch, how much did we produce, where do we sell* — over a period, across modules, as a file they can send (CSV and PDF). Rules: company-scoped, real data only, every report exportable.

**Reports, in priority order**

| # | Report | Answers | Built from | New API (all take `from`, `to`, `productId`; company-scoped) |
|---|---|---|---|---|
| 1 | **Brand protection** | Where are copies of my product? | `customer_scans`, `codes`, `products`, `batches` | `GET /api/reports/brand-protection` → totals (scans, codes scanned, repeated 2–5, suspicious 6+, codes seen in 2+ cities, **unknown codes scanned**), by month, by city, by product, top 20 suspicious codes with their scan history |
| 2 | **Batch trace** (recall / regulator) | Give me the full story of batch X | `batches`, `codes`, mapping fields, `customer_scans`, later the aggregation table | `GET /api/reports/batch-trace/:batchId` → batch + product, generation runs, mapped count + first/last mapped + by location, shippers expected/done (after aggregation), customer scans (count, cities, repeated, suspicious), event timeline. UI: one-page "batch passport" with **Export PDF** |
| 3 | **Production summary** | How much did we make this month? | `codes.created_at`, `codes.mapped_at` | `GET /api/reports/production?groupBy=day\|week\|month` → series of generated / mapped per period, by product, and the same numbers for the previous period (for "vs last month") |
| 4 | **Audit log** (today's Mapping log, completed) | Who mapped what, when, where? | `codes` mapping fields, `users`, `locations` | Extend `GET /api/reports/marked-by` with `from`, `to`, `userId`, `locationId`, `productId`, `page`, `pageSize` → `{ rows, total }` (today: latest 500, no filters) |
| 5 | **Market reach** | Where do customers scan my product? | `customer_scans` city / state | `GET /api/reports/market` → by state, by city, by month; UI map with the official India boundary (see Dashboard note) |

**Must be fixed first (otherwise the reports are wrong)**
1. **Customer city** — store `city` and `pincode` as sent, plus `state` (pincode lookup); stop `getCityFromZip()` guessing ("Singapore"). Reports 1 and 5 depend on it.
2. **Unknown codes** — today a scan of an unknown code inserts a placeholder code under the **first product in the database** (any company). Store these in their own table (`unknown_code_scans`: raw code, host/domain, customer fields, time) and attach them to the company by the domain the page was opened on. Report 1 depends on it.
3. **Real scan date** — `customer_scans.scan_date` is text ("15 Jun 2024"); filter and group on `created_at` instead.
4. **Indexes** for period queries: `codes(created_at)`, `codes(mapped_at)`, `customer_scans(created_at)`, `customer_scans(code_id)`.
5. **Batch trace shippers** need the aggregation table (§4 "Codes, printing and shipper / pallet aggregation").

**UI (frontend, after the APIs exist):** Reports page becomes a list of report cards (1–5); each report has period picker (This month / Last month / Last 90 days / Custom), product filter, summary boxes, one chart, one table, **Export CSV** and **Export PDF** (print-friendly page). The three current tabs stay until v2 replaces them.

### Product / Dev team: answers needed
- [ ] Does the `passkeys` table have any rows? If yes, real users sign in with passkeys, so "Sign In with Passkey" must stay reachable for them.
- [ ] Does any device or app outside this repo (for example the mobile app in `MOBILE_API_SYNC_GUIDE.md`, or scanners and terminals) use the device-code login (`/api/auth/device/*` + `/activate`)? If yes, `/activate` must stay.
- [ ] Rename the remaining visible "TracelyTag" / "TraclyTag" texts to "ARIONTRA" on redesigned screens? Text only, owner to approve. Known places:
  - the Reset popup ("TracelyTag Security Protocol");
  - the Passkey popup ("RP: TraclyTag");
  - the Activate page ("your TraclyTag account");
  - the "Feature Locked" popup ("TracelyTag website").

---

## 5. Planned: hide, don't delete

The owner wants these hidden for now, to be brought back only if needed. The plan is to put them behind the existing developer-options switch (`useDevOptionsVisibility`, hidden by default), so no code is deleted and it is fully reversible.

| Item | Today | Plan |
|---|---|---|
| Sign In with Passkey | already dev-only | keep dev-only |
| Device Sim / Device Code drawer | already dev-only | keep dev-only |
| "Use Passkey" on Company Registration | **visible to everyone** | move behind dev options, after the §4 answers |
| `/activate` route | reachable by URL, no menu link | keep the route (removing it = removing functionality); decide after the §4 answers |

---

## 6. Existing bugs found (NOT fixed: outside UI scope)

Found while redesigning. Reported here for the dev team.

- **OTP inputs:** typing into a box out of order shifts the digits (string split/join).
- **Forgot Password popup:**
  - "Update Password & Sign In" only closes the popup and pre-fills the username; it does not sign in.
  - One eye icon toggles both password fields.
  - "Contains numbers and letters" is shown but not enforced.
  - `forgotPasswordSuccess` is stored but never shown.
- **Device Code drawer:**
  - Closing it with X or the backdrop does not stop polling; only "Close Terminal" does.
  - The link always shows `/activate`, because the API's `verification_uri` is only logged.
- **Activate page:**
  - "Requested By: Smart Terminal Simulator" is hard-coded.
  - The device status returned by the API is never used.
  - The 8-character toast can never show, because the button stays disabled until 8 characters are entered.
- **App Shell:**
  - The "Feature Locked" popup can never appear, because locked items are already filtered out of the list.
  - On `/reports` the header hides username, role and Log out.
  - "Create Tenant" and the bell show for every role.
  - "Deployments" and "Health" do nothing.
  - The upgrade link is hard-coded to `localhost:5000/pricing`.
  - The impersonation banner says "client admin" while the badge says "manager".
- **Customer verify page (existing):** "Verify Another Package" re-opens the form for the same code and logs another scan; footer links (Contact Support, Privacy Policy, Report Issue) go to `#`; "SCAN SESSION #TT-…" and "AES-256 BIT" lines are decoration; "Location Access" toggle is not sent anywhere; the result screen says "Verified dynamically via TraclyTag GS1 Registry".
- **Login status line:** "GLOBAL SYSTEM STATUS: NOMINAL" and "TZ: UTC+00:00" are hard-coded text, not real status.
- **Fresh database (found 14/12/2026, final QC):** the start-up migration (`lib/db/drizzle/0000_*.sql`) has no `marketed_by` table, so on a new empty database `/api/marketed-by` returns 500 until `drizzle-kit push` is run.
- **Leaflet PDF (Add product):** the upload never reached the product (no field for it), so it showed "uploaded successfully" and was then lost. Hidden in the UI (commented out) until the backend stores it.
- **Add product caution logo:** a new product starts with "Flammable" chosen. Kept as it is (it is the saved default); owner to decide if it should start with none.

---

## 7. How to test locally (before merge)

1. Check out `ui-redesign`, run `pnpm install`, then start the frontend and API as usual.
2. **Sign In:**
   - Log in with a demo user. Turn on dev options to see the demo credentials.
   - Try a wrong password and check the error toast.
   - Type a 4-digit Location and check the pincode error.
   - Leave Location empty and check that login works.
3. **Registration:**
   - Submit the form empty and check that every field shows its error.
   - Register a new company and check that the account is created and you are redirected.
4. **OTP:** log in as a user with OTP enabled:
   - typing moves to the next box and Backspace moves back;
   - the timer counts down;
   - Resend Code stays disabled until the timer reaches 0:00;
   - Verify signs in and Cancel returns to Sign In;
   - the digit cells and the ring in the illustration follow the typed code and the timer.
5. **Forgot Password popup:**
   - Step 1 sends instructions and moves to step 2 (the progress bar fills).
   - In step 2, the button stays disabled until both passwords match (minimum 6 characters).
   - "Didn't get code? Resend" goes back to step 1.
   - "Open Reset Page" opens `/reset-password` in a new tab.
6. **Reset Password page:**
   - The page opened without a token shows the code field; with `?token=…` the field is hidden.
   - The rule ticks turn green as the conditions are met.
   - An error shows the red alert.
   - On success the green check appears, and "Proceed to Sign In" goes to `/login`.
7. **Other flows:** "Use Passkey" opens the passkey flow.
8. **Sidebar** (log in as super_master, master, admin and a manager/client_admin user):
   - The items shown per role are the same as on `main`.
   - The active item is highlighted.
   - Collapse/expand works and survives a page reload.
   - In collapsed mode, the tooltips show on hover.
   - A company on a lower plan sees locked items with the amber lock, and clicking one opens "Feature Locked".
8b. **App frame v2** (log in as super_master, master, admin and a manager/client_admin user):
   - Sidebar items per role are the same as on `main`; locked items still open "Feature Locked".
   - Collapse/expand (button next to the logo, or click the symbol when collapsed) works and survives a reload.
   - The workspace block shows "Global Admin" or the company name; clicking the user block opens `/profile`; Logout works.
   - Old pages (Batches, Users, …) still look and scroll as before inside the white sheet.
   - `/reports` still shows its own top bar (search, alerts, Create Tenant). On mobile the old header + menu still work.
8c. **Products list:**
   - Search, Category, Filters (Marketed By, Min/Max MRP), chips and "Clear All Filters" give the same results as on `main`.
   - Export XLSX exports the filtered list with the same columns.
   - Sorting (click a column header: asc → desc → off) and pagination work; clicking a row or the edit icon opens Edit.
   - Empty list and "no match" states show correctly.
8d. **Add Product:**
   - Submit empty: Company (master), Product name, Marketed by and MRP show errors; nothing is created.
   - Create a product as super_master (GS1 radio cards) and as admin (read-only mode); check the saved values on `main`'s API/DB match what was typed.
   - Uploads: product logo, Label PDF, Leaflet PDF (spinner, then file name; trash removes it).
   - QR calculator: 1 shipper = 2 QR, 1 pallet = 1 shipper, request 1 shipper + 1 pallet → total 2. 12 / 24 with 10 shippers + 5 pallets → total 1,440.
   - Toggle the packaging-hierarchy visibility option: Packing ratio, calculator and the QR card hide.
8e. **Edit Product:**
   - Only SAP description, Caution logo, Packing ratio, Product logo and Label PDF can be changed; the rest is in "Locked details".
   - Each section Save asks for the configured confirmations and saves; "Update Product" saves and returns to the list.
   - After an upload, "Unsaved changes" shows and leaving the page asks for confirmation (same as before).
8f. **Batches list:**
   - Search, product dropdown (type to search), Date filters (type `DD/MM/YYYY` or pick; "To" can't be before "From"), chips and Clear give the same results as on `main`.
   - A batch whose expiry date is before today shows **Expired** (red); others **Activated**. Export XLSX shows the same.
   - Sorting and pagination work; rows have no actions.
8g. **Add Batch:**
   - Submit empty: product, batch number, mfg and expiry show the existing errors.
   - Type a future mfg date → "Manufacturing date can't be in the future"; type `31/02/2026` → "Enter a valid date"; expiry before mfg → error. Calendar greys out the same dates.
   - Create a batch and check it appears in the list with the right dates.
8h. **Generate Codes list:** same rows as `main`; a batch generated twice shows Run 1 / Run 2; newest first; batch filter shows only batches with codes; Download gives **all** codes of that run (check a run above 5,000); View popup Grid/List/columns/copy/links work and its footer download works.
8i. **Generate Codes form:** one Product field (search by name or SKU); batch auto-select rules as before; expired batch shows the warning; quantity 0 / 1,00,001 show errors; while generating the button is disabled and pressing Enter again does nothing; on success it goes to the list. Above 5,000 the API currently returns an error (see §4).
8j. **Mapping Code:** same numbers as `main`; chips and group/all toggle; filters change the summary boxes ("· filtered"); a product with 2+ batches shows a header row that opens/closes; Refresh reloads; **View status** opens the popup with all codes (check a batch above 5,000), tabs, serial search and Load more; no "Map" button anywhere.
8k. **Customer Scan Log:** same codes and counts as `main`; each KPI card filters the table and shows as selected; Multiple cities lists only codes seen in 2+ cities; date range (type and pick, quick 7/30/90) filters by last scan; pagination moves 10 at a time; Show numbers toggles the mobile mask in the table and the drawer; History opens the drawer (2–5 scans say "Repeated scan", not "FAILED SCAN"); Export all = every scan, Export filtered = only the current filter; open the CSV in Excel and check names/cities with Hindi text.
8l. **Customer Verify page** (on a phone, `/code/<serial>`):
   - On a company domain (`companies.companyUrl` = the host): green strip + "Check the website" step; "No" → warning; "Yes" → form. On any other host: neutral strip, form directly.
   - Submit empty → inline errors. Mobile `1234567890` → error. Email typed → "Send code" → 6 boxes (paste works) → wrong code shows the API error under the boxes. Email empty → no OTP.
   - "Use my current location" fills city + pincode; in Customer Scan the stored city is the typed/GPS city (not "Singapore").
   - Genuine (first scan) / Scanned before (scan again) / Not found (bad serial) screens; English ↔ हिंदी switch, choice kept after reload.
8m. **Reports:** sidebar "Reports" opens Stock by batch (not the 2024 sample page); no Overview/Deployments/Health header on desktop. Stock numbers match the old `/reports/stock` API; product and date filters reload it. Code runs: one row per generation with date/time. Mapping log: latest 500, search by user or code, date range filters those 500. Each tab exports CSV with the same columns as before (+ SKU). `/reports/product` and `/reports/marked-by` open their tabs.
8n. **Profile** (`/profile`): fields are filled from the signed-in user; **Save changes** in the header saves username / email / phone (same toast as before); username under 3 characters, a new password without the current one, under 6 characters or not matching the confirm field each show the error under the field; after a password change the three password fields are cleared. Admin / Manager of a company with a plan see the Company plan card with the real plan, status and end date; Master / Super Master do not. The page scrolls inside the sheet with the header staying on top.
8o. **Settings** (`/settings`):
   - As super_master: 5 numbered cards in 2 columns, 10 settings. Each switch shows the current value after a reload (server ones come from `/api/system-config`).
   - Turn each "All users" switch on/off, log in as another user in another browser and check the effect (OTP at sign-in, customer OTP, DataMatrix link, packaging hierarchy in Add Product, packaging level, Mapping Code in the sidebar).
   - "This browser only" switches (dev options, SSO, recent serialization) change only this browser; another browser still sees the old value.
   - Confirmations: pick 3 times, open Edit Product, save a section and confirm 3 times; the menu opens below the box and stays on the page.
   - As master / admin / manager: the lock empty state shows and no switches.
8p. **Design System v3 shell + Products** (at 1366, 1440 and ~2560 wide; as Super Master and as Admin):
   - Every v2 page: content centred in the sheet on a wide window, no glow top-right, flat primary button, sticky headers still cover the full sheet width when scrolling.
   - Sidebar: groups and order as in the preview; each role sees the same items as before (Companies / Marketed by / Users only Master, Super Master, Admin; System only Super Master; plan-locked items still open "Feature Locked"); collapsed sidebar shows thin dividers instead of labels.
   - Products: KPI numbers match the list (Admin: own company only); Category and Marketed By pickers filter the same as before; sort arrows on the right for MRP / Pack; hover shows the chevron; row click and chevron open Edit; Export count matches the filtered list.
8q. **Add / Edit Product v3** (`/products/new` and an existing product's edit, at 1366×768 and 1440; as Super Master, Master and Admin):
   - Company (masters only) and Marketed by open a searchable list; picking one fills the field, Company GST updates; submitting empty still shows the red errors.
   - Packaging type and weight unit pickers show the same options; defaults are "Piece" and "g"; the unit menu opens below the weight field and is not cut off.
   - Save product creates the product as before; Discard / Back to products still asks about unsaved changes.
   - Edit: section Save buttons, locks, uploads and QR codes needed work as before; the rail stays visible while scrolling.
   - Generate codes form uses the v3 form look too (see 8s).
8y. **System v4** (as Super Master; other roles are redirected to the dashboard as before): the 4 cards show runtime, uptime, memory; values in the table are dots until the eye icon / "Show all values"; copy puts the real value on the clipboard; search filters keys and values; Reset database opens the light popup, "Confirm reset" stays disabled until "reset database" is typed (do not confirm on a real database); "Configure custom seeding data" shows the JSON editor.
8z. **Users v4** (as Super Master and Admin): list loads; KPI numbers match the list; role chips, search, Company filter (masters only), sort and pagination work; Edit opens the popup with the saved values and saves (blank password keeps the old one); your own row cannot be switched off; Delete asks first; "Login as" works as before; Add user opens the page, validation messages are the same, Admin sees the company read-only and the new user lands in their company; Operator/Manager see no Add user button.
8za. **Locations v4** (Super Master, Admin): list loads, KPI numbers and type chips match the list, search / Company filter / sort / pagination work, Export CSV count matches; Add location validates the same fields (type, code, name, phone, address, city, state; GLN 13 digits if filled); Edit opens with saved values and each section Save works with the same confirmations; Delete asks first.
8zb. **Companies v4** (Super Master, Master, Admin): Admin sees only "My company" with Edit (no Add, no Delete); Master has no Delete button; Super Master can delete after the popup; DNS popup shows one CNAME row and Copy works; Add / Edit company validates GSTIN, PAN, FSSAI, IEC, GS1 prefix and `verify.` domain as before; checklist ticks live; per-section Save works.
8zc. **Support v4** (Super Master, Admin): System console shows the DNS target, mobile endpoint + token (copy works) and the SMTP test (same error / success messages); Company portal (picker for Super Master) tabs work; Save domain keeps the `verify.` rule; Copy snippet / Copy key work; Show / hide key works; Regenerate asks in a popup, then gives a new key.
8zd. **Popups → pages** (Super Master, Admin): Users: the pencil opens `/users/:id/edit`, same fields as before, Save changes goes back to Users with "User updated successfully", your own row has "Can sign in" locked, a user you may not edit shows "You cannot edit this user"; Companies: the globe icon opens the Edit company page and section 5 shows the CNAME row with Copy (only when a domain is saved); System: "Reset database" opens `/system/reset`, Confirm reset stays disabled until you type `reset database`, the seed JSON editor opens, Back to System leaves without any change.
8x. **Marketed by v4** (1366 and 1024; as Super Master, Admin): list loads (no KPI cards); Add marketed by and the pencil icon open the new page (`/marketed-by/new`, `/marketed-by/:id/edit`), Save returns to the list; chips All / Used / Not used; search, company filter (masters only); sort by name / company / GSTIN / products; Export CSV (count = filtered list); Add marketed by saves and the list refreshes; Edit shows the "N products use this name" note; Delete says how many products use it and removes only the list entry; Admin sees the company read-only and only own company names.
8w. **Customer scan, Reports v4; Profile, Settings `.f3`** (1024, 1366): Customer scan: the 4 status cards sit in the hero, clicking a card still filters the table and the active card is outlined; Show numbers / Export all / Export filtered work as before. Reports: the 3 tabs switch report and URL, the 4 cards change per tab and follow the filters ("· filtered"). Profile: Save changes, field errors and password change work as before. Settings: as Super Master each toggle still saves straight away; other roles see the "Only the Super Master" message.
8wa. **Customer scan history drawer v4** (1366×768, 1024): History opens the drawer; header shows QR suffix + product; Scans / Customers / Cities match the code (a 2–5 scan code says Repeated, 6+ Suspicious, 1 First scan); Cities is red and the red note shows only for codes seen in 2+ cities; Show numbers on the page unmasks mobiles in the drawer too; 12+ scans scroll inside the timeline; close (X) and Esc close it; Tab to the X shows a teal ring.
8v. **Batches, Generate codes, Mapping code v4** (1024, 1366, 2560): hero with Export in it (count = filtered list, same file as before), KPI icons, Batches Activated bar = Activated ÷ Batches, Mapping overall bar = mapped %. Mapping KPIs still only show when there are rows. All filters, popups and downloads as before.
8u. **Products v4** (1024, 1280, 1366, 1440 and ~2560 wide; as Super Master, Master, Admin and Manager):
   - Light hero with title, Export XLSX (count = filtered list) and Add product; 4 KPI cards with icons; With GTIN bar = share of products with a GTIN.
   - Table: tile colour per category, SKU · Marketed by line, GS1 chip with the GTIN (or "No GTIN"), company GSTIN under it, category chip, MRP, packing in two lines; nothing cut off at 1280.
   - At 1024: sidebar icons-only (expand button opens it, collapse preference on a big screen unchanged), KPI cards in one compact row, search on its own line, table scrolls sideways only if needed. At 2560: content centred.
   - Search, Category, Filters popover, chips, sort, pagination, row click, Export work as before. Empty state shows the illustration.
8t. **Mapping Code v3** (1366×768 and 1440):
   - KPI cards: Mapped + Remaining = Total; the note says "Filtered list" when a search / filter / status chip is on.
   - "All batches" view: no sideways scroll at 1366; long product names wrap; progress bar and % stay on one line.
   - Group by product: group rows open / close, child rows indented; View status popup, search in it, Load more and Close work as before.
8s. **Generate Codes v3** (1366×768 and 1440):
   - KPI numbers: Code runs = rows with no filter; QR codes = sum of "Total QR codes"; they do not change with the filters.
   - Search, product / batch filters (batch list follows the product), Reset, sort, pagination, Export CSV, View popup and the per-run download work as before.
   - Form: product / batch pickers, quantity limit 1,00,000, expired-batch warning, request summary and Generate codes → codes list, as before.
8r. **Batches + Add Batch v3** (1366×768 and 1440):
   - KPI numbers match the list: Activated + Expired = Batches; picking a product in the filter changes the KPIs to that product.
   - Search, product filter, date filters, chips, sort, pagination and Export XLSX work as before; long batch numbers show in full on hover.
   - Add batch: product search, typed / calendar dates and their rules, facility picker, Save batch → back to the list; Discard asks about unsaved changes.
   - Click into any field: teal focus border (also on Add / Edit Product); a batch no. longer than 5 characters shows the green border and tick.
8q. **Dashboard v5** (branch `dashboard-ui-07-12-2026`; 1024×768, 1366×768, 1920):
   - Log in as Super Master, Admin, Manager and Operator: no empty column or empty card; sections a role cannot use are hidden.
   - KPIs: Codes generated / Mapped / Not mapped yet match the Mapping code page; the Mapping overall donut matches its percent; Printed is not shown until the server sends print data.
   - Batches: same batches as the Batches page, soonest expiry first, Activated / Expired only; product and batch filters narrow the list.
   - Map: wheel, + / −, double click and drag zoom to street level; hover shows the tooltip; click a city filters the page and the city card, click again or "Show all" clears it; Top cities rows do the same; reset shows India. Filter dropdowns open above the map.
   - Scans over time tooltip on hover; heatmap shows scans by weekday and hour; Most scanned codes show the short QR label.
   - No "Backend needed" or "Live" tags anywhere; features without data are listed once in the "Coming soon" card. `/dashboard?preview=1` still shows the sample sections tagged "Sample data".
   - Map shows OpenStreetMap tiles with no watermark; cities abroad such as Singapore and Dubai are on the map.
   - **Mappls map (2026-12-10):** with `VITE_MAPPLS_KEY` in `artifacts/traclytag/.env.local` (restart the frontend after adding it): the Mappls map loads, India shows the official boundary (full Jammu & Kashmir and Ladakh), circles are in the risk colours; click a circle → page filters to that city, the map moves there and the bottom-left card shows its numbers; click again → all cities; reset button frames all cities. Remove the key and restart → the map card says "Map is not available right now" and the rest of the page works. Browser console has no Mappls errors.
9. **Visual checks:** at 1440×900 and 1280×800, the logo, icons and both illustrations animate; switching Sign In ↔ Registration crossfades.
10. Run `pnpm run typecheck` from the repo root (it builds the shared libs first) and confirm there are no errors.
11. **Field format checks (16/12/2026):**
   - Add company: GSTIN `27AAACA1234F1ZB` → "last character does not match"; `27AAACA1234F1ZA` → OK and PAN `AAACA1234F` fills by itself. PAN `ABCDE1234F` → holder-type error. CIN 20 chars → length error. MSME `udyam gj 01 1234567` → saved as `UDYAM-GJ-01-1234567`.
   - Edit an old company whose GSTIN is in an old format: change only the name and save → it saves. Change the GSTIN to a wrong one → error under the field.
   - Edit company: type in a section → "Unsaved changes" chip shows; leaving asks to confirm. "Save section" with a wrong field → red error, nothing saved.
   - Marketed by / Packages → Company details: same GSTIN, PAN and auto-fill checks; in Company details Save stays off until the error is fixed.
   - Location: phone `12345` → error; `020 2612 3456` and `+91 98765 43210` → OK. GLN `8901023000017` → check digit error; `8901023000010` → OK.
   - Add / Edit user: phone and email errors show under the field.
   - Sign-up: website `abc` → error; `www.company.com` → OK.
12. **Packages deal (16/12/2026):** Set a deal from "1st of next month" → Billing card shows "Saved, starts 01/…" with the rates; Change deal opens filled with the same rates and date.
14. **QR codes day by day (17/12/2026):** Billing tab → "QR codes, day by day" card shows this month's codes and the last 3 days; "See all presses" opens the page. Generate codes several times in a day → one row per press under that date. Past the pack: the press that fills it shows "pack full at …" and the rows after it show the extra codes and charge; totals equal "This month so far". A company whose deal starts next month: codes listed, "Not billed". Backend test: `pkg-test/qr-codes-test.ts`.
16. **Packages QC (17/12/2026):** Approve without prices → button off, "To approve, add: …"; tick "Set prices later" → Approve works. Approve on the 17th → Billing shows software and pack "N of 31 days". Super Master sidebar: one Companies item. Operator → Settings opens Your package, no tab bar. Billing for all companies: no sideways scroll at 1366.
15. **Packages flow (17/12/2026):** Requests → Review: 3 steps (Request, Package and limits, Prices and validity); Approve → Machines page with the "Next: add machines" note; Skip → Overview. Companies → Open → Overview tab with every card and its link. Billing → Period: this FY by default; pick a month or All time → the lists and totals change, Balance due does not.
13. **Packages pickers (16/12/2026):** Add machine → Plant dropdown: search box on top, list below, city on one line. AMC → "First AMC due on" calendar near the bottom opens in full (the page makes room and scrolls).

---

## 9. Final QC (owner, 14/12/2026, branch `packages-entitlements`)

Owner: "fix every UI issue, Admin and Super Master, 10/10, this is the final version; then give every page a number."
How: the real app runs in the cloud session with test data; a script checks every page and popup at 1366 and 1920 (sideways scroll, cut text, overlaps, contrast, native select, sentence case, number format, console / API errors), plus screenshots where eyes are needed. Fixes are UI only; where a fix touches data, the option that changes no data is used and noted here.

### Products (list, Add, Edit)
- List: MRP column 12% → 14% (lakh values were cut, e.g. "₹1,00,037…") + full value on hover; last column 4% → 6% (stray "…" next to the chevron); "Clear All Filters" → "Clear all filters"; initials skip numbers / symbols ("P5" → "PA", "C+" → "CD").
- Pager (shared, every list): the current page turned teal-on-navy under the mouse right after a click. Fixed in `ari-v2.css`.
- Add / Edit: Label PDF row overlapped the Product logo box and spilled out of the card. Cause: the Users module-tile style `.mt` also matched the spacing class `.mt`; the tile rules are now scoped to `.mtl .mt` (Users / Add user / Edit user tiles look the same).
- Add: Weight / volume and MRP sat ~7px apart (shadcn `FormLabel` is `leading-none`); every `.fl` label now has one line height.
- Add: side steps highlight the section on screen.
- Add / Edit: caution tiles read "Eco hazard", "Cold chain" (saved values unchanged).
- Edit: a product with no caution logo showed "Flammable" as chosen, and "Save all changes" wrote Flammable into it. Now empty shows no tile and stays empty.
- Edit: top button "Update product" → "Save all changes" (same submit) and subtitle "Save one section, or all at once", so the per-section Save buttons make sense.
- Edit: "Not set" text darker (#A3ABB8 → #646E84, was 2.2:1); "Uploaded" green darker (#0B7A3E).
- Edit: MRP "₹ 45.00" → "₹45.00" (as in the list).
- Leaflet PDF upload and its "Not set" line: hidden (see §6).
- Shared: "Leave without saving?" is now a styled confirm (`components/ari/LeaveConfirm.tsx`) instead of the browser's `window.confirm`, on Edit product, Edit batch, Edit company, Edit location. Same rule (asks only with unsaved edits).

### All other admin pages (checked as Super Master, Master, Admin, Manager, Operator; 1366 and 1920)
- **Popups (shared, big one):** `login-redesign.css` had an unscoped `.ari-dlg{max-width:460px; padding…}`. Once the login page had loaded, it capped every admin popup at 460px. The 1100px "Batch Data Matrix codes" viewer was squeezed (labels on top of values, copy icon over the GTIN, Columns slider over its label), and the 540–820px popups were narrow too. Now scoped to the login overlay (`.ari-ovl .ari-dlg`); popups open at their designed width again.
- Popup muted text #6B7488 → #646E84 (was just under 4.5:1). Calendar weekday letters and "›" separators darker.
- Same words everywhere: every Add page has "Cancel" (Add product / Add batch said "Discard", Add user said "Back to users"); every Edit section button says "Save section" (Products / Batches said "Save"); every "no results" button says "Reset filters" with the same icon (Products / Batches said "Clear filters"); "No batches found matching criteria" / "No scans found matching criteria." → "No batches / scans match your filters".
- Form errors: Add batch and Generate codes showed the raw "Expected number, received nan" for an empty product / batch → "Product is required" / "Batch is required". "Company Name is required" / "Physical Address is required" → sentence case. Add location said "Unique name is required" under "Unique location code" → "Unique location code is required".
- Add marketed by: empty name showed the browser's own bubble ("Please fill out this field"); now the red field + message like every other form (`noValidate`, same check, same toast).
- Access denied: Add / Edit company by URL as Manager / Operator showed plain red text at the top of a blank page → the same "Access denied" card as the Companies list. Users list as Operator showed "No users yet" with zero counts (the API said 403) → "Access denied". Edit user in that case said "This user was not found" → "Access denied".
- Customer scan: dates "2026-11-14" → "14 Nov 2026" (list and History drawer; CSV unchanged); search placeholder shortened (was cut at 1366); "All Products" → "All products" (also Reports).
- Companies list: grey GS1 / URL chips (not set) darker (was 2.8:1). Users list: long email shows in full on hover.
- Not changed: Passkey + Device code screens (on hold), Dashboard (separate branch).

### Owner decisions after the first QC report (14/12/2026)
- **Production summary redesigned** (`pages/production/summary.tsx`; old page kept as `summary-legacy.tsx`, not routed): Reports-style hero, Shipper / Pallet tabs, KPI cards (sums of the rows shown), date range popover with DD/MM/YYYY + calendar (was native mm/dd/yyyy), mapped % bar, count + pagination, two empty states. Same API calls (`from` / `to` per tab), same columns, same CSV files. Route added to `isV2Page`.
- **Impersonation banner redesigned** (`AppLayout.tsx`, `.imp-bar` in `ari-v2.css`): warning tint with dark text and a white "Return to …" button (was bright amber with 2.4:1 text). Role shown with the app's names (Manager, not "client admin"). Same condition and Return action. Old markup kept in a comment.
- **Add product: no caution logo chosen at the start** (was "Flammable").
- **Edit product: typed edits count as unsaved** (SAP description, caution logo, packing, logo / label), so "Leave without saving?" protects them too. A section save sends the whole product (unchanged PUT), so after it every section shows as saved.
- **Activate device page redesigned** (`pages/activate.tsx`; old page kept as `activate-legacy.tsx`, not routed): ARIONTRA logo and palette (was indigo, "TraclyTag"), 3-step line (Enter code → Approve → Done), sentence case, Enter key submits the code. Same login redirect, code format, API calls (verify-code, authorize), toasts and states. The hard-coded "Requested By: Smart Terminal Simulator" line is commented out (it was not the real device; see §6).


### Sign in, reset password, 404, customer verify page
- Sign in / Company registration / Forgot password: labels and buttons in sentence case ("Sign in", "Forgot password?", "Your full name", "GST number", …); "TracelyTag Security Protocol" under Password recovery → "ARIONTRA account security"; footer text darker.
- Reset password: sentence case; footer said "TracelyTag Industrial Security Panel…" → same ARIONTRA footer as sign in.
- 404: was the template text "Did you forget to add the page to the router?" → ARIONTRA card "Page not found" with Go back / Go to dashboard.
- Customer verify (mobile): "scanned 1 times" → "1 time"; last scan date "2026-12-02" → "2 Dec 2026"; muted text and step labels darker; the sticky Verify bar is a solid bar (was a gradient fade).

### Customer verify page: full mobile QC (owner, 14/12/2026: "full mobile responsive QC, fix every issue")
How: the page ran in Chromium (Playwright) at 320, 360, 390 and 430 px wide, English and हिंदी, with the API answers mocked so every screen could be reached: form (new code, scanned before, filled, OTP sent, empty submit errors), Check the website, Wrong website, Checking…, Genuine, Scanned before, Not found, Something went wrong. Long test data on purpose (50+ letter company and product names, long email, long domain, ₹1,00,037.50 MRP, long batch / registration no.). A script looked for sideways scroll, cut text and boxes off screen; screenshots for the rest. Look only: same fields, checks, API calls and screens.
Fixed (`pages/public-verify.css` "Mobile QC" block, `pages/public-verify.tsx`):
- Browser autofill painted a blue box inside the white fields (name, mobile, city, pincode). Now the field stays white.
- "Send code" sat inside the email field and hid the end of the email. It now sits under the field, next to the hint (same button, same action).
- City and pincode text was cut on small phones ("Ahmedaba", "3800"). Less padding, and at 320–374 px the two small icons are hidden.
- A long company name in the header pushed the language switch off screen (sideways scroll at 320). The name is now cut with "…".
- A long domain ran out of the "Yes, it shows …" button and the address box; long domains, emails, codes, names and addresses now wrap inside their boxes.
- The footer ARIONTRA logo dropped to its own line on the left (Tailwind makes every image a block). Now on one line, centred.
- Steps (Check site · Your details · Result) wrapped onto two lines at 320. On 320–374 px only the current step keeps its label.
- 6 OTP boxes: a code filled in by the phone (keyboard / autofill suggestion) was cut to its first digit (`maxLength=1`). The first box now takes the whole code and spreads it; typing still moves box to box.
- With the keyboard open, a focused field is scrolled above the sticky Verify bar instead of under it.
- Language switch taps: 28 → 32 px high. MRP "₹ 45.00" → "₹45.00" (as in the admin).
- "Your scan" boxes on 320–374 px: Scan no. + Time on one row, City full width (the city was cut).
Not changed: the bouncing arrow at the top (points at the address bar on a company domain) still sits over the header for a moment; it is meant to. Check once on a real Android and iPhone (Safari) before go-live: autofill colour, keyboard + sticky bar, OTP autofill from Mail / Messages.

### Branches merged (owner, 14/12/2026: "everything on the latest branch so no issues later")
- `ui-upgrade-07-12-2026` merged into `packages-entitlements`: Customer scan history drawer v4, `BACKEND-CHANGES-README.md`, and the Dashboard "Coming soon" page. Conflicts resolved by keeping both sides (Customer scan: new drawer + readable dates; CSS: both blocks).
- `dashboard-ui-07-12-2026` was already fully inside this branch, so `/dashboard` shows the full dashboard; the "Coming soon" page stays in the code, off the route (`App.tsx`).
- Nothing on `main`, `ui-redesign` or the other branches is missing from `packages-entitlements` now.

### Packages & billing screens in React (owner, 14/12/2026)
- All 29 approved v5 screens are now React pages in the app, with sample data (nothing saved): Super Master 18 at `/pkg` (sidebar "Packages (preview)", in the app layout), client view 11 at `/pkg-client` (full page with the client's own sidebar). Super Master only; a note bar says "Preview with sample data".
- Built by the converter in `design-previews/tools/` (one JSX file per screen in `pages/pkg/admin` and `pages/pkg/client`, CSS scoped to `.pkg-a` / `.pkg-c`, the preview's clicks in `*-behaviour.ts`). In the backend phase each screen gets real data.
- Owner: no "i" tooltips on these screens; each description shows under its title in small text (the "Needs …" line is not repeated).
- QC of all 29 screens in the app (1366 and 1920, machine check + screenshots + every click test): descriptions now start on their own line inside headings and labels; long page subtitles no longer push "* Required" onto two lines or cut "Save machine"; "PDF" / "Open" links stay on one line; readable greys for off modules, old values, "Optional", "Not added", step numbers and initials (all were under 4.5:1); the changed-row highlight is a flat tint (was a gradient); white initials in the client sidebar avatar; "Company Registration" → "Company registration"; the "Hover the i" hint is gone; the screen switcher bar is light and compact. Fixes live in `pages/pkg/overrides.css` (hand-written, not generated).

## 8. Change log

| Date | Commit | Summary |
|---|---|---|
| 2026-11-21 | `defe463` | Login & Company Registration redesign (ARIONTRA) |
| 2026-11-22 | `65651d4` | Text fixes: AES-256, ARIONTRA email placeholder |
| 2026-11-22 | `d39ee44` | Added this UI-REDESIGN.md log |
| 2026-11-22 | `aa67c62` | OTP / Security Code view redesign |
| 2026-11-22 | `3ecc898` | Forgot Password popup + Reset Password page redesign |
| 2026-11-22 | `f62f1af` | Desktop sidebar redesign (App Shell) |
| 2026-11-22 | `94d32dd` | Dark mode removed (theme toggle deleted, toasts light) |
| 2026-11-22 | `a493ae2` | App frame v2: sidebar + workspace + user block, floating sheet, desktop header removed (except /reports) |
| 2026-11-22 | `77a4be6` | Products list redesign (sorting + pagination client-side) |
| 2026-11-22 | `a2649d7` | Add / Edit Product redesign, QR calculator, owner edit locks (packing ratio editable) |
| 2026-11-23 | `f783ae7`, `a536ffe` | README: batch status from expiry, expired-batch validation missing (backend), batches never edited/deleted |
| 2026-11-23 | `5bff63a` | Shared pickers: typed DateField, searchable ComboBox, SelectMenu |
| 2026-11-23 | `c993ada` | Batches list redesign + status from expiry date |
| 2026-11-23 | `f05ae86` | Add Batch redesign (typed dates, searchable product) |
| 2026-11-23 | `06ac66a` | ComboBox footer count ignores the "All …" option |
| 2026-11-23 | `7089d69` | Generate Codes list + View popup redesign; full CSV download per run |
| 2026-11-23 | `ec86f64` | Generate Codes form: one product field, 1 lakh limit, no double submit, level hidden |
| 2026-11-23 | `153d495` | Mapping Code: monitoring only, admin Map wizard hidden, status popup with search + Load more |
| 2026-11-23 | `c6aeff9` | Customer Scan Log redesign: KPI filter cards, top cities, real date range + pagination, masked mobile, export all / filtered |
| 2026-11-23 | (docs) | Customer Verify page decisions; product details must be saved + shown; city-guess bug; verify API gaps |
| 2026-11-23 | `e8cfbfa` | Customer Verify page redesign: white-label, website check, City + Pincode, email optional, +91 rule, English/Hindi labels |
| 2026-11-28 | (docs) | Codes, printing and shipper/pallet aggregation: findings and what to build; Production Summary decisions |
| 2026-11-28 | (docs) | Production Summary design approved (shipper only; expected = codes ÷ packing ratio; code waits for aggregation data) |
| 2026-11-28 | `b694319` | Reports: one page with 3 real reports (stock, code runs, mapping log); sample-data page and fake header hidden; Reports v2 plan |
| 2026-11-28 | `73020bf` | Roles & access table; sign-up user is Admin; API: company add = masters, delete = super master, Managers cannot manage users, users cannot be moved across companies; Bearer-token and cookie-secret risks flagged |
| 2026-11-28 | (docs) | Companies: design approved, findings and plan written; code not changed (owner); preview HTML added under `design-previews/` |
| 2026-11-28 | (docs) | Marketed By: findings and design preview (masters see other companies' names in the dropdown; rename/delete do not touch products), senior UI review fixes; Companies preview popup fix; code not changed |
| 2026-11-29 | (docs) | Users, Locations, Profile, Settings, System, Support: findings, one design preview, backend items (env leak, per-browser login settings, unused API key, widget scans); code not changed |
| 2026-11-29 | `20e00cb` + next | Profile redesign (frame v2): same form, fields, validation and API; plan card only for company users with a plan; `/profile` added to AppLayout v2 pages |
| 2026-11-29 | `ded4fde` | Settings redesign (redo; earlier commits were never pushed and lost): same 10 settings, hooks and API; 5 numbered groups with All users / This browser only tags; SelectMenu instead of native select; lock state for non-Super Master |
| 2026-12-07 | `afbad49` | Design System v3: centred 1360px shell, sidebar groups (sentence case), flat primary button, glow and reversed sort arrows removed; Products list with KPI cards, eyebrow, v3 table, shared pickers instead of native selects; JetBrains Mono loaded |
| 2026-12-07 | `1e61c0e` | Design System v3: Add / Edit Product (opt-in `.f3` form styles, sentence-case header, 4 native selects → shared ComboBox / SelectMenu) |
| 2026-12-07 | `35f106d` | Add / Edit Product QC: MRP in Indian number format in Locked details |
| 2026-12-07 | (docs) | Work moves to branch `ui-upgrade-07-12-2026` (owner); `ui-redesign` stays at v2 |
| 2026-12-07 | `99babe6` | Design System v3: Batches list (eyebrow, KPI cards, v3 table) + Add Batch (`.f3` form, plain compliance note); `.f3` focus / valid borders fixed |
| 2026-12-07 | `2967bdb` | Design System v3: Generate Codes list (eyebrow, KPI cards, v3 table) + form (`.f3`) |
| 2026-12-07 | `99b72b3` | v3 QC: calendar popup width, no strike-through, ellipsis pagers (Products, Batches), tag wrap on Generate codes, sentence case on Products filters |
| 2026-12-07 | `8367f2e` | Design System v3: Mapping Code (eyebrow, KPI cards, content-sized v3 table) |
| 2026-12-07 | `9a49247`, `792d12a` | Design preview v4 Products (premium): navy hero, then light hero + screen sizes 1024–2560 (owner) |
| 2026-12-07 | `b1fbb51` | Design v4: shared premium styles (`.v4`) + Products list (hero, icon KPIs, Category column, two-line packing, illustrated empty state) |
| 2026-12-07 | `99b3bfa` | Design v4: sidebar icons-only by default at 768–1120px (saved preference untouched) |
| 2026-12-07 | `d8f7342`, `5f3448f`, `98997a3` | Design v4: Batches, Generate codes list and Mapping code (hero, icon KPIs, Export in the hero); forms stay on `.f3` |
| 2026-12-07 | `39a9ab8` | v4 QC by role (code review): same design for every role; empty-state illustration centred |
| 2026-12-07 | `16831cf` | v4 browser check (Super Master / Admin / Manager, 1024–2560): compact KPI row on mini laptops, subtitle width |
| 2026-12-08 | (this commit) | Design v4: Marketed by (hero, v4 table, Delete popup; same API calls) |
| 2026-12-08 | (this commit) | Smaller text on all v4 pages (heading 26px, KPI numbers 24px, table 13px, rows 64px); CSS only |
| 2026-12-08 | (this commit) | Design v4: System (hero, KPI cards, environment table with hidden values, danger zone, light reset dialog; same API calls) |
| 2026-12-08 | `3c1d7d6` | Marketed by (owner): KPI cards hidden; Add / Edit popup replaced by the page `new-marketed-by.tsx` (`/marketed-by/new`, `/marketed-by/:id/edit`) |
| 2026-12-08 | `113a2fc`, `1d4825b`, `44edbeb`, `c103c0b` | Design v4: Customer scan log and Reports (hero, KPI / status cards in the hero); Profile and Settings keep `.f3` (no hero) |
| 2026-12-08 | `2b277ee` | Design v4: Users (hero, KPI cards, v4 table, Edit / Delete dialogs, Add user .f3 page; same API calls) |
| 2026-12-08 | `f9719ad` | Design v4: Locations (list, Delete popup, Add / Edit page; hidden unsaved fields commented out) |
| 2026-12-08 | `e28dfa6` | Design v4: Companies (list, CNAME-only DNS popup, Delete popup, Add / Edit page with checklist) |
| 2026-12-08 | `46629f5` | Design v4: Support (System console / Company portal, tabs, light code blocks, regenerate popup; fake statuses and dead docs link commented out) |
| 2026-12-08 | (this commit) | Users Add / Edit module boxes by role, GS1 mode for Super Master, Master, Admin and Manager; §3a checked against the code, on/off switch list |
| 2026-12-08 | (see git log) | No popups for Edit / forms (scope exception 14): Users Edit page `/users/:id/edit`, Companies DNS instructions inside the Edit company page, System reset page `/system/reset` |
| 2026-12-08 | (see git log) | Switch and module names in plain words: Settings switches reworded as "Show …" (On = shown, same saved values) with On / Off word; module boxes show a one-line meaning and sidebar names |
| 2026-12-08 | (see git log) | Dashboard v4: layout hardening (role / module safe grids, mini laptop to wide monitor) |
| 2026-12-08 | (see git log) | Dashboard v4: Scans over time, Top cities, Top products and batches (browser-counted from real scans) |
| 2026-12-09 | (see git log) | Dashboard v4: India scan map (official boundary, city circles), Codes by company and Batches printed / machine checks sections (hidden until backend data; ?preview=1 sample) |
| 2026-12-09 | (see git log) | Dashboard v4 premium pass: insight line, KPI sparkline, risk-coloured map, product-wise risk, most scanned codes, Codes by location (backend data pending; ?preview=1 sample) |
| 2026-12-10 | (see git log) | Dashboard v5: new layout (code journey, batches list, factories / printing / stock, customer scans with Leaflet street map, heatmap, customer voice), "Backend needed" empty states, old v4 page kept as `dashboard-v4-legacy.tsx`; map tiles to switch before going live (India boundary) |
| 2026-12-10 | (see git log) | Dashboard v5 QC round 2: donut / totals number fix, `tl` class clash (icon, journey bar), chart height, OpenStreetMap tiles and cities abroad, "Coming soon" card instead of "Backend needed" cards, equal row heights, grouped activity, Platform links |
| 2026-12-10 | (see git log) | Dashboard v5 scan map moved from Leaflet + OpenStreetMap to the Mappls Web SDK (India boundary); key from `.env.local` (now git-ignored); picked-city card replaces the hover tooltip |
| 2026-12-10 | (see git log) | Dashboard Mappls map fixes after the browser check: container id, SDK start check, draw without waiting for `load`, map's own `fitBounds`, circles keep their on-screen size, resize with the card |
| 2026-12-10 | (see git log) | Dashboard Mappls map: dev-only `mapplsLogs` flag so the SDK's "visits" log no longer opens the Vite error overlay |
| 2026-12-08 | (see git log) | Dashboard: only a "Coming soon" page on `/dashboard` here (`pages/dashboard-coming-soon.tsx`; the old `dashboard.tsx` with made-up default numbers is off the route, kept in code). The real dashboard (filters, auto refresh, repeated scans per city, scan locations for 100+ cities) is on branch `dashboard-ui-07-12-2026`, with `DASHBOARD-README.md` listing every API it uses and the new ones the backend must add |
| 2026-12-08 | (see git log) | New file `BACKEND-CHANGES-README.md` (dated): every backend / DB / printer / infrastructure change needed outside the Dashboard (security, roles, unsaved data, scans, codes, reports). The Dashboard list is in `DASHBOARD-README.md` on its own branch |
| 2026-12-09 | (see git log) | Customer scan history drawer moved to v4 (header band, QR chip, 3 KPI cards, timeline cards); fixed the drawer's page padding and the cut-off close button. Look only |
| 2026-12-14 | b6f48f9 | DevTools protection: the `debugger` loop in `hooks/useDevToolsProtection.ts` is commented out (owner): it froze the page with "Paused in debugger" when DevTools was open. Right-click / shortcut blocking unchanged. The `index.html` DevTools checks are still on |
| 2026-12-14 | (see git log) | Customer verify page: full mobile QC (320–430, English + हिंदी, all screens). Autofill colour, Send code under the email, city / pincode cut, long names / domains wrap, footer logo, steps on small phones, OTP autofill, keyboard + sticky bar. Look only |
| 2026-12-15 | (see git log) | Packages backend Phase 0 (owner approved): new empty router `/api/pkg` (only `GET /api/pkg/health`, Super Master), empty `ensurePkgTables()` (new `pkg_*` tables only, own try/catch, called after the old bootstrap), test database setup + old-flows test with a baseline of 107 checks recorded on the unchanged code (`artifacts/api-server/pkg-test/`). Old routes / tables unchanged: 107 checks, 0 changed. No UI change. |
| 2026-12-15 | (see git log) | Packages backend Phase 1 (owner approved): 12 new `pkg_*` tables (templates, company packages, deals, extras, machines, station keys, mobile devices, statements, payments, adjustments, history, email log) in `lib/db/src/schema/pkg.ts`, also created at server start; 3 default packages (Starter / Growth / Enterprise, modules and limits from `MODULES-CATALOG.md`, no prices). Old tables unchanged; old flows 107 checks, 0 changed; server-made and `db push`-made tables identical. No UI change. |
| 2026-12-15 | (see git log) | Packages backend Phase 2a (owner approved, "Legacy chip ke saath"): 16 read-only `/api/pkg` routes (Super Master 12, company users 2, public 2) in `routes/pkg.ts` + `lib/pkg-read.ts`; old companies show as Legacy. Test data for packages in the test database only; `pkg-read-test.ts` 81 / 81; old flows 107 checks, 0 changed. No UI change yet (Phase 2b wires the screens). |
| 2026-12-15 | (see git log) | Packages Phase 2b (owner approved): `/pkg` = the 18 Super Master packages screens as real React screens on real data (`pages/pkg/live/`), same look as the approved v5 screens; old companies show a Legacy chip; saving disabled until Phase 3 ("Saving starts in the next phase"). Sample preview moved to `/pkg-preview` (old routes commented out). Sidebar "Packages (preview)" → "Packages". Typecheck passes; all 31 routes opened headless at 1366×768 with no script errors. Screenshots not taken yet (owner to approve). |
| 2026-12-15 | (see git log) | Packages Phase 2b screenshot check (owner approved, 6 screens at 1366): the sticky page header kept the preview's 44px offset and covered the top of each page; `pages/pkg/live/live.css` sets it to 0 for the real screens only (preview CSS untouched). Machines list no longer repeats the station type. |
| 2026-12-15 | (see git log) | Packages backend Phase 3a (owner approved): 23 write routes for packages and billing (`routes/pkg-write.ts`), new table `pkg_contracts`, Approved / Not approved emails with the existing SMTP settings (`lib/pkg-mail.ts`, logged in `pkg_email_log`). Only old table written: `companies` (Company details, same columns as the old page). Read API per-code rate fix (4 decimals). Tests: read 81/81, write 108/108, old flows 107 checks 0 changed. No UI change yet (Phase 3b). |
| 2026-12-15 | (see git log) | Packages Phase 3b (owner approved): the `/pkg` screens save — approve / reject, Legacy → package, package & limits, renew, stop / start codes, payment, adjustment, deal, machines + station key (shown once in a read-only popup), company details (Edit per card → Save section), contract, new / edit package. Shared `DateField` / `ComboBox` used inside an `.ari-pg` wrapper (they were unstyled in the packages CSS scope). Money with paise shows 2 digits. Checked: typecheck, 25/25 browser click flows, all routes without script errors, old flows 107 checks 0 changed, 6 screenshots at 1366. |
| 2026-12-15 | (see git log) | Packages QC (owner approved fixes 1–9): sign-up name follows a package rename; double save gives 409 not 500; "Not in use" package cannot be given; approval deal never starts in the past; history / email log paged in the database; machine plant can be cleared and Save waits for a change; Renew / Stop codes wait for unsaved package changes; debounced company search; "In use / Not in use" on Edit package; users limit counts active users only (owner). Tests: read 81/81, write 115/115, old flows 107/0 changed, browser flows 25/25. |
| 2026-12-15 | (see git log) | Packages Phase 4 (owner approved): the old app follows a company's package through data only — pending / not approved = sign-in off; approved = old plan "enterprise"; aggregation off = no Mapping code / Summary; codes stopped or package expired = no Generate codes. Legacy companies never touched; everything taken recorded in new table `pkg_holds` and given back exactly; hourly check; PKG_ENFORCE=off and an emergency undo script. Package & limits text now says code stop works at once. Owner: Phase S moved to the end; branch not on a public server until then. Tests: enforce 42/42, read 81/81, write 114/114, old flows 107/0 changed, browser 25/25. |
| 2026-12-15 | (see git log) | Packages Phase 5 (owner approved): monthly bill from Generate codes (unit / L1 / L2; not SSCC, not INVALID_), deal on the 1st (first deal from its date), stations, machine price, AMC, extras, adjustments, GST approx; final statement + email on the 1st; ending-soon 30/7/1 and 80% pack emails once; new-request email; Email again. SKUs counted by SKU ID. Screens: Month so far card, overview this-month columns + Pack 80%+ filter. Fixed in the screenshot check: white-on-white Record payment button, overview columns too tight at 1366, ₹ amounts in Indian format in line details and History. Tests: billing 32/32, enforce 42/42, read 81/81, write 115/115, old flows 107/0, browser 25/25. |
| 2026-12-15 | (see git log) | Client screens backend (owner approved): `/api/pkg/my/package` adds contract, blocked old modules (with reason, same rule as Phase 4) and 80% / full pack banners; new `/api/pkg/my/statements/:month`. No UI change yet. Tests: client API 22/22, all other suites unchanged and passing. |
| 2026-12-15 | (see git log) | Client screens page 1, Login / Sign-up (owner approved): sign-up step "3 Package" (names only, Most chosen tag, list from the server; no packages shown = sign-up as before), "Request sent" screen after register (old register API unchanged, then the package request; "Try again" if the request fails), and on sign-in an "under review" / "not approved" / "switched off" note instead of an empty page (checks the session after the old login, OTP or passkey). New `pages/login-pkg.css`. Checked in the browser: 13/13 (sign-up → request → blocked → approve → sign-in; reject → note; old demo login and wrong password unchanged), screenshots 1366 / 1920. |
| 2026-12-15 | (see git log) | Sign-up details fix (owner approved): full name, GSTIN, company address and website from the sign-up form are now saved (with the package request; old register unchanged; new table `pkg_signups` for the full name; GSTIN / address / website into the existing companies columns, fixing the website that the old register put in "address"). Requests and Review show the full name. Tests: write 119/119, browser sign-up 15/15, all other suites unchanged and passing. |
| 2026-12-15 | (see git log) | Client screens page 2, Dashboard (owner approved): one package banner at the top of the dashboard header (package ended / codes stopped in red; pack full / ends soon / pack 80% in amber; Contact ARIONTRA = WhatsApp). New `components/pkg/PkgBanner.tsx` + `pkg-banner.css`; `dashboard-v4.tsx` gets 1 import and 1 line, nothing else changes. No banner for Master / Super Master / Legacy. Browser 9/9 (each banner, Operator without shared billing, Legacy, Super Master, no script errors), screenshots 1366 / 1920. |
| 2026-12-15 | (see git log) | Client screens page 3, Settings (owner approved): tabs General / Your package / Billing for company users with a package (`/settings/package`, `/settings/billing`). Your package: package + extras, validity, status, limits, modules in / not in, contract, Contact ARIONTRA (no package prices). Billing: month so far, balance, statements with View, machines + AMC, payments, Admin switch "Show billing to other users". General tab and the Super Master settings unchanged; Legacy companies see no tabs. Dashboard banner links now open these tabs. Browser 14/14, screenshots 1366 / 1920. |
| 2026-12-15 | (see git log) | Client screens page 4, Users rights + limit full (owner approved): new `components/pkg/PkgLimits.tsx`; Users / Locations / Products show "X of Y used" (amber note when full) and Add turns off when full; Add user / Add location Save off when full (Edit never blocked); Add / Edit user: modules not in the package greyed out with the reason and not sent. Same API calls; only new reads of `/api/pkg/my/package`. Legacy, Master, Super Master unchanged. Limits checked in the screens only. Browser 17/17, screenshots 1366. |
| 2026-12-15 | (see git log) | Phase S security (owner approved, old API answers changed on purpose): Bearer shortcut closed, `/system/info` hides secret values, database reset off unless `ALLOW_DB_RESET=on`, production needs a real `SESSION_SECRET`, debug codes Super Master only, login no longer returns the OTP (login page now says "OTP sent to your email."), CORS only listed sites + localhost, sign-in limit (10 failed tries / 15 min). Tests: security 35/35, all other suites passing. Live `main` not changed. |
| 2026-12-15 | (see git log) | Second QC security fixes (owner approved): passkey routes off (C1/C2), reset needs the link or code + username (sign-in page and Reset password page now send the username), every sign-up waits for approval (sign-up with no package step now shows "Request sent" instead of signing in), upload only pictures / PDFs, code mapping own company only, limits on sign-up / reset / scan / password checks, security headers (also `vercel.json`), email change needs the current password. Tests: security 73/73, all other suites passing, browser sign-up / reset 8/8, sign-up 15/15, limits 17/17. |
| 2026-12-15 | (see git log) | M1 sign-in sessions kept on the server (owner approved): logout / password change / user switched off really sign out; email OTP stored on the server, not in a cookie; impersonation tied to the session. No screen changes. Everyone signs in once more after deploy. Tests: security 93/93, browser sessions 9/9, all other suites passing. |
| 2026-12-16 | (see git log) | "master" role removed (owner): backend role checks, API types (`openapi.yaml`, api-zod, api-client-react), every page and the Packages screens now use Super Master only. Role option, chip and labels commented out; demo `master` user commented out of the seed and the login demo list. Texts: "Master or Admin role required" → "Super Master or Admin role required", "Manager or Master role required" → "Admin or Super Master role required". Edit user: the Modules box is hidden for Super Master (was hidden for Master; Super Master ignores the ticks). Test: sign in as Super Master, Admin, Manager; Users (no Master chip / option), Add / Edit user, Companies, Products, Locations, Marketed by, Generate codes. |
| 2026-12-16 | (see git log) | 3 authorized Super Masters (owner, from Dhyey's production code): only the 3 emails in `lib/supermasters.ts` can be Super Master. On every server start (and in seed / reset) missing ones are created with no password and get a "set your password" email; **other Super Master accounts and any old `master` accounts are deleted** (kept as in Dhyey's code; owner will review this at the end). Login: unauthorized Super Master → 403; no password yet → 403 "Password not set yet… use Forgot Password". Users API: Super Master role only for those emails; Profile: a Super Master cannot change to another email. SMTP test (System) checks the password of any authorized Super Master. Old `supermaster` demo login commented out (seed, System seed data, login demo list). Test: fresh DB → 3 Super Master rows, demo company seeded; Forgot password with one email → set password → sign in. |
| 2026-12-16 | (see git log) | Email OTP at sign-in for every user, always (owner, from Dhyey's production code): Super Master's OTP goes to the team inbox (`SUPERMASTER_OTP_EMAIL` setting), everyone else's to their own email. OTP still kept hashed on the server (M1), never sent back. In production a failed OTP email = 502 with a clear message (nobody can sign in without working SMTP: test SMTP on UAT first). Settings: the "Email OTP at sign-in" switch is commented out (server ignores it). Login alert email to the team: code kept but OFF (owner: too many emails, shares the Gmail daily limit). Test: sign in as Super Master (OTP in team inbox / server log), Admin, Manager. |
| 2026-12-16 | (see git log) | Customer verify page email code fixed (owner: email stays optional): the page called `POST /api/auth/send-otp` and `/api/auth/verify-otp {email, otp}`, but the server had neither, so a customer who typed an email could never finish. New `lib/customer-otp.ts`: 6-digit code, 5-minute signed cookie holding only an HMAC (the production version held the code itself), one use, wrong tries limited like sign-in, 5 codes per 15 minutes per address; the code is never sent back. Not taken: "email required" on the page and on `GET /codes/public` (owner kept email optional; the server does not store the email, so a server check would add nothing). No page change. Test: verify page → type email → Send code → enter the code → result; wrong code = message; no email = result straight away. |
| 2026-12-16 | (see git log) | Server start (bootstrap) hardened (from the production code): a failed migration (e.g. database made with `db push`) no longer skips the rest of the start-up (password_resets, demo seed, Super Masters); `marketed_by` is created if missing (it was in the schema but not in the first migration). Not taken: the production repo's `0001` migration file (it is not in its migration journal, so it never runs). No screen change. |
| 2026-12-16 | (see git log) | Small UI fixes from the production code: Generate codes → View codes popup is wider (up to 1440px), the toolbar wraps instead of squeezing, the "Columns" control does not shrink, long GS1 / SSCC text wraps inside the QR card, the DataMatrix keeps its shape. Customer verify page: the page background is its own scroll area (fixes pages that could not scroll). Test: View codes at 1366 and 1920 in grid (1–6 columns) and list; verify page on a phone. |
| 2026-12-16 | (see git log) | Deploy files from the production code: Jenkinsfile (SMTP settings as build parameters / Jenkins credential `smtp-credentials`, a "Seed default users & ensure logins" stage that runs `dist/seed.mjs`, purge moved after the cluster check; **the PVC delete is commented out**, owner: purge must never erase the database disk); `build.mjs` also builds `dist/seed.mjs`; `SYSTEM_DOCUMENTATION.md` added with a note on what differs on this branch. |
| 2026-12-16 | (see git log) | Super Master rule changed (owner): (1) accounts are **switched off, never deleted** (old `master` accounts and Super Masters not on the list). To bring a Super Master back, add the email to `SUPERMASTER_EMAILS` and restart (the Users page refuses it otherwise, and a restart would switch it off again); an old `master` account can be given another role on Edit user and switched on; old `master` accounts get a clear "This account type has been removed" at sign-in. (2) The emails are **settings, not code**: `SUPERMASTER_EMAILS` (comma list) and `SUPERMASTER_OTP_EMAIL` (empty = own email); `ADMIN_NOTIFICATION_EMAIL` for the (off) login alert. Empty `SUPERMASTER_EMAILS` = rule off: nobody is switched off and a fresh database gets the old demo `supermaster` (so a missing setting can never lock everyone out). Added to `.env.example` and as Jenkins parameters (written to the cluster only when given). Login demo list and System seed data show the `supermaster` line again (local demo). |
| 2026-12-16 | (see git log) | QC fixes: Jenkinsfile no longer has an email address as the SMTP_USER default (empty = Jenkins credential `smtp-credentials`); the "switch back on" note corrected (see the row above). |
| 2026-12-16 | `9214ad0` | Shared field format checks (`lib/validators.ts`) + Company form; fix Save section without checks and the missing Unsaved changes chip |
| 2026-12-16 | `19abef1` | Marketed by form: format checks, GSTIN → PAN auto-fill |
| 2026-12-16 | `cfa52df` | Location form: phone and GLN checks; fix Save section and Unsaved changes |
| 2026-12-16 | `8249c9d` | Add / Edit user: email and phone checks |
| 2026-12-16 | `5fcb7ff` | Packages: Plant dropdown layout fixed (class clash with the checkbox card) |
| 2026-12-16 | `eefd4e9` | Packages → Company details: same format checks; GS1 hint 7 to 11 digits; domain example without https:// |
| 2026-12-16 | `5f12ec8` | Packages: calendar / dropdown near the bottom no longer cut off |
| 2026-12-16 | `e370f25` | Sign-up: stricter GST, email and website checks |
| 2026-12-16 | `c68acdd` | Packages → Billing: a deal saved to start later shows on the Billing card and fills Change deal (was empty "Set deal", looked unsaved) |
| 2026-12-17 | `02ac0d5` | Design preview: Billing → QR codes day by day |
| 2026-12-17 | `8d60348` | Read-only API: Generate presses per month (owner approved) + test |
| 2026-12-17 | `2f77b72` | Billing: QR codes day by day card + QR codes page |
| 2026-12-17 | `1406596` | Packages: 3-step approve, Machines after approve, company Overview tab |
| 2026-12-17 | `e977ee0` | Billing period filter (FY / month / all time) |
| 2026-12-17 | `8b4d9eb` | After Approve: clear last setup step (approved summary + machines yes / no) instead of the full Machines page |
| 2026-12-17 | `126c3b3` | Company details merged into Overview (one company page); PAN from the GSTIN on Edit |
| 2026-12-18 | `85c5939`…`57c602d` | Packages QC (owner "9/10"): P0 fixes, decisions A (first month by days, backend), B (Prices), C (one Companies), D (prices required), P1/P2 polish for Super Master and company users |
| 2026-12-18 | `dd4c15a`…`ae01698` | To 9/10: full-name greeting, website not as verify domain, one Company details card, Export CSV, Delete company, table fit |
