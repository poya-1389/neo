import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { motion } from 'framer-motion'
import { ArrowUp, FileText, Globe, Image as Img, ImagePlus, Mic, Paperclip, Puzzle, Square, TerminalSquare, X, AlertCircle, CheckCircle2 } from 'lucide-react'
import type { Attachment } from '../types'
import { useApp } from '../store'
import { ACCEPT, fmtSize, processFile, uid, ext } from '../lib/files'
import { ModelSelect } from './ModelSelect'
import { Popover } from './Popover'
import { Mira } from './Mira'
import { Terminal } from './Terminal'

interface Props { busy: boolean; onSend: (text: string, atts: Attachment[]) => void; onStop: () => void }
const SR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null
const iconBtn = 'btn btn-ghost !h-9 !w-9 !shrink-0 !p-0'

export function Composer({ busy, onSend, onStop }: Props) {
  const { t, s, draft, setDraft, prompts, lang, mode, setMode, plugins, setPlugin } = useApp()
  const [term, setTerm] = useState(false)
  const fileErr = (c?: string) => (c && c.startsWith('f_') ? t(c) : t('f_corrupt'))
  const [text, setText] = useState(''); const [atts, setAtts] = useState<Attachment[]>([]); const [drag, setDrag] = useState(false)
  const [menu, setMenu] = useState<'' | 'attach' | 'tools'>(''); const [rec, setRec] = useState(false)
  const fsAll = Object.fromEntries(atts.flatMap((a) => a.status !== 'ready' || a.kind !== 'text' ? [] : a.fs ? Object.entries(a.fs).map(([p, c]) => [`${a.name}/${p}`, c]) : [[a.name, a.content || '']]))
  const ta = useRef<HTMLTextAreaElement>(null); const fileIn = useRef<HTMLInputElement>(null); const imgIn = useRef<HTMLInputElement>(null); const docIn = useRef<HTMLInputElement>(null)
  const attachBtn = useRef<HTMLButtonElement>(null); const toolsBtn = useRef<HTMLButtonElement>(null); const recog = useRef<any>(null)
  const closeMenu = useCallback(() => setMenu(''), [])

  useEffect(() => { if (draft) { setText(draft); setDraft(''); ta.current?.focus() } }, [draft, setDraft])
  useEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 200) + 'px' } }, [text])
  useEffect(() => () => recog.current?.stop?.(), [])

  const patch = (id: string, p: Partial<Attachment>) => setAtts((a) => a.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const addFiles = (files: FileList | File[] | null) => {
    if (!files) return
    Array.from(files).forEach(async (f) => {
      const id = uid()
      setAtts((a) => [...a, { id, name: f.name, type: f.type || ext(f.name), size: f.size, status: 'uploading', progress: 0, kind: f.type.startsWith('image/') ? 'image' : 'text' }])
      try {
        const r = await processFile(f, { maxBytes: 25 * 1048576, maxChars: s.maxFileChars, onProgress: (p) => patch(id, { progress: p }) })
        patch(id, { status: 'ready', progress: 100, kind: r.kind, content: r.content, truncated: r.truncated, fs: r.fs })
      } catch (e) { patch(id, { status: 'error', error: (e as Error).message }) }
    })
  }
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }
  const blocked = atts.some((a) => a.status !== 'ready')
  const canSend = !busy && !blocked && (text.trim() || atts.length > 0)
  const send = () => { if (!canSend) return; onSend(text.trim(), atts); setText(''); setAtts([]) }
  const toggleVoice = () => {
    closeMenu(); if (rec) { recog.current?.stop(); return }
    const r = new SR(); recog.current = r; r.lang = lang === 'fa' ? 'fa-IR' : 'en-US'; r.interimResults = false
    r.onresult = (e: any) => setText((x) => (x ? x + ' ' : '') + e.results[0][0].transcript)
    r.onend = () => setRec(false); r.onerror = () => setRec(false); r.start(); setRec(true)
  }
  const row = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm hover:bg-elev'

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-1 sm:px-4" onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
      <div className={`composer relative rounded-3xl p-2 ${drag ? '!border-accent' : ''}`}>
        {drag && <div className="absolute inset-0 z-10 grid place-items-center rounded-3xl bg-card/90 text-sm text-accent2">{t('dropFiles')}</div>}
        {atts.length > 0 && (
          <div className="mb-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {atts.map((a) => (
              <div key={a.id} className="relative w-44 shrink-0 rounded-xl border border-line bg-bg2 p-2 text-xs">
                <div className="flex items-center gap-2">
                  {a.kind === 'image' && a.status === 'uploading' ? <Mira name="image" size={32} /> : a.kind === 'image' && a.content ? <img src={a.content} alt="" className="h-8 w-8 rounded object-cover" /> : <FileText size={18} className="shrink-0" />}
                  <div className="min-w-0 flex-1"><div className="truncate font-medium" dir="ltr">{a.name}</div><div className="text-muted">{ext(a.name).toUpperCase()} · {fmtSize(a.size)}</div></div>
                  <button className="btn btn-ghost !p-1" aria-label={t('delete')} onClick={() => setAtts((x) => x.filter((y) => y.id !== a.id))}><X size={14} /></button>
                </div>
                <div className="mt-1.5 flex items-center gap-1">
                  {a.status === 'uploading' && <><div className="h-1 flex-1 overflow-hidden rounded bg-elev"><div className="progress-bar h-full transition-all" style={{ width: `${a.progress}%` }} /></div><span>{a.progress}%</span></>}
                  {a.status === 'ready' && <span className="flex items-center gap-1 text-ok"><CheckCircle2 size={12} />{t('ready')}{a.truncated ? ` · ${t('truncated')}` : ''}</span>}
                  {a.status === 'error' && <span className="flex min-w-0 items-center gap-1 text-err" title={fileErr(a.error)}><AlertCircle size={12} className="shrink-0" /><span className="truncate">{fileErr(a.error)}</span></span>}
                </div>
              </div>
            ))}
          </div>
        )}
        <textarea ref={ta} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === 'agent' ? t('agentPH') : t('placeholder')} dir="auto" aria-label={t('placeholder')} enterKeyHint="send"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(hover: hover)').matches) { e.preventDefault(); send() } }}
          className="block max-h-[200px] min-h-[44px] w-full resize-none bg-transparent px-3 py-2.5 text-[.95rem] leading-6 outline-none placeholder:text-muted" />
        <div className="flex items-center gap-0.5 px-0.5 pt-0.5">
          <input ref={fileIn} type="file" multiple hidden accept={ACCEPT} onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          <input ref={imgIn} type="file" multiple hidden accept="image/*" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          <input ref={docIn} type="file" multiple hidden accept=".pdf,.docx,.txt,.md,.csv,.json" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          <button ref={attachBtn} className={iconBtn} title={t('attach')} aria-label={t('attach')} aria-expanded={menu === 'attach'} onClick={() => setMenu(menu === 'attach' ? '' : 'attach')}><Paperclip size={18} /></button>
          <button ref={toolsBtn} className={iconBtn} title={t('plugins')} aria-label={t('plugins')} aria-expanded={menu === 'tools'} onClick={() => setMenu(menu === 'tools' ? '' : 'tools')}>{rec ? <Mira name="voice" size={26} /> : <Puzzle size={18} />}</button>
          <div className="relative ms-1 flex shrink-0 rounded-lg bg-elev p-0.5 text-xs" role="group" aria-label="Mode">
            {(['chat', 'agent'] as const).map((k) => (
              <button key={k} onClick={() => setMode(k)} aria-pressed={mode === k} className={`relative z-10 rounded-md px-2.5 py-1 font-medium transition-colors ${mode === k ? 'text-ink' : 'text-muted hover:text-ink'}`}>
                {mode === k && <motion.span layoutId="modepill" className="absolute inset-0 -z-10 rounded-md bg-card shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
                {k === 'chat' ? t('chatMode') : t('agentLbl')}
              </button>
            ))}
          </div>
          <div className="ms-auto flex min-w-0 items-center gap-1">
            <ModelSelect />
            {busy ? <button className="btn btn-primary !h-9 !w-9 !shrink-0 !rounded-full !p-0" onClick={onStop} title={t('stop')} aria-label={t('stop')}><Square size={14} fill="currentColor" /></button>
              : <button className="btn btn-primary !h-9 !w-9 !shrink-0 !rounded-full !p-0" disabled={!canSend} onClick={send} title={blocked ? t('waitFiles') : t('send')} aria-label={t('send')}><ArrowUp size={18} /></button>}
          </div>
        </div>
      </div>
      <Terminal open={term} onClose={() => setTerm(false)} fs={fsAll} onAsk={(q) => setText((x) => (x ? x + '\n' : '') + q)} />
      <Popover open={menu === 'attach'} onClose={closeMenu} anchor={attachBtn} width={220}>
        <button className={row} onClick={() => { closeMenu(); fileIn.current?.click() }}><Paperclip size={16} />{t('attach')}</button>
        <button className={row} onClick={() => { closeMenu(); imgIn.current?.click() }}><Img size={16} />{t('attachImg')}</button>
        <button className={row} onClick={() => { closeMenu(); docIn.current?.click() }}><FileText size={16} />{t('attachDoc')}</button>
      </Popover>
      <Popover open={menu === 'tools'} onClose={closeMenu} anchor={toolsBtn} width={300}>
        <div className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">{t('plugins')}</div>
        {([['web', Globe, 'pluginWeb', 'pluginWebDesc'], ['image', ImagePlus, 'pluginImage', 'pluginImageDesc']] as const).map(([k, I, n, d]) => (
          <button key={k} role="switch" aria-checked={plugins[k]} className={row} onClick={() => setPlugin(k, !plugins[k])}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${plugins[k] ? 'bg-accent/15 text-accent2' : 'bg-elev text-muted'}`}><I size={16} /></span>
            <span className="min-w-0 flex-1"><span className="block">{t(n)}</span><span className="block text-xs text-muted">{t(d)}</span></span>
            <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${plugins[k] ? 'bg-accent' : 'bg-line'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${plugins[k] ? 'start-[1.125rem]' : 'start-0.5'}`} /></span>
          </button>
        ))}
        <div className="my-1 border-t border-line" />
        <button className={row} onClick={() => { closeMenu(); setTerm(true) }}><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-elev text-muted"><TerminalSquare size={16} /></span>{t('terminal')}</button>
        {SR && <button className={row} onClick={toggleVoice}><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-elev text-muted"><Mic size={16} /></span>{rec ? t('stop') : t('voice')}</button>}
        {prompts.length > 0 && <div className="my-1 border-t border-line" />}
        <div className="min-h-0 overflow-y-auto">{prompts.map((p) => <button key={p.id} className={`${row} truncate`} onClick={() => { setText((x) => x + p.text); closeMenu(); ta.current?.focus() }}>{p.title}</button>)}</div>
      </Popover>
    </div>
  )
}
