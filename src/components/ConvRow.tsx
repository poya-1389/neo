import { useState } from 'react'
import { Check, Pencil, Pin, PinOff, Trash2, X } from 'lucide-react'
import type { Conv } from '../types'
import { useApp } from '../store'

export function ConvRow({ c, showDate }: { c: Conv; showDate?: boolean }) {
  const { activeId, setActiveId, setConvs, go, t, lang } = useApp()
  const [rn, setRn] = useState(false); const [val, setVal] = useState(c.title); const [conf, setConf] = useState(false)
  const active = activeId === c.id
  const upd = (p: Partial<Conv>) => setConvs((a) => a.map((x) => (x.id === c.id ? { ...x, ...p } : x)))
  const save = () => { if (val.trim()) upd({ title: val.trim() }); setRn(false) }
  if (rn) return (
    <div className="flex items-center gap-1 px-1 py-1">
      <input className="input !py-1.5" value={val} autoFocus onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setRn(false) }} dir="auto" />
      <button className="btn btn-ghost !p-1.5" aria-label={t('save')} onClick={save}><Check size={15} /></button>
      <button className="btn btn-ghost !p-1.5" aria-label={t('cancel')} onClick={() => setRn(false)}><X size={15} /></button>
    </div>
  )
  return (
    <div className={`group flex items-center rounded-xl pe-1 transition ${active ? 'bg-elev' : 'hover:bg-elev/60'}`}>
      <button className="min-w-0 flex-1 truncate px-3 py-2 text-start text-sm" onClick={() => { setActiveId(c.id); go('chat') }} dir="auto">
        {c.pinned && <Pin size={11} className="me-1 inline text-accent2" />}{c.title}
        {showDate && <span className="ms-2 text-xs text-muted">{new Date(c.updated).toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-US')} · {c.msgs.length} {t('messages')}</span>}
      </button>
      <div className="flex shrink-0 opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
        <button className="btn btn-ghost !p-1.5" title={c.pinned ? t('unpin') : t('pin')} aria-label={c.pinned ? t('unpin') : t('pin')} onClick={() => upd({ pinned: !c.pinned })}>{c.pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
        <button className="btn btn-ghost !p-1.5" title={t('rename')} aria-label={t('rename')} onClick={() => { setVal(c.title); setRn(true) }}><Pencil size={14} /></button>
        <button className={`btn btn-ghost !p-1.5 ${conf ? '!text-err' : ''}`} title={conf ? t('confirmDel') : t('delete')} aria-label={t('delete')} onBlur={() => setConf(false)}
          onClick={() => { if (!conf) return setConf(true); setConvs((a) => a.filter((x) => x.id !== c.id)); if (active) setActiveId(null) }}><Trash2 size={14} /></button>
      </div>
    </div>
  )
}
