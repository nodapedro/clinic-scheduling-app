# Clinic Scheduling App — Frontend Design System & Implementation Guidelines

> Status: approved frontend direction; M5.1 committed, M5.2 implementation prepared for local validation. This document distinguishes observed Figma properties from agreed normalization and proposed implementation details. It is a portable project reference, not evidence that frontend features have already been implemented.

## 1. Purpose and source of truth

The application is a web scheduling system for a single-practitioner podiatry clinic. The frontend must support public visitors, authenticated customers and administrators. The original prototype was designed mobile-first by the project author. Not all screens were prototyped; missing screens must be derived from the same design language and existing backend contracts.

- Figma file: [Projeto de Extensão](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/Projeto-de-Extens%C3%A3o?node-id=0-1)
- File key: `TfBGvtRX8HEDpZe8M2rRSa`
- Page: `0:1` (Page 1)
- Source inspection: Figma integration, November 2026. Individual frame metadata and design context were retrieved successfully; the page-level design-context request did not succeed, but page metadata did.
- The Figma file has not been modified.
- The approved approach is to preserve the prototype's identity and interaction intent, not reproduce every inconsistent measurement pixel for pixel.
- When the design changes, update this document and the implementation tokens together. Do not silently treat an approximation as an original Figma value.

## 2. Visual identity

- Warm, soft pink and coral palette, neutral dark text.
- Solid surfaces, rounded rectangular panels, modular card-based layouts.
- Minimalist visual treatment: no decorative gradients, excessive shadows, unnecessary icons or visual clutter.
- Inter typography, with expressive weight/italic combinations primarily in institutional content.
- Clear hierarchy, readable forms, consistent spacing, restrained component variants.
- One responsive application; no separate mobile and desktop component trees solely for different screen sizes.

## 3. Original Figma color palette

The `Colorset` frame (`55:1182`) contains twelve individual 50 × 50 px swatches, each with a 15 px radius. The names below are descriptive labels assigned for implementation, not original named Figma variables.

| Color | Hex | Figma node | Observed or intended role |
|---|---|---|---|
| Black | `#000000` | `55:1166` | Primary text |
| Charcoal | `#323232` | `55:1167` | Dark neutral / secondary text |
| Background | `#F9F1F0` | `55:1168` | Page, input and inner card backgrounds |
| Neutral gray | `#ACACAC` | `55:1169` | Muted and unavailable elements |
| Pink surface | `#FADCD9` | `55:1170` | Panels, cards, headers |
| Primary coral | `#F8AFA6` | `55:1171` | Primary actions and CTA cards |
| Accent coral | `#FF7666` | `55:1172` | Calendar labels and accents |
| Selection pink | `#EAA8A8` | `55:1173` | Time-slot border and selected state |
| Muted pink | `#DAADA8` | `55:1174` | Reserve palette color |
| Light coral | `#FFA79C` | `55:1175` | Reserve palette color |
| Error | `#FF0000` | `55:1176` | Error indicator |
| Success | `#0AC067` | `55:1177` | Success indicator |

Additional observed color: `#D9D9D9`, used for the professional photo placeholder, not part of the twelve-color swatch set.

### 3.1 Approved semantic normalization

Use CSS custom properties rather than repeating hex values in component SCSS. The following token names are the proposed canonical implementation names; the visual values are approved unless contrast or usability testing requires a documented adjustment.

```scss
:root {
  --color-background: #f9f1f0;
  --color-surface: #fadcd9;
  --color-primary: #f8afa6;
  --color-accent: #ff7666;
  --color-text: #000000;
  --color-text-secondary: #323232;
  --color-muted: #acacac;
  --color-selection: #eaa8a8;
  --color-border: #eaa8a8;
  --color-success: #0ac067;
  --color-error: #ff0000;
}
```

Keep `#FFA79C` and `#DAADA8` in the reference palette, but do not introduce component variants solely to use them. Bright success/error colors and muted gray are visual indicators, not automatically suitable text colors. Accent and pastel colors must not be relied upon for essential text, focus or control boundaries without checking contrast. Use dark semantic foregrounds when necessary.

### 3.2 Proposed accessible status colors

These combinations were approved as a normalization direction, not extracted from Figma. Validate contrast in the rendered application.

| Backend status | UI label | Foreground | Background |
|---|---|---|---|
| `PENDING` | Pendente | `#946200` | `#FFF2D6` |
| `CONFIRMED` | Confirmado | `#197647` | `#E1F4E9` |
| `COMPLETED` | Concluído | `#1F5E91` | `#E3EFFA` |
| `CANCELLED` | Cancelado | `#B42318` | `#FDE5E5` |

Danger action foreground/border: `#B42318`. Example disabled button background: `#E5DFDE`; example disabled foreground: `#757575`. These are added implementation colors, not original palette swatches. Disabled controls must also be semantically disabled. Do not communicate appointment status by color alone; show a text label, optionally with an indicator or icon.

## 4. Typography

### 4.1 Observed Figma typography

Font family: **Inter**. Observed styles include Extra Light Italic (200), Light (300), Light Italic (300), Regular (400), Italic (400), Medium (500), Medium Italic (500), Semi Bold (600), Semi Bold Italic (600), Bold (700), Extra Bold (800) and Extra Bold Italic (800). Figma design context often returned `normal` line height; exact numeric line heights were not established across the file.

| Element | Observed size and style |
|---|---|
| Mobile hero | 36 px; Bold + Extra Light Italic |
| Public mobile logo | 32 px Bold |
| Mobile section titles (Sobre, Procedimentos) | 32 px Medium |
| Mobile booking CTA | 24 px Medium |
| Desktop booking CTA | 40 px Medium |
| Mobile institutional body | 20 px Light |
| Mobile procedure names and prices | 20 px Light Italic |
| Mobile contact / CTA supporting copy | 14 px Extra Light Italic |
| Desktop contact copy | 16 px Extra Light Italic |
| Authenticated header logo placeholder | 20 px Light Italic |
| Auth input label | 12 px Light Italic |
| Auth input value | 16 px Regular Italic |
| Auth button | 20 px Light Italic |
| Appointment card title | 16 px Semi Bold |
| Appointment card date/time | 14 px Regular Italic |
| Appointment card price | 16 px Medium Italic |
| Time-slot label | 16 px Regular Italic |
| Selected time slot | 16 px Extra Bold Italic |
| Time-slot section title | 16 px Medium Italic |
| Calendar weekday | 14 px Semi Bold Italic |
| Calendar day | 16 px Bold |
| Snackbar message | 16 px Light Italic |

### 4.2 Approved normalized typography

| Role | Size | Weight | Proposed line height |
|---|---:|---:|---:|
| Display / institutional hero | 36 px (2.25rem) | 400 | 1.2 |
| Heading 1 | 28 px (1.75rem) | 500 | 1.25 |
| Heading 2 | 24 px (1.5rem) | 500 | 1.3 |
| Heading 3 | 20 px (1.25rem) | 500 | 1.35 |
| Body / controls | 16 px (1rem) | 400 | 1.5 |
| Small / metadata | 14 px (0.875rem) | 400 | 1.5 |
| Caption | 12 px (0.75rem) | 500 | 1.5 |

The sizes and weights above were agreed in the normalization discussion; line heights are implementation defaults proposed here and must be checked visually. Use rem-based typography, a normal-weight functional interface, medium-weight labels and buttons, medium headings and expressive institutional typography (Thin 100, Light 300, Medium 500, Bold 700 and italic selectively). Reserve italics principally for promotional content, especially the hero phrase. Do not use light italic text as the default for fields, buttons, dates or prices.

Host Inter locally (normal and italic, with needed weight coverage). Obtain font files and their license from an authorized distribution during implementation. No external font CDN or runtime network dependency. Use an appropriate system sans-serif fallback. M5.2 uses the Fontsource Inter variable npm package; Angular bundles its font assets locally at build time. Install the package before building.

## 5. Spacing, shape and sizing

### 5.1 Normalized spacing scale

Base unit: 4 px. Approved values: 4, 8, 12, 16, 24, 32, 40, 48, 64 px. Suggested token names use the number of base units (`--space-1`, `--space-2`, `--space-3`, `--space-4`, `--space-6`, `--space-8`, `--space-10`, `--space-12`, `--space-16`). Do not add arbitrary values to match accidental offsets in the prototype.

| Context | Default |
|---|---:|
| Icon-to-text gap | 8 px |
| Related form content | 8–12 px |
| Between fields | 16 px |
| Mobile outer padding | 16 px |
| Between Bento cards or shell surfaces | 16 px mobile; 24 px tablet/desktop |
| Layout panel padding | 24 px at all widths |
| Bento section separation | 16 px mobile; 24 px tablet/desktop |
| Desktop padding | 24–48 px |

### 5.2 Radius

| Token | Value | Usage |
|---|---:|---|
| `--radius-sm` | 10 px | Time slots and compact elements |
| `--radius-md` | 15 px | Inputs and buttons |
| `--radius-lg` | 20 px | Cards, panels and header surfaces |
| `--radius-full` | 9999px (implementation convention) | Pills and circular indicators |

The 10, 15 and 20 px values were observed in Figma and retained. Prefer no shadow by default. Outlined appointment cards originally use a 2 px primary coral border; time slots use a 1 px selection-pink border. Other borders should be chosen for functional distinction and accessibility rather than decoration.

### 5.3 Original frame and component geometry

| Item | Observed Figma dimensions |
|---|---|
| Mobile landing frame (`7:62`) | 402 × 2287 px |
| Desktop landing frame (`1:2`) | 1440 × 1731 px |
| Mobile outer margin / panel width | 16 px / 370 px |
| Mobile public header | 370 × 90 px |
| Mobile hero | 370 × 292 px |
| Mobile top booking CTA | 370 × 93 px |
| Mobile about panel | 370 × 544 px |
| Mobile photo placeholder | 370 × 453 px |
| Mobile procedure panel | 370 × 466 px |
| Authenticated header | 370 × 60 px |
| Authenticated header tiles | 60 × 60 px; logo tile 160 × 60 px; gap 10 px |
| Auth input/button | 349 × 52 px |
| Appointment card | 306 × 100 px; horizontal inner padding 20 px |
| Calendar | 370 × 378 px; inner panel 338 × 296 px |
| Selected calendar day | 45 × 45 px |
| Time-slot section | 338 × 227 px |
| Time-slot button | 80 × 40 px; three columns |
| Success snackbar | 267 × 47 px |
| Error snackbar | 345 × 47 px |
| Desktop public header | 1392 × 90 px |
| Desktop landing main/side panels | 883 px / 480 px wide |
| Desktop landing panel gap | 24 px |

These are reference dimensions, not fixed CSS requirements. The prototype has inconsistent offsets and fixed-height text containers; the implementation must use content-driven sizing and wrapping.

### 5.4 Approved normalized control dimensions

- Compact buttons: minimum height 44 px.
- Standard buttons and inputs: minimum height 52 px.
- Icon buttons: minimum interactive area 44 × 44 px.
- All application headers: 60 px minimum height, including public desktop and mobile. The original 90 px public reference is historical.
- Icon sizes: 16, 24 and 32 px as default tiers; other sizes only when justified by the design.
- Time-slot buttons: normalize the original 40 px height to a 44 px minimum interactive target where practical.
- Cards and panels must grow with content; do not clip long service names, validation errors or translated text.

## 6. Responsive behavior

Use mobile-first CSS, with only two initial breakpoint thresholds (three layout categories).

| Category | Width | Layout |
|---|---|---|
| Mobile | Below 768 px | Single column by default; 16 px outer padding |
| Tablet | From 768 px | Introduce columns where content benefits |
| Desktop | From 1024 px | Full navigation and multi-column layouts as appropriate |

Reference mobile width: 402 px. Reference desktop width: 1440 px. Neither is a fixed viewport requirement. Use CSS Grid and Flexbox; use media queries for structural changes, not device-specific hacks. The approved shell is fluid up to 120rem (1920 px at the default root size), including outer gutters. The original 1440 px frame remains a composition reference, not a maximum viewport or a scaling baseline. Auth forms, dialogs and long text keep their own readable width constraints.

Verify narrow mobile widths (e.g. 320/360 px), reference 402 px, tablet 768 px, desktop 1024/1280/1440/1920 px and a wider viewport such as 2560 px. Avoid horizontal overflow, inaccessible controls, fixed-height clipping, and visual ordering that conflicts with keyboard or reading order.

### Landing page layout

Mobile reference sequence: public header, hero, booking CTA, about, professional photo, procedures, booking CTA, contact. Desktop reference: horizontal public header, large hero beside CTA/contact column, photo beside about panel, procedures beside lower CTA/contact column. Use responsive layout of the same content and components; do not create two separate pages. The logo, professional photo and contact details in the prototype include placeholders and must be replaced only with confirmed clinic assets/information.

## 7. Iconography and assets

The Figma `Icon set` (`55:1036`) includes vector instances with Material Design-like names. Exact icon library variant/version was not independently established. Prefer exporting the original SVG assets for visible icons, retaining their geometry and visual weight; avoid mixing unrelated icon styles.

Observed names: `menu`, `reorder`, `arrow_back_ios`, `chevron_left`, `navigate_next`, `person`, `notifications`, `calendar_today`, `date_range`, `event`, `email`, `phone_android`, `medical_services`, `location_pin`, `edit`, `content_copy`, `delete_outline`, `access_alarm`, `access_time`, `watch_later`, `check_circle`, `cancel`, `circle`, `open_in_new`, and social/brand icons for Google, Instagram, Apple and contact channels.

| Context | Original icon size |
|---|---:|
| Card metadata | 16 px |
| Compact edit action | 18 px |
| Snackbar feedback | 22 px |
| Authenticated navigation | 24 px |
| Profile/contact | 26 px |
| Public mobile navigation / icon set | 32 px |
| Desktop CTA | 40 px |
| Empty state | 100 px |

Normalize routine icon sizes to 16/24/32 px; preserve other sizes when materially important. Icon size and interactive hit area are separate. Decorative icons should be hidden from assistive technology; icon-only buttons require accessible names. Do not render social login, notifications or editing controls for unsupported functionality.

Store assets locally under `frontend/public/assets/{fonts,icons,images}/` (subject to confirmation of Angular asset configuration). Figma asset URLs are temporary download sources, not runtime dependencies. At implementation time, retrieve assets from the relevant Figma frame, save locally, verify non-empty files and correct rendered geometry, and respect asset licensing. No assets or fonts were downloaded as part of this document.

## 8. Component design

Keep components small, accessible and composable. Use native HTML controls wherever practical. Shared primitives must not know about scheduling business rules. Feature components can compose primitives and own domain-specific behavior. Do not introduce a new component or variant for every Figma inconsistency.

### 8.1 Shared primitives

| Component / pattern | Responsibilities |
|---|---|
| Button | Primary, secondary, danger; default/compact sizes; disabled and loading states; native button semantics |
| Icon button | Compact actions, accessible label, 44 px minimum target |
| Form field | Label, control, helper text, validation message; native input/select/textarea integration |
| Card | Surface, outlined and action visual treatments |
| Status badge | Text and optional indicator; semantic color combinations |
| Dialog | Confirmation of consequential actions; keyboard and focus management |
| Tabs | View switching or filtering; correct keyboard semantics for actual tabs |
| Toast / snackbar | Non-blocking success/error feedback, accessible announcement |
| Empty state | Clear explanation and optional relevant action |
| Loading indicator | Visible asynchronous feedback without unexpected layout shift |

Prefer a directive or shared CSS for a simple native button or surface when a wrapper component would add unnecessary complexity. Do not implement unused primitives prematurely.

### 8.2 Button details

- Primary: coral `#F8AFA6`, dark text, 15 px radius, 52 px minimum height.
- Secondary: background `#F9F1F0`, border `#EAA8A8`, dark text.
- Danger: dark red `#B42318` foreground and border; explicit destructive action label.
- Disabled example: `#E5DFDE` background and `#757575` foreground; native disabled behavior.
- Functional labels use medium weight, normally upright, and wrap when needed.
- Loading state prevents duplicate submissions and preserves the accessible action description.
- Hover, active and focus-visible treatments must be specified in M5.2/M5.3; they were not fully defined in the prototype.

### 8.3 Form field details

- Visible label above field (normalization of the original small overlapping/floating labels).
- 16 px input text, 14 px medium label as proposed practical default; 52 px minimum control height, 15 px radius, background `#F9F1F0`.
- Helper and error messages below the field; use meaningful messages in PT-BR.
- Use native labels and unique IDs; associate help/error messages with controls, and expose invalid state.
- Reactive Forms, not bespoke form-state implementations. Avoid unnecessary custom ControlValueAccessor wrappers unless justified.
- Password reveal can be implemented as an accessible local control; do not add password recovery without backend support.
- Match backend validation rather than inventing frontend-only rules; server validation remains authoritative.

### 8.4 Card details

- Surface: `#FADCD9`, 20 px radius, 24 px default padding; page sections and panels.
- Outlined: `#F9F1F0`, 2 px `#F8AFA6` reference border, 20 px radius; appointments/services.
- Action: `#F8AFA6`, 20 px radius; CTA cards with clear action semantics.
- Do not make every card clickable; use appropriate links or buttons when an action is intended.
- Use fluid width and content-driven height.

### 8.5 Domain components

| Component | Feature ownership | Requirements |
|---|---|---|
| Calendar | Booking | Month navigation, date selection, disabled dates, localized weekdays, keyboard accessibility |
| TimeSlotPicker | Booking | Available times from backend, responsive grid, clear selected state, empty/loading/error states |
| AppointmentCard | Appointments | Service, date/time, price snapshot, status; actions allowed by role and lifecycle |
| ServiceCard | Catalog | Service name, description, duration, price, booking entry point |
| Administrative agenda | Admin | Day/date selection, status filters, customer/service details and valid administrative actions |

Calendar and appointment components do not need to be fully implemented during M5. Build them when their feature milestones require them. The calendar must not infer actual bookability from the prototype's static date grid. Use API availability for slots; backend rules are authoritative.

## 9. Screen inventory and functional alignment

### 9.1 Existing prototype references

- Public landing page, mobile and desktop.
- Login and registration, including alternative mockups with social login.
- Administrative appointment list with upcoming/completed/cancelled views.
- Booking date/time selection, review, success state.
- Customer appointments list, next appointment, historical tabs and empty state.
- Customer appointment detail/edit concept.
- Standalone palette, icon set, calendar, time-slot selector and snackbar references.

### 9.2 Missing or incomplete screens

Derive from existing primitives: service selection/catalog detail if necessary, customer cancellation confirmation, administrative appointment detail, service list/create/edit, business hours list/create/edit, blocked periods list/create/edit. Profile screen was prototyped only conceptually/partially and is not necessary as a full editable page for MVP; show available account identity where useful. Desktop customer and admin layouts must be adapted from mobile patterns rather than invented as unrelated design systems.

### 9.3 Scope reconciliation

| Prototype element | MVP decision |
|---|---|
| Google/Instagram/Apple login | Omit; email/password session auth only |
| CPF and date of birth | Omit; not required by backend |
| Password recovery | Defer |
| Notification center | Defer; no nonfunctional bell control |
| Edit/reschedule existing appointment | No atomic rescheduling endpoint; offer cancellation and separate new booking only, without guaranteeing the new slot |
| Profile editing | Defer; no matching backend endpoint |
| Contact information/address | Static, confirmed clinic data; prototype placeholders are not production data |
| Service prices/durations in mockups | Render actual backend catalog values, not hardcoded examples |
| Physical deletion | Not supported for appointments; use cancellation |

The design must not promise unsupported capabilities. Registration uses name, email, phone and password; confirmation of password is a frontend-only field if included. Current backend registration requires a password of at least 15 characters (maximum 128). Verify actual schemas/API documentation before wiring forms.

## 10. Angular architecture and conventions

Agreed stack: Angular standalone components, TypeScript, SCSS and CSS custom properties, Angular Router, HttpClient, Angular Signals for session state, RxJS for asynchronous HTTP workflows, Reactive Forms. Use PT-BR UI and English technical naming, code, comments and technical documentation. Dates/time presented in `America/Sao_Paulo`; locale `pt-BR`; currency `BRL`. Do not introduce NgRx, Tailwind, Bootstrap or Angular Material without a concrete requirement.

Planned feature-based structure (create folders only as needed):

```text
frontend/
├── public/
│   └── assets/
│       ├── fonts/
│       ├── icons/
│       └── images/
└── src/
    ├── app/
    │   ├── core/
    │   │   ├── auth/
    │   │   ├── config/
    │   │   ├── guards/
    │   │   └── http/
    │   ├── shared/
    │   │   ├── components/
    │   │   ├── pipes/
    │   │   └── utils/
    │   ├── layouts/
    │   │   ├── public-layout/
    │   │   ├── customer-layout/
    │   │   └── admin-layout/
    │   ├── features/
    │   │   ├── home/
    │   │   ├── auth/
    │   │   ├── catalog/
    │   │   ├── booking/
    │   │   ├── appointments/
    │   │   └── admin/
    │   ├── app.ts
    │   ├── app.html
    │   ├── app.scss
    │   ├── app.config.ts
    │   └── app.routes.ts
    ├── styles/
    │   ├── _tokens.scss
    │   ├── _reset.scss
    │   ├── _typography.scss
    │   └── _utilities.scss
    ├── styles.scss
    ├── index.html
    ├── main.ts
    └── proxy.conf.json
```

Use kebab-case filenames, PascalCase classes/enums/types, camelCase identifiers. Preserve project-native Angular configuration and naming conventions after inspecting the actual files. Feature-specific types/services belong near the feature; `core` is for application-wide concerns; `shared` is for truly reusable UI and utilities; `layouts` for shells and navigation. Avoid redundant service/repository abstractions and empty directories or placeholder modules.

### API and session integration constraints

- Same-origin REST/JSON under `/api`; development Angular proxy targets Express on localhost:3000, Angular dev server historically on 4200. Preserve actual current configuration.
- Backend session cookies are HttpOnly; do not replace with JWT/localStorage authentication. Frontend maintains current user/session state, not a second authentication authority.
- CSRF token from backend security endpoint and login response; send `X-CSRF-Token` for protected mutations as required by existing API. Confirm exact endpoint names and response contracts from `docs/api.md` before coding.
- Authorization guards improve navigation but do not replace backend authorization.
- Backend error codes are in English; map to clear PT-BR messages. Do not expose raw internal errors.
- Use real API data and status values; format timestamps in the clinic timezone, not implicitly in the browser timezone.
- Preserve price snapshots and duration snapshots in historical appointment display. Pending/confirmed appointments occupy availability; cancelled/completed do not. Initial booking status is PENDING.
- Do not use external runtime APIs, font CDNs or remote icon assets for this college project. The application's own backend is the intended API.

## 11. Accessibility and quality requirements

These are implementation guidance, not claims that the prototype already complies.

- Target WCAG AA contrast: normal text at least 4.5:1, large text at least 3:1; relevant non-text control indicators at least 3:1. Check actual adjacent colors. Pastel border and gray text may need stronger semantic variants.
- Visible focus indicators, keyboard navigation, semantic headings/landmarks, properly labelled form controls and buttons.
- Statuses and validation errors must be understandable without color alone.
- Minimum 44 px interactive targets as a project usability convention, even when icons are smaller.
- Avoid focus loss during loading, dialog dismissal, tab changes or validation errors; announce meaningful asynchronous feedback.
- Support text enlargement, long names and localized strings, and narrow screens without horizontal scrolling.
- Include loading, empty, error, disabled, selected and success states where relevant; use backend-driven states rather than mock-only conditions.
- Respect reduced-motion preferences if transitions are introduced; avoid ornamental animation.
- Verify visual consistency using Figma reference frames and real browser rendering, with documented deviations for normalization/accessibility.

## 12. Figma node reference index

All links refer to the original file. Node IDs can be passed to the Figma integration for fresh design context and asset retrieval. The list is representative, not an exhaustive inventory.

| Reference | Node ID | Link |
|---|---|---|
| Page 1 | `0:1` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=0-1) |
| Desktop landing | `1:2` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=1-2) |
| Mobile landing | `7:62` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=7-62) |
| Colorset | `55:1182` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=55-1182) |
| Icon set | `55:1036` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=55-1036) |
| Calendar | `54:943` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=54-943) |
| Time-slot picker | `54:999` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=54-999) |
| Email input | `26:59` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=26-59) |
| Login button | `26:51` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=26-51) |
| Appointment card | `51:390` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=51-390) |
| Authenticated header | `51:646` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=51-646) |
| Customer appointments (completed history) | `51:174` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=51-174) |
| Customer appointments (cancelled history) | `51:355` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=51-355) |
| Customer appointments (empty state) | `51:584` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=51-584) |
| Success snackbar | `50:161` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=50-161) |
| Error snackbar | `50:164` | [Open](https://www.figma.com/design/TfBGvtRX8HEDpZe8M2rRSa/?node-id=50-164) |

## 13. M5 roadmap and delivery workflow

| Milestone | Deliverable |
|---|---|
| M5.1 Frontend Architecture & Folder Structure | Inspect current Angular configuration, remove starter demo, set up root/routing/locale, preserve proxy and validate build |
| M5.2 Design System & Global Styles | Tokens, local Inter font, reset, typography, responsive conventions, accessibility states |
| M5.3 Reusable UI Components | Small set of shared primitives and meaningful variants; local icons as needed |
| M5.4 Application Layout & Navigation | Public/customer/admin responsive shells and navigation |
| M5.5 API Client & Error Handling | HttpClient configuration, CSRF, error mapping and API conventions |
| M5.6 Session & Authentication State | Current account and session lifecycle, login/logout integration foundation |
| M5.7 Route Guards & Access Control | Session-aware navigation and role protection |
| M5.8 Frontend Foundation Validation | Build, automated checks and visual/responsive validation |

Later milestones: M6 Customer Booking Flow; M7 Admin Dashboard; M8 Frontend-Backend Integration; M9 Testing & Quality Assurance; M10 Production Deployment & Handover.

Workflow: implement incrementally, provide complete replacement/new files with exact paths (ZIP for multiple files when practical), explain important decisions briefly, run build/tests locally, verify results and commit only after user confirmation. Avoid long sequences of manual insertions. Do not claim code was executed, files were created or milestones completed without actual evidence.

## 14. Current status and open items

- Backend M1–M4 functionality has been implemented; M4.8 regression was reported as 182 passing verification groups, with a dedicated test database. Confirm M4.8 commit if not yet recorded in the conversation.
- M5 design direction and normalization approved; no M5 implementation has been validated yet.
- The next input is the current frontend source/configuration. From the repository root, `git archive --format=zip --output=frontend-current.zip HEAD frontend` exports tracked frontend files at HEAD. Uncommitted changes are not included; disclose them if present.
- Inspect actual `package.json`, `angular.json`, TypeScript configuration, root component, routes, global styles, proxy and assets before generating M5.1 replacement files.
- Confirm local font asset source/license, export actual icon SVGs as needed, and confirm real clinic logo/photo/contact details.
- Confirm contrast-safe semantic border, focus, disabled and feedback colors during M5.2. Exact hover/focus/loading states were not finalized in Figma.
- Validate responsive layouts and missing screens incrementally; no requirement to complete all missing Figma prototypes before implementation.
- Keep this file in `docs/design-system.md`. It can be attached to another conversation together with the latest source files and API documentation to restore the implementation context without relying on account memory.

## 15. M5.2 implementation

Global styles live in `frontend/src/styles/` and are imported once by `src/styles.scss`. The root token names follow the approved normalization. `angular.json` includes Fontsource Inter normal and italic CSS before the application stylesheet. Install with `npm install --save-exact @fontsource-variable/inter`; commit the npm-generated manifest and lockfile. Fontsource distributes Inter under OFL-1.1; retain its license when distributing the application. No runtime CDN is used.

Additional implementation decisions: `--color-text-muted: #686060` for readable secondary text, `--color-control-border: #8b554e` for meaningful control boundaries, and `--color-focus: #783b35` for a keyboard outline. Pastel `--color-border` is decorative only when it cannot meet contrast requirements. Status foreground/background pairs retain their agreed values. Calculated WCAG contrast ratios: pending 4.72:1, confirmed 4.92:1, completed 5.86:1, cancelled 5.48:1. Control border against surface 4.65:1 and background 5.38:1. Focus against primary 4.72:1 and selection 4.31:1. Disabled example text is 3.50:1; use only for truly disabled controls. These are color calculations, not a full accessibility audit.

Spacing and typography use rem units, preserving user font-size preferences. Breakpoints are Sass constants (768px and 1024px); page gutters are 16/24/32px at default root size. The initial maximum content width was 90rem; the approved M5.4 refinement increases it to 120rem. Shared utilities are `.page-container`, `.stack` (optional `--stack-gap`), `.text-display`, `.text-muted`, `.text-caption`, and `.visually-hidden`. The temporary foundation pages exercise basic layout and typography; final screens and component states remain future milestones. Reduced motion is a policy for future component transitions; no global animation override is introduced.

Validation: run `npm run build`, `npm test -- --watch=false`, and inspect the home and not-found pages at 320, 402, 768, 1024 and 1440px. Verify computed Inter font and successful local font requests, keyboard focus on the return link, no overflow and no external font requests. M5.2 is not complete until local validation and commit.

## 16. M5.3 shared components

Shared primitives are standalone Angular directives/components under `frontend/src/app/shared/components/`. Native buttons use `appButton` (primary/secondary/danger, compact/standard, disabled/loading) or `appIconButton` (required accessible label). Always specify `type`; loading disables native activation. `appFormField` projects native controls with `appFieldControl`; use a unique `controlId` and bind `descriptionIds` and `invalid` from the wrapper, preserving Reactive Forms. Required native validation attributes remain the caller's responsibility. Card variants are surface, outlined and action; action cards are visual surfaces, not interactive controls. StatusBadge uses the four backend appointment status strings. Tabs use projected `ng-template appTab` panels, a unique `tabsId`, and automatic keyboard selection (arrows/Home/End). Dialog uses native showModal/close and restores focus on close; the caller owns confirmation and mutations. ToastService holds a single dismissible message with automatic timeout (3s for success/info, 5s for errors); mount one Toast per active shell. EmptyState projects optional actions and icons. LoadingIndicator provides a visible status and reduced-motion behavior.

Global native control styles are in `_components.scss`. The dev-only route `/dev/components` demonstrates all primitives; `canMatch` rejects the route in production mode. The playground uses a text close symbol rather than introducing a new icon library; actual Figma SVG assets are deferred to the navigation/feature work. No new dependencies are required. Test the native dialog, focus restoration, tabs keyboard behavior, labels and live announcements in a real browser in addition to the unit suite. The playground is not a customer-facing page.

## 17. M5.3 visual refinements

- Snackbar: compact 44px minimum close target, transparent borderless close button with a small inline decorative X, radius-sm, natural wrapping for long messages. Automatically dismiss success/info after 3 seconds and errors after 5 seconds. The manual close action, existing semantic background and live regions remain.
- Tabs: adjacent segments of one uninterrupted 3px underline, with the selected segment using the contrast-safe control border color. Keyboard behavior is unchanged.
- Form fields: floating accessible label inside the control; empty unfocused text controls show the label at the normal text position, focused or populated controls reserve a compact label above the value. Select controls and invalid fields retain the compact label. Optional hint is hidden when an error is displayed; aria-describedby references only visible descriptions. The playground email omits redundant guidance. Use native required attributes and Reactive Forms as before.
- These changes normalize the original Figma patterns; no new dependencies are required. Validate at narrow widths and with keyboard navigation in a real browser.

## 18. M5.3 lightweight visual refinement

The user provided the Bentolio community template as the original aesthetic inspiration: https://www.figma.com/design/p3PitAq6lDTmXAtbBYx2tt/ (frame 0:3). Its 20px rounded, borderless pastel panels and 24px internal spacing reinforce a surface-first aesthetic. Preserve the clinic's palette and Inter font, not the portfolio's content or Gilroy font.

- Buttons and icon buttons use filled surfaces without dark borders. Hover feedback is a soft color change rather than a dark inset outline. Danger actions use the existing pastel red semantic background and accessible red text. Dialogs are rounded, borderless surfaces. Keep keyboard focus indicators.
- Form fields use a restrained warm boundary (#A27670, approximately 3.04:1 against the pink surface and 3.52:1 against the input background), rather than a heavy outline. The empty unfocused label is vertically centered, including when invalid; focused or filled controls use the compact upper label. Text controls reserve space for the label without increasing the standard minimum height. The error message stays below the control. Selects and textareas keep the compact label. Scope projected-control selectors globally to app-form-field so Angular view encapsulation cannot interfere with matching projected nodes. The focused border and inset outline form one visible stroke; invalid focus uses the semantic danger color. Forced-colors support remains.
- Snackbars retain compact height and transparent close buttons, with 18px decorative inline outline icons for success, information and error. Background and border are semantic pastel colors, not a generic dark border. Live regions convey the message independently of the icons. Icons are locally authored SVGs for this component, not an external library or exact exports from Figma.
- The tabs refinement from section 17 remains unchanged. Validate empty/focused/filled/invalid controls, long messages, keyboard focus and narrow layouts in the browser. No new dependencies.


## 19. M5.3 borderless form fields

User-approved direction: normal form controls use a transparent border (retained for stable geometry), relying on the light background against the surrounding pink surface. Pointer focus uses a soft selection border; keyboard focus retains a visible inset focus outline. Invalid fields retain the semantic danger border and error message. Forced-colors mode restores an explicit control boundary. Floating-label positioning and behavior remain unchanged. Pastel surface differences alone do not meet the 3:1 non-text contrast threshold; verify control recognition and accessibility in the final layouts rather than claiming WCAG conformance.


### Interactive action cards

Use the standalone `ActionCard` component on a native `button[appActionCard]` for an action or `a[appActionCard]` with `href` or Angular `routerLink` for navigation. Import `RouterLink` in the consuming component when needed. Project text or other non-interactive phrasing content only; do not nest interactive controls. The entire surface is interactive. The original mobile booking CTA (Figma node 7:79) uses a right-aligned 32 px `navigate_next` icon. A temporary decorative CSS chevron occupies the same slot because the original SVG could not be downloaded in the current environment. Replace it with the original local asset when available. Existing `Card` variants remain compatible but are non-interactive surfaces.

Tabs retain their existing roving tabindex and keyboard focus styling without changes: Tab enters the selected tab and then its visible panel; Left/Right and Home/End select tabs. The continuous selection underline and original keyboard focus indicator are preserved.


### Shared press feedback

ActionCard, Button (all variants and sizes), and IconButton use the same lightweight press interaction: a 120 ms ease-out transition for transform and background color, a subtle surface-specific hover color on hover-capable devices, and a scale of 0.98 with a stronger surface color change while pressed. Releasing returns to the resting or hover state. Native :active handles pointer/touch activation without JavaScript; disabled and loading buttons do not receive press feedback. Reduced-motion preferences suppress scaling and transitions while retaining immediate color feedback. Keyboard focus outlines, native tap feedback, forced-colors behavior, and native button/link semantics remain intact. No animation is applied to informational cards, tabs, or form fields. No extra dependencies.

Validate with mouse press/release, touchscreen press/release, keyboard activation, disabled/loading states, and emulated reduced motion. Browser-native link navigation may replace the page before the release transition finishes.

### Primary surface interaction colors

Primary buttons and interactive action cards share `--color-primary-hover: #f28f83` and `--color-primary-pressed: #eb7e71`, while their resting color remains `#f8afa6`. These stronger coral shades make the interaction more apparent than the previous mixes. Secondary, danger and icon-button interaction colors are unchanged. The existing scale, transition timing, focus indicators, disabled/loading behavior and reduced-motion handling are preserved.

### M5.4 — Layout and navigation

The revised layout specification was approved after reviewing the initial implementation and an interactive menu proposal. It supersedes the original 90px public header and in-flow mobile disclosure, while retaining the historical Figma measurements above as reference only.

| Layout property | Mobile | Tablet | Desktop |
|---|---:|---:|---:|
| Outer gutter | 16 px | 24 px | 32 px |
| Bento surface/section gap | 0.75rem (12 px) | 1rem (16 px) | 1rem (16 px) |
| Header minimum height | 60 px | 60 px | 60 px |
| Layout panel padding | 24 px | 24 px | 24 px |
| Surface radius | 20 px | 20 px | 20 px |

The shared shell uses `--header-height`, `--page-gutter`, `--layout-gap`, `--panel-padding`, and `--radius-lg`. The three layouts share the same geometry; only navigation destinations differ. Mobile uses separate brand and 60px menu button surfaces, 12px apart on mobile and 16px on tablet at the default root size. Desktop uses a single continuous header surface with inline navigation, no divider, and content-driven sizing. Customer and administrator navigation retains a primary background and dark text for the current route, with `aria-current="page"`. Public institutional section links have no persistent selection or `aria-current`; their purpose is anchor navigation within the same landing page. All links retain hover, press and keyboard focus feedback. Entrar remains a primary action. Keep the approved Inter type and palette; pink surfaces always use dark text. Do not copy the accidental white text from the interactive prototype.

Mobile navigation is a native modal anchored to the menu trigger, aligned to its right edge, with the responsive layout gap beneath the close button. The close button occupies the original trigger position. The panel is at most 290px wide, constrained by viewport gutters and available height. Opening uses top-right transform origin, 220ms scale/translate and fade; backdrop fades over 200ms with 5px blur and 15% dark tint. Reduced motion removes the entrance animations. Closing animates out over 160ms using native dialog discrete display/overlay transitions where supported; unsupported browsers close immediately. Reduced motion also disables exit transitions. Reserve the classic scrollbar gutter so opening or closing does not shift content horizontally. The underlying page stays in place, inert and scroll-locked; close via X, backdrop, Escape or navigation. Restore focus to the trigger on dismissal, or main content on navigation. A viewport resize closes the menu to prevent stale anchoring. Native modal behavior must be checked in a real browser.

Desktop landing content should use the approved Bento composition with 12px mobile and 16px tablet/desktop gaps at the default root size. Do not impose Bento on full-width agendas or tables, and do not add fake content to fill temporary pages. Final landing and workspace content remain future feature work. The shell and temporary panels use the approved spacing; existing reusable component internal spacing is unchanged.

The original Figma files remain visual references. A fresh Figma MCP read was blocked by the Starter plan limit; this revision follows the user's approved proposal, not a newly verified pixel-perfect export. The menu glyphs remain locally authored. The temporary brand was replaced by the approved Rosangela Noda assets (see Brand identity below). Future visual changes require reference review, a proposed design, explicit user approval, documentation update, implementation, automated and visual validation, then commit. Do not silently change approved geometry, colors or interaction behavior.

The final approved M5.4 refinement keeps the header in normal document flow (not sticky or fixed), as explicitly requested for MVP simplicity. Its brand uses the approved logo (previously Inter Light 300 at 20px); navigation uses Light 300 at 16px and selected operational links use Regular 400. Desktop public navigation contains only the primary Entrar action; mobile contains links to the landing sections and the same primary action. Profile and logout belong in the authenticated menu and require a real session. DEV identification is a fixed compact panel outside main content, only on operational pages in development; hide it while a snackbar is present, preserving layout clearance. Thin is reserved for large expressive institutional text, and italic and bold are used selectively; functional body text remains Regular 400. These approved rules supersede conflicting earlier normalized layout proposals, not the historical Figma measurements.

Spacing ownership: the shell owns outer gutters and exactly one header-to-content gap. Feature layouts own the gap between their own visible sibling surfaces; use `--layout-gap` (0.75rem mobile, 1rem tablet and desktop). Components own their internal padding and control spacing. Structural Angular outlets must not introduce gaps; keep `main` in block flow and hide its `router-outlet` from visual layout. Do not use compensating margins or duplicate gap layers. CSS tokens are the source of truth for geometry; normal document flow removes the need for a sticky-header anchor offset.

Verify geometry at 320, 402, 768, 1024, 1280, 1440, 1920 and 2560px widths: header-to-content and sibling Bento gaps, no horizontal overflow, header scrolling out of view, native menu anchoring without shift, reduced motion, and snackbar visibility without DEV overlap. Automated DOM tests complement but do not replace real-browser geometry checks. Check institutional section navigation without a persistent selection and active page markers in customer/admin navigation, on both desktop and mobile.

Fluid width: use `--content-max-width: 120rem` on the outer shell, including its responsive gutters (16/24/32px). At a 1920px usable viewport and a 16px root font size, the shell has 32px side gutters; wider viewports center the capped shell. The default root font, typography, header height, control dimensions, radius and panel padding do not grow with viewport width. Do not use zoom, page-wide transforms or viewport-driven root font scaling. Feature layouts use flexible Grid/Flexbox columns, content-driven heights and local width constraints for forms, dialogs and readable text. Validate final page compositions at 1280×720, 1440×900 and 1920×1080 CSS pixels during their feature milestones; do not stretch temporary content vertically to fill a viewport. User font-size and browser zoom preferences remain supported. Historical Figma geometry is retained as reference only.


## M5.6 — Authentication composition and return navigation

Authentication uses a dedicated panel, not the institutional header. Center it horizontally on all viewports; center it vertically only on desktop when space permits. Use the existing background/surface palette, Inter typography, 20px panel radius, 24px panel padding, and responsive outer gutters. Cap the panel at 28.75rem (460px at default root size). On mobile and tablet, start at the normal top page gutter (16px mobile, 24px tablet). The panel height is content-driven on every viewport; do not impose a fixed or minimum panel height. Keep normal page scrolling, especially for registration, short screens and the mobile virtual keyboard. Desktop uses safe vertical alignment so an oversized panel remains reachable from the top. The page must never horizontally overflow or clip a field. The clinic identity uses the approved horizontal logo (see Brand identity below). Headings use the approved Medium heading scale; supporting text uses the small body scale. All text remains dark and legible.

Use the existing shared borderless floating-label `FormField` and Primary `Button` with 52px standard control height and existing hover/pressed/focus/loading styles. Keep a 12px form-field gap and 24px section gap; do not change the global Bento tokens. Password visibility is a native button with a 44px target, explicit accessible label and pressed state, and a locally authored eye icon. Reserve trailing input space for it. Registration includes full name, email, telephone, password and password confirmation; the password hint communicates the backend minimum. Do not add non-functional CPF, date of birth, social login or password recovery controls. Validation messages are inline; success uses the shared snackbar.

The reusable BackLink uses a 24px decorative chevron in a 44px link target at the upper-left of the panel. Its accessible label identifies the actual destination. Reuse existing hover, press and focus semantics and respect reduced motion. Login returns to the public home; registration returns to login. Never rely only on browser history. Booking steps and admin detail pages should reuse the explicit return affordance as appropriate.

When a real session exists, the existing anchored navigation modal provides a read-only account summary and Sair da conta action; the desktop public header exposes Minha área and the same menu trigger instead of Entrar. The real role-specific workspaces reuse this behavior (M5.7). Do not render account actions without an authenticated session. All earlier approved shell dimensions, non-sticky header, responsive gaps (12px/16px), primary colors and interaction states are unchanged. The original Figma remains a visual reference; this specification records the approved MVP preview and does not claim exact asset export.

The account summary uses a compact Regular Minha conta heading, a Medium 20px name, and 14px email/phone rows with decorative outline icons. The Secondary logout button retains its normal interaction states and includes a decorative logout icon. Format Brazilian national mobile numbers as `(43) 9 1234-5678` and landlines as `(43) 3333-4444`; retain an explicit +55 prefix if supplied. Preserve unsupported international/ambiguous formats rather than guessing a country. This is presentation only, not an input mask or a storage change.

Snackbar timeouts are global, independent of the active presenter. A new message cancels the previous timer; manual dismissal and root service destruction also clear it. Keep actionable validation and recovery messages inline rather than relying exclusively on transient snackbars.


## M5.7 — Authenticated navigation and account separation

Keep the approved shared header geometry, typography, 12px/16px Bento gaps, fluid outer shell, non-sticky positioning, palette and interaction states. On desktop, operational destinations remain horizontal and visible with their active-page highlight; the compact account/menu trigger follows the links. The close button matches the trigger dimensions (44px desktop, 60px mobile/tablet). Mobile uses the existing anchored overlay and backdrop. Public institutional links retain no persistent selected background. Guests retain the primary Entrar action; authenticated public visitors use a role-specific Minha área link and account menu. Provide Página inicial in the workspace menu to return to the institutional page. No additional dashboard or page composition is approved by this change; real booking/admin screens follow the existing design approval process.

The user identified that the Minha conta heading was easily mistaken for a navigation link. Separate the account details from the navigation landmark and visually group them on the existing `--color-background` surface with 15px radius, 16px internal padding, and a small Regular heading. Keep the name and formatted contact details with the approved typography and outline icons. The summary is static, contains no links or buttons, and has no hover, focus or press effect. Sair da conta is a separate Secondary action below the summary with its normal interactive states. Preserve the native dialog's focus containment, exit animation, scrolling and dismissal. This targeted refinement implements the requested separation without introducing new colors, decorative borders or a separate profile page. Validate this composition visually with both roles on desktop and mobile.


## MVP booking and catalogue composition

Use the approved surface palette, ActionCard, Button, FormField, StatusBadge, BackLink and responsive layout gaps. Booking uses a native date picker for the MVP, an accessible group of selectable time buttons, an explicit review and a pending confirmation state. On desktop, the booking panel is limited to 48rem for comfortable reading; appointments use flexible cards and an ActionCard alongside the list. On mobile these surfaces stack naturally. Status filtering uses a single labelled group of compact Primary/Secondary buttons with aria-pressed. Below 64rem, a full-width Secondary disclosure button displays the current selection and opens a light, rounded overlay with a checkmark for the selected option; the overlay does not shift page content. Escape, choosing an option, leaving the filter with keyboard focus, and outside click dismiss it. Selection filters the existing single-status API and resets pagination. At 64rem and above the same options are visible as horizontal wrapping buttons with no disclosure trigger. On desktop the booking ActionCard uses the opt-in expanded composition: it stretches to the adjacent panel height, places light italic supporting text and a diagonal arrow at the top, and the action title at the bottom, inspired by the approved Figma reference. Mobile/tablet retains the compact horizontal card and chevron. Other ActionCards retain their existing composition. All dates/times are displayed in the clinic time zone and prices as BRL; the confirmation uses the server's snapshots. The public page uses an asymmetric Bento composition and actual catalogue data, without unverified business details. The previous design approval remains the baseline; no global visual tokens were changed.


## Brand identity — Rosangela Noda

Use the user-approved serif wordmark and standalone organic footprint symbol without initials. All three brand variants are local transparent PNG assets under `frontend/public/brand/`; the supplied images were cropped and resized for web delivery without changing the design. The shared header uses the horizontal lockup at up to 10rem wide (36px height cap), with 24px inline inset, constrained by the existing brand tile and retaining its navigation destination. Login and registration center a signature at up to 14rem wide below the return control: the dedicated horizontal lockup including the integrated “PODOLOGIA” descriptor without side rules, extracted from the final approved brand sheet. Do not recreate the descriptor in HTML or add glow effects. All variants preserve the source aspect ratio and provide the accessible name “Rosangela Noda — Podologia”. The standalone symbol is the favicon, including the legacy ICO fallback. The institutional eyebrow uses Rosangela Noda · Podologia. Preserve Inter for all UI typography; the serif lettering is part of the brand image only. No changes to header height, layout gap, palette, controls, routes or authentication behavior are required. The image assets are raster, not editable vectors.


## M7 — Administrative composition

Reuse the approved shared header, brand, palette, Inter typography, Button, FormField, StatusBadge, EmptyState, LoadingIndicator, 24px panel padding and responsive Bento gaps. Agenda uses a filter panel above an adaptive grid of appointment cards. The status group follows the approved customer filter: compact anchored disclosure below 64rem, wrapping buttons on desktop, with keyboard and outside-click dismissal. Date and time controls use native pickers for the MVP. Appointment status actions are labelled buttons with inline explicit confirmation, never silent icon-only mutations. Customer names and contacts remain readable on small screens.

Resource management pages share one responsive composition: list cards on the background surface inside the main surface, inline create/edit panel above the list on mobile and in a second column on desktop. The editor is content-sized, receives focus when opened, and uses existing field controls; it is not a modal. Active/inactive state is shown as text, with a labelled checkbox in edit mode. Weekday buttons avoid native select menus. No new palette, fonts, header changes, decorative chart or fabricated content. Native date/time pickers and resource-editor composition are pragmatic MVP choices; defer bespoke calendars and additional visual refinements until after deployment.

## Scheduling and management refinements

- The booking calendar follows the approved Figma reference: month navigation, seven weekday columns, selected date in the primary surface, and a separate time-slot panel on desktop. On compact screens, previous/next day controls and a calendar disclosure reduce vertical density. Slots are always real API results; they remain explicit, individually selectable buttons. The admin calendar uses the same component in compact mode.
- ChoicePicker replaces the native procedure select, with a contextual disclosure, keyboard-operable buttons, Escape and outside-click dismissal. TimePicker provides manual HH:mm entry and five-minute adjustments for management forms. Duration uses five-minute increment controls; manual values within the existing API range remain accepted for compatibility. No change to the availability interval.
- Icons use consistent 24px outline geometry; standard interactive controls target at least 44px height and icon buttons 44px width. Seven-column calendars may use narrower day targets on compact screens, retaining visible focus and a manual date entry alternative.
- Institutional procedures use a shared two-column definition list, italic names and a single left-aligned currency column (R$ starts on the same line). No nested cards or repeated price/duration descriptions.
- Admin forms use a native modal dialog with blurred backdrop, scrollable content, explicit dismissal and focus return. List content stays in place. Empty states use a decorative icon and concise text; activity uses the semantic green/neutral StatusBadge. Appointment cards separate date and time and keep status within the same card.
- References: Apple Human Interface Guidelines (https://developer.apple.com/design/human-interface-guidelines/pickers), Material date pickers (https://m3.material.io/components/date-pickers/), WCAG 2.2 target size (https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum). These guide interaction and sizing, not the clinic's visual palette.

## M7.2 — Operational refinements

- Admin create/edit forms use native modal dialogs with blur. On mobile/tablet (below 64rem), anchor at the top page gutter, respect safe areas, cap height to the dynamic viewport, and scroll within the dialog. Focus the title when opening to avoid invoking the virtual keyboard. On desktop, center the panel when space permits. Short confirmation dialogs stay centered; navigation menus remain anchored to their trigger. Test with real mobile keyboards before claiming keyboard compatibility.
- Display field-specific validation beside the invalid control and focus the first invalid field. Reserve a general message for cross-field/server failures that cannot be attributed to a control.
- Blocked periods default to a single date with start/end times; full-day and multi-day modes reveal only applicable controls. Keep existing appointments visible.
- Admin agenda uses a desktop calendar column and a results column; mobile keeps date navigation, Today, All dates, and compact status filtering. Mark dates with recorded appointments using a dot and accessible text. M7.3 disables only definitively closed or fully blocked dates with no recorded appointments.
- Public procedures occupy one Bento column on desktop; align the currency prefix in a common price column.

References: Apple HIG Modality and Sheets; W3C APG Dialog (Modal) Pattern.

### M7.3 — Calendar date states

- Closed days use muted disabled text; fully blocked dates use the existing neutral disabled-background token. Dates containing appointments retain the dot and remain selectable even when closed or blocked. Accessible labels describe schedule state and appointment presence. Days are not disabled on the basis of incomplete data.
- Customer Sundays are disabled as a clinic-specific UI policy; the same restriction applies to manual entry and day arrows. Other dates remain governed by the existing selected-date availability request. The UI does not imply that all other days have available slots.
- Retain the approved calendar composition, touch targets, month arrows, Today/All dates actions and responsive layouts. No palette or typography changes.


## M7.4 — Operational scheduling UX

Place the text search beside desktop status chips when space allows, wrapping below them on narrower widths. Retain the mobile disclosure and full-width search field. Use an accessible search label and an icon-button clear action. Show active appointments in server priority order, with cancelled/completed records under a separate History heading. Mark admin dates with appointment counts irrespective of the active list filter; use date-range coverage to avoid falsely disabling dates. Customer dates known to have no bookable slots are disabled, and a failed summary is not interpreted as unavailability. Preserve the Figma calendar, colors, manual entry, and day navigation. A refresh action reloads available dates and slots.


## M7.5 — Responsive creation actions and recovery feedback

For paginated lists, creation actions must be independent of the height of the results. On desktop (64rem and above), use a compact primary action in the list header; on smaller screens use a horizontal content-sized banner above the list. Keep promotional Bento cards on the institutional home. Compound controls expose one visible focus ring around the entire field; never remove the global keyboard-focus rule. Booking recovery uses a persistent inline alert with icon, explicit heading and a next action, using existing semantic danger tokens. The selected service and slot are cleared when the service becomes unavailable.


## M7.6 — Appointment grids and compact navigation

Group pending/confirmed cards under Atendimentos ativos and terminal cards under Histórico; never stretch historical cards to match active cancellation actions. Keep the approved desktop header booking action and mobile banner. Compact customer card spacing using existing tokens, and give the cancel button a warm outline using the existing contrast-safe `--color-control-border` token. Use a centered pager with Previous/Next arrows and a page indicator; hide only the visible text labels below 768px, retaining accessible names and 44px targets. Aim for two or three desktop grid rows, not a fixed-height panel or nested scroll region. A successful empty public catalogue removes its panel and expands About across the available desktop row. Loading and failure remain visible. The menu reflects known catalogue visibility without issuing an additional request.


## M7.7 — Aligned service editor and full history rows

Use the standard control height for both service duration and price. Put the duration label inside the stepper, centered above its value, keeping the existing decrement/increment controls and validation feedback. Desktop customer mixed pages reserve two history rows and history-only pages three; admin history uses three rows regardless of active cards. The last available row may be incomplete only if its group has insufficient data. Preserve natural scroll when content genuinely exceeds the viewport; remove the extra development-badge padding on desktop appointment pages, retaining mobile clearance and other page behavior.
