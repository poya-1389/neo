import { db, dbConfigured, eq } from '../db.js'
import { hashPassword, verifyPassword, dummyHash, createSession, dropSession, readTokens, setTokens, userFromToken, tokenHash } from '../auth.js'

const hits = new Map()
const limited = (k, max) => { const n = Date.now(); const a = (hits.get(k) || []).filter((t) => n - t < 60000); a.push(n); hits.set(k, a); if (hits.size > 5000) hits.clear(); return a.length > max }
const pub = (u) => ({ id: u.id, username: u.username, displayName: u.display_name, birthDate: u.birth_date, role: u.role || 'user' })
const fail = (res, code, error) => res.status(code).json({ error })
const USER = /^[a-z0-9_.]{3,24}$/

function birthError(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'invalid_birth'
  const d = new Date(`${s}T00:00:00Z`); if (isNaN(d) || d.toISOString().slice(0, 10) !== s) return 'invalid_birth'
  const n = new Date(); let age = n.getUTCFullYear() - d.getUTCFullYear()
  const m = n.getUTCMonth() - d.getUTCMonth(); if (m < 0 || (m === 0 && n.getUTCDate() < d.getUTCDate())) age--
  return age < 0 || age > 120 ? 'invalid_birth' : age < 13 ? 'underage' : null
}
async function accounts(req) {
  const out = []
  for (const token of readTokens(req)) { try { const user = await userFromToken(token); if (user) out.push({ token, user }) } catch { /* skip */ } }
  return out
}
function snapshot(res, accs) {
  setTokens(res, accs.map((a) => a.token))
  return { configured: true, user: accs[0] ? pub(accs[0].user) : null, accounts: accs.map((a) => pub(a.user)) }
}
const sameOrigin = (req) => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host } catch { return false } }
const conflict = (e) => e?.status === 409

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!dbConfigured()) return req.method === 'GET' ? res.status(200).json({ configured: false, user: null, accounts: [] }) : fail(res, 503, 'not_configured')
  try {
    if (req.method === 'GET') return res.status(200).json(snapshot(res, await accounts(req)))
    if (req.method !== 'POST') return fail(res, 405, 'method')
    if (!sameOrigin(req)) return fail(res, 403, 'forbidden')
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim()
    if (limited(ip, 20)) return fail(res, 429, 'rate')
    const b = req.body && typeof req.body === 'object' ? req.body : {}
    const accs = await accounts(req); const cur = accs[0]
    const ua = req.headers['user-agent']

    switch (b.action) {
      case 'register': {
        const username = String(b.username || '').trim().toLowerCase(); const password = String(b.password || ''); const name = String(b.displayName || '').trim()
        if (!USER.test(username)) return fail(res, 400, 'invalid_username')
        if (password.length < 8 || password.length > 128) return fail(res, 400, 'invalid_password')
        if (!name || name.length > 40) return fail(res, 400, 'invalid_name')
        const be = birthError(b.birthDate); if (be) return fail(res, 400, be)
        if (b.accepted !== true) return fail(res, 400, 'terms')
        let row
        try { row = (await db('POST', 'users', { username, display_name: name, birth_date: b.birthDate, password_hash: await hashPassword(password) }))[0] } catch (e) { return conflict(e) ? fail(res, 409, 'username_taken') : Promise.reject(e) }
        const token = await createSession(row.id, ua)
        return res.status(200).json(snapshot(res, [{ token, user: row }, ...accs].slice(0, 3)))
      }
      case 'login': {
        const username = String(b.username || '').trim().toLowerCase(); const password = String(b.password || '')
        if (!USER.test(username) || !password || password.length > 128) { await verifyPassword(password, await dummyHash()); return fail(res, 401, 'bad_credentials') }
        const u = (await db('GET', `users?username=eq.${eq(username)}&select=id,username,display_name,birth_date,password_hash,failed_count,locked_until`))?.[0]
        if (!u) { await verifyPassword(password, await dummyHash()); return fail(res, 401, 'bad_credentials') }
        if (u.locked_until && new Date(u.locked_until) > new Date()) return fail(res, 429, 'locked')
        if (!(await verifyPassword(password, u.password_hash))) {
          const fc = (u.failed_count || 0) + 1
          await db('PATCH', `users?id=eq.${u.id}`, fc >= 5 ? { failed_count: 0, locked_until: new Date(Date.now() + 15 * 60000).toISOString() } : { failed_count: fc }, 'return=minimal')
          return fail(res, 401, 'bad_credentials')
        }
        if (u.failed_count) await db('PATCH', `users?id=eq.${u.id}`, { failed_count: 0, locked_until: null }, 'return=minimal')
        const token = await createSession(u.id, ua)
        const rest = accs.filter((a) => a.user.id !== u.id)
        return res.status(200).json(snapshot(res, [{ token, user: u }, ...rest].slice(0, 3)))
      }
      case 'logout': {
        if (!cur) return res.status(200).json(snapshot(res, []))
        await dropSession(cur.token)
        return res.status(200).json(snapshot(res, accs.slice(1)))
      }
      case 'switch': {
        const i = accs.findIndex((a) => a.user.id === b.userId); if (i < 0) return fail(res, 404, 'not_found')
        return res.status(200).json(snapshot(res, [accs[i], ...accs.filter((_, k) => k !== i)]))
      }
      case 'update': {
        if (!cur) return fail(res, 401, 'unauthorized')
        const patch = {}
        if (b.displayName !== undefined) { const n = String(b.displayName).trim(); if (!n || n.length > 40) return fail(res, 400, 'invalid_name'); patch.display_name = n }
        if (b.username !== undefined) { const u = String(b.username).trim().toLowerCase(); if (!USER.test(u)) return fail(res, 400, 'invalid_username'); patch.username = u }
        if (!Object.keys(patch).length) return res.status(200).json(snapshot(res, accs))
        let row; try { row = (await db('PATCH', `users?id=eq.${cur.user.id}`, patch))[0] } catch (e) { return conflict(e) ? fail(res, 409, 'username_taken') : Promise.reject(e) }
        accs[0] = { token: cur.token, user: { ...cur.user, ...row } }
        return res.status(200).json(snapshot(res, accs))
      }
      case 'password': {
        if (!cur) return fail(res, 401, 'unauthorized')
        const next = String(b.next || ''); if (next.length < 8 || next.length > 128) return fail(res, 400, 'invalid_password')
        const row = (await db('GET', `users?id=eq.${cur.user.id}&select=password_hash`))?.[0]
        if (!row || !(await verifyPassword(String(b.current || ''), row.password_hash))) return fail(res, 401, 'wrong_password')
        await db('PATCH', `users?id=eq.${cur.user.id}`, { password_hash: await hashPassword(next) }, 'return=minimal')
        await db('DELETE', `sessions?user_id=eq.${cur.user.id}&token_hash=neq.${tokenHash(cur.token)}`, undefined, 'return=minimal')
        return res.status(200).json(snapshot(res, [cur]))
      }
      case 'delete': {
        if (!cur) return fail(res, 401, 'unauthorized')
        const row = (await db('GET', `users?id=eq.${cur.user.id}&select=password_hash`))?.[0]
        if (!row || !(await verifyPassword(String(b.password || ''), row.password_hash))) return fail(res, 401, 'wrong_password')
        await db('DELETE', `users?id=eq.${cur.user.id}`, undefined, 'return=minimal')
        return res.status(200).json(snapshot(res, accs.slice(1)))
      }
      default: return fail(res, 400, 'bad_action')
    }
  } catch (e) {
    console.error('auth error', e?.message)
    return fail(res, 500, 'server_error')
  }
}
