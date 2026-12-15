import { guard, classify } from '../lib.js'
import { getProviders, getModelsConfig, getSite } from '../config.js'
import { setSearchKey, hasSearchKey } from '../tools.js'

const SKIP = /embed|whisper|tts|moderation|dall-e|davinci|babbage|transcribe|image|realtime|audio/i
// discovery cache: provider id → { models, t } (10 minutes)
const disc = new Map()
const TTL = 600000

async function discover(p, force = false) {
  const hit = disc.get(p.id)
  if (!force && hit && Date.now() - hit.t < TTL) return hit.models
  let models = []
  try {
    const r = await fetch(`${p.baseUrl}/models`, { headers: { Authorization: `Bearer ${p.apiKey}` }, signal: AbortSignal.timeout(15000) })
    if (r.ok) {
      const j = await r.json()
      const list = Array.isArray(j.data) ? j.data : Array.isArray(j.models) ? j.models : Array.isArray(j) ? j : []
      models = list.filter((m) => typeof m?.id === 'string').map((m) => ({ id: m.id, owner: m.owned_by, description: typeof m.description === 'string' ? m.description.slice(0, 220) : undefined, context: Number(m.context_length || m.context_window || m.max_context_length) || undefined }))
    } else { const t = await r.text(); console.error('models error', p.id, r.status, t.slice(0, 200)) }
  } catch (e) { console.error('models discover failed', p.id, e?.message) }
  disc.set(p.id, { t: Date.now(), models })
  return models
}

export default async function handler(req, res) {
  if (req.method === 'POST' && req.query.refresh === '1') {
    // admin forced refresh (the admin panel has its own auth; guard() would require a user login)
    const { adminOk } = await import('../config.js')
    if (!adminOk(req)) { res.status(401).json({ error: 'unauthorized' }); return }
    const ps = await getProviders(); disc.clear(); for (const p of ps) await discover(p, true)
    return res.status(200).json({ ok: true })
  }
  if (!(await guard(req, res, 'GET'))) return
  try {
    const site = await getSite()
    setSearchKey(site?.tavilyKey || '')
    const providers = await getProviders()
    const cfg = await getModelsConfig()
    // discover upstream models per provider (parallel, cached)
    const found = new Map()
    await Promise.all(providers.filter((p) => p.enabled).map(async (p) => { found.set(p.id, await discover(p)) }))

    let models
    if (cfg.entries.length) {
      // admin-curated list: only enabled entries, in the admin's order — never leak prompts or keys
      models = cfg.entries.filter((e) => e.enabled !== false).map((e) => {
        const up = (found.get(e.providerId) || []).find((m) => m.id === e.upstream)
        const prov = providers.find((x) => x.id === e.providerId)
        return {
          id: e.id, name: e.name || e.upstream, provider: prov?.name || '', owner: up?.owner,
          description: e.desc || up?.description, context: e.context || up?.context,
          tags: e.tags || [], tier: e.tier || '', locked: e.locked === true
        }
      })
    } else {
      // no curation yet: show every discovered model (previous behaviour)
      const list = []
      for (const p of providers.filter((x) => x.enabled)) for (const m of found.get(p.id) || []) {
        if (SKIP.test(m.id)) continue
        list.push({ id: m.id, name: m.id, provider: p.name, owner: m.owner, description: m.description, context: m.context, tags: [], tier: '', locked: false })
      }
      // optional fixed list from env (AI_MODELS=id1,id2,...) for providers whose /models endpoint is empty
      const manual = (process.env.AI_MODELS || '').split(/[,\n]/).map((x) => x.trim()).filter((x) => x && x.length <= 120)
      for (const id of manual) if (!list.some((m) => m.id === id)) list.push({ id, name: id, provider: process.env.AI_PROVIDER_NAME || '', manual: true, tags: [], tier: '', locked: false })
      models = list.sort((a, b) => a.id.localeCompare(b.id))
    }
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({
      models,
      features: {
        search: hasSearchKey() || !!site?.tavilyKey,
        images: !!(site?.image?.enabled && (site.image.model || site.image.chatModel) && (site.image.providerId ? providers.some((p) => p.id === site.image.providerId) : true)) || !!process.env.AI_IMAGE_MODEL
      }
    })
  } catch (e) {
    console.error('models failed', e?.message)
    const c = classify(0, e?.message || '')
    return res.status(502).json({ error: 'provider_down', detail: c.code })
  }
}
