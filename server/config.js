// Runtime settings controlled by the Admin panel (stored in app_settings). Falls back silently when the table does not exist yet.
import { db, dbConfigured } from './db.js'
import { createHmac, timingSafeEqual } from 'node:crypto'

const cache = new Map()
export async function getSetting(key, fallback = null) {
  if (!dbConfigured()) return fallback
  const h = cache.get(key); if (h && Date.now() - h.t < 20000) return h.v
  let v = fallback
  try { const rows = await db('GET', `app_settings?key=eq.${encodeURIComponent(key)}&select=value`); if (rows?.[0]) v = rows[0].value } catch { /* table missing or db busy: use fallback */ }
  cache.set(key, { t: Date.now(), v }); return v
}
export async function setSetting(key, value, actor = null) {
  cache.delete(key)
  await db('POST', 'app_settings?on_conflict=key', { key, value, updated_at: new Date().toISOString(), updated_by: actor || null }, 'resolution=merge-duplicates,return=minimal')
}
export const dropCache = (key) => cache.delete(key)

// ---------------- providers (unlimited API bases, each with its own key) ----------------
import { providerKind, normalizeBase } from './discover.js'
const clean = (u) => String(u || '').trim().replace(/\/+$/, '')
export async function getProviders() {
  const envBase = clean(process.env.AI_BASE_URL) || 'https://api.openai.com/v1'
  const envKey = process.env.AI_API_KEY || ''
  let list = []
  const saved = await getSetting('providers', [])
  if (Array.isArray(saved) && saved.length) {
    list = saved.filter((x) => x && typeof x.baseUrl === 'string' && typeof x.apiKey === 'string').map((x, i) => ({
      id: String(x.id || `p${i}`), name: String(x.name || '').slice(0, 60) || `Provider ${i + 1}`,
      baseUrl: normalizeBase(clean(x.baseUrl)), apiKey: String(x.apiKey), enabled: x.enabled !== false, kind: providerKind(clean(x.baseUrl))
    }))
  }
  if (!list.length && envKey) list = [{ id: 'default', name: process.env.AI_PROVIDER_NAME || 'Default', baseUrl: normalizeBase(envBase), apiKey: envKey, enabled: true, kind: providerKind(envBase) }]
  return list.filter((x) => x.baseUrl && x.apiKey)
}
export async function providerById(id) {
  const list = await getProviders()
  return list.find((x) => x.id === id) || null
}
export async function defaultProvider() {
  const list = await getProviders()
  return list.find((x) => x.enabled) || list[0] || null
}
export const hasAi = async () => !!(await defaultProvider())

// ---------------- model catalogue (virtual models the admin curates) ----------------
export async function getModelsConfig() {
  const v = await getSetting('models', null)
  const entries = Array.isArray(v?.entries) ? v.entries : []
  return {
    entries: entries
      .filter((e) => e && typeof e.id === 'string' && typeof e.upstream === 'string' && e.upstream)
      .slice(0, 400)
      .map((e, i) => ({
        id: String(e.id).slice(0, 140),
        providerId: String(e.providerId || 'default').slice(0, 60),
        upstream: String(e.upstream).slice(0, 140),
        name: String(e.name || e.upstream).slice(0, 80),
        desc: typeof e.desc === 'string' ? e.desc.slice(0, 220) : '',
        tags: Array.isArray(e.tags) ? e.tags.map((t) => String(t).slice(0, 24)).filter(Boolean).slice(0, 4) : [],
        tier: e.tier === 'free' || e.tier === 'paid' ? e.tier : '',
        locked: e.locked === true,
        enabled: e.enabled !== false,
        prompt: typeof e.prompt === 'string' ? e.prompt.slice(0, 20000) : '',
        context: Number(e.context) || undefined,
        order: Number(e.order) || i
      }))
      .sort((a, b) => (a.order) - (b.order))
  }
}
/** Resolves the model id sent by the client to (provider, upstream model id, optional prompt override). */
export async function resolveModel(id) {
  const { entries } = await getModelsConfig()
  const entry = entries.find((e) => e.id === id && e.enabled !== false)
  if (entry) {
    const p = await providerById(entry.providerId)
    if (p) return { provider: p, upstream: entry.upstream, prompt: entry.prompt || '', entry }
  }
  // fall back: treat the id as a raw upstream model id on the default provider (old conversations keep working)
  const p = await defaultProvider()
  return p ? { provider: p, upstream: id, prompt: '', entry: null } : null
}

// ---------------- site settings (toggles, keys, limits, image) ----------------
export async function getSite() {
  const v = await getSetting('site', {})
  return v && typeof v === 'object' ? v : {}
}
export async function accessCode() {
  const site = await getSite()
  return typeof site.accessCode === 'string' ? site.accessCode : (process.env.ACCESS_CODE || '')
}
export async function tavilyKey() {
  const site = await getSite()
  const k = typeof site.tavilyKey === 'string' ? site.tavilyKey.trim() : ''
  return k || process.env.TAVILY_KEY || process.env.TAVILY_API_KEY || ''
}

// ---------------- announcements / offers written by the admin ----------------
export async function getAnnouncements() {
  const v = await getSetting('announcements', [])
  if (!Array.isArray(v)) return []
  return v.filter((a) => a && typeof a.text === 'string').slice(0, 40).map((a, i) => ({
    id: String(a.id || `a${i}`).slice(0, 40),
    text: String(a.text).slice(0, 6000),
    placements: Array.isArray(a.placements) ? a.placements.filter((p) => typeof p === 'string').slice(0, 5) : ['startup'],
    freq: a.freq === 'always' ? 'always' : 'once',
    active: a.active !== false,
    btnLabel: typeof a.btnLabel === 'string' ? a.btnLabel.slice(0, 40) : '',
    btnUrl: typeof a.btnUrl === 'string' && /^https?:\/\//.test(a.btnUrl) ? a.btnUrl : '',
    start: typeof a.start === 'string' && a.start ? a.start : '',
    end: typeof a.end === 'string' && a.end ? a.end : ''
  }))
}
export function annLive(a, now = Date.now()) {
  if (!a.active) return false
  try { if (a.start && now < new Date(a.start).getTime()) return false } catch { /* bad date: ignore */ }
  try { if (a.end && now > new Date(a.end).getTime() + 864e5) return false } catch { /* bad date: ignore */ }
  return true
}

// ---------------- admin session tokens (stateless HMAC, optional actor user id) ----------------
const secret = () => createHmac('sha256', process.env.ADMIN_PASSWORD || process.env.SUPABASE_SERVICE_ROLE_KEY || 'neo-admin-fallback').digest('hex')
export const adminSig = (exp, actor) => createHmac('sha256', secret()).update(`admin|${exp}|${actor || ''}`).digest('base64url')
export const adminToken = (days = 7, actor = '') => {
  const exp = Date.now() + days * 864e5
  return `${exp}.${adminSig(exp, actor)}${actor ? '.' + actor : ''}`
}
export function adminOk(req) {
  const c = String(req.headers.cookie || '').split(';').map((x) => x.trim()).find((x) => x.startsWith('neo_admin='))
  if (!c) return false
  const tok = decodeURIComponent(c.slice(10))
  const m = /^(\d{13})\.([\w-]+)(?:\.([\w-]{36}))?$/.exec(tok); if (!m) return false
  const exp = Number(m[1]); if (exp < Date.now()) return false
  const want = adminSig(exp, m[3] || '')
  try { return timingSafeEqual(Buffer.from(m[2]), Buffer.from(want)) } catch { return false }
}
export const adminPasswordSet = () => !!process.env.ADMIN_PASSWORD
