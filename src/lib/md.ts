/** Prepares assistant Markdown for rendering: colour highlights, SVG icons instead of emoji, source chips, callouts, table styles. */
export interface Seg { md: string; variant?: string }
const ICONS: Record<string, string> = { '⚠️': 'warn', '⚠': 'warn', '✅': 'ok', '✔️': 'ok', '✔': 'ok', '☑️': 'ok', '❌': 'no', '✖️': 'no', '✖': 'no', '❎': 'no', 'ℹ️': 'info', 'ℹ': 'info', '💡': 'bulb', '🚫': 'ban', '⛔': 'ban', '❗': 'alert', '❕': 'alert', '❓': 'help', '❔': 'help', '🔥': 'flame', '⭐': 'star', '🌟': 'star', '🔒': 'lock', '🔑': 'key', '🚀': 'rocket', '📌': 'pin', '📝': 'note', '🔍': 'search', '⚙️': 'gear', '⚙': 'gear', '📁': 'folder', '📂': 'folder', '📄': 'file', '⏳': 'clock', '🕒': 'clock', '➡️': 'arrow', '➡': 'arrow', '👉': 'arrow', '👍': 'up', '👎': 'down', '🎯': 'target', '🛠️': 'tool', '🛠': 'tool', '🔧': 'tool', '📊': 'chart', '📈': 'chart', '🧪': 'flask', '🎨': 'palette', '🌐': 'globe', '💬': 'chat', '📷': 'camera', '🔗': 'link' }
const EMOJI = new RegExp(Object.keys(ICONS).sort((a, b) => b.length - a.length).join('|'), 'g')
const esc = (t: string) => t.replace(/([[\]])/g, '\\$1')

function inline(t: string, sources: number): string {
  return t
    .replace(/\{\{(green|yellow|red|orange|blue)\|([^{}\n]{1,300}?)\}\}/g, (_, c, x) => `[${esc(x)}](#hl-${c})`)
    .replace(/^(\s*>\s*)\[!(note|tip|important|warning|caution|danger|success|error|info)\]\s*/gim, (_, p, k) => `${p}[•](#co-${k.toLowerCase()}) `)
    .replace(EMOJI, (e) => `[•](#ic-${ICONS[e]})`)
    .replace(/(?<!\\)\[(\d{1,2})\](?!\()/g, (m, n) => (sources > 0 && +n >= 1 && +n <= sources ? `[${n}](#cite-${n})` : m))
}
function transform(part: string, sources: number): string {
  return part.split(/(`[^`\n]+`)/).map((p, i) => (i % 2 ? p : inline(p, sources))).join('')
}

export function prepare(text: string, o: { sources: number; streaming: boolean }): Seg[] {
  // split into fenced code (untouched) and prose (transformed)
  const parts: { code: boolean; text: string }[] = []; const lines = text.split('\n'); let cur: string[] = []; let fence = 0
  const flush = (code: boolean) => { if (cur.length) parts.push({ code, text: cur.join('\n') }); cur = [] }
  for (const ln of lines) {
    const m = /^\s{0,3}(`{3,})/.exec(ln)
    if (!fence && m) { flush(false); fence = m[1].length; cur.push(ln) }
    else if (fence && new RegExp('^\\s{0,3}`{' + fence + ',}\\s*$').test(ln)) { cur.push(ln); flush(true); fence = 0 }
    else cur.push(ln)
  }
  flush(fence > 0)
  const segs: Seg[] = []; let md = ''
  const push = (extra?: Seg) => { if (md) segs.push({ md }); md = ''; if (extra) segs.push(extra) }
  parts.forEach((p, idx) => {
    if (p.code) { md += (md && !md.endsWith('\n') ? '\n' : '') + p.text + '\n'; return }
    let t = p.text
    if (o.streaming && idx === parts.length - 1) t = t.replace(/\{\{[^}\n]{0,320}$/, '')
    const re = /^\s*\{\{table:(\w+)\}\}\s*$/gim; let last = 0; let m: RegExpExecArray | null; const tl = t
    while ((m = re.exec(tl))) {
      md += transform(tl.slice(last, m.index), o.sources); push()
      const rest = tl.slice(m.index + m[0].length).replace(/^\n+/, ''); const tableLines: string[] = []
      for (const l of rest.split('\n')) { if (/^\s*\|/.test(l)) tableLines.push(l); else break }
      const consumed = m.index + m[0].length + (tl.slice(m.index + m[0].length).length - rest.length) + tableLines.join('\n').length
      segs.push({ md: transform(tableLines.join('\n'), o.sources), variant: m[1].toLowerCase() }); last = consumed; re.lastIndex = consumed
    }
    md += transform(tl.slice(last), o.sources)
  })
  push()
  return segs.length ? segs : [{ md: '' }]
}
