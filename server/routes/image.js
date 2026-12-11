import { guard, classify } from '../lib.js'

// Image generation through an OpenAI-compatible /images/generations endpoint. Enabled only when AI_IMAGE_MODEL is set.
export default async function handler(req, res) {
  if (!(await guard(req, res, 'POST'))) return
  const model = process.env.AI_IMAGE_MODEL
  if (!model) return res.status(503).json({ error: 'images_unavailable' })
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  const prompt = String(b.prompt || '').trim().slice(0, 2000)
  if (!prompt) return res.status(400).json({ error: 'invalid' })
  const size = ['1024x1024', '1024x1536', '1536x1024', '1792x1024', '1024x1792'].includes(b.size) ? b.size : '1024x1024'
  const base = (process.env.AI_IMAGE_BASE_URL || process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
  const key = process.env.AI_IMAGE_API_KEY || process.env.AI_API_KEY
  try {
    const r = await fetch(`${base}/images/generations`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, prompt, n: 1, size }), signal: AbortSignal.timeout(120000) })
    if (!r.ok) { const t = await r.text(); console.error('image error', r.status, t.slice(0, 300)); const c = classify(r.status, t); return res.status(c.code === 'quota' ? 429 : 502).json({ error: c.code, mins: c.mins }) }
    const d = (await r.json()).data?.[0]
    const url = d?.url && /^https:\/\//.test(d.url) ? d.url : d?.b64_json ? `data:image/png;base64,${d.b64_json}` : null
    if (!url) return res.status(502).json({ error: 'image_failed' })
    return res.status(200).json({ images: [url] })
  } catch (e) { console.error('image failed', e?.message); return res.status(502).json({ error: 'image_failed' }) }
}
