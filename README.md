# Alberta AI Gateway

A full-stack showcase application for Alberta-focused tourism, culture, and travel experiences. The **client** is a React 19 application built with Vite and Tailwind CSS (Framer Motion, Lucide icons, Google Model Viewer for 3D assets). The **server** is a Node.js Express API that orchestrates AI features (OpenAI and Google Gemini), optional weather and events integrations, Whisper-based speech transcription, and user accounts backed by MongoDB.

The project is designed to deploy the frontend separately from the backend (for example frontend on Netlify or Vercel, API on Render or similar). Production URLs are referenced in server CORS configuration; local development commonly uses `http://localhost:5173` or `http://localhost:5174` for Vite and `http://localhost:5001` for the API.

---

## Repository layout

| Path | Role |
|------|------|
| `client/` | React SPA: trip planner UX, thematic sections, chat, authentication UI, integrations with `/api/*` routes |
| `server/` | Express API (`index.js`): auth, itineraries, planners, Gemini wrapper, transcription, weather, events |
| `.gitattributes` | Line-ending and text handling for Git |

There is **no root `package.json`**. Install and run **`client`** and **`server`** as two separate npm projects.

---

## Architecture overview

```
Browser (React + Vite)
        |
        |  HTTPS / JSON / multipart (transcribe)
        v
Express API (CORS-gated origins)
        |
        +-- MongoDB Atlas (collections: groups, guides, itineraries, users in database `alberta`)
        +-- OpenAI (chat completions, DALL-E style images via configured route, Whisper via REST, TTS)
        +-- Google Gemini (text via Generative Language API)
        +-- Optional: OpenWeatherMap, Ticketmaster Discovery API
```

- **JWT** protects routes such as `/api/me` and saved plans under `/api/my-plans`.
- **Passwords** are hashed with bcrypt before storage.
- **Large payloads** (`express.json` limit ~15 MB) support media-related flows where applicable.

---

## Prerequisites

- **Node.js** 18 or newer (recommended: current LTS) for native `fetch` support on the server
- **MongoDB** connection string for the `users`, `groups`, `guides`, and `itineraries` collections used by `server/index.js`
- API keys according to the environment section below

---

## Environment variables (server)

Create `server/.env` (never commit real secrets). The server warns on startup if critical variables are missing.

| Variable | Purpose |
|---------|---------|
| `MONGODB_URI` | Connection string for MongoDB |
| `OPENAI_API_KEY` | Chat, TTS, image generation route, Whisper transcription |
| `GEMINI_KEY` | Google Gemini text generation (`/api/gemini-text`) |
| `JWT_SECRET` | Signing and verifying Bearer tokens |
| `OPENWEATHER_API_KEY` | Optional: weather snippets in planner and `/api/weather` |
| `TICKETMASTER_API_KEY` | Optional: Alberta events listing in `/api/events` |
| `PORT` | Optional; defaults to **5001** if unset |

Missing optional keys degrade specific features gracefully (for example mocked or empty event lists) rather than stopping the entire process.

---

## Local development

### 1. Install dependencies

From the repository root:

```bash
cd server && npm install
cd ../client && npm install
```

### 2. Configure API base URL on the client

The React app resolves the backend with a **`API` constant** in `client/src/App.jsx`. Point it at your running server:

- **Local backend:** use `http://localhost:5001`
- **Hosted backend:** use your deployed API origin (HTTPS)

If you use **`client/src/components/Chatbot.jsx`**, keep its **`API`** value consistent with `App.jsx` so the standalone chat hits the same host.

Then start the backend (from `server/`):

```bash
npm run dev    # nodemon for auto-restart
```

And the frontend (from `client/`):

```bash
npm run dev    # Vite dev server (default http://localhost:5173 )
```

Ensure the **`API`** URL is allowed by server CORS, or requests from your dev origin will be rejected. Allowed origins include `http://localhost:5173` and `http://localhost:5174`, plus documented production origins and `--*.vercel.app` previews.

### 3. Production build (client only)

```bash
cd client && npm run build
```

Output is emitted to `client/dist/`. Serve that folder with any static host. Point the SPA at the same **`API`** base URL your users will call at runtime.

```bash
cd client && npm run preview    # smoke-test production build locally
```

---

## Server API summary

All routes are mounted on the Express app; path prefix **`/api`** unless noted below.

### Health

- **`GET /api/health`** — returns `{ ok, env }` for uptime checks.

### AI and media

- **`POST /api/plan`** — body: `{ prompt, lang, city, dates }`; returns AI-generated itinerary JSON plus optional weather summary.
- **`POST /api/chat`** — Alberta-focused chat; body includes `messages` and `lang`.
- **`POST /api/gemini-text`** — wraps Gemini with `{ systemPrompt, userQuery }`.
- **`POST /api/gemini-image`** — image generation backed by OpenAI Images (see implementation in server).
- **`POST /api/tts`** — text-to-speech; returns MP3 as base64 data URL.
- **`POST /api/transcribe`** — multipart audio upload through Whisper-compatible endpoints (`translate` vs language-aware paths supported).

### Data and integrations

- **`GET /api/weather`** — Banff weather via OpenWeather (falls back on error).
- **`GET /api/events`** — Alberta events via Ticketmaster Discovery (falls back on error).
- **`GET /api/privacy`** — static privacy policy snippets for UX copy.

### Social and grouping

- **`POST /api/group/join`** — join or create a travel group keyed by destination and date; returns group state and a demo guide stub when needed.

### Authentication (JWT)

- **`POST /api/signup`** — register; returns Bearer token + user stub.
- **`POST /api/login`** — authenticate; returns token.
- **`GET /api/me`** — Bearer required; returns current user (password excluded).

### Saved itineraries

- **`POST /api/my-plans`** — Bearer required; persists a generated plan (`plan`, `weatherNote`).
- **`GET /api/my-plans`** — Bearer required; lists saved plans for the user.

Method and body conventions follow JSON for most routes except **`/api/transcribe`**, which expects `multipart/form-data` with field `file`.

---

## Frontend highlights

- **Tabbed UX** combining trip planning, thematic content (culture, trade, education, sports, tourism), Gemini-assisted creative prompts, imagery, accessibility-oriented choices, dark mode, and internationalization-ready language toggles wired to API payloads.
- **Axios** for HTTP; auth token stored client-side where implemented and sent as `Authorization: Bearer <token>` for protected routes.

Content structures for informational sections appear in **`client/src/content/albertaContent.js`** alongside larger configuration inside **`App.jsx`**.

---

## CORS behavior

The server restricts browser origins unless:

- No `Origin` header (non-browser tools)
- Origin is in an allowlist (`alberta-ai.netlify.app`, `alberta-ai-gateway.vercel.app`, localhost dev ports listed in code)
- Origin ends with **`.vercel.app`** for preview deployments

Misconfigured frontend URLs show as blocked origins in server logs (`BLOCKED BY CORS`).

---

## Troubleshooting

- **MongoDB connection errors:** verify `MONGODB_URI`, network access, and that the Atlas IP allowlist includes your deployment (or use `0.0.0.0/0` only for demos with caution).
- **401 on `/api/me` or `/api/my-plans`:** token expired (default TTL one hour per implementation) or wrong `JWT_SECRET`.
- **`gemini-text` failures:** confirm `GEMINI_KEY` and that the Gemini model named in server code matches an available Google AI model for your account.
- **Empty events or stale weather:** check optional Ticketmaster and OpenWeather keys and API quotas.

---

## License

The `server` package declares **ISC** in `server/package.json`. Confirm licensing for your deployment if this repository is reused or forked.

---

## Links

- Repository: [github.com/Tarunk1109/alberta-ai-gateway](https://github.com/Tarunk1109/alberta-ai-gateway)
