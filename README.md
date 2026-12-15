# 𝙽𝚎𝚘 𝙰𝚒 | هوش مصنوعی نئو

React + TypeScript + Vite + Tailwind + Framer Motion, deployed on Vercel. Keys live server-side (env **or** the admin panel database).

## Admin panel — `https://YourAddress.vercel.app/admin`

Password-protected (`ADMIN_PASSWORD` env var). If that variable is not set, you can sign in with a user account whose `role = 'admin'`:

```sql
update public.users set role = 'admin' where username = 'your_username';
```

### What the panel controls

| Tab | Capability |
|---|---|
| **Dashboard** | Advanced stats: requests/chars/messages/users, 14-day chart, most-used models, active users (7d), avg response time |
| **Models** | **Unlimited providers** (API base URL + its own key, unlimited count — replaces the single env pair). Full model manager: show/hide, display name, sub-text (free/paid), tags, lock/unlock, **per-model prompt**, **copy model**, add manually or pick from the provider's live model list |
| **Announcements** | Admin-written messages with full Markdown (colour highlights, SVG icons, callouts, tables). Placements: startup modal, chat-top banner, empty-chat page, sidebar card, login screen. Show **once** (with "don't show again") or **every visit**, optional button + schedule (from/until) |
| **Prompt** | The **global system prompt** lives here now — no more editing code. Per-model prompts live in the Models tab and **fully replace** the global one for that model |
| **Users** | View users, disable **temporarily (until a date)** or **permanently**, re-enable, promote/demote admin, delete account (sessions are kicked immediately) |
| **Settings** | Maintenance mode (+ message), access code, Tavily key, image creation (provider + model), max output tokens, history/workspace budgets |
| **Audit log** | Every admin action is recorded |

All admin mutations go through `/api/admin` (HttpOnly session cookie, HMAC-signed, same-origin + rate-limited). API keys are never returned to the browser (masked, `••••1234`).

### Setup checklist

1. Run `supabase/schema.sql` (or `migrations/002` + `migrations/003`) in Supabase → SQL Editor.
2. Set `ADMIN_PASSWORD`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` in Vercel → redeploy.
3. Open `/admin` → Models tab → add your provider (base URL + key) → pick models → Save.
4. Optionally move image/search/tuning settings into the panel (Settings tab).

## Vercel environment variables

| Name | Status |
|---|---|
| `ADMIN_PASSWORD` | **required** — admin panel password |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | **required** — accounts + admin panel storage |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_PROVIDER_NAME`, `AI_MODELS` | fallback only — **safe to delete** once providers exist in the panel |
| `AI_IMAGE_MODEL`, `AI_IMAGE_BASE_URL`, `AI_IMAGE_API_KEY`, `AI_IMAGE_CHAT_MODEL` | **safe to delete** once image is configured in the panel |
| `TAVILY_API_KEY` | **safe to delete** once the key is stored in the panel |
| `AI_MAX_TOKENS`, `AI_CONTEXT_CHARS`, `AI_WORKSPACE_CHARS` | **safe to delete** once set in the panel (defaults: 16384 / 80000 / 120000) |
| `ACCESS_CODE` | **safe to delete** — the panel Settings tab has it |
| `NEO_*_URL` (website/telegram/instagram/x/github/youtube/discord) | keep — public About-page links |
| `NEO_DEBUG` | optional debugging |

After changing variables: **Redeploy**.

## Run locally
```bash
npm install
cp .env.example .env.local
npm i -g vercel && vercel dev
```

## Deploy
Push to GitHub → Import in Vercel (Framework: Vite) → add the variables above → Deploy.

## What's new in this update

1. **Answers no longer stop mid-sentence** — the server keeps continuing the answer when the provider stops early (even inside a code block), and the client auto-resumes dropped streams up to 4 attempts.
2. **ZIP output** — the AI can pack files: it lists files in a ` ```zip filename=archive.zip ` block and the app builds a real `.zip` (download card) from the conversation's files. Any missing file is flagged, never invented.
3. **Callouts fixed** — the stray `>` at the start of icon callouts (`> [!tip]`) is gone; Persian callout tags (`[!نکته]`, `[!هشدار]`…) now work too.
4. **Tables rebuilt** — one consistent table engine with 7 styles (compare / pros-cons / numeric / timeline / key-value / zebra / plain), correct alignment, and reliable auto-style detection.
5. **File cards fixed** — shorter code blocks (8+ lines) and any block with a filename tag reliably become downloadable file cards; workspace naming is now consistent between the renderer and the workspace.
6. Manual "add model ID" moved from the user model selector to the admin panel.

## Files
244 extensions, content-sniffed (the extension alone is never trusted): text/code/config, PDF, Word, Excel/ODS, PowerPoint, OpenDocument, EPUB, RTF, notebooks, ZIP-family archives (jar, mcpack, mcaddon, mrpack, apk, whl…) with Minecraft mod/plugin/pack detection, NBT (.nbt .dat .schem .litematic), gzip, images.

## Troubleshooting
- `/admin` says "needs Supabase" → `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` missing.
- `/api/models` returns `{"models":[]}` → add models in the panel, or set `AI_MODELS` / add a provider whose `/models` works.
- "web page instead of an API response" → the provider Base URL is wrong (must end in `/v1`).
- Registration says something went wrong → schema not run, or wrong service_role key (check Vercel function logs).

### Admin saves fail with "Something went wrong"
Older builds sent an empty string into `app_settings.updated_by` (a uuid column) when the admin logged in
with `ADMIN_PASSWORD` — PostgREST answered 400 (22P02) and every panel save returned 500.
Fixed in this version: the actor is sent as `null`, `db()` errors now carry the real PostgREST message,
and the panel shows the server detail after the generic text. No database change is needed.

### Google Gemini as a provider
The app detects Google hosts automatically and rewrites the URLs itself:
- Base URL: `https://generativelanguage.googleapis.com/v1beta` (or `…/v1beta/openai`) — both work; the version path is even optional.
- Key: a normal AI Studio key (`AIza…`). Model listing uses the native API with the `x-goog-api-key` header; chat goes through the OpenAI-compatible `/openai` layer with `Bearer`.
- `HTTP 401 "Expected OAuth 2 access token…"` means the old build called the native endpoint with Bearer — update to this version and the test button will pass.
