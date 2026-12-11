import { guard, classify } from '../lib.js'

const SKIP = /embed|whisper|tts|moderation|dall-e|davinci|babbage|transcribe|image|realtime|audio/i

export default async function handler(req, res) {
  if (!(await guard(req, res, 'GET'))) return

  const key = process.env.AI_API_KEY
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
  try {
    const r = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } })
    if (!r.ok) { const t = await r.text(); console.error('models error', r.status, t.slice(0, 300)); const c = classify(r.status, t); return res.status(c.code === 'quota' ? 429 : 502).json({ error: c.code, mins: c.mins }) }
    const j = await r.json()
    const list = Array.isArray(j.data) ? j.data : Array.isArray(j.models) ? j.models : Array.isArray(j) ? j : []
    const provider = process.env.AI_PROVIDER_NAME || '' // never derive a label from the API hostname
    const models = list
      .filter((m) => typeof m?.id === 'string' && !SKIP.test(m.id))
      .map((m) => ({
        id: m.id,
        name: m.name || m.id,
        provider,
        owner: m.owned_by,
        description: typeof m.description === 'string' ? m.description.slice(0, 220) : undefined,
        context: Number(m.context_length || m.context_window || m.max_context_length) || undefined
      }))
      .sort((a, b) => a.id.localeCompare(b.id))
    // Optional fixed list from env (AI_MODELS=id1,id2,...) for providers whose /models endpoint is empty
    const manual = (process.env.AI_MODELS || '').split(/[,\n]/).map((x) => x.trim()).filter((x) => x && x.length <= 120)
    for (const id of manual) if (!models.some((m) => m.id === id)) models.push({ id, name: id, provider, manual: true })
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({ models, features: { search: true, fullSearch: !!process.env.TAVILY_API_KEY, images: !!process.env.AI_IMAGE_MODEL } })
  } catch (e) {
    console.error('models failed', e?.message)
    return res.status(502).json({ error: 'provider_down' })
  }
}
