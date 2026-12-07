# First Assignment (Starter Task): Login Page Upgrade

**Goal**: As your first starter task, upgrade the Civic Zero Login Page (`signed-out`, `loading`, and `error` states in `apps/web`) to enterprise government UI standards while preserving the Cognito OAuth2 + PKCE contract in `apps/web/src/services/auth.ts`.

*(This starter task is intentionally scoped to a focused frontend PR so you can ship quickly and get familiar with the repo before taking on broader full-stack work.)*

---

## 1. Current Auth Flow (Do Not Break)

`apps/web/src/App.tsx` manages five UI states: `'local' | 'signed-in' | 'signed-out' | 'loading' | 'error'`.

1. **Bootstrap (`apps/web/src/services/auth.ts`)**:
   - `session()` calls `bootstrap()` once and caches the promise (`initialized`).
   - `bootstrap()` fetches `GET ${apiUrl}/api/auth/config`.
   - If `settings.enabled === false`, it returns `'local'`.
   - Otherwise it initializes `oidc-client-ts` `UserManager` against `https://cognito-idp.${settings.region}.amazonaws.com/${settings.userPoolId}` using:
     - `response_type: 'code'` (Authorization Code + PKCE)
     - `scope: 'openid email'`
     - `redirect_uri`: `new URL('/', window.location.origin).href`
     - `userStore`: `new WebStorageStateStore({ store: window.sessionStorage })`
   - **OAuth callback**: If `window.location.search` has `state` and (`code` or `error`), `bootstrap()` calls `manager.signinRedirectCallback()` and cleans the URL via `window.history.replaceState(null, '', home)`.
   - **Token check**: Reads `user.id_token` if present and `!user.expired`; returns `'signed-in'` or `'signed-out'`.
2. **Sign-in & Sign-out**:
   - `signIn()` calls `manager?.signinRedirect()` (redirects browser to Cognito Hosted UI).
   - `signOut()` clears `manager?.removeUser()`, resets `token = undefined`, and redirects to Cognito `/logout` (`client_id` + `logout_uri`).
3. **Current UI (`apps/web/src/App.tsx`)**:
   - `'local'` -> `<RouterProvider router={router} />`
   - `'signed-in'` -> Sign-out button + `<RouterProvider router={router} />`
   - `'signed-out' | 'loading' | 'error'` -> Minimal `<main>` block with `Sign in to your workspace` button, `role="status"` loading text, and `role="alert"` error text with retry.

**Contract rule**: Do **not** alter `auth.ts` OAuth/PKCE, `sessionStorage`, or Cognito `/logout` behavior.

---

## 2. Developing & Previewing Locally Without AWS

Because local dev defaults to `CIVIC_AUTH_MODE=local` (`session()` resolves to `'local'`), you will not see the login screen by default. Use this pattern so you can build and test all states offline:

1. **Extract a pure presentational component** (e.g., `apps/web/src/components/LoginScreen.tsx` or under `apps/web/src/features/shell/`):
   - Props: `state: 'signed-out' | 'loading' | 'error'`, `onSignIn: () => void`, `onRetry: () => void`.
   - Keep `App.tsx` responsible for `session()`, `signIn()`, and `signOut()`.
2. **Optional dev-only URL preview** in `App.tsx`:
   - Gate strictly behind `import.meta.env.DEV` so it is stripped from production builds:
     ```ts
     const previewAuth = import.meta.env.DEV
       ? new URLSearchParams(window.location.search).get('previewAuth')
       : null;
     ```
   - When `previewAuth` is `'signed-out'`, `'loading'`, or `'error'`, render `<LoginScreen>` with that state so you can inspect `http://localhost:5173/?previewAuth=signed-out` (and `loading` / `error`) live in the browser.
3. **Unit tests (Vitest + React Testing Library)**:
   - Add a `.test.tsx` file beside the component verifying `'signed-out'` (renders primary CTA and calls `onSignIn`), `'loading'` (`role="status"`), and `'error'` (`role="alert"` and calls `onRetry`).

---

## 3. Starter Task Scope & Import Rules

To keep your **first PR** focused and low-risk, restrict changes to the files below (these boundaries are for this starter task only, not permanent repo restrictions):

- **Allowed for this starter PR**:
  - `apps/web/src/App.tsx`
  - New presentational component & test under `apps/web/src/components/` (or `apps/web/src/features/shell/`)
  - `apps/web/src/constants/copy.ts` (if adding centralized UI copy)
- **Leave untouched in this starter PR**:
  - `apps/web/src/services/auth.ts` (do not change the OAuth/PKCE contract)
  - `apps/api/**`, `packages/core/**`, `infra/**`, `scripts/**`, `.github/workflows/**`
- **ESLint layer & alias rules (`eslint.config.js`)**:
  - **NEVER** import with `@/*` — ESLint errors with `Use a layer alias such as @components/ui/button or @utils/cn`.
  - Use layer aliases defined in `apps/web/tsconfig.app.json`: `@components/...`, `@constants/...`, `@services/...`, `@utils/...`, `@features/...`, `@navigation/...`.
  - Components (`apps/web/src/components/**`) cannot import `features`, `services`, `hooks`, `navigation`, or `config`. Keep `LoginScreen` pure and pass callbacks from `App.tsx`.

---

## 4. Enterprise Government UI Direction

- **Design System ("Signboard" tokens in `apps/web/src/index.css`)**:
  - Light theme only: `--color-paper` (`#F3F5F8`), `--color-panel` (`#FFFFFF`), `--color-ink` (`#15202E`), `--color-signboard` (`#0C4A8C`), `--color-ink-muted` (`#3F4A5A`), `--color-hairline` (`#D5DAE1`).
  - Typography: `Atkinson Hyperlegible Next` (UI), `Source Serif 4` (policy quotes), `Atkinson Hyperlegible Mono` (numbers).
  - Calm institutional craft (Singapore GovTech / SGDS discipline): clear hierarchy, generous whitespace, crisp borders, high legibility.
- **No AI slop**: No neon gradients, no glassmorphism/blur cards, no decorative floating blobs, no marketing hype.
- **No fake email/password inputs**: Authentication, sign-up, and password reset live in **Amazon Cognito Hosted UI** triggered by `signIn()`. Never render email, password, or "forgot password" form fields in the React app.
- **Accessibility (WCAG 2.1 AA+)**:
  - Contrast >= 4.5:1 for body text and >= 3:1 for controls.
  - Visible keyboard focus rings (`focus-visible`), semantic `<main>` / `<h1>`, `role="status"` on loading state, and `role="alert"` on error state.
  - Plain English copy explaining what Civic Zero does and what clicking "Sign in to your workspace" will do (redirect to the secure sign-in portal).
