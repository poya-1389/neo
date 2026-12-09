import { AGENT_SYSTEM_PROMPT, CORE_SYSTEM_PROMPT, SEARCH_RULES } from '../server/ai/system-prompt.js'
import { guard, cleanMessages, modelOf, tempOf, textOf, context, provider, failure, maxTokens, searchEnabled, tavily } from '../server/lib.js'

// Research pipeline. Every event sent to the client corresponds to a real operation:
// a model call (plan / answer) or a real web search request.
export default async function handler(req, res) {
  if (!guard(req, res, 'POST')) return
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  const messages = cleanMessages(b.messages); const model = modelOf(b)
  if (!messages || !model) return res.status(400).json({ error: 'Invalid request.' })
  const agent = b.mode === 'agent'
  const ctrl = new AbortController(); res.on('close', () => ctrl.abort())
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' })
  const send = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')
  const goal = textOf(lastUser?.content).slice(0, 1500)

  try {
    let queries = [goal.slice(0, 200)]
    if (agent) {
      send({ type: 'step', id: 'plan', label: 'plan', status: 'running' })
      try {
        const hist = messages.slice(-5).map((m) => `${m.role}: ${textOf(m.content).slice(0, 400)}`).join('\n')
        const up = await provider({ model, temperature: 0.2, max_tokens: 700, stream: false, messages: [
          { role: 'system', content: `${AGENT_SYSTEM_PROMPT}\n\n${context(b)}` },
          { role: 'user', content: `Conversation:\n${hist}\n\nPlan the research for the user's latest objective. Reply with ONLY JSON: {"summary":"one short sentence","queries":["up to 4 distinct, specific web search queries"]}` }] }, ctrl.signal)
        if (!up.ok) throw new Error(await failure(up))
        const raw = (await up.json()).choices?.[0]?.message?.content || ''
        const j = JSON.parse(/\{[\s\S]*\}/.exec(raw)?.[0] || '{}')
        const q = (Array.isArray(j.queries) ? j.queries : []).map((x) => String(x).slice(0, 200)).filter(Boolean).slice(0, 4)
        if (q.length) queries = q
        send({ type: 'step', id: 'plan', status: 'done', detail: String(j.summary || '').slice(0, 200) })
      } catch (e) {
        if (ctrl.signal.aborted) return
        send({ type: 'step', id: 'plan', status: 'error', detail: e.message })
      }
    }

    const sources = []
    if (searchEnabled()) {
      for (let i = 0; i < queries.length; i++) {
        const id = `s${i}`
        send({ type: 'step', id, label: 'search', detail: queries[i], status: 'running' })
        try {
          const found = (await tavily(queries[i])).filter((x) => !sources.some((y) => y.url === x.url))
          const fresh = found.map((x) => { const n = sources.length + 1; sources.push({ ...x, n }); return { n, title: x.title, url: x.url } })
          send({ type: 'sources', items: fresh })
          send({ type: 'step', id, status: 'done', count: fresh.length })
        } catch (e) { if (ctrl.signal.aborted) return; send({ type: 'step', id, status: 'error', detail: e.message }) }
      }
    } else send({ type: 'notice', code: 'search_unavailable' })

    send({ type: 'step', id: 'answer', label: 'answer', status: 'running' })
    const block = sources.length ? `\n\n${SEARCH_RULES}\n\nSOURCES (fetched just now):\n${sources.map((s) => `[${s.n}] ${s.title} — ${s.url}\n${s.snippet}`).join('\n\n')}` : ''
    const up = await provider({ model, temperature: tempOf(b), max_tokens: maxTokens(), stream: true, messages: [
      { role: 'system', content: `${agent ? AGENT_SYSTEM_PROMPT : CORE_SYSTEM_PROMPT}\n\n${context(b)}${block}` }, ...messages] }, ctrl.signal)
    if (!up.ok) throw new Error(await failure(up))
    const reader = up.body.getReader(); const dec = new TextDecoder(); let buf = ''
    for (;;) {
      const { done, value } = await reader.read(); if (done) break
      buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop() || ''
      for (const ln of lines) {
        const l = ln.trim(); if (!l.startsWith('data:')) continue
        const d = l.slice(5).trim(); if (d === '[DONE]') continue
        let j; try { j = JSON.parse(d) } catch { continue }
        const c = j.choices?.[0]?.delta?.content; if (c) send({ type: 'delta', text: c })
        const fr = j.choices?.[0]?.finish_reason; if (fr) send({ type: 'finish', reason: fr })
      }
    }
    send({ type: 'step', id: 'answer', status: 'done' })
  } catch (e) {
    if (!ctrl.signal.aborted) send({ type: 'error', message: e.message || 'Unexpected error' })
  } finally { res.end() }
}
