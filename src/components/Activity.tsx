import { useEffect, useState } from 'react'
import { AlertCircle, BookOpen, Brain, Calculator, Camera, Check, ChevronDown, Clock, CloudSun, Coins, Image as ImageIcon, Link2, ListChecks, PenLine, Search, type LucideIcon } from 'lucide-react'
import type { Step } from '../types'
import { useApp } from '../store'
import { Favicon, hostOf } from './Markdown'

const ICON: Record<string, LucideIcon> = { plan: ListChecks, search: Search, answer: PenLine, weather: CloudSun, time: Clock, currency: Coins, wiki: BookOpen, read: Link2, calc: Calculator, image: ImageIcon, photos: Camera, think: Brain }
const KEY: Record<string, string> = { plan: 'stepPlan', search: 'stepSearch', answer: 'stepAnswer', weather: 'stepWeather', time: 'stepTime', currency: 'stepCurrency', wiki: 'stepWiki', read: 'stepRead', calc: 'stepCalc', image: 'stepImage', photos: 'stepPhotos', think: 'stepThink' }

/** Live research timeline (like Claude / ChatGPT deep research): every row is a real operation. Collapses once the answer starts. */
export function Activity({ steps, ts, ms, streaming, hasContent }: { steps: Step[]; ts: number; ms?: number; streaming: boolean; hasContent: boolean }) {
  const { t } = useApp(); const [open, setOpen] = useState(streaming); const [now, setNow] = useState(Date.now())
  const running = steps.find((s) => s.status === 'running')
  useEffect(() => { if (!streaming) return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [streaming])
  useEffect(() => { if (hasContent) setOpen(false) }, [hasContent])
  const secs = Math.max(0, Math.round((ms ?? now - ts) / 1000)); const total = steps.reduce((n, s) => n + (s.sources?.length || 0), 0)
  if (!steps.length) return null
  const live = streaming && !hasContent
  return (
    <div className="mb-3 overflow-hidden rounded-2xl border border-line bg-card/70">
      <button className="flex w-full items-center gap-3 px-3.5 py-2.5 text-start text-sm" onClick={() => setOpen(!open)} aria-expanded={open}>
        {live ? <span className="relative grid h-5 w-5 place-items-center"><span className="absolute h-5 w-5 animate-ping rounded-full bg-accent/30" /><span className="h-2.5 w-2.5 rounded-full bg-accent" /></span> : <span className="grid h-5 w-5 place-items-center rounded-full bg-ok/15 text-ok"><Check size={13} /></span>}
        <span className="min-w-0 flex-1 truncate font-medium">{live ? `${t(KEY[running?.label || 'plan'] || 'stepPlan')}…` : t('researched')}</span>
        <span className="shrink-0 text-xs tabular-nums text-muted">{secs}s{total ? ` · ${total} ${t('sources')}` : ''}</span>
        <ChevronDown size={15} className={`shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ol className="relative space-y-3 border-t border-line px-4 py-3.5">
          <span className="absolute bottom-6 top-6 w-px bg-line" style={{ insetInlineStart: '1.55rem' }} aria-hidden="true" />
          {steps.map((s) => {
            const I = ICON[s.label || 'plan'] || Search
            return (
              <li key={s.id} className="relative flex items-start gap-3">
                <span className={`relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full border ${s.status === 'running' ? 'border-accent bg-accent/15 text-accent2' : s.status === 'error' ? 'border-err/50 bg-err/10 text-err' : 'border-line bg-bg2 text-muted'}`}>
                  {s.status === 'running' ? <I size={13} className="animate-pulse" /> : s.status === 'error' ? <AlertCircle size={13} /> : <I size={13} />}
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 text-sm"><span className={s.status === 'running' ? 'font-medium' : 'text-ink/90'}>{t(KEY[s.label || 'plan'] || 'stepPlan')}</span>
                    {s.count ? <span className="text-xs text-muted">· {s.count}</span> : null}{s.status === 'error' && s.label !== 'plan' && s.label !== 'answer' ? <span className="text-xs text-err">· {t('stepFailed')}</span> : null}</div>
                  {s.detail && s.status !== 'error' && <div className="mt-0.5 truncate text-xs text-muted" dir="auto">{s.label === 'search' || s.label === 'wiki' || s.label === 'read' ? `“${s.detail}”` : s.detail}</div>}
                  {s.why && <div className="mt-0.5 text-xs text-muted/80" dir="auto">{s.why}</div>}
                  {s.sources && s.sources.length > 0 && (
                    <ul className="mt-2 space-y-1">{s.sources.slice(0, 5).map((x) => (
                      <li key={x.n}><a href={x.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg px-2 py-1 text-xs transition hover:bg-elev"><Favicon host={hostOf(x.url)} /><span className="min-w-0 flex-1 truncate" dir="auto">{x.title}</span><span className="hidden shrink-0 text-muted sm:inline" dir="ltr">{hostOf(x.url)}</span></a></li>))}
                      {s.sources.length > 5 && <li className="px-2 text-xs text-muted">+{s.sources.length - 5}</li>}</ul>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
