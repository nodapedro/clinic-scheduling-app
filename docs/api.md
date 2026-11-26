# API Documentation

## Overview

The Clinic Scheduling App provides a REST API
for customer authentication, session management,
and clinic scheduling operations.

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

All non-safe HTTP requests require a valid CSRF token.

The token must be provided through the following header:

    X-CSRF-Token: <token>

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

| Role | Description |
| --- | --- |
| CUSTOMER | Registered clinic customer |
| ADMIN | Clinic administrator |

Public registration always creates a CUSTOMER account.

Administrator accounts are created through the
restricted command-line interface.

## Endpoints

| Method | Path | Authentication | CSRF |
| --- | --- | --- | --- |
| GET | /api/health | No | No |
| GET | /api/ready | No | No |
| GET | /api/security/csrf-token | No | No |
| POST | /api/auth/register | No | Yes |
| POST | /api/auth/login | No | Yes |
| GET | /api/auth/me | Yes | No |
| POST | /api/auth/logout | Yes | Yes |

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
- X-CSRF-Token: <csrf-token>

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
- X-CSRF-Token: <csrf-token>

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

- X-CSRF-Token: <csrf-token>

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

| HTTP Status | Error Code |
| --- | --- |
| 400 | VALIDATION_ERROR |
| 400 | INVALID_JSON |
| 400 | INVALID_REQUEST |
| 401 | INVALID_CREDENTIALS |
| 401 | UNAUTHORIZED |
| 401 | SESSION_EXPIRED |
| 403 | FORBIDDEN |
| 403 | INVALID_CSRF_TOKEN |
| 404 | ROUTE_NOT_FOUND |
| 409 | EMAIL_ALREADY_EXISTS |
| 409 | DUPLICATE_RESOURCE |
| 413 | PAYLOAD_TOO_LARGE |
| 415 | UNSUPPORTED_ENCODING |
| 429 | RATE_LIMIT_EXCEEDED |
| 429 | AUTH_RATE_LIMIT_EXCEEDED |
| 429 | CSRF_RATE_LIMIT_EXCEEDED |
| 500 | INTERNAL_SERVER_ERROR |

## Rate Limiting

| Scope | Limit | Window |
| --- | --- | --- |
| General API | 300 requests per IP | 15 minutes |
| Registration and login combined | 10 requests per IP | 15 minutes |
| Security endpoints | 30 requests per IP | 15 minutes |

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