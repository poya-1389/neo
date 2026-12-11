import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useApp } from '../store'
import { runJS, runPython } from '../lib/runner'

interface Line { k: 'in' | 'out' | 'err' | 'sys'; text: string }
const tokenize = (s: string) => (s.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((x) => x.replace(/^["']|["']$/g, ''))

/** Neo Terminal: a safe, in-browser sandbox. Virtual files come from your attachments (including unpacked archives). */
export function Terminal({ open, onClose, fs, onAsk }: { open: boolean; onClose: () => void; fs: Record<string, string>; onAsk: (q: string) => void }) {
  const { t } = useApp()
  const [lines, setLines] = useState<Line[]>([]); const [val, setVal] = useState(''); const [hist, setHist] = useState<string[]>([]); const [hi, setHi] = useState(-1); const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null); const inp = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) { if (!lines.length) setLines([{ k: 'sys', text: t('termWelcome') }]); setTimeout(() => inp.current?.focus(), 50) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }) }, [lines])
  const paths = Object.keys(fs).sort()
  const find = (p: string) => { const q = p.replace(/^\.?\//, ''); return paths.find((x) => x === q) ?? paths.find((x) => x.endsWith('/' + q)) }
  const out = (text: string, k: Line['k'] = 'out') => setLines((l) => [...l, { k, text }])

  async function exec(raw: string) {
    const [cmd, ...a] = tokenize(raw); if (!cmd) return
    const flags = a.filter((x) => /^-\w+$/.test(x)); const args = a.filter((x) => !/^-\w+$/.test(x))
    const needFile = () => { const f = args[args.length - 1] && find(args[args.length - 1]); if (!f) out(`${cmd}: ${t('termNoFile')}`, 'err'); return f }
    switch (cmd) {
      case 'help': return out(t('termHelp'), 'sys')
      case 'clear': return setLines([])
      case 'echo': return out(a.join(' '))
      case 'ls': {
        const pre = args[0] ? args[0].replace(/^\.?\//, '').replace(/\/?$/, '/') : ''
        const set = new Set(paths.filter((p) => p.startsWith(pre)).map((p) => { const rest = p.slice(pre.length); const i = rest.indexOf('/'); return i < 0 ? rest : rest.slice(0, i + 1) }))
        return out(set.size ? [...set].join('\n') : t('termEmpty'), set.size ? 'out' : 'err')
      }
      case 'tree': return out(paths.length ? paths.slice(0, 300).join('\n') + (paths.length > 300 ? `\n… +${paths.length - 300}` : '') : t('termEmpty'))
      case 'find': return out(paths.filter((p) => p.toLowerCase().includes((args[0] || '').toLowerCase())).slice(0, 200).join('\n') || '—')
      case 'cat': { const f = needFile(); return f && out(fs[f].slice(0, 20000)) }
      case 'head': case 'tail': {
        const f = needFile(); if (!f) return; const nIdx = a.indexOf('-n'); const n = nIdx >= 0 ? parseInt(a[nIdx + 1]) || 10 : 10; const ls = fs[f].split('\n')
        return out((cmd === 'head' ? ls.slice(0, n) : ls.slice(-n)).join('\n'))
      }
      case 'wc': { const f = needFile(); if (!f) return; const c = fs[f]; return out(`${c.split('\n').length} lines  ${c.split(/\s+/).filter(Boolean).length} words  ${c.length} chars  ${f}`) }
      case 'grep': {
        const pat = args[0]; if (!pat) return out('grep: pattern?', 'err')
        let re: RegExp; try { re = new RegExp(pat, flags.some((f) => f.includes('i')) ? 'i' : '') } catch { return out('grep: bad pattern', 'err') }
        const scope = args[1] ? paths.filter((p) => p === find(args[1]) || p.startsWith(args[1].replace(/^\.?\//, '').replace(/\/?$/, '/'))) : paths
        const hits: string[] = []
        for (const p of scope) { fs[p].split('\n').forEach((ln, i) => { if (hits.length < 200 && re.test(ln)) hits.push(`${p}:${i + 1}: ${ln.slice(0, 200)}`) }) }
        return out(hits.join('\n') || '—')
      }
      case 'js': case 'node': case 'py': case 'python': case 'run': {
        let code = a.join(' '); let lang = cmd === 'js' || cmd === 'node' ? 'js' : 'py'
        if (cmd === 'run') { const f = needFile(); if (!f) return; code = fs[f]; lang = /\.(m?js|cjs)$/i.test(f) ? 'js' : /\.py$/i.test(f) ? 'py' : ''; if (!lang) return out(t('termCantRun'), 'err') }
        if (!code) return out(`${cmd}: ?`, 'err')
        setBusy(true)
        const r = lang === 'js' ? await runJS(code) : await runPython(code, 60000, () => out(t('runtimeLoading'), 'sys'))
        setBusy(false)
        if (r.out) out(r.out); if (r.err) out(r.err === 'timeout' ? t('timeout') : r.err, 'err'); return out(`(${r.ms} ms)`, 'sys')
      }
      case 'ask': case '?': { const q = a.join(' '); if (!q) return out('ask: ?', 'err'); onAsk(q); onClose(); return }
      default: return out(`${cmd}: ${t('termUnknown')}`, 'err')
    }
  }
  const submit = async () => {
    const line = val.trim(); setVal(''); setHi(-1); if (!line || busy) return
    setHist((h) => [line, ...h].slice(0, 50)); setLines((l) => [...l, { k: 'in', text: line }]); await exec(line)
  }
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[75] grid place-items-center bg-black/60 p-3" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label={t('terminal')}>
          <motion.div initial={{ y: 16, scale: .98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 8, opacity: 0 }} className="flex h-[min(34rem,85vh)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-[#07130f] shadow-2xl" dir="ltr">
            <div className="flex items-center justify-between border-b border-line px-4 py-2 text-xs text-muted"><span className="font-mono">neo-terminal · {paths.length} files</span><button className="btn btn-ghost !p-1" onClick={onClose} aria-label={t('close')}><X size={16} /></button></div>
            <div ref={box} className="flex-1 space-y-1 overflow-y-auto p-4 font-mono text-[.8rem] leading-6">
              {lines.map((l, i) => <div key={i} className={`whitespace-pre-wrap break-words ${l.k === 'in' ? 'text-accent2' : l.k === 'err' ? 'text-err' : l.k === 'sys' ? 'text-muted' : 'text-ink'}`}>{l.k === 'in' ? '$ ' : ''}{l.text}</div>)}
              {busy && <div className="text-muted">{t('running')}</div>}
            </div>
            <div className="flex items-center gap-2 border-t border-line px-4 py-2 font-mono text-sm"><span className="text-accent2">neo $</span>
              <input ref={inp} className="min-w-0 flex-1 bg-transparent outline-none" value={val} onChange={(e) => setVal(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label={t('terminal')}
                onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'ArrowUp') { e.preventDefault(); const i = Math.min(hist.length - 1, hi + 1); setHi(i); setVal(hist[i] || '') } if (e.key === 'ArrowDown') { e.preventDefault(); const i = Math.max(-1, hi - 1); setHi(i); setVal(i < 0 ? '' : hist[i]) } }} /></div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>, document.body)
}
