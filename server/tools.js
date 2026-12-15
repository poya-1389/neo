// Real tools the agent can use. Each returns { results:[{title,url,snippet}], answer:string, images:[{url,description}] }.
// "results" are citable web sources; "answer" is extra text for the model (not a citable source).
const UA = 'NeoAi/1.0'
const empty = () => ({ results: [], answer: '', images: [] })

async function getJSON(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers || {}) }, signal: AbortSignal.timeout(12000) })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r.json()
}
const cache = new Map()
async function cached(key, ttl, fn) {
  const h = cache.get(key); if (h && Date.now() - h.t < ttl) return h.v
  const v = await fn(); cache.set(key, { t: Date.now(), v }); if (cache.size > 300) cache.delete(cache.keys().next().value); return v
}
// Tavily key: env fallback + the admin panel can override it per request (server/routes/agent.js).
let SEARCH_KEY = process.env.TAVILY_API_KEY || process.env.TAVILY_KEY || ''
export const setSearchKey = (k) => { if (typeof k === 'string' && k.trim()) SEARCH_KEY = k.trim() }
export const hasSearchKey = () => !!SEARCH_KEY
const str = (v, n = 120) => String(v ?? '').trim().slice(0, n)

const WMO = { 0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'rime fog', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'heavy freezing drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'heavy freezing rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains', 80: 'rain showers', 81: 'rain showers', 82: 'violent rain showers', 85: 'snow showers', 86: 'heavy snow showers', 95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with heavy hail' }

async function geocode(name) {
  const q = str(name, 80); if (!q) throw new Error('no place')
  const j = await cached('geo:' + q.toLowerCase(), 864e5, () => getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=en&format=json`))
  if (!j.results?.[0]) throw new Error('place not found'); return j.results[0]
}

async function weather({ city }) {
  const g = await geocode(city)
  const j = await cached(`w:${g.latitude},${g.longitude}`, 600000, () => getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=4&timezone=auto`))
  const c = j.current; const d = j.daily; const place = [g.name, g.admin1, g.country].filter(Boolean).join(', ')
  const days = d.time.map((t, i) => `${t}: ${WMO[d.weather_code[i]] || 'n/a'}, ${Math.round(d.temperature_2m_min[i])}–${Math.round(d.temperature_2m_max[i])}°C, rain chance ${d.precipitation_probability_max[i] ?? 'n/a'}%`)
  const text = `Now in ${place} (local time ${String(c.time).replace('T', ' ')}): ${WMO[c.weather_code] || 'n/a'}, ${Math.round(c.temperature_2m)}°C (feels like ${Math.round(c.apparent_temperature)}°C), humidity ${c.relative_humidity_2m}%, wind ${Math.round(c.wind_speed_10m)} km/h, precipitation ${c.precipitation} mm.\nForecast:\n${days.join('\n')}`
  return { ...empty(), results: [{ title: `Weather — ${place}`, url: 'https://open-meteo.com/', snippet: text }] }
}

async function time({ place }) {
  let tz = null; let label = str(place, 80)
  if (/^[A-Za-z_]+\/[A-Za-z_\-/]+$/.test(label)) tz = label
  else { const g = await geocode(label); tz = g.timezone; label = [g.name, g.country].filter(Boolean).join(', ') }
  const now = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'long', timeZone: tz }).format(new Date())
  return { ...empty(), answer: `Current time in ${label} (${tz}): ${now}` }
}

async function currency({ base = 'USD', symbols }) {
  base = str(base, 3).toUpperCase(); if (!/^[A-Z]{3}$/.test(base)) throw new Error('bad currency')
  const j = await cached('fx:' + base, 3600000, () => getJSON(`https://open.er-api.com/v6/latest/${base}`))
  if (j.result !== 'success') throw new Error('rates unavailable')
  const want = (Array.isArray(symbols) ? symbols : str(symbols, 80).split(/[,\s]+/)).map((s) => str(s, 3).toUpperCase()).filter((s) => /^[A-Z]{3}$/.test(s)).slice(0, 12)
  const list = (want.length ? want : ['USD', 'EUR', 'GBP', 'TRY', 'AED', 'CNY', 'JPY', 'IRR']).filter((s) => s !== base && j.rates[s])
  const text = `Reference exchange rates (updated ${j.time_last_update_utc}). These are reference rates; local free-market rates (for example the street rate in Iran) can differ a lot — use a web search for those.\n${list.map((s) => `1 ${base} = ${j.rates[s]} ${s}`).join('\n')}`
  return { ...empty(), results: [{ title: `Exchange rates for ${base}`, url: 'https://open.er-api.com/', snippet: text }] }
}

async function wiki({ query, lang = 'en' }) {
  lang = /^[a-z]{2,3}$/.test(lang) ? lang : 'en'
  const s = await getJSON(`https://${lang}.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(str(query, 150))}&limit=2`)
  const out = empty()
  for (const p of (s.pages || []).slice(0, 2)) {
    const sum = await getJSON(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(p.key)}`)
    out.results.push({ title: str(sum.title, 160), url: sum.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.key)}`, snippet: str(sum.extract, 1500) })
    const img = sum.originalimage?.source || sum.thumbnail?.source
    if (img && /^https:\/\//.test(img)) out.images.push({ url: img, description: str(sum.title, 120) })
  }
  return out
}

async function search({ query, topic, images }) {
  if (!hasSearchKey()) throw new Error('search not configured')
  const r = await fetch('https://api.tavily.com/search', {
    method: 'POST', headers: { Authorization: `Bearer ${SEARCH_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: str(query, 300), max_results: 6, search_depth: 'basic', topic: topic === 'news' ? 'news' : 'general', include_answer: 'basic', include_images: !!images, include_image_descriptions: !!images }), signal: AbortSignal.timeout(20000)
  })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  const j = await r.json()
  let res = (j.results || []).map((x) => ({ title: str(x.title, 160), url: str(x.url, 500), snippet: str(x.content, 800), score: Number(x.score) || 0 })).filter((x) => /^https?:\/\//.test(x.url))
  const good = res.filter((x) => x.score >= 0.35); res = (good.length >= 2 ? good : res.slice(0, 3)).slice(0, 5)
  return {
    results: res.map(({ score, ...x }) => x), answer: typeof j.answer === 'string' ? j.answer.slice(0, 800) : '',
    images: (j.images || []).map((x) => (typeof x === 'string' ? { url: x, description: '' } : { url: x?.url, description: str(x?.description, 160) })).filter((x) => typeof x.url === 'string' && /^https:\/\//.test(x.url)).slice(0, 8)
  }
}

async function read({ url }) {
  if (!hasSearchKey()) throw new Error('reader not configured')
  const u = new URL(str(url, 500)); if (!/^https?:$/.test(u.protocol)) throw new Error('bad url')
  const r = await fetch('https://api.tavily.com/extract', { method: 'POST', headers: { Authorization: `Bearer ${SEARCH_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ urls: [u.href] }), signal: AbortSignal.timeout(25000) })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  const j = await r.json(); const item = j.results?.[0]
  if (!item?.raw_content) throw new Error('empty page')
  return { ...empty(), results: [{ title: u.hostname, url: u.href, snippet: str(item.raw_content, 7000) }] }
}

function calc({ expression }) {
  const src = str(expression, 200).replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '')
  if (!src || !/^[0-9+\-*/%^().eE]+$/.test(src)) throw new Error('bad expression')
  let i = 0
  const atom = () => {
    if (src[i] === '(') { i++; const v = expr(); if (src[i] !== ')') throw new Error('parens'); i++; return v }
    const m = /^\d+(\.\d+)?([eE][+-]?\d+)?/.exec(src.slice(i)); if (!m) throw new Error('number'); i += m[0].length; return parseFloat(m[0])
  }
  const unary = () => (src[i] === '-' ? (i++, -unary()) : src[i] === '+' ? (i++, unary()) : atom())
  const pow = () => { const b = unary(); if (src[i] === '^') { i++; return Math.pow(b, pow()) } return b }
  const term = () => { let v = pow(); while ('*/%'.includes(src[i]) && i < src.length) { const o = src[i++]; const r = pow(); v = o === '*' ? v * r : o === '/' ? v / r : v % r } return v }
  const expr = () => { let v = term(); while ((src[i] === '+' || src[i] === '-') && i < src.length) { const o = src[i++]; const r = term(); v = o === '+' ? v + r : v - r } return v }
  const v = expr(); if (i !== src.length || !Number.isFinite(v)) throw new Error('bad expression')
  return { ...empty(), answer: `${src} = ${+v.toPrecision(15)}` }
}

// ---------- pictures: Wikimedia Commons (reliable, hot-linkable) + validation so the model only uses images that really load ----------
export async function commonsImages(query, n = 3) {
  const q = str(query, 120); if (!q) return []
  const j = await cached('commons:' + q.toLowerCase(), 3600000, () => getJSON(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&gsrnamespace=6&gsrlimit=${n * 3}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=900&format=json&origin=*`))
  return Object.values(j.query?.pages || {}).map((p) => ({ i: p.index || 99, info: p.imageinfo?.[0], title: p.title })).filter((x) => x.info && /^image\/(jpeg|png|webp)$/.test(x.info.mime) && x.info.width >= 500 && x.info.thumburl)
    .sort((a, b) => a.i - b.i).slice(0, n).map((x) => ({ url: x.info.thumburl, description: str(String(x.title).replace(/^File:/, '').replace(/\.[a-z]+$/i, '').replace(/[_]+/g, ' '), 120) }))
}
export async function validateImages(list, max = 10) {
  const seen = new Set(); const cands = list.filter((x) => x?.url && !seen.has(x.url) && seen.add(x.url)).slice(0, max + 6)
  const ok = await Promise.all(cands.map(async (x) => {
    try { const r = await fetch(x.url, { headers: { Range: 'bytes=0-512', 'User-Agent': UA }, signal: AbortSignal.timeout(4000) }); const t = r.headers.get('content-type') || ''; try { await r.body?.cancel() } catch { /* ignore */ } return (r.ok || r.status === 206) && t.startsWith('image/') }
    catch { return false }
  }))
  return cands.filter((_, i) => ok[i]).slice(0, max)
}

export const TOOLS = { weather, time, currency, wiki, search, read, calc }
export const TOOL_DOCS = {
  weather: '{"city":"English name of the city"} — current weather + 3-day forecast (accurate, keyless).',
  time: '{"place":"city name or IANA timezone"} — current local time anywhere.',
  currency: '{"base":"USD","symbols":["EUR","IRR"]} — reference exchange rates (NOT street/free-market rates).',
  wiki: '{"query":"topic","lang":"en|fa|..."} — encyclopedic facts about people, places, concepts; also returns a picture.',
  search: '{"query":"...","topic":"general|news","images":true|false} — general web search (use for news, prices, street/market rates, recent events, anything else; set images:true when the user wants pictures).',
  read: '{"url":"https://..."} — read one specific page the user linked.',
  calc: '{"expression":"(12+3)*4/5"} — exact arithmetic.'
}
export const availableTools = () => Object.keys(TOOLS).filter((t) => (t === 'search' || t === 'read' ? hasSearchKey() : true))
export const describe = (s) => str(s.args.city || s.args.place || s.args.query || s.args.expression || (s.args.url ? new URL(s.args.url).hostname : '') || (s.args.base ? `${s.args.base}` : ''), 80)
