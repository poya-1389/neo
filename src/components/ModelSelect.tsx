import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BadgeCheck, ChevronDown, Plus, Search, X } from 'lucide-react'
import { useApp } from '../store'

export const ctxFmt = (n?: number) => (n ? (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}K`) : '')

export function ModelSelect({ compact = false, up = false }: { compact?: boolean; up?: boolean }) {
  const { s, set, models, addModel, removeModel, modelStatus, modelError, reloadModels, t } = useApp()
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [mid, setMid] = useState(''); const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  const list = models.filter((m) => (m.id + m.name + m.provider).toLowerCase().includes(q.toLowerCase()))
  const cur = models.find((m) => m.id === s.model)
  return (
    <div className="relative" ref={ref}>
      <button className="btn btn-line max-w-[15rem] !px-3 !py-1.5" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open}>
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: modelStatus === 'ready' && cur ? 'rgb(var(--ok))' : modelStatus === 'error' ? 'rgb(var(--err))' : 'rgb(var(--muted))' }} />
        <span className="truncate font-mono text-xs" dir="ltr">{modelStatus === 'loading' ? t('loading') : cur?.name || s.model || t('selectModel')}</span>
        {!compact && <ChevronDown size={14} className="shrink-0" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: up ? 6 : -6, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: up ? 6 : -6 }} transition={{ duration: .15 }}
            className={`glass absolute z-50 w-[min(22rem,88vw)] rounded-2xl p-2 shadow-2xl ${up ? 'bottom-full mb-2' : 'top-full mt-2'} end-0 sm:start-0 sm:end-auto`} style={{ background: 'rgb(var(--card))' }}>
            <div className="relative mb-2"><Search size={14} className="absolute start-3 top-3 text-muted" /><input className="input !ps-8 !py-2" placeholder={t('searchModels')} value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div>
            <div className="max-h-72 overflow-y-auto" role="listbox">
              {modelStatus === 'loading' && <div className="space-y-2 p-2">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-10" />)}</div>}
              {modelStatus === 'error' && <div className="p-3 text-sm text-err" dir="auto">{modelError}<button className="btn btn-line mt-2 w-full" onClick={reloadModels}>{t('retry')}</button></div>}
              {modelStatus === 'ready' && list.length === 0 && <div className="p-3 text-sm text-muted">{t('noModels')}</div>}
              {list.map((m) => (
                <div key={m.id} className="relative"><button role="option" aria-selected={m.id === s.model} onClick={() => { set({ model: m.id }); setOpen(false) }}
                  className={`w-full rounded-xl px-3 py-2 text-start transition hover:bg-elev ${m.id === s.model ? 'bg-elev' : ''}`}>
                  <div className="flex items-center justify-between gap-2"><span className="truncate font-mono text-xs" dir="ltr">{m.name}</span>{m.manual ? <span className="shrink-0 text-[.65rem] text-muted">{t('manual')}</span> : <BadgeCheck size={14} className="shrink-0 text-ok" aria-label={t('verified')} />}</div>
                  <div className="mt-0.5 text-[.7rem] text-muted"><span dir="ltr">{m.provider}</span>{m.context ? ` · ${t('ctx')} ${ctxFmt(m.context)}` : ''}</div>
                  {m.description && <div className="mt-1 line-clamp-2 text-[.72rem] text-muted" dir="auto">{m.description}</div>}
                </button>{m.manual && <button type="button" className="btn btn-ghost absolute end-1 bottom-1 !p-1" aria-label={t('removeModel')} title={t('removeModel')} onClick={() => removeModel(m.id)}><X size={12} /></button>}</div>
              ))}
            </div>
            <form className="mt-2 flex gap-1.5 border-t border-line pt-2" onSubmit={(e) => { e.preventDefault(); addModel(mid); setMid(''); setOpen(false) }}>
              <input className="input !py-2 font-mono text-xs" dir="ltr" placeholder={t('addModelId')} value={mid} onChange={(e) => setMid(e.target.value)} aria-label={t('addModelId')} />
              <button className="btn btn-primary !px-3" type="submit" disabled={!mid.trim()} aria-label={t('add')}><Plus size={16} /></button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
