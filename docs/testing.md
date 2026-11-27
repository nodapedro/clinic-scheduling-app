# Backend Testing

## Requirements

- Node.js and npm (use the versions configured for the project).
- A local PostgreSQL instance.
- Backend dependencies installed and a valid development `.env`.
- A dedicated database named `clinic_schedulling_app_test`.

## Database Isolation

The development database is `clinic_schedulling_app`. Automated tests run against
`clinic_schedulling_app_test` when invoked through the npm test runner.

Create the test database once using an authorized local PostgreSQL account:

```sql
CREATE DATABASE clinic_schedulling_app_test;
```

The runner loads the development environment, changes only the database-name
variable in its own process, and passes the resulting environment to its child
processes. The development `.env` is not modified or copied. It validates the
resolved database name, local host and non-production environment before running.

Database-name variables matching `DB_*`, `DATABASE_*` or `POSTGRES_*` with a
`NAME`, `DATABASE` or `DB` suffix are recognized when their value is one of the
expected database names. If the project's configuration uses a different key,
set `TEST_DATABASE_ENV_KEY` to the actual variable name read by
`src/config/env.ts`. Do not set it to a password or another credential.

The existing PostgreSQL account must be authorized to connect to and migrate the
test database. The database must never contain real clinic data. The normal
application must not use it. Do not run multiple test processes concurrently
against this shared test database.

## Commands

Run from `backend`:

```bash
npm run test:db:migrate
npm run test:db:status
npm run availability:check
npm test
npm run check
```

The first command applies the same project migrations to the test database.
The second displays their status. The test runner checks for pending migrations
before executing suites. Apply new migrations to both environments as needed.

`npm test` executes all existing test suites sequentially. Individual `*:check`
commands use the same isolated runner. `npm run check` additionally compiles the
backend and retains the existing development database connectivity and migration
status checks. Those development checks are separate from the test suite.

Do not invoke the old test scripts directly through `tsx`: legacy scripts do not
all enforce the dedicated database name themselves. Use npm aliases instead.

## Scheduling Test Organization

| File (under `src/scripts`) | Responsibility |
| --- | --- |
| `run-tests.ts` | Environment guard, migration workflow and sequential execution |
| `check-availability.ts` | Fixture setup, HTTP server lifecycle, suite orchestration and cleanup |
| `scheduling-tests/helpers.ts` | HTTP requests, cookies, CSRF, login, time fixtures and shared types |
| `scheduling-tests/availability-algorithm.ts` | Pure availability calculation checks |
| `scheduling-tests/availability-http.ts` | Availability endpoint checks |
| `scheduling-tests/appointment-creation.ts` | Booking and snapshot checks |
| `scheduling-tests/appointment-management.ts` | Listing, lifecycle, pagination and cancellation checks |
| `scheduling-tests/resource-ownership.ts` | HTTP and service-level authorization checks |
| `scheduling-tests/scheduling-concurrency.ts` | Booking races with administrative scheduling changes |

The scheduling modules share one fixture lifecycle and execute in a deliberate
order. They are not independently runnable suites yet. Existing tests outside
this workflow retain their current implementations.

## Concurrency Verification

The concurrency suite acquires the same scheduling advisory transaction lock as
the application, starts two HTTP requests, and queries `pg_locks` to verify both
requests are waiting for the lock. It then releases the lock and validates the
results, without assuming which request executes first.

The scenarios cover blocked-period activation, business-hours deactivation and
service price/duration changes concurrent with appointment creation. A booking
that completes first is preserved; a later booking must respect the new schedule.
Service snapshots must contain a consistent combination of price and duration.

## Cleanup and Diagnostics

The scheduling workflow closes the temporary HTTP server, removes only its
identified test fixtures in a database transaction, checks the cleanup, and closes
the session store and database connection. A failed preflight does not trigger
fixture deletion. Requests are drained before cleanup after concurrency tests.

If a test is interrupted, residual records may remain in the test database.
Inspect that database before retrying; do not delete development records.
For a disposable test database that is confirmed not to contain real data,
recreating it and applying migrations is an alternative to manual cleanup.

Database error diagnostics avoid logging SQL parameters and connection secrets.
The expected baseline is 182 successful verification messages across all suites
(179 previous checks plus three concurrency checks). This is not a code coverage
percentage or a guarantee of production readiness.


## M7.4 regression coverage

Run `npm run build && npm test` in backend using the existing dedicated test database configuration, and `npm run build && npm test -- --watch=false` in frontend. New integration assertions cover ranged availability, Sunday closure even with configured hours, concurrent distinct-slot attempts at the future-active cap and release after cancellation, admin search and priority before pagination, grouped counts and role isolation. Frontend tests cover summary success/error, cancellation of obsolete service requests, search + status + date, and authoritative booking-limit feedback. Manually smoke-test both calendars, search, ordering across pages, two active reservations followed by a third rejection and cancellation release. No migration is required.


## M7.5 targeted regression and pagination smoke tests

Run `npm run build` and `npm test -- --watch=false` in `frontend`. Four new booking regressions cover catalogue refresh on picker opening, inactive service rejection by day availability, inactive service rejection by range availability (including cancellation of an obsolete catalogue request), and rejection during appointment confirmation. The existing booking-action test now checks both responsive link destinations. Verify layout and focus visually at desktop and mobile widths.

For a disposable development database only, the local pagination seed creates 48 terminal appointments for the designated test customer (24 cancelled, 24 completed). The matching cleanup deletes only the deterministic fixture IDs for that customer; existing appointments remain unchanged. Keep user-specific fixture scripts out of the public repository and production database. Verify page navigation and filter reset on the customer page, and All dates + customer search on the admin page. Check the fixture count before and after cleanup (48 and 0 respectively). No migrations or backend code changes are needed.


## M7.6 — Focused appointment and public home regression

Run `npm run build` and `npm run availability:check` in backend (dedicated test database only). The scheduling integration assertions check customer active-first chronological ordering across two pages and retain the existing admin assertions. In frontend run `npm run build` and `npm test -- --watch=false`. New tests cover page-size thresholds, responsive page reset, customer grouping and pager semantics, empty/error/recovered home catalogue, and the public menu link. With the existing M7.5 disposable seed, check 10 records per page at 390px and desktop responsive limits. Keep a mixed active/history page, filter while on page two, verify no duplicates and test resize. Confirm that the history is compact, the cancellation outline is visible and the empty catalogue panel and its menu link disappear; restore services afterwards. Clean up only fixture IDs via M7.5 cleanup. Test data and scripts with local IDs remain excluded from the public repository.


## M7.7 — Grouped pagination and editor smoke test

Run backend `npm run build` and `npm run availability:check`, then frontend `npm run build` and `npm test -- --watch=false`. Grouped API assertions check role-scoped contiguous pages, beyond-end results and invalid column counts; synthetic windows check coverage and history capacity for different group counts and roles. Frontend requests assert the desktop grouped-column option and unchanged mobile limit. Reuse M7.5 fixture data: customer desktop with one active and 3 columns should show 6 history records on the mixed page, then 9 per history-only page; admin with one active and 4 columns should show 12 history records on the mixed page. With no active records customer shows 9 history cards per full 3-column page. Check active-only filters, page navigation and cancellation; ensure service editor price and duration align in normal and validation states. Confirm no artificial desktop scroll under the development note. Genuine overflow and mobile badge clearance are allowed. Cleanup fixtures after testing.

## M8 — Real HTTP integration smoke check

This complements the isolated backend tests and Angular HTTP mocks. With the
normal development database configured, start `npm run dev` in `backend` and
`npm start` in `frontend` (separate terminals). Run from `frontend` in a third terminal:

```bash
npm run integration:check
```

The check targets the local Angular development proxy at `http://localhost:4200`.
It verifies backend health/readiness, public catalogue, anonymous access denial,
JSON error handling and `Cache-Control: no-store`. To include both authenticated
roles, use existing demonstration accounts and read credentials without echo in
Git Bash (do not use real clinic data):

```bash
read -rp 'Customer email: ' SMOKE_CUSTOMER_EMAIL
read -rsp 'Customer password: ' SMOKE_CUSTOMER_PASSWORD; echo
read -rp 'Admin email: ' SMOKE_ADMIN_EMAIL
read -rsp 'Admin password: ' SMOKE_ADMIN_PASSWORD; echo
export SMOKE_CUSTOMER_EMAIL SMOKE_CUSTOMER_PASSWORD SMOKE_ADMIN_EMAIL SMOKE_ADMIN_PASSWORD
npm run integration:check
unset SMOKE_CUSTOMER_EMAIL SMOKE_CUSTOMER_PASSWORD SMOKE_ADMIN_EMAIL SMOKE_ADMIN_PASSWORD
```

Authenticated checks include CSRF bootstrap and token rotation, login/session,
role rejection, customer ownership in returned lists, mobile/grouped list shape,
availability and admin calendar/resource contracts, rejected logout without CSRF,
and successful logout. An empty active catalogue skips customer availability.
Missing credentials skip the corresponding role explicitly; a partial run is not
full acceptance. The script never writes appointments or clinic configuration;
login/logout and CSRF bootstrap do create or destroy session records. If a login
fails after token bootstrap, its anonymous session expires normally. No credentials
or response data are logged. It fails on unexpected HTTP status, invalid response
shape or missing no-store. No new dependencies are required.

The HTTP check does not run Angular UI or replace browser validation. Minimal
browser acceptance: log in as a demo customer, book one free future slot; in a
separate admin session find that booking, confirm it, refresh the customer list,
and cancel the test booking. Verify the status in both views and availability
of the released slot. Check an administrative resource change (e.g. temporarily
disable a demo service, refresh/open the booking picker, restore the service).
Use only disposable demo records and restore changed configuration. Record actual
outcomes, including any skipped scenario, before closing M8. Broad regression
and post-deployment smoke tests belong to M9/M10.

## M10 — Production smoke checks

Use `npm --prefix frontend run production:check` from the repository root with `SMOKE_ORIGIN` set to the public HTTPS origin and the existing demo account variables. Five checks verify the Angular shell, CSP/header policy, deep links, JavaScript and missing assets; the 27 existing HTTP checks then verify the real API. HTTPS session cookies are checked for Secure, HttpOnly and SameSite=Lax. A fresh database requires an administrator, demo customer, at least one active service and configured hours. See [Deployment](deployment.md) for commands. Actual browser navigation and a booking lifecycle must still be verified manually. No production result is assumed.
