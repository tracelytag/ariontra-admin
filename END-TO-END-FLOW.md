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

## Sawal (owner) — har ek ke saath meri salah
Neeche numbered list chat mein bhi di hai. Jawab aane par yahan "Decided" mein likhenge.

1. **Sign-up form par price dikhe?** Salah: nahi. Sirf package naam + kya milega + "Price aapki zaroorat ke hisaab se".
2. **Approve kaun kar sake?** Salah: sirf Super Master (Master nahi).
3. **Deal bhare bina approve?** Salah: ho sake, par company par laal "Deal set nahi" aur statement nahi banega jab tak deal na ho.
4. **Station mahine ke beech mein laga / hata?** Salah: mahine mein ek din bhi chala to poore mahine ka charge.
5. **Package mahine ke beech mein badla?** Salah: modules turant badlein; naya software rate agle mahine ki 1 tarikh se.
6. **Carton / pallet (SSCC) codes ka bill?** Code mein 2 level hain: unit aur shipper (SSCC). Salah: sirf unit QR gine jayein; SSCC free.
7. **Mobile mapping app ka charge?** Salah: har phone ek device; rate deal mein, default ₹0.
8. **Paisa baaki ho to kuch ruke?** Salah: apne aap nahi. Super Master ke paas "Code generation rok do" button; client ko banner dikhe.
9. **Client mein billing kaun dekhe?** Salah: sirf company Admin; Admin chahe to kisi user ko "Billing" right de.
10. **Statement mein discount / adjustment?** Salah: haan, "Adjustment" line (+ ya −) reason ke saath.
11. **Statement email se jaye?** Salah: haan, har mahine 1 tarikh ko client Admin ko.
