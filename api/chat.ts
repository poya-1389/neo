import type { VercelRequest, VercelResponse } from '@vercel/node'

const ROLES = new Set(['system', 'user', 'assistant'])

function bad(res: VercelResponse, code: number, error: string) {
  return res.status(code).json({ error })
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return bad(res, 405, 'Method not allowed')
  const key = process.env.AI_API_KEY
  if (!key) return bad(res, 500, 'AI_API_KEY is not configured on the server.')
  const code = process.env.ACCESS_CODE
  if (code && req.headers['x-access-code'] !== code) return bad(res, 401, 'Invalid or missing access code.')

  const b = req.body
  if (!b || typeof b !== 'object') return bad(res, 400, 'Invalid JSON body.')
  const { messages, model, temperature, max_tokens, stream } = b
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

  let upstream: Response
  try {
    upstream = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, temperature: temp, max_tokens: max, stream: wantStream }),
      signal: ctrl.signal
    })
  } catch (e) {
    return bad(res, 502, 'Could not reach the AI provider: ' + (e as Error).message)
  }

  if (!upstream.ok) {
    const txt = await upstream.text()
    let msg = txt.slice(0, 500)
    try { const j = JSON.parse(txt); msg = j.error?.message || j.message || msg } catch { /* keep raw */ }
    return bad(res, upstream.status, msg || 'Provider error')
  }

  if (!wantStream) {
    const j = await upstream.json()
    return res.status(200).json(j)
  }

  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' })
  try {
    const reader = upstream.body!.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      res.write(Buffer.from(value))
    }
  } catch { /* client aborted */ }
  res.end()
}
