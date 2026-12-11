import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Code2, FileSearch, Lightbulb, PenLine } from 'lucide-react'
import type { Attachment, Conv, Msg, Step } from '../types'
import { useApp } from '../store'
import { ApiError, generateImage, streamAgent, toApi } from '../lib/api'
import { uid } from '../lib/files'
import { Mira } from '../components/Mira'
import { TypingHeading } from '../components/TypingHeading'
import { Message } from '../components/Message'
import { Composer } from '../components/Composer'

const friendly = (t: (k: string) => string, errText: (c: string) => string, code?: string, mins?: number) => (code === 'quota' && mins ? t('e_quota_min').replace('{n}', String(mins)) : errText(code || 'provider_error'))

function apply(m: Msg, e: any, t: (k: string) => string, errText: (c: string) => string): Msg {
  switch (e.type) {
    case 'step': {
      const a = [...(m.activity || [])]; const i = a.findIndex((x) => x.id === e.id)
      const { type: _t, ...rest } = e; const st = { ...(i >= 0 ? a[i] : {}), ...rest } as Step
      if (i >= 0) a[i] = st; else a.push(st)
      return { ...m, activity: a }
    }
    case 'images': return { ...m, gallery: [...(m.gallery || []), ...e.items] }
    case 'sources': return { ...m, sources: [...(m.sources || []), ...e.items] }
    case 'delta': return { ...m, content: m.content + e.text }
    case 'notice': return { ...m, notice: e.code }
    case 'finish': return e.reason === 'length' ? { ...m, cut: true } : m
    case 'error': return { ...m, error: friendly(t, errText, e.code, e.mins), activity: m.activity?.map((x) => (x.status === 'running' ? { ...x, status: 'error' as const } : x)) }
    default: return m
  }
}

export default function Chat() {
  const { s, t, convs, setConvs, activeId, setActiveId, setDraft, mode, webSearch, features, imageMode, errText } = useApp()
  const [busy, setBusy] = useState(false); const abort = useRef<AbortController | null>(null)
  const bottom = useRef<HTMLDivElement>(null); const scroller = useRef<HTMLDivElement>(null); const stick = useRef(true)
  const conv = convs.find((c) => c.id === activeId)
  const msgs = conv?.msgs ?? []

  useEffect(() => { if (stick.current) bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [msgs])
  useEffect(() => { stick.current = true }, [activeId])
  useEffect(() => () => abort.current?.abort(), [])

  const patchMsg = useCallback((cid: string, mid: string, fn: (m: Msg) => Msg) =>
    setConvs((a) => a.map((c) => (c.id === cid ? { ...c, msgs: c.msgs.map((m) => (m.id === mid ? fn(m) : m)) } : c))), [setConvs])

  const run = useCallback(async (cid: string, history: Msg[]) => {
    const aid = uid()
    setConvs((a) => a.map((c) => (c.id === cid ? { ...c, updated: Date.now(), msgs: [...history, { id: aid, role: 'assistant', content: '', ts: Date.now() }] } : c)))
    setBusy(true); stick.current = true
    if (!s.model) { patchMsg(cid, aid, (m) => ({ ...m, error: t('noModel') })); setBusy(false); return }
    const ctrl = new AbortController(); abort.current = ctrl
    const m2 = mode === 'agent' ? 'agent' : webSearch && features.search ? 'search' : 'chat'
    let done = false; let got = false
    const blank = () => patchMsg(cid, aid, (m) => ({ ...m, content: '', activity: undefined, sources: undefined, gallery: undefined, notice: undefined, error: undefined, cut: undefined, generated: undefined }))
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        done = false; got = false
        try {
          await streamAgent({ messages: toApi(history), s, mode: m2, signal: ctrl.signal, onEvent: (e) => { if (e.type === 'done') done = true; if (e.type === 'delta' || e.type === 'error') got = true; patchMsg(cid, aid, (m) => apply(m, e, t, errText)) } })
        } catch (e) {
          if (ctrl.signal.aborted || !(e instanceof TypeError) || attempt === 1) throw e // only silent-retry real network failures
          blank(); await new Promise((r) => setTimeout(r, 800)); continue
        }
        if (ctrl.signal.aborted || done || got || attempt === 1) break
        blank() // the stream ended with nothing at all: try once more automatically
      }
      if (!ctrl.signal.aborted) patchMsg(cid, aid, (m) => (m.error ? m : !done ? (m.content ? { ...m, cut: true } : { ...m, error: t('connLost') }) : !m.content ? { ...m, error: t('emptyResp') } : m))
    } catch (e) {
      const msg = (e as Error).message
      if ((e as Error).name !== 'AbortError') patchMsg(cid, aid, (m) => ({ ...m, error: msg === 'login_required' ? t('sessionExpired') : e instanceof TypeError ? t('connLost') : errText(msg) }))
    } finally { setBusy(false); abort.current = null }
  }, [s, t, errText, setConvs, patchMsg, mode, webSearch, features])

  const makeImage = async (text: string) => {
    if (!text.trim() || busy) return
    let cid = activeId
    if (!cid || !conv) { cid = uid(); const nc: Conv = { id: cid, title: text.slice(0, 42), pinned: false, updated: Date.now(), msgs: [] }; setConvs((a) => [nc, ...a]); setActiveId(cid) }
    const um: Msg = { id: uid(), role: 'user', content: text, ts: Date.now() }; const aid = uid()
    const am: Msg = { id: aid, role: 'assistant', content: '', ts: Date.now(), prompt: text, activity: [{ id: 'img', label: 'image', status: 'running' }] }
    const base = conv?.msgs ?? []; const target = cid
    setConvs((a) => a.map((c) => (c.id === target ? { ...c, updated: Date.now(), msgs: [...base, um, am] } : c)))
    setBusy(true); stick.current = true; const ctrl = new AbortController(); abort.current = ctrl
    try {
      const urls = await generateImage(text, ctrl.signal)
      patchMsg(target, aid, (m) => ({ ...m, generated: urls, activity: [{ id: 'img', label: 'image', status: 'done' }] }))
    } catch (e) {
      if (ctrl.signal.aborted) patchMsg(target, aid, (m) => ({ ...m, activity: undefined }))
      else patchMsg(target, aid, (m) => ({ ...m, error: e instanceof ApiError ? friendly(t, errText, e.code, e.mins) : t('connLost'), activity: [{ id: 'img', label: 'image', status: 'error' }] }))
    } finally { setBusy(false); abort.current = null }
  }

  const send = (text: string, atts: Attachment[]) => {
    if (imageMode) { makeImage(text); return }
    const ready = atts.filter((a) => a.status === 'ready')
    const fileContext = ready.filter((a) => a.kind === 'text').map((a) => `--- File: ${a.name} ---\n${a.content}${a.truncated ? '\n[...truncated]' : ''}\n--- End of file ---\n\n`).join('')
    const um: Msg = {
      id: uid(), role: 'user', content: text, ts: Date.now(),
      files: ready.map((a) => ({ id: a.id, name: a.name, type: a.type, size: a.size, kind: a.kind })),
      fileContext: fileContext || undefined, images: ready.filter((a) => a.kind === 'image').map((a) => a.content!)
    }
    if (!um.images!.length) delete um.images
    let cid = activeId
    if (!cid || !conv) {
      cid = uid(); const nc: Conv = { id: cid, title: (text || ready[0]?.name || 'Chat').slice(0, 42), pinned: false, updated: Date.now(), msgs: [] }
      setConvs((a) => [nc, ...a]); setActiveId(cid)
    }
    run(cid, [...(conv?.msgs ?? []), um])
  }
  const regen = () => { if (!conv || busy) return; const h = conv.msgs.slice(0, -1); if (h.length && h[h.length - 1].role === 'user') run(conv.id, h) }
  const edit = (id: string, text: string) => {
    if (!conv || busy) return; const i = conv.msgs.findIndex((m) => m.id === id); if (i < 0) return
    run(conv.id, [...conv.msgs.slice(0, i), { ...conv.msgs[i], content: text, ts: Date.now() }])
  }
  const feedback = (id: string, f: 'up' | 'down') => conv && patchMsg(conv.id, id, (m) => ({ ...m, feedback: m.feedback === f ? undefined : f }))

  const sugs = [
    { i: PenLine, k: 'sugWrite', p: 'sugWriteP' }, { i: Code2, k: 'sugCode', p: 'sugCodeP' },
    { i: Lightbulb, k: 'sugIdea', p: 'sugIdeaP' }, { i: FileSearch, k: 'sugDoc', p: 'sugDocP' }
  ]
  const composer = <Composer busy={busy} onSend={send} onStop={() => abort.current?.abort()} />

  if (msgs.length === 0) return (
    <div className="flex h-full flex-col items-center justify-center overflow-y-auto px-1 pb-4">
      <div className="w-full max-w-3xl">
        <div className="mb-6 flex flex-col items-center"><Mira name="welcome" size={96} /><TypingHeading /></div>
        {composer}
        <div className="flex gap-2 overflow-x-auto px-3 pb-1 pt-1 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-4" aria-label={t('sugWrite')}>
          {sugs.map(({ i: I, k, p }) => (
            <button key={k} className="flex h-9 shrink-0 items-center gap-2 rounded-xl border border-line bg-card px-3 text-sm text-muted transition hover:border-accent/60 hover:text-ink" onClick={() => setDraft(t(p))}>
              <I size={15} className="text-accent2" />{t(k)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex h-full flex-col">
      <div ref={scroller} className="flex-1 overflow-y-auto" onScroll={() => { const el = scroller.current!; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120 }}>
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
          {msgs.map((m, i) => <Message key={m.id} m={m} isLast={i === msgs.length - 1} streaming={busy && i === msgs.length - 1 && m.role === 'assistant'} busy={busy} onRegen={regen} onEdit={edit} onFeedback={feedback} />)}
          <div ref={bottom} />
        </div>
      </div>
      {composer}
    </div>
  )
}
