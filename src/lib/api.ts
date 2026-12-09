import type { Msg, ModelInfo, Settings } from '../types'

export const toApi = (history: Msg[]) =>
  history.filter((m) => m.content || m.fileContext).map((m) => {
    const text = (m.fileContext || '') + m.content
    if (m.role === 'user' && m.images?.length)
      return { role: m.role, content: [{ type: 'text', text }, ...m.images.map((u) => ({ type: 'image_url', image_url: { url: u } }))] }
    return { role: m.role, content: text }
  })

const headers = (): HeadersInit => {
  const h: Record<string, string> = { 'Content-Type': 'application/json' }
  const c = localStorage.getItem('neo.access'); if (c) h['x-access-code'] = c
  return h
}
async function errMsg(r: Response) {
  try { const j = await r.json(); return j.error?.message || j.error || `HTTP ${r.status}` } catch { return `HTTP ${r.status}` }
}
const body = (s: Settings, extra: object) => JSON.stringify({ model: s.model, temperature: s.temperature, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, userName: s.userName, ...extra })

export async function fetchModels(): Promise<{ models: ModelInfo[]; features: { search: boolean } }> {
  const r = await fetch('/api/models', { headers: headers() })
  if (!r.ok) throw new Error(await errMsg(r))
  const j = await r.json()
  return { models: j.models as ModelInfo[], features: { search: !!j.features?.search } }
}

async function readSSE(r: Response, onData: (j: any) => void) {
  const reader = r.body!.getReader(); const dec = new TextDecoder(); let buf = ''
  for (;;) {
    const { done, value } = await reader.read(); if (done) return
    buf += dec.decode(value, { stream: true })
    const lines = buf.split('\n'); buf = lines.pop() || ''
    for (const ln of lines) {
      const l = ln.trim(); if (!l.startsWith('data:')) continue
      const d = l.slice(5).trim(); if (d === '[DONE]') return
      let j: any; try { j = JSON.parse(d) } catch { continue }
      onData(j)
    }
  }
}

interface Base { messages: unknown[]; s: Settings; signal?: AbortSignal }

export async function streamChat({ messages, s, signal, onDelta, onFinish }: Base & { onDelta: (d: string) => void; onFinish?: (reason: string) => void }) {
  const r = await fetch('/api/chat', { method: 'POST', headers: headers(), signal, body: body(s, { messages, stream: true }) })
  if (!r.ok) throw new Error(await errMsg(r))
  await readSSE(r, (j) => {
    if (j.error) throw new Error(j.error.message || 'Provider error')
    const c = j.choices?.[0]?.delta?.content; if (c) onDelta(c)
    const fr = j.choices?.[0]?.finish_reason; if (fr) onFinish?.(fr)
  })
}

export async function streamAgent({ messages, s, mode, signal, onEvent }: Base & { mode: 'agent' | 'search'; onEvent: (e: any) => void }) {
  const r = await fetch('/api/agent', { method: 'POST', headers: headers(), signal, body: body(s, { messages, mode }) })
  if (!r.ok) throw new Error(await errMsg(r))
  await readSSE(r, onEvent)
}
