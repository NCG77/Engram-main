# AGENTS.md

## Repository Overview

Engram is a monorepo containing two independently deployable applications:

- `engram-complete/` — React 18 + Vite 5 frontend SPA (Tailwind CSS, Styled Components, React Router v6).
- `Backend/` — Node.js + Express REST API (MongoDB/Mongoose, JWT auth, Groq AI, optional Pinecone vector memory).

## Node.js Runtime

- **Pinned version**: Node.js **22 LTS** (`.nvmrc` is set to `22`, and `engines.node` is set to `"22.x"` in `package.json`, `Backend/package.json`, and `engram-complete/package.json`).
- Use `nvm use` (or an equivalent version manager) before installing dependencies or running scripts so local, CI, and Vercel runtimes stay aligned.

## Local Development & Build Commands

Install dependencies in all three locations:

```bash
npm install
cd Backend && npm install
cd ../engram-complete && npm install
```

### Root (`package.json`)
- `npm start` — Runs both `Backend` (watch mode via `npm run dev`) and `engram-complete` (Vite dev server) concurrently using `concurrently`.
- `npm run server` — Runs `cd Backend && npm run dev`.
- `npm run client` — Runs `cd engram-complete && npm start`.

### Backend (`Backend/package.json`)
- `npm run dev` — Starts the Express API in development watch mode (`nodemon index.js`) on port `5000`.
- `npm start` — Starts the Express API in production mode (`node index.js`) without requiring `devDependencies`.

### Frontend (`engram-complete/package.json`)
- `npm start` — Starts the Vite dev server on port `5173`.
- `npm run build` — Builds the production bundle into `engram-complete/dist/`.
- `npm run lint` — Runs ESLint (`eslint . --ext js,jsx --report-unused-disable-directives --max-warnings 0`). Do not weaken or remove lint checks.
- `npm run preview` — Previews the production Vite build locally.

## Environment Configuration

- Backend: Copy `Backend/.env.example` to `Backend/.env` and populate `MONGO_URI`, `JWT_SECRET`, and `API` (or `GROQ_API_KEY`).
- Frontend: Copy `engram-complete/.env.example` to `engram-complete/.env` and set `VITE_REACT_APP_BACKEND_BASEURL=http://localhost:5000` (no trailing slash).

## Vercel Deployment Configuration

Deploy `engram-complete/` and `Backend/` as **separate Vercel projects**, each with its Vercel **Root Directory** configured to its respective subdirectory:

- **Frontend project** — Root Directory: `engram-complete`
  - Uses `engram-complete/vercel.json` to rewrite all routes (`/(.*)`) to `/index.html` for SPA client-side routing.
  - All Vite, Tailwind, PostCSS, and HTML configs live exclusively in `engram-complete/`.
- **Backend project** — Root Directory: `Backend`
  - Uses `Backend/vercel.json` with modern `rewrites` routing `/(.*)` to `/api`, served by the serverless entry point `Backend/api/index.js` (which exports the Express `app` from `Backend/index.js`).
  - `Backend/index.js` guards `app.listen(...)` with `if (require.main === module)` so serverless imports do not bind a port.
