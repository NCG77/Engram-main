# Agent Instructions

## Frontend (`engram-complete/`)

The React + Vite frontend lives in `engram-complete/` along with its ESLint configuration (`engram-complete/.eslintrc.cjs`).

Before committing frontend changes, run the following checks inside `engram-complete/`:

```bash
cd engram-complete
npm run lint
npm run build
```

- `npm run lint` runs ESLint with `--max-warnings 0` and must pass with zero errors and zero warnings.
- `npm run build` verifies that the Vite production bundle compiles cleanly.
