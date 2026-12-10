// Minimal PostgREST client for Supabase. Uses the SERVICE ROLE key: server-side only, never sent to the browser.
// Accepts the project URL even if it was pasted with extra parts (trailing slash, /rest/v1, quotes): only the origin is used.
const url = () => { try { return new URL(String(process.env.SUPABASE_URL || '').trim().replace(/^["']|["']$/g, '')).origin } catch { return '' } }
const key = () => String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim().replace(/^["']|["']$/g, '')
export const dbConfigured = () => !!(url() && key())

export async function db(method, path, body, prefer = 'return=representation') {
  const r = await fetch(${url()}/rest/v1/${path}, {
    method, headers: { apikey: key(), ...(key().startsWith('sb_') ? {} : { Authorization: Bearer ${key()} }), 'Content-Type': 'application/json', Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000)
  })
  const txt = await r.text()
  if (!r.ok) { const e = new Error(db ${r.status}); e.status = r.status; console.error('db error', r.status, path.split('?')[0], txt.slice(0, 300)); throw e }
  return txt ? JSON.parse(txt) : null
}
export const eq = (v) => encodeURIComponent(String(v))
