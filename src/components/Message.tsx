import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, ChevronRight, FileText, Image as Img, Pencil, RefreshCw, ThumbsDown, ThumbsUp } from 'lucide-react'
import type { Msg } from '../types'
import { useApp } from '../store'
import { Logo } from './Logo'
import { Activity } from './Activity'
import { Favicon, Markdown, hostOf } from './Markdown'
import { ImageGenCard, ZoomImg } from './ZoomImg'
import { CopyBtn } from './ui'
import { fmtSize } from '../lib/files'
import { parseBlocks, type Workspace } from '../lib/workspace'

function Thumb({ src }: { src: string }) {
  const [bad, setBad] = useState(false)
  if (bad) return null
  return <a href={src} target="_blank" rel="noopener noreferrer" className="shrink-0"><img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className="h-28 w-40 rounded-xl border border-line object-cover transition hover:opacity-90" /></a>
}
export const TypingDots = () => <div className="typing" role="status" aria-label="…"><i /><i /><i /></div>

interface P { m: Msg; ws: Workspace; streaming: boolean; isLast: boolean; busy: boolean; onRegen: () => void; onEdit: (id: string, text: string) => void; onFeedback: (id: string, f: 'up' | 'down') => void; onContinue: (id: string) => void; onQuick: (text: string) => void }

export function Message({ m, ws, streaming, isLast, busy, onRegen, onEdit, onFeedback, onContinue, onQuick }: P) {
  const { t } = useApp(); const [editing, setEditing] = useState(false); const [val, setVal] = useState(m.content)
  const user = m.role === 'user'
  const ctx = useMemo(() => {
    const last = parseBlocks(m.content).at(-1)
    return { sources: m.sources || [], msgId: m.id, names: ws.names, files: ws.files, onQuick, quickActive: isLast && !busy, openCode: m.cut && last && !last.closed ? last.code.trim() : undefined }
  }, [m.sources, m.id, m.content, m.cut, ws.names, ws.files, onQuick, isLast, busy])
  const running = m.activity?.some((x) => x.status === 'running')
  const act = 'btn btn-ghost !p-1.5'

  if (user) {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .2 }} className="group flex flex-col items-end gap-1.5" title={new Date(m.ts).toLocaleString()}>
        {m.files && m.files.length > 0 && <div className="flex max-w-[85%] flex-wrap justify-end gap-2">{m.files.map((f) => <span key={f.id} className="surface inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs">{f.kind === 'image' ? <Img size={13} /> : <FileText size={13} />}<span className="max-w-[10rem] truncate" dir="ltr">{f.name}</span><span className="text-muted">{fmtSize(f.size)}</span></span>)}</div>}
        {m.images && m.images.length > 0 && <div className="flex max-w-[85%] flex-wrap justify-end gap-2">{m.images.map((u, i) => <img key={i} src={u} alt="" className="max-h-40 rounded-xl border border-line" />)}</div>}
        {editing ? (
          <div className="w-full max-w-[85%] space-y-2">
            <textarea className="input min-h-[6rem]" value={val} onChange={(e) => setVal(e.target.value)} dir="auto" autoFocus />
            <div className="flex justify-end gap-2"><button className="btn btn-line !py-1.5" onClick={() => { setEditing(false); setVal(m.content) }}>{t('cancel')}</button><button className="btn btn-primary !py-1.5" disabled={!val.trim()} onClick={() => { setEditing(false); onEdit(m.id, val.trim()) }}>{t('send')}</button></div>
          </div>
        ) : m.content ? <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-ee-lg bg-elev px-4 py-2.5 leading-7" dir="auto">{m.content}</div> : null}
        {!editing && <div className="flex items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100"><CopyBtn text={m.content} /><button className={act} title={t('edit')} aria-label={t('edit')} disabled={busy} onClick={() => { setVal(m.content); setEditing(true) }}><Pencil size={15} /></button></div>}
      </motion.div>
    )
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .2 }} className="group flex gap-3">
      <div className="sticky top-2 mt-0.5 self-start"><Logo size={32} animated={streaming} /></div>
      <div className="min-w-0 flex-1">
        {m.activity && m.activity.some((x) => x.label !== 'image') && <Activity steps={m.activity.filter((x) => x.label !== 'image')} ts={m.ts} ms={m.ms} streaming={streaming} hasContent={!!m.content} />}
        {(m.imagePending || m.imageError) && <ImageGenCard prompt={m.imagePending} error={m.imageError} />}
        {m.generated && m.generated.length > 0 && <div className="flex flex-wrap gap-3">{m.generated.map((u) => <ZoomImg key={u.slice(0, 60) + u.length} src={u} alt={m.prompt} download reveal />)}</div>}
        {m.content && <Markdown text={m.content} streaming={streaming} ctx={ctx} />}
        {streaming && !m.content && !running && !m.imagePending && <TypingDots />}
        {m.gallery && m.gallery.length > 0 && !/!\[/.test(m.content) && !streaming && <div className="mt-3 flex gap-2 overflow-x-auto pb-1">{m.gallery.map((u) => <Thumb key={u} src={u} />)}</div>}
        {m.sources && m.sources.length > 0 && !streaming && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5"><span className="text-xs font-semibold text-muted">{t('sources')}</span>
            {m.sources.map((x) => <a key={x.n} href={x.url} target="_blank" rel="noopener noreferrer" title={x.title} className="cite"><Favicon host={hostOf(x.url)} /><span className="truncate">{hostOf(x.url)}</span></a>)}</div>
        )}
        {m.cut && !streaming && !m.error && (
          <div className="mt-3 flex flex-wrap items-center gap-3"><button className="btn btn-line !rounded-full !py-1.5" disabled={busy} onClick={() => onContinue(m.id)}><ChevronRight size={16} className="rtl:rotate-180" />{t('continue')}</button><span className="text-xs text-muted">{t('cutOff')}</span></div>
        )}
        {m.error && <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-sm text-err" role="alert" dir="auto"><span className="min-w-0 flex-1">{m.error}</span>{m.content && !streaming && <button className="btn btn-line !py-1 text-ink" disabled={busy} onClick={() => onContinue(m.id)}><ChevronRight size={15} className="rtl:rotate-180" />{t('continue')}</button>}</div>}
        {!streaming && (
          <div className={`mt-1 flex items-center gap-0.5 transition ${isLast ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100'}`}>
            {m.content && <CopyBtn text={m.content} />}
            {isLast && <button className={act} title={t('regen')} aria-label={t('regen')} disabled={busy} onClick={onRegen}><RefreshCw size={15} /></button>}
            {m.content && <>
              <button className={act} title={t('like')} aria-label={t('like')} onClick={() => onFeedback(m.id, 'up')}>{m.feedback === 'up' ? <Check size={15} className="text-ok" /> : <ThumbsUp size={15} />}</button>
              <button className={act} title={t('dislike')} aria-label={t('dislike')} onClick={() => onFeedback(m.id, 'down')}><ThumbsDown size={15} className={m.feedback === 'down' ? 'text-err' : ''} /></button>
            </>}
          </div>
        )}
      </div>
    </motion.div>
  )
}
