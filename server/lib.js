// Shared server helpers (used by api/chat.js, api/agent.js, api/models.js)
import { dbConfigured } from './db.js'
import { currentUser } from './auth.js'

const ROLES = new Set(['user', 'assistant'])
const hits = new Map() // best-effort per-instance limiter

export async function guard(req, res, method) {
  if (req.method !== method) { res.status(405).json({ error: 'method' }); return false }
  if (!process.env.AI_API_KEY) { res.status(500).json({ error: 'config' }); return false }
  const code = process.env.ACCESS_CODE
  if (code && req.headers['x-access-code'] !== code) { res.status(401).json({ error: 'access_code' }); return false }
  let who = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim()
  if (dbConfigured()) {
    let u = null; try { u = await currentUser(req) } catch { res.status(503).json({ error: 'service' }); return false }
    if (!u) { res.status(401).json({ error: 'login_required' }); return false }
    who = u.id
  }
  const now = Date.now(); const a = (hits.get(who) || []).filter((t) => now - t < 60000); a.push(now); hits.set(who, a)
  if (hits.size > 5000) hits.clear()
  if (a.length > 40) { res.status(429).json({ error: 'rate' }); return false }
  return true
}
export const base = () => (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
export const maxTokens = () => { const n = parseInt(process.env.AI_MAX_TOKENS || '', 10); return n > 0 && n <= 64000 ? n : 8192 }

export function cleanMessages(raw) {
  if (!Array.isArray(raw)) return null
  const m = raw.filter((x) => x && x.role !== 'system') // clients can never inject system messages
  if (!m.length || m.length > 200) return null
  for (const x of m) if (!ROLES.has(x.role) || !(typeof x.content === 'string' || Array.isArray(x.content))) return null
  return m
}
const sizeOf = (m) => (typeof m.content === 'string' ? m.content.length : (m.content || []).reduce((n, p) => n + (p?.type === 'text' ? String(p.text || '').length : 1500), 0))
/** Keeps the newest messages that fit the character budget so long chats never overflow the model's context window. */
export function fitMessages(messages, budget = parseInt(process.env.AI_CONTEXT_CHARS || '', 10) || 80000) {
  // Older bulky messages are shortened first (file contents and long code), so follow-ups stay cheap and fast.
  const last2 = messages.length - 2
  const slim = messages.map((m, i) => {
    if (i >= last2 || typeof m.content !== 'string' || m.content.length < 9000) return m
    return { ...m, content: m.content.slice(0, 4500) + '\n[... shortened to save space ...]\n' + m.content.slice(-2500) }
  })
  const out = []; let total = 0
  for (let i = slim.length - 1; i >= 0; i--) {
    const sz = sizeOf(slim[i])
    if (out.length && total + sz > budget) break
    out.unshift(slim[i]); total += sz
  }
  const last = out[out.length - 1]
  if (sizeOf(last) > budget) {
    const cut = (t) => String(t).slice(0, budget) + '\n[...truncated: the message was too long]'
    out[out.length - 1] = typeof last.content === 'string' ? { ...last, content: cut(last.content) } : { ...last, content: last.content.map((p) => (p?.type === 'text' ? { ...p, text: cut(p.text) } : p)) }
  }
  while (out.length > 1 && out[0].role !== 'user') out.shift()
  return out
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

export function classify(status, text) {
  const t = String(text || '').toLowerCase()
  if (/free usage|usage is used up|quota|insufficient|credit|billing|balance|exceeded your current|payment/.test(t)) { const m = /in (\d+)\s*min/.exec(t); return { code: 'quota', mins: m ? Number(m[1]) : undefined } }
  if (status === 400 && /max.?(completion.?)?tokens|context|too long|too large|exceed|length/.test(t)) return { code: 'context' }
  if (status === 429 || /rate.?limit|too many requests/.test(t)) return { code: 'rate' }
  if (status === 401 || status === 403) return { code: 'provider_auth' }
  if (status === 404 || /model.*(not found|does not exist|unavailable|not supported)/.test(t)) return { code: 'model_unavailable' }
  if (/safety|content.?policy|content.?filter|moderation/.test(t)) return { code: 'filtered' }
  if (status >= 500) return { code: 'provider_down' }
  return { code: 'provider_error' }
}
/** Builds a sanitized error: the raw provider text is only logged on the server, never sent to users. */
export async function providerError(up) {
  const txt = await up.text(); console.error('provider error', up.status, txt.slice(0, 400))
  const c = classify(up.status, txt); return Object.assign(new Error(c.code), c)
}

export async function failure(up) {
  const txt = await up.text()
  if (/^\s*<(!doctype|html)/i.test(txt)) return `The provider returned a web page (HTTP ${up.status}) instead of an API response. AI_BASE_URL is probably wrong: it must be the API endpoint (usually ending in /v1).`
  try { const j = JSON.parse(txt); return j.error?.message || j.message || txt.slice(0, 400) } catch { return txt.slice(0, 400) || 'Provider error' }
}

const CONTINUE = 'Continue exactly from where your previous message stopped. Output only the continuation: no greeting, no repetition, no explanation. If you were inside a code block, keep writing the code without opening a new code fence, and close the fence when the file is complete.'

async function openStream({ model, temperature, msgs, tok, signal }) {
  let t = tok
  for (;;) {
    const up = await provider({ model, temperature, max_tokens: t, stream: true, messages: msgs }, signal)
    if (up.ok) return up
    const e = await providerError(up)
    if (e.code === 'context' && t > 1024) { t = Math.max(1024, Math.floor(t / 2)); continue }
    throw e
  }
}

/** Streams the final answer. Handles reasoning-only streams, non-streaming fallbacks and automatic continuation when the output limit is hit. */
export async function streamAnswer({ model, temperature, system, messages, send, signal }) {
  let full = ''; let loops = 0; let budget = maxTokens(); let boosted = false
  for (;;) {
    const cont = full.length > 0
    const msgs = [{ role: 'system', content: system }, ...messages, ...(cont ? [{ role: 'assistant', content: full }, { role: 'user', content: CONTINUE }] : [])]
    const up = await openStream({ model, temperature, msgs, tok: budget, signal })
    const reader = up.body.getReader(); const dec = new TextDecoder(); let buf = ''; let finish = ''; let added = 0; let head = ''; let headDone = !cont; let lastThink = 0
    const emit = (c) => { full += c; added += c.length; send({ type: 'delta', text: c }) }
    const push = (c) => {
      if (headDone) return emit(c)
      head += c; if (head.length < 40) return
      headDone = true
      const open = (full.match(/```/g) || []).length % 2 === 1
      emit(open ? head.replace(/^\s*```[\w-]*\n/, '') : head); head = ''
    }
    for (;;) {
      const { done, value } = await reader.read(); if (done) break
      buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop() || ''
      for (const ln of lines) {
        const l = ln.trim(); if (!l.startsWith('data:')) continue
        const d = l.slice(5).trim(); if (d === '[DONE]') continue
        let j; try { j = JSON.parse(d) } catch { continue }
        if (j.error) { console.error('in-stream provider error', JSON.stringify(j.error).slice(0, 300)); throw Object.assign(new Error('provider_error'), classify(Number(j.error.code) || 0, JSON.stringify(j.error))) }
        const ch = j.choices?.[0]; if (!ch) continue
        const c = ch.delta?.content ?? (typeof ch.message?.content === 'string' ? ch.message.content : '')
        if (c) push(c)
        else if ((ch.delta?.reasoning_content || ch.delta?.reasoning) && Date.now() - lastThink > 2500) { lastThink = Date.now(); send({ type: 'thinking' }) }
        if (ch.finish_reason) finish = ch.finish_reason
      }
    }
    if (!headDone && head) { const open = (full.match(/```/g) || []).length % 2 === 1; emit(open ? head.replace(/^\s*```[\w-]*\n/, '') : head) }
    if (!added && !cont) { // some providers return nothing when streaming: retry once without streaming
      try {
        const r2 = await provider({ model, temperature, max_tokens: budget, stream: false, messages: msgs }, signal)
        if (r2.ok) { const jj = await r2.json(); const t = jj.choices?.[0]?.message?.content; if (typeof t === 'string' && t) { emit(t); finish = jj.choices[0].finish_reason || 'stop' } }
      } catch (e) { if (signal?.aborted) throw e }
    }
    if (!added && finish === 'length' && !boosted && budget < 32000) { boosted = true; budget = Math.min(32000, budget * 2); continue } // reasoning used the whole budget
    if (!added && !full) throw Object.assign(new Error('empty'), { code: finish === 'length' ? 'empty_length' : finish === 'content_filter' ? 'empty_filter' : 'empty' })
    if (finish === 'length' && added > 0 && loops < 3) { loops++; send({ type: 'continuing' }); continue }
    return { finish, full }
  }
}
