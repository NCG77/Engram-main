# AGENTS.md

Canonical local setup and verification commands for human contributors and coding agents working in the Engram repository.

## Repository Layout

- Root (`/`): Shared tooling (`husky`, `lint-staged`, `prettier`, `concurrently`) and unified verification scripts.
- `Backend/`: Node.js + Express API using CommonJS (`require()`), with an isolated `Backend/.eslintrc.cjs` (`root: true`).
- `engram-complete/`: React 18 + Vite 5 frontend using ESM (`"type": "module"`), with `engram-complete/.eslintrc.cjs` (`root: true`).

## Installing Dependencies

Run from the repository root:

```bash
npm install
npm --prefix Backend install
npm --prefix engram-complete install
```

Running `npm install` at the repository root executes the `prepare` script (`husky`) and automatically activates `.husky/pre-commit`.

## Local Verification Commands

Run all commands from the repository root unless noted otherwise.

### Lint Everything (Frontend + Backend)

```bash
npm run lint
```

Runs both `npm run lint:frontend` and `npm run lint:backend` in strict mode (`--max-warnings 0`), exiting non-zero on any error or warning.

### Lint Frontend Only

```bash
npm run lint:frontend
```

Equivalent to:

```bash
cd engram-complete && npm run lint
```

### Lint Backend Only

```bash
npm run lint:backend
```

Equivalent to:

```bash
cd Backend && npm run lint
```

### Check Formatting (Prettier)

```bash
npm run format:check
```

### Auto-Format Repository (Prettier)

```bash
npm run format
```

### Build Frontend Production Bundle

```bash
npm --prefix engram-complete run build
```

## Pre-Commit Hooks

- `.husky/pre-commit` runs `npx lint-staged` on staged files before every commit.
- Staged `Backend/**/*.js` files are formatted with Prettier and checked with Backend ESLint (`--max-warnings 0`).
- Staged `engram-complete/**/*.{js,jsx}` files are formatted with Prettier and checked with Frontend ESLint (`--max-warnings 0`).
- Staged JSON, Markdown, CSS, HTML, CJS, MJS, and root config JS files are formatted with Prettier.
- Do not bypass hooks with `--no-verify` or weaken/disable ESLint rules to silence errors.
