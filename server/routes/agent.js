import { AGENT_SYSTEM_PROMPT, CORE_BASE_SYSTEM_PROMPT, FORMAT_RULES, AGENT_RULES, SEARCH_RULES, IMAGE_BLOCK } from '../ai/system-prompt.js'
import { guard, cleanMessages, fitMessages, cleanWorkspace, workspaceBlock, modelOf, tempOf, textOf, context, provider, providerError, streamAnswer, generateImage, logUsage, maxTokens, contextChars } from '../lib.js'
import { getSetting, getSite, resolveModel, providerById, defaultProvider, tavilyKey } from '../config.js'
import { TOOLS, TOOL_DOCS, availableTools, setSearchKey, describe, commonsImages, validateImages } from '../tools.js'

// One pipeline for every message. mode: chat | agent. web / image are the plugin switches (both default ON).
// Principle: best source first, fallback only when empty; every event sent to the client reflects a real operation.
const URLRE = /https?:\/\/[^\s<>"')\]]+/gi
const LIVE = /(آب[\s‌]*و[\s‌]*هوا|دمای|باران|برف|weather|forecast|temperature|ساعت|تاریخ|time in|قیمت|نرخ|دلار|یورو|طلا|سکه|ارز|بیت.?کوین|price|exchange|rate|convert|تبدیل|سرچ|جست.?وجو|search|google|اخبار|خبر|آخرین|جدیدترین|امروز|الان|اخیرا|latest|news|current|today|recent|\bnow\b|who is|کیست|چه کسی|ویکی|wikipedia|عکس|تصویر|تصاویر|photo|picture|image|نشان بده|نشون بده|show me|تحقیق|research|بررسی کن|معرفی کن|درباره|about|\d+\s*[-+*/×÷^]\s*\d+)/i
const IMGINTENT = /(بکش|نقاشی\s*کن|(?:بساز|تولید\s*کن|درست\s*کن|طراحی\s*کن)(?:\s+\S+){0,4}?\s*(?:تصویر|عکس|لوگو|نقاشی|پوستر|آیکون|بنر|والپیپر|ایلاستریشن)|(?:تصویر|عکس|لوگو|پوستر|نقاشی|ایلاستریشن)\s*(?:از|برای)?[^.\n]{0,50}(?:بساز|تولید\s*کن|درست\s*کن|بکش)|\bdraw\b|generate\s+(?:an?\s+|me\s+)?(?:image|picture|photo|logo|illustration|poster|wallpaper|artwork)|create\s+(?:an?\s+|me\s+)?(?:image|picture|logo|illustration|poster|wallpaper|artwork)|make\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|logo|poster|wallpaper|illustration))/i
const NOT_IMG = /\b(svg|css|html|canvas|code|script|function|python|javascript|react|api)\b|کد\b|اسکریپت|برنامه/i
const REFUSAL = /(?:\bI (?:can(?:no|')t|am unable to|am not able to|do not have|don't have)|I'm (?:unable|not able)|unfortunately,? I (?:can|cannot)|as an AI,? I)[^.\n]{0,90}(?:search|brows|internet|real[- ]time|live|current|images?|pictures?|photos?|generate|create|draw|access)|(?:نمی(?:‌|\s)?توانم|نمی‌تونم|قادر نیستم)[^.\n]{0,70}(?:جست|سرچ|اینترنت|لحظه|زنده|تصویر|عکس|بکش|بساز|دسترسی)|دسترسی\s*(?:مستقیم\s*)?به\s*(?:اینترنت|وب|اطلاعات\s*(?:لحظه|زنده))/i
const NUDGE = '(Reminder from the app, not from the user: Web search and image creation are ON and everything they produced is already in your system message — sources, tool notes, pictures, generated images. Do NOT say you cannot search, browse, access live data or show/create images. Answer the user\'s last request now, using that material.)'

const clip = (v, n = 200) => String(v ?? '').trim().slice(0, n)
function cleanArgs(tool, a = {}) {
  const o = {}
  for (const k of ['city', 'place', 'query', 'expression', 'url', 'base', 'lang', 'topic']) if (a[k] != null) o[k] = clip(a[k], k === 'url' ? 500 : 200)
  if (tool === 'currency' && a.symbols) o.symbols = (Array.isArray(a.symbols) ? a.symbols : String(a.symbols).split(/[,\s]+/)).slice(0, 12).map((s) => clip(s, 3))
  if (tool === 'search') o.images = false
  return o
}

async function planWithModel({ model, cfg, base, b, messages, agent, tools, signal }) {
  const hist = messages.slice(-6).map((m) => `${m.role}: ${textOf(m.content).slice(0, 500)}`).join('\n')
  const tz = typeof b.tz === 'string' ? b.tz.slice(0, 60) : 'UTC'
  const docs = tools.map((t) => `- ${t}: ${TOOL_DOCS[t]}`).join('\n')
  const up = await provider(cfg, { model, temperature: 0, max_tokens: 600, stream: false, messages: [
    { role: 'system', content: `${base}\n\n${context(b)}` },
    { role: 'user', content: `Conversation:\n${hist}\n\nUser timezone: ${tz} (if the user asks about weather/time/local info without naming a place, use the main city of that timezone).\n\nAvailable tools:\n${docs}\n\nChoose the BEST single source for this request first; prefer a specialised tool over general search. Add more steps only when truly needed: mark "fallback":true if a step should run only when the earlier ones returned nothing. At most ${agent ? 5 : 2} steps, each with a short "why" (in the user's language). If the request needs no live data or tools (chit-chat, general knowledge, coding, writing), return an empty steps list.\nAlso return "images": up to ${agent ? 4 : 3} short ENGLISH picture-search queries, one per visual subtopic (places, landmarks, animals, products, people, food, art, objects, historical events…), or [] if pictures would not help.\nReply with ONLY JSON: {"summary":"one short sentence","steps":[{"tool":"name","args":{},"fallback":false,"why":"..."}],"images":["..."]}` }] }, signal)
  if (!up.ok) throw await providerError(up)
  const raw = (await up.json()).choices?.[0]?.message?.content || ''
  const j = JSON.parse(/\{[\s\S]*\}/.exec(raw)?.[0] || '{}')
  return {
    summary: clip(j.summary, 200),
    steps: (Array.isArray(j.steps) ? j.steps : []).filter((s) => s && tools.includes(s.tool)).slice(0, agent ? 5 : 2).map((s) => ({ tool: s.tool, args: cleanArgs(s.tool, s.args), fallback: s.fallback === true, why: clip(s.why, 160) })),
    images: (Array.isArray(j.images) ? j.images : []).map((x) => clip(x, 100)).filter(Boolean).slice(0, agent ? 4 : 3)
  }
}

async function craftImagePrompt({ model, cfg, base, b, goal, signal }) {
  try {
    const up = await provider(cfg, { model, temperature: 0.7, max_tokens: 300, stream: false, messages: [
      { role: 'system', content: `${base}\n\n${context(b)}` },
      { role: 'user', content: `Write ONE detailed English prompt for an image generator that fulfils this request (subject, style, composition, lighting, colours, mood; no text overlays unless asked). Reply with the prompt only.\n\nRequest: ${goal}` }] }, signal)
    if (!up.ok) throw await providerError(up)
    const t = clip((await up.json()).choices?.[0]?.message?.content, 900).replace(/^["']|["']$/g, '')
    return t || goal
  } catch (e) { if (signal?.aborted || e.code === 'quota') throw e; return goal }
}

/** Image endpoint config: admin panel (site.image) → env fallback → null when unavailable. */
export async function imageCfg(site) {
  site = site || await getSite()
  const prov = async (id) => (id ? await providerById(id) : await defaultProvider())
  if (site?.image?.enabled) {
    const p = await prov(site.image.providerId)
    if (p) return { baseUrl: p.baseUrl, apiKey: p.apiKey, model: site.image.model || '', chatModel: site.image.chatModel || '' }
  }
  if (process.env.AI_IMAGE_MODEL || process.env.AI_IMAGE_CHAT_MODEL) {
    const p = await defaultProvider()
    return { baseUrl: (process.env.AI_IMAGE_BASE_URL || p?.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, ''), apiKey: process.env.AI_IMAGE_API_KEY || p?.apiKey || process.env.AI_API_KEY || '', model: process.env.AI_IMAGE_MODEL || '', chatModel: process.env.AI_IMAGE_CHAT_MODEL || '' }
  }
  return null
}

export default async function handler(req, res) {
  if (!(await guard(req, res, 'POST'))) return
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  const cleaned = cleanMessages(b.messages); const asked = modelOf(b)
  if (!cleaned || !asked) return res.status(400).json({ error: 'invalid' })
  const site = await getSite()
  const resolved = await resolveModel(asked)
  if (!resolved) { res.status(500).json({ error: 'config' }); return }
  const model = resolved.upstream
  const messages = fitMessages(cleaned, contextChars(site))
  const agent = b.mode === 'agent'; const web = b.web !== false
  const icfg = await imageCfg(site)
  let imagePlugin = b.image !== false && !!icfg
  const resume = typeof b.resume === 'string' ? b.resume.slice(0, 600000) : ''
  const ctrl = new AbortController(); res.on('close', () => ctrl.abort())
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' })
  const ka = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n') }, 8000)
  const send = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')
  const goal = textOf(lastUser?.content).slice(0, 1500)
  // system prompt: per-model override → global prompt from the admin panel → built-in default. Rendering rules are always appended.
  const globalPrompt = typeof (await getSetting('system_prompt', '')) === 'string' ? (await getSetting('system_prompt', '')).trim() : ''
  const coreBase = resolved.prompt || globalPrompt || CORE_BASE_SYSTEM_PROMPT
  const base = `${coreBase}\n\n${FORMAT_RULES}${agent ? `\n\n${AGENT_RULES}` : ''}`
  const turns = messages.filter((m) => m.role === 'user').length
  const t0 = Date.now(); let toolCount = 0; let out = ''
  setSearchKey(await tavilyKey())

  try {
    const tools = web ? availableTools() : []
    const state = []; const sources = []; const imgs = []; const notes = []
    let generated = []; let genNote = ''
    const maxSources = agent ? 8 : 5

    if (!resume) {
      // ---------- image creation (plugin) ----------
      if (imagePlugin && IMGINTENT.test(goal) && !NOT_IMG.test(goal)) {
        send({ type: 'step', id: 'img', label: 'image', status: 'running', detail: clip(goal, 80) }); send({ type: 'imagePending', prompt: clip(goal, 200) })
        try {
          const prompt = await craftImagePrompt({ model, cfg: resolved.provider, base, b, goal, signal: ctrl.signal })
          generated = await generateImage({ prompt, model, signal: ctrl.signal, cfg: icfg })
          send({ type: 'generated', urls: generated, prompt }); send({ type: 'step', id: 'img', status: 'done', detail: clip(prompt, 100) }); toolCount++
          genNote = `An image was generated from this prompt and is ALREADY displayed to the user: "${prompt}". Reply with one or two warm sentences about it (do not repeat the prompt, do not paste URLs); offer a variation.`
        } catch (e) {
          if (ctrl.signal.aborted) return
          console.error('image failed', e?.code, e?.message); send({ type: 'imageError', code: e.code || 'image_failed' }); send({ type: 'step', id: 'img', status: 'error' })
          genNote = `The user asked for an image but image creation failed (${e.code || 'error'}); tell them plainly and kindly, suggest trying again or choosing a different model; do NOT pretend an image exists.`
        }
      }

      // ---------- planning ----------
      let plan = { summary: '', steps: [], images: [] }
      if (web && !genNote) {
        const urls = [...new Set(goal.match(URLRE) || [])].slice(0, 2)
        if (urls.length && tools.includes('read')) plan = { summary: '', steps: urls.map((u) => ({ tool: 'read', args: { url: u }, fallback: false, why: '' })), images: [] }
        else if (agent || LIVE.test(goal)) {
          if (agent) send({ type: 'step', id: 'plan', label: 'plan', status: 'running' })
          try { plan = await planWithModel({ model, cfg: resolved.provider, base, b, messages, agent, tools, signal: ctrl.signal }) } catch (e) {
            if (ctrl.signal.aborted) return
            if (e.code === 'quota' || e.code === 'rate' || e.code === 'provider_auth') throw e
            plan = { summary: '', steps: tools.includes('search') ? [{ tool: 'search', args: { query: goal.slice(0, 200) }, fallback: false, why: '' }] : [], images: [] }
          }
          if (agent) send({ type: 'step', id: 'plan', status: 'done', detail: plan.summary })
        }
      }

      // ---------- tools: best source first ----------
      let anyOk = false; let attempted = false; let tavilyImgs = []
      const runStep = async (step, i) => {
        attempted = true; const id = `t${i}`; toolCount++
        send({ type: 'step', id, label: step.tool, detail: describe(step), why: step.why, status: 'running' })
        try {
          const r = await TOOLS[step.tool]({ ...step.args, images: plan.images.length > 0 })
          const fresh = r.results.filter((x) => sources.length < maxSources && !sources.some((y) => y.url === x.url)).map((x) => { const n = sources.length + 1; sources.push({ ...x, n }); return { n, title: x.title, url: x.url } })
          if (r.answer) notes.push(r.answer)
          tavilyImgs.push(...r.images)
          if (fresh.length) send({ type: 'sources', step: id, items: fresh })
          const ok = fresh.length > 0 || !!r.answer || r.images.length > 0
          if (ok) anyOk = true
          send({ type: 'step', id, status: ok ? 'done' : 'error', count: fresh.length })
        } catch (e) { console.error('tool failed', step.tool, e?.message); if (!ctrl.signal.aborted) send({ type: 'step', id, status: 'error', detail: '' }) }
      }
      const idx = (st) => plan.steps.indexOf(st)
      if (agent) {
        await Promise.all(plan.steps.filter((s) => !s.fallback).map((s) => runStep(s, idx(s))))
        for (const s of plan.steps.filter((x) => x.fallback)) { if (anyOk || ctrl.signal.aborted) break; await runStep(s, idx(s)) }
      } else {
        for (const s of plan.steps) { if (ctrl.signal.aborted) return; if (s.fallback && anyOk) continue; if (anyOk) break; await runStep(s, idx(s)) }
      }
      if (ctrl.signal.aborted) return

      // deep read: in Agent mode actually open the best pages instead of trusting snippets
      if (agent && tools.includes('read')) {
        const top = sources.filter((s) => !/wikipedia\.org|open-meteo\.com|open\.er-api\.com/.test(s.url)).slice(0, 2)
        await Promise.all(top.map(async (s, k) => {
          const id = `r${k}`; toolCount++; send({ type: 'step', id, label: 'read', detail: new URL(s.url).hostname.replace(/^www\./, ''), status: 'running' })
          try { const r = await TOOLS.read({ url: s.url }); const deep = r.results[0]?.snippet; if (deep) { s.snippet = deep.slice(0, 3500); send({ type: 'step', id, status: 'done', count: 0 }) } else send({ type: 'step', id, status: 'error' }) }
          catch { if (!ctrl.signal.aborted) send({ type: 'step', id, status: 'error' }) }
        }))
        if (ctrl.signal.aborted) return
      }

      // ---------- pictures (verified to load) ----------
      if (web && (plan.images.length || tavilyImgs.length)) {
        send({ type: 'step', id: 'ph', label: 'photos', detail: plan.images.slice(0, 3).join(' · '), status: 'running' })
        const cands = []
        await Promise.all(plan.images.map(async (q) => { try { cands.push(...(await commonsImages(q, 3)).map((x) => ({ ...x, q }))) } catch { /* try next source */ } }))
        const good = await validateImages([...cands, ...tavilyImgs], agent ? 10 : 8)
        imgs.push(...good)
        if (good.length) send({ type: 'images', items: good.map((x) => x.url) })
        send({ type: 'step', id: 'ph', status: good.length ? 'done' : 'error', count: good.length })
        if (ctrl.signal.aborted) return
      }
      if (attempted || imgs.length) state.push(anyOk || imgs.length ? 'Live tools were used for this message.' : 'The live lookup returned nothing usable; say so honestly and answer from your own knowledge, clearly marked as not live.')
      else state.push(web ? 'Web search is ON but this message did not need it.' : 'Web search plugin is OFF for this message (the user can switch it on in Plugins).')
    } else state.push('You are resuming your own interrupted answer.')

    state.push(imagePlugin ? 'Image creation plugin is ON.' : 'Image creation plugin is OFF (the user can switch it on in Plugins).')
    const block = [
      sources.length ? `${SEARCH_RULES}\n\nSOURCES (fetched just now):\n${sources.map((s) => `[${s.n}] ${s.title} — ${s.url}\n${s.snippet}`).join('\n\n')}` : '',
      notes.length ? `TOOL NOTES:\n${notes.join('\n')}` : '',
      imgs.length ? `${IMAGE_BLOCK}\n${imgs.map((x, i) => `(${i + 1}) ${x.url} — ${x.description || 'picture'}`).join('\n')}` : '',
      genNote
    ].filter(Boolean).join('\n\n')
    const ws = workspaceBlock(cleanWorkspace(b.workspace), Number(site?.workspaceChars) || parseInt(process.env.AI_WORKSPACE_CHARS || '', 10) || 120000)
    const system = `${base}\n\n${context(b)} Conversation turns so far: ${turns}.\n${state.join(' ')}${ws ? `\n\n${ws}` : ''}${block ? `\n\n${block}` : ''}`

    // "thinking" feedback for reasoning models
    let thinking = false
    const sendA = (o) => {
      if (o.type === 'thinking') { if (!thinking) { thinking = true; send({ type: 'step', id: 'think', label: 'think', status: 'running' }) } return }
      if (o.type === 'delta') { if (thinking) { thinking = false; send({ type: 'step', id: 'think', status: 'done' }) } out += o.text }
      send(o)
    }
    send({ type: 'step', id: 'answer', label: 'answer', status: 'running' })
    const toolsOn = sources.length || imgs.length || notes.length || generated.length || genNote
    const { finish, cut, full } = await streamAnswer({ model, temperature: tempOf(b), system, messages, send: sendA, signal: ctrl.signal, resumeFrom: resume, refusal: toolsOn && !resume ? { re: REFUSAL, nudge: NUDGE } : null, cfg: resolved.provider, maxTok: maxTokens(site) })
    send({ type: 'step', id: 'answer', status: 'done' })

    // the model asked for an image itself with an ```image block
    if (imagePlugin && !generated.length && !cut && !resume) {
      const m = /```image\s*\n([\s\S]*?)```/.exec(full)
      const prompt = m && clip(m[1].replace(/^\s*prompt:\s*/i, ''), 900)
      if (prompt) {
        send({ type: 'step', id: 'img', label: 'image', status: 'running', detail: clip(prompt, 80) }); send({ type: 'imagePending', prompt: clip(prompt, 200) })
        try { const urls = await generateImage({ prompt, model, signal: ctrl.signal, cfg: icfg }); send({ type: 'generated', urls, prompt }); send({ type: 'step', id: 'img', status: 'done' }); toolCount++ }
        catch (e) { if (!ctrl.signal.aborted) { send({ type: 'imageError', code: e.code || 'image_failed' }); send({ type: 'step', id: 'img', status: 'error' }) } }
      }
    }
    send({ type: 'finish', reason: finish, cut }); send({ type: 'done', ms: Date.now() - t0 })
    logUsage(req, { model: resolved.entry?.name || model, mode: agent ? 'agent' : 'chat', chars_in: system.length + messages.reduce((n, m) => n + textOf(m.content).length, 0), chars_out: out.length, tools: toolCount, ms: Date.now() - t0 })
  } catch (e) {
    console.error('agent error', e?.code, e?.message)
    if (!ctrl.signal.aborted) send({ type: 'error', code: e.code || 'provider_error', mins: e.mins, partial: out.length > 0 })
  } finally { clearInterval(ka); res.end() }
}
