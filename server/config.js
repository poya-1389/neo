// Runtime settings the Admin panel will control (stored in app_settings). Falls back silently when the table does not exist yet.
import { db, dbConfigured } from './db.js'
const cache = new Map()
export async function getSetting(key, fallback = null) {
  if (!dbConfigured()) return fallback
  const h = cache.get(key); if (h && Date.now() - h.t < 30000) return h.v
  let v = fallback
  try { const rows = await db('GET', `app_settings?key=eq.${encodeURIComponent(key)}&select=value`); if (rows?.[0]) v = rows[0].value } catch { /* table missing or db busy: use fallback */ }
  cache.set(key, { t: Date.now(), v }); return v
}
