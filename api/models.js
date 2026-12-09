const SKIP = /embed|whisper|tts|moderation|dall-e|davinci|babbage|transcribe|image|realtime|audio/i

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const key = process.env.AI_API_KEY
  if (!key) return res.status(500).json({ error: 'AI_API_KEY is not configured on the server.' })
  const code = process.env.ACCESS_CODE
  if (code && req.headers['x-access-code'] !== code) return res.status(401).json({ error: 'Invalid or missing access code.' })

  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
  try {
    const r = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } })
    if (!r.ok) {
      const t = await r.text()
      let msg = t.slice(0, 300)
      try { const j = JSON.parse(t); msg = j.error?.message || j.message || msg } catch { /* raw */ }
      return res.status(r.status).json({ error: msg || 'Provider error' })
    }
    const j = await r.json()
    const list = Array.isArray(j.data) ? j.data : Array.isArray(j.models) ? j.models : Array.isArray(j) ? j : []
    let provider = process.env.AI_PROVIDER_NAME
    if (!provider) { try { provider = new URL(base).hostname } catch { provider = 'provider' } }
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
    res.setHeader('Cache-Control', 's-maxage=60')
    return res.status(200).json({ models, features: { search: !!process.env.TAVILY_API_KEY } })
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach the AI provider: ' + e.message })
  }
}
