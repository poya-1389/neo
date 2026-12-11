import { AGENT_SYSTEM_PROMPT, CORE_SYSTEM_PROMPT, SEARCH_RULES, IMAGE_BLOCK } from '../ai/system-prompt.js'
import { guard, cleanMessages, fitMessages, modelOf, tempOf, textOf, context, provider, providerError, streamAnswer } from '../lib.js'
import { TOOLS, TOOL_DOCS, availableTools, describe } from '../tools.js'

// One pipeline for every message. Modes: chat (no tools) | search (tools when the message needs live data) | agent (always plans tools).
// Principle: pick the BEST source for the job first, only fall back to another source when the first returned nothing.
// Every event sent to the client corresponds to a real operation (a model call or a real tool request).
const URLRE = /https?:\/\/[^\s<>"')\]]+/gi
const LIVE = /(آب[\s‌]*و[\s‌]*هوا|دمای|باران|برف|weather|forecast|temperature|ساعت|تاریخ|time in|قیمت|نرخ|دلار|یورو|طلا|سکه|ارز|بیت.?کوین|price|exchange|rate|convert|تبدیل|سرچ|جست.?وجو|search|google|اخبار|خبر|آخرین|جدیدترین|امروز|الان|اخیرا|latest|news|current|today|recent|\bnow\b|who is|کیست|چه کسی|ویکی|wikipedia|عکس|تصویر|photo|picture|image|نشان بده|نشون بده|show me|\d+\s*[-+*/×÷^]\s*\d+)/i

const clip = (v, n = 200) => String(v ?? '').trim().slice(0, n)
function cleanArgs(tool, a = {}) {
  const o = {}
  for (const k of ['city', 'place', 'query', 'expression', 'url', 'base', 'lang', 'topic']) if (a[k] != null) o[k] = clip(a[k], k === 'url' ? 500 : 200)
  if (tool === 'currency' && a.symbols) o.symbols = (Array.isArray(a.symbols) ? a.symbols : String(a.symbols).split(/[,\s]+/)).slice(0, 12).map((s) => clip(s, 3))
  if (tool === 'search') o.images = a.images === true
  return o
}

async function planWithModel({ model, base, b, messages, goal, agent, tools, signal }) {
  const hist = messages.slice(-6).map((m) => `${m.role}: ${textOf(m.content).slice(0, 500)}`).join('\n')
  const tz = typeof b.tz === 'string' ? b.tz.slice(0, 60) : 'UTC'
  const docs = tools.map((t) => `- ${t}: ${TOOL_DOCS[t]}`).join('\n')
  const up = await provider({ model, temperature: 0, max_tokens: 500, stream: false, messages: [
    { role: 'system', content: `${base}\n\n${context(b)}` },
    { role: 'user', content: `Conversation:\n${hist}\n\nUser timezone: ${tz} (if the user asks about weather/time/local info without naming a place, use the main city of that timezone).\n\nAvailable tools:\n${docs}\n\nChoose the BEST single source for this request first; prefer a specialised tool over general search. Add a second step only when truly needed: mark "fallback":true if it should run only if the previous step returned nothing. Use at most ${agent ? 4 : 2} steps. If the request needs no live data or tools (chit-chat, general knowledge, coding, writing), return an empty steps list.\nReply with ONLY JSON: {"summary":"one short sentence","steps":[{"tool":"name","args":{},"fallback":false}]}` }] }, signal)
  if (!up.ok) throw await providerError(up)
  const raw = (await up.json()).choices?.[0]?.message?.content || ''
  const j = JSON.parse(/\{[\s\S]*\}/.exec(raw)?.[0] || '{}')
  const steps = (Array.isArray(j.steps) ? j.steps : []).filter((s) => s && tools.includes(s.tool)).slice(0, agent ? 4 : 2).map((s) => ({ tool: s.tool, args: cleanArgs(s.tool, s.args), fallback: s.fallback === true }))
  return { summary: clip(j.summary, 200), steps }
}

export default async function handler(req, res) {
  if (!(await guard(req, res, 'POST'))) return
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  const cleaned = cleanMessages(b.messages); const model = modelOf(b)
  if (!cleaned || !model) return res.status(400).json({ error: 'invalid' })
  const messages = fitMessages(cleaned)
  const mode = b.mode === 'agent' ? 'agent' : b.mode === 'search' ? 'search' : 'chat'
  const agent = mode === 'agent'
  const ctrl = new AbortController(); res.on('close', () => ctrl.abort())
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' })
  const ka = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n') }, 8000)
  const send = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')
  const goal = textOf(lastUser?.content).slice(0, 1500)
  const base = agent ? AGENT_SYSTEM_PROMPT : CORE_SYSTEM_PROMPT
  const imageNote = process.env.AI_IMAGE_MODEL ? 'Image creation is available (the image button in the message box).' : 'Image creation is not configured.'
  let state = mode === 'chat' ? 'Web tools are OFF for this message (the user can switch them on with the globe button, or use Agent).' : 'Web tools were on but this message did not need them.'

  try {
    const tools = availableTools(); let plan = { summary: '', steps: [] }
    if (mode !== 'chat') {
      const urls = [...new Set(goal.match(URLRE) || [])].slice(0, 2)
      if (urls.length && tools.includes('read')) plan = { summary: '', steps: urls.map((u) => ({ tool: 'read', args: { url: u }, fallback: false })) }
      else if (agent || LIVE.test(goal)) {
        if (agent) send({ type: 'step', id: 'plan', label: 'plan', status: 'running' })
        try { plan = await planWithModel({ model, base, b, messages, goal, agent, tools, signal: ctrl.signal }) } catch (e) {
          if (ctrl.signal.aborted) return
          if (e.code === 'quota' || e.code === 'rate' || e.code === 'provider_auth') throw e // the answer would fail the same way
          plan = { summary: '', steps: tools.includes('search') ? [{ tool: 'search', args: { query: goal.slice(0, 200) }, fallback: false }] : [] }
        }
        if (agent) send({ type: 'step', id: 'plan', status: 'done', detail: plan.summary })
      }
    }

    const sources = []; const imgs = []; const notes = []
    const maxSources = agent ? 8 : 5; let anyOk = false; let attempted = false
    for (let i = 0; i < plan.steps.length; i++) {
      const step = plan.steps[i]
      if (step.fallback && anyOk) continue
      if (anyOk && !agent) break
      if (ctrl.signal.aborted) return
      attempted = true; const id = `t${i}`
      send({ type: 'step', id, label: step.tool, detail: describe(step), status: 'running' })
      try {
        const r = await TOOLS[step.tool](step.args)
        const fresh = r.results.filter((x) => sources.length < maxSources && !sources.some((y) => y.url === x.url)).map((x) => { const n = sources.length + 1; sources.push({ ...x, n }); return { n, title: x.title, url: x.url } })
        if (r.answer) notes.push(r.answer)
        const im = r.images.filter((x) => !imgs.some((y) => y.url === x.url)).slice(0, 8 - imgs.length); imgs.push(...im)
        if (fresh.length) send({ type: 'sources', items: fresh })
        if (im.length) send({ type: 'images', items: im.map((x) => x.url) })
        const ok = fresh.length > 0 || !!r.answer || im.length > 0
        if (ok) anyOk = true
        send({ type: 'step', id, status: ok ? 'done' : 'error', count: fresh.length })
      } catch (e) { console.error('tool failed', step.tool, e?.message); if (!ctrl.signal.aborted) send({ type: 'step', id, status: 'error', detail: '' }) }
    }
    if (attempted) state = anyOk ? 'Live tools were used for this message.' : 'The live lookup returned nothing usable; say so honestly and answer from your own knowledge, clearly marked as not live.'

    send({ type: 'step', id: 'answer', label: 'answer', status: 'running' })
    const block = [
      sources.length ? `${SEARCH_RULES}\n\nSOURCES (fetched just now):\n${sources.map((s) => `[${s.n}] ${s.title} — ${s.url}\n${s.snippet}`).join('\n\n')}` : '',
      notes.length ? `TOOL NOTES:\n${notes.join('\n')}` : '',
      imgs.length ? `${IMAGE_BLOCK}\n${imgs.map((x, i) => `(${i + 1}) ${x.url} — ${x.description || 'picture'}`).join('\n')}` : ''
    ].filter(Boolean).join('\n\n')
    const system = `${base}\n\n${context(b)}\n${state} ${imageNote}${block ? `\n\n${block}` : ''}`
    const { finish } = await streamAnswer({ model, temperature: tempOf(b), system, messages, send, signal: ctrl.signal })
    send({ type: 'step', id: 'answer', status: 'done' })
    send({ type: 'finish', reason: finish }); send({ type: 'done' })
  } catch (e) {
    console.error('agent error', e?.code, e?.message)
    if (!ctrl.signal.aborted) send({ type: 'error', code: e.code || 'provider_error', mins: e.mins })
  } finally { clearInterval(ka); res.end() }
}
