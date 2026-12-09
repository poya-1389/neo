# 𝙽𝚎𝚘 𝙰𝚒 | هوش مصنوعی نئو

React + TypeScript + Vite + Tailwind + Framer Motion, deployed on Vercel. API keys live only in server environment variables.

## Environment variables (Vercel → Settings → Environment Variables)
| Name | Required | Purpose |
|---|---|---|
| `AI_API_KEY` | yes | Provider key (server only, never `VITE_`) |
| `AI_BASE_URL` | yes | OpenAI-compatible endpoint, ending in `/v1` |
| `AI_MODELS` | optional | Comma-separated model IDs when the provider's `/models` list is empty |
| `AI_MAX_TOKENS` | optional | Max tokens per answer (default 8192) |
| `TAVILY_API_KEY` | optional | Enables web search and Agent research |
| `ACCESS_CODE` | recommended | Visitors must enter it once; protects your credit |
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
