# 🧠 Engram

Engram is a personalized AI-powered companion and journaling application that builds a digital reflection of your personality by analyzing diary entries using the OCEAN framework. It consists of a React + Vite frontend (`engram-complete/`) and a Node.js + Express backend (`Backend/`).

---

## 🚀 Features

- 🔐 User authentication (Sign Up, Sign In, Forgot/Reset Password via JWT)
- 📓 Private diary journaling (`/diary`) with OCEAN personality trait extraction
- 💬 AI-powered Replica chat (`/chat`) with memory grounding and response quality metrics
- 🛡️ Legal & policy pages (`/privacy-policy`, `/terms-of-service`)
- 📱 Responsive, mobile-safe UI with scoped component stylesheets and preloaded display typography
- 📦 Unified local startup from the repository root using `concurrently`

---

## 🧑‍💻 Technologies Used

- **Frontend**: React 18, Vite 5, React Router DOM v6, Tailwind CSS, Styled Components, component-scoped CSS
- **Typography**: `Dune_Rise.ttf` (`CoolFont`, preloaded from `/fonts/Dune_Rise.ttf`), Google Fonts (`Lora`, `Plus Jakarta Sans`, `Inter`)
- **Backend**: Node.js, Express, JWT (`jsonwebtoken`), MongoDB / Mongoose, Express Rate Limit
- **AI & Vector Memory**: Groq API (model configurable via `GROQ_MODEL`, default `openai/gpt-oss-20b`), Pinecone (optional vector memory)
- **Storage**: `localStorage` (`token`, `userName`) on client; MongoDB for users, diary entries, sessions, aura profiles, and evaluations
- **Dev Tooling**: `concurrently`, `nodemon`, `eslint`

---

## 🛠 Setup Instructions

### Prerequisites

- **Node.js 22 LTS** (pinned via `.nvmrc` and `engines.node: "22.x"` across root, `Backend/`, and `engram-complete/`). If you use `nvm`, run `nvm use` from the repository root.

### 1. Clone the repository

```bash
git clone https://github.com/your-username/engram.git
cd engram
```

### 2. Install dependencies

```bash
npm install        # root level (for concurrently)

cd Backend
npm install        # backend dependencies

cd ../engram-complete
npm install        # frontend dependencies
```

### 3. Environment Variables

#### Backend (`Backend/.env`)

See `Backend/.env.example`:

```env
MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/engram
JWT_SECRET=your_super_secret_jwt_key_here_for_local_dev
API=your_groq_api_key_here          # or GROQ_API_KEY
PORT=5000

# Optional
PINECONE_API_KEY=your_pinecone_api_key_here
FRONTEND_URL=http://localhost:5173
GROQ_MODEL=openai/gpt-oss-20b
```

#### Frontend (`engram-complete/.env`)

See `engram-complete/.env.example`:

```env
VITE_REACT_APP_BACKEND_BASEURL=http://localhost:5000
```

---

## 🧪 Running the App

From the root directory:

```bash
npm run start
```

This runs both servers concurrently:

- **Backend** (`Backend/`): Express server via `nodemon index.js` on port `5000` (`http://localhost:5000`)
- **Frontend** (`engram-complete/`): Vite dev server via `vite` on port `5173` (`http://localhost:5173`)

---

## 📌 Available Scripts

In the project root (`package.json`):

```json
"scripts": {
  "start": "concurrently \"npm run server\" \"npm run client\"",
  "server": "cd Backend && npm run dev",
  "client": "cd engram-complete && npm start"
}
```

In `Backend/package.json`:

- `npm start` — Starts the Express API in production mode (`node index.js`)
- `npm run dev` — Starts the Express API in development watch mode (`nodemon index.js`)

In `engram-complete/package.json`:

- `npm start` — Starts the Vite dev server (`http://localhost:5173`)
- `npm run build` — Builds the production bundle (`dist/`)
- `npm run lint` — Runs ESLint on `.js` and `.jsx` files (`--max-warnings 0`)
- `npm run preview` — Previews the production build locally

---

## ☁️ Vercel Deployment

Deploy the frontend and backend as **two separate Vercel projects** from this repository, configuring each project's **Root Directory** in Vercel:

- **Frontend (`engram-complete`)**:
  - **Root Directory**: `engram-complete`
  - **Runtime**: Node.js `22.x` (from `engram-complete/package.json`)
  - **Routing**: `engram-complete/vercel.json` rewrites all paths (`/(.*)`) to `/index.html` for SPA routing.
  - **Environment Variable**: Set `VITE_REACT_APP_BACKEND_BASEURL` to your deployed backend URL (without a trailing slash).
- **Backend (`Backend`)**:
  - **Root Directory**: `Backend`
  - **Runtime**: Node.js `22.x` (from `Backend/package.json`)
  - **Routing**: `Backend/vercel.json` rewrites `/(.*)` to `/api`, handled by the serverless entry point `Backend/api/index.js` exporting the Express app from `Backend/index.js`.
  - **Environment Variables**: Configure `MONGO_URI`, `JWT_SECRET`, `API` (or `GROQ_API_KEY`), `FRONTEND_URL`, and optional `PINECONE_API_KEY` / `GROQ_MODEL`.

---

## 🗺️ Routes & API Overview

### Frontend Routes (`engram-complete/src/App.jsx`)

| Route | Access | Component |
| :--- | :--- | :--- |
| `/` | Guest only (redirects to `/new_page` when authenticated) | `LandingPage` |
| `/auth` | Guest only (redirects to `/new_page` when authenticated) | `Auth` |
| `/forgot-password` | Guest only (redirects to `/new_page` when authenticated) | `ForgotPassword` |
| `/reset-password` | Public | `ResetPassword` |
| `/new_page` | Protected (redirects to `/` when unauthenticated) | `NewPage` (Workspace hub) |
| `/chat` | Protected (redirects to `/` when unauthenticated) | `ChatInterface` (Replica) |
| `/diary` | Protected (redirects to `/` when unauthenticated) | `DiaryApp` (Journal) |
| `/privacy-policy` | Public | `PrivacyPolicy` |
| `/terms-of-service` | Public | `TermsOfService` |

### Backend API Prefixes (`Backend/index.js`)

- `GET /` — Health check (`{ "message": "Engram API is running successfully! 🚀" }`)
- `/api/users` — Registration, login, and password reset
- `/api/diary` — Diary CRUD operations
- `/api/aura` — Personality/aura profile updates and queries
- `/api/chat` — AI companion conversation endpoints
- `/api/sessions` — Chat session management
- `/api/reviews` — User feedback on replies
- `/api/accuracy` — Twin quality and evaluation metrics

---

## 🎨 Fonts & Styling

- **`engram-complete/index.html`** preloads `/fonts/Dune_Rise.ttf` (`engram-complete/public/fonts/Dune_Rise.ttf`) and loads `Lora` and `Plus Jakarta Sans` from Google Fonts.
- Component stylesheets are scoped to their containers (`LandingPage.css`, `new_page.css`, `Policies.css`, `auth/styles.css`) to avoid cross-route style leakage, with responsive breakpoints for tablet and mobile viewports.

---

## 🐛 Troubleshooting

- **Port in use (`EADDRINUSE`)**: Ensure port `5000` (backend) and port `5173` (Vite frontend) are free.
- **CORS errors**: Confirm `FRONTEND_URL` in `Backend/.env` matches your frontend origin (`http://localhost:5173` and `http://localhost:3000` are allowed by default).
- **Frontend API requests failing**: Ensure `VITE_REACT_APP_BACKEND_BASEURL` is set in `engram-complete/.env` (without a trailing slash).

## 📄 License
The project comes under MIT License.

