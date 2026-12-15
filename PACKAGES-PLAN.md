# ARIONTRA — Packages, keys aur security ka plan

Branch: `packages-entitlements` (base `dashboard-ui-07-12-2026`, commit `0df2a49`).
Likha: 13 Dec 2026. Sirf code padha gaya hai; app chalayi nahi gayi, koi code nahi badla.
Status: **backend / database approval abhi NAHI hai.** Is file ke kisi bhi phase ka code tab tak nahi likha jayega.

---

## 1. Code padh ke kya mila (verified)

### 🔴 Bahut urgent (aaj ki live problem)

> **15/12/2026: S1–S5 (and S7) closed by Phase S on branch `packages-entitlements`**, and the second QC closed C1–C3, H1–H5, M2, M4–M6 (passkey takeover, reset by code alone, upload XSS, cross-company mapping, sign-up without approval; see BACKEND-HANDOFF.md). Live `main` still has all of them until this branch is deployed.

| # | Problem | File | Asar |
|---|---|---|---|
| S1 | Bearer bypass: cookie na ho to `Authorization: Bearer <kuch bhi>` se login. Token mein `supermaster` likha ho to Super Master ban jaata hai | `api-server/src/middlewares/loadUser.ts` | Koi bhi internet se Super Master ban sakta hai |
| S2 | `GET /api/system/info` poora `process.env` bhejta hai (database URL, `SESSION_SECRET`, SMTP password) | `routes/system.ts:232` | S1 ke saath: koi bhi database password padh sakta hai |
| S3 | `POST /api/system/reset-database` Super Master ke liye khula hai | `routes/system.ts` | S1 ke saath: koi bhi poora database mita sakta hai |
| S4 | `SESSION_SECRET` default `dev-insecure-secret`; login cookie mein sirf user ID hai, isi secret se sign | `lib/session.ts`, `app.ts:43`, `routes/auth.ts` | Agar server par secret set nahi hai to koi bhi kisi bhi user ki cookie khud bana sakta hai |
| S5 | `GET /api/codes/debug/recent` bina login ke recent codes dikhata hai | `routes/codes.ts:21` | Codes ka data leak |
| S6 | Support page har company user ko "API authorization token" (`supermaster` / `demo_admin` / `demo_op`) dikhata tha | `traclytag/src/pages/support.tsx` | Redesign mein UI se chhupa diya hai, par S1 khula hai to bekaar |

### 🟠 Packages ke liye important

- **Company API key (`tt_live_…`) kahin check nahi hoti.** Bas banti hai aur dikhti hai (`routes/companies.ts:87`). Support page ka curl example ise Bearer mein bhejta hai → server use `demo_op` maan leta hai.
- **Plan lock sirf frontend mein hai** (`App.tsx:112`, `AppLayout.tsx:93`). Server par koi plan check nahi. Free plan mein Generate codes / Batches / Customer scan band hai, jo PDF packages ke ulta hai.
- **Sidebar bypass:** `isPlanSufficient(...) || userModules.includes(module)`: user module ho to plan lock khul jaata hai.
- **Modules user-wise hain, company-wise nahi** (`users.enabled_modules`, `requireModule` in `lib/session.ts`). Master / Super Master sab bypass karte hain.
- **Server par module check sirf kuch routes par hai:** batches, products, locations, users, reports, `POST /codes`, `/codes/:id/map`, `/codes/scans`. **Marketed By** sirf `requireAuth` hai.
- **Expiry kahin check nahi hoti:** code generation `subscription_expires_at` nahi dekhta.
- **`hideMappingCode`** `system_configs` mein ek global setting hai, sab companies ke liye ek saath.
- **Code → company:** `codes` table mein `company_id` nahi hai; rasta hai code → product → company. Public scan page ke liye yahi use hoga.
- **Company ID:** normal users ke liye server `req.user.companyId` hi leta hai (theek hai). Master / Super Master body ya query se company chun sakte hain (theek hai, unka kaam hi yahi hai). Par `my-company` routes mein Super Master ke liye default `|| 1` hai: galti se company 1 badal sakti hai.
- **Mobile / EXE login:** device-code flow (`/auth/device/code` → `/auth/device/token`) pehle se ek asli user cookie deta hai. Matlab Bearer bypass ke bina bhi devices ka rasta maujood hai. **Par app / EXE aaj asal mein kya bhejte hain, ye repo mein nahi hai.** Aapse ya developer se confirm karna padega.

---

## 2. Kaise karenge: phases

Har phase ke liye alag approval chahiye. Har phase alag commit, push sirf aap ke "push" bolne par.

### Phase S: urgent security fixes (sabse pehle, chhota kaam)

Device toote bina jo ho sakta hai:
1. `/system/info` se `env` hatao (ya sirf safe keys, values chhupa ke).
2. `/codes/debug/recent` band (sirf Super Master, ya hata do).
3. Production mein `SESSION_SECRET` na ho to server start hi na ho; cookie `secure: true` production mein.
4. `reset-database` production mein band.
5. Bearer bypass ko **kam se kam** itna karo: `supermaster` / `master` / `admin` wala mapping hatao. Agar app / EXE ko `demo_op` chahiye to woh temporarily chalta rahe (S1 ka bada hissa band, devices nahi tootenge).

Approx: 1 din. Test: in sab routes ko bina login aur Bearer ke call karke 401 / 403 dekhna.

**Server par abhi `SESSION_SECRET` set hai ya nahi, ye aap check karo** (VPS / k8s ki `.env`). Set nahi hai to aaj hi lambi random value daalo.

### Phase 1: device keys + Bearer poori tarah band

- Har company: 1 client key (public) + har station / mobile ke liye alag auth key (secret, DB mein sirf hash, ek baar dikhegi, alag-alag revoke).
- Nayi table `device_keys` (company_id, type print / aggregation / mobile, plant, hash, last_used, revoked_at).
- Middleware: key valid → company active → code kaam ke liye expiry check → aggregation key tabhi jab company ke paas `aggregation` ho.
- Super Master screen: Company → Stations / devices (list, New key, Revoke).
- Naya mobile app + EXE version jo key bhejega. **Ye release hone ke baad** Bearer bypass poora delete.
- Purani `tt_live_` key: ya to isi system mein client key ban jaye, ya hata do. Tab tak Support page par "ye key abhi kuch protect nahi karti" likha ho.

### Phase 2: entitlement core (server)

- `lib/entitlements/catalog.ts`: saare features aur limits ki list code mein.
- Tables: `plans`, `plan_features`, `plan_limits`, `company_plans`, `company_feature_overrides`, `company_limit_overrides`, `entitlement_log`.
- `getEntitlements(companyId)` = plan template + company exceptions + expiry.
- `/auth/me` mein `entitlements` bhejo.
- Middleware `requireFeature("aggregation")`, `checkLimit("products")`. Har route par lagana, Marketed By samet.
- Expiry: login / data chalu; sirf naye code banna band (`POST /codes`, batch, mapping).
- Exceptions: sirf Super Master, reason zaroori, har badlav `entitlement_log` mein.

### Phase 3: Super Master screens (pehle design preview, v3 design system)

- Packages page (Starter / Growth / Enterprise templates).
- Company → "Package & limits" tab (package, expiry, toggles, limits, reason).
- Companies list: package, expiry columns, "30 din mein expire" filter.
- Client ke liye Settings → "Your package" card.

### Phase 4: gating (frontend + public scan)

- Sidebar aur pages `entitlements` se; purana `getRequiredPlan` aur sidebar bypass hatao.
- Disabled module **chhupa** ho (lock nahi dikhana).
- User modules sirf company ke features ke andar.
- `hideMappingCode` company-wise.
- Public scan page: code → product → company ke features; add-on blocks (feedback, warranty, loyalty, survey) sirf tab dikhe jab company ke paas ho aur expired na ho. Server bhi woh API refuse kare.
- Aggregation off → Mapping, SSCC level, pallet, shipper / pallet reports, station, mobile mapping sab band (purana data read-only).

**Phase 2, 3, 4 ek saath live honge.** Sirf frontend lock = aaj wali kamzori.

### Phase 5: migration

- Script: har company ka usage (products, SKUs, users, plants, aggregation use) → package suggest.
- Super Master assign kare. Bina assign = "Legacy" (aaj jaisa, koi naya lock nahi).
- Purane `subscription_*` columns read-only, baad mein retire.

---

## 3. Order aur risk

1. **Phase S** (abhi; chhota; devices nahi tootenge)
2. Phase 1 (app / EXE developer ke saath)
3. UI redesign pehle merge ho (warna `App.tsx` / `AppLayout.tsx` mein conflict)
4. Phase 2 + 3 + 4 ek saath
5. Phase 5

Pehla client 4–5 mahine mein aana hai, to time hai. **Par S1–S4 aaj ki problem hai agar app internet par live hai.**

## 4. Aapse sawal

1. **Backend approval:** Phase S ke liye approval doge? (Sirf security, koi naya feature nahi.)
2. App abhi internet par live hai? Kis URL par?
3. Mobile mapping app aur station EXE login kaise karte hain: device code se ya fixed Bearer token se? Unka code kiske paas hai?
4. Server par `SESSION_SECRET` set hai?
5. Summary page: aggregation ke saath band, ya alag module?
6. Marketed By: sab packages mein?
7. Billing: mid-month station = poora mahina ya per day? Imported GS1 codes ka bill? Monthly code cap?
8. Product vs SKU ginti: naya "product family" (recommended) ya same-name SKU = 1 product?

## 5. Har phase ka "done"

- Phase se pehle aapki approval.
- `pnpm run typecheck` pass, app local chalti hai.
- Test companies: Starter, Growth, Enterprise, 1 expired, 1 Legacy. Har ek par: sidebar, direct URL, direct API (missing feature = 403), public scan page, device key.
- Rollback note.
- Report Hinglish mein: kya badla, files, kaunse test chale aur result, kya baaki, push status.
