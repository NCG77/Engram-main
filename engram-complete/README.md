# Engram Frontend (`engram-complete`)

React + Vite client application for **Engram**, providing the public landing page, authentication flows, private workspace hub, diary journal, AI companion chat, and policy pages.

## Tech Stack

- **Framework**: React 18, Vite 5 (`vite.config.js` configured on port `5173`)
- **Routing**: `react-router-dom` v6 with lazy-loaded route components (`src/App.jsx`)
- **Styling**: Component-scoped CSS (`LandingPage.css`, `new_page.css`, `Policies.css`, `auth/styles.css`, `ChatInterface.css`, `DiaryApp.css`), Tailwind CSS, and `styled-components`
- **Fonts**:
  - `CoolFont` (`Dune_Rise.ttf`) preloaded in `index.html` from `/fonts/Dune_Rise.ttf` (`public/fonts/Dune_Rise.ttf`)
  - `Lora` and `Plus Jakarta Sans` loaded via Google Fonts (`index.html`, `src/index.css`)
  - `Inter` loaded in `src/components/auth/styles.css`

## Quick Start

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `engram-complete/.env` with the backend base URL:

   ```env
   VITE_REACT_APP_BACKEND_BASEURL=http://localhost:5000
   ```

3. Start the development server:

   ```bash
   npm start
   ```

   Opens at [http://localhost:5173](http://localhost:5173).

## Available Scripts

| Script            | Command                                                                     | Description                                    |
| :---------------- | :-------------------------------------------------------------------------- | :--------------------------------------------- |
| `npm start`       | `vite`                                                                      | Starts the Vite dev server on port `5173`      |
| `npm run build`   | `vite build`                                                                | Produces the production build in `dist/`       |
| `npm run lint`    | `eslint . --ext js,jsx --report-unused-disable-directives --max-warnings 0` | Lints JS/JSX files with zero-warning threshold |
| `npm run preview` | `vite preview`                                                              | Serves the production build locally            |

## Routes (`src/App.jsx`)

- `/` — `LandingPage` (guest-only; redirects authenticated users to `/new_page`)
- `/auth` — `Auth` sign-in / sign-up (guest-only; redirects to `/new_page`)
- `/forgot-password` — `ForgotPassword` (guest-only)
- `/reset-password` — `ResetPassword` (public, reads `?token=...`)
- `/new_page` — `NewPage` workspace hub linking to Replica and Diary (protected)
- `/chat` — `ChatInterface` AI companion conversation and quality metrics (protected)
- `/diary` — `DiaryApp` personal journaling and aura updates (protected)
- `/privacy-policy` — `PrivacyPolicy` (public)
- `/terms-of-service` — `TermsOfService` (public)
- `*` — Catch-all redirect to `/new_page` when authenticated or `/` when logged out

## Styling & Layout Notes

- **`LandingPage`**: Renders the hero `Logo.jpg` image inside `.hero-hands-stage` directly below the `Engram` headline (`loading="eager"`, `decoding="sync"`, `fetchPriority="high"`), followed by the 3-step OCEAN process sections, FAQ accordion, and footer.
- **Auth (`src/components/auth/styles.css`)**: Styles are scoped to `.auth-page-wrapper` and `.overlay-panel p` to avoid overriding global `html`, `body`, or `p` styles on other routes.
- **Workspace (`src/components/new_page/new_page.css`) & Policies (`src/components/policies/Policies.css`)**: Responsive breakpoints adapt navigation, typography, and cards for mobile viewports without horizontal overflow (`overflow-x: hidden`).
