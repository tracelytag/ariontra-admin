# ARIONTRA Admin Panel: UI Redesign Log

This file is the single place to see what the UI redesign has changed, what is still pending, and what other teams need to decide or do. **Update it with every push to `ui-redesign`.**

- **Branch:** `ui-redesign`. `main` is the untouched baseline. Nothing is merged or deployed.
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
| App Shell: Sidebar | ✅ [preview](https://claude.ai/artifact/AMKgjHVEGWnZwy6wTXHbLy) | ✅ | ✅ `f62f1af` | ⏳ not yet |
| App Shell: Header, "Feature Locked" popup | ✅ (same preview) | ⏸ not yet decided | ❌ | – |
| Dashboard | ✅ [preview](https://claude.ai/artifact/Tsg2ZJPmouJJ21zPy2rTfD) | 🔄 design agreed; **code deferred to the end** (owner) | ❌ | – |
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

---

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

- [ ] **Product edit locks (owner decision, 2026-11-22). Backend must enforce them.**
  - After a product is created, **only these can be edited:** SAP Description, Product Logo, Caution Logo, Label PDF.
  - **Everything else is locked:** Product Name, SKU ID, GTIN, MRP, Company, Serialization mode (GS1 / non-GS1), Unit, Weight value/unit, L1/Shipper sizes, Marketed By, Registration No, HSN Code and caution text.
  - Why: batches and codes reference the product *live* (no snapshot). Editing name, MRP or GTIN rewrites the history of codes that are already printed, and changing company, serialization mode or pack sizes breaks aggregation and code formats.
  - Today the edit form disables only some of these fields, and `PUT /api/products/:id` accepts **every** field. The API must reject changes to locked fields.
  - Future (if MRP revisions are needed): store MRP per batch instead of editing the product.
  - Related: `DELETE /api/products/:id` cascades to all batches and codes (`onDelete: cascade`). The UI has no delete button today; keep it that way unless the backend blocks deletion of products that have codes.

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
- **Login status line:** "GLOBAL SYSTEM STATUS: NOMINAL" and "TZ: UTC+00:00" are hard-coded text, not real status.

---

## 7. How to test the login changes locally (before merge)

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
9. **Visual checks:** at 1440×900 and 1280×800, the logo, icons and both illustrations animate; switching Sign In ↔ Registration crossfades.
10. Run `pnpm run typecheck` from the repo root (it builds the shared libs first) and confirm there are no errors.

---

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
