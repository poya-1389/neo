# 𝙽𝚎𝚘 𝙰𝚒 | هوش مصنوعی نئو

React + TypeScript + Vite + Tailwind + Framer Motion, deployed on Vercel. API keys live only in server environment variables.

## Environment variables (Vercel → Settings → Environment Variables)
| Name | Required | Purpose |
|---|---|---|
| `AI_API_KEY` | yes | Provider key (server only, never `VITE_`) |
| `AI_BASE_URL` | yes | OpenAI-compatible endpoint, ending in `/v1` |
| `AI_MODELS` | optional | Comma-separated model IDs when the provider's `/models` list is empty |
| `AI_MAX_TOKENS` | optional | Max tokens per answer (default 8192) |
| `TAVILY_API_KEY` | optional | Enables general web search + page reading. Weather, time, currency, Wikipedia and calculator work without it |
| `AI_IMAGE_MODEL` | optional | Enables image creation (OpenAI-compatible `/images/generations`); optional `AI_IMAGE_BASE_URL`, `AI_IMAGE_API_KEY` |
| `AI_CONTEXT_CHARS` | optional | Max history characters per request (default 80000) |
| `SUPABASE_URL` | for accounts | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | for accounts | Supabase **service_role** key (server only, secret) |
| `ACCESS_CODE` | optional | Extra shared code; not needed once accounts are enabled |
| `NEO_WEBSITE_URL`, `NEO_TELEGRAM_URL`, `NEO_INSTAGRAM_URL`, `NEO_X_URL`, `NEO_GITHUB_URL`, `NEO_YOUTUBE_URL`, `NEO_DISCORD_URL` | optional | Public links shown on the About page (only valid https URLs appear) |

After changing variables: **Redeploy**.

## Core role / system prompt
`server/ai/system-prompt.js` — replace the `[TODO …]` string. Users can never see or change it.

## Run locally
```bash
npm install
cp .env.example .env.local
npm i -g vercel && vercel dev
```

## Deploy
Push to GitHub → Import in Vercel (Framework: Vite) → add the variables above → Deploy.

## Troubleshooting
- `/api/models` returns `{"models":[]}` → set `AI_MODELS`.
- "web page instead of an API response" → `AI_BASE_URL` is wrong (needs `/v1`).
- Long answers cut off → raise `AI_MAX_TOKENS`; functions are allowed 60 s (`vercel.json`).
- Web search button disabled → `TAVILY_API_KEY` missing.
- Sign-in screen never appears → `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` missing (app runs in guest mode).
- Registration says something went wrong → `schema.sql` not run, or wrong service_role key (check Vercel function logs).

## Accounts & database (Supabase Free)
1. Create a project at supabase.com (Free plan).
2. SQL Editor → paste and run `supabase/schema.sql`.
3. Project Settings → API: copy **Project URL** → `SUPABASE_URL`, and the **service_role** key → `SUPABASE_SERVICE_ROLE_KEY` (Vercel env, never in code or `VITE_`).
4. Redeploy. Once both variables exist, sign-in is required and conversations are stored per account; without them the app runs without accounts.

How it works: usernames + passwords are handled by Neo's own server (scrypt-hashed passwords, random session tokens stored hashed, HttpOnly/Secure/SameSite cookies, 5-failure lockout, rate limits). The browser never talks to the database; RLS is enabled with no policies, so public keys can access nothing. Up to 3 accounts can be signed in at once.

## Delete these old files if they still exist in your repo
`api/chat.ts`, `api/models.ts`, `api/chat.js`, `src/pages/Agent.tsx`

## What the Agent uses
Best source first, fallback only if empty: weather (Open-Meteo), time, currency (reference rates), Wikipedia, web search (Tavily), page reader (Tavily Extract), calculator. At most 5 sources (8 in Agent).

## Files
244 extensions, content-sniffed (the extension alone is never trusted): text/code/config, PDF, Word, Excel/ODS, PowerPoint, OpenDocument, EPUB, RTF, notebooks, ZIP-family archives (jar, mcpack, mcaddon, mrpack, apk, whl…) with Minecraft mod/plugin/pack detection, NBT (.nbt .dat .schem .litematic), gzip, images.

## Running code
JavaScript and Python run in the user's browser (Web Worker / Pyodide from jsDelivr) — never on the server. The Neo Terminal works on attached files.

## What's new in this version
- **Workspace (per-conversation memory)**: every file you attach or Neo creates is kept with versions (mario.html v1, v2, …) and sent to the AI on every turn, so it edits the real current file instead of rewriting from memory. File cards use the same filename the AI mentions in its text.
- **No artificial limit + Continue**: long answers and code files auto-continue seamlessly (even inside a code block); if the time budget or a connection break stops it, a **Continue** button resumes exactly where it stopped. Mid-stream hiccups are retried automatically.
- **Plugins menu** (Web search, Image creation, Terminal) — both plugins are ON by default for Chat and Agent.
- **Image creation**: via `AI_IMAGE_MODEL` (OpenAI-compatible /images/generations) or, if not set, the selected chat model's own image output (`modalities`). Optional `AI_IMAGE_CHAT_MODEL`.
- **Richer answers**: colour highlights `{{green|text}}`, SVG-icon callouts `> [!warning]`, table styles `{{table:compare}}`, section dividers, source chips with favicons, inline photos beside each section (verified to load), follow-up question/suggestion cards, live research timeline.

## Admin panel — prepared
Run `supabase/migrations/002_admin_ready.sql` once. It adds `users.role`/`users.disabled`, `app_settings`, `usage_events`, `audit_log`. The server already honours disabled accounts and a `maintenance` setting (`app_settings` key `maintenance` → `{"enabled":true}`), and logs one `usage_events` row per AI request (sizes only, never content). Make yourself admin: `update public.users set role = 'admin' where username = 'you';`
