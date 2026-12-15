import { Children, cloneElement, createContext, isValidElement, useContext, useMemo, useState, type ReactElement, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { AlertCircle, AlertTriangle, ArrowRight, BarChart3, Camera, Check, CheckCircle2, Clock, CornerDownRight, FileText, Flame, Folder, Globe, HelpCircle, Info, KeyRound, Lightbulb, Link2, Lock, MessageCircle, Palette, Pin, Rocket, Search, ShieldAlert, SlidersHorizontal, Star, StickyNote, Target, ThumbsDown, ThumbsUp, Wrench, FlaskConical, XCircle, Ban, type LucideIcon } from 'lucide-react'
import type { Source } from '../types'
import type { WFile } from '../lib/workspace'
import { isFileBlock, defaultName } from '../lib/workspace'
import { prepare, type TableSeg } from '../lib/md'
import { Artifact } from './Artifact'
import { ZipCard } from './ZipCard'
import { ZoomImg } from './ZoomImg'
import { CopyBtn } from './ui'
import { useApp } from '../store'

export interface MdCtx { sources: Source[]; msgId: string; names: Map<string, { name: string; version: number }>; files?: WFile[]; onQuick?: (t: string) => void; quickActive: boolean; streaming: boolean; openCode?: string }
const Ctx = createContext<MdCtx>({ sources: [], msgId: '', names: new Map(), quickActive: false, streaming: false })
export const MdProvider = Ctx.Provider

const textOf = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join('') : n && typeof n === 'object' && 'props' in n ? textOf((n as ReactElement<{ children?: ReactNode }>).props.children) : '')

// ---------- inline SVG icons (instead of emoji) ----------
const ICON: Record<string, [LucideIcon, string]> = {
  warn: [AlertTriangle, 'text-orange-400'], ok: [CheckCircle2, 'text-green-400'], no: [XCircle, 'text-red-400'], info: [Info, 'text-blue-400'], bulb: [Lightbulb, 'text-yellow-400'], ban: [Ban, 'text-red-400'],
  alert: [AlertCircle, 'text-red-400'], help: [HelpCircle, 'text-blue-400'], flame: [Flame, 'text-orange-400'], star: [Star, 'text-yellow-400'], lock: [Lock, 'text-muted'], key: [KeyRound, 'text-yellow-400'],
  rocket: [Rocket, 'text-accent2'], pin: [Pin, 'text-red-400'], note: [StickyNote, 'text-yellow-400'], search: [Search, 'text-muted'], gear: [SlidersHorizontal, 'text-muted'], folder: [Folder, 'text-yellow-400'],
  file: [FileText, 'text-muted'], clock: [Clock, 'text-muted'], arrow: [ArrowRight, 'text-accent2'], up: [ThumbsUp, 'text-green-400'], down: [ThumbsDown, 'text-red-400'], target: [Target, 'text-red-400'],
  tool: [Wrench, 'text-muted'], chart: [BarChart3, 'text-blue-400'], flask: [FlaskConical, 'text-accent2'], palette: [Palette, 'text-accent2'], globe: [Globe, 'text-blue-400'], chat: [MessageCircle, 'text-muted'], camera: [Camera, 'text-muted'], link: [Link2, 'text-blue-400']
}
const InlineIcon = ({ name }: { name: string }) => { const [I, c] = ICON[name] || [Info, 'text-muted']; return <I size={16} className={`mx-0.5 inline-block align-[-3px] ${c}`} aria-hidden="true" /> }

const CALLOUT: Record<string, [LucideIcon, string]> = { note: [Info, 'blue'], info: [Info, 'blue'], tip: [Lightbulb, 'green'], important: [Star, 'yellow'], warning: [AlertTriangle, 'orange'], caution: [AlertTriangle, 'orange'], danger: [ShieldAlert, 'red'], error: [XCircle, 'red'], success: [CheckCircle2, 'green'] }
const CO_FALLBACK = /^(note|info|tip|important|warning|caution|danger|error|success|یادداشت|نکته|اطلاعات|مهم|هشدار|اخطار|احتیاط|خطر|موفقیت|تایید|خطا|پیشنهاد|راهنما|توصیه)$/i

function Favicon({ host }: { host: string }) {
  const [bad, setBad] = useState(false)
  if (bad) return <span className="grid h-3.5 w-3.5 place-items-center rounded-sm bg-elev text-[.55rem] font-bold uppercase text-muted">{host[0]}</span>
  return <img src={`https://${host}/favicon.ico`} alt="" width={14} height={14} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className="h-3.5 w-3.5 rounded-sm" />
}
export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
export { Favicon }

function CiteChip({ n }: { n: number }) {
  const { sources } = useContext(Ctx); const src = sources[n - 1]
  if (!src) return <span>[{n}]</span>
  const host = hostOf(src.url)
  return (
    <a href={src.url} target="_blank" rel="noopener noreferrer" title={src.title} className="cite" onClick={(e) => e.stopPropagation()}>
      <Favicon host={host} /><span className="truncate">{host.length > 20 ? host.slice(0, 19) + '…' : host}</span>
    </a>
  )
}

function AskCard({ code }: { code: string }) {
  const { onQuick, quickActive, streaming } = useContext(Ctx); const [chosen, setChosen] = useState('')
  if (streaming) return null
  const lines = code.split('\n').map((l) => l.trim()).filter(Boolean)
  const q = lines.find((l) => !/^([-*]|\d+[.)])\s/.test(l)) || ''; const opts = lines.filter((l) => /^([-*]|\d+[.)])\s/.test(l)).map((l) => l.replace(/^([-*]|\d+[.)])\s+/, '')).slice(0, 6)
  if (!q || opts.length < 2) return null
  const active = quickActive && !chosen
  return (
    <div className="ask my-4 rounded-2xl border border-line bg-card p-4">
      <div className="mb-3 flex items-start gap-2 text-sm font-semibold"><HelpCircle size={18} className="mt-0.5 shrink-0 text-accent2" /><span dir="auto">{q.replace(/^\?\s*/, '')}</span></div>
      <div className="flex flex-wrap gap-2">{opts.map((o) => (
        <button key={o} disabled={!active} onClick={() => { setChosen(o); onQuick?.(o) }} dir="auto"
          className={`rounded-xl border px-3 py-2 text-start text-sm transition ${chosen === o ? 'border-accent bg-accent/15 text-ink' : 'border-line bg-bg2 hover:border-accent/60 hover:bg-elev disabled:opacity-50 disabled:hover:border-line disabled:hover:bg-bg2'}`}>{chosen === o && <Check size={14} className="me-1 inline text-accent2" />}{o}</button>))}</div>
    </div>
  )
}
function Suggest({ code }: { code: string }) {
  const { onQuick, quickActive, streaming } = useContext(Ctx); const [used, setUsed] = useState(false)
  if (streaming) return null
  const items = code.split('\n').map((l) => l.trim().replace(/^([-*]|\d+[.)])\s+/, '')).filter(Boolean).slice(0, 4)
  if (!items.length) return null
  return <div className="my-3 flex flex-wrap gap-2">{items.map((x) => <button key={x} disabled={!quickActive || used} onClick={() => { setUsed(true); onQuick?.(x) }} dir="auto" className="flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-sm text-muted transition hover:border-accent/60 hover:text-ink disabled:opacity-50 disabled:hover:border-line disabled:hover:text-muted"><CornerDownRight size={14} className="text-accent2" />{x}</button>)}</div>
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const ctx = useContext(Ctx)
  const code = textOf(children).replace(/\n$/, '')
  const lang = /language-([\w-]+)/.exec((children as ReactElement<{ className?: string }>)?.props?.className || '')?.[1] || 'text'
  if (lang === 'ask') return <AskCard code={code} />
  if (lang === 'suggest') return <Suggest code={code} />
  if (lang === 'image' || lang === 'zip') return null
  const info = ctx.names.get(ctx.msgId + '|' + code.trim()); const n = code.split('\n').length
  // one rule for "is this a file?" everywhere (workspace + renderer), so a file card never silently degrades to a plain code block
  if (info || isFileBlock({ lang, code, start: 0, end: 0, closed: true })) return <Artifact code={code} lang={lang} streaming={ctx.streaming} name={info?.name || defaultName(lang, code)} version={info?.version} incomplete={!!ctx.openCode && ctx.openCode === code.trim()} />
  return (
    <div className="my-3 overflow-hidden rounded-xl border border-line" dir="ltr">
      <div className="flex items-center justify-between bg-elev px-3 py-1"><span className="font-mono text-xs text-muted">{lang}</span><CopyBtn text={code} /></div>
      <pre>{children}</pre>
    </div>
  )
}

// ---------- tables: custom renderer from parsed data (one consistent style engine) ----------
function cellComponents() {
  return {
    p: ({ children }: { children?: ReactNode }) => <>{children}</>,
    pre: ({ children }: { children?: ReactNode }) => <code>{children}</code>,
    a: ({ href, children }: { href?: string; children?: ReactNode }) => {
      const h = href || ''
      if (h.startsWith('#hl-')) return <mark className={`hl hl-${h.slice(4)}`}>{children}</mark>
      if (h.startsWith('#ic-')) return <InlineIcon name={h.slice(4)} />
      if (h.startsWith('#cite-')) return <CiteChip n={Number(h.slice(6))} />
      if (h.startsWith('#co-')) return null
      return <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>
    },
    img: ({ src, alt }: { src?: string; alt?: string }) => <ZoomImg src={src} alt={alt} />,
    code: ({ className, children }: { className?: string; children?: ReactNode }) => <code className={className}>{children}</code>,
    blockquote: ({ children }: { children?: ReactNode }) => <span className="text-muted">{children}</span>
  }
}

function TableCard({ seg }: { seg: TableSeg }) {
  const comps = useMemo(() => cellComponents(), [])
  const cols = Math.max(seg.head.length, ...seg.rows.map((r) => r.length))
  const cell = (c: string, i: number) => {
    const a = seg.align?.[i]
    const style = a === 'c' ? { textAlign: 'center' as const } : a === 'r' ? { textAlign: 'end' as const } : undefined
    return <td key={i} style={style}>{c?.trim() ? <ReactMarkdown remarkPlugins={[]} components={comps as never}>{c}</ReactMarkdown> : null}</td>
  }
  const hcell = (c: string, i: number) => {
    const a = seg.align?.[i]
    const style = a === 'c' ? { textAlign: 'center' as const } : a === 'r' ? { textAlign: 'end' as const } : undefined
    return <th key={i} style={style}>{c?.trim() ? <ReactMarkdown remarkPlugins={[]} components={comps as never}>{c}</ReactMarkdown> : '\u00A0'}</th>
  }
  return (
    <div className={`tw tv-${seg.variant || 'zebra'}`}>
      <table>
        <thead><tr>{Array.from({ length: cols }, (_, i) => hcell(seg.head[i] || ' ', i))}</tr></thead>
        <tbody>{seg.rows.map((r, ri) => <tr key={ri}>{Array.from({ length: cols }, (_, ci) => cell(r[ci] || ' ', ci))}</tr>)}</tbody>
      </table>
    </div>
  )
}

// fallback for tables that arrive through a prose segment (e.g. inside a blockquote): style via detection
function collect(node: ReactNode, tag: string, out: ReactElement[] = []): ReactElement[] {
  Children.forEach(node, (c) => { if (isValidElement(c)) { const el = c as ReactElement<{ children?: ReactNode }>; if (el.type === tag) out.push(el); collect(el.props.children, tag, out) } })
  return out
}
function guessVariant(children: ReactNode): string {
  const th = collect(children, 'th').map((x) => textOf(x).trim()); const td = collect(children, 'td')
  if (th.length === 2 && /(pros?|مزایا|مزیت|مثبت)/i.test(th[0]) && /(cons?|معایب|عیب|منفی)/i.test(th[1])) return 'proscons'
  const marks = collect(children, 'a').filter((a) => /^#ic-(ok|no)$/.test(String((a.props as { href?: string }).href))).length
  if (marks >= 3) return 'compare'
  const cells = td.map((x) => textOf(x).trim()); const cols = th.length || 1
  if (cols >= 2 && cells.length >= 4 && cells.filter((c) => /^[\s$€£¥]?[\d.,٫٬۰-۹%+\-–]+\s*\S{0,6}$/.test(c)).length / cells.length >= 0.6) return 'numeric'
  const first = cells.filter((_, i) => i % cols === 0)
  if (cols >= 2 && first.length >= 3 && first.filter((c) => /^(\d{1,4}([-/.]\d{1,2})*|[۰-۹]+|\d+[.)]?|step\s*\d+|مرحله\s*\d+)$/i.test(c)).length / first.length >= 0.7) return 'timeline'
  return 'zebra'
}

function makeComponents(variant?: string) {
  return {
    pre: ({ children }: { children?: ReactNode }) => <CodeBlock>{children}</CodeBlock>,
    table: ({ children }: { children?: ReactNode }) => <div className={`tw tv-${variant || guessVariant(children)}`}><table>{children}</table></div>,
    hr: () => <hr className="md-hr" />,
    img: ({ src, alt }: { src?: string; alt?: string }) => <ZoomImg src={src} alt={alt} />,
    code: ({ className, children }: { className?: string; children?: ReactNode }) => {
      const txt = textOf(children).trim()
      if (!className && /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([^)]{5,40}\)|hsla?\([^)]{5,40}\))$/i.test(txt))
        return <code><span className="me-1.5 inline-block h-3 w-3 rounded-full border border-white/30 align-[-1px]" style={{ background: txt }} />{children}</code>
      return <code className={className}>{children}</code>
    },
    blockquote: ({ children }: { children?: ReactNode }) => {
      const arr = Children.toArray(children); const p = arr.find((x) => isValidElement(x)) as ReactElement<{ children?: ReactNode }> | undefined
      const kids = p ? Children.toArray(p.props.children) : []
      const coIdx = kids.findIndex((k) => isValidElement(k) && String((k.props as { href?: string }).href || '').startsWith('#co-'))
      if (p && coIdx >= 0) {
        const href = String((kids[coIdx] as ReactElement<{ href?: string }>).props.href); const type = href.slice(4)
        const [I, color] = CALLOUT[type] || CALLOUT.note
        const body = arr.map((x) => (x === p ? cloneElement(p, undefined, ...kids.filter((_, i) => i !== coIdx)) : x))
        return <div className={`callout callout-${color}`} role="note"><I size={18} className="callout-icon" aria-hidden="true" /><div className="min-w-0 flex-1">{body}</div></div>
      }
      // safety net: a literal "[!type]" that reached the renderer (e.g. bolded or mid-line) is stripped and still becomes a callout
      for (let i = 0; i < Math.min(2, kids.length); i++) {
        const k = kids[i]
        if (typeof k === 'string') {
          const m = /^(\s*>\s*)?\[!([\w\u0600-\u06FF]+)\]\s*/.exec(k)
          if (m && CO_FALLBACK.test(m[2])) {
            const rest = k.slice(m[0].length)
            const kids2 = kids.slice(); if (rest.trim()) kids2[i] = rest; else kids2.splice(i, 1)
            const [I, color] = CALLOUT[m[2].toLowerCase()] || CALLOUT.note
            const body = arr.map((x) => (x === p ? cloneElement(p, undefined, ...kids2) : x))
            return <div className={`callout callout-${color}`} role="note"><I size={18} className="callout-icon" aria-hidden="true" /><div className="min-w-0 flex-1">{body}</div></div>
          }
        }
      }
      return <blockquote>{children}</blockquote>
    },
    a: ({ href, children }: { href?: string; children?: ReactNode }) => {
      const h = href || ''
      if (h.startsWith('#hl-')) return <mark className={`hl hl-${h.slice(4)}`}>{children}</mark>
      if (h.startsWith('#ic-')) return <InlineIcon name={h.slice(4)} />
      if (h.startsWith('#cite-')) return <CiteChip n={Number(h.slice(6))} />
      if (h.startsWith('#co-')) return null
      return <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>
    }
  }
}

export function Markdown({ text, streaming = false, ctx }: { text: string; streaming?: boolean; ctx: Omit<MdCtx, 'streaming'> }) {
  const segs = useMemo(() => prepare(text, { sources: ctx.sources.length, streaming }), [text, ctx.sources.length, streaming])
  const plain = useMemo(() => makeComponents(), [])
  const variants = useMemo(() => new Map<string, ReturnType<typeof makeComponents>>(), [])
  const comp = (v?: string) => { if (!v) return plain; if (!variants.has(v)) variants.set(v, makeComponents(v)); return variants.get(v)! }
  const { t } = useApp(); void t
  return (
    <Ctx.Provider value={{ ...ctx, streaming }}>
      <div className={`md ${streaming ? 'caret' : ''}`} dir="auto">
        {segs.map((sg, i) => sg.table ? <TableCard key={i} seg={sg.table} /> : sg.zip ? <ZipCard key={i} zip={sg.zip} files={ctx.files || []} streaming={streaming} /> : (
          <ReactMarkdown key={i} remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]} components={comp(sg.variant) as never}>{sg.md || ''}</ReactMarkdown>
        ))}
      </div>
    </Ctx.Provider>
  )
}
