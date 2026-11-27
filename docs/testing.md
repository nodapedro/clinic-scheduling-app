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
