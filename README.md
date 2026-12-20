# Nawy Orders — Restaurant Admin Dashboard

A React + TypeScript dashboard for restaurant owners and authorized staff using the **Nawy Orders** multi-tenant restaurant-ordering platform.

The Restaurant Admin Dashboard provides a centralized interface for managing restaurant operations, monitoring business activity, and accessing restaurant-specific management tools.

> **Scope:** This application is exclusively the Restaurant Admin Dashboard. It is separate from the Platform Super Admin Dashboard, which manages restaurants (tenants), subscriptions, packages, and platform-wide operations. Each restaurant admin operates within their assigned restaurant context.

## Tech Stack

- **React 18** — UI library
- **TypeScript** — Type safety
- **Vite** — Development server and build tool
- **Tailwind CSS** — Utility-first styling and responsive design
- **React Router** — Client-side routing for the five dashboard pages
- **Cairo / Tajawal** — Arabic fonts (Google Fonts)

## Requirements

- Node.js 20+ (verified with Node.js 24.20.0)
- npm

## Getting Started

### 1. Clone the repository

```bash
git clone <repository-url>
cd <project-directory>
```

### 2. Install dependencies

```bash
npm install
```

### 3. Start the development server

```bash
npm run dev
```

The application will be available at:

[http://localhost:5173](http://localhost:5173)

### 4. Configure environment variables

Copy `.env.example` to `.env` if you need to point local development at a
specific tenant API:

```bash
cp .env.example .env
```

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Optional tenant API origin override (HTTPS only, no embedded credentials). Leave empty in production. |
| `VITE_LOGIN_OWNER_EMAIL` | Owner account prefilled on the login form |
| `VITE_LOGIN_MANAGER_EMAIL` | Branch manager account |
| `VITE_LOGIN_STAFF_EMAIL` | Staff account |
| `VITE_LOGIN_PASSWORD` | Password for the prefilled development accounts |

In production the tenant API origin is **derived from the request hostname**:
`{slug}.admin.nawyorders.com` calls `https://{slug}.api.nawyorders.com`. The
`{slug}` is the full backend tenant slug, including its hash suffix (for example
`el-fahm-01a1c1ed11cf79ffbe51681899bb90fd`). One built image therefore serves
every restaurant. `VITE_API_BASE_URL` is only an override for local development,
Vitest and Playwright; when it is unset on `localhost`, `127.0.0.1`,
`admin.nawyorders.com` or a `*.vercel.app` host, the login screen shows a
configuration error instead of contacting another restaurant's API.

`.env` is gitignored and never committed. Vite loads `.env` in every mode. Do not add `.env.development.local`, because it would override `.env` during development.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Run TypeScript checks and build for production |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | Check application and unit-test TypeScript |
| `npm test` | Run Vitest authentication and React regression tests |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run test:e2e` | Run Chrome login, keyboard and responsive tests |

Browser tests use installed Google Chrome and start an isolated Vite server on port 5178. All test authentication responses are intercepted fixtures; no real account credentials are submitted. Screenshots and reports are ignored by Git. Tracing is disabled to avoid recording credentials.

## Restaurant Staff Login

Login connects to the [Nawy Orders Tenant API documentation](https://el-fahm-01a1c1ed11cf79ffbe51681899bb90fd.api.nawyorders.com/swagger/index.html). In production the server origin is derived from the admin hostname: `{slug}.admin.nawyorders.com` → `https://{slug}.api.nawyorders.com`, where `{slug}` is the full backend tenant slug including its hash suffix. `VITE_API_BASE_URL` is an explicit override for local development, Vitest and Playwright, and `resolveApiOrigin()` in `src/auth.ts` fails closed when neither the hostname nor the override identifies a tenant.

- `POST /api/v1/auth/login` sends `{ email, password }` over HTTPS. Enter your existing restaurant credentials. Development builds also expose an explicit demo sign-in behind `?mock=1` (see below).
- The adapter validates the documented `isSuccess`/`data` response envelope. Identity, roles, permissions and token expiry come from the server, not a local account list.
- The session (access token, expiry, user, permissions, branch scope) is kept in `localStorage` under `nawy_dashboard_session` and restored on reload, so a refresh does not force a new login. A session minted for another API origin is discarded.
- `POST /api/v2/auth/refresh` rotates the access token 45 seconds before it expires, using the HttpOnly refresh cookie. If the refresh fails the tab returns to the login screen with "انتهت جلستك". Two tabs sharing one browser stay in sync through the stored session.
- Sign-out clears the local dashboard immediately and attempts `POST /api/v1/auth/revoke`. A warning remains visible if server revocation fails.
- Authentication never persists passwords or tokens in browser storage. The obsolete `nawy_session` demo key is removed on startup.
- Each login mounts a fresh dashboard. Local preview preferences are partitioned by API origin and user ID; they are not backend authorization.

The API must enforce tenant context and permissions for every future operational request. Frontend session gating is not a security boundary. This implementation does not verify JWT signatures or implement a backend authentication service.

### Development Demo Sign-In

The El Fahm tenant currently rejects the sample credentials in `.env` with `401 Invalid email or password`. For local UI work, open `http://localhost:5173/?mock=1` and use the **Demo sign-in (development only)** buttons to mount the dashboard as Owner, Manager, or Staff.

- Demo sessions exist only in development builds (`import.meta.env.DEV`) and only when `?mock=1` is present.
- They are created in memory, never sent to the tenant API, and use the mock orders adapter.
- They are not a production authentication path; real login remains the default and server roles stay authoritative.
- Real sign-in requires valid tenant credentials. Update `.env` or initialize accounts through the invitation flow (`POST /api/v1/auth/set-initial-password`).

## Demo Environment

Every screen reads the real tenant API by default. `?mock=1` swaps the `Api` adapter for `mockApi.ts` (seeded orders, menu, reports, loyalty and payment methods) and reveals the development demo sign-in, so the whole dashboard can be exercised without a tenant account. `?mockError=1` makes the mock adapter fail, which is how the error states are tested.

> **Note:** In mock mode a "بيانات تجريبية" badge is shown in the header and every change stays in memory. Nothing in mock mode reaches a restaurant.

### Data Integration Foundation

`src/api/` defines a single `Api` interface plus two interchangeable adapters, both unit-tested with Vitest:

- `httpApi.ts` — the real tenant adapter. It sends the Bearer token, validates the `isSuccess`/`data` envelope, maps failures to safe error codes, retries once through the refresh endpoint on a 401, and supports ETag/304 conditional branding requests. It covers orders (list, details, receipt, transitions, accept/reject, payment proof review, refunds), menu and categories, add-ons, offers and daily offers, coupons, loyalty, branches and delivery settings, staff and invitations, roles and permissions, notifications, reports, branding and restaurant settings.
- `mockApi.ts` — seeded in-memory adapter with orders, menu, reports, settings, simulated latency, and a failure mode.
- `?mock=1` selects the mock adapter; `?mockError=1` simulates backend failures for error-state testing.

Orders, menu, reports, settings, offers, coupons, loyalty, branches, staff, roles and payments all read and write through the `Api` interface, with loading, empty and error states on each screen. Known gaps:

- Daily happy-hour offers can be created and toggled, but the tenant API has no list endpoint, so created offers only live until the page reloads.
- The admin order list does not return line items, so item counts on the live board are filled in from a per-order details call.
- TanStack Query for server-state caching, and ESLint with coverage thresholds, are not in place; Vitest covers the adapters, hooks, formatting and the main screens.

## Project Structure

```text
src/
├── components/          # Shared layout and Home UI components
├── pages/               # Routed pages: Home, Orders, Menu, Reports, Settings and /manage/*
├── auth.ts              # Real tenant staff login/revocation HTTP adapter
├── api/                 # Typed Api interface + HTTP/mock data adapters
├── test/                # Test setup and synthetic API fixtures
├── calendar.ts          # Date grid, formatting, and storage helpers
├── icons.tsx            # SVG icon set used across the UI
├── i18n.ts              # Arabic/English translations and direction
├── plural.ts            # Count forms (zero/one/two/few/many) for numbers next to nouns
├── orders.ts            # Order formatting, status mapping, and filtering
├── reports.ts           # UTF-8 CSV report builder
├── App.tsx              # Router shell, auth gate, and dashboard layout
├── main.tsx             # React entry point
└── index.css            # Tailwind layers and global styles
```

### Component Responsibilities

| Component | Purpose |
|---|---|
| `Sidebar` | Desktop sidebar: brand, open switch, navigation, settings card |
| `MobileHeader` | Mobile top card: brand, open switch, notifications |
| `Topbar` | Branch selector, date pill, notifications, language toggle, logout, avatar |
| `StatCard` | Clickable KPI card with gradient icon tile and delta pill |
| `TopItems` | Ranked best-seller bars |
| `SalesChart` | Responsive SVG area chart with week/month toggle and active-point tooltip |
| `OrdersTable` | Latest orders: desktop table, mobile cards, loading/error/empty states |
| `PageHeading` | Page title, subtitle, and optional action |
| `BrandLogo` | The restaurant's logo, falling back to its initial on a brand tile |
| `OrdersPage` | Live kanban with accept, reject, and status transitions |
| `MenuPage` | Category cards, item grid, and optimistic availability toggles |
| `ReportsPage` | Revenue hero, payment donut, peak-hours chart, best sellers, CSV export |
| `SettingsPage` | Branch details, working hours, kitchen alerts, payment methods and password |

Management screens live in `pages/` as well: `MenuManagePage` (menu items, categories and add-ons in one screen with per-branch availability), `OffersPage`, `DailyOffersPage`, `CouponsPage`, `LoyaltyPage`, `BranchesPage`, `PaymentsPage`, `StaffPage` and `RolesPage`. `src/manage/` holds their shared copy, form controls and module registry.

## Internationalization (RTL / LTR)

The dashboard ships with full **Arabic (RTL)** and **English (LTR)** support:

- All strings for both languages live in `src/i18n.ts`.
- Toggling the language button switches `dir`/`lang` on `<html>`, the page title, and every label instantly.
- Layouts use logical CSS properties (`start`/`end`, `ms-*`, `ps-*`, `border-s-*`) so the entire UI mirrors automatically.
- Arabic is the default language; fonts (Cairo/Tajawal) load from Google Fonts.

## Responsive Design

The dashboard supports desktop, tablet, and mobile layouts.

| Screen Size | Layout |
|---|---|
| 1280px and above (xl) | Full sidebar, 4-column KPI grid, 3-column reports |
| 1024px – 1279px (lg) | Full sidebar, 2-column KPI grid, 4-column orders board |
| Below 1024px | Mobile header card, 2-column KPI grid, settings stack vertically |
| Below 768px (md) | Orders table becomes cards; the orders board scrolls horizontally; menu items stay 2-up |

### Mobile Behavior

- The desktop sidebar is replaced by a compact `MobileHeader` card and a fixed `BottomNav` with 5 icon-and-label items; the active item gets brand color and a badge where relevant.
- Bottom navigation respects `env(safe-area-inset-bottom)` for phones with a home indicator.
- KPI cards switch from row layout to a centered column layout (icon, label, value, delta) and remain 2-up down to 320px.
- The greeting block, search field, and date pill stack on their own rows.
- Section order adapts: the sales chart appears above top-selling items on mobile, while they sit side-by-side on desktop.
- The orders table becomes tappable two-column cards; the live orders board becomes a horizontally scrollable column strip.
- Menu categories become a horizontal card strip, and menu items stay 2-up on phones.
- Reports and settings cards stack into a single column.

### Interactions

Every control is functional and explains its outcome:

- **Search** filters the latest orders list live; `Enter` jumps to the results. An empty state explains what to try next.
- **Notification bell** opens the staff notification drawer, fed by the notifications endpoint and the live orders hub, with mark-read, mark-all and mute.
- **Open/Closed switch** toggles order acceptance, updates the header summary, and shows a toast.
- **KPI cards** show a summary toast with the selected metric.
- **Chart week/month tabs** switch datasets; every point is focusable/tappable and shows its value.
- **Order rows / View all** navigate to the live orders board.
- **Orders board** accepts or rejects new orders and moves them through preparing, ready, and delivered using `transitionOrderStatus`.
- **Menu page** filters by category, shows availability badges, and toggles item availability optimistically through the `Api`.
- **Reports page** switches between day/week/month, renders the payment donut and peak-hours chart, and exports a UTF-8 CSV.
- **Settings page** edits branch details, working hours, kitchen alerts and payment methods; each card saves to the tenant API and the save button states whether there is anything to save.

## Restaurant Data Isolation

Nawy Orders operates as a multi-tenant platform. Each restaurant must access only the information and operations associated with its assigned restaurant context.

### Tenant Isolation Principles

- Restaurant data must remain isolated between tenants.
- Authenticated users must only access restaurants they are authorized to manage.
- Restaurant-scoped API operations must enforce the correct restaurant context.
- Access permissions must be validated by the backend, not only by the frontend.
- Data from one restaurant must never be exposed to another restaurant.

**Important:** Frontend route protection and UI permissions are not substitutes for backend authorization and tenant isolation.

## Dashboard Data Integration

Staff authentication is implemented in `src/auth.ts`. The Home orders feed is wired to the `Api` interface: `useOrders` calls the scoped order list, maps `AdminOrderListItem` rows, and renders loading, error, and retry states in `OrdersTable`. Home KPIs, the sales series and top items are derived from the same order list, and branding comes from `getBranding`.

Remaining integration work:

1. Add a list endpoint for daily happy-hour offers.
2. Return item counts on the admin order list so the live board does not need a details call per order.
3. Enforce restaurant-level authorization and tenant isolation on the backend for every request.

## Roadmap

- [x] Typed `Api` interface with HTTP and mock adapters (latency + `?mockError=1`)
- [x] Demo dashboard indicator
- [x] Real restaurant staff login and session revocation
- [x] Vitest regression tests and Playwright responsive login tests
- [x] Wire the orders feed to the `Api` interface (`?mock=1`) with loading/error/retry states
- [x] React Router for Home, Orders, Menu, Reports, and Settings pages
- [x] Live orders kanban with status transitions
- [x] Menu management with availability toggles
- [x] Reports with range switching and CSV export
- [x] Restaurant settings saved to the tenant API
- [x] Branding, Home KPIs, charts, and top items from the `Api` interface
- [x] Realtime order alerts over SignalR, with the notifications drawer
- [ ] Daily happy-hour offers list endpoint (create and toggle are wired)
- [ ] TanStack Query integration with cache invalidation
- [ ] ESLint and test coverage thresholds

## Platform Administration (Out of Scope)

The following remains outside this application and belongs to the Nawy Orders Super Admin Dashboard:

- Creating and managing restaurant tenants.
- Managing platform-wide subscriptions.
- Configuring platform packages and entitlements.
- Monitoring delivery status across all restaurants.
- Managing global platform settings.