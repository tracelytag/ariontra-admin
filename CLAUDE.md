# CLAUDE.md: ARIONTRA Admin Panel UI redesign

## Packages, billing and security work (branch `packages-entitlements`, owner 13/12/2026)
Since 14/12/2026 this branch also holds all UI redesign work (merged from `ui-upgrade-07-12-2026` and `dashboard-ui-07-12-2026`). For packages work, the source of truth, read before any packages / billing / keys / security work:
- `END-TO-END-FLOW.md`: the agreed flow from sign-up to billing, with every owner decision (no open questions as of 13/12/2026).
- `MODULES-CATALOG.md`: every feature of the "Packages & Pricing" PDF (Dec 2026) mapped to a module: core (always on), toggle modules with Starter / Growth / Enterprise defaults, limits, contract / billing fields, and what each module hides when it is off.
- `PACKAGES-PLAN.md`: code findings (security holes S1–S6, current plan gating) and the phases.
- `BACKEND-HANDOFF.md` (14/12/2026): how the backend works, the agreed backend plan for the 29 screens, the owner rules (no add / edit / delete without approval; old backend never changed; one source of truth) and the open questions. **Start backend work here.**
- Design previews (end to end, v5, clickable prototype): `design-previews/packages-admin-v5.html` (Super Master, 18 screens: All companies, Requests, Review request (2 steps), Reject request, Package & limits, Billing, Record payment, Add adjustment, Change deal, Machines & devices, Add machine, Edit machine + station key, Company details (edit per card), History, Billing for all companies, Emails, Packages (templates), Edit / New package) and `design-previews/packages-client-v5.html` (client, 11 screens: sign-up package step, request sent, sign-in blocked, dashboard banners, Users, Add user rights, limit full, Generate codes (unchanged, same as the app), Settings General / Your package / Billing). Tabs, Edit, steppers, toggles (with dependencies), save bar, confirms and filters all work. Waiting for owner review. `company-package-v4.html` is the older version.
Rules for this work:
- **No backend / database code without the owner's explicit approval per phase.** As of 13/12/2026 there is no backend approval; only reading code, plans and HTML previews.
- Ask the owner about the flow before designing a screen. Design from the app's real code and `ari-v2.css`, not from old static previews.
- Prices are negotiated per company: never hard-code PDF prices; they are hints only.
- Bill QR codes only from a record of each "Generate codes" press, never by counting the `codes` table (the public scan page inserts placeholder "INVALID_" rows on the first product).
- Commit on `packages-entitlements`; push only when the owner says "push".

Read this file and `UI-REDESIGN.md` before doing anything in this repo.

## The project
- This repo is the ARIONTRA Admin Panel (the code is still branded "TraclyTag"). We are doing a **UI/UX redesign only**.
- **Golden rule: change how the admin panel looks, never what it does.**
- **Work only on branch `packages-entitlements`** (owner, 14/12/2026: everything on one branch). `ui-upgrade-07-12-2026` and `dashboard-ui-07-12-2026` were merged into it (`5c2d3df`); do not commit to them, `ui-redesign` or `main` any more. `main` is the untouched baseline: never check it out to edit, never commit to it, never merge into it, never deploy.
- Was: work only on `ui-upgrade-07-12-2026` (owner, 2026-12-07).
- `UI-REDESIGN.md` (repo root) is the source of truth: status per screen, per-page decisions, scope exceptions the owner approved (§3), roles (§3a), backend work for other teams (§4), things to hide (§5), test steps (§7), change log (§8).
- Frontend: `artifacts/traclytag` (React 19, Vite, Tailwind v4, shadcn/Radix). Backend: `artifacts/api-server` (Express + Drizzle + PostgreSQL). Shared DB schema: `lib/db`.

## Non-negotiable restrictions
1. UI only. Same API calls, same fields, same data bindings, same routes, permissions, validation and workflows.
2. No new modules, pages, fields, tables, columns or data. No backend, API, database or business-logic changes. Exceptions only if the owner approves them, and then they go in `UI-REDESIGN.md` §3.
3. Never invent functionality or data that does not exist.
4. **"Remove" a section means comment it out in the code, not delete it**, so it can come back.
5. When in doubt, STOP and ask the owner.

## Approval workflow (every screen)
1. Inspect the existing page first.
2. Make a design preview first (HTML in `design-previews/`), explain the changes, and wait for the owner's explicit approval. Silence is not approval.
3. Write the UI code only after the design is approved.
4. Run the typecheck for the frontend: `pnpm.cmd --filter @workspace/traclytag run typecheck`.
5. Update `UI-REDESIGN.md` (status table, the page's section, test steps, change log).
6. Commit with a clear, descriptive message. One page or topic per commit.
7. **Push only after the owner explicitly says to push.** Design approval is not push approval. Push approval is not merge or deploy approval.

## UI code rules
- **No popups (or drawers) for Edit or any form (owner, 2026-12-08):** Edit / Add / forms are pages with their own route (see `UI-REDESIGN.md` §3 exception 14). Only small Delete / Regenerate confirms, read-only viewers and the Customer scan history drawer may stay as popups.
- Reuse the classes in `artifacts/traclytag/src/styles/ari-v2.css` and the shared dropdowns/pickers in `artifacts/traclytag/src/components/ari/pickers.tsx` (ComboBox / SelectMenu). **Never use a native `<select>`.** Date fields allow typing DD/MM/YYYY and picking from a calendar.
- Add each redesigned route to `isV2Page` in `artifacts/traclytag/src/components/layout/AppLayout.tsx`.
- Desktop/laptop only (check at 1366×768). No mobile layouts for admin screens. The public customer verify page is the only mobile page.
- **No dark mode** anywhere.
- Sentence-case labels ("Add product"), Indian number format (1,00,000), count + pagination on lists, two empty states (no data yet / no search results).
- Colours: only the locked ARIONTRA palette v1.1 (see `UI-REDESIGN.md` and the approved previews). Primary buttons use `#056b69` with white text. Never white text on teal or mint. No gradients or glows. Illustrations may use their own colours.
- Use the official ARIONTRA logo files only. Never redraw or change the logo.
- The full TraclyTag → ARIONTRA rename is deferred (only Login/Registration use ARIONTRA branding now).

## Business rules already decided (do not change)
- Edit Product: only SAP Description, Product Logo, Caution Logo, Label PDF and the packing ratio are editable. Everything else is locked.
- Batches are never edited or deleted. Status is only "Activated" or "Expired" (after the expiry date).
- Mapping Code page is monitoring only (in-admin mapping is removed).
- More decisions per page are in `UI-REDESIGN.md`.

## Working mode (owner, 2026-12-07) — overrides the per-page approval wait
- Do NOT ask the owner for confirmation page by page. The v3 design system (`CLAUDE-CODE-HANDOFF.md` §5 + `design-previews/products-shell-v3.html`) is the approved look for every remaining page; apply it and keep going until no page is left.
- **No browser checks** (token cost). Instead review every changed line yourself before each commit: same API calls / fields / routes / permissions, no native `<select>`, nothing deleted (comment out), JSX/CSS side effects on other pages, 1366×768 fit. Then run the typecheck.
- One commit per page (code), plus the `UI-REDESIGN.md` update. **Push only when the owner says "push".**
- Where a page needs an owner decision that the docs do not settle, choose the option that changes no data or behaviour, note it in `UI-REDESIGN.md` under the page, and continue.
- Keep token use low: read only what you need, no screenshots.

## What is next (order) — updated 2026-12-07 for Design System v3
Owner handoff `CLAUDE-CODE-HANDOFF.md` (Design System v3) is the look for every page; preview `design-previews/products-shell-v3.html`.
0. Done: v3 shell + Products list (browser check still pending). Settings was redone and pushed (`ded4fde`); the old `settings-redesign.patch` is obsolete (it does not apply).
1. Re-skin the other v2 pages to v3, in this order: Add / Edit Product, Batches + Add Batch, Generate Codes list + form, Mapping Code, Customer Scan, Reports, Profile, Settings.
2. Then the old pages below (restyle their v2 previews to v3 first):
Old list (kept for reference):
1. ~~Settings~~ (done, `ded4fde`)
2. Marketed By (`pages/marketed-by.tsx`): `design-previews/marketed-by-v2.html`
3. System (`pages/system.tsx`): `design-previews/admin-pages-v2.html` → System
4. Users (`pages/users.tsx`, `pages/new-user.tsx`): admin-pages preview → Users
5. Locations (`pages/locations.tsx`, `pages/new-location.tsx`): admin-pages preview → Locations
6. Companies (`pages/companies.tsx`, `pages/new-company.tsx`): `design-previews/companies-v2.html`
7. Support (`pages/support.tsx`): admin-pages preview → Support
8. Dashboard (`pages/dashboard.tsx`): last. Its date filter needs backend `from`/`to`.

On hold (do not touch until the owner says): Passkey + Device Code, Feature Locked popup. (Impersonation banner, Production summary, the 404 page and the Activate device page were redesigned in the final QC, 14/12/2026, owner.)

## The owner's machine (Windows, 8 GB RAM)
- Repo at `C:\ariontra-admin`. The terminal is PowerShell, where `pnpm` is blocked, so always use **`pnpm.cmd`**.
- Run backend: `pnpm.cmd --filter @workspace/api-server run dev` (port 3000). Run frontend in a second terminal: `pnpm.cmd --filter @workspace/traclytag run dev` → http://localhost:5173.
- Local PostgreSQL with demo data. Demo logins: Super Master = one of the 3 authorized emails in `artifacts/api-server/src/lib/supermasters.ts` (no fixed password: use "Forgot password" with the email; the link / code is printed in the backend terminal when no SMTP is set) (16/12/2026; was `supermaster` / `kp_dk@2026`), ~~`master` / `master123`~~ (role removed 16/12/2026), `demo_admin` / `admin123`, `demo_manager` / `manager123`, `demo_op` / `op123`. The OTP is printed in the backend terminal (`OTP Code for ... >>> ______ <<<`).
- **Never commit `.env`** (or any `.db` file).
- Running the backend rebuilds the tracked files in `artifacts/api-server/api/`. **Never commit them.** Run `git restore artifacts/api-server/api` before committing or pulling.
- RAM is tight. Don't start extra heavy processes.

## How to work with the owner
- **Reply in Hindi/Hinglish**, simply. The owner does not know git: handle git hygiene yourself (check status, test before commit, separate commits, never touch `main`) and explain each git step simply before doing it.
- Be ruthless and upfront before acting: say plainly what should be done, the risks, and recommend against bad options.
- **Ask before opening pages in a browser for screenshots or checks** (it costs tokens). Keep a list of pages not browser-checked and check them together at the end, telling the approximate token cost first.
- On every push: a descriptive commit message AND an updated `UI-REDESIGN.md`.
- If the usage limit runs out mid-work, stop and continue after it resets. Never suggest buying more.
- A PDF of all redesigned screens is made only when the owner says "approved".
