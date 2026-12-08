import { useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { Check, FileText, Image as Img, Pencil, RefreshCw, ThumbsDown, ThumbsUp, User } from 'lucide-react'
import type { Msg } from '../types'
import { useApp } from '../store'
import { Logo } from './Logo'
import { CopyBtn, timeFmt } from './ui'
import { fmtSize } from '../lib/files'

const textOf = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join('') : n && typeof n === 'object' && 'props' in n ? textOf((n as any).props.children) : '')

function Pre({ children }: { children?: ReactNode }) {
  const code = textOf(children).replace(/\n$/, '')
  const cls: string = (children as any)?.props?.className || ''
  const lang = /language-(\w+)/.exec(cls)?.[1] || 'code'
  return (
    <div className="my-3 overflow-hidden rounded-xl border border-line" dir="ltr">
      <div className="flex items-center justify-between bg-elev px-3 py-1"><span className="font-mono text-xs text-muted">{lang}</span><CopyBtn text={code} /></div>
      <pre>{children}</pre>
    </div>
  )
}
export function Markdown({ text, streaming }: { text: string; streaming?: boolean }) {
  return (
    <div className={`md ${streaming ? 'caret' : ''}`} dir="auto">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
        components={{ pre: Pre as any, table: ({ children }) => <div className="tw"><table>{children}</table></div>, a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a> }}>
        {text}
      </ReactMarkdown>
    </div>
  )
}

interface P { m: Msg; streaming: boolean; isLast: boolean; onRegen: () => void; onEdit: (id: string, text: string) => void; onFeedback: (id: string, f: 'up' | 'down') => void; busy: boolean }

export function Message({ m, streaming, isLast, onRegen, onEdit, onFeedback, busy }: P) {
  const { t, lang, s } = useApp(); const [editing, setEditing] = useState(false); const [val, setVal] = useState(m.content)
  const user = m.role === 'user'
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .25 }} className="group flex gap-3">
      <div className="mt-1 shrink-0">
        {user ? <div className="grid h-8 w-8 place-items-center rounded-full bg-indigod text-mint"><User size={16} /></div> : <Logo size={32} />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2 text-xs text-muted"><b className="text-ink">{user ? s.userName || t('you') : s.aiName || 'Neo'}</b><span>{timeFmt(m.ts, lang)}</span></div>
        {m.files && m.files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {m.files.map((f) => <span key={f.id} className="surface inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs">{f.kind === 'image' ? <Img size={13} /> : <FileText size={13} />}<span className="max-w-[10rem] truncate" dir="ltr">{f.name}</span><span className="text-muted">{fmtSize(f.size)}</span></span>)}
          </div>
        )}
        {m.images && m.images.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{m.images.map((u, i) => <img key={i} src={u} alt="" className="max-h-40 rounded-xl border border-line" />)}</div>}
        {editing ? (
          <div className="space-y-2">
            <textarea className="input min-h-[6rem]" value={val} onChange={(e) => setVal(e.target.value)} dir="auto" autoFocus />
            <div className="flex gap-2"><button className="btn btn-primary !py-1.5" disabled={!val.trim()} onClick={() => { setEditing(false); onEdit(m.id, val.trim()) }}>{t('save')} & {t('send')}</button><button className="btn btn-line !py-1.5" onClick={() => { setEditing(false); setVal(m.content) }}>{t('cancel')}</button></div>
          </div>
        ) : user ? <div className="whitespace-pre-wrap break-words leading-7" dir="auto">{m.content}</div>
          : m.content ? <Markdown text={m.content} streaming={streaming} /> : streaming ? <Thinking /> : null}
        {m.error && <div className="mt-2 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-sm text-err" role="alert" dir="auto">{t('error')}: {m.error}</div>}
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
export function Thinking() {
  const { t } = useApp()
  return <div className="flex items-center gap-2 py-1 text-sm text-muted" aria-live="polite"><span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="dot h-2 w-2 rounded-full bg-accent2" />)}</span>{t('thinking')}</div>
}
