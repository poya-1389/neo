import { db, dbConfigured, eq } from '../server/db.js'
import { currentUser } from '../server/auth.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ok = (res, o = {}) => res.status(200).json({ ok: true, ...o })
const bad = (res, c, e) => res.status(c).json({ error: e })
const sameOrigin = (req) => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host } catch { return false } }
const META = ['files', 'fileContext', 'feedback', 'error', 'activity', 'sources', 'gallery', 'notice', 'cut']

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!dbConfigured()) return bad(res, 503, 'not_configured')
  try {
    const user = await currentUser(req); if (!user) return bad(res, 401, 'login_required')
    if (req.method === 'GET') {
      const convs = await db('GET', `conversations?user_id=eq.${user.id}&order=updated_at.desc&limit=60&select=id,title,pinned,updated_at`)
      if (!convs.length) return ok(res, { conversations: [] })
      const msgs = await db('GET', `messages?user_id=eq.${user.id}&conversation_id=in.(${convs.map((c) => c.id).join(',')})&order=created_at.asc&limit=4000&select=id,conversation_id,role,content,meta,created_at`)
      const by = new Map(convs.map((c) => [c.id, []]))
      for (const m of msgs) by.get(m.conversation_id)?.push({ id: m.id, role: m.role, content: m.content, ts: Date.parse(m.created_at), ...(m.meta || {}) })
      return ok(res, { conversations: convs.map((c) => ({ id: c.id, title: c.title, pinned: c.pinned, updated: Date.parse(c.updated_at), msgs: by.get(c.id) })) })
    }
    if (req.method !== 'POST') return bad(res, 405, 'method')
    if (!sameOrigin(req)) return bad(res, 403, 'forbidden')
    const b = req.body && typeof req.body === 'object' ? req.body : {}

    if (b.action === 'delete') {
      if (!UUID.test(b.id)) return bad(res, 400, 'invalid')
      await db('DELETE', `conversations?id=eq.${b.id}&user_id=eq.${user.id}`, undefined, 'return=minimal'); return ok(res)
    }
    if (b.action === 'deleteAll') { await db('DELETE', `conversations?user_id=eq.${user.id}`, undefined, 'return=minimal'); return ok(res) }
    if (b.action !== 'save') return bad(res, 400, 'bad_action')

    const c = b.conversation; const list = b.messages
    if (!c || !UUID.test(c.id) || !Array.isArray(list) || list.length > 600) return bad(res, 400, 'invalid')
    const title = String(c.title || 'Chat').slice(0, 120)
    const existing = await db('GET', `conversations?id=eq.${c.id}&select=user_id`)
    if (existing[0] && existing[0].user_id !== user.id) return bad(res, 403, 'forbidden')
    const rows = []
    for (const m of list) {
      if (!m || !UUID.test(m.id) || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string' || m.content.length > 300000) return bad(res, 400, 'invalid')
      const meta = {}; for (const k of META) if (m[k] !== undefined) meta[k] = m[k]
      rows.push({ id: m.id, conversation_id: c.id, user_id: user.id, role: m.role, content: m.content, meta, created_at: new Date(Number(m.ts) || Date.now()).toISOString() })
    }
    await db('POST', 'conversations?on_conflict=id', { id: c.id, user_id: user.id, title, pinned: !!c.pinned, updated_at: new Date(Number(c.updated) || Date.now()).toISOString() }, 'resolution=merge-duplicates,return=minimal')
    const keep = rows.map((r) => r.id)
    await db('DELETE', `messages?conversation_id=eq.${c.id}&user_id=eq.${user.id}${keep.length ? `&id=not.in.(${keep.join(',')})` : ''}`, undefined, 'return=minimal')
    if (rows.length) await db('POST', 'messages?on_conflict=conversation_id,id', rows, 'resolution=merge-duplicates,return=minimal')
    return ok(res)
  } catch (e) { console.error('chats error', e?.message); return bad(res, 500, 'server_error') }
}
