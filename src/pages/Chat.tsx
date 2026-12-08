import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Bot, Code2, FileSearch, Lightbulb, PenLine } from 'lucide-react'
import type { Attachment, Conv, Msg } from '../types'
import { useApp } from '../store'
import { buildSystem, streamChat, toApi } from '../lib/api'
import { uid } from '../lib/files'
import { Logo } from '../components/Logo'
import { Message } from '../components/Message'
import { Composer } from '../components/Composer'

export default function Chat() {
  const { s, t, convs, setConvs, activeId, setActiveId, go, setDraft } = useApp()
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
    try {
      await streamChat({ messages: toApi(history, buildSystem(s)), s, signal: ctrl.signal, onDelta: (d) => patchMsg(cid, aid, (m) => ({ ...m, content: m.content + d })) })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') patchMsg(cid, aid, (m) => ({ ...m, error: (e as Error).message }))
    } finally { setBusy(false); abort.current = null }
  }, [s, t, setConvs, patchMsg])

  const send = (text: string, atts: Attachment[]) => {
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
    { i: PenLine, k: 'sugWrite', p: 'sugWriteP' }, { i: Code2, k: 'sugCode', p: 'sugCodeP' }, { i: Lightbulb, k: 'sugIdea', p: 'sugIdeaP' },
    { i: FileSearch, k: 'sugDoc', p: 'sugDocP' }, { i: Bot, k: 'sugAgent', p: '' }
  ]

  return (
    <div className="flex h-full flex-col">
      <div ref={scroller} className="flex-1 overflow-y-auto" onScroll={() => { const el = scroller.current!; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120 }}>
        {msgs.length === 0 ? (
          <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-4 py-10 text-center">
            <motion.div initial={{ scale: .8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}><Logo size={84} animated /></motion.div>
            <h1 className="mt-6 text-2xl font-bold sm:text-3xl">{t('welcomeTitle')}</h1>
            <p className="mt-2 text-muted">{t('welcomeSub')}</p>
            <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sugs.map(({ i: I, k, p }, n) => (
                <motion.button key={k} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .05 * n }} whileHover={{ y: -2 }}
                  className="glass flex items-center gap-3 rounded-2xl p-4 text-start transition hover:border-accent/60" onClick={() => (p ? setDraft(t(p)) : go('agent'))}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-elev text-accent2"><I size={18} /></span><span className="text-sm font-medium">{t(k)}</span>
                </motion.button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
            {msgs.map((m, i) => <Message key={m.id} m={m} isLast={i === msgs.length - 1} streaming={busy && i === msgs.length - 1 && m.role === 'assistant'} busy={busy} onRegen={regen} onEdit={edit} onFeedback={feedback} />)}
            <div ref={bottom} />
          </div>
        )}
      </div>
      <Composer busy={busy} onSend={send} onStop={() => abort.current?.abort()} />
    </div>
  )
}
