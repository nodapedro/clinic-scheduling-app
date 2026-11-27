# Technical Documentation

## Architecture

The application follows a modular monolithic architecture
with separate Angular frontend and Express backend.

## Technology Stack

- Angular + TypeScript + SCSS
- Node.js + Express + TypeScript
- PostgreSQL
- TypeORM
- Server-side sessions
- Argon2id

## Access Control

- Visitors can view services and prices.
- Customers must register and authenticate before accessing availability or booking.
- Customers can only access their own appointments.
- Administrators can manage all appointments and services.

## Architecture Decisions

- Frontend and backend are maintained in separate directories.
- The backend exposes a REST API.
- PostgreSQL is the primary data store.
- Authentication uses server-side sessions.
- Third-party API requests are not allowed.

## API Reference

See the [API Documentation](./api.md) for information
about endpoints, authentication, authorization,
request validation, and error responses.

## Production Deployment

See [Deployment and handover](deployment.md) for the Docker-based same-origin deployment, Railway database provisioning, production checks and GitHub Pages.
