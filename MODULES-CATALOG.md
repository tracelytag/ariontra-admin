# ARIONTRA — Module list (PDF "Packages & Pricing", Dec 2026 ke hisaab se)

Status: **draft, owner review ke liye.** Code isi list se banega (`lib/entitlements/catalog.ts`).
Saare features banenge; jo aaj app mein nahi hai woh "Banana hai" likha hai.

## Ek rule sab modules par
Module **off** = company ke liye:
1. Sidebar se menu item **chhup jaata hai** (lock nahi dikhta).
2. Page ka URL seedha kholo to "Not found" / dashboard par wapas.
3. Server us module ki API par **403** deta hai (company ID login se, body se nahi).
4. Public scan page par us module ka block nahi dikhta (code → product → company).
5. Station / mobile app ki key us module ka kaam nahi kar sakti.
6. **Purana data delete nahi hota.** Module wapas on karo to sab wapas.

Parent module off → uske child modules bhi apne aap off.

---

## A. Core — har package mein, hamesha on (toggle nahi)

| # | Module | PDF features | App mein kya | Aaj |
|---|---|---|---|---|
| C1 | Products | Product management, product digital identity | Products page | Bana hai |
| C2 | Codes | Serialization, QR code generation, GS1 DataMatrix, non-GS1 own codes | Generate codes page, print station | Bana hai (DataMatrix check karna) |
| C3 | Batches | Batch management, batch reconciliation | Batches page + reconciliation view (printed / used / rejected) | Batches bana hai, **reconciliation banana hai** |
| C4 | Consumer verification | Consumer QR verification, consumer scan page, product verification, connected packaging | Public scan page (genuine result, product details, usage / offers) | Bana hai |
| C5 | Dashboard and basic reports | Basic dashboard, basic reports, data export Excel / CSV | Dashboard, Reports (basic), export buttons | Bana hai |
| C6 | Station and line data | Printed and rejected counts from your line | Station se counts, Reports mein | **Banana hai** |
| C7 | Account | Users, locations, profile, settings, support, hosting | Wahi pages | Bana hai |
| C9 | Users, roles and rights | User roles (PDF ka roles hissa) | Company Admin users / managers banata hai aur **har user ke rights** set karta hai (kaunse pages dikhein). Sirf woh pages de sakta hai jo company ke package mein on hain. Users limit mein **sab** gine jaate hain (Admin bhi) | Roles aur per-user modules bane hain |
| C8 | Marketed by | PDF mein nahi | Marketed by page | Bana hai — sab packages mein on (owner confirm) |

---

## B. Toggle modules (Super Master on / off kar sakta hai, har company ke liye)

`S` = Starter, `G` = Growth, `E` = Enterprise. ✓ = package mein default on.

### Verification

| # | Module | PDF feature | Off karne par company se kya chhupega | S | G | E | Aaj |
|---|---|---|---|---|---|---|---|
| V1 | Duplicate detection | Duplicate / already-used detection | Customer scan page par "Repeated" count, filter, column; scan page par "pehle bhi scan hua" warning | — | ✓ | ✓ | Admin page mein hai (frontend), **server par banana hai** |
| V2 | Suspicious-scan flags | Suspicious-scan flags | Customer scan par "Suspicious" KPI, filter, flags; Dashboard insight line; alerts | — | ✓ | ✓ | Frontend mein hai, server par banana hai |
| V3 | Counterfeit cluster map | Counterfeit cluster map | Customer scan / Dashboard par scan map | — | ✓ | ✓ | Map hai (ScanMap) |
| V4 | Hindi + English scan page | Hindi and English scan page and leaflet | Scan page par language switch (sirf English rahega), Hindi leaflet | — | ✓ | ✓ | Labels hain, aaj sabko milta hai |
| V5 | SMS verification | SMS verification | SMS se verify ka option, SMS logs | — | — | ✓ | **Banana hai** |

### Aggregation and traceability

| # | Module | PDF feature | Off karne par kya chhupega | S | G | E | Aaj |
|---|---|---|---|---|---|---|---|
| T1 | Aggregation | Aggregation unit → carton → pallet, SSCC | Mapping code page, Summary page (shipper / pallet summary), SSCC level option in Generate codes, pallet packing, shipper / pallet reports, aggregation station key, mobile mapping app, scan page par shipper info | — | ✓ | ✓ | Bana hai |
| T2 | Track & trace (**needs T1**) | Track & trace | Track & trace page (code / batch ki movement history), scan page par journey | — | ✓ | ✓ | **Banana hai** |

### Warranty

| # | Module | PDF feature | Off karne par kya chhupega | S | G | E | Aaj |
|---|---|---|---|---|---|---|---|
| W1 | Warranty | Warranty activation, period management, expiry tracking, product-wise records | Warranty page, product form mein "warranty period" field, scan page par warranty status | ✓ | ✓ | ✓ | **Banana hai** |
| W2 | Consumer warranty registration (**needs W1**) | QR-based warranty registration by consumers | Scan page par "Register warranty" form, registrations list | — | ✓ | ✓ | **Banana hai** |

W1 PDF mein sab packages mein hai, par **toggle hai**: Super Master company dekh ke decide karega (owner, 13/12/2026).

### Consumer engagement

| # | Module | PDF feature | Off karne par kya chhupega | S | G | E | Aaj |
|---|---|---|---|---|---|---|---|
| N1 | Loyalty and rewards | Loyalty and rewards | Loyalty page, scan page par points / cashback block | — | ✓ | ✓ | **Banana hai** |
| N2 | Feedback and surveys | Consumer feedback and surveys | Surveys page, scan page par feedback / survey block | — | ✓ | ✓ | **Banana hai** |
| N3 | Queries and campaigns | Consumer queries and campaigns | Queries inbox, Campaigns page, scan page par "Ask a question" | — | — | ✓ | **Banana hai** |
| N4 | Customer data platform | Customer data platform | Customers page (har scan ka customer data ek jagah) | — | — | ✓ | **Banana hai** |
| N5 | Marketing automation (**needs N3 + N4**) | Marketing automation | Automation rules page, auto follow-ups | — | — | ✓ | **Banana hai** |

### Analytics and reports

| # | Module | PDF feature | Off karne par kya chhupega | S | G | E | Aaj |
|---|---|---|---|---|---|---|---|
| R1 | Standard analytics | Trends by product, batch and time | Analytics page (trends) | — | ✓ | ✓ | **Banana hai** (Dashboard mein kuch charts hain) |
| R2 | Advanced analytics (**needs R1**) | Across plants and products | Analytics page ke advanced tabs | — | — | ✓ | **Banana hai** |
| R3 | OEE analytics (**needs C6**) | Output, rejects, changeovers by shift | OEE page | — | — | ✓ | **Banana hai** |
| R4 | Custom reports | Reports built around your needs | Reports mein "Custom" section (us company ke liye bani reports) | — | — | ✓ | **Banana hai** |

### Platform

| # | Module | PDF feature | Off karne par kya chhupega | S | G | E | Aaj |
|---|---|---|---|---|---|---|---|
| P1 | Audit trail | Audit trail (kisne kya kiya) | Audit trail page | — | ✓ | ✓ | **Banana hai**. Roles aur user rights core mein hain (C9) |

---

## C. Limits (number, toggle nahi)

| Limit | Starter | Growth | Enterprise | Kya rokta hai |
|---|---|---|---|---|
| Products | 3 | 10 | Tailored | Naya product |
| SKUs | 10 | 50 | Tailored | Naya SKU |
| Users | 5 | 15 | Tailored | Naya user (Admin + managers + operators, sab milake) |
| Plants (= Locations) | 1 | 2 | Tailored | Nayi location |

Limit sirf **naya** banana rokti hai. Purana kuch lock / delete nahi hota. QR codes par limit nahi (per code bill).

## D. Contract / billing fields (toggle nahi, company page par likha rahega)

| Field | Kya |
|---|---|
| Package price | Starter ₹12,000, Growth ₹19,999, Enterprise custom (from ₹19,999) / month |
| Station software | ₹4,999 / station / month; print aur aggregation alag gine |
| QR code rate | Per code, volume rate (quote se) |
| GS1 consulting | Basic (Starter) / Full (Growth, Enterprise) — service |
| Dedicated hosting | Enterprise, quoted |
| Data retention | Per contract |
| Machine, services | One-time / quoted — app ke bahar |

---

## Owner ke faisle (13/12/2026)
- Package mein jo module on hai, wahi company ko dikhega. Baaki chhupa.
- Enterprise wale (Queries & campaigns, CDP, Marketing automation) **alag-alag toggle**, default sirf Enterprise mein.
- Roles + user rights sab packages mein (C9). Users limit sab users milake (5 = Admin samet 5). Sirf audit trail Growth se (P1).
- Summary page = shipper / pallet summary → Aggregation (T1) ka hissa.
- Warranty (W1) toggle; Super Master company dekh ke on / off karega.
- Duplicate, Suspicious, Map (V1–V3) alag toggle.
- Plant = Location.
