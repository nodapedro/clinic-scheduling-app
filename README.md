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
    npm install
    npm run dev

API: http://localhost:3000

### Frontend

    cd frontend
    npm install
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

Project setup and application foundations are being established.
