import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { db, eq } from './db.js'

const scrypt = promisify(_scrypt)
const OPTS = { N: 16384, r: 8, p: 1 }
const sha = (t) => createHash('sha256').update(t).digest('hex')

export async function hashPassword(pw) {
  const salt = randomBytes(16)
  return `s1$${salt.toString('base64')}$${(await scrypt(pw, salt, 64, OPTS)).toString('base64')}`
}
export async function verifyPassword(pw, stored) {
  const [v, s, h] = String(stored).split('$'); if (v !== 's1' || !s || !h) return false
  const hash = await scrypt(pw, Buffer.from(s, 'base64'), 64, OPTS); const exp = Buffer.from(h, 'base64')
  return exp.length === hash.length && timingSafeEqual(exp, hash)
}
let dummy; export const dummyHash = () => (dummy ||= hashPassword('not-a-real-password'))

export async function createSession(userId, ua) {
  const token = randomBytes(32).toString('base64url')
  await db('POST', 'sessions', { user_id: userId, token_hash: sha(token), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), user_agent: String(ua || '').slice(0, 200) }, 'return=minimal')
  return token
}
export const dropSession = (token) => db('DELETE', `sessions?token_hash=eq.${sha(token)}`, undefined, 'return=minimal')

export function readTokens(req) {
  const c = String(req.headers.cookie || '').split(';').map((x) => x.trim()).find((x) => x.startsWith('neo_sid='))
  if (!c) return []
  return decodeURIComponent(c.slice(8)).split(',').filter((t) => /^[\w-]{43}$/.test(t)).slice(0, 3)
}
export function setTokens(res, tokens) {
  res.setHeader('Set-Cookie', `neo_sid=${encodeURIComponent(tokens.join(','))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${tokens.length ? 2592000 : 0}`)
}
export async function userFromToken(token) {
  // newest schema first; older databases may miss the role/disabled columns
  const selects = [
    'expires_at,users(id,username,display_name,birth_date,role,disabled,disabled_until)',
    'expires_at,users(id,username,display_name,birth_date,role,disabled)',
    'expires_at,users(id,username,display_name,birth_date)'
  ]
  let rows = null
  for (const sel of selects) {
    try { rows = await db('GET', `sessions?token_hash=eq.${sha(token)}&select=${sel}`); break } catch { /* schema not migrated yet */ }
  }
  const row = rows?.[0]
  if (!row || !row.users || new Date(row.expires_at) < new Date()) return null
  return row.users
}
export async function currentUser(req) { const t = readTokens(req)[0]; return t ? userFromToken(t) : null }
export const tokenHash = sha
export { eq }
