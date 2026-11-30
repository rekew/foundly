# Foundly Frontend

The frontend is a React single-page application built with Vite and JavaScript. It provides the user interface for authentication, items, secondary entities, and user profiles.

## Requirements

- Node.js 20 or newer
- pnpm 10 or newer

## Technology stack

**Runtime dependencies**

- React and React DOM
- React Router
- Jotai
- TanStack Query
- Axios
- React Hook Form and Zod
- Tailwind CSS 4 with the Vite plugin
- shadcn/ui components (Radix UI, class-variance-authority, clsx, tailwind-merge)
- Lucide React
- Sonner
- Recharts
- Vite PWA plugin

**Development dependencies**

- Vite
- `@vitejs/plugin-react`
- Oxlint
- Prettier
- `@ianvs/prettier-plugin-sort-imports`

## Getting started

```bash
cd frontend
cp .env.example .env
pnpm install
pnpm dev
```

The development server runs at `http://localhost:5173` by default.

## Environment variables

| Variable       | Description                                               | Default                        |
| -------------- | --------------------------------------------------------- | ------------------------------ |
| `VITE_API_URL` | Base URL of the backend API, including the version prefix | `http://localhost:8000/api/v1` |

Variables must be prefixed with `VITE_` to be exposed to the client. Copy `.env.example` to `.env` and adjust values as needed. Do not commit `.env`.

## API client

All HTTP requests go through the shared Axios instance in `src/services/apiClient.js`.

- `withCredentials` is enabled, so the backend's httpOnly auth cookie is sent automatically.
- Responses resolve to the parsed response body.
- Errors are always normalized to `ApiError` from `src/services/apiError.js`.
- Compare `error.status` against `StatusCodes` from [`http-status-codes`](https://www.npmjs.com/package/http-status-codes) (`StatusCodes.NOT_FOUND`, not `404`). Each name carries its MDN description, so hovering it in the editor explains the code. What each code means in this API is listed in [backend/README.md](../backend/README.md#http-status-codes).
- Axios `signal` is passed through, so requests can be cancelled with `AbortController`.

Example service usage from `src/services/auth.service.js`:

```js
import { getCurrentUser, login, logout } from './auth.service'

const controller = new AbortController()

try {
  const user = await login({
    email: 'student@example.com',
    password: 'password123',
    signal: controller.signal,
  })
  console.log(user)

  const currentUser = await getCurrentUser({ signal: controller.signal })
  console.log(currentUser)

  await logout()
} catch (error) {
  if (error.code === 'ABORTED') {
    return
  }

  // error.status, error.code, error.message and error.details
  console.error(error)
}
```

Do not call Axios directly from components or feature code. Add resource-specific functions to `src/services/` or the relevant feature instead.

### Domain services

| Module                                  | Operations                                                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/services/auth.service.js`          | `register`, `login`, `logout`, `getCurrentUser`                                                                                                  |
| `src/services/items.service.js`         | `listItems`, `listMyItems`, `getItemById`, `createItem`, `updateItem`, `deleteItem`                                                              |
| `src/services/claims.service.js`        | `createClaim`, `listItemClaims`, `listMyClaims`, `approveClaim`, `rejectClaim`, `withdrawClaim`                                                  |
| `src/services/profile.service.js`       | `getProfile`, `getPreferences`, `updatePreferences`, `listSavedItems`, `saveItem`, `unsaveItem`                                                  |
| `src/services/recoveryCases.service.js` | `listRecoveryCases`, `getRecoveryCaseById`, `createRecoveryCase`, `updateRecoveryCase`, `deleteRecoveryCase`, `listCaseMatches`, `claimFromCase` |

Feature code does not call services directly from components. It goes through TanStack Query hooks in `src/features/*/queries.js`, which own the query keys and cache invalidation.

## App structure

| Path                          | Purpose                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| `src/app/layouts/`            | Root layout with header navigation                                                         |
| `src/pages/`                  | Route screens: browse, item detail, report/edit, auth, dashboard                           |
| `src/features/auth/`          | Current-user query, login/register/logout hooks, `RequireAuth`                             |
| `src/features/items/`         | Item queries, categories, card, form, filters, URL search state                            |
| `src/features/claims/`        | Claim queries, claim form, finder review panel                                             |
| `src/features/profile/`       | Profile and saved-item queries (keyed by user id), save button, saved-item row             |
| `src/features/preferences/`   | `usePreferences` and `PreferencesSync` (account-synced preferences)                        |
| `src/features/recoveryCases/` | Lost item reports: queries, status rules, workflow hook, match list, form                  |
| `src/components/ui/`          | shadcn/ui components: button, badge, input, textarea, native select, field, label, spinner |
| `src/components/common/`      | App components built on them: `FormField`, `LoadingState`, empty and error states          |

| Route                 | Access      | Description                                                               |
| --------------------- | ----------- | ------------------------------------------------------------------------- |
| `/about`              | Public      | What Foundly is, how it works, live totals                                |
| `/`                   | Public      | Home: search box, categories, recently found items, how it works          |
| `/items`              | Public      | Items list: search, filter, sort and page found items (state in URL)      |
| `/items/:id`          | Public      | Item details. Claim it, or review claims if you found it                  |
| `/items/new`          | Signed in   | Report a found item                                                       |
| `/items/:id/edit`     | Finder only | Edit a listing                                                            |
| `/dashboard`          | Signed in   | Items I found and my claims                                               |
| `/profile`            | Signed in   | Account, activity stats, synced preferences, saved items                  |
| `/reports`            | Signed in   | Manage lost item reports: status filter, search, edit/close/reopen/delete |
| `/reports/new`        | Signed in   | Report a lost item                                                        |
| `/reports/:id`        | Owner only  | Report status, ranked matches, claim one, track outcome                   |
| `/reports/:id/edit`   | Owner only  | Edit a report (not once recovered)                                        |
| `/login`, `/register` | Public      | Authentication. Both accept `?next=` to return afterwards                 |
| `*`                   | Public      | Not found page, inside the layout; the URL is kept                        |

Every page except Home, Items, Offline and 404 is loaded on demand with `React.lazy` (see `src/App.jsx`), so the first load only downloads what the home page needs and the cached list still opens offline. Old search links on `/` (`/?q=…`) redirect to `/items` with the same query. `RootLayout` wraps the routes in `<Suspense>` (page spinner) and `RouteErrorBoundary` (shows a retry if a page's code fails to download). Deep links need the host to serve `index.html` for unknown paths (`vite preview` does).

Authentication: the signup form checks the email, a matching confirmation and the password rules (8+ characters, a number, a special character; mirrored from the backend in `features/auth/passwordRules.js`) with a live checklist, and server errors appear on the matching field or above the form. The session is checked on load (`AuthSync`) with a loading state and an error state with retry; protected routes (`RequireAuth`) redirect guests to `/login?next=…`; a `401` from any API call signs the app out.

Preferences (page size, card layout) are read from a Jotai atom everywhere. Guests' preferences stay in this browser. For signed-in users the atom is a cache of their account: `PreferencesSync` loads `/me/preferences` after login (on any device) and `usePreferences().update` saves changes back, restoring the account's value if saving fails. Profile queries include the user id in their keys, so cached data never crosses accounts on a shared browser.

The browse page keeps its search in the URL (see `src/features/items/searchParams.js`), so refresh, sharing and back/forward all work: `q`, `category`, `status` (`open` default, `returned`, `all`), `location`, `from`, `to`, `photo` (`yes`/`no`), `sort` (`found_on`, `created_at`, `title`), `order` (`asc`/`desc`), `page` and `limit` (12, 24 or 48). Defaults are left out of the URL, and invalid values fall back to them.

## PWA and offline

Foundly is an installable PWA (`vite-plugin-pwa`, configured in `vite.config.js`):

- **Manifest**: name, icons (64/192/512 and a maskable 512, generated from the logo by `pnpm generate-pwa-assets`), standalone display, theme colour and shortcuts.
- **Service worker** (Workbox, registered by `features/pwa/PwaUpdater`): precaches the app shell and every built file, including lazy page chunks, so all pages open offline after the first visit. Navigations fall back to `index.html`. When a new version is deployed, the user gets a "Reload" prompt.
- **Runtime caching**: public found-item data (`GET /api/v1/items` and `/items/{id}`) is network-first, so the last copy shows offline; item photos are cache-first. Private endpoints (`/me`, claims, reports, `/items/mine`) are never cached.
- **Offline UI**: a banner while offline and a "Back online" toast (`ConnectionStatus`); pages whose data isn't cached show the offline page (`OfflineNotice`, also at `/offline`) instead of an error or spinner. Queries try the network even offline so the cache can answer, and don't retry while offline; changes fail with a message rather than being queued.
- **Install**: an "Install app" button (footer and About page) appears when the browser offers installation.

`pnpm test:e2e` checks all of this in Chromium: manifest and icons, service worker and precache, Chrome's installability check, offline navigation with cached data, the offline page, reconnecting, and that private data isn't cached. By default it builds the app and serves it with `vite preview`; set `E2E_API_URL` to a running API that allows `http://localhost:4173` in `CORS_ORIGINS` and has the demo data seeded. To test a deployed site instead: `BASE_URL=https://your-site pnpm test:e2e` (optionally `E2E_EMAIL` / `E2E_PASSWORD`). Run `npx playwright install chromium` once first.

## Scripts

| Command                    | Description                                    |
| -------------------------- | ---------------------------------------------- |
| `pnpm dev`                 | Start the Vite development server              |
| `pnpm build`               | Create a production build in `dist/`           |
| `pnpm preview`             | Preview the production build                   |
| `pnpm lint`                | Run Oxlint                                     |
| `pnpm format`              | Format files with Prettier                     |
| `pnpm format:check`        | Check files with Prettier                      |
| `pnpm test`                | Run the Vitest suite once                      |
| `pnpm test:watch`          | Run Vitest in watch mode                       |
| `pnpm test:e2e`            | Playwright PWA/offline tests (see below)       |
| `pnpm generate-pwa-assets` | Regenerate app icons from `public/favicon.svg` |

## Project structure

```text
src/
├── app/
│   └── layouts/          Application layouts
├── pages/                Route-level pages
├── components/
│   ├── ui/               shadcn/ui components (generated, then owned)
│   └── common/           Shared application components
├── lib/                  `cn()` class name helper used by shadcn/ui
├── features/
│   ├── auth/             Authentication feature
│   ├── items/            Items feature
│   ├── secondary-entities/ Secondary entities feature
│   └── profile/          User profile feature
├── hooks/                Shared React hooks
├── services/             API clients and data access
├── store/                Jotai state
├── utils/                Shared utilities
└── styles/               Shared styles
```

Feature-specific components, hooks, and state should stay inside their feature folder. Only genuinely shared code belongs in the top-level folders.

## Styling and tooling

- **Tailwind CSS** is enabled through `@tailwindcss/vite` and imported in `src/index.css`.
- **shadcn/ui** components live in `src/components/ui/` (configured in `components.json`, JavaScript, `@/` alias to `src/`). Add more with `pnpm dlx shadcn@latest add <component>`. Their colours come from the CSS variables in `src/index.css`, which are mapped onto the app's brand palette (`--primary` is brand teal, `--ring` brand-500, `--border` the line colour). The app's own `text-muted` stays the secondary text colour, so shadcn's `muted` surface variable is intentionally not defined.
- **Local changes to generated components:** `Button` adds a `loading` prop and defaults to `type="button"`; `Badge` adds soft `success`, `warning` and `danger` variants; inputs, textareas and selects use a white (`bg-card`) background.
- **Oxlint** checks React rules and general JavaScript issues.
- **Prettier** handles formatting using the configuration in `.prettierrc.json`.
- **Prettier import sorting** groups React, third-party, and local imports, with blank lines between groups.

Run `pnpm lint` and `pnpm format:check` before submitting changes. From the repository root, use `pnpm format`, `pnpm format:check`, and `pnpm lint` to run both applications.
