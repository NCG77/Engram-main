# Contributing to Engram

Thank you for your interest in contributing to **Engram**. Every contribution—from bug fixes and UI improvements to documentation updates—helps make the project better.

Please read our [Code of Conduct](CODE_OF_CONDUCT.md) before participating.

---

## Repository Structure

- **`engram-complete/`** — React 18 + Vite 5 frontend SPA
- **`Backend/`** — Node.js + Express REST API (MongoDB/Mongoose, JWT auth, Groq AI)

---

## Getting Started

1. **Fork** the repository on GitHub and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/Engram-main.git
   cd Engram-main
   ```

2. **Install dependencies** in the root, backend, and frontend directories:
   ```bash
   npm install
   cd Backend && npm install
   cd ../engram-complete && npm install
   ```

3. **Configure environment variables**:
   - Create `Backend/.env` based on `Backend/.env.example` (`MONGO_URI`, `JWT_SECRET`, `API` / `GROQ_API_KEY`, `PORT`, and optional `FRONTEND_URL` / `GROQ_MODEL`).
   - Create `engram-complete/.env` with `VITE_REACT_APP_BACKEND_BASEURL=http://localhost:5000` (no trailing slash).
   - Never commit `.env` files, credentials, or API keys.

4. **Run locally** from the repository root:
   ```bash
   npm run start
   ```
   - Backend API: `http://localhost:5000`
   - Frontend dev server: `http://localhost:5173`

---

## Development Workflow

1. Create a descriptive feature or fix branch off `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Keep changes focused and modular. Preserve existing comments and match surrounding formatting and styling conventions (including scoped CSS for frontend components).
3. Verify your changes before opening a pull request:
   - **Frontend production build** (`engram-complete/`):
     ```bash
     cd engram-complete && npm run build
     ```
   - **Frontend lint** (`engram-complete/`):
     ```bash
     cd engram-complete && npm run lint
     ```
   - **Backend syntax check** (`Backend/`):
     Ensure all modified `.js` files pass `node --check <file>`.
   - **UI / Mobile check** (for UI changes):
     Verify desktop (`1280x800`) and mobile (`390x844`) layouts in the browser with no horizontal overflow or console errors.

---

## Commit & Pull Request Guidelines

- Follow **Conventional Commits** for commit messages:
  - `feat:` — new feature
  - `fix:` — bug fix
  - `docs:` — documentation changes
  - `style:` / `refactor:` — UI polish or code cleanup without behavioral regression
  - `chore:` — tooling, configuration, or dependency maintenance
- Fill out the [Pull Request Template](.github/PULL_REQUEST_TEMPLATE.md) completely, linking any related issue and summarizing verification steps.
- Do not include unrelated lockfile churn or generated build artifacts (`dist/`, `node_modules/`).

---

## Reporting Bugs & Requesting Features

- Check existing issues before opening a new one.
- Use the provided [Issue Templates](.github/ISSUE_TEMPLATE/) for bug reports and feature requests.
- For security vulnerabilities, **do not open a public issue**—follow our [Security Policy](SECURITY.md).
