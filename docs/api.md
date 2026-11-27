# API Documentation

## Overview

The Clinic Scheduling App provides a REST API
for customer authentication, session management,
clinic service management, availability calculation,
and appointment lifecycle management.

The API uses JSON for request and response bodies.

## Base URL

Development:

http://localhost:3000/api

The Angular application accesses the API through
the configured development proxy.

## Authentication

Authentication is based on server-side sessions
persisted in PostgreSQL.

The session identifier is stored in an HTTP-only
cookie named `clinic.sid`.

Authenticated requests must include the session cookie.

The application does not use JWT authentication.

## CSRF Protection

All non-safe HTTP requests under `/api` require a valid CSRF token. `GET`, `HEAD`, and `OPTIONS` are exempt.

The token must be provided through the following header:

```http
X-CSRF-Token: <token>
```

The client must obtain a token before submitting
registration or login requests.

A new CSRF token is issued after successful login.

The client must replace the previous token with
the new token returned by the login endpoint.

After logout, the client must obtain a new anonymous
session and CSRF token before submitting another
registration or login request.

## Session Configuration

- Idle timeout: 30 minutes by default.
- Absolute authenticated session timeout: 12 hours by default.
- HttpOnly cookie.
- SameSite=Lax.
- Secure cookie in production.
- Session identifier regenerated after successful login.
- Session destroyed after logout.

## User Roles

| Role     | Description                |
| -------- | -------------------------- |
| CUSTOMER | Registered clinic customer |
| ADMIN    | Clinic administrator       |

Public registration always creates a CUSTOMER account.

Administrator accounts are created through the
restricted command-line interface.

## Endpoints

| Method | Path                               | Authentication  | CSRF |
| ------ | ---------------------------------- | --------------- | ---- |
| GET    | /api/health                        | No              | No   |
| GET    | /api/ready                         | No              | No   |
| GET    | /api/security/csrf-token           | No              | No   |
| POST   | /api/auth/register                 | No              | Yes  |
| POST   | /api/auth/login                    | No              | Yes  |
| GET    | /api/auth/me                       | Yes             | No   |
| POST   | /api/auth/logout                   | Yes             | Yes  |
| GET    | /api/services                      | No              | No   |
| GET    | /api/services/:id                  | No              | No   |
| GET    | /api/admin/services                | ADMIN           | No   |
| GET    | /api/admin/services/:id            | ADMIN           | No   |
| POST   | /api/admin/services                | ADMIN           | Yes  |
| PATCH  | /api/admin/services/:id            | ADMIN           | Yes  |
| GET    | /api/admin/business-hours          | ADMIN           | No   |
| GET    | /api/admin/business-hours/:id      | ADMIN           | No   |
| POST   | /api/admin/business-hours          | ADMIN           | Yes  |
| PATCH  | /api/admin/business-hours/:id      | ADMIN           | Yes  |
| GET    | /api/admin/blocked-periods         | ADMIN           | No   |
| GET    | /api/admin/blocked-periods/:id     | ADMIN           | No   |
| POST   | /api/admin/blocked-periods         | ADMIN           | Yes  |
| PATCH  | /api/admin/blocked-periods/:id     | ADMIN           | Yes  |
| GET    | /api/availability                  | CUSTOMER, ADMIN | No   |
| POST   | /api/appointments                  | CUSTOMER        | Yes  |
| GET    | /api/appointments                  | CUSTOMER        | No   |
| GET    | /api/appointments/:id              | CUSTOMER        | No   |
| PATCH  | /api/appointments/:id/cancel       | CUSTOMER        | Yes  |
| GET    | /api/admin/appointments            | ADMIN           | No   |
| GET    | /api/admin/appointments/:id        | ADMIN           | No   |
| PATCH  | /api/admin/appointments/:id/status | ADMIN           | Yes  |

## Health Check

### GET /api/health

Checks whether the HTTP application is running.

Success status: 200 OK.

Example response:

```json
{
  "status": "ok",
  "service": "clinic-scheduling-backend",
  "timestamp": "2026-01-01T12:00:00.000Z"
}
```

## Readiness Check

### GET /api/ready

Checks whether the application can communicate
with PostgreSQL and access the session table.

Success status: 200 OK.

Example response:

```json
{
  "status": "ready",
  "database": "connected",
  "timestamp": "2026-01-01T12:00:00.000Z"
}
```

Failure status: 503 Service Unavailable.

## CSRF Token

### GET /api/security/csrf-token

Creates or retrieves the CSRF token associated
with the current session.

Success status: 200 OK.

Example response:

```json
{
  "csrfToken": "<csrf-token>"
}
```

The client must preserve the session cookie
associated with the token.

## Customer Registration

### POST /api/auth/register

Creates a new customer account.

Required headers:

- Content-Type: application/json
- `X-CSRF-Token: <csrf-token>`

Request body:

```json
{
  "fullName": "Example Customer",
  "email": "customer@example.com",
  "phone": "43999999999",
  "password": "Example test passphrase"
}
```

Validation rules:

- Full name must contain between 2 and 120 characters.
- Email must be valid and unique.
- Phone must contain between 10 and 15 digits
  after normalization, with an optional leading plus sign.
- Password must contain between 15 and 128
  JavaScript string units.
- Password whitespace is preserved.
- Unknown request properties are rejected.

Success status: 201 Created.

Example response:

```json
{
  "user": {
    "id": "00000000-0000-4000-8000-000000000001",
    "fullName": "Example Customer",
    "email": "customer@example.com",
    "phone": "43999999999",
    "role": "CUSTOMER"
  }
}
```

Registration does not automatically authenticate
the customer.

## Login

### POST /api/auth/login

Authenticates an active customer or administrator.

Required headers:

- Content-Type: application/json
- `X-CSRF-Token: <csrf-token>`

Request body:

```json
{
  "email": "customer@example.com",
  "password": "Example test passphrase"
}
```

Success status: 200 OK.

Example response:

```json
{
  "user": {
    "id": "00000000-0000-4000-8000-000000000001",
    "fullName": "Example Customer",
    "email": "customer@example.com",
    "phone": "43999999999",
    "role": "CUSTOMER"
  },
  "csrfToken": "<new-csrf-token>"
}
```

Successful authentication regenerates the session
identifier and CSRF token.

Invalid credentials and inactive accounts receive
a generic authentication error.

## Current User

### GET /api/auth/me

Returns the currently authenticated user.

Success status: 200 OK.

Example response:

```json
{
  "user": {
    "id": "00000000-0000-4000-8000-000000000001",
    "fullName": "Example Customer",
    "email": "customer@example.com",
    "phone": "43999999999",
    "role": "CUSTOMER"
  }
}
```

An invalid or inactive authenticated account
cannot access this resource.

## Logout

### POST /api/auth/logout

Destroys the current authenticated session
and clears the session cookie.

Required header:

- `X-CSRF-Token: <csrf-token>`

Success status: 204 No Content.

The response has no body.

## Error Responses

Application errors follow a standardized structure.

```json
{
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Invalid email or password."
  }
}
```

Validation errors may contain field-level details.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      {
        "field": "email",
        "code": "INVALID_EMAIL"
      }
    ]
  }
}
```

The frontend should map error codes to
user-friendly Portuguese messages.

Internal error messages must not be displayed
directly to end users.

## Common Error Codes

| HTTP Status | Error Code                            |
| ----------- | ------------------------------------- |
| 400         | VALIDATION_ERROR                      |
| 400         | INVALID_JSON                          |
| 400         | INVALID_REQUEST                       |
| 401         | INVALID_CREDENTIALS                   |
| 401         | UNAUTHORIZED                          |
| 401         | SESSION_EXPIRED                       |
| 403         | FORBIDDEN                             |
| 403         | INVALID_CSRF_TOKEN                    |
| 404         | ROUTE_NOT_FOUND                       |
| 404         | SERVICE_NOT_FOUND                     |
| 404         | BUSINESS_HOURS_NOT_FOUND              |
| 404         | BLOCKED_PERIOD_NOT_FOUND              |
| 404         | APPOINTMENT_NOT_FOUND                 |
| 409         | BUSINESS_HOURS_CONFLICT               |
| 409         | EMAIL_ALREADY_EXISTS                  |
| 409         | DUPLICATE_RESOURCE                    |
| 409         | APPOINTMENT_CONFLICT                  |
| 409         | APPOINTMENT_LIMIT_REACHED             |
| 409         | INVALID_APPOINTMENT_STATUS_TRANSITION |
| 409         | APPOINTMENT_CANCELLATION_NOT_ALLOWED  |
| 409         | APPOINTMENT_ALREADY_ENDED             |
| 409         | APPOINTMENT_NOT_ENDED                 |
| 413         | PAYLOAD_TOO_LARGE                     |
| 415         | UNSUPPORTED_ENCODING                  |
| 429         | RATE_LIMIT_EXCEEDED                   |
| 429         | AUTH_RATE_LIMIT_EXCEEDED              |
| 429         | CSRF_RATE_LIMIT_EXCEEDED              |
| 500         | INTERNAL_SERVER_ERROR                 |

## Rate Limiting

| Scope                           | Limit               | Window     |
| ------------------------------- | ------------------- | ---------- |
| General API                     | 300 requests per IP | 15 minutes |
| Registration and login combined | 10 requests per IP  | 15 minutes |
| Security endpoints              | 30 requests per IP  | 15 minutes |

Health and readiness endpoints are excluded
from general API rate limiting.

Registration and login share the same
authentication rate limit.

Rate limiting currently uses an in-memory store
and assumes a single backend instance.

## Security Notes

- Passwords are hashed using Argon2id.
- Password hashes are never returned by the API.
- Protected requests verify the current account state.
- Role authorization uses the current database role.
- Authentication responses are not intended to be cached.
- Database queries are parameterized.
- Database synchronization is disabled.
- Schema changes are managed through migrations.
- Production deployment requires HTTPS.

## Service Management

### Service Representation

Services contain the following properties:

| Field           | Type               | Description                                  |
| --------------- | ------------------ | -------------------------------------------- |
| id              | UUID               | Service identifier                           |
| name            | string             | Service name                                 |
| description     | string or null     | Optional description                         |
| durationMinutes | integer            | Appointment duration                         |
| price           | string             | Decimal monetary value                       |
| isActive        | boolean            | Whether the service is active in the catalog |
| createdAt       | ISO 8601 timestamp | Creation time                                |
| updatedAt       | ISO 8601 timestamp | Last update time                             |

Prices are represented as decimal strings with two decimal places. All timestamps are serialized as ISO 8601 strings.

### Response Format

Single-resource endpoints return a service object wrapped in a `service` property.

```json
{
  "service": {
    "id": "00000000-0000-4000-8000-000000000001",
    "name": "Preventive podiatry",
    "description": "Preventive foot care.",
    "durationMinutes": 60,
    "price": "120.00",
    "isActive": true,
    "createdAt": "2026-11-26T10:00:00.000Z",
    "updatedAt": "2026-11-26T10:00:00.000Z"
  }
}
```

Collection endpoints return an array wrapped in a `services` property. An empty collection returns an empty array.

| Method | Path                    | Success Status | Response Shape            |
| ------ | ----------------------- | -------------- | ------------------------- |
| GET    | /api/services           | 200            | `{ services: Service[] }` |
| GET    | /api/services/:id       | 200            | `{ service: Service }`    |
| GET    | /api/admin/services     | 200            | `{ services: Service[] }` |
| GET    | /api/admin/services/:id | 200            | `{ service: Service }`    |
| POST   | /api/admin/services     | 201            | `{ service: Service }`    |
| PATCH  | /api/admin/services/:id | 200            | `{ service: Service }`    |

All `:id` path parameters must be valid UUIDs.

### Public Service Catalog

GET /api/services

Returns all active services ordered by name, then by ID.

Success status: 200 OK.

Response:

```json
{
  "services": []
}
```

### Public Service Details

GET /api/services/:id

Returns an active service.

Success status: 200 OK.

Inactive and nonexistent services return HTTP 404
with the SERVICE_NOT_FOUND error code.

### Administrative Service Catalog

GET /api/admin/services

Requires an authenticated ADMIN account.

Returns all active and inactive services ordered by name, then by ID.

Success status: 200 OK.

### Administrative Service Details

GET /api/admin/services/:id

Requires an authenticated ADMIN account.

Returns a service regardless of its active status.

Success status: 200 OK.

### Create Service

POST /api/admin/services

Requires an authenticated ADMIN account and a valid
CSRF token.

Request body:

```json
{
  "name": "Preventive podiatry",
  "description": "Preventive foot care.",
  "durationMinutes": 60,
  "price": "120.00"
}
```

Validation rules:

- Name: 2 to 100 characters after trimming.
- Description: optional, nullable, and up to 2000 characters after trimming.
- Empty descriptions are normalized to null.
- Duration: integer between 1 and 1440 minutes.
- Price: non-negative decimal string with up to eight integer digits and two decimal places.
- Prices are normalized to two decimal places.
- Decimal separators must be periods. JSON numbers are not accepted as prices.
- Unknown properties are rejected, including `isActive` on creation.

New services are active by default.

Success status: 201 Created.

### Update Service

PATCH /api/admin/services/:id

Requires an authenticated ADMIN account and a valid
CSRF token.

Supports partial updates of name, description,
durationMinutes, price, and isActive.

At least one property must be provided. The same field validation rules apply to supplied properties; `isActive` must be a boolean. Omitted properties remain unchanged.

Example:

```json
{
  "price": "150.00",
  "durationMinutes": 90
}
```

To deactivate a service:

```json
{
  "isActive": false
}
```

To reactivate a service:

```json
{
  "isActive": true
}
```

To clear the optional description:

```json
{
  "description": null
}
```

Success status: 200 OK.

### Service Lifecycle

Services are deactivated rather than physically deleted.

Inactive services are excluded from the public catalog
and are rejected for new appointments by the appointment creation module.

Deactivation does not automatically cancel existing
appointments.

Changes to service prices and durations do not modify
existing appointment snapshots.

### Service Errors

| HTTP Status | Error Code         |
| ----------- | ------------------ |
| 400         | VALIDATION_ERROR   |
| 401         | UNAUTHORIZED       |
| 403         | FORBIDDEN          |
| 403         | INVALID_CSRF_TOKEN |
| 404         | SERVICE_NOT_FOUND  |

#### Field-Level Validation Codes

These codes appear in `error.details` when the top-level error code is `VALIDATION_ERROR`.

| Field           | Error Code           |
| --------------- | -------------------- |
| name            | NAME_TOO_SHORT       |
| name            | NAME_TOO_LONG        |
| description     | DESCRIPTION_TOO_LONG |
| durationMinutes | INVALID_DURATION     |
| price           | INVALID_PRICE        |
| id              | INVALID_UUID         |
| body            | EMPTY_UPDATE         |

This list is not exhaustive. Generic validation codes may also be returned for missing fields, invalid types, or unknown properties.

## Business Hours Management

Business hours define the clinic's recurring weekly
operating schedule.

All business hours endpoints require an authenticated
ADMIN account.

### Business Hours Representation

| Field     | Type               | Description                        |
| --------- | ------------------ | ---------------------------------- |
| id        | UUID               | Business hours identifier          |
| weekday   | integer            | Day of the week, from 0 to 6       |
| opensAt   | string             | Local opening time in HH:mm format |
| closesAt  | string             | Local closing time in HH:mm format |
| isActive  | boolean            | Whether the period is active       |
| createdAt | ISO 8601 timestamp | Creation time                      |
| updatedAt | ISO 8601 timestamp | Last update time                   |

Example response:

```json
{
  "businessHours": {
    "id": "00000000-0000-4000-8000-000000000002",
    "weekday": 1,
    "opensAt": "08:00",
    "closesAt": "12:00",
    "isActive": true,
    "createdAt": "2026-11-26T10:00:00.000Z",
    "updatedAt": "2026-11-26T10:00:00.000Z"
  }
}
```

### Weekday Representation

| Value | Day       |
| ----- | --------- |
| 0     | Sunday    |
| 1     | Monday    |
| 2     | Tuesday   |
| 3     | Wednesday |
| 4     | Thursday  |
| 5     | Friday    |
| 6     | Saturday  |

### Time Representation

Business hours are interpreted as local wall-clock
times in the America/Sao_Paulo timezone.

Opening and closing times use the HH:mm format.

Seconds, timezone offsets, and overnight periods
are not supported by the API.

Valid times range from 00:00 to 23:59.

### List Business Hours

GET /api/admin/business-hours

Returns all active and inactive periods ordered by
weekday, opening time, and identifier.

Success status: 200 OK.

Response format:

```json
{
  "businessHours": []
}
```

### Business Hours Details

GET /api/admin/business-hours/:id

Returns the specified business hours period,
regardless of its active status.

Success status: 200 OK.

Nonexistent periods return HTTP 404 with the
BUSINESS_HOURS_NOT_FOUND error code.

### Create Business Hours

POST /api/admin/business-hours

Requires a valid CSRF token.

Request body:

```json
{
  "weekday": 1,
  "opensAt": "08:00",
  "closesAt": "12:00"
}
```

Validation rules:

- Weekday must be an integer between 0 and 6.
- Opening and closing times must use HH:mm format.
- Closing time must be later than opening time.
- Unknown properties are rejected.
- New periods are active by default.
- Active periods must not overlap on the same weekday.

Success status: 201 Created.

The response contains the created period wrapped
in a businessHours property.

### Update Business Hours

PATCH /api/admin/business-hours/:id

Requires a valid CSRF token.

Supports partial updates of weekday, opensAt,
closesAt, and isActive.

At least one property must be provided.

Example:

```json
{
  "closesAt": "13:00"
}
```

To deactivate a period:

```json
{
  "isActive": false
}
```

To reactivate a period:

```json
{
  "isActive": true
}
```

The complete resulting interval is validated
against the persisted values.

Success status: 200 OK.

The response contains the updated period wrapped
in a businessHours property.

### Response Contracts

| Operation | Status | Response             |
| --------- | ------ | -------------------- |
| List      | 200    | businessHours array  |
| Details   | 200    | businessHours object |
| Create    | 201    | businessHours object |
| Update    | 200    | businessHours object |

### Overlap Protection

Multiple periods may exist on the same weekday.

Separated and consecutive periods are allowed.

Active periods must not overlap on the same weekday.

Inactive periods do not participate in overlap
validation.

Reactivating a period or changing its weekday
must satisfy the same overlap constraints.

Overlap protection is enforced by a PostgreSQL
exclusion constraint, including concurrent writes.

Conflicting requests return HTTP 409.

Example:

```json
{
  "error": {
    "code": "BUSINESS_HOURS_CONFLICT",
    "message": "The business hours overlap an existing active period."
  }
}
```

### Business Hours Lifecycle

Periods can be deactivated and reactivated.

Physical deletion is not exposed through the API.

Future appointment availability calculations must
consider only active business hours.

Changes to business hours do not automatically
cancel existing appointments.

Appointment-related rules are enforced by
the availability and appointment modules.

### Business Hours Errors

| HTTP Status | Error Code               |
| ----------- | ------------------------ |
| 400         | VALIDATION_ERROR         |
| 401         | UNAUTHORIZED             |
| 403         | FORBIDDEN                |
| 403         | INVALID_CSRF_TOKEN       |
| 404         | BUSINESS_HOURS_NOT_FOUND |
| 409         | BUSINESS_HOURS_CONFLICT  |

#### Field-Level Validation Codes

| Field    | Error Code                      |
| -------- | ------------------------------- |
| id       | INVALID_UUID                    |
| weekday  | INVALID_WEEKDAY                 |
| opensAt  | INVALID_TIME                    |
| closesAt | INVALID_TIME                    |
| closesAt | INVALID_BUSINESS_HOURS_INTERVAL |
| body     | EMPTY_UPDATE                    |

These codes are not exhaustive. Generic validation
codes may also be returned.

## Blocked Period Management

Blocked periods represent temporary clinic
unavailability, including holidays, vacations,
personal appointments, and other interruptions.

All blocked period endpoints require an authenticated
ADMIN account.

Blocked period titles and descriptions are not
exposed through public endpoints.

### Blocked Period Representation

| Field       | Type               | Description                   |
| ----------- | ------------------ | ----------------------------- |
| id          | UUID               | Blocked period identifier     |
| title       | string             | Blocked period title          |
| description | string or null     | Optional description          |
| startsAt    | ISO 8601 timestamp | Inclusive start of the period |
| endsAt      | ISO 8601 timestamp | Exclusive end of the period   |
| isActive    | boolean            | Whether the period is active  |
| createdAt   | ISO 8601 timestamp | Creation time                 |
| updatedAt   | ISO 8601 timestamp | Last update time              |

Example response:

```json
{
  "blockedPeriod": {
    "id": "00000000-0000-4000-8000-000000000003",
    "title": "Christmas holiday",
    "description": "The clinic will be closed.",
    "startsAt": "2026-12-25T03:00:00.000Z",
    "endsAt": "2026-12-26T03:00:00.000Z",
    "isActive": true,
    "createdAt": "2026-11-26T10:00:00.000Z",
    "updatedAt": "2026-11-26T10:00:00.000Z"
  }
}
```

### Date and Time Representation

Blocked periods use absolute timestamps.

Request timestamps must use ISO 8601 datetime
format with an explicit timezone offset or Z.

Examples:

- 2026-12-25T00:00:00-03:00
- 2026-12-25T03:00:00Z

Both examples represent the same instant.

Fractional seconds are supported up to millisecond
precision.

Responses serialize timestamps in UTC.

The frontend should display timestamps using the
clinic's America/Sao_Paulo timezone.

Intervals are start-inclusive and end-exclusive.

### List Blocked Periods

GET /api/admin/blocked-periods

Returns all active and inactive blocked periods
ordered by start timestamp and identifier.

Success status: 200 OK.

Response format:

```json
{
  "blockedPeriods": []
}
```

### Blocked Period Details

GET /api/admin/blocked-periods/:id

Returns the specified blocked period regardless
of its active status.

Success status: 200 OK.

Nonexistent blocked periods return HTTP 404
with the BLOCKED_PERIOD_NOT_FOUND error code.

### Create Blocked Period

POST /api/admin/blocked-periods

Requires a valid CSRF token.

Request body:

```json
{
  "title": "Christmas holiday",
  "description": "The clinic will be closed.",
  "startsAt": "2026-12-25T00:00:00-03:00",
  "endsAt": "2026-12-26T00:00:00-03:00"
}
```

Validation rules:

- Title: 2 to 100 characters after trimming.
- Description: optional, nullable, and up to
  2000 characters after trimming.
- Empty descriptions are normalized to null.
- Timestamps must include an explicit timezone
  offset or Z.
- The end timestamp must be later than the
  start timestamp.
- Unknown properties are rejected.
- New blocked periods are active by default.

Success status: 201 Created.

The response contains the created blocked period
wrapped in a blockedPeriod property.

### Update Blocked Period

PATCH /api/admin/blocked-periods/:id

Requires a valid CSRF token.

Supports partial updates of title, description,
startsAt, endsAt, and isActive.

At least one property must be provided.

Example:

```json
{
  "endsAt": "2026-12-27T00:00:00-03:00"
}
```

To deactivate a blocked period:

```json
{
  "isActive": false
}
```

To reactivate a blocked period:

```json
{
  "isActive": true
}
```

To clear the optional description:

```json
{
  "description": null
}
```

The complete resulting interval is validated
against the persisted values.

Success status: 200 OK.

The response contains the updated blocked period
wrapped in a blockedPeriod property.

### Response Contracts

| Operation | Status | Response             |
| --------- | ------ | -------------------- |
| List      | 200    | blockedPeriods array |
| Details   | 200    | blockedPeriod object |
| Create    | 201    | blockedPeriod object |
| Update    | 200    | blockedPeriod object |

### Overlap Rules

Blocked periods may overlap.

Consecutive periods and periods spanning multiple
days are allowed.

Periods outside regular business hours are allowed.

Past blocked periods are allowed.

Deactivating one blocked period does not affect
other overlapping blocked periods.

Future availability calculations must consider
the combined unavailability of all applicable
active blocked periods.

### Blocked Period Lifecycle

Blocked periods can be deactivated and reactivated.

Physical deletion is not exposed through the API.

Inactive blocked periods remain accessible to
administrators.

Creating or updating a blocked period does not
automatically cancel existing appointments.

Future appointment creation must reject intervals
that overlap an active blocked period.

Appointment-related rules are enforced by
the availability and appointment modules.

### Blocked Period Errors

| HTTP Status | Error Code               |
| ----------- | ------------------------ |
| 400         | VALIDATION_ERROR         |
| 401         | UNAUTHORIZED             |
| 403         | FORBIDDEN                |
| 403         | INVALID_CSRF_TOKEN       |
| 404         | BLOCKED_PERIOD_NOT_FOUND |

#### Field-Level Validation Codes

| Field       | Error Code                      |
| ----------- | ------------------------------- |
| id          | INVALID_UUID                    |
| title       | TITLE_TOO_SHORT                 |
| title       | TITLE_TOO_LONG                  |
| description | DESCRIPTION_TOO_LONG            |
| startsAt    | INVALID_DATETIME                |
| endsAt      | INVALID_DATETIME                |
| endsAt      | INVALID_BLOCKED_PERIOD_INTERVAL |
| body        | EMPTY_UPDATE                    |

These codes are not exhaustive. Generic validation
codes may also be returned.

## Availability Calculation

Availability represents the time slots in which a
service can be scheduled according to the clinic's
current operating schedule.

### Get Availability

GET /api/availability

Requires an authenticated CUSTOMER or ADMIN account.

### Query Parameters

| Parameter | Type       | Required | Description               |
| --------- | ---------- | -------- | ------------------------- |
| serviceId | UUID       | Yes      | Active service identifier |
| date      | YYYY-MM-DD | Yes      | Local calendar date       |

Example:

GET /api/availability?serviceId=00000000-0000-4000-8000-000000000001&date=2026-12-10

### Scheduling Configuration

| Parameter                 | Value                                           |
| ------------------------- | ----------------------------------------------- |
| Clinic timezone           | America/Sao_Paulo                               |
| Slot interval             | 15 minutes                                      |
| Booking horizon           | Today through 60 calendar days ahead, inclusive |
| Additional minimum notice | None                                            |

Available start times must be strictly in the future.

Slot start times are aligned to 15-minute increments
from local midnight.

### Availability Rules

Availability calculations consider:

- The selected service's current duration.
- Active business hours for the requested weekday.
- Active blocked periods.
- Appointments with PENDING or CONFIRMED status.

Inactive business hours and blocked periods are ignored.

Appointments with CANCELLED or COMPLETED status do not
occupy availability.

Appointments associated with other services also occupy
the clinic's schedule.

Consecutive operating periods are combined.

Overlapping and consecutive unavailable periods are
combined.

The complete service duration must fit within the
operating schedule without overlapping unavailable
intervals.

Intervals are start-inclusive and end-exclusive.

### Response

Success status: 200 OK.

Example response:

```json
{
  "serviceId": "00000000-0000-4000-8000-000000000001",
  "date": "2026-12-10",
  "timezone": "America/Sao_Paulo",
  "durationMinutes": 60,
  "slotIntervalMinutes": 15,
  "slots": [
    {
      "startsAt": "2026-12-10T11:00:00.000Z",
      "endsAt": "2026-12-10T12:00:00.000Z"
    },
    {
      "startsAt": "2026-12-10T11:15:00.000Z",
      "endsAt": "2026-12-10T12:15:00.000Z"
    }
  ]
}
```

### Response Fields

| Field               | Type               | Description                            |
| ------------------- | ------------------ | -------------------------------------- |
| serviceId           | UUID               | Selected service identifier            |
| date                | YYYY-MM-DD         | Requested local calendar date          |
| timezone            | string             | Clinic timezone                        |
| durationMinutes     | integer            | Service duration in minutes            |
| slotIntervalMinutes | integer            | Interval between candidate start times |
| slots               | array              | Available appointment intervals        |
| slots[].startsAt    | ISO 8601 timestamp | Inclusive start in UTC                 |
| slots[].endsAt      | ISO 8601 timestamp | Exclusive end in UTC                   |

Slots are ordered chronologically.

All timestamps are returned in UTC.

The frontend should display timestamps using the
clinic's timezone.

The response includes a Cache-Control: no-store header.

### Empty Availability

Closed days and days without suitable time slots
return HTTP 200 with an empty slots array.

```json
{
  "serviceId": "00000000-0000-4000-8000-000000000001",
  "date": "2026-12-10",
  "timezone": "America/Sao_Paulo",
  "durationMinutes": 60,
  "slotIntervalMinutes": 15,
  "slots": []
}
```

### Privacy

Availability responses do not expose customer
information, existing appointment details,
or blocked period descriptions.

### Reservation Guarantees

Availability queries do not create or reserve appointments.

Returned availability may change after the response is generated.

Appointment creation independently recalculates availability
using the current scheduling configuration and database state.

The availability validation and appointment persistence are
performed within the same database transaction.

Scheduling mutations performed by the application are
coordinated through a shared PostgreSQL advisory transaction lock.

A PostgreSQL exclusion constraint independently prevents
overlapping appointments with PENDING or CONFIRMED status.

If a previously available time slot becomes unavailable,
appointment creation returns HTTP 409 with the
APPOINTMENT_CONFLICT error code.

### Availability Errors

| HTTP Status | Error Code        |
| ----------- | ----------------- |
| 400         | VALIDATION_ERROR  |
| 401         | UNAUTHORIZED      |
| 403         | FORBIDDEN         |
| 404         | SERVICE_NOT_FOUND |

#### Field-Level Validation Codes

| Field     | Error Code                  |
| --------- | --------------------------- |
| serviceId | INVALID_UUID                |
| date      | INVALID_DATE                |
| date      | DATE_OUTSIDE_BOOKING_WINDOW |

These codes are not exhaustive. Generic validation
codes may also be returned.

## Appointment Creation

Customers can request appointments for active services
using available time slots.

Appointment creation integrates service management,
business hours, blocked periods, and availability calculation.

### Create Appointment

POST /api/appointments

Requires an authenticated CUSTOMER account and a valid
CSRF token.

Administrators cannot create appointments through this
customer-specific endpoint.

### Request Body

```json
{
  "serviceId": "00000000-0000-4000-8000-000000000001",
  "startsAt": "2026-12-10T11:00:00.000Z"
}
```

| Field     | Type               | Required | Description                 |
| --------- | ------------------ | -------- | --------------------------- |
| serviceId | UUID               | Yes      | Active service identifier   |
| startsAt  | ISO 8601 timestamp | Yes      | Requested appointment start |

### Input Validation

The service identifier must be a valid UUID.

The start timestamp must use ISO 8601 datetime format
with an explicit timezone offset or Z.

Fractional seconds are supported up to millisecond precision.

Unknown properties are rejected.

The requested start time must match an available slot
generated by the availability calculation module.

### Server-Controlled Fields

The following properties are determined exclusively
by the backend:

- Customer identifier.
- Appointment end timestamp.
- Initial appointment status.
- Price snapshot.
- Duration snapshot.
- Creation timestamp.
- Update timestamp.

Clients cannot override these properties through the
request body.

The initial appointment status is PENDING.

### Resource Ownership

The customer identifier is derived from the authenticated
account established by the authentication middleware.

The API does not accept a customerId property in the
request body.

Customers can only create appointments associated with
their own accounts.

The appointment service independently enforces CUSTOMER
role authorization before creating an appointment.

The account's active status and current role are
revalidated inside the scheduling transaction.

A shared database row lock protects the authenticated
account against concurrent updates during the transaction.

### Booking Rules

Appointment creation validates:

- The selected service exists and is active.
- The requested start time is strictly in the future.
- The requested date is within the booking horizon.
- The start time matches the configured slot interval.
- The complete service duration fits within active
  business hours.
- The appointment does not overlap active blocked periods.
- The appointment does not overlap existing appointments
  with PENDING or CONFIRMED status.

Availability is recalculated during appointment creation.

A previous availability response does not guarantee
that a reservation will succeed.

### Scheduling Configuration

| Parameter                  | Value                                           |
| -------------------------- | ----------------------------------------------- |
| Clinic timezone            | America/Sao_Paulo                               |
| Slot interval              | 15 minutes                                      |
| Booking horizon            | Today through 60 calendar days ahead, inclusive |
| Additional minimum notice  | None                                            |
| Initial appointment status | PENDING                                         |

### Response

Success status: 201 Created.

```json
{
  "appointment": {
    "id": "00000000-0000-4000-8000-000000000003",
    "customerId": "00000000-0000-4000-8000-000000000002",
    "serviceId": "00000000-0000-4000-8000-000000000001",
    "startsAt": "2026-12-10T11:00:00.000Z",
    "endsAt": "2026-12-10T12:00:00.000Z",
    "status": "PENDING",
    "priceSnapshot": "120.00",
    "durationSnapshot": 60,
    "createdAt": "2026-11-26T13:00:00.000Z",
    "updatedAt": "2026-11-26T13:00:00.000Z"
  }
}
```

The response includes a Cache-Control: no-store header.

### Appointment Representation

| Field            | Type               | Description                                 |
| ---------------- | ------------------ | ------------------------------------------- |
| id               | UUID               | Appointment identifier                      |
| customerId       | UUID               | Appointment owner identifier                |
| serviceId        | UUID               | Associated service identifier               |
| startsAt         | ISO 8601 timestamp | Inclusive appointment start                 |
| endsAt           | ISO 8601 timestamp | Exclusive appointment end                   |
| status           | string             | Current appointment status                  |
| priceSnapshot    | string             | Service price at booking time               |
| durationSnapshot | integer            | Service duration in minutes at booking time |
| createdAt        | ISO 8601 timestamp | Creation timestamp                          |
| updatedAt        | ISO 8601 timestamp | Last update timestamp                       |

All timestamps are returned in UTC.

Monetary values are represented as decimal strings
to preserve decimal precision.

Appointment intervals are start-inclusive and
end-exclusive.

### Appointment Status

| Status    | Description                          | Occupies Availability |
| --------- | ------------------------------------ | --------------------- |
| PENDING   | Awaiting administrative confirmation | Yes                   |
| CONFIRMED | Confirmed appointment                | Yes                   |
| CANCELLED | Cancelled appointment                | No                    |
| COMPLETED | Completed appointment                | No                    |

New appointments are always created with PENDING status.

Appointment status management is not part of the
creation endpoint.

### Historical Snapshots

The service price and duration are captured when the
appointment is created.

These values are stored independently of the current
service configuration.

Subsequent service updates do not modify:

- Existing appointment price snapshots.
- Existing appointment duration snapshots.
- Existing appointment start timestamps.
- Existing appointment end timestamps.

This preserves the original conditions under which
each appointment was created.

### Transactional Scheduling

Appointment creation is performed inside a PostgreSQL
transaction using READ COMMITTED isolation.

The transaction acquires a shared scheduling advisory
lock before reading scheduling-related data.

The backend then:

1. Validates the requested start timestamp.
2. Retrieves the current active service.
3. Recalculates availability using the transaction's
   entity manager.
4. Verifies that the requested slot is available.
5. Determines server-controlled appointment properties.
6. Persists the appointment.
7. Commits the transaction.

The advisory transaction lock is automatically released
when the transaction commits or rolls back.

### Scheduling Mutation Coordination

The following application operations participate in
the shared scheduling lock:

| Resource        | Operations                           |
| --------------- | ------------------------------------ |
| Services        | Create and update                    |
| Business hours  | Create and update                    |
| Blocked periods | Create and update                    |
| Appointments    | Create, cancel, confirm and complete |

These operations are coordinated to prevent scheduling
changes from invalidating availability between validation
and appointment persistence.

The scheduling lock is cooperative. Scheduling mutations
performed outside the application must explicitly
participate in the same locking mechanism to receive
the same protection.

### Database Integrity

PostgreSQL independently enforces appointment overlap
protection through the EXCL_appointments_no_overlap
exclusion constraint.

The constraint prevents overlapping appointments
with PENDING or CONFIRMED status.

This database constraint remains effective independently
of the application-level scheduling lock.

### Administrative Scheduling Changes

Changes to services, business hours, and blocked periods
affect subsequent appointment availability calculations.

Administrative scheduling changes do not automatically
cancel or modify existing appointments.

Existing appointment snapshots are preserved.

### Appointment Conflicts

If the requested slot is no longer available, the API
returns HTTP 409 Conflict.

Example response:

```json
{
  "error": {
    "code": "APPOINTMENT_CONFLICT",
    "message": "The requested time slot is unavailable."
  }
}
```

The frontend should refresh availability and allow
the customer to select another time slot.

The same error code may also be returned when the
database exclusion constraint rejects an overlapping
appointment.

### Appointment Creation Errors

| HTTP Status | Error Code           | Description                                       |
| ----------- | -------------------- | ------------------------------------------------- |
| 400         | VALIDATION_ERROR     | Invalid request data or booking window            |
| 401         | UNAUTHORIZED         | Authentication required                           |
| 403         | FORBIDDEN            | Account role does not permit appointment creation |
| 403         | INVALID_CSRF_TOKEN   | Missing or invalid CSRF token                     |
| 404         | SERVICE_NOT_FOUND    | Service does not exist or is inactive             |
| 409         | APPOINTMENT_CONFLICT | Requested appointment slot is unavailable         |

#### Field-Level Validation Codes

| Field     | Error Code                  | Description                                                   |
| --------- | --------------------------- | ------------------------------------------------------------- |
| serviceId | INVALID_UUID                | Invalid service identifier                                    |
| startsAt  | INVALID_DATETIME            | Invalid timestamp or datetime format                          |
| startsAt  | DATE_OUTSIDE_BOOKING_WINDOW | Requested start is in the past or outside the booking horizon |

Unknown properties and invalid field types may produce
additional generic validation codes.

### Current Limitations

The appointment creation endpoint does not support:

- Temporary slot reservations.
- Idempotency keys for appointment creation.
- Administrator-created appointments.
- Appointment rescheduling.

Appointment consultation, cancellation, and status
management are provided through separate endpoints
documented in the Appointment Management section.

## Appointment Management

Appointment management provides authenticated customers
and administrators with appointment consultation and
lifecycle management capabilities.

### Access Control

| Operation                      | CUSTOMER                | ADMIN                  |
| ------------------------------ | ----------------------- | ---------------------- |
| List appointments              | Own appointments        | All appointments       |
| View appointment details       | Own appointments        | Any appointment        |
| Cancel appointment             | Own future appointments | Any active appointment |
| Confirm appointment            | No                      | Yes                    |
| Complete appointment           | No                      | Yes                    |
| Permanently delete appointment | No                      | No                     |

Customer appointment queries are scoped to the
authenticated account.

Customers cannot provide an alternative customer
identifier through request parameters or bodies.

### Appointment Lifecycle

| Current Status | Allowed Target Statuses |
| -------------- | ----------------------- |
| PENDING        | CONFIRMED, CANCELLED    |
| CONFIRMED      | CANCELLED, COMPLETED    |
| CANCELLED      | None                    |
| COMPLETED      | None                    |

CANCELLED and COMPLETED are terminal statuses.

Repeated requests to set the current status are
successful no-op operations.

No-op operations do not modify the appointment's
update timestamp.

### List Customer Appointments

GET /api/appointments

Requires an authenticated CUSTOMER account.

Returns only appointments owned by the authenticated
customer.

Success status: 200 OK.

### List Administrative Appointments

GET /api/admin/appointments

Requires an authenticated ADMIN account.

Returns appointments across all customer accounts.

Success status: 200 OK.

### List Query Parameters

Both appointment listing endpoints support the
following optional query parameters.

| Parameter | Type               | Default      | Description                                             |
| --------- | ------------------ | ------------ | ------------------------------------------------------- |
| status    | Appointment status | All statuses | Filter by current appointment status                    |
| date      | YYYY-MM-DD         | All dates    | Filter by appointment start date in the clinic timezone |
| page      | Positive integer   | 1            | Requested page number                                   |
| limit     | Positive integer   | 20           | Standard maximum number of records per page             |
| groupedColumns | Integer 1–4 | Omitted | Opt-in desktop grouped pagination for all-status priority lists |

The maximum standard page size is 100.

M7.7: With `groupedColumns` and no status filter, priority-ordered lists use a three-row base capacity (columns × 3), overriding the requested `limit`. Earlier active-only pages reserve the final active row for the mixed page. The mixed page includes that row plus up to two full history rows for customers or three for admins. Remaining history-only pages contain up to three rows. `pagination.limit` reports the base capacity, not the actual mixed-page count (admin mixed pages may contain up to four rows). `totalPages` accounts for the variable windows. Counts and data are read in the same repeatable-read transaction; date, search and ownership predicates apply to both. Standard pagination remains unchanged when the option is omitted, a status filter is used, or admin `sort=recent` is selected. No additional data is discarded client-side.

The maximum accepted page number is 1000000.

Unknown query parameters are rejected.

Appointment history queries are not restricted
by the current booking horizon.

Examples:

GET /api/appointments?status=PENDING

GET /api/admin/appointments?date=2026-12-10

GET /api/admin/appointments?page=1&limit=20

Customer appointments use the same operational priority as the default admin listing, with active appointments first and history last. This is applied to the full filtered result before pagination, using scheduled timestamps rather than creation time. The admin endpoint additionally accepts `search` (trimmed, 1–100 characters) and `sort` (`priority`, default; or `recent`). Search matches customer name and service name by literal case-insensitive substring with Portuguese accent folding, or phone digits when the query is a formatted number. Filters and search are applied together before counting and pagination. Parameters are bound, not interpolated into SQL. `priority` orders active in-progress appointments first, then future active appointments earliest first, then unresolved ended appointments newest first, then cancelled/completed appointments newest first. All ties use the appointment ID. `recent` sorts all by descending start time. Customer routes reject these admin-only parameters.

### List Response

Success status: 200 OK.

```json
{
  "appointments": [
    {
      "id": "00000000-0000-4000-8000-000000000003",
      "customerId": "00000000-0000-4000-8000-000000000002",
      "serviceId": "00000000-0000-4000-8000-000000000001",
      "startsAt": "2026-12-10T11:00:00.000Z",
      "endsAt": "2026-12-10T12:00:00.000Z",
      "status": "CONFIRMED",
      "priceSnapshot": "120.00",
      "durationSnapshot": 60,
      "createdAt": "2026-11-26T13:00:00.000Z",
      "updatedAt": "2026-11-26T14:00:00.000Z",
      "serviceName": "Podiatry consultation",
      "customerName": "Example Customer",
      "customerPhone": "43999999999"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

### Pagination

| Field      | Type    | Description                        |
| ---------- | ------- | ---------------------------------- |
| page       | integer | Requested page number              |
| limit      | integer | Standard page limit, or base three-row capacity in grouped mode |
| total      | integer | Total records matching the filters |
| totalPages | integer | Total number of matching pages     |

Pages beyond the available results return HTTP 200
with an empty appointments array.

If no records match the filters, total and
totalPages are both zero.

### Appointment Details

GET /api/appointments/:id

Requires an authenticated CUSTOMER account.

Customers can only retrieve appointments associated
with their own accounts.

GET /api/admin/appointments/:id

Requires an authenticated ADMIN account.

Administrators can retrieve any appointment.

Success status: 200 OK.

The response contains the appointment details
wrapped in an appointment property.

### Extended Appointment Representation

Appointment consultation and status management
responses include all fields documented in the
Appointment Creation representation, plus:

| Field         | Type   | Description                     |
| ------------- | ------ | ------------------------------- |
| serviceName   | string | Current associated service name |
| customerName  | string | Current customer full name      |
| customerPhone | string | Current customer phone number   |

These additional fields represent current database
values, not historical snapshots.

Price and duration remain historical snapshots.

Account password hashes and other authentication
information are not included.

All appointment timestamps are returned in UTC.

Appointment responses include a Cache-Control:
no-store header.

### Customer Appointment Cancellation

PATCH /api/appointments/:id/cancel

Requires an authenticated CUSTOMER account
and a valid CSRF token.

Request body:

```json
{}
```

Customers may cancel their own PENDING or CONFIRMED
appointments before the scheduled start time.

Customers cannot cancel appointments that have
already started.

Repeated cancellation of an already cancelled
owned appointment succeeds without modifying it.

Cancellation preserves the appointment record
and its historical snapshots.

Success status: 200 OK.

The response contains the updated appointment
wrapped in an appointment property.

### Administrative Appointment Status Management

PATCH /api/admin/appointments/:id/status

Requires an authenticated ADMIN account
and a valid CSRF token.

Supported target statuses:

- CONFIRMED
- CANCELLED
- COMPLETED

Example request:

```json
{
  "status": "CONFIRMED"
}
```

Administrators may confirm PENDING appointments
before their scheduled end.

Administrators may cancel PENDING or CONFIRMED
appointments, including appointments whose
scheduled start or end is in the past.

Administrators may complete CONFIRMED appointments
only after their scheduled end.

Invalid lifecycle transitions are rejected.

Success status: 200 OK.

The response contains the updated appointment
wrapped in an appointment property.

### Availability Effects

PENDING and CONFIRMED appointments occupy
the clinic's availability.

CANCELLED and COMPLETED appointments do not
occupy availability.

Cancelling an appointment releases its interval
for subsequent availability calculations, subject
to all other scheduling restrictions.

Confirming an existing PENDING appointment does
not perform a new availability calculation.

Administrative scheduling changes do not
automatically invalidate existing appointments.

### Transactional Status Management

Appointment status mutations execute inside
a PostgreSQL transaction using READ COMMITTED
isolation.

The transaction acquires the shared scheduling
advisory lock before validating appointment
ownership and lifecycle rules.

Status mutations are coordinated with appointment
creation and administrative scheduling mutations.

Concurrent status mutations are validated against
the latest committed appointment status.

Status updates do not modify appointment price,
duration, start or end snapshots.

### Resource Ownership Protection

Customer appointment queries and mutations are restricted
to records owned by the authenticated customer.

Administrators may access appointments across all customer
accounts through administrative endpoints.

Ownership restrictions are applied directly to database
queries and mutation statements.

Requests for appointments belonging to another customer
return HTTP 404 with the APPOINTMENT_NOT_FOUND error code.
Nonexistent appointments return the same response.

This prevents unauthorized disclosure of appointment existence.

#### Defense in Depth

Appointment authorization is enforced through three
complementary mechanisms:

- Authentication middleware validates the current account.
- Role authorization middleware protects HTTP endpoints.
- Appointment service methods enforce role and ownership restrictions.

The appointment service explicitly recognizes CUSTOMER and
ADMIN roles. Unknown roles are denied by default.

#### Transactional Account Authorization

Appointment creation and status mutations revalidate the
authenticated account inside the database transaction.

Inactive and nonexistent accounts are rejected with HTTP 401.
Requests with stale account roles are rejected with HTTP 403.

Account authorization uses a shared database row lock to
prevent concurrent account modifications during appointment
mutations. The scheduling advisory lock is acquired before
the account row lock.

#### Ownership and Filtering

Appointment ownership restrictions are preserved when combining
status filters, date filters, and pagination.

Customer-controlled query parameters cannot override the
authenticated customer scope. Pagination totals include only
records accessible to the authenticated account.

#### Trust Boundary

The authenticated actor is supplied by the authentication
middleware and is not accepted from client-controlled request
properties.

Read operations rely on the authenticated actor established
for the current request. Write operations additionally
revalidate account permissions within the database transaction.

Administrative catalog and schedule configuration services
continue to rely on authorization at their HTTP routes.
Database-level row security is not currently implemented.

### Appointment Management Errors

| HTTP Status | Error Code                            | Description                                     |
| ----------- | ------------------------------------- | ----------------------------------------------- |
| 400         | VALIDATION_ERROR                      | Invalid request parameters or body              |
| 401         | UNAUTHORIZED                          | Authentication required                         |
| 403         | FORBIDDEN                             | Insufficient permissions                        |
| 403         | INVALID_CSRF_TOKEN                    | Invalid or missing CSRF token                   |
| 404         | APPOINTMENT_NOT_FOUND                 | Appointment does not exist or is not accessible |
| 409         | INVALID_APPOINTMENT_STATUS_TRANSITION | Requested lifecycle transition is not allowed   |
| 409         | APPOINTMENT_CANCELLATION_NOT_ALLOWED  | Customer cancellation is no longer permitted    |
| 409         | APPOINTMENT_ALREADY_ENDED             | An ended appointment cannot be confirmed        |
| 409         | APPOINTMENT_NOT_ENDED                 | Appointment cannot yet be completed             |

#### Field-Level Validation Codes

| Field  | Error Code                 |
| ------ | -------------------------- |
| id     | INVALID_UUID               |
| date   | INVALID_DATE               |
| status | INVALID_APPOINTMENT_STATUS |
| page   | INVALID_POSITIVE_INTEGER   |
| page   | INVALID_PAGE               |
| limit  | INVALID_POSITIVE_INTEGER   |
| limit  | INVALID_LIMIT              |

Generic validation codes may also be returned
for invalid types, unknown properties, or
unsupported numeric values.

### Current Limitations

Appointment management does not currently support:

- Appointment rescheduling.
- Administrator-created appointments.
- Cancellation reasons.
- Appointment status change history.
- Automated appointment reminders.
- Physical appointment deletion.

Cancelled appointments remain accessible
as historical records.


## Scheduling evolution — operational calendar and booking policy

### GET /api/availability/dates

Authenticated CUSTOMER or ADMIN. Required `serviceId` UUID, `from` and `to` clinic-local YYYY-MM-DD, inclusive. Maximum 61 dates, within today through today + 60 days. Returns 200 `{ serviceId, from, to, timezone, availableDates: string[] }`. `availableDates` contains only dates with at least one bookable slot for the service. One repeatable-read snapshot loads the service, active weekly hours, overlapping active blocks and active appointments; the same slot calculation as the single-day endpoint is used, stopping at the first available slot. Empty results are successful; HTTP errors do not mean unavailability. Sunday is closed for new bookings regardless of registered hours. The single-day endpoint and transactional booking validation enforce the same closure. Existing reservations are not cancelled or modified.

### GET /api/admin/appointments/calendar

ADMIN only. Required `from` and `to`, inclusive clinic-local YYYY-MM-DD, maximum 366 days; no booking horizon restriction. Returns 200 `{ from, to, timezone, days: [{ date, count }] }`. Counts include every appointment status, grouped by local start date; dates with no records are omitted. No personal information, search or status filter is included. Calendar markers do not guarantee that a date is bookable. Both summary endpoints use Cache-Control: no-store.

### Future booking cap

A customer may hold at most two future PENDING/CONFIRMED appointments, regardless of service. Future means `starts_at > now`; ended/in-progress, CANCELLED and COMPLETED appointments do not count. The cap is checked inside the existing READ COMMITTED booking transaction after acquiring the shared scheduling advisory lock, before insertion. A rejected otherwise available reservation returns HTTP 409 `APPOINTMENT_LIMIT_REACHED`. Cancellation releases capacity. Existing appointments over the cap remain intact; no migration or data rewrite is required. POST still recomputes actual slot availability under the lock, and simultaneous writes cannot bypass the cap.

## M8 — Integration cache policy

All `/api` responses, including public catalogue, health/readiness, administrative
reads and errors, carry `Cache-Control: no-store`. Dynamic service availability
and session-dependent data must not be served from an intermediary cache.
This does not disable caching of versioned Angular static assets. Existing API
paths, response bodies, authentication and authorization are unchanged.
