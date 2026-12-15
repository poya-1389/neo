import { db, dbConfigured, dbCount, eq } from '../db.js'
import { verifyPassword } from '../auth.js'
import { adminOk, adminToken, adminPasswordSet, dropCache, getSetting, setSetting } from '../config.js'

const sameOrigin = (req) => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host } catch { return false } }
const hits = new Map()
const limited = (k, max) => { const n = Date.now(); const a = (hits.get(k) || []).filter((t) => n - t < 60000); a.push(n); hits.set(k, a); if (hits.size > 2000) hits.clear(); return a.length > max }
const ip = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim()
const setCookie = (res, token) => res.setHeader('Set-Cookie', `neo_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${token ? 604800 : 0}`)
const bad = (res, c, e) => res.status(c).json({ error: e })
const mask = (k) => (k ? '••••' + k.slice(-4) : '')

// ---- validation helpers ----
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')
function cleanProviders(list, prev) {
  if (!Array.isArray(list)) return null
  const old = new Map((Array.isArray(prev) ? prev : []).map((p) => [p?.id, p]))
  const out = []
  for (const p of list.slice(0, 30)) {
    const id = str(p?.id, 60) || `p${out.length + 1}`
    const baseUrl = str(p?.baseUrl, 300).trim().replace(/\/+$/, '')
    if (!/^https?:\/\/.+/.test(baseUrl)) return null
    let apiKey = str(p?.apiKey, 400).trim()
    if (!apiKey && old.has(id)) apiKey = str(old.get(id)?.apiKey, 400) // empty key = keep the stored one
    if (!apiKey) return null // a provider without a key is unusable
    out.push({ id, name: str(p?.name, 60).trim() || `Provider ${out.length + 1}`, baseUrl, apiKey, enabled: p?.enabled !== false })
  }
  return out
}
function cleanEntries(list) {
  if (!Array.isArray(list)) return null
  const seen = new Set(); const out = []
  for (const e of list.slice(0, 400)) {
    const upstream = str(e?.upstream, 140).trim(); if (!upstream) return null
    let id = str(e?.id, 140).trim().replace(/[^\w.@:-]/g, '') || `m-${out.length + 1}`
    while (seen.has(id)) id = id.slice(0, 130) + '-' + Math.random().toString(36).slice(2, 6)
    seen.add(id)
    out.push({
      id, providerId: str(e?.providerId, 60) || 'default', upstream,
      name: str(e?.name, 80).trim() || upstream,
      desc: str(e?.desc, 220).trim(),
      tags: Array.isArray(e?.tags) ? e.tags.map((t) => str(t, 24).trim()).filter(Boolean).slice(0, 4) : [],
      tier: e?.tier === 'free' || e?.tier === 'paid' ? e.tier : '',
      locked: e?.locked === true, enabled: e?.enabled !== false,
      prompt: str(e?.prompt, 20000), context: Number(e?.context) || undefined,
      order: Number(e?.order) || out.length
    })
  }
  return out
}
function cleanAnnouncements(list) {
  if (!Array.isArray(list)) return null
  const out = []
  for (const a of list.slice(0, 40)) {
    const text = str(a?.text, 6000).trim(); if (!text) continue
    const placements = Array.isArray(a?.placements) ? a.placements.filter((p) => ['startup', 'chat_top', 'chat_empty', 'sidebar', 'login'].includes(p)).slice(0, 5) : ['startup']
    out.push({
      id: str(a?.id, 40) || `a${out.length + 1}`, text, placements,
      freq: a?.freq === 'always' ? 'always' : 'once', active: a?.active !== false,
      btnLabel: str(a?.btnLabel, 40).trim(), btnUrl: /^https?:\/\//.test(String(a?.btnUrl || '')) ? String(a.btnUrl).slice(0, 300) : '',
      start: /^\d{4}-\d{2}-\d{2}/.test(String(a?.start || '')) ? str(a.start, 24) : '',
      end: /^\d{4}-\d{2}-\d{2}/.test(String(a?.end || '')) ? str(a.end, 24) : ''
    })
  }
  return out
}
const isoOrNull = (v) => (/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/.test(String(v || '')) ? new Date(v).toISOString() : null)

async function audit(actor, action, target, meta = {}) {
  try { await db('POST', 'audit_log', { actor: actor && /^[\da-f-]{36}$/.test(actor) ? actor : null, action, target: str(target, 120), meta }, 'return=minimal') } catch { /* never block */ }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!dbConfigured()) return bad(res, 503, 'not_configured')
  const b = req.body && typeof req.body === 'object' ? req.body : {}

  // ---------- login / logout (no session needed) ----------
  if (req.method === 'POST' && (b.action === 'login' || b.action === 'login_user')) {
    if (!sameOrigin(req)) return bad(res, 403, 'forbidden')
    if (limited('a' + ip(req), 8)) return bad(res, 429, 'rate')
    try {
      if (b.action === 'login') {
        const pw = process.env.ADMIN_PASSWORD
        if (!pw) return bad(res, 400, 'no_password_set')
        if (String(b.password || '') !== pw) return bad(res, 401, 'bad_credentials')
        setCookie(res, adminToken(7, ''))
        return res.status(200).json({ ok: true, actorId: null })
      }
      // login with an admin-role user account
      const uname = String(b.username || '').trim().toLowerCase()
      const u = (await db('GET', `users?username=eq.${eq(uname)}&select=id,username,role,password_hash`))?.[0]
      if (!u || u.role !== 'admin') { await verifyPassword(String(b.password || ''), 's1$x$a'); return bad(res, 401, 'bad_credentials') }
      if (!(await verifyPassword(String(b.password || ''), u.password_hash))) return bad(res, 401, 'bad_credentials')
      setCookie(res, adminToken(7, u.id))
      await audit(u.id, 'admin_login', uname)
      return res.status(200).json({ ok: true, actorId: u.id })
    } catch (e) { console.error('admin login', e?.message); return bad(res, 500, 'server_error') }
  }
  if (req.method === 'POST' && b.action === 'logout') { setCookie(res, ''); return res.status(200).json({ ok: true }) }

  // ---------- everything below needs a valid admin session ----------
  const tok = String(req.headers.cookie || '').split(';').map((x) => x.trim()).find((x) => x.startsWith('neo_admin='))
  let actorId = ''
  if (tok) {
    const raw = decodeURIComponent(tok.slice(10))
    const m = /^(\d{13})\.([\w-]+)(?:\.([\w-]{36}))?$/.exec(raw)
    if (m) {
      const { createHmac, timingSafeEqual } = await import('node:crypto')
      const secret = createHmac('sha256', process.env.ADMIN_PASSWORD || process.env.SUPABASE_SERVICE_ROLE_KEY || 'neo-admin-fallback').digest('hex')
      const want = createHmac('sha256', secret).update(`admin|${m[1]}|${m[3] || ''}`).digest('base64url')
      try { if (Number(m[1]) > Date.now() && timingSafeEqual(Buffer.from(m[2]), Buffer.from(want))) actorId = m[3] || '' } catch { /* bad token */ }
    }
  }
  if (!actorId && !adminOk(req)) return bad(res, 401, 'unauthorized')

  try {
    // ================= GET: section data =================
    if (req.method === 'GET') {
      const section = String(req.query.section || 'all')
      if (section === 'discover') {
        // upstream model ids per provider, for building the model list in the panel
        const { getProviders } = await import('../config.js')
        const ps = await getProviders()
        const out = []
        await Promise.all(ps.filter((p) => p.enabled).map(async (p) => {
          try {
            const r = await fetch(`${p.baseUrl}/models`, { headers: { Authorization: `Bearer ${p.apiKey}` }, signal: AbortSignal.timeout(15000) })
            if (!r.ok) { out.push({ providerId: p.id, name: p.name, ok: false, models: [] }); return }
            const j = await r.json()
            const list = (Array.isArray(j.data) ? j.data : Array.isArray(j.models) ? j.models : []).filter((m) => typeof m?.id === 'string').map((m) => m.id)
            out.push({ providerId: p.id, name: p.name, ok: true, models: list.slice(0, 500) })
          } catch { out.push({ providerId: p.id, name: p.name, ok: false, models: [] }) }
        }))
        return res.status(200).json({ discover: out })
      }
      if (section === 'stats' || section === 'all') {
        const since = new Date(Date.now() - 14 * 864e5).toISOString()
        const ev = await db('GET', `usage_events?created_at=gte.${eq(since)}&order=created_at.desc&limit=20000&select=user_id,model,mode,chars_in,chars_out,tools,ms,created_at`)
        const days = []; for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); days.push({ d, requests: 0, chars: 0 }) }
        const byDay = new Map(days.map((x) => [x.d, x])); const byModel = new Map(); let charsOut = 0; let charsIn = 0; let tools = 0; let msSum = 0; const users7 = new Set()
        for (const e of ev || []) {
          const d = String(e.created_at).slice(0, 10); const row = byDay.get(d)
          if (row) { row.requests++; row.chars += e.chars_out || 0 }
          const mk = e.model || '?'; const mm = byModel.get(mk) || { model: mk, requests: 0, chars: 0 }; mm.requests++; mm.chars += e.chars_out || 0; byModel.set(mk, mm)
          charsOut += e.chars_out || 0; charsIn += e.chars_in || 0; tools += e.tools || 0; msSum += e.ms || 0
          if (new Date(e.created_at).getTime() > Date.now() - 7 * 864e5) users7.add(e.user_id)
        }
        const stats = {
          requests14: (ev || []).length, charsOut, charsIn, tools, avgMs: (ev || []).length ? Math.round(msSum / (ev || []).length) : 0,
          days, topModels: [...byModel.values()].sort((a, b) => b.requests - a.requests).slice(0, 10),
          activeUsers7: users7.size,
          users: await dbCount('users'), conversations: await dbCount('conversations'), messages: await dbCount('messages')
        }
        if (section === 'stats') return res.status(200).json({ stats })
      }
      if (section === 'users' || section === 'all') {
        const users = await db('GET', 'users?order=created_at.desc&limit=1000&select=id,username,display_name,role,disabled,disabled_until,disabled_note,created_at')
        const since = new Date(Date.now() - 30 * 864e5).toISOString()
        const ev = await db('GET', `usage_events?created_at=gte.${eq(since)}&limit=20000&select=user_id,chars_out,created_at`)
        const agg = new Map()
        for (const e of ev || []) { const a = agg.get(e.user_id) || { requests: 0, chars: 0, last: '' }; a.requests++; a.chars += e.chars_out || 0; if (e.created_at > a.last) a.last = e.created_at; agg.set(e.user_id, a) }
        const list = (users || []).map((u) => ({ ...u, requests30: agg.get(u.id)?.requests || 0, chars30: agg.get(u.id)?.chars || 0, lastSeen: agg.get(u.id)?.last || '' }))
        if (section === 'users') return res.status(200).json({ users: list })
      }
      if (section === 'audit' || section === 'all') {
        const log = await db('GET', 'audit_log?order=created_at.desc&limit=120&select=actor,action,target,meta,created_at')
        if (section === 'audit') return res.status(200).json({ audit: log || [] })
      }
      // section 'all': the full settings snapshot for the panel
      const [providers, models, announcements, site, prompt] = await Promise.all([
        getSetting('providers', []), getSetting('models', { entries: [] }), getSetting('announcements', []), getSetting('site', {}), getSetting('system_prompt', '')
      ])
      return res.status(200).json({
        ok: true, actorId,
        providers: (Array.isArray(providers) ? providers : []).map((p) => ({ id: p?.id, name: p?.name, baseUrl: p?.baseUrl, enabled: p?.enabled !== false, keyHint: mask(p?.apiKey) })),
        models: Array.isArray(models?.entries) ? models.entries : [],
        announcements: Array.isArray(announcements) ? announcements : [],
        site: site && typeof site === 'object' ? site : {},
        prompt: typeof prompt === 'string' ? prompt : '',
        env: {
          adminPasswordSet: adminPasswordSet(),
          aiKey: !!process.env.AI_API_KEY, aiBase: !!process.env.AI_BASE_URL, aiModels: !!process.env.AI_MODELS,
          tavily: !!(process.env.TAVILY_API_KEY || process.env.TAVILY_KEY), imageModel: !!process.env.AI_IMAGE_MODEL,
          maxTokens: !!process.env.AI_MAX_TOKENS, accessCode: !!process.env.ACCESS_CODE
        }
      })
    }

    // ================= POST: mutations =================
    if (req.method !== 'POST') return bad(res, 405, 'method')
    if (!sameOrigin(req)) return bad(res, 403, 'forbidden')
    if (limited('m' + ip(req), 60)) return bad(res, 429, 'rate')

    switch (b.action) {
      case 'save_providers': {
        const prev = await getSetting('providers', [])
        const list = cleanProviders(b.providers, prev)
        if (!list) return bad(res, 400, 'invalid')
        await setSetting('providers', list, actorId); dropCache('providers')
        await audit(actorId, 'save_providers', `${list.length} providers`)
        return res.status(200).json({ ok: true })
      }
      case 'save_models': {
        const list = cleanEntries(b.entries)
        if (!list) return bad(res, 400, 'invalid')
        await setSetting('models', { entries: list }, actorId); dropCache('models')
        await audit(actorId, 'save_models', `${list.length} models`)
        return res.status(200).json({ ok: true })
      }
      case 'save_announcements': {
        const list = cleanAnnouncements(b.list)
        if (!list) return bad(res, 400, 'invalid')
        await setSetting('announcements', list, actorId); dropCache('announcements')
        await audit(actorId, 'save_announcements', `${list.length} items`)
        return res.status(200).json({ ok: true })
      }
      case 'save_prompt': {
        const p = str(b.prompt, 40000)
        await setSetting('system_prompt', p, actorId); dropCache('system_prompt')
        await audit(actorId, 'save_prompt', p ? `${p.length} chars` : 'reset to built-in')
        return res.status(200).json({ ok: true })
      }
      case 'save_site': {
        const cur = (await getSetting('site', {})) || {}
        const p = b.site && typeof b.site === 'object' ? b.site : {}
        const site = {
          ...cur,
          maintenance: p.maintenance && typeof p.maintenance === 'object' ? { enabled: p.maintenance.enabled === true, message: str(p.maintenance.message, 1000) } : cur.maintenance,
          accessCode: p.accessCode !== undefined ? str(p.accessCode, 120).trim() : cur.accessCode,
          tavilyKey: p.tavilyKey !== undefined ? str(p.tavilyKey, 200).trim() : cur.tavilyKey,
          image: p.image && typeof p.image === 'object' ? { enabled: p.image.enabled === true, providerId: str(p.image.providerId, 60), model: str(p.image.model, 120).trim(), chatModel: str(p.image.chatModel, 120).trim() } : cur.image,
          maxTokens: Number(p.maxTokens) > 0 && Number(p.maxTokens) <= 64000 ? Number(p.maxTokens) : cur.maxTokens,
          contextChars: Number(p.contextChars) > 0 && Number(p.contextChars) <= 1000000 ? Number(p.contextChars) : cur.contextChars,
          workspaceChars: Number(p.workspaceChars) > 0 && Number(p.workspaceChars) <= 1000000 ? Number(p.workspaceChars) : cur.workspaceChars
        }
        await setSetting('site', site, actorId); dropCache('site')
        await audit(actorId, 'save_site', Object.keys(p).join(',').slice(0, 120))
        return res.status(200).json({ ok: true })
      }
      case 'user_set': {
        const id = str(b.id, 40); if (!/^[\da-f-]{36}$/.test(id)) return bad(res, 400, 'invalid')
        if (id === actorId) return bad(res, 403, 'self') // never lock yourself out
        const p = b.patch && typeof b.patch === 'object' ? b.patch : {}
        const patch = {}
        if (p.disabled !== undefined) { patch.disabled = p.disabled === true; if (!patch.disabled) { patch.disabled_until = null; patch.disabled_note = null } }
        if (p.disabled_until !== undefined) patch.disabled_until = p.disabled_until ? isoOrNull(p.disabled_until) : null
        if (p.disabled_note !== undefined) patch.disabled_note = str(p.disabled_note, 200) || null
        if (p.role !== undefined) { if (!['user', 'admin'].includes(p.role)) return bad(res, 400, 'invalid'); patch.role = p.role }
        if (!Object.keys(patch).length) return bad(res, 400, 'invalid')
        const row = (await db('PATCH', `users?id=eq.${eq(id)}`, patch))[0]
        if (!row) return bad(res, 404, 'not_found')
        if (patch.disabled) await db('DELETE', `sessions?user_id=eq.${eq(id)}`, undefined, 'return=minimal') // kick active sessions
        await audit(actorId, 'user_set', row.username, patch)
        return res.status(200).json({ ok: true })
      }
      case 'user_delete': {
        const id = str(b.id, 40); if (!/^[\da-f-]{36}$/.test(id)) return bad(res, 400, 'invalid')
        if (id === actorId) return bad(res, 403, 'self')
        const row = (await db('GET', `users?id=eq.${eq(id)}&select=username`))?.[0]
        if (!row) return bad(res, 404, 'not_found')
        await db('DELETE', `users?id=eq.${eq(id)}`, undefined, 'return=minimal')
        await audit(actorId, 'user_delete', row.username)
        return res.status(200).json({ ok: true })
      }
      case 'test_provider': {
        const baseUrl = str(b.baseUrl, 300).trim().replace(/\/+$/, '')
        const apiKey = str(b.apiKey, 400).trim()
        if (!/^https?:\/\/.+/.test(baseUrl) || !apiKey) return bad(res, 400, 'invalid')
        try {
          const r = await fetch(`${baseUrl}/models`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(15000) })
          if (!r.ok) { const t = await r.text(); return res.status(200).json({ ok: false, status: r.status, detail: t.slice(0, 200) }) }
          const j = await r.json()
          const list = (Array.isArray(j.data) ? j.data : Array.isArray(j.models) ? j.models : []).filter((m) => typeof m?.id === 'string').map((m) => m.id)
          return res.status(200).json({ ok: true, count: list.length, sample: list.slice(0, 12) })
        } catch (e) { return res.status(200).json({ ok: false, status: 0, detail: String(e?.message || 'network error').slice(0, 200) }) }
      }
      default: return bad(res, 400, 'bad_action')
    }
  } catch (e) { console.error('admin error', e?.message); return bad(res, 500, 'server_error') }
}
