// Minimal PostgREST client for Supabase. Uses the SERVICE ROLE key: server-side only, never sent to the browser.
// Tolerant of pasted values: spaces, quotes, trailing slash or /rest/v1 on the URL are ignored (only the origin is used).
const clean = (v) => String(v || '').trim().split('"').join('').split("'").join('')
const url = () => { try { return new URL(clean(process.env.SUPABASE_URL)).origin } catch (e) { return '' } }
const key = () => clean(process.env.SUPABASE_SERVICE_ROLE_KEY)
export const dbConfigured = () => !!(url() && key())

export async function db(method, path, body, prefer = 'return=representation') {
  const r = await fetch(`${url()}/rest/v1/${path}`, {
    method, headers: { apikey: key(), ...(key().startsWith('sb_') ? {} : { Authorization: `Bearer ${key()}` }), 'Content-Type': 'application/json', Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000)
  })
  const txt = await r.text()
  if (!r.ok) {
    let msg = String(txt || '').slice(0, 160)
    try { msg = JSON.parse(txt).message || msg } catch { /* keep raw text */ }
    const e = new Error(`db ${r.status}: ${msg}`); e.status = r.status
    console.error('db error', r.status, path.split('?')[0], txt.slice(0, 300)); throw e
  }
  return txt ? JSON.parse(txt) : null
}
export const eq = (v) => encodeURIComponent(String(v))

/** Exact row count via PostgREST content-range (cheap, no rows transferred). */
export async function dbCount(path) {
  try {
    const r = await fetch(`${url()}/rest/v1/${path}`, { headers: { apikey: key(), ...(key().startsWith('sb_') ? {} : { Authorization: `Bearer ${key()}` }), Prefer: 'count=exact', Range: '0-0' } })
    if (!r.ok) return 0
    const m = /\/(\d+)$/.exec(r.headers.get('content-range') || '')
    return m ? Number(m[1]) : 0
  } catch { return 0 }
}
