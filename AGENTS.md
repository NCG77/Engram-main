# Engram Agent & Contributor Guide

This repository contains two application packages:

- `engram-complete/` — React + Vite frontend
- `Backend/` — Node.js + Express backend

## Runtime & Dependencies

CI runs on **Node.js 20 LTS** and installs dependencies cleanly from each package's lockfile:

```bash
cd engram-complete && npm ci
cd Backend && npm ci
```

No secrets or live database connections are required to run CI verification locally.

## Local Verification Commands (CI Parity)

The GitHub Actions workflow in `.github/workflows/ci.yml` runs two jobs (`frontend` and `backend`) on every pull request targeting `main`, push to `main`, and manual `workflow_dispatch`.

Run the exact same checks locally from the repository root:

```bash
# Run all CI checks in strict mode
npm run verify
```

Or run individual checks from the repository root:

```bash
# Frontend ESLint check (engram-complete)
npm run lint

# Frontend production build via Vite (engram-complete)
npm run build

# Backend JavaScript syntax check via node --check (Backend)
npm run check
```

Equivalent per-package commands matching the CI jobs directly:

```bash
# Frontend job (engram-complete/)
cd engram-complete
npm ci
npm run lint
npm run build

# Backend job (Backend/)
cd Backend
npm ci
npm run check
```

## Guardrails

- All CI checks run in strict mode and must fail on non-zero exit codes. Do not add `continue-on-error` to `.github/workflows/ci.yml` or weaken lint rules in `.eslintrc.cjs`.
- `Backend/package.json` intentionally retains its failing `test` placeholder (`echo "Error: no test specified" && exit 1`) until a real backend test suite is added; do not mask it with a no-op exit.
- Keep root `package.json` scripts, `.github/workflows/ci.yml`, and this `AGENTS.md` file in sync whenever CI checks change.
