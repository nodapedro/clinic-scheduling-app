# Clinic Scheduling App

Web-based appointment scheduling system for a podiatry clinic.

## Project Overview

The system allows customers to create accounts, authenticate,
check appointment availability, and schedule appointments.

The clinic administrator manages appointments, services,
and business availability through a protected dashboard.

## Tech Stack

### Frontend
- Angular
- TypeScript
- SCSS

### Backend
- Node.js
- Express
- TypeScript

### Database
- PostgreSQL
- TypeORM

### Security
- Server-side sessions
- Argon2id password hashing
- CSRF protection
- Rate limiting
- Helmet

## Repository Structure

- `frontend/` - Angular application
- `backend/` - Express API
- `docs/` - Technical documentation

## Prerequisites

- Node.js 24+
- npm
- Git
- PostgreSQL

## Running Locally

### Backend

    cd backend
    npm ci
    # Configure .env from .env.example and create the development database first.
    npm run migration:run
    npm run dev

API: http://localhost:3000

### Frontend

    cd frontend
    npm ci
    npm start

Frontend: http://localhost:4200

## Access Policy

- Visitors can view services, descriptions, and prices.
- Customers must register and authenticate before accessing availability or booking.
- Customers can only access their own appointments.
- Administrators can manage appointments, services, and availability.

## Project Constraints

- No requests to third-party APIs.
- Frontend communicates with the project's own backend.
- Secrets and environment files must never be committed.
- Keep the architecture modular without unnecessary complexity.

## Development Status

The customer booking flow and administrative dashboard are implemented (M1–M7).
M8 consolidates the existing API integration and provides a real HTTP smoke check.
Local integration acceptance, final quality assurance and production deployment remain pending.

See [M8 integration verification](docs/testing.md#m8--real-http-integration-smoke-check)
and [API reference](docs/api.md).
