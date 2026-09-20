# Si Comel — build status against SICOMEL_BUILD_INSTRUCTIONS.md

Checked on 19 September 2026 against the 21-section spec. ✅ done · ⚠️ partial · ❌ not started.

## Phase 0 — Scaffold

| Item | | Note |
|---|---|---|
| Nuxt 3 + Tailwind + Prisma + MySQL | ✅ | |
| Design tokens, both skins, Inter + Baloo 2 | ✅ | `data-skin` console/family |
| Layouts (default, auth, kiosk, family) | ✅ | |
| Logo files in place | ✅ | three variants generated in `brand/` |
| **FormKit** | ❌ | Forms are plain inputs with `.sc-input`. Works, but the spec named FormKit. |
| **Pinia + persisted state** | ❌ | Session uses `useState`. Fine today; revisit if state grows. |
| i18n — English + Bahasa Malaysia | ⚠️ | Hand-rolled `useLang()` with `i18n/en.ts` and `i18n/ms.ts` (177 keys each, verified in parity and screened for Indonesian forms). Asked once at first sign-in, EN/BM toggle in the top bar, saved to `User.language` and a cookie, `<html lang>` set. **Translated:** navigation, account menu, login, the whole parent app, teacher dashboard, kiosk, attendance, care log. **Still English:** admin body pages (import wizard, audit viewer, invoices, payments, fees, announcements, approvals, incidents, progress) and all server error messages. |
| **favicon / apple-touch-icon / PWA icons** | ⚠️ | `sicomel-mark.png` is linked as the icon; the sized derivatives are not generated. |

## Phase 1 — Auth, roles, approvals

| Item | | Note |
|---|---|---|
| Login / logout / session | ✅ | JWT in httpOnly cookie |
| Role middleware + server guards | ✅ | verified 403s for teacher and parent |
| Demo login cards | ✅ | |
| Forced password change | ✅ | blocks every route until changed |
| Audit foundation | ✅ | frozen actor, redaction, diff |
| **Access + refresh tokens (15 min / 7 day)** | ❌ | Single 12-hour token instead. |
| **Parent self-registration `/register`** | ⚠️ | A signed-in parent can register a child (`/parent/register-child`). A brand-new family still needs an account created by an admin. |
| Admin approval queue `/admin/approvals` | ✅ | Places parent-registered children into a class, with an age-based suggestion. |
| **Forgot / reset password** | ❌ | |
| **Login rate limit (5 per 15 min)** | ❌ | Failed logins are audited but not throttled. |
| **CSRF protection** | ❌ | Spec calls for double-submit token or `nuxt-security`. |

## Phase 2 — Children, classes, programs, promotions

Three intake routes now exist and all produce the same record: **admin form**, **Excel import**, and **parent registration** (PENDING until an admin assigns a classroom, which sets the programme).

| Item | | Note |
|---|---|---|
| Children / classrooms / staff list + create | ✅ | manual forms and import both |
| Child profile preview (eye icon) | ⚠️ | A slide-over panel shows guardians, authorised collectors, recent days, care log, open notes and health. Not yet a full page with Progress, Incidents and Billing tabs. |
| Parent/staff preview (eye icon) | ✅ | Admin only: their children, contact, invoices, notes sent. |
| **Edit / withdraw a child or user** | ❌ | Create only; changes must go through re-import. |
| **`ProgramRule` age-band table** | ❌ | Age bands are not configurable. |
| **Promotion alerts + daily job + promotions pages** | ❌ | Nothing suggests a child is due to move up. |
| **Age utility unit tests** | ❌ | |

## Phase 3 — Import, export, audit viewer

| Item | | Note |
|---|---|---|
| Templates with live reference sheets + dropdowns | ✅ | |
| Upload → validate → preview → commit | ✅ | verified idempotent |
| Error report, 24-hour undo, batch history | ✅ | undo refuses once a child has attendance |
| Audit viewer with filters and diffs | ✅ | |
| Export: children, attendance, staff, classrooms, audit | ✅ | masked by default; unmasked needs a reason |
| Export in import format (round-trip) | ✅ | children only |
| **Manual column-mapping step** | ⚠️ | Auto-mapping with aliases works and unmatched columns are reported, but there is no UI to remap a renamed column. |
| **Reports: temperature log, incident register, fee collection, enrolment/promotions, per-child PDPA export** | ❌ | 5 of the 10 reports in spec 11.6. |
| Export restricted to admin | ✅ | Teachers get 403 on the API and are redirected off the page. |

## Phase 4 — Attendance, kiosk, device

| Item | | Note |
|---|---|---|
| Manual path (permanent, no hardware) | ✅ | full day runs with no device |
| Device path + key auth | ✅ | verified by curl |
| Simulator panel | ✅ | |
| Register: bulk view, absence, pickup person | ✅ | |
| Reason-required time edits | ✅ | audited with before/after |
| Offline banner | ⚠️ | Shows when heartbeats stop, but the page does not poll, so it updates on the next action rather than on its own. |
| **SSE `/api/kiosk/stream`** | ❌ | No live push; the kiosk refreshes after each action. A second device's tap will not appear until something else refreshes. |
| **NFC card assignment for children (tap-to-assign)** | ❌ | Child UIDs still only arrive by import or seed. |
| Authorised collectors (max 3) with their own cards | ✅ | A guardian or authorised adult taps their own card and every child of theirs still in is checked out, with their name recorded. |
| Teacher contact-data lockout | ✅ | MyKid, IC, phone and email are stripped server-side for teachers — absent from the payload, not hidden in the template. |
| **`/admin/devices` — register device, show key once, revoke** | ❌ | The seeded key is the only way in. |
| **Settings screen** | ❌ | `attendance_mode`, fever threshold etc. are seeded rows with no UI. |

## Phase 5 — Activities, photos, care, menu

| Item | | Note |
|---|---|---|
| Activity form, class or individual, domains, per-child notes | ✅ | |
| Photo upload, consent rules, EXIF strip, protected streaming | ✅ | verified 403 for untagged |
| Care log with batch undo, meal intake grid | ✅ | |
| **Nap timers (start → end with duration)** | ⚠️ | Nap is logged as a moment; `ended_at` exists but nothing sets it. |
| **Weekly menu** | ❌ | `MealMenu` is not in the schema and there is no screen. |

## Phase 6 — Incidents, memos, progress

| Item | | Note |
|---|---|---|
| Incident form, parties, reveal toggles, name-leak guard | ✅ | verified both families' views |
| Parent incident view + acknowledge | ✅ | |
| Memos with staff reply and status | ✅ | |
| Observations + parent progress bars | ✅ | |
| **Progress report PDF** | ❌ | |

## Phase 7 — Announcements, notifications, dashboards

| Item | | Note |
|---|---|---|
| Newsletter with audience and tone | ✅ | |
| Banner on dashboards | ✅ | |
| Notification bell + triggers | ✅ | polls every 30s |
| All three dashboards | ✅ | |
| **Announcement read receipts** | ⚠️ | `AnnouncementRead` exists and is read, but nothing writes it. |

## Phase 8 — Fees, invoices, payments

| Item | | Note |
|---|---|---|
| Fee plans | ✅ | |
| Invoice generation, preview + idempotent | ✅ | |
| Parent informs payment | ✅ | |
| Admin verify / reject with reason, receipt number | ✅ | verified full cycle |
| **Payment proof upload** | ❌ | `proof_path` exists; parents cannot attach a screenshot. |
| **Invoice / receipt print + PDF** | ❌ | Uses the white-plate logo per spec — unbuilt. |
| **Overdue invoice job** | ❌ | Nothing flips UNPAID → OVERDUE. |
| **`PaymentGateway` interface stub** | ❌ | |

## Phase 9 — Tadika, Transit, reports, polish

| Item | | Note |
|---|---|---|
| **Tadika and Transit pages** | ❌ | Programs exist; the dedicated screens do not. |
| **KSPK / Transit learning domains** | ❌ | Only the 6 KPN domains are seeded. |
| **Loading skeletons** | ❌ | |
| **Accessibility pass (Lighthouse ≥ 90)** | ❌ | Not measured. Focus rings, labels and icon+word status chips are in place. |
| **Playwright happy paths** | ❌ | |
| **Vitest unit tests — the 5 the spec calls mandatory** | ❌ | age rules, attendance state machine, incident visibility, payment idempotency, parent scoping. All verified by hand, none automated. |
| **Retention + cleanup jobs** | ❌ | |

## Security items outstanding (Section 19)

- Login rate limiting, CSRF tokens, `nuxt-security` headers
- Audit retention purge job and the separate DB user that owns `DELETE` on `audit_log`
- `.env` still holds a dev `JWT_SECRET`, and MySQL runs as passwordless root

## Suggested order if picking this up

1. **Child profile page** — unlocks eight specced tabs and is the most-missed screen.
2. **The five mandatory unit tests** — the rules they cover are the ones that hurt when they break.
3. **Auth completion** — registration, approvals, forgot-password, rate limit, CSRF.
4. **Devices + NFC assignment + SSE** — needed before real hardware arrives.
5. **Promotions, weekly menu, remaining reports, invoice PDFs.**
