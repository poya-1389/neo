import { CORE_SYSTEM_PROMPT } from '../server/ai/system-prompt.js'
import { guard, cleanMessages, modelOf, tempOf, context, provider, failure, maxTokens } from '../server/lib.js'

export default async function handler(req, res) {
  if (!guard(req, res, 'POST')) return
  const b = req.body
  if (!b || typeof b !== 'object') return res.status(400).json({ error: 'Invalid JSON body.' })
  const messages = cleanMessages(b.messages); const model = modelOf(b)
  if (!messages) return res.status(400).json({ error: 'Invalid messages.' })
  if (!model) return res.status(400).json({ error: 'A valid model is required.' })
  const wantStream = b.stream === true
  const ctrl = new AbortController(); res.on('close', () => ctrl.abort())

  let up
  try {
    up = await provider({ model, messages: [{ role: 'system', content: `${CORE_SYSTEM_PROMPT}\n\n${context(b)}` }, ...messages], temperature: tempOf(b), max_tokens: maxTokens(), stream: wantStream }, ctrl.signal)
  } catch (e) { return res.status(502).json({ error: 'Could not reach the AI provider: ' + e.message }) }
  if (!up.ok) return res.status(up.status).json({ error: await failure(up) })
  if (!wantStream) return res.status(200).json(await up.json())

  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' })
  try {
    const reader = up.body.getReader()
    for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(Buffer.from(value)) }
  } catch { /* client aborted */ }
  res.end()
}
