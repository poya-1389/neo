// Shared server helpers (used by api/agent.js, api/models.js, api/admin.js …)
import { db, dbConfigured } from './db.js'
import { getSetting, hasAi, defaultProvider, accessCode } from './config.js'
import { chatBase } from './discover.js'
import { currentUser } from './auth.js'

const ROLES = new Set(['user', 'assistant'])
const hits = new Map() // best-effort per-instance limiter

export async function guard(req, res, method) {
  if (req.method !== method) { res.status(405).json({ error: 'method' }); return false }
  if (!(await hasAi())) { res.status(500).json({ error: 'config' }); return false } // env key OR providers configured in the admin panel
  const code = await accessCode()
  if (code && req.headers['x-access-code'] !== code) { res.status(401).json({ error: 'access_code' }); return false }
  let who = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim()
  if (dbConfigured()) {
    let u = null; try { u = await currentUser(req) } catch { res.status(503).json({ error: 'service' }); return false }
    if (!u) { res.status(401).json({ error: 'login_required' }); return false }
    // disabled accounts: permanent (disabled_until empty) or until the date passes
    if (u.disabled && (!u.disabled_until || new Date(u.disabled_until) > new Date())) { res.status(403).json({ error: 'account_disabled' }); return false }
    who = u.id; req.neoUser = u
    if (u.role !== 'admin' && (await getSetting('maintenance', {}))?.enabled === true) { res.status(503).json({ error: 'maintenance' }); return false }
  }
  const now = Date.now(); const a = (hits.get(who) || []).filter((t) => now - t < 60000); a.push(now); hits.set(who, a)
  if (hits.size > 5000) hits.clear()
  if (a.length > 40) { res.status(429).json({ error: 'rate' }); return false }
  return true
}
export const maxTokens = (site) => {
  const env = parseInt(process.env.AI_MAX_TOKENS || '', 10)
  const cfg = Number(site?.maxTokens)
  const n = cfg > 0 ? cfg : (env > 0 ? env : 16384)
  return Math.min(64000, n)
}
export const contextChars = (site) => {
  const env = parseInt(process.env.AI_CONTEXT_CHARS || '', 10)
  const cfg = Number(site?.contextChars)
  return cfg > 0 ? cfg : (env > 0 ? env : 80000)
}

export function cleanMessages(raw) {
  if (!Array.isArray(raw)) return null
  const m = raw.filter((x) => x && x.role !== 'system') // clients can never inject system messages
  if (!m.length || m.length > 200) return null
  for (const x of m) if (!ROLES.has(x.role) || !(typeof x.content === 'string' || Array.isArray(x.content))) return null
  return m
}
const sizeOf = (m) => (typeof m.content === 'string' ? m.content.length : (m.content || []).reduce((n, p) => n + (p?.type === 'text' ? String(p.text || '').length : 1500), 0))
/** Keeps the newest messages that fit the character budget so long chats never overflow the model's context window. */
export function fitMessages(messages, budget = 80000) {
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

export const provider = (cfg, body, signal) => fetch(`${chatBase(cfg.baseUrl, cfg.kind)}/chat/completions`, {
  method: 'POST', headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal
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


// ---------------- workspace (files of a conversation) ----------------
export function cleanWorkspace(raw) {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, 80).map((f) => ({
    name: String(f?.name || '').replace(/[\u0000-\u001f]/g, '').slice(0, 120), lang: String(f?.lang || '').slice(0, 20),
    content: typeof f?.content === 'string' ? f.content.slice(0, 400000) : '', lines: Number(f?.lines) || 0, version: Number(f?.version) || 1
  })).filter((f) => f.name)
}
export function workspaceBlock(files, budget = 120000) {
  if (!files.length) return ''
  let used = 0; const parts = []; const omitted = []
  for (const f of files) { // newest first
    const lines = f.content ? f.content.split('\n').length : f.lines
    if (f.content && used + f.content.length <= budget) { parts.push(`=== FILE ${f.name} (v${f.version}, ${lines} lines) ===\n${f.content}\n=== END ${f.name} ===`); used += f.content.length }
    else omitted.push(`${f.name} (v${f.version}, ${lines} lines)`)
  }
  return `WORKSPACE — the files of this conversation (created by you or attached by the user). These are the authoritative CURRENT versions: when asked to debug, change or extend a file, start from these exact contents and never rewrite from memory. Return the COMPLETE updated file in one fenced block tagged with the same filename.\n\n${parts.join('\n\n')}${omitted.length ? `\n\nNot shown this turn (workspace too large): ${omitted.join(', ')}. If you need one, ask the user to re-attach it.` : ''}`
}

// ---------------- usage log (admin-panel ready; never blocks a request) ----------------
export function logUsage(req, row) {
  if (!dbConfigured() || !req.neoUser) return
  db('POST', 'usage_events', { user_id: req.neoUser.id, ...row }, 'return=minimal').catch(() => {})
}

// ---------------- image generation (dedicated endpoint, or the chat model itself) ----------------
const imgUrl = (u) => (typeof u === 'string' && (/^https:\/\//.test(u) || /^data:image\/(png|jpe?g|webp|gif);base64,/.test(u)) ? u : null)
/** cfg: { baseUrl, apiKey, model, chatModel } resolved from the admin panel (or env fallback). */
export async function generateImage({ prompt, model, size = '1024x1024', signal, cfg }) {
  const dedicated = cfg?.model
  if (dedicated) {
    const base = (cfg?.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '')
    const r = await fetch(`${base}/images/generations`, { method: 'POST', headers: { Authorization: `Bearer ${cfg?.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: dedicated, prompt, n: 1, size }), signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000) })
    if (!r.ok) throw await providerError(r)
    const d = (await r.json()).data?.[0]; const u = imgUrl(d?.url) || (d?.b64_json ? imgUrl(`data:image/png;base64,${d.b64_json}`) : null)
    if (!u) throw Object.assign(new Error('image_failed'), { code: 'image_failed' })
    return [u]
  }
  // No dedicated image model: ask the chat model itself to output an image (works for models with native image output).
  const r = await provider({ baseUrl: cfg?.baseUrl, apiKey: cfg?.apiKey }, { model: cfg?.chatModel || model, stream: false, modalities: ['image', 'text'], messages: [{ role: 'user', content: prompt }] }, signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000))
  if (!r.ok) { const e = await providerError(r); throw Object.assign(e, e.code === 'provider_error' || e.code === 'context' ? { code: 'image_unsupported' } : {}) }
  const msg = (await r.json()).choices?.[0]?.message || {}
  const urls = []
  for (const im of msg.images || []) urls.push(imgUrl(im?.image_url?.url) || imgUrl(im?.url))
  if (Array.isArray(msg.content)) for (const p of msg.content) urls.push(imgUrl(p?.image_url?.url) || imgUrl(p?.url))
  if (typeof msg.content === 'string') { const m = /(data:image\/(?:png|jpe?g|webp);base64,[A-Za-z0-9+/=]+|https:\/\/\S+\.(?:png|jpe?g|webp))/.exec(msg.content); if (m) urls.push(imgUrl(m[1])) }
  const out = urls.filter(Boolean).slice(0, 2)
  if (!out.length) throw Object.assign(new Error('image_unsupported'), { code: 'image_unsupported' })
  return out
}

// ---------------- answer streaming ----------------
const CONTINUE = 'Continue exactly from where your previous message stopped. Output only the continuation: no greeting, no repetition, no explanation. If you were inside a code block, keep writing the code without opening a new code fence, and close the fence when the file is complete.'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** True when the text ends inside an unterminated ``` fence (a file that was cut off). Mirrors the client's parseBlocks scan. */
export function hasOpenFence(text) {
  let fence = 0
  for (const ln of String(text).split('\n')) {
    const m = /^\s{0,3}(`{3,})/.exec(ln)
    if (!fence && m) { fence = m[1].length; continue }
    if (fence && new RegExp('^\\s{0,3}`{' + fence + ',}\\s*$').test(ln)) fence = 0
  }
  return fence > 0
}

async function openStream(cfg, { model, temperature, msgs, tok, signal }) {
  let t = tok
  for (let tries = 0; ; tries++) {
    const up = await provider(cfg, { model, temperature, max_tokens: t, stream: true, messages: msgs }, signal)
    if (up.ok) return up
    const e = await providerError(up)
    if (e.code === 'context' && t > 1024) { t = Math.max(1024, Math.floor(t / 2)); continue }
    if ((e.code === 'rate' || e.code === 'provider_down') && tries < 2) { await sleep(1500 * (tries + 1)); continue }
    throw e
  }
}

/**
 * Streams the final answer with no artificial length limit: whenever the provider stops because of its output limit —
 * or stops early while a code fence is still open (half-written file) — the answer is continued automatically
 * (seamlessly, even inside a code block) until it is really finished, the time budget is used up, or the client asks to continue later.
 * Also survives mid-stream network failures and refusal-style answers.
 * Returns { finish, full, cut } where cut=true means the text is unfinished and can be resumed.
 */
export async function streamAnswer({ model, temperature, system, messages, send, signal, resumeFrom = '', deadline = Date.now() + 235000, refusal = null, cfg, maxTok }) {
  let full = resumeFrom; let loops = 0; let budget = maxTok || maxTokens(); let boosted = false; let retries = 0; let nudged = false
  for (;;) {
    const cont = full.length > 0
    const msgs = [{ role: 'system', content: system }, ...messages, ...(nudged ? [{ role: 'user', content: refusal.nudge }] : []), ...(cont ? [{ role: 'assistant', content: full }, { role: 'user', content: CONTINUE }] : [])]
    const up = await openStream(cfg, { model, temperature, msgs, tok: budget, signal })
    const reader = up.body.getReader(); const dec = new TextDecoder(); let buf = ''; let finish = ''; let added = 0; let head = ''; let lastThink = 0
    const hold = cont ? 40 : refusal && !nudged ? 220 : 0; let headDone = hold === 0; let restart = false
    const emit = (c) => { full += c; added += c.length; send({ type: 'delta', text: c }) }
    const release = () => {
      headDone = true; if (!head) return
      if (!cont && refusal && !nudged && refusal.re.test(head)) { restart = true; head = ''; return }
      const open = cont && (full.match(/```/g) || []).length % 2 === 1
      emit(open ? head.replace(/^\s*```[\w-]*\n/, '') : head); head = ''
    }
    const push = (c) => { if (headDone) return emit(c); head += c; if (head.length >= hold) release() }
    try {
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
          else if ((ch.delta?.reasoning_content || ch.delta?.reasoning) && Date.now() - lastThink > 2000) { lastThink = Date.now(); send({ type: 'thinking' }) }
          if (ch.finish_reason) finish = ch.finish_reason
          if (restart) break
        }
        if (restart) { try { await reader.cancel() } catch { /* ignore */ } break }
      }
      if (!headDone) release()
    } catch (e) {
      if (signal?.aborted) throw e
      if (full.length > 0 && retries < 3) { retries++; console.error('stream interrupted, resuming', e?.message); await sleep(1200 * retries); continue } // seamless resume after a network/provider hiccup
      throw e
    }
    if (restart) { nudged = true; send({ type: 'retry' }); continue }
    if (!added && !cont) { // some providers return nothing when streaming: retry once without streaming
      try {
        const r2 = await provider(cfg, { model, temperature, max_tokens: budget, stream: false, messages: msgs }, signal)
        if (r2.ok) { const jj = await r2.json(); const t = jj.choices?.[0]?.message?.content; if (typeof t === 'string' && t) { emit(t); finish = jj.choices[0].finish_reason || 'stop' } }
      } catch (e) { if (signal?.aborted) throw e }
    }
    if (!added && finish === 'length' && !boosted && budget < 32000) { boosted = true; budget = Math.min(32000, budget * 2); continue } // reasoning used the whole budget
    if (!added && !cont) throw Object.assign(new Error('empty'), { code: finish === 'length' ? 'empty_length' : finish === 'content_filter' ? 'empty_filter' : 'empty' })
    if (finish === 'length' && added > 0) {
      if (loops < 14 && Date.now() < deadline) { loops++; send({ type: 'continuing' }); continue }
      return { finish: 'length', full, cut: true }
    }
    // Some providers stop early ("stop") while a code fence is still open — the file would arrive half-written.
    // Continue seamlessly (bounded) so files are always complete.
    if (finish === 'stop' && !signal?.aborted && hasOpenFence(full) && loops < 17 && Date.now() < deadline) { loops++; send({ type: 'continuing' }); continue }
    return { finish, full, cut: false }
  }
}
