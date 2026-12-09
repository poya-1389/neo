import { CORE_SYSTEM_PROMPT, AGENT_SYSTEM_PROMPT } from '../server/ai/system-prompt.js'

const ROLES = new Set(['user', 'assistant'])
const hits = new Map() // best-effort per-instance limiter; use a shared store (e.g. Upstash) for strict limits
function limited(ip) {
  const now = Date.now(); const a = (hits.get(ip) || []).filter((t) => now - t < 60000)
  a.push(now); hits.set(ip, a); if (hits.size > 5000) hits.clear()
  return a.length > 40
}

function bad(res, code, error) {
  return res.status(code).json({ error })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return bad(res, 405, 'Method not allowed')
  const key = process.env.AI_API_KEY
  if (!key) return bad(res, 500, 'AI_API_KEY is not configured on the server.')
  const code = process.env.ACCESS_CODE
  if (code && req.headers['x-access-code'] !== code) return bad(res, 401, 'Invalid or missing access code.')

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim()
  if (limited(ip)) return bad(res, 429, 'Too many requests. Please wait a moment.')
  const b = req.body
  if (!b || typeof b !== 'object') return bad(res, 400, 'Invalid JSON body.')
  const { model, temperature, max_tokens, stream, mode } = b
  // Clients can never inject system messages: the server owns the system prompt.
  const messages = Array.isArray(b.messages) ? b.messages.filter((m) => m && m.role !== 'system') : null
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 200) return bad(res, 400, 'messages must be a non-empty array (max 200).')
  for (const m of messages) {
    if (!m || !ROLES.has(m.role) || !(typeof m.content === 'string' || Array.isArray(m.content))) return bad(res, 400, 'Invalid message format.')
  }
  if (typeof model !== 'string' || !model || model.length > 120) return bad(res, 400, 'A valid model is required.')
  const temp = typeof temperature === 'number' && temperature >= 0 && temperature <= 2 ? temperature : 0.7
  const max = Number.isInteger(max_tokens) && max_tokens > 0 && max_tokens <= 64000 ? max_tokens : 2048
  const wantStream = stream === true

  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
  const ctrl = new AbortController()
  res.on('close', () => ctrl.abort())

  let upstream
  try {
    upstream = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: mode === 'agent' ? AGENT_SYSTEM_PROMPT : CORE_SYSTEM_PROMPT }, ...messages], temperature: temp, max_tokens: max, stream: wantStream }),
      signal: ctrl.signal
    })
  } catch (e) {
    return bad(res, 502, 'Could not reach the AI provider: ' + e.message)
  }

  if (!upstream.ok) {
    const txt = await upstream.text()
    let msg = txt.slice(0, 500)
    if (/^\s*<(!doctype|html)/i.test(txt)) {
      msg = `The provider returned a web page (HTTP ${upstream.status}) instead of an API response from ${base}/chat/completions. AI_BASE_URL is probably wrong: it must be the API endpoint from the provider's docs (usually ending in /v1), not the website, and must not already end with /chat/completions.`
    } else {
      try { const j = JSON.parse(txt); msg = j.error?.message || j.message || msg } catch { /* keep raw */ }
    }
    return bad(res, upstream.status, msg || 'Provider error')
  }

  if (!wantStream) {
    const j = await upstream.json()
    return res.status(200).json(j)
  }

  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' })
  try {
    const reader = upstream.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      res.write(Buffer.from(value))
    }
  } catch { /* client aborted */ }
  res.end()
}
