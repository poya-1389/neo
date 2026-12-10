// Thin wrapper: loads the real route lazily so a missing/broken file produces a readable JSON error instead of a platform crash page.
const FILES = ['db', 'auth', 'lib', 'ai/system-prompt', 'routes/models']

export default async function handler(req, res) {
  try {
    const m = await import('../server/routes/models.js')
    return await m.default(req, res)
  } catch (e) {
    console.error('models route failed:', e)
    let detail = ''
    for (const f of FILES) { try { await import(`../server/${f}.js`) } catch (x) { detail += `${f}.js: ${String(x?.message || x).slice(0, 120)}; ` } }
    if (!res.headersSent) res.status(500).json({ error: 'server_error', detail: (detail || String(e?.message || e)).slice(0, 300) })
  }
}
