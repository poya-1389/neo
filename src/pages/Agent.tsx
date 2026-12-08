import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { AlertCircle, Bot, CheckCircle2, ChevronDown, Circle, Loader2, Play, Square, Wrench } from 'lucide-react'
import { useApp } from '../store'
import { buildSystem, chatOnce } from '../lib/api'
import { Card, CopyBtn, ErrorBox, Field } from '../components/ui'
import { Markdown } from '../components/Message'
import { Logo } from '../components/Logo'

type St = 'pending' | 'running' | 'done' | 'error'
interface Step { title: string; goal: string; status: St; output?: string; error?: string }
type Phase = 'idle' | 'planning' | 'executing' | 'synthesizing' | 'done' | 'stopped' | 'error'

export default function Agent() {
  const { s, set, t } = useApp()
  const [task, setTask] = useState(''); const [steps, setSteps] = useState<Step[]>([]); const [phase, setPhase] = useState<Phase>('idle')
  const [result, setResult] = useState(''); const [err, setErr] = useState(''); const [open, setOpen] = useState<number | null>(null)
  const ctrl = useRef<AbortController | null>(null)
  const running = phase === 'planning' || phase === 'executing' || phase === 'synthesizing'
  const upd = (i: number, p: Partial<Step>) => setSteps((a) => a.map((x, j) => (j === i ? { ...x, ...p } : x)))

  const run = async () => {
    if (!task.trim() || running) return
    if (!s.model) { setErr(t('noModel')); setPhase('error'); return }
    const c = new AbortController(); ctrl.current = c
    setSteps([]); setResult(''); setErr(''); setPhase('planning'); setOpen(null)
    const sys = buildSystem(s, 'agent'); const o = { s, signal: c.signal }
    let cur = -1
    try {
      const raw = await chatOnce({ ...o, messages: [{ role: 'system', content: sys }, { role: 'user', content: `Task:\n${task}\n\nBreak this into at most ${s.agentMaxSteps} concrete steps that you can carry out by reasoning alone. Respond with ONLY a JSON array like [{"title":"short title","goal":"what this step produces"}].` }] })
      const m = /\[[\s\S]*\]/.exec(raw); if (!m) throw new Error('The model did not return a valid plan.')
      const plan = (JSON.parse(m[0]) as { title?: string; goal?: string }[]).filter((x) => x && x.title).slice(0, s.agentMaxSteps)
      if (!plan.length) throw new Error('The model returned an empty plan.')
      const list: Step[] = plan.map((p) => ({ title: String(p.title), goal: String(p.goal || p.title), status: 'pending' }))
      setSteps(list); setPhase('executing')
      const memo: string[] = []
      for (let i = 0; i < list.length; i++) {
        cur = i; upd(i, { status: 'running' }); setOpen(i)
        const out = await chatOnce({ ...o, messages: [{ role: 'system', content: sys }, { role: 'user', content: `Overall task:\n${task}\n\nResults so far:\n${memo.join('\n\n') || '(none)'}\n\nNow carry out step ${i + 1}/${list.length}: "${list[i].title}" — ${list[i].goal}\nReason it through and give the concrete output of this step only.` }] })
        memo.push(`Step ${i + 1} (${list[i].title}):\n${out}`); upd(i, { status: 'done', output: out }); cur = -1
      }
      setPhase('synthesizing')
      setResult(await chatOnce({ ...o, messages: [{ role: 'system', content: sys }, { role: 'user', content: `Task:\n${task}\n\nStep results:\n${memo.join('\n\n')}\n\nWrite the final, well-structured result for the user.` }] }))
      setPhase('done')
    } catch (e) {
      if ((e as Error).name === 'AbortError') { setPhase('stopped'); if (cur >= 0) upd(cur, { status: 'pending' }) }
      else { setErr((e as Error).message); setPhase('error'); if (cur >= 0) upd(cur, { status: 'error', error: (e as Error).message }) }
    } finally { ctrl.current = null }
  }

  const done = steps.filter((x) => x.status === 'done').length
  const pct = phase === 'done' ? 100 : steps.length ? Math.round((done / (steps.length + 1)) * 100) : 0
  const current = phase === 'planning' ? t('planning') : phase === 'executing' ? steps.find((x) => x.status === 'running')?.title : phase === 'synthesizing' ? t('synth') : ''
  const icon = (st: St) => st === 'done' ? <CheckCircle2 size={18} className="text-ok" /> : st === 'running' ? <Loader2 size={18} className="animate-spin text-accent2" /> : st === 'error' ? <AlertCircle size={18} className="text-err" /> : <Circle size={18} className="text-muted" />

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-6 sm:px-8 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-4">
          <Card>
            <div className="mb-4 flex items-center gap-3"><Logo size={40} animated={running} /><div><div className="font-semibold" dir="auto">{s.agentName}</div><div className="text-xs text-muted">{t('agents')}</div></div></div>
            <div className="space-y-3">
              <Field label={t('agentName')}><input className="input" value={s.agentName} onChange={(e) => set({ agentName: e.target.value })} dir="auto" /></Field>
              <Field label={t('agentRole')}><textarea className="input min-h-[4.5rem]" value={s.agentRole} onChange={(e) => set({ agentRole: e.target.value })} dir="auto" /></Field>
              <Field label={t('agentInstr')}><textarea className="input min-h-[4.5rem]" value={s.agentInstructions} onChange={(e) => set({ agentInstructions: e.target.value })} dir="auto" /></Field>
            </div>
          </Card>
          <Card>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Wrench size={16} />{t('tools')}</div>
            <div className="flex items-start gap-2 text-xs text-ok"><CheckCircle2 size={14} className="mt-0.5 shrink-0" />{t('toolModel')}</div>
            <div className="mt-1.5 flex items-start gap-2 text-xs text-muted"><Circle size={14} className="mt-0.5 shrink-0" />{t('toolNone')}</div>
            <p className="mt-3 text-xs leading-6 text-muted">{t('agentNote')}</p>
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <Field label={t('task')}><textarea className="input min-h-[7rem]" placeholder={t('taskPH')} value={task} onChange={(e) => setTask(e.target.value)} disabled={running} dir="auto" /></Field>
            <div className="mt-3 flex items-center gap-3">
              {running ? <button className="btn btn-primary !bg-none !bg-err" onClick={() => ctrl.current?.abort()}><Square size={15} fill="currentColor" />{t('stopAgent')}</button>
                : <button className="btn btn-primary" disabled={!task.trim()} onClick={run}><Play size={15} />{t('runAgent')}</button>}
              {phase === 'stopped' && <span className="text-sm text-muted">{t('aborted')}</span>}
            </div>
          </Card>
          {err && <ErrorBox msg={err} onRetry={run} />}
          {phase === 'idle' ? (
            <Card className="grid place-items-center py-12 text-center text-sm text-muted"><Bot size={34} className="mb-3 text-accent2" />{t('idleAgent')}</Card>
          ) : (
            <Card>
              <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">{t('timeline')}</h3><span className="text-xs text-muted">{pct}%</span></div>
              <div className="mb-4 h-1.5 overflow-hidden rounded bg-elev"><div className={`h-full rounded transition-all duration-500 ${running ? 'progress-bar' : 'bg-accent'}`} style={{ width: `${Math.max(pct, running ? 6 : 0)}%` }} /></div>
              {running && current && <div className="mb-3 rounded-xl bg-elev px-3 py-2 text-sm"><span className="text-muted">{t('currentAction')}: </span><span dir="auto">{current}</span></div>}
              <ol className="space-y-2">
                {phase === 'planning' && <li className="flex items-center gap-3 text-sm">{icon('running')}{t('planning')}</li>}
                {steps.map((st, i) => (
                  <motion.li key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="surface rounded-xl">
                    <button className="flex w-full items-center gap-3 p-3 text-start" onClick={() => setOpen(open === i ? null : i)} disabled={!st.output && !st.error}>
                      {icon(st.status)}<div className="min-w-0 flex-1"><div className="truncate text-sm font-medium" dir="auto">{i + 1}. {st.title}</div><div className="truncate text-xs text-muted" dir="auto">{st.goal}</div></div>
                      {(st.output || st.error) && <ChevronDown size={16} className={`transition ${open === i ? 'rotate-180' : ''}`} />}
                    </button>
                    {open === i && (st.output || st.error) && <div className="border-t border-line p-3">{st.error ? <div className="text-sm text-err" dir="auto">{st.error}</div> : <Markdown text={st.output!} />}</div>}
                  </motion.li>
                ))}
                {phase === 'synthesizing' && <li className="flex items-center gap-3 text-sm">{icon('running')}{t('synth')}</li>}
              </ol>
            </Card>
          )}
          {result && (
            <Card className="!border-accent/50">
              <div className="mb-3 flex items-center justify-between"><h3 className="flex items-center gap-2 font-semibold"><CheckCircle2 size={18} className="text-ok" />{t('finalResult')}</h3><CopyBtn text={result} /></div>
              <Markdown text={result} />
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
