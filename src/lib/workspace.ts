import type { Msg } from '../types'

/** The conversation's "cloud memory": every file the user attached or the AI created, with versions.
 *  It is derived from the saved messages (so it persists with the conversation) and sent to the AI on every turn. */
export interface Block { lang: string; name?: string; code: string; start: number; end: number; closed: boolean }
export interface WFile { name: string; lang: string; content: string; version: number; msgId: string; source: 'ai' | 'user'; ts: number }
export interface Workspace { files: WFile[]; names: Map<string, { name: string; version: number }> }

const EXT: Record<string, string> = { html: 'html', css: 'css', js: 'js', javascript: 'js', mjs: 'mjs', ts: 'ts', typescript: 'ts', tsx: 'tsx', jsx: 'jsx', python: 'py', py: 'py', json: 'json', sh: 'sh', bash: 'sh', sql: 'sql', svg: 'svg', md: 'md', markdown: 'md', csv: 'csv', java: 'java', kotlin: 'kt', c: 'c', cpp: 'cpp', 'c++': 'cpp', csharp: 'cs', cs: 'cs', go: 'go', rust: 'rs', php: 'php', xml: 'xml', yaml: 'yml', yml: 'yml', toml: 'toml', lua: 'lua', ruby: 'rb', swift: 'swift', dart: 'dart', mcfunction: 'mcfunction', properties: 'properties', gradle: 'gradle', bat: 'bat', ps1: 'ps1', dockerfile: 'Dockerfile', txt: 'txt', text: 'txt' }
export const extOfLang = (lang: string) => EXT[lang.toLowerCase()] || (lang && /^[a-z0-9]{1,5}$/i.test(lang) ? lang.toLowerCase() : 'txt')
const SPECIAL = new Set(['ask', 'suggest', 'image', 'zip'])
const FNAME = /^[\w@\-./]+\.[A-Za-z0-9]{1,8}$/

export function parseBlocks(text: string): Block[] {
  const out: Block[] = []; const lines = text.split('\n'); let pos = 0; let open: { fence: string; info: string; start: number; body: string[] } | null = null
  for (const ln of lines) {
    const lineEnd = pos + ln.length
    if (!open) {
      const m = /^\s{0,3}(`{3,})([^`]*)$/.exec(ln)
      if (m) open = { fence: m[1], info: m[2].trim(), start: pos, body: [] }
    } else if (new RegExp('^\\s{0,3}`{' + open.fence.length + ',}\\s*$').test(ln)) {
      out.push(mk(open.info, open.body.join('\n'), open.start, lineEnd, true)); open = null
    } else open.body.push(ln)
    pos = lineEnd + 1
  }
  if (open) out.push(mk(open.info, open.body.join('\n'), open.start, text.length, false))
  return out
}
function mk(info: string, code: string, start: number, end: number, closed: boolean): Block {
  const toks = info.split(/\s+/).filter(Boolean); const lang = (toks[0] || '').replace(/^\{|\}$/g, '').toLowerCase()
  const m = /(?:file(?:name)?|name|title)\s*[:=]\s*("([^"]+)"|'([^']+)'|([^\s]+))/i.exec(info)
  let name = m ? (m[2] || m[3] || m[4]) : undefined
  if (!name && toks[1] && !toks[1].includes('=') && !toks[1].includes(':') && FNAME.test(toks[1])) name = toks[1]
  if (name) name = name.replace(/^\/+/, '').replace(/[\u0000-\u001f<>:"|?*\\]/g, '').slice(0, 100) || undefined
  return { lang, name, code, start, end, closed }
}
/** A code block becomes a file card (and a workspace file) when it is tagged with a name or is long enough. */
export function isFileBlock(b: Block): boolean {
  if (SPECIAL.has(b.lang)) return false
  const n = b.code.split('\n').length
  return !!b.name || n >= 8 || (b.lang === 'html' && n >= 6)
}

/** Name used when a block qualifies as a file but has no entry in the workspace names map (fallback for consistency). */
export function defaultName(lang: string, code: string): string {
  const ext = extOfLang(lang)
  if (lang === 'html') { const t = /<title>\s*([A-Za-z0-9 _-]{1,30})\s*<\/title>/i.exec(code)?.[1]?.trim().replace(/\s+/g, '-'); if (t) return `${t}.html`; return 'index.html' }
  return `neo-file.${ext}`
}

/** Name for an untagged block: a filename the text mentions (so the card matches what the AI said), else a similar file to update, else a default. */
function pickName(b: Block, text: string, files: Map<string, WFile>): string {
  if (b.name) return b.name
  const ext = extOfLang(b.lang)
  const outside = text.split(/```[\s\S]*?(?:```|$)/).join(' ')
  const mention = new RegExp('[\\w\\-.]{1,60}\\.' + ext.replace(/[^\w]/g, '') + '\\b', 'i').exec(outside)?.[0]
  if (mention && !mention.startsWith('.')) return mention
  const same = [...files.values()].filter((f) => f.name.toLowerCase().endsWith('.' + ext.toLowerCase())).sort((a, b) => b.ts - a.ts)[0]
  if (same) return same.name
  if (b.lang === 'html') { const t = /<title>\s*([A-Za-z0-9 _-]{1,30})\s*<\/title>/i.exec(b.code)?.[1]?.trim().replace(/\s+/g, '-'); return t ? `${t}.html` : 'index.html' }
  return `neo-file.${ext}`
}

export function buildWorkspace(msgs: Msg[]): Workspace {
  const files = new Map<string, WFile>(); const names = new Map<string, { name: string; version: number }>()
  const put = (name: string, lang: string, content: string, msgId: string, source: 'ai' | 'user', ts: number) => {
    const prev = files.get(name)
    if (prev && prev.content === content) return prev.version
    const version = (prev?.version || 0) + 1; files.set(name, { name, lang, content, version, msgId, source, ts }); return version
  }
  for (const m of msgs) {
    if (m.role === 'user' && m.fileContext) {
      const re = /--- File: (.+?) ---\n([\s\S]*?)\n--- End of file ---/g; let x: RegExpExecArray | null
      while ((x = re.exec(m.fileContext))) put(x[1], x[1].split('.').pop() || '', x[2], m.id, 'user', m.ts)
    }
    if (m.role === 'assistant' && m.content) {
      for (const b of parseBlocks(m.content)) {
        if (!isFileBlock(b)) continue
        const name = pickName(b, m.content, files)
        if (b.closed) { const v = put(name, b.lang, b.code, m.id, 'ai', m.ts); names.set(m.id + '|' + b.code.trim(), { name, version: v }) }
        else names.set(m.id + '|' + b.code.trim(), { name, version: (files.get(name)?.version || 0) + 1 })
      }
    }
  }
  return { files: [...files.values()].sort((a, b) => b.ts - a.ts), names }
}

/** Messages for the API: file contents live in the workspace, so history only keeps small references (the AI never "loses" a file, and old code isn't resent every turn). */
export function compactForApi(msgs: Msg[], ws: Workspace) {
  return msgs.map((m) => {
    if (m.role === 'user') {
      const refs = m.files?.filter((f) => f.kind === 'text').map((f) => f.name)
      const note = refs?.length ? `[attached files (saved in WORKSPACE): ${refs.join(', ')}]\n` : ''
      return { ...m, text: note + m.content, images: m.images }
    }
    let text = m.content; const blocks = parseBlocks(text).filter((b) => b.closed && isFileBlock(b)).reverse()
    for (const b of blocks) { const info = ws.names.get(m.id + '|' + b.code.trim()); if (info) text = text.slice(0, b.start) + `[file saved in WORKSPACE: ${info.name} (v${info.version})]` + text.slice(b.end) }
    return { ...m, text, images: undefined }
  })
}
