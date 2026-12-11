import { useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { Check, Download, FileText, Image as Img, Pencil, RefreshCw, ThumbsDown, ThumbsUp, User, X } from 'lucide-react'
import type { Msg } from '../types'
import { useApp } from '../store'
import { Logo } from './Logo'
import { Activity } from './Activity'
import { Artifact } from './Artifact'
import { CopyBtn, timeFmt } from './ui'
import { fmtSize } from '../lib/files'

const textOf = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join('') : n && typeof n === 'object' && 'props' in n ? textOf((n as any).props.children) : '')

/** Inline image with click-to-enlarge. Only https and data images are rendered; broken links disappear. */
function ZoomImg({ src, alt, download }: { src?: string; alt?: string; download?: boolean }) {
  const { t } = useApp(); const [open, setOpen] = useState(false); const [bad, setBad] = useState(false)
  if (!src || bad || !/^(https:\/\/|data:image\/)/.test(src)) return null
  return (
    <span className="my-3 block">
      <button type="button" onClick={() => setOpen(true)} className="block overflow-hidden rounded-2xl border border-line" aria-label={alt || t('openImage')}>
        <img src={src} alt={alt || ''} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className="max-h-96 w-auto max-w-full object-contain transition hover:opacity-90" />
      </button>
      {alt && <span className="mt-1 block text-xs text-muted" dir="auto">{alt}</span>}
      {download && <a href={src} download="neo-image.png" target="_blank" rel="noopener noreferrer" className="btn btn-line mt-2 !py-1 text-xs"><Download size={14} />{t('download')}</a>}
      {createPortal(<AnimatePresence>{open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] grid place-items-center bg-black/85 p-4" onClick={() => setOpen(false)} role="dialog" aria-modal="true">
          <button className="btn btn-line absolute end-4 top-4 !p-2" onClick={() => setOpen(false)} aria-label={t('close')}><X size={18} /></button>
          <img src={src} alt={alt || ''} referrerPolicy="no-referrer" className="max-h-full max-w-full rounded-xl object-contain" />
        </motion.div>)}</AnimatePresence>, document.body)}
    </span>
  )
}

function CodeBlock({ children, streaming }: { children?: ReactNode; streaming: boolean }) {
  const code = textOf(children).replace(/\n$/, '')
  const lang = /language-([\w-]+)/.exec((children as any)?.props?.className || '')?.[1] || 'text'
  const n = code.split('\n').length
  if (n >= 14 || (lang === 'html' && n >= 6)) return <Artifact code={code} lang={lang} streaming={streaming} />
  return (
    <div className="my-3 overflow-hidden rounded-xl border border-line" dir="ltr">
      <div className="flex items-center justify-between bg-elev px-3 py-1"><span className="font-mono text-xs text-muted">{lang}</span><CopyBtn text={code} /></div>
      <pre>{children}</pre>
    </div>
  )
}
export function Markdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const components = useMemo(() => ({
    pre: ({ children }: { children?: ReactNode }) => <CodeBlock streaming={streaming}>{children}</CodeBlock>,
    table: ({ children }: { children?: ReactNode }) => <div className="tw"><table>{children}</table></div>,
    code: ({ className, children }: { className?: string; children?: ReactNode }) => {
      const txt = textOf(children).trim()
      if (!className && /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([^)]{5,40}\)|hsla?\([^)]{5,40}\))$/i.test(txt))
        return <code><span className="me-1.5 inline-block h-3 w-3 rounded-full border border-white/30 align-[-1px]" style={{ background: txt }} />{children}</code>
      return <code className={className}>{children}</code>
    },
    img: ({ src, alt }: { src?: string; alt?: string }) => <ZoomImg src={src} alt={alt} />,
    a: ({ href, children }: { href?: string; children?: ReactNode }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>
  }), [streaming])
  return (
    <div className={`md ${streaming ? 'caret' : ''}`} dir="auto">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]} components={components as any}>{text}</ReactMarkdown>
    </div>
  )
}

interface P { m: Msg; streaming: boolean; isLast: boolean; onRegen: () => void; onEdit: (id: string, text: string) => void; onFeedback: (id: string, f: 'up' | 'down') => void; busy: boolean }

export function Message({ m, streaming, isLast, onRegen, onEdit, onFeedback, busy }: P) {
  const { t, lang, s } = useApp(); const [editing, setEditing] = useState(false); const [val, setVal] = useState(m.content)
  const user = m.role === 'user'
  const body = useMemo(() => (m.sources?.length ? m.content.replace(/\[(\d{1,2})\]/g, (x, n) => { const src = m.sources![Number(n) - 1]; return src ? `[\\[${n}\\]](${src.url})` : x }) : m.content), [m.content, m.sources])
  const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .22, ease: 'easeOut' }} className="group flex gap-3">
      <div className="mt-1 shrink-0">
        {user ? <div className="grid h-8 w-8 place-items-center rounded-full bg-indigod text-mint"><User size={16} /></div> : <Logo size={36} animated={streaming} />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2 text-xs text-muted"><b className="text-ink">{user ? s.userName || t('you') : 'Neo'}</b><span>{timeFmt(m.ts, lang)}</span></div>
        {m.files && m.files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {m.files.map((f) => <span key={f.id} className="surface inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs">{f.kind === 'image' ? <Img size={13} /> : <FileText size={13} />}<span className="max-w-[10rem] truncate" dir="ltr">{f.name}</span><span className="text-muted">{fmtSize(f.size)}</span></span>)}
          </div>
        )}
        {m.images && m.images.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{m.images.map((u, i) => <img key={i} src={u} alt="" className="max-h-40 rounded-xl border border-line" />)}</div>}
        {!user && <Activity steps={m.activity} notice={m.notice} />}
        {editing ? (
          <div className="space-y-2">
            <textarea className="input min-h-[6rem]" value={val} onChange={(e) => setVal(e.target.value)} dir="auto" autoFocus />
            <div className="flex gap-2"><button className="btn btn-primary !py-1.5" disabled={!val.trim()} onClick={() => { setEditing(false); onEdit(m.id, val.trim()) }}>{t('send')}</button><button className="btn btn-line !py-1.5" onClick={() => { setEditing(false); setVal(m.content) }}>{t('cancel')}</button></div>
          </div>
        ) : user ? <div className="whitespace-pre-wrap break-words leading-7" dir="auto">{m.content}</div>
          : m.content ? <Markdown text={body} streaming={streaming} /> : streaming && !m.activity?.length ? <Thinking /> : null}
        {m.generated && m.generated.length > 0 && <div className="mt-2 flex flex-wrap gap-3">{m.generated.map((u) => <ZoomImg key={u.slice(0, 80) + u.length} src={u} alt={m.prompt} download />)}</div>}
        {m.gallery && m.gallery.length > 0 && !/!\[/.test(m.content) && <div className="mt-3 flex gap-2 overflow-x-auto pb-1">{m.gallery.map((u) => <Thumb key={u} src={u} />)}</div>}
        {m.sources && m.sources.length > 0 && (
          <div className="mt-3"><div className="mb-1.5 text-xs font-semibold text-muted">{t('sources')}</div>
            <div className="flex flex-wrap gap-1.5">{m.sources.map((x) => (
              <a key={x.n} href={x.url} target="_blank" rel="noopener noreferrer" title={x.title} className="flex max-w-[15rem] items-center gap-1.5 rounded-lg border border-line bg-card px-2 py-1 text-xs transition hover:border-accent/60">
                <span className="text-accent2">{x.n}</span><span className="truncate" dir="ltr">{host(x.url)}</span></a>))}</div></div>
        )}
        {m.cut && !m.error && <div className="mt-2 text-xs text-muted">{t('cutOff')}</div>}
        {m.error && <div className="mt-2 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-sm text-err" role="alert" dir="auto">{m.error}</div>}
        {!streaming && !editing && (
          <div className="mt-1.5 flex items-center gap-0.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
            {m.content && <CopyBtn text={m.content} />}
            {user && <button className="btn btn-ghost !p-1.5" title={t('edit')} aria-label={t('edit')} disabled={busy} onClick={() => { setVal(m.content); setEditing(true) }}><Pencil size={15} /></button>}
            {!user && isLast && <button className="btn btn-ghost !p-1.5" title={t('regen')} aria-label={t('regen')} disabled={busy} onClick={onRegen}><RefreshCw size={15} /></button>}
            {!user && m.content && <>
              <button className="btn btn-ghost !p-1.5" title={t('like')} aria-label={t('like')} onClick={() => onFeedback(m.id, 'up')}>{m.feedback === 'up' ? <Check size={15} className="text-ok" /> : <ThumbsUp size={15} />}</button>
              <button className="btn btn-ghost !p-1.5" title={t('dislike')} aria-label={t('dislike')} onClick={() => onFeedback(m.id, 'down')}><ThumbsDown size={15} className={m.feedback === 'down' ? 'text-err' : ''} /></button>
            </>}
          </div>
        )}
      </div>
    </motion.div>
  )
}
function Thumb({ src }: { src: string }) {
  const [bad, setBad] = useState(false)
  if (bad) return null
  return <a href={src} target="_blank" rel="noopener noreferrer" className="shrink-0"><img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className="h-28 w-40 rounded-xl border border-line object-cover transition hover:opacity-90" /></a>
}
export function Thinking() {
  const { t } = useApp()
  return <div className="flex items-center gap-2 py-1 text-sm text-muted" aria-live="polite"><span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="dot h-2 w-2 rounded-full bg-accent2" />)}</span>{t('thinking')}</div>
}
