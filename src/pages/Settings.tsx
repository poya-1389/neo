import { useState, type ReactNode } from 'react'
import { Globe, Moon, Palette, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { useApp } from '../store'
import { Card, Field, PageShell } from '../components/ui'

export default function Settings() {
  const { s, set, t, setConvs, setActiveId, resetSettings } = useApp()
  const [tab, setTab] = useState('appearance'); const [conf, setConf] = useState('')
  const tabs: [string, string, ReactNode][] = [['appearance', 'appearance', <Palette size={16} />], ['language', 'language', <Globe size={16} />], ['personal', 'personalization', <UserRound size={16} />], ['privacy', 'privData', <ShieldCheck size={16} />]]
  const dark = s.theme !== 'light' && !String(s.theme).startsWith('light')
  const opt = (on: boolean) => `btn !justify-start !py-3 ${on ? 'btn-primary' : 'btn-line'}`
  return (
    <PageShell title={t('settings')}>
      <div className="mb-5 flex gap-1 overflow-x-auto pb-1" role="tablist">
        {tabs.map(([id, k, ic]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`btn shrink-0 !py-2 ${tab === id ? 'btn-primary' : 'btn-line'}`}>{ic}{t(k)}</button>)}
      </div>
      <Card className="max-w-xl space-y-5">
        {tab === 'appearance' && <Field label={t('theme')}><div className="grid grid-cols-2 gap-2">
          <button className={opt(dark)} onClick={() => set({ theme: 'dark' })} aria-pressed={dark}><Moon size={16} />{t('dark')}</button>
          <button className={opt(!dark)} onClick={() => set({ theme: 'light' })} aria-pressed={!dark}><Sun size={16} />{t('light')}</button></div></Field>}
        {tab === 'language' && <Field label={t('language')}><div className="grid grid-cols-2 gap-2">
          <button className={opt(s.lang === 'fa')} onClick={() => set({ lang: 'fa' })} aria-pressed={s.lang === 'fa'}>فارسی</button>
          <button className={opt(s.lang === 'en')} onClick={() => set({ lang: 'en' })} aria-pressed={s.lang === 'en'}>English</button></div></Field>}
        {tab === 'personal' && <Field label={t('displayName')}><input className="input" value={s.userName} maxLength={40} onChange={(e) => set({ userName: e.target.value })} dir="auto" /></Field>}
        {tab === 'privacy' && <>
          <p className="text-sm text-muted">{t('privDesc')}</p>
          <div className="flex flex-wrap gap-2">
            <button className={`btn btn-line ${conf === 'del' ? '!border-err !text-err' : ''}`} onBlur={() => setConf('')} onClick={() => { if (conf !== 'del') return setConf('del'); setConvs([]); setActiveId(null); setConf('') }}>{conf === 'del' ? t('confirmDel') : t('delAll')}</button>
            <button className={`btn btn-line ${conf === 'rst' ? '!border-err !text-err' : ''}`} onBlur={() => setConf('')} onClick={() => { if (conf !== 'rst') return setConf('rst'); resetSettings(); setConf('') }}>{conf === 'rst' ? t('confirmDel') : t('resetAll')}</button>
          </div>
        </>}
      </Card>
    </PageShell>
  )
}
