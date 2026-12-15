/** Prepares assistant Markdown for rendering: colour highlights, SVG icons instead of emoji, source chips, callouts, tables, zip cards. */
export interface Seg { md?: string; table?: TableSeg; zip?: ZipSeg; variant?: string }
export interface TableSeg { head: string[]; rows: string[][]; align: (null | 'l' | 'c' | 'r')[]; variant: string }
export interface ZipSeg { name: string; files: { path: string; source: string }[] }

const ICONS: Record<string, string> = { '⚠️': 'warn', '⚠': 'warn', '✅': 'ok', '✔️': 'ok', '✔': 'ok', '☑️': 'ok', '❌': 'no', '✖️': 'no', '✖': 'no', '❎': 'no', 'ℹ️': 'info', 'ℹ': 'info', '💡': 'bulb', '🚫': 'ban', '⛔': 'ban', '❗': 'alert', '❕': 'alert', '❓': 'help', '❔': 'help', '🔥': 'flame', '⭐': 'star', '🌟': 'star', '🔒': 'lock', '🔑': 'key', '🚀': 'rocket', '📌': 'pin', '📝': 'note', '🔍': 'search', '⚙️': 'gear', '⚙': 'gear', '📁': 'folder', '📂': 'folder', '📄': 'file', '⏳': 'clock', '🕒': 'clock', '➡️': 'arrow', '➡': 'arrow', '👉': 'arrow', '👍': 'up', '👎': 'down', '🎯': 'target', '🛠️': 'tool', '🛠': 'tool', '🔧': 'tool', '📊': 'chart', '📈': 'chart', '🧪': 'flask', '🎨': 'palette', '🌐': 'globe', '💬': 'chat', '📷': 'camera', '🔗': 'link' }
const EMOJI = new RegExp(Object.keys(ICONS).sort((a, b) => b.length - a.length).join('|'), 'g')
const esc = (t: string) => t.replace(/([[\]])/g, '\\$1')

// callout types: english + the Persian words the models like to use
const CO: Record<string, string> = { note: 'note', info: 'info', tip: 'tip', important: 'important', warning: 'warning', caution: 'caution', danger: 'danger', error: 'error', success: 'success', 'نکته': 'note', 'یادداشت': 'note', 'اطلاعات': 'info', 'مهم': 'important', 'هشدار': 'warning', 'اخطار': 'warning', 'احتیاط': 'caution', 'خطر': 'danger', 'موفقیت': 'success', 'تایید': 'success', 'خطا': 'error', 'پیشنهاد': 'tip', 'راهنما': 'tip', 'توصیه': 'tip' }
const CO_RE = Object.keys(CO).sort((a, b) => b.length - a.length).join('|')
// "[!type] " at the start of a blockquote line — [ \t]* (NOT \s*) so the newline is never eaten (that glued the next line's ">" into the text)
const CO_LINE = new RegExp(`^(\\s*(?:>\\s*)+)?\\[!(${CO_RE})\\][ \\t]*`, 'gim')

function inline(t: string, sources: number): string {
  return t
    .replace(/\{\{(green|yellow|red|orange|blue)\|([^{}\n]{1,300}?)\}\}/g, (_, c, x) => `[${esc(x)}](#hl-${c})`)
    .replace(CO_LINE, (m, p, k) => `${p || ''}[•](#co-${CO[k.toLowerCase()] || 'note'}) `)
    .replace(EMOJI, (e) => `[•](#ic-${ICONS[e]})`)
    .replace(/(?<!\\)\[(\d{1,2})\](?!\()/g, (m, n) => (sources > 0 && +n >= 1 && +n <= sources ? `[${n}](#cite-${n})` : m))
}
function transform(part: string, sources: number): string {
  return part.split(/(`[^`\n]+`)/).map((p, i) => (i % 2 ? p : inline(p, sources))).join('')
}

// ---------------- fence scanner ----------------
interface Part { code: boolean; info: string; text: string }
function scanFences(text: string): Part[] {
  const parts: Part[] = []; const lines = text.split('\n'); let cur: string[] = []; let info = ''; let fence = 0; let code = false
  const flush = () => { if (cur.length || info) parts.push({ code, info, text: cur.join('\n') }); cur = [] }
  for (const ln of lines) {
    const m = /^\s{0,3}(`{3,})\s*([^`]*)$/.exec(ln)
    if (!fence && m) { flush(); code = true; fence = m[1].length; info = m[2].trim(); cur = []; continue }
    if (fence && new RegExp('^\\s{0,3}`{' + fence + ',}\\s*$').test(ln)) { parts.push({ code: true, info, text: cur.join('\n') }); cur = []; fence = 0; info = ''; code = false; continue }
    cur.push(ln)
  }
  flush()
  return parts.map((p) => (p.code ? p : { ...p, info: '', code: false }))
}

// ---------------- zip block ----------------
function parseZip(code: string, info: string): ZipSeg {
  const name = /(?:file(?:name)?|name)\s*[:=]\s*("([^"]+)"|'([^']+)'|(\S+))/i.exec(info)?.slice(2).find(Boolean) || /([\w@.\- ]+\.(?:zip|jar|mcpack|mcaddon|mcpack|apk|whl))/i.exec(info)?.[1] || 'neo-archive.zip'
  const files: ZipSeg['files'] = []
  for (const ln of code.split('\n')) {
    const t = ln.trim(); if (!t || t.startsWith('#') || t.startsWith('//')) continue
    const m = /^(.+?)\s*<-\s*(.+)$/.exec(t)
    if (m) files.push({ path: m[1].trim(), source: m[2].trim() })
    else files.push({ path: t, source: t })
    if (files.length >= 300) break
  }
  return { name: name.replace(/["']/g, '').slice(0, 100) || 'neo-archive.zip', files }
}

// ---------------- pipe tables (parsed ourselves: one consistent, bug-free renderer) ----------------
const splitRow = (line: string): string[] => {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('\\')) s += ' '
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells: string[] = []; let cur = ''; let inCode = false
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === '`') inCode = !inCode
    if (ch === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue }
    if (ch === '|' && !inCode) { cells.push(cur); cur = ''; continue }
    cur += ch
  }
  cells.push(cur)
  return cells.map((c) => c.trim())
}
const isSep = (cells: string[]) => cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/ /g, '')))
const alignOf = (cells: string[]) => cells.map((c) => { const s = c.replace(/ /g, ''); return s.startsWith(':') && s.endsWith(':') ? 'c' : s.endsWith(':') ? 'r' : s.startsWith(':') ? 'l' : null }) as (null | 'l' | 'c' | 'r')[]

export function variantOf(head: string[], rows: string[][]): string {
  const cols = head.length || 1
  const flat = rows.flat()
  if (head.length === 2 && /(pros?|مزایا|مزیت|مثبت|قوت)/i.test(head[0]) && /(cons?|معایب|عیب|منفی|ضعف)/i.test(head[1])) return 'proscons'
  const marks = flat.filter((c) => /[✅✔☑]/.test(c)).length + flat.filter((c) => /[❌✖☒]/.test(c)).length
  if (marks >= 3) return 'compare'
  const numericish = rows.filter((r) => r.length > 1).flatMap((r) => r.slice(1)).filter((c) => /^[\s$€£¥]?[\d.,٫٬۰-۹%+\-–]+\s*\S{0,6}$/.test(c)).length
  if (cols >= 2 && rows.length >= 2 && numericish / Math.max(1, rows.length * (cols - 1)) >= 0.6) return 'numeric'
  const first = rows.map((r) => r[0] || '')
  if (cols >= 2 && first.length >= 3 && first.filter((c) => /^(\d{1,4}([-/.]\d{1,2})*|[۰-۹]+|\d+[.)]?|step\s*\d+|مرحله\s*\d+)$/i.test(c)).length / first.length >= 0.7) return 'timeline'
  return 'zebra'
}

/** Parses a GFM pipe table starting at lines[i] (header). Returns the table and the index AFTER the last row. */
function parseTable(lines: string[], i: number): { seg: TableSeg; end: number } | null {
  const headCells = splitRow(lines[i])
  if (headCells.length < 1 || !lines[i + 1]) return null
  const sepCells = splitRow(lines[i + 1])
  if (!isSep(sepCells)) return null
  const cols = Math.max(headCells.length, sepCells.length)
  const align = alignOf(sepCells)
  while (align.length < cols) align.push(null)
  const head = headCells.map((c) => (c === '' ? ' ' : c))
  while (head.length < cols) head.push(' ')
  const rows: string[][] = []
  let j = i + 2
  for (; j < lines.length; j++) {
    const l = lines[j]
    if (!l.trim() || !l.includes('|')) break
    const cells = splitRow(l)
    while (cells.length < cols) cells.push(' ')
    rows.push(cells.slice(0, Math.max(cols, cells.length)))
    if (rows.length >= 60) break
  }
  if (!rows.length) return null
  return { seg: { head, rows, align, variant: '' }, end: j }
}

// ---------------- prose → segments (markers, bare tables, inline transforms) ----------------
function proseSegs(text: string, sources: number, streaming: boolean, isLastProse: boolean): Seg[] {
  let t = text
  if (streaming && isLastProse) t = t.replace(/\{\{[^}\n]{0,320}$/, '') // half-typed highlight while streaming
  const lines = t.split('\n')
  const segs: Seg[] = []; let buf: string[] = []
  const flush = () => { if (buf.length) { const md = transform(buf.join('\n'), sources); if (md.trim()) segs.push({ md }) } buf = [] }
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i]
    const marker = /^\s*\{\{table:(\w+)\}\}\s*$/.exec(ln)
    if (marker) {
      // drop the marker line and any blank lines right after it, then try to parse the table
      let j = i + 1; while (j < lines.length && !lines[j].trim()) j++
      const parsed = parseTable(lines, j)
      if (parsed) {
        flush()
        const seg = parsed.seg
        seg.head = seg.head.map((c) => transform(c, sources)); seg.rows = seg.rows.map((r) => r.map((c) => transform(c, sources)))
        seg.variant = marker[1].toLowerCase()
        segs.push({ table: seg })
        i = parsed.end - 1
        continue
      }
      buf.push(ln); continue // marker without a table: keep the line (rendered as plain text)
    }
    // bare table (no style marker) — a separator row on the next line is what makes it a real GFM table
    if (ln.includes('|') && lines[i + 1] && isSep(splitRow(lines[i + 1]))) {
      const parsed = parseTable(lines, i)
      if (parsed) {
        flush()
        const seg = parsed.seg
        seg.head = seg.head.map((c) => transform(c, sources)); seg.rows = seg.rows.map((r) => r.map((c) => transform(c, sources)))
        const clean = (c: string) => c.replace(/\[•\]\(#ic-[\w]+\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        seg.variant = variantOf(seg.head.map(clean), seg.rows.map((r) => r.map(clean)))
        segs.push({ table: seg })
        i = parsed.end - 1
        continue
      }
    }
    buf.push(ln)
  }
  flush()
  return segs
}

export function prepare(text: string, o: { sources: number; streaming: boolean }): Seg[] {
  const parts = scanFences(text)
  const segs: Seg[] = []; let proseBuf: string[] = []
  const flushProse = () => { if (proseBuf.length) segs.push(...proseSegs(proseBuf.join('\n'), o.sources, o.streaming, true)); proseBuf = [] }
  for (const p of parts) {
    if (!p.code) { proseBuf.push(p.text); continue }
    const lang = (p.info.split(/\s+/)[0] || '').toLowerCase()
    if (lang === 'zip') { flushProse(); segs.push({ zip: parseZip(p.text, p.info) }) }
    else { flushProse(); segs.push({ md: '```' + p.info + (p.text ? '\n' + p.text : '') + '\n```' }) }
  }
  flushProse()
  return segs.length ? segs : [{ md: '' }]
}
