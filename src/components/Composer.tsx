import { useEffect, useRef, useState, type DragEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, Bot, FileText, Image as Img, Mic, Paperclip, Square, X, Zap, AlertCircle, CheckCircle2 } from 'lucide-react'
import type { Attachment } from '../types'
import { useApp } from '../store'
import { ACCEPT, fmtSize, processFile, uid, ext } from '../lib/files'
import { ModelSelect } from './ModelSelect'

interface Props { busy: boolean; onSend: (text: string, atts: Attachment[]) => void; onStop: () => void }
const SR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null

export function Composer({ busy, onSend, onStop }: Props) {
  const { t, s, draft, setDraft, prompts, go, lang } = useApp()
  const [text, setText] = useState(''); const [atts, setAtts] = useState<Attachment[]>([])
  const [drag, setDrag] = useState(false); const [menu, setMenu] = useState(false); const [rec, setRec] = useState(false)
  const ta = useRef<HTMLTextAreaElement>(null); const fileIn = useRef<HTMLInputElement>(null); const imgIn = useRef<HTMLInputElement>(null); const docIn = useRef<HTMLInputElement>(null); const recog = useRef<any>(null)

  useEffect(() => { if (draft) { setText(draft); setDraft(''); ta.current?.focus() } }, [draft, setDraft])
  useEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 220) + 'px' } }, [text])

  const patch = (id: string, p: Partial<Attachment>) => setAtts((a) => a.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const addFiles = (files: FileList | File[] | null) => {
    if (!files) return
    Array.from(files).forEach(async (f) => {
      const id = uid()
      setAtts((a) => [...a, { id, name: f.name, type: f.type || ext(f.name), size: f.size, status: 'uploading', progress: 0, kind: f.type.startsWith('image/') ? 'image' : 'text' }])
      try {
        const r = await processFile(f, { maxBytes: s.maxFileMB * 1048576, maxChars: s.maxFileChars, onProgress: (p) => patch(id, { progress: p }) })
        patch(id, { status: 'ready', progress: 100, kind: r.kind, content: r.content, truncated: r.truncated })
      } catch (e) { patch(id, { status: 'error', error: (e as Error).message }) }
    })
  }
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }
  const blocked = atts.some((a) => a.status !== 'ready')
  const canSend = !busy && !blocked && (text.trim() || atts.length > 0)
  const send = () => { if (!canSend) return; onSend(text.trim(), atts); setText(''); setAtts([]) }

  const toggleVoice = () => {
    if (rec) { recog.current?.stop(); return }
    const r = new SR(); recog.current = r; r.lang = lang === 'fa' ? 'fa-IR' : 'en-US'; r.interimResults = false
    r.onresult = (e: any) => setText((x) => (x ? x + ' ' : '') + e.results[0][0].transcript)
    r.onend = () => setRec(false); r.onerror = () => setRec(false)
    r.start(); setRec(true)
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-4" onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
      <div className={`composer glass relative rounded-3xl p-2.5 ${drag ? '!border-accent shadow-glow' : ''}`}>
        <AnimatePresence>{drag && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-10 grid place-items-center rounded-3xl bg-bg/80 text-mint">{t('dropFiles')}</motion.div>}</AnimatePresence>
        {atts.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 px-1">
            {atts.map((a) => (
              <div key={a.id} className="surface relative w-48 overflow-hidden rounded-xl p-2 text-xs">
                <div className="flex items-center gap-2">
                  {a.kind === 'image' && a.content ? <img src={a.content} alt="" className="h-8 w-8 rounded object-cover" /> : a.kind === 'image' ? <Img size={18} /> : <FileText size={18} />}
                  <div className="min-w-0 flex-1"><div className="truncate font-medium" dir="ltr">{a.name}</div><div className="text-muted">{ext(a.name).toUpperCase()} · {fmtSize(a.size)}</div></div>
                  <button className="btn btn-ghost !p-1" aria-label={t('delete')} onClick={() => setAtts((x) => x.filter((y) => y.id !== a.id))}><X size={14} /></button>
                </div>
                <div className="mt-1.5 flex items-center gap-1">
                  {a.status === 'uploading' && <><div className="h-1 flex-1 overflow-hidden rounded bg-elev"><div className="progress-bar h-full transition-all" style={{ width: `${a.progress}%` }} /></div><span>{t('uploading')} {a.progress}%</span></>}
                  {a.status === 'ready' && <span className="flex items-center gap-1 text-ok"><CheckCircle2 size={12} />{t('ready')}{a.truncated ? ` · ${t('truncated')}` : ''}</span>}
                  {a.status === 'error' && <span className="flex items-center gap-1 text-err" title={a.error}><AlertCircle size={12} /><span className="truncate">{a.error}</span></span>}
                </div>
              </div>
            ))}
          </div>
        )}
        <textarea ref={ta} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('placeholder')} dir="auto" aria-label={t('placeholder')}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }}
          className="max-h-56 w-full resize-none bg-transparent px-3 py-2 text-[.95rem] outline-none placeholder:text-muted" />
        <div className="flex flex-wrap items-center gap-1 px-1 pt-1">
          <input ref={fileIn} type="file" multiple hidden accept={ACCEPT} onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          <input ref={imgIn} type="file" multiple hidden accept="image/*" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          <input ref={docIn} type="file" multiple hidden accept=".pdf,.docx,.txt,.md,.csv,.json" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          <button className="btn btn-ghost !p-2" title={t('attach')} aria-label={t('attach')} onClick={() => fileIn.current?.click()}><Paperclip size={18} /></button>
          <button className="btn btn-ghost !p-2" title={t('attachImg')} aria-label={t('attachImg')} onClick={() => imgIn.current?.click()}><Img size={18} /></button>
          <button className="btn btn-ghost !p-2" title={t('attachDoc')} aria-label={t('attachDoc')} onClick={() => docIn.current?.click()}><FileText size={18} /></button>
          {SR && <button className={`btn btn-ghost !p-2 ${rec ? '!text-err' : ''}`} title={t('voice')} aria-label={t('voice')} aria-pressed={rec} onClick={toggleVoice}><Mic size={18} /></button>}
          <div className="relative">
            <button className="btn btn-ghost !p-2" title={t('shortcuts')} aria-label={t('shortcuts')} onClick={() => setMenu(!menu)}><Zap size={18} /></button>
            <AnimatePresence>{menu && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="surface absolute bottom-full z-30 mb-2 w-64 rounded-2xl p-1.5 shadow-2xl start-0">
                {prompts.length === 0 && <div className="p-3 text-sm text-muted">{t('noPrompts')}</div>}
                {prompts.map((p) => <button key={p.id} className="w-full truncate rounded-lg px-3 py-2 text-start text-sm hover:bg-elev" onClick={() => { setText((x) => x + p.text); setMenu(false); ta.current?.focus() }}>{p.title}</button>)}
              </motion.div>)}</AnimatePresence>
          </div>
          <button className="btn btn-line !px-2.5 !py-1.5 text-xs" onClick={() => go('agent')}><Bot size={15} />{t('agentMode')}</button>
          <div className="ms-auto flex items-center gap-2">
            <ModelSelect compact up />
            {busy ? (
              <button className="btn btn-primary !rounded-full !p-2.5" onClick={onStop} title={t('stop')} aria-label={t('stop')}><Square size={16} fill="currentColor" /></button>
            ) : (
              <button className="btn btn-primary !rounded-full !p-2.5" disabled={!canSend} onClick={send} title={blocked ? t('waitFiles') : t('send')} aria-label={t('send')}><ArrowUp size={18} /></button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
