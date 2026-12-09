// Shared server helpers (used by api/chat.js, api/agent.js, api/models.js)
const ROLES = new Set(['user', 'assistant'])
const hits = new Map() // best-effort per-instance limiter

export function guard(req, res, method) {
  if (req.method !== method) { res.status(405).json({ error: 'Method not allowed' }); return false }
  if (!process.env.AI_API_KEY) { res.status(500).json({ error: 'AI_API_KEY is not configured on the server.' }); return false }
  const code = process.env.ACCESS_CODE
  if (code && req.headers['x-access-code'] !== code) { res.status(401).json({ error: 'Invalid or missing access code.' }); return false }
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim()
  const now = Date.now(); const a = (hits.get(ip) || []).filter((t) => now - t < 60000); a.push(now); hits.set(ip, a)
  if (hits.size > 5000) hits.clear()
  if (a.length > 40) { res.status(429).json({ error: 'Too many requests. Please wait a moment.' }); return false }
  return true
}
export const base = () => (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
export const maxTokens = () => { const n = parseInt(process.env.AI_MAX_TOKENS || '', 10); return n > 0 && n <= 64000 ? n : 8192 }
export const searchEnabled = () => !!process.env.TAVILY_API_KEY

export function cleanMessages(raw) {
  if (!Array.isArray(raw)) return null
  const m = raw.filter((x) => x && x.role !== 'system') // clients can never inject system messages
  if (!m.length || m.length > 200) return null
  for (const x of m) if (!ROLES.has(x.role) || !(typeof x.content === 'string' || Array.isArray(x.content))) return null
  return m
}
export const modelOf = (b) => (typeof b.model === 'string' && b.model && b.model.length <= 120 ? b.model : null)
export const tempOf = (b) => (typeof b.temperature === 'number' && b.temperature >= 0 && b.temperature <= 2 ? b.temperature : 0.7)
export const textOf = (c) => (typeof c === 'string' ? c : (c || []).filter((p) => p?.type === 'text').map((p) => p.text).join(' '))

export function context(b) {
  let tz = 'UTC'; try { new Intl.DateTimeFormat('en', { timeZone: b.tz }); tz = b.tz } catch { /* keep UTC */ }
  const now = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'long', timeZone: tz }).format(new Date())
  const name = typeof b.userName === 'string' ? b.userName.replace(/[\r\n]/g, ' ').slice(0, 40) : ''
  return `Current date and time: ${now} (timezone ${tz}).${name ? ` The user's name is ${name}.` : ''} You are running inside the Neo Ai app.`
}

export const provider = (body, signal) => fetch(`${base()}/chat/completions`, {
  method: 'POST', headers: { Authorization: `Bearer ${process.env.AI_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal
})

export async function failure(up) {
  const txt = await up.text()
  if (/^\s*<(!doctype|html)/i.test(txt)) return `The provider returned a web page (HTTP ${up.status}) instead of an API response. AI_BASE_URL is probably wrong: it must be the API endpoint (usually ending in /v1).`
  try { const j = JSON.parse(txt); return j.error?.message || j.message || txt.slice(0, 400) } catch { return txt.slice(0, 400) || 'Provider error' }
}

export async function tavily(query) {
  const r = await fetch('https://api.tavily.com/search', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.TAVILY_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: String(query).slice(0, 300), max_results: 5, search_depth: 'basic' }), signal: AbortSignal.timeout(15000)
  })
  if (!r.ok) throw new Error(`Search failed (HTTP ${r.status})`)
  const j = await r.json()
  return (j.results || []).map((x) => ({ title: String(x.title || '').slice(0, 160), url: String(x.url || ''), snippet: String(x.content || '').slice(0, 700) })).filter((x) => /^https?:\/\//.test(x.url))
}
