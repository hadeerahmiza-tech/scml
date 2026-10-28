# Taska Si Comel — childcare management system

Built from `../SICOMEL_BUILD_INSTRUCTIONS.md`. Nuxt 3 + Prisma + MySQL.

## Run it

```bash
cd sicomel
npm install
npm run setup     # prisma generate + db push + seed
node prisma/seed-extra.js
npm run dev       # http://localhost:3000
```

Requires **PostgreSQL** running locally; `.env` points at `postgresql://<you>@localhost:5432/sicomel`.

Photos and uploaded spreadsheets go to `storage/uploads/` locally and to **Vercel Blob**
in production — `server/services/storage.ts` picks the driver from `BLOB_READ_WRITE_TOKEN`.

To deploy, see **[DEPLOY.md](DEPLOY.md)** (Vercel + Neon + Vercel Blob).

## Sign in

| Role | Email | Password |
|---|---|---|
| Admin | `admin@sicomel.test` | `Admin@123` |
| Teacher | `teacher@sicomel.test` | `Teacher@123` |
| Parent | `parent@sicomel.test` | `Parent@123` |

The login page shows these as click-to-fill cards (tap to fill, double-tap to sign in).

## What is built

**Attendance — three trigger paths, one service.** Nothing bypasses `server/services/attendance.ts`.

- **A · Arduino** — `POST /api/device/scan`, `/temperature`, `/heartbeat` with an `X-Device-Key` header.
- **B · Manual** — permanent, never gated. Tap a child on the kiosk grid, or use the register at `/staff/attendance`. Works with no hardware at all.
- **C · Simulator** — `/kiosk` test panel, only when `NUXT_PUBLIC_DEVICE_SIMULATOR=true`. Rows it writes are tagged `SIMULATED`.

Every record stores how it was entered (`NFC` / `MANUAL` / `SIMULATED`) and who entered it. The kiosk falls back to the manual grid on its own when the reader stops sending heartbeats.

Try the device path without any hardware:

```bash
curl -X POST http://localhost:3000/api/device/scan \
  -H 'Content-Type: application/json' -H 'X-Device-Key: sicomel-device-key-001' \
  -d '{"uid":"04A1B2C3D4E5F6"}'
```

**Excel import** (`/admin/import`, admin only) for classrooms, staff, and children + guardians.

- Templates are generated live with your real classroom names, native dropdowns, and ID columns forced to Text so Excel stops eating leading zeros.
- Upload → validate everything → preview each row as create / update / unchanged / error → commit.
- Matches children on student ID (or full name + date of birth when the ID is blank), staff on email, classrooms on name. **Never deletes. Re-importing the same file changes nothing.**
- Errors download as your own file with `_import_status` and `_import_error` appended.
- 24-hour undo, refused if an imported child has since checked in.
- Guardians dedupe by email → two siblings on two rows become one parent account.

**Export** (`/admin/export`) — children, attendance (with method and recorded-by), staff, classrooms, audit log. ID numbers masked by default; a full-ID export needs a typed reason and is audited. Children also export *in import format* for round-trip bulk editing.

**Audit trail** (`/admin/audit`, admin only) — append-only, with the actor's name and role frozen at write time so entries survive account deletion. Filters, field-level diffs, export. Covers logins and failed logins, imports, exports, attendance edits, and setting changes.

**Design** — corporate console for staff (`data-skin="console"`, neutral canvas, 44px table rows, Inter), warmer family skin for parents. Kindergarten warmth is confined to five places: logo/login, hexagon avatars, name chips, empty states, celebrations. Brand orange `#EF7027` is 2.99:1 on white so it is never used for text — `#B84A0F` (5.22:1) carries buttons and links.

**Dashboards** — one per role, each answering "what needs me right now?"

- **Admin** `/admin` — headline counts, 14-day attendance trend, age spread, classroom occupancy bars, outstanding fees, unacknowledged parent notes, and a recent-activity feed. Action cards appear only when something is wrong (fever today, missing temperatures, notes unread, payments to verify).
- **Teacher** `/teacher` — only their own classrooms: who is in, who needs a temperature, notes from parents, today's activities.
- **Parent** `/parent` — one tab per child, so a parent with three children sees all three. Each child shows today's state, a progress bar per PERMATA domain, what they have been doing, and fees due.

**Activities** `/staff/activities` — a teacher records an activity for **a whole class** (everyone ticked by default, untick who was absent, add a per-child note) or **one specific child**. Tag it with Kurikulum PERMATA Negara domains. Saving notifies every participating child's parents.

**Progress** `/staff/progress` — observations per child per domain at emerging / developing / achieved. Parents see these as progress bars with the teacher's notes.

**Parent notes** — a parent sends a note at drop-off from `/parent/notes`: early pick-up (with a time and who is collecting), clothing, medicine, food, late arrival, absence. **The child's classroom teachers and every admin are notified immediately**; staff acknowledge or reply at `/staff/memos`.

**Newsletter** `/admin/announcements` — to everyone or one classroom, with a tone that controls the dashboard banner. Parents read it at `/parent/news`.

**Payments** — per the spec's decision, money never moves through this system. Admin sets fee plans, generates monthly invoices (idempotent — running twice never double-bills), the parent pays in their own banking app and reports the reference at `/parent/payments`, and admin verifies it at `/admin/payments`. Approving issues a receipt number and notifies the parent; rejecting requires a reason the parent sees.

**Manual entry** — import is for bulk, but admin can add a single child (with guardian and emergency contact), a staff member, or a classroom directly from the relevant page. Manual and imported records are identical, and the children list tags which is which.

**Photos** — a teacher attaches photos to an activity at `/staff/activities`. Every upload is re-encoded, which resizes it **and strips EXIF, so a phone photo stops carrying the GPS coordinates of where it was taken**. Children without `photo_consent` are never auto-tagged, and the upload result names who was withheld. Files live outside `public/` and are served only through `/api/files/:id`, which checks that the viewer's child is actually tagged — a parent of an untagged child gets 403 and the attempt is logged at CRITICAL.

**Care log** `/staff/care` — select children, then one tap records meals (with per-child intake), naps, nappies, toilet, milk, water or bath for all of them. Each batch has an id, so **Undo** takes back all of it. Parents see it as their child's day.

**Incidents** `/staff/incidents` — type, severity, what happened, what staff did, first aid, and the children involved with their role (caused it / was hurt / witness). Each child has a **reveal name** toggle, off by default, and a **name-leak guard** refuses to save a description that names a child the other family cannot see:

> *The description names Danial, but that child is not revealed to the other family. Write "the other child" instead.*

So in a biting incident each family sees their own child named and the other as "another child", and an unrelated parent sees nothing. Parents acknowledge reports at `/parent/incidents`.

**Passwords** — an account created by hand or by import gets a starting password and `must_change_pw`. The middleware redirects such a user to `/change-password` and lets them nowhere else until they pick their own; reusing a starting password is refused.

## Not built yet

A real payment gateway (FPX via ToyyibPay/Billplz), and the daily jobs for overdue invoices and audit retention.
