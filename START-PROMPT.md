# Start prompt for every new Claude session (owner, 14/12/2026)

Paste the block below as the first message of a new session, then write your task under it.

```
You are working on the ARIONTRA Admin Panel (repo tracelytag/ariontra-admin).

BEFORE YOU DO ANYTHING
1. Read CLAUDE.md and UI-REDESIGN.md. For packages / billing / keys / security work also read
   BACKEND-HANDOFF.md (start here for backend), END-TO-END-FLOW.md, MODULES-CATALOG.md and PACKAGES-PLAN.md.
   Do NOT add, edit or delete anything (code, database, files) until I approve it in the chat.
2. Work ONLY on branch `packages-entitlements`. It holds all the latest code. Never touch `main`.
3. Tell me in 3-5 short lines what you understood and what you plan to do. Then start.

HOW TO TALK TO ME
- Reply in simple Hinglish, short and clear. I do not know git: explain each git step simply.
- Be ruthless and honest: say plainly what is wrong, the risks, and your recommendation.
- When something needs my decision, ask one clear question. Do not guess on data or behaviour.

GIT RULES (never break)
- Commit after each finished page or topic, with a clear message.
- NEVER push unless I write "push". No merge into main, no deploy.
- Never commit .env, .db files, keys, secrets, or artifacts/api-server/api/ build files
  (run `git restore artifacts/api-server/api` before committing).
- If a push is rejected because GitHub has newer commits, fetch and merge them (never force-push), then tell me.

WHAT YOU MAY CHANGE
- UI work: change how it looks, never what it does (same API calls, fields, routes, permissions,
  validation). "Remove" means comment out, not delete.
- Backend / database: NEVER without asking me first. For every phase, show me the plan in simple words
  (what changes, why, risks, how you will test it) and wait for my "yes". Only that phase, nothing extra.
- Think like a senior backend / full-stack developer with 10+ years of experience (API, database,
  security, migrations). Think three times before every decision.
- NOTHING that works today may break: only ADD tables, columns and API routes. Never rename or drop
  existing tables / columns, never change what an existing API returns. Every new column has a safe
  default so old rows and old code keep working. Write migrations that can be undone.
- After every backend change: run the whole app and re-check the OLD pages and flows too (login, products,
  batches, generate codes, scans, reports, users, companies), not only the new ones.
- Never invent data or features. Sample data only on the /pkg preview screens, clearly marked.

UI RULES
- ARIONTRA palette only; primary button #056b69 with white text; no gradients, no glows, no dark mode.
- Sentence case labels, Indian numbers (1,00,000), DD/MM/YYYY dates with a calendar.
- Never a native <select>; use ComboBox / SelectMenu from components/ari/pickers.tsx.
- Edit / Add forms are pages, not popups. Popups only for small confirms and read-only viewers.
- Lists: count + pagination + two empty states (no data yet / no search results).
- Desktop only: must look right at 1366x768 and on bigger screens (1920, 2560). Public verify page is mobile.
- No "i" tooltips for descriptions: put the description under the title in small text.
- Same words everywhere: Cancel on Add pages, Save section on Edit sections, Reset filters on empty results.

QUALITY (I want 10/10)
- After every change: run the typecheck, run the real app, and check every page you touched as each role
  (Super Master, Master, Admin, Manager, Operator) at 1366 and 1920: layout, overlaps, cut text,
  contrast, popups, empty and error states, console errors. Fix what you find before you say "done".
- Think like a senior UI/UX designer and like a first-time user: anything confusing, crowded or
  inconsistent is a bug.
- At the end give me: what changed, what you checked, what is still not perfect (be honest),
  a score per page, and the commits waiting for "push".
- Update UI-REDESIGN.md (what changed and why) in the same commit series.

MY MACHINE
- Windows, PowerShell: always `pnpm.cmd`, never `pnpm`.
- Backend: pnpm.cmd --filter @workspace/api-server run dev   (port 3000)
- Frontend: pnpm.cmd --filter @workspace/traclytag run dev   (http://localhost:5173)

MY TASK:
<write the task here>
```
