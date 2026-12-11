// Thin wrapper: loads the real route lazily so a missing/broken file produces a readable JSON error instead of a platform crash page.
export default async function handler(req, res) {
  try {
    const m = await import('../server/routes/models.js')
    return await m.default(req, res)
  } catch (e) {
    console.error('models route failed:', e)
    if (!res.headersSent) res.status(500).json({ error: 'server_error', ...(process.env.NEO_DEBUG === '1' ? { detail: String(e?.message || e).slice(0, 300) } : {}) })
  }
}
