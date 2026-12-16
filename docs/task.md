# Analytics and Monthly Report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Store raw page views, let admins export and chart them, and optionally email a monthly PDF report.

**Architecture:** Extend the existing `visits/` feature with a `visit_events` table written beside the current `visit_counts` counter. A new `reports/` feature holds export, monthly summary, PDF and email, in the usual routes → service → store (+ memory twin) layers. Scheduled work is a `CRON_SECRET` endpoint called by cron on the Linux server.

**Tech Stack:** Bun 1.4.3, Elysia, Drizzle + PostgreSQL 18, Next.js 16, Lingui (ja/en), nodemailer.

**Spec:** `docs/superpowers/specs/2026-12-16-manager-report-design.md` (short version: `docs/concept.md`)

## Global Constraints

- Read `CLAUDE.md` first: route conventions, error codes, permissions, audit actions, migrations, i18n.
- Never store IP, email, user id, visitor id or raw user agent with a visit.
- New permissions `report.read` and `report.manage`: **admin only** (`visit.read` also allows editors; do not reuse it for these).
- Months and days are Asia/Tokyo.
- DNT / `Sec-GPC`: counted in `visit_counts` as today, **no** `visit_events` row.
- Automatic email is off by default.
- Every UI string in ja and en. No new dependency without the owner's yes.
- One branch and pull request per phase. Commit per task.

## Review Focus

- The raw insert fails (DB busy): the existing counter and the visitor's page must be unaffected. → Task 3
- A city or path starting with `=`, `+`, `-` or `@` reaches the CSV: it must not run as a formula in Excel. → Task 5
- A visit at 00:30 JST on the 1st (still the previous month in UTC): it belongs to the new month. → Task 6
- Cron fires twice, or retries after a timeout: the manager gets one email. → Task 9
- The cleanup runs twice, or dies halfway: monthly totals are neither doubled nor lost. → Task 10

---

## Phase 1: Collect the data (before launch)

### Task 1: Privacy policy
**Files:** Modify `apps/web/src/lib/privacy-content.ts`

- [x] Draft ja and en text: time, page, device, OS, browser, approximate location and new/repeat are recorded per page view without IP or account; kept 2 years, then totals only.
- [x] Remove the statements that no time is recorded and that Vercel provides the analytics.
- [ ] Get the wording approved by the owner or Chaiyapat. **Task 3 must not reach production before this is published.**
- [ ] Commit.

### Task 2: Classify device, OS and browser
**Files:** Create `apps/api/src/visits/client-info.ts`, `apps/api/src/visits/client-info.test.ts`

**Produces:** `clientInfo(userAgent: string, touch: boolean): { device: "mobile" | "tablet" | "desktop"; os: "iOS" | "Android" | "Windows" | "macOS" | "Linux" | "other"; browser: "Chrome" | "Safari" | "Edge" | "Firefox" | "Samsung Internet" | "LINE" | "other" }`

- [x] Write failing tests with real user-agent strings: iPhone Safari → `mobile/iOS/Safari`; Mac Safari + `touch: true` → `tablet/iOS/Safari`; Mac Safari + `touch: false` → `desktop/macOS/Safari`; Android without `Mobile` → `tablet`; Windows Edge (contains `Chrome` and `Edg/`) → `Edge`; LINE in-app (contains `Line/`) → `LINE`; `""` → `desktop/other/other`.
- [x] Run `bun test src/visits/client-info.test.ts` in `apps/api`: FAIL.
- [x] Implement as ordered regex checks. No library.
- [x] Run again: PASS. (Not committed yet.)

### Task 3: Store one row per page view
**Files:**
- Modify `apps/api/src/db/schema/core.ts`, `apps/api/src/visits/visits.ts`, `apps/api/src/visits/visit-store.ts`, `apps/api/src/visits/visits.test.ts`
- Modify `apps/web/src/components/VisitBeacon.tsx`
- Create: the generated migration in `apps/api/drizzle/`

**Produces:**
- Table `visit_events`: `id`, `at timestamptz not null` (indexed), `path text`, `visitor` (`new`|`repeat`), `entry boolean` (first page of this visit), `device`, `os`, `browser`, `country`, `region`, `city` (text, `""` = unknown).
- `VisitStore.addEvent(event: VisitEvent): Promise<void>`
- `POST /visits` body: `{ path: string, visitor?: "new" | "repeat", entry?: boolean, touch?: boolean }` (optional, so pages cached from before still work).

- [x] Failing tests: one counted view writes one event with the classified fields; `dnt: 1` and `sec-gpc: 1` write none; a bot and `/admin` write none; an untrusted proxy writes empty place fields; `addEvent` throwing still increments the counter and answers 200; no field of the stored event contains the user-agent string.
- [x] Run: FAIL.
- [x] Add the table, run `bun run db:generate --name visit_events`, enable row level security in the migration as the other new tables do. Implement the write after the existing counter, with its error caught and logged without request data.
- [x] Beacon: `localStorage` flag decides `new`/`repeat`; a `sessionStorage` flag keeps the whole first visit `new` and marks `entry` on the first page only. Storage unavailable → omit both fields. `touch` is `navigator.maxTouchPoints > 1`.
- [x] Run tests and `bun run typecheck && bun run lint && bun run test` at the root: PASS. Open the site locally and confirm a row appears. (Not committed yet.)

---

## Phase 2: Export

### Task 4: Permissions and audit actions
**Files:** Modify `apps/api/src/auth/permissions.ts`, `permissions.test.ts`, `apps/api/src/audit/audit-log.ts`, `audit-labels.ts`

**Produces:** permissions `report.read`, `report.manage`; audit actions `report.export`, `report.settings`, `report.test_send`.

- [x] Failing test: admin has both permissions; editor and participant have neither.
- [x] Add them with ja/en audit labels. Run: PASS. (Not committed yet.)

### Task 5: CSV download
**Files:**
- Create `apps/api/src/reports/csv.ts`, `export-routes.ts`, `report-store.ts`, `report-memory-store.ts`, tests beside them
- Modify `apps/api/src/app.ts`, `services.ts`, `auth-acceptance.test.ts`
- Modify `apps/web/src/app/(admin)/admin/visits/page.tsx` (button)

**Produces:** `GET /api/v1/admin/reports/visits.csv?from=YYYY-MM-DD&to=YYYY-MM-DD`; `toCsv(headers: string[], rows: (string | number)[][]): string`

- [x] Failing tests: `toCsv` starts with `﻿`, quotes commas, quotes and newlines, and prefixes `'` to a value starting with `=`, `+`, `-`, `@`; the route answers 401 signed out, 403 for an editor, 422 for `from` after `to`, includes both end days in JST, and writes one `report.export` audit row.
- [x] Implement. Stream or page the rows; do not load two years into memory.
- [x] Add 「CSVをダウンロード」 / "Export CSV" for admins, using the dates already selected on the page. Run `lingui:extract`, fill the English.
- [x] All checks PASS. (Not committed yet.)

---

## Phase 3: Report page

### Task 6: Monthly numbers
**Files:** Create `apps/api/src/reports/report-service.ts`, `report-routes.ts`, tests; extend the report stores

**Produces:**
- `monthlyReport(month: string /* YYYY-MM */): Promise<MonthlyReport>` with `summary`, `visitorsByMonth`, `devices`, `browsers`, `os`, `places`, `pagesByMonth`, `coursesByMonth`, `spotsByMonth`, `ageRanges`, `genders`, `signupYears`, `foundVia`
- `GET /api/v1/admin/reports/monthly?month=YYYY-MM` (`report.read`)

- [x] Failing tests: an event at `2026-11-30T15:30:00Z` counts in `2026-12`; new vs repeat counts `entry` rows only; `/routes/<id>` and `/spots/<id>` come back with the course or place name; an unanswered age is `not_answered`, separate from gender's `unspecified`; age, gender and city groups under 5 are merged into `other`; months before `visit_events` exists take places and pages from `visit_counts`; an empty month returns zeros.
- [x] Implement in SQL aggregates, at most 4 queries at once (see the pool note in `dashboard.ts`). Add the SQL-specific cases to `db/integration.test.ts`.
- [x] All checks PASS. (Not committed yet.)

### Task 7: Admin page with the graphs
**Files:** Create `apps/web/src/app/(admin)/admin/report/page.tsx`, `apps/web/src/components/admin/ReportCharts.tsx`; modify `admin-menu.tsx`, locale catalogs

- [x] Month picker plus the graphs listed in `docs/concept.md`, reusing `VisitCharts.tsx` for bars and areas. Add only the donut and multi-line chart, as SVG.
- [x] Handle no data, load error and no permission. Check in ja and en, light and dark, phone width.
- [x] All checks PASS. (Not committed yet.)

---

## Phase 4: PDF

### Task 8: Download the report as PDF
**Files:** Create `apps/api/src/reports/report-pdf.ts`, test; modify `report-routes.ts`, the report page

**Produces:** `renderReportPdf(report: MonthlyReport): Promise<Uint8Array>`; `GET /api/v1/admin/reports/monthly.pdf?month=YYYY-MM`

- [ ] **Decide first:** try the candidates (a JS PDF library with an embedded Japanese font, or headless Chromium printing) inside the production Docker image. Note size, memory on a 2 GB server and how Japanese renders, and get the owner's yes for the dependency.
- [ ] Failing tests: output starts with `%PDF`; an empty month still renders; non-admin gets 403.
- [ ] Implement with the chosen tool. Add a 「PDFをダウンロード」 button.
- [ ] Open a real PDF on Linux and check the Japanese text and every graph by eye. Commit.

---

## Phase 5: Automatic email

### Task 9: Settings and sending
**Files:**
- Create `apps/api/src/reports/report-email.ts`, test; `apps/web/src/app/(admin)/admin/report/settings/page.tsx`
- Modify `apps/api/src/lib/mailer.ts` (add `attachments`), `apps/api/src/internal/purge-routes.ts`, `apps/api/src/site-settings/site-settings.ts`, `apps/api/src/lib/api-errors.ts` and the two web error-message files

**Produces:**
- Setting `{ enabled: boolean; recipients: string[]; enabledAt: string | null; lastSentMonth: string | null }`, default `{ enabled: false, recipients: [], enabledAt: null, lastSentMonth: null }`
- `GET` / `PUT /api/v1/admin/reports/email-settings`, `POST /api/v1/admin/reports/email-test` (`report.manage`, rate limited; the test goes to the signed-in admin only)
- `POST /api/v1/internal/monthly-report` (`Authorization: Bearer <CRON_SECRET>`)

- [x] Failing tests: default is off and the job sends nothing; enabling with no recipient is refused; a test send works while off; on 1 January the job sends December; turning it on does not send months that ended before `enabledAt`; calling the job twice, also at the same time, sends once; a failed send can be retried; audit rows contain no addresses.
- [x] Implement. Claim the month with one conditional update before sending, and release it if the send fails.
- [x] Build the settings screen as drawn in `docs/concept.md`.
- [x] Add to the server's cron, daily at 09:00 JST (daily, so a server that was down on the 1st still sends). Document the line in the deployment guide.
- [x] All checks PASS. Send a real test email on the server. (Not committed yet.)

### Task 10: Delete raw rows after 2 years
**Files:** Modify `apps/api/src/db/schema/core.ts` (+ migration), the report stores, `apps/api/src/internal/purge-routes.ts`, tests

**Produces:** Table `visit_monthly (month text, dimension text, value text, views int, primary key (month, dimension, value))`; the hourly internal job calls `rollUpOldVisits(now: Date): Promise<number>`

- [x] Failing tests: a month that ended more than 24 months ago is summed into `visit_monthly` and its raw rows are gone; a newer month is untouched; running twice changes nothing; if the delete fails, no totals are saved.
- [x] Implement: sum and delete in one transaction, per month. Make Task 6 read `visit_monthly` for rolled-up months.
- [x] All checks PASS, including the real-database tests. (Not committed yet.)

---

## When everything is done
- [ ] Run the new migrations on production, after a backup.
- [ ] Cloudflare: proxy on, "Add visitor location headers" on.
- [ ] Open the site from a phone and a laptop, then check the report page shows both.
- [ ] Send a test report to yourself, read it, then switch the automatic email on.

## Status, 2026-12-16

Tasks 1 to 7, 9 and 10 are built on branch `feat/visit-events` (not committed), checked with all tests, the database tests on PostgreSQL 18 and a local run of the app. Differences from the plan:

- The CSV download is on the report page (admin only), not on the visits page (editors see that one).
- Task 8 is open: a server-made PDF needs a new dependency. Until then the report page has a 印刷・PDFで保存 button (the browser's own Save as PDF), and the email carries the numbers in its body with a link to the graphs, no attachment.
- The daily job is one endpoint, which also does the 2-year cleanup. Cron line for the server:

  ```
  0 9 * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/v1/internal/monthly-report
  ```

- New migrations: `0088_visit_events`, `0089_visit_reports`.
