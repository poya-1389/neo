import { useEffect, useState } from 'react'
import Lottie from 'lottie-react'
import { BadgeCheck, Plus, Search, Trash2 } from 'lucide-react'
import { useApp } from '../store'
import { Card, ErrorBox, Field, PageShell } from '../components/ui'
import { ConvRow } from '../components/ConvRow'
import { Logo } from '../components/Logo'
import { ctxFmt } from '../components/ModelSelect'
import { uid } from '../lib/files'

export function HistoryPage() {
  const { convs, t } = useApp(); const [q, setQ] = useState('')
  const list = convs.filter((c) => (c.title + c.msgs.map((m) => m.content).join(' ')).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.updated - a.updated)
  return (
    <PageShell title={t('history')}>
      <div className="relative mb-4"><Search size={16} className="absolute start-3 top-3.5 text-muted" /><input className="input !ps-10" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Card className="!p-2">{list.length === 0 ? <div className="p-6 text-center text-sm text-muted">{t('noConvs')}</div> : list.map((c) => <ConvRow key={c.id} c={c} showDate />)}</Card>
    </PageShell>
  )
}

export function ModelsPage() {
  const { models, modelStatus, modelError, reloadModels, s, set, go, t } = useApp(); const [q, setQ] = useState('')
  const list = models.filter((m) => (m.id + m.provider + (m.description || '')).toLowerCase().includes(q.toLowerCase()))
  return (
    <PageShell title={t('models')}>
      <input className="input mb-4" placeholder={t('searchModels')} value={q} onChange={(e) => setQ(e.target.value)} />
      {modelStatus === 'loading' && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="skeleton h-32" />)}</div>}
      {modelStatus === 'error' && <ErrorBox msg={modelError} onRetry={reloadModels} />}
      {modelStatus === 'ready' && list.length === 0 && <Card className="text-center text-sm text-muted">{t('noModels')}</Card>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((m) => (
          <Card key={m.id} className="flex flex-col !p-4">
            <div className="flex items-start justify-between gap-2"><div className="break-all font-mono text-sm" dir="ltr">{m.name}</div>{m.manual ? <span className="text-xs text-muted">{t('manual')}</span> : <BadgeCheck size={16} className="shrink-0 text-ok" aria-label={t('verified')} />}</div>
            <div className="mt-1 text-xs text-muted" dir="ltr">{m.provider}{m.context ? ` · ${t('ctx')} ${ctxFmt(m.context)} ${t('tokens')}` : ''}</div>
            {m.description && <p className="mt-2 line-clamp-3 text-xs text-muted" dir="auto">{m.description}</p>}
            <button className={`btn mt-auto pt-0 ${m.id === s.model ? 'btn-line' : 'btn-primary'} mt-4`} disabled={m.id === s.model} onClick={() => { set({ model: m.id }); go('chat') }}>{m.id === s.model ? t('current') : t('useModel')}</button>
          </Card>
        ))}
      </div>
    </PageShell>
  )
}

export function PromptsPage() {
  const { prompts, setPrompts, setDraft, go, t } = useApp(); const [title, setTitle] = useState(''); const [text, setText] = useState('')
  return (
    <PageShell title={t('prompts')}>
      <Card className="mb-5 space-y-3">
        <Field label={t('title')}><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} dir="auto" /></Field>
        <Field label={t('text')}><textarea className="input min-h-[6rem]" value={text} onChange={(e) => setText(e.target.value)} dir="auto" /></Field>
        <button className="btn btn-primary" disabled={!title.trim() || !text.trim()} onClick={() => { setPrompts((p) => [{ id: uid(), title: title.trim(), text }, ...p]); setTitle(''); setText('') }}><Plus size={16} />{t('add')}</button>
      </Card>
      {prompts.length === 0 && <p className="text-sm text-muted">{t('noPrompts')}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {prompts.map((p) => (
          <Card key={p.id} className="flex flex-col !p-4">
            <div className="font-semibold" dir="auto">{p.title}</div>
            <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-sm text-muted" dir="auto">{p.text}</p>
            <div className="mt-4 flex gap-2"><button className="btn btn-primary !py-1.5" onClick={() => { setDraft(p.text); go('chat') }}>{t('use')}</button>
              <button className="btn btn-ghost !p-2" aria-label={t('delete')} onClick={() => setPrompts((a) => a.filter((x) => x.id !== p.id))}><Trash2 size={16} /></button></div>
          </Card>
        ))}
      </div>
    </PageShell>
  )
}

export function AboutPage() {
  const { t } = useApp(); const [anims, setAnims] = useState<object[]>([])
  useEffect(() => {
    Promise.all([1, 2, 3, 4, 5, 6].map((n) => fetch(`/lottie/00${n}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null))).then((a) => setAnims(a.filter(Boolean)))
  }, [])
  return (
    <PageShell title={t('about')}>
      <Card className="flex flex-col items-center gap-4 py-10 text-center">
        <Logo size={96} animated /><div className="text-xl font-semibold" dir="ltr">𝙽𝚎𝚘 𝙰𝚒 <span className="text-mint text-base">· هوش‌مصنوعی نئو</span></div>
        <p className="max-w-xl text-sm leading-7 text-muted">{t('aboutText')}</p>
        <div className="font-mono text-xs text-muted">v1.0.0 · React · TypeScript · Tailwind · Framer Motion · Vercel</div>
        {anims.length > 0 && <div className="mt-2 flex flex-wrap justify-center gap-3">{anims.map((a, i) => <div key={i} className="h-16 w-16 rounded-xl bg-elev p-1"><Lottie animationData={a} loop /></div>)}</div>}
      </Card>
    </PageShell>
  )
}
