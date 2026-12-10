import type { Conv } from '../types'

export interface AuthUser { id: string; username: string; displayName: string; birthDate: string }
export interface AuthSnapshot { configured: boolean; user: AuthUser | null; accounts: AuthUser[] }
export class AuthError extends Error { constructor(public code: string) { super(code) } }

export async function authGet(): Promise<AuthSnapshot> {
  const r = await fetch('/api/auth', { credentials: 'same-origin' })
  if (!r.ok) throw new AuthError('server_error')
  return r.json()
}
export async function authPost(action: string, data: object = {}): Promise<AuthSnapshot> {
  const r = await fetch('/api/auth', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...data }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new AuthError(typeof j.error === 'string' ? j.error : 'server_error')
  return j
}
export async function chatsGet(): Promise<Conv[]> {
  const r = await fetch('/api/chats', { credentials: 'same-origin' })
  if (!r.ok) throw new AuthError('server_error')
  return (await r.json()).conversations as Conv[]
}
export async function chatsPost(body: object) {
  const r = await fetch('/api/chats', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!r.ok) throw new AuthError('server_error')
}
