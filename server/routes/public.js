import { getAnnouncements, annLive } from '../config.js'

// Public, unauthenticated: the active announcements/offers the admin wrote, for every placement (startup modal, chat banner, sidebar, login…).
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' })
  res.setHeader('Cache-Control', 'public, max-age=45')
  try {
    const all = await getAnnouncements()
    const now = Date.now()
    const list = all.filter((a) => annLive(a, now)).map((a) => ({ id: a.id, text: a.text, placements: a.placements, freq: a.freq, btnLabel: a.btnLabel || '', btnUrl: a.btnUrl || '' }))
    return res.status(200).json({ announcements: list })
  } catch (e) { console.error('public failed', e?.message); return res.status(200).json({ announcements: [] }) }
}
