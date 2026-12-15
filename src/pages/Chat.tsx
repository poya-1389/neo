import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Code2, FileSearch, Lightbulb, PenLine } from 'lucide-react'
import type { Attachment, Conv, Msg, Step } from '../types'
import { useApp } from '../store'
import { streamAgent, toApi, wsPayload } from '../lib/api'
import { uid } from '../lib/files'
import { buildWorkspace } from '../lib/workspace'
import { Mira } from '../components/Mira'
import { Message } from '../components/Message'
import { Composer } from '../components/Composer'
import { TypingHeading } from '../components/TypingHeading'
import { AnnBanner } from '../components/Announce'

const friendly = (t: (k: string) => string, errText: (c: string) => string, code?: string, mins?: number) => (code === 'quota' && mins ? t('e_quota_min').replace('{n}', String(mins)) : errText(code || 'provider_error'))
const RETRYABLE = new Set(['provider_down', 'provider_error', 'rate'])

function apply(m: Msg, e: any, t: (k: string) => string, errText: (c: string) => string): Msg {
  switch (e.type) {
    case 'step': {
      const a = [...(m.activity || [])]; const i = a.findIndex((x) => x.id === e.id)
      const { type: _t, ...rest } = e; const st = { ...(i >= 0 ? a[i] : {}), ...rest } as Step
      if (i >= 0) a[i] = st; else a.push(st)
      return { ...m, activity: a }
    }
    case 'sources': return { ...m, sources: [...(m.sources || []), ...e.items], activity: e.step ? m.activity?.map((x) => (x.id === e.step ? { ...x, sources: [...(x.sources || []), ...e.items] } : x)) : m.activity }
    case 'images': return { ...m, gallery: [...(m.gallery || []), ...e.items] }
    case 'delta': return { ...m, content: m.content + e.text }
    case 'imagePending': return { ...m, imagePending: e.prompt, imageError: undefined }
    case 'generated': return { ...m, imagePending: undefined, generated: [...(m.generated || []), ...e.urls], prompt: e.prompt }
    case 'imageError': return { ...m, imagePending: undefined, imageError: e.code }
    case 'finish': return { ...m, cut: e.cut === true }
    case 'done': return { ...m, ms: e.ms, cut: m.cut }
    case 'error': return { ...m, imagePending: undefined, error: friendly(t, errText, e.code, e.mins), activity: m.activity?.map((x) => (x.status === 'running' ? { ...x, status: 'error' as const } : x)) }
    default: return m
  }
}
const settle = (m: Msg): Msg => ({ ...m, imagePending: undefined, activity: m.activity?.map((x) => (x.status === 'running' ? { ...x, status: 'done' as const } : x)) })

export default function Chat() {
  const { s, t, convs, setConvs, activeId, setActiveId, setDraft, mode, plugins, errText, annsFor, annAck } = useApp()
  const [annHidden, setAnnHidden] = useState<Set<string>>(new Set())
  const dismiss = (id: string) => setAnnHidden((o) => new Set(o).add(id))
  const [busy, setBusy] = useState(false); const abort = useRef<AbortController | null>(null)
  const bottom = useRef<HTMLDivElement>(null); const scroller = useRef<HTMLDivElement>(null); const stick = useRef(true)
  const conv = convs.find((c) => c.id === activeId)
  const msgs = useMemo(() => conv?.msgs ?? [], [conv])
  const ws = useMemo(() => buildWorkspace(msgs), [msgs])

  useEffect(() => { if (stick.current) bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [msgs])
  useEffect(() => { stick.current = true }, [activeId])
  useEffect(() => () => abort.current?.abort(), [])

  const patchMsg = useCallback((cid: string, mid: string, fn: (m: Msg) => Msg) =>
    setConvs((a) => a.map((c) => (c.id === cid ? { ...c, msgs: c.msgs.map((m) => (m.id === mid ? fn(m) : m)) } : c))), [setConvs])

  /** Streams one answer into message `aid`. `resume` continues an unfinished answer exactly where it stopped. */
  const stream = useCallback(async (cid: string, aid: string, history: Msg[], resume?: string) => {
    setBusy(true); stick.current = true
    if (!s.model) { patchMsg(cid, aid, (m) => ({ ...m, error: t('noModel') })); setBusy(false); return }
    const ctrl = new AbortController(); abort.current = ctrl
    const hws = buildWorkspace(history); const base = toApi(history, hws); const workspace = wsPayload(hws)
    let acc = resume || ''; let resumeText = resume || ''; let done = false; let lastErr: { code?: string } | null = null
    const blank = () => patchMsg(cid, aid, (m) => ({ ...m, content: '', activity: undefined, sources: undefined, gallery: undefined, error: undefined, cut: undefined, generated: undefined, imagePending: undefined, imageError: undefined }))
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        done = false; lastErr = null
        try {
          await streamAgent({ messages: base, s, mode, web: plugins.web, image: plugins.image, resume: resumeText || undefined, workspace, signal: ctrl.signal, onEvent: (e) => {
            if (e.type === 'done') done = true
            if (e.type === 'delta') acc += e.text
            if (e.type === 'error') lastErr = e
            patchMsg(cid, aid, (m) => apply(m, e, t, errText))
          } })
        } catch (e) {
          if (ctrl.signal.aborted || !(e instanceof TypeError) || attempt === 3) throw e // silent retries only for real network failures
          if (acc) { resumeText = acc; patchMsg(cid, aid, (m) => ({ ...m, error: undefined })) } else blank()
          await new Promise((r) => setTimeout(r, 900)); continue
        }
        if (ctrl.signal.aborted) break
        const err = lastErr as { code?: string } | null
        if (err && acc && attempt < 3 && RETRYABLE.has(err.code || '')) { resumeText = acc; patchMsg(cid, aid, (m) => ({ ...m, error: undefined })); await new Promise((r) => setTimeout(r, 1500)); continue } // hiccup in the middle of an answer: resume it automatically
        if (!done && !err && attempt < 3) { if (acc) { resumeText = acc } else blank(); await new Promise((r) => setTimeout(r, 600)); continue } // stream ended unexpectedly
        break
      }
      if (!ctrl.signal.aborted) patchMsg(cid, aid, (m) => { const x = settle(m); return x.error ? x : !done ? (x.content ? { ...x, cut: true } : { ...x, error: t('connLost') }) : !x.content && !x.generated?.length && !x.imageError ? { ...x, error: t('emptyResp') } : x })
    } catch (e) {
      const msg = (e as Error).message
      if ((e as Error).name !== 'AbortError') patchMsg(cid, aid, (m) => ({ ...settle(m), error: msg === 'login_required' ? t('sessionExpired') : e instanceof TypeError ? t('connLost') : errText(msg) }))
      else patchMsg(cid, aid, (m) => ({ ...settle(m), cut: !!m.content }))
    } finally { setBusy(false); abort.current = null }
  }, [s, t, errText, patchMsg, mode, plugins])

  const run = useCallback((cid: string, history: Msg[]) => {
    const aid = uid()
    setConvs((a) => a.map((c) => (c.id === cid ? { ...c, updated: Date.now(), msgs: [...history, { id: aid, role: 'assistant', content: '', ts: Date.now() }] } : c)))
    return stream(cid, aid, history)
  }, [setConvs, stream])

  const send = (text: string, atts: Attachment[]) => {
    if (busy) return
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
  const quick = useCallback((text: string) => send(text, []), [busy, activeId, conv, run]) // eslint-disable-line react-hooks/exhaustive-deps
  const regen = () => { if (!conv || busy) return; const h = conv.msgs.slice(0, -1); if (h.length && h[h.length - 1].role === 'user') run(conv.id, h) }
  const edit = (id: string, text: string) => {
    if (!conv || busy) return; const i = conv.msgs.findIndex((m) => m.id === id); if (i < 0) return
    run(conv.id, [...conv.msgs.slice(0, i), { ...conv.msgs[i], content: text, ts: Date.now() }])
  }
  const cont = (id: string) => {
    if (!conv || busy) return; const i = conv.msgs.findIndex((m) => m.id === id); if (i < 1) return
    const m = conv.msgs[i]; patchMsg(conv.id, id, (x) => ({ ...x, error: undefined, cut: false }))
    stream(conv.id, id, conv.msgs.slice(0, i), m.content)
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
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex flex-col items-center"><Mira name="welcome" size={96} /><TypingHeading /></motion.div>
        {composer}
        <div className="flex gap-2 overflow-x-auto px-3 pb-1 pt-1 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-4" aria-label={t('sugWrite')}>
          {sugs.map(({ i: I, k, p }) => (
            <button key={k} className="flex h-9 shrink-0 items-center gap-2 rounded-xl border border-line bg-card px-3 text-sm text-muted transition hover:border-accent/60 hover:text-ink" onClick={() => setDraft(t(p))}>
              <I size={15} className="text-accent2" />{t(k)}
            </button>
          ))}
        </div>
        {annsFor('chat_empty').filter((a) => !annHidden.has(a.id)).slice(0, 2).map((a) => <div key={a.id} className="mt-3 px-2"><AnnBanner a={a} compact onDismiss={() => { dismiss(a.id); if (a.freq === 'once') annAck(a.id) }} /></div>)}
      </div>
    </div>
  )

  const topAnns = annsFor('chat_top').filter((a) => !annHidden.has(a.id)).slice(0, 2)
  return (
    <div className="flex h-full flex-col">
      {topAnns.length > 0 && <div className="mx-auto w-full max-w-3xl space-y-2 px-3 pt-3 sm:px-4">{topAnns.map((a) => <AnnBanner key={a.id} a={a} compact onDismiss={() => { dismiss(a.id); if (a.freq === 'once') annAck(a.id) }} />)}</div>}
      <div ref={scroller} className="flex-1 overflow-y-auto" onScroll={() => { const el = scroller.current!; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120 }}>
        <div className="mx-auto max-w-3xl space-y-7 px-4 py-6">
          {msgs.map((m, i) => <Message key={m.id} m={m} ws={ws} isLast={i === msgs.length - 1} streaming={busy && i === msgs.length - 1 && m.role === 'assistant'} busy={busy} onRegen={regen} onEdit={edit} onFeedback={feedback} onContinue={cont} onQuick={quick} />)}
          <div ref={bottom} />
        </div>
      </div>
      {composer}
    </div>
  )
}
