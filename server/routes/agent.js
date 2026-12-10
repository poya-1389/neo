import { AGENT_SYSTEM_PROMPT, CORE_SYSTEM_PROMPT, SEARCH_RULES } from '../ai/system-prompt.js'
import { guard, cleanMessages, fitMessages, modelOf, tempOf, textOf, context, provider, failure, searchEnabled, tavily, streamAnswer } from '../lib.js'

// One pipeline for every message. Modes: chat (no search) | search (planner decides) | agent (always researches).
// Every event sent to the client corresponds to a real operation: a model call or a real web search request.
export default async function handler(req, res) {
  if (!(await guard(req, res, 'POST'))) return
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  const cleaned = cleanMessages(b.messages); const model = modelOf(b)
  if (!cleaned || !model) return res.status(400).json({ error: 'Invalid request.' })
  const messages = fitMessages(cleaned)
  const mode = b.mode === 'agent' ? 'agent' : b.mode === 'search' ? 'search' : 'chat'
  const ctrl = new AbortController(); res.on('close', () => ctrl.abort())
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' })
  const ka = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n') }, 8000)
  const send = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')
  const goal = textOf(lastUser?.content).slice(0, 1500)
  const tz = typeof b.tz === 'string' ? b.tz.slice(0, 60) : 'UTC'
  const base = mode === 'agent' ? AGENT_SYSTEM_PROMPT : CORE_SYSTEM_PROMPT
  let state = mode === 'chat' ? 'Web search is OFF for this message.' : 'Web search is unavailable on this server.'

  try {
    let queries = []; let wantImages = false
    if (mode !== 'chat' && searchEnabled()) {
      const agent = mode === 'agent'
      if (agent) send({ type: 'step', id: 'plan', label: 'plan', status: 'running' })
      let plan = { search: true, queries: [goal.slice(0, 200)], images: false, summary: '' }
      try {
        const hist = messages.slice(-6).map((m) => `${m.role}: ${textOf(m.content).slice(0, 500)}`).join('\n')
        const rule = agent
          ? 'Plan the research: 2 to 4 distinct, specific web search queries covering the objective from different angles.'
          : 'Decide whether answering needs live web information (current events, news, weather, prices, exchange rates, sports, recent facts about people or companies, anything that may have changed, or when the user asks to search). If yes give 1 or 2 specific queries; for general knowledge, coding, writing, math or chit-chat set search to false.'
        const up = await provider({ model, temperature: 0, max_tokens: 500, stream: false, messages: [
          { role: 'system', content: `${base}\n\n${context(b)}` },
          { role: 'user', content: `Conversation:\n${hist}\n\nUser timezone: ${tz}. If the user asks about weather or local information without naming a place, use the main city of that timezone.\n${rule}\nWrite queries in whatever language will find the best results. Set images to true only if pictures would clearly help (places, products, people, art, animals).\nReply with ONLY JSON: {"search":true|false,"summary":"one short sentence about the plan","images":true|false,"queries":["..."]}` }] }, ctrl.signal)
        if (!up.ok) throw new Error(await failure(up))
        const raw = (await up.json()).choices?.[0]?.message?.content || ''
        const j = JSON.parse(/\{[\s\S]*\}/.exec(raw)?.[0] || '{}')
        const q = (Array.isArray(j.queries) ? j.queries : []).map((x) => String(x).slice(0, 200)).filter(Boolean).slice(0, agent ? 4 : 2)
        plan = { search: agent ? true : j.search !== false && q.length > 0, queries: q.length ? q : plan.queries, images: j.images === true, summary: String(j.summary || '').slice(0, 200) }
        if (agent) send({ type: 'step', id: 'plan', status: 'done', detail: plan.summary })
      } catch (e) {
        if (ctrl.signal.aborted) return
        if (agent) send({ type: 'step', id: 'plan', status: 'error', detail: e.message })
      }
      if (plan.search) { queries = plan.queries; wantImages = plan.images } else state = 'Web search was on but this message did not need it.'
    }

    const sources = []; const imgs = []; const answers = []
    if (queries.length) {
      await Promise.all(queries.map(async (q, i) => {
        const id = `s${i}`
        send({ type: 'step', id, label: 'search', detail: q, status: 'running' })
        try {
          const r = await tavily(q, wantImages)
          if (r.answer) answers.push(r.answer)
          const fresh = r.results.filter((x) => !sources.some((y) => y.url === x.url)).map((x) => { const n = sources.length + 1; sources.push({ ...x, n }); return { n, title: x.title, url: x.url } })
          const im = r.images.filter((u) => !imgs.includes(u)); imgs.push(...im)
          if (fresh.length) send({ type: 'sources', items: fresh })
          if (im.length) send({ type: 'images', items: im })
          send({ type: 'step', id, status: 'done', count: fresh.length })
        } catch (e) { if (!ctrl.signal.aborted) send({ type: 'step', id, status: 'error', detail: e.message }) }
      }))
      if (ctrl.signal.aborted) return
      state = sources.length ? 'Web search was used for this message.' : 'A web search was attempted but returned no usable results; say so honestly and answer from your own knowledge, clearly marked as not live.'
    }

    send({ type: 'step', id: 'answer', label: 'answer', status: 'running' })
    const block = sources.length
      ? `\n\n${SEARCH_RULES}\n\n${answers.length ? `SEARCH ENGINE SUMMARY: ${answers.join(' ')}\n\n` : ''}SOURCES (fetched just now):\n${sources.map((s) => `[${s.n}] ${s.title} — ${s.url}\n${s.snippet}`).join('\n\n')}` : ''
    const system = `${base}\n\n${context(b)}\n${state}${block}`
    const { finish } = await streamAnswer({ model, temperature: tempOf(b), system, messages, send, signal: ctrl.signal })
    send({ type: 'step', id: 'answer', status: 'done' })
    send({ type: 'finish', reason: finish }); send({ type: 'done' })
  } catch (e) {
    if (!ctrl.signal.aborted) send({ type: 'error', code: e.code, message: e.message || 'Unexpected error' })
  } finally { clearInterval(ka); res.end() }
}
