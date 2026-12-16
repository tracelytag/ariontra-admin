# Handoff for Dhyey: production code merged into this branch (16/12/2026)

**Branch to use from now on:** `16/dec/live/pending` (same code as `packages-entitlements`) in `tracelytag/ariontra-admin`.
Please stop working in `original-production-dhyey-code-`. That repo has 383 unresolved conflict markers
(`<<<<<<< HEAD`) in 51 files and will not build. Its UI is the old copy from 9 Dec.

## What was done
Your production changes (the `HEAD` side of the conflicts, compared with our commit `41689c6` from 9 Dec) were moved
one by one onto the latest code, which also has Packages & billing and the security fixes. The latest code was the
base, and nothing of ours was overwritten.

## Owner decisions (16/12/2026)
| Topic | Decision |
|---|---|
| `master` role | **Removed everywhere**, Packages screens included. |
| Super Master | Only the emails in the **`SUPERMASTER_EMAILS`** setting (comma list). The emails are **not in the code**. |
| Extra / old accounts | **Switched off (`is_active = false`), never deleted.** To bring one back, add the email to the setting and restart. |
| Empty `SUPERMASTER_EMAILS` | Rule off: nobody is switched off, and a fresh DB gets the old demo `supermaster` (no lock-out). |
| Sign-in OTP | **Always on for every user.** Super Master OTP goes to `SUPERMASTER_OTP_EMAIL` (empty = their own email). The Settings on/off switch is commented out. |
| Login alert email | **Off.** The code is kept as a comment; the inbox would be `ADMIN_NOTIFICATION_EMAIL`. |
| Customer verify page | **Email stays optional.** A code is needed only when an email is typed. |
| Jenkins purge | **Never deletes PVCs** (database disk). That line is commented out. |

## Your changes: taken / changed / not taken
- **Taken:** master removal, Super Master accounts + set-password email, OTP for all, mail.ts (Gmail, SMTP check at
  start), `/auth/send-otp` customer route, migration try/catch, `marketed_by` CREATE IF NOT EXISTS, View codes popup +
  verify page layout fixes, `seed.mjs` build, Jenkins SMTP params + seed stage, `SYSTEM_DOCUMENTATION.md`.
- **Changed (safer):**
  - Sign-in OTP stays hashed on the server (our M1), not in the `temp_otp` cookie, and is never returned in the answer.
  - Customer OTP cookie holds an HMAC, not the code.
  - OTP uses `crypto.randomInt`.
  - The set-password link uses `frontendBase()`.
  - Accounts are switched off, not deleted.
  - Super Master step runs *after* the demo seed (yours made a fresh DB skip the seed).
  - A Super Master cannot change their profile email to an unlisted one.
- **Not taken:**
  - Old UI (ours is newer).
  - `ThemeToggle` (no dark mode).
  - `traclytag.db`, `uploads/*`, `k8s/01-configmap-secrets.yaml`, `api/index.js`.
  - The `0001` migration: it is not in the journal, so it never runs.
  - "Email required" on the verify page.
  - The PVC delete.
  - Hard-coded emails.

## Commits (on top of `45992d2`)
```
4e43771 Remove the "master" role everywhere
ba88da9 Mail: Gmail support and SMTP check at start
01b8491 Only 3 authorized Super Master accounts
d5cc9b4 Email OTP at sign-in for every user
1100d5f Test suites: sign in with password + email OTP, no master user
038d129 Customer verify page: add the missing email code route (the page called it, the server had none)
0e2a88b Server start: keep going after a failed migration, ensure marketed_by
a2e781b View codes popup and verify page: small layout fixes
99825c7 Deploy: Jenkins SMTP + seed stage, build seed.mjs, system doc
d83ec30 Super Master: switch off instead of delete, emails from settings
4b2db41 QC: no email addresses in the repo, correct the docs
```

## Tested (fresh test database per suite, real server)
| Suite | Result |
|---|---|
| Old flows | 107 checks, 18 changed, all of them `master` (expected) |
| pkg read | 76 / 76 |
| pkg write | 114 / 114 |
| pkg enforce | 42 / 42 |
| pkg billing | 32 / 32 |
| pkg client | 22 / 22 |
| Security | 93 / 93 |
| Typecheck | Frontend, backend and scripts all pass |

Not done yet: a browser check of Login, Users, Settings, View codes and the verify page.

## Dhyey: to do
1. **Change the secrets now.** `k8s/01-configmap-secrets.yaml` in the public production repo has real-looking
   `SESSION_SECRET`, `DATABASE_PASSWORD` and `API_AUTH_TOKEN`. Change them on the server, then make that repo private
   or archive it.
2. **UAT / production settings:**
   - Add `SUPERMASTER_EMAILS` and `SUPERMASTER_OTP_EMAIL` to the config map, or use the new Jenkins parameters.
   - Set SMTP. With OTP for everyone, **no one can sign in without working email.**
3. **Jenkins:** `SMTP_USER` has no default now. Give `SMTP_USER` + `SMTP_PASS`, or the `smtp-credentials` credential.
4. **Review** `lib/mail.ts`, `lib/supermasters.ts`, `lib/customer-otp.ts`, the `Jenkinsfile` and `bootstrap.ts`, and
   check the sign-in flow on UAT.
5. **Tests:** see `artifacts/api-server/pkg-test/README.md`. Start the API with `API_LOG=<log file>`, because the
   OTP is read from the server log.
6. Do not merge into `main` or deploy without the owner's OK.

More detail: `UI-REDESIGN.md` (change log 16/12/2026), `SYSTEM_DOCUMENTATION.md`, `BACKEND-HANDOFF.md`.
