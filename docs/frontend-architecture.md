# Frontend Architecture

The application uses Angular standalone components, TypeScript, SCSS and the Angular Router. The existing Angular CLI configuration, dependency lockfile and `/api/**` development proxy are preserved.

## Organization

- `src/app/features/`: feature-specific pages and components. Home and not-found are the initial routes.
- `src/app/core/`: application-wide authentication, HTTP and guards, introduced when needed.
- `src/app/shared/`: reusable UI primitives and utilities, introduced when needed.
- `src/app/layouts/`: public, customer and administrative layouts, introduced in M5.4.
- `src/styles/`: design tokens and global styles, introduced in M5.2.
- `public/assets/`: local fonts, icons and images, introduced when used.

Feature routes use lazy-loaded standalone components. The wildcard route must remain last. The root component only hosts the router outlet. The home and not-found pages are intentionally temporary, not final Figma implementations.

## Conventions

Use English identifiers and technical documentation, Brazilian Portuguese UI, mobile-first CSS, and the normalized design system in `design-system.md`. Use the existing session-cookie and CSRF API contract; do not add token storage in the browser. Configure HTTP and authentication in their respective milestones. Browser locale is pt-BR; clinic timezone and BRL formatting will be explicit in relevant feature code.

## Local validation

From `frontend/`, run `npm ci` if dependencies are not installed, `npm run build`, `npm test -- --watch=false`, then `npm start`. Verify `/` and an unknown route, and check the browser console. The development API proxy remains configured for localhost:3000. No backend changes are required for this milestone.
