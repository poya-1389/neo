import type { Msg, ModelInfo, Settings } from '../types'

export const buildSystem = (s: Settings, mode: 'chat' | 'agent' = 'chat') => {
  const parts: string[] = []
  if (mode === 'agent') {
    parts.push(`You are ${s.agentName}, an AI agent.`, s.agentRole, s.agentInstructions)
    parts.push('You have NO external tools (no web browsing, code execution, file access). Never claim to have performed an action outside this conversation. If something needs a tool you lack, say so plainly.')
  } else {
    parts.push(s.systemPrompt)
    if (s.aiName) parts.push(`Your name is ${s.aiName}.`)
    if (s.role) parts.push(`ROLE:\n${s.role}`)
    if (s.personality) parts.push(`PERSONALITY:\n${s.personality}`)
    if (s.behavior) parts.push(`BEHAVIOR RULES:\n${s.behavior}`)
    if (s.special) parts.push(`SPECIAL INSTRUCTIONS:\n${s.special}`)
  }
  parts.push('Reply in the same language the user writes in. Use Markdown when it helps.')
  return parts.filter(Boolean).join('\n\n')
}

export const toApi = (history: Msg[], system: string) => [
  { role: 'system', content: system },
  ...history.filter((m) => m.content || m.fileContext).map((m) => {
    const text = (m.fileContext || '') + m.content
    if (m.role === 'user' && m.images?.length)
      return { role: m.role, content: [{ type: 'text', text }, ...m.images.map((u) => ({ type: 'image_url', image_url: { url: u } }))] }
    return { role: m.role, content: text }
  })
]

const headers = (): HeadersInit => {
  const h: Record<string, string> = { 'Content-Type': 'application/json' }
  const c = localStorage.getItem('neo.access'); if (c) h['x-access-code'] = c
  return h
}
async function errMsg(r: Response) {
  try { const j = await r.json(); return j.error?.message || j.error || `HTTP ${r.status}` } catch { return `HTTP ${r.status}` }
}

export async function fetchModels(): Promise<ModelInfo[]> {
  const r = await fetch('/api/models', { headers: headers() })
  if (!r.ok) throw new Error(await errMsg(r))
  return (await r.json()).models as ModelInfo[]
}

interface Opts { messages: unknown[]; s: Settings; signal?: AbortSignal }

export async function chatOnce({ messages, s, signal }: Opts): Promise<string> {
  const r = await fetch('/api/chat', { method: 'POST', headers: headers(), signal, body: JSON.stringify({ messages, model: s.model, temperature: s.temperature, max_tokens: s.maxTokens, stream: false }) })
  if (!r.ok) throw new Error(await errMsg(r))
  const j = await r.json()
  const t = j.choices?.[0]?.message?.content
  if (typeof t !== 'string') throw new Error('Empty response from provider')
  return t
}

export async function streamChat({ messages, s, signal, onDelta }: Opts & { onDelta: (d: string) => void }) {
  const r = await fetch('/api/chat', { method: 'POST', headers: headers(), signal, body: JSON.stringify({ messages, model: s.model, temperature: s.temperature, max_tokens: s.maxTokens, stream: true }) })
  if (!r.ok) throw new Error(await errMsg(r))
  const reader = r.body!.getReader(); const dec = new TextDecoder(); let buf = ''
  for (;;) {
    const { done, value } = await reader.read(); if (done) return
    buf += dec.decode(value, { stream: true })
    const lines = buf.split('\n'); buf = lines.pop() || ''
    for (const ln of lines) {
      const l = ln.trim(); if (!l.startsWith('data:')) continue
      const d = l.slice(5).trim(); if (d === '[DONE]') return
      let j: any; try { j = JSON.parse(d) } catch { continue }
      if (j.error) throw new Error(j.error.message || 'Provider error')
      const c = j.choices?.[0]?.delta?.content; if (c) onDelta(c)
    }
  }
}
