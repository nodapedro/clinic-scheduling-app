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

- Node.js 24 LTS (24.15+ within the 24.x release line)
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

M1–M8 implementation is complete. The M9 local build and automated verification results are approved: 169 frontend tests, 189 backend checks and 27 real HTTP integration checks. Full browser E2E testing and formal usability acceptance are not claimed.

M10 includes the production Docker image, migration pre-deploy command, same-origin hosting, production smoke checks and an academic GitHub Pages portfolio. Actual deployment and production acceptance require the hosting configuration and checks described below.

## Production and Portfolio

Follow the [deployment and handover guide](docs/deployment.md) for Railway, database initialization, HTTPS smoke checks, and GitHub Pages publication. The portfolio lives in `portfolio/`; public URLs are configured in `portfolio/config.js` after deployment.

See also [Testing](docs/testing.md) and [API reference](docs/api.md).
