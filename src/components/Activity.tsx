import { useState } from 'react'
import { AlertCircle, BookOpen, Calculator, CheckCircle2, ChevronDown, Clock, CloudSun, Coins, Image as ImageIcon, Link2, ListChecks, Loader2, PenLine, Search } from 'lucide-react'
import type { Step } from '../types'
import { useApp } from '../store'

const ICON = { plan: ListChecks, search: Search, answer: PenLine, weather: CloudSun, time: Clock, currency: Coins, wiki: BookOpen, read: Link2, calc: Calculator, image: ImageIcon }
const KEY = { plan: 'stepPlan', search: 'stepSearch', answer: 'stepAnswer', weather: 'stepWeather', time: 'stepTime', currency: 'stepCurrency', wiki: 'stepWiki', read: 'stepRead', calc: 'stepCalc', image: 'stepImage' }

export function Activity({ steps, notice }: { steps?: Step[]; notice?: string }) {
  const { t } = useApp(); const [open, setOpen] = useState(true)
  if (!steps?.length && !notice) return null
  const running = steps?.find((s) => s.status === 'running')
  return (
    <div className="mb-3 overflow-hidden rounded-2xl border border-line bg-card/60">
      <button className="flex w-full items-center gap-2 px-3 py-2 text-start text-sm" onClick={() => setOpen(!open)} aria-expanded={open}>
        {running ? <Loader2 size={16} className="animate-spin text-accent2" /> : <CheckCircle2 size={16} className="text-ok" />}
        <span className="flex-1 font-medium">{running ? t(KEY[running.label || 'plan']) : t('activity')}</span>
        <ChevronDown size={15} className={`text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ol className="space-y-1.5 border-t border-line px-3 py-2.5">
          {steps?.map((s) => {
            const I = ICON[s.label || 'plan']
            return (
              <li key={s.id} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5 shrink-0">{s.status === 'running' ? <Loader2 size={15} className="animate-spin text-accent2" /> : s.status === 'error' ? <AlertCircle size={15} className="text-err" /> : <CheckCircle2 size={15} className="text-ok" />}</span>
                <div className="min-w-0 flex-1"><div className="flex items-center gap-1.5 text-muted"><I size={13} />{t(KEY[s.label || 'plan'])}{s.count != null ? ` · ${s.count} ${t('sources')}` : ''}</div>
                  {s.status === 'error' && s.label !== 'plan' && s.label !== 'answer' && s.label !== 'image' ? <div className="text-xs text-err">{t('stepFailed')}</div> : s.detail && <div className="truncate text-xs text-ink/80" dir="auto">{s.detail}</div>}</div>
              </li>
            )
          })}
          {notice === 'search_unavailable' && <li className="text-xs text-muted">{t('noSearchNotice')}</li>}
        </ol>
      )}
    </div>
  )
}
