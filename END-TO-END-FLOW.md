# ARIONTRA — Package se billing tak: poora flow

Status: draft, owner ke saath 13/12/2026 ko tay hua. `?` wali jagah owner ka jawab baaki hai (neeche "Sawal").
Modules ki list: `MODULES-CATALOG.md`.

---

## 1. Sign-up (client)
1. Client registration form bharta hai: naam, email, phone, company naam, website + **package chunta hai** (Starter / Growth / Enterprise).
2. Submit → "Request mil gayi, approve hone par email aayega."
3. Company status **Pending**. Login band: "Request review mein hai."
4. Super Master ko naya request dikhta hai (Companies → Requests, sidebar par count).

## 2. Review aur approve (Super Master)
1. Companies → Requests → company kholo.
2. Dikhta hai: kisne sign-up kiya, kaunsa package maanga.
3. Package chuno (maanga wala ya alag). Modules aur limits package se aate hain; koi bhi badal sakte ho (jaise Starter mein products 3 → 15).
4. Validity: start date + length → end date.
5. Badlav ho to reason zaroori.
6. **Approve** → company Active, client ko email, login khulta hai. Ya **Reject** (reason ke saath, email).

## 3. Deal set karna (Super Master → Company → Billing → Deal)
Har rate negotiable; PDF rate sirf hint. Har rate ke saath "kab se laagu" date; purane mahine nahi badalte.

| Item | Kya bharte hain |
|---|---|
| Software | ₹ / month |
| QR codes | **Pack**: N codes = ₹X / month + extra rate ₹Y per code. Ya **sirf per code** rate |
| Recurring extras | Hosting, service: amount + monthly / yearly + start date |

Decided: QR pack **calendar month** ka; bache QR agle mahine **carry nahi** hote.

## 4. Machines (Super Master → Company → Machines)
Har machine ek line: naam / type, serial no., plant, install date, **machine price (ek baar)**, **station software ₹ / month** (har machine ka alag), **AMC** (amount, start, yearly, agla due), station key (Devices se link).
Saari companies ke liye: "Is mahine kiska AMC due hai."

## 5. Client kaam karta hai
- Sidebar mein sirf package ke on modules.
- Company Admin users / managers banata hai, har user ke rights set karta hai (sirf company ke on modules mein se). Users limit = sab users milake.
- Limit poori → naya item nahi banta; purana sab chalta.
- QR banne par count exact (har code ki date database mein).
- 80% QR pack par alert (client + Super Master).

## 6. Mahine ka statement (app khud, calendar month)
QR pack + extra QR × rate + software + stations × rate + is mahine due extras (AMC, hosting) + ek-baar items (machine) = Total.
GST 18% approx dikhta hai ("approx, invoice Unique Techno Mech alag se").

## 7. Payment (manual)
Super Master → Billing → **Payment received**: date, amount, mode, UTR.
Balance = total bill − total paid → "₹22,000 baaki". Sab date-wise record.

## 8. Company kya dekhti hai (Settings → Billing, read-only)
Is mahine QR (pack mein kitne bache, extra kitne), har mahine ka statement, machines + AMC due, kitna diya, kitna baaki.

## 9. Super Master overview
Saari companies: is mahine ka bill, paid, baaki, AMC due, QR pack 80%+ wale, package expiring.

## 10. Badlav, expiry, renewal
- Package / limits / modules kabhi bhi badlo (reason + log).
- Expiry se 30 din pehle banner + email (30, 7, 1 din).
- Renew: nayi end date + payment note.
- Expiry ke baad: login + data chalu, naye codes band.
- Purani companies "Legacy" — package aur deal assign hone tak aaj jaisa.

---

## Decided (owner, 13/12/2026)
1. Sign-up form par price nahi; sirf package naam + kya milega.
2. Approve sirf Super Master.
3. Deal ke bina approve ho sakta hai; company par laal "Deal set nahi", statement nahi banega jab tak deal na ho.
5. Package beech mein badla: modules turant, naya software rate agle mahine ki 1 tarikh se.
4. Station charge **machine lene wale mahine se poora mahina** lagta hai; din ka hisaab nahi.
6. **Sirf "Generate codes" page se bane codes gine jayenge.** Generate dabaya = utne codes bill mein. Bache codes carry nahi.
   Code mein mila: scan page par anjaan code scan ho to server `codes` table mein ek nakli "INVALID_…" row bana deta hai, database ke **pehle product** par (kisi bhi company ka). Isliye bill `codes` table ki ginti se **nahi** banega; har Generate dabane ka alag record rakhenge (company, product, level, quantity, date, user) aur bill usi se. Nakli row wali galti alag se theek karni hai.
7. Mobile mapping app ka alag charge nahi; machine ke station software mein shamil.
8. Baaki paise par apne aap kuch nahi rukta; Super Master ke paas "Code generation rok do" button, client ko banner.
9. Billing company Admin ko hamesha dikhe; Admin ek setting se baaki users ke liye dikhaye / chhupaye.
10. Statement mein "Adjustment" line (+ / −) reason ke saath.
11. Statement email har mahine 1 tarikh ko client Admin ko.

12. Package expire hua aur renew nahi hua: software + station charge **expiry ke agle mahine se band**; statement mein "Expired" likha.
(Machine wapas / band hone ka rule: owner ne abhi zaroori nahi maana.)

Flow poora — koi sawal baaki nahi.

## Package templates (owner, 14/12/2026)
13. Super Master package templates badal sakta hai: **Companies → Packages** tab (All companies / Requests / Billing ke saath).
14. Template mein badal sakte hain: default modules on/off, default limits (ya "Set per company"), sign-up page par naam / dikhe ya chhupe, "Most chosen" tag (sirf ek package par), aur **naya package** bana sakte hain ("Start from" Starter / Growth / Enterprise / khaali).
15. Template badalne se **pehle se approved companies par kuch nahi badalta**; sirf naye approval par naya default lagta hai.
16. Template save par **reason zaroori**; Packages ki "Recent changes" mein kisne, kab, kya, kyun.
17. Sign-up page par package card mein **sirf naam** (icon ke saath, Growth par "Most chosen"); limits / description nahi. Price kabhi nahi.
(Design preview: `design-previews/packages-admin-v5.html` screens 17 Packages, 18 Edit package.)

## Generate codes page (owner, 14/12/2026)
18. **Generate codes page jaisa hai waisa hi rahega.** Us page par koi count, pack, bar, banner ya "kitne bane / kitne bache" nahi dikhega. Ye sab sirf Settings → Billing (aur dashboard banner) mein. Code generation ruka ho ya package khatam ho, to bhi page wahi rahega; button dabane par server ka error message dikhega (jaise aaj app mein hota hai).
