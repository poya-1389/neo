import { useCallback, useRef, useState } from 'react'
import { BadgeCheck, Check, ChevronDown, Lock, Search } from 'lucide-react'
import { useApp } from '../store'
import { Mira } from './Mira'
import { Popover } from './Popover'

export const ctxFmt = (n?: number) => (n ? (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}K`) : '')

const TAG_STYLE: Record<string, string> = { free: 'text-ok', paid: 'text-yellow-400', new: 'text-accent2', pro: 'text-indigo-400', soon: 'text-muted' }

export function ModelSelect() {
  const { s, set, models, modelStatus, modelError, reloadModels, t, errText } = useApp()
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const btn = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setOpen(false), [])
  const list = models.filter((m) => !m.locked && (m.id + m.name + m.provider).toLowerCase().includes(q.toLowerCase()))
  const all = models.filter((m) => (m.id + m.name + m.provider).toLowerCase().includes(q.toLowerCase()))
  const lockedCount = all.length - list.length
  const cur = models.find((m) => m.id === s.model)
  const sub = (m: (typeof models)[number]) => [m.tier === 'free' ? t('tierFree') : m.tier === 'paid' ? t('tierPaid') : '', m.provider, m.context ? `${t('ctx')} ${ctxFmt(m.context)}` : ''].filter(Boolean).join(' · ')
  return (
    <>
      <button ref={btn} className="btn btn-ghost !min-w-0 !gap-1.5 !px-2 !py-1.5 text-xs" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} aria-label={t('selectModel')}>
        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: modelStatus === 'error' ? 'rgb(var(--err))' : cur ? 'rgb(var(--ok))' : 'rgb(var(--muted))' }} />
        <span className="max-w-[7rem] truncate font-mono sm:max-w-[11rem]" dir="ltr">{modelStatus === 'loading' ? '…' : cur?.name || s.model || t('selectModel')}</span>
        <ChevronDown size={13} className="shrink-0" />
      </button>
      <Popover open={open} onClose={close} anchor={btn} width={340}>
        <div className="relative mb-1.5 shrink-0"><Search size={14} className="absolute start-3 top-3 text-muted" /><input className="input !ps-8 !py-2" placeholder={t('searchModels')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="min-h-0 flex-1 overflow-y-auto" role="listbox">
          {modelStatus === 'loading' && <div className="flex flex-col items-center gap-1 p-4 text-sm text-muted"><Mira name="network" size={56} />{t('loading')}</div>}
          {modelStatus === 'error' && <div className="p-3 text-sm text-err" dir="auto">{errText(modelError)}<button className="btn btn-line mt-2 w-full" onClick={reloadModels}>{t('retry')}</button></div>}
          {modelStatus === 'ready' && list.length === 0 && <div className="p-3 text-sm text-muted">{t('noModels')}</div>}
          {all.map((m) => m.locked ? (
            <div key={m.id} className="flex items-center gap-2 rounded-xl px-3 py-2 opacity-60">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-elev text-muted"><Lock size={12} /></span>
              <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className="truncate font-mono text-xs text-muted" dir="ltr">{m.name}</span>{m.tags?.map((tag) => <span key={tag} className={`shrink-0 text-[.62rem] font-semibold ${TAG_STYLE[tag.toLowerCase()] || 'text-muted'}`}>{tag}</span>)}</div>
                <div className="mt-0.5 truncate text-[.7rem] text-muted">{sub(m) || m.description}</div></div>
              <span className="shrink-0 text-[.65rem] text-muted">{t('locked')}</span>
            </div>
          ) : (
            <button key={m.id} role="option" aria-selected={m.id === s.model} onClick={() => { set({ model: m.id }); close() }} className={`w-full rounded-xl px-3 py-2 text-start transition hover:bg-elev ${m.id === s.model ? 'bg-elev' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-xs" dir="ltr">{m.name}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {m.tags?.map((tag) => <span key={tag} className={`rounded-md bg-elev px-1.5 py-0.5 text-[.62rem] font-semibold ${TAG_STYLE[tag.toLowerCase()] || 'text-muted'}`} dir="auto">{tag}</span>)}
                  {m.id === s.model ? <Check size={14} className="text-accent2" /> : <BadgeCheck size={14} className="text-ok" aria-label={t('verified')} />}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[.7rem] text-muted"><span dir="ltr">{sub(m)}</span></div>
              {m.description && <div className="mt-1 line-clamp-2 text-[.72rem] text-muted" dir="auto">{m.description}</div>}
            </button>
          ))}
          {modelStatus === 'ready' && lockedCount > 0 && list.length + lockedCount > 0 && <div className="flex items-center gap-1.5 border-t border-line px-3 py-2 text-[.7rem] text-muted"><Lock size={11} />{t('lockedCount').replace('{n}', String(lockedCount))}</div>}
        </div>
      </Popover>
    </>
  )
}
