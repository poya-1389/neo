import { useState, type ReactNode } from 'react'
import { BookText, Bot, Cpu, FileText, Globe, KeyRound, Palette, Settings2, ShieldCheck, UserCog } from 'lucide-react'
import { useApp, DEFAULTS } from '../store'
import { buildSystem } from '../lib/api'
import { Card, ErrorBox, Field, PageShell } from '../components/ui'
import { ModelSelect } from '../components/ModelSelect'
import type { Theme } from '../types'

const ACCENTS = ['#10B981', '#34D399', '#6366F1', '#06B6D4', '#F59E0B', '#EC4899']

export function RoleEditor() {
  const { s, set, t } = useApp()
  const f = (k: 'aiName' | 'role' | 'personality' | 'behavior' | 'special' | 'systemPrompt', label: string, ph: string, rows = 3) => (
    <Field label={label}>{k === 'aiName' ? <input className="input" value={s[k]} onChange={(e) => set({ [k]: e.target.value })} dir="auto" />
      : <textarea className="input" rows={rows} placeholder={ph} value={s[k]} onChange={(e) => set({ [k]: e.target.value })} dir="auto" />}</Field>
  )
  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        {f('aiName', t('aiName'), '')}{f('role', t('roleLabel'), t('rolePH'))}{f('personality', t('persLabel'), t('persPH'))}
        {f('behavior', t('behLabel'), t('behPH'))}{f('special', t('specLabel'), t('specPH'))}
        <button className="btn btn-line" onClick={() => set({ aiName: DEFAULTS.aiName, role: DEFAULTS.role, personality: DEFAULTS.personality, behavior: DEFAULTS.behavior, special: DEFAULTS.special })}>{t('reset')}</button>
      </Card>
      <Card><div className="mb-2 text-sm font-semibold">{t('preview')}</div><pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-bg2 p-3 font-mono text-xs text-muted" dir="auto">{buildSystem(s)}</pre></Card>
    </div>
  )
}

export default function Settings() {
  const { s, set, t, modelStatus, modelError, reloadModels, models, setConvs, setActiveId, resetSettings } = useApp()
  const [tab, setTab] = useState('general'); const [access, setAccess] = useState(localStorage.getItem('neo.access') || ''); const [ok, setOk] = useState(false)
  const tabs: [string, string, ReactNode][] = [
    ['general', 'general', <Settings2 size={16} />], ['appearance', 'appearance', <Palette size={16} />], ['language', 'language', <Globe size={16} />],
    ['models', 'aiModels', <Cpu size={16} />], ['api', 'apiConfig', <KeyRound size={16} />], ['system', 'sysPrompt', <BookText size={16} />],
    ['role', 'role', <UserCog size={16} />], ['agent', 'agentSettings', <Bot size={16} />], ['files', 'fileSettings', <FileText size={16} />], ['privacy', 'privacy', <ShieldCheck size={16} />]
  ]
  const themes: [Theme, string][] = [['dark-emerald', 'darkEm'], ['light-emerald', 'lightEm'], ['midnight-indigo', 'midInd']]
  const num = (v: string, d: number) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : d)
  return (
    <PageShell title={t('settings')} desc={t('saved')}>
      <div className="mb-5 flex gap-1 overflow-x-auto pb-1" role="tablist">
        {tabs.map(([id, k, ic]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`btn shrink-0 !py-2 ${tab === id ? 'btn-primary' : 'btn-line'}`}>{ic}{t(k)}</button>)}
      </div>
      {tab === 'role' ? <RoleEditor /> : (
        <Card className="max-w-2xl space-y-5">
          {tab === 'general' && <>
            <Field label={t('userName')}><input className="input" value={s.userName} onChange={(e) => set({ userName: e.target.value })} dir="auto" /></Field>
            <Field label={t('aiName')}><input className="input" value={s.aiName} onChange={(e) => set({ aiName: e.target.value })} dir="auto" /></Field>
          </>}
          {tab === 'appearance' && <>
            <Field label={t('theme')}><div className="grid gap-2 sm:grid-cols-3">{themes.map(([id, k]) => <button key={id} className={`btn ${s.theme === id ? 'btn-primary' : 'btn-line'}`} onClick={() => set({ theme: id })}>{t(k)}</button>)}</div></Field>
            <Field label={t('accent')}>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENTS.map((c) => <button key={c} aria-label={c} onClick={() => set({ accent: c })} className="h-8 w-8 rounded-full border-2 transition hover:scale-110" style={{ background: c, borderColor: s.accent.toLowerCase() === c.toLowerCase() ? 'rgb(var(--text))' : 'transparent' }} />)}
                <input type="color" value={s.accent} onChange={(e) => set({ accent: e.target.value })} className="h-8 w-10 cursor-pointer rounded bg-transparent" aria-label={t('accent')} />
              </div>
            </Field>
          </>}
          {tab === 'language' && <Field label={t('uiLang')}><div className="grid grid-cols-2 gap-2"><button className={`btn ${s.lang === 'fa' ? 'btn-primary' : 'btn-line'}`} onClick={() => set({ lang: 'fa' })}>فارسی</button><button className={`btn ${s.lang === 'en' ? 'btn-primary' : 'btn-line'}`} onClick={() => set({ lang: 'en' })}>English</button></div></Field>}
          {tab === 'models' && <>
            <Field label={t('defModel')}><div><ModelSelect /></div></Field>
            <Field label={`${t('temp')}: ${s.temperature}`}><input type="range" min={0} max={2} step={0.1} value={s.temperature} onChange={(e) => set({ temperature: num(e.target.value, 0.7) })} className="w-full accent-[rgb(var(--accent))]" /></Field>
            <Field label={t('maxTok')}><input className="input" type="number" min={64} max={64000} value={s.maxTokens} onChange={(e) => set({ maxTokens: Math.min(64000, Math.max(64, Math.round(num(e.target.value, 2048)))) })} dir="ltr" /></Field>
          </>}
          {tab === 'api' && <>
            <p className="rounded-xl bg-elev p-3 text-sm leading-7 text-muted">{t('apiNote')}</p>
            <div className="flex items-center justify-between rounded-xl border border-line p-3 text-sm"><span>{t('apiStatus')}</span>
              {modelStatus === 'loading' ? <span className="text-muted">{t('loading')}</span> : modelStatus === 'ready' ? <span className="text-ok">{t('connected')} · {models.length}</span> : <span className="text-err">{t('notConnected')}</span>}</div>
            {modelStatus === 'error' && <ErrorBox msg={modelError} onRetry={reloadModels} />}
            <Field label={t('accessCode')}><div className="flex gap-2"><input className="input" type="password" value={access} onChange={(e) => { setAccess(e.target.value); setOk(false) }} dir="ltr" autoComplete="off" />
              <button className="btn btn-primary" onClick={() => { localStorage.setItem('neo.access', access); setOk(true); reloadModels() }}>{ok ? '✓' : t('save')}</button></div></Field>
          </>}
          {tab === 'system' && <Field label={t('sysLabel')}><textarea className="input" rows={8} value={s.systemPrompt} onChange={(e) => set({ systemPrompt: e.target.value })} dir="auto" /></Field>}
          {tab === 'agent' && <>
            <Field label={t('agentName')}><input className="input" value={s.agentName} onChange={(e) => set({ agentName: e.target.value })} dir="auto" /></Field>
            <Field label={t('agentRole')}><textarea className="input" rows={3} value={s.agentRole} onChange={(e) => set({ agentRole: e.target.value })} dir="auto" /></Field>
            <Field label={t('agentInstr')}><textarea className="input" rows={4} value={s.agentInstructions} onChange={(e) => set({ agentInstructions: e.target.value })} dir="auto" /></Field>
            <Field label={`${t('agentSteps')}: ${s.agentMaxSteps}`}><input type="range" min={2} max={10} value={s.agentMaxSteps} onChange={(e) => set({ agentMaxSteps: num(e.target.value, 5) })} className="w-full accent-[rgb(var(--accent))]" /></Field>
          </>}
          {tab === 'files' && <>
            <p className="text-sm leading-7 text-muted">{t('fileNote')}</p>
            <Field label={t('maxFileMB')}><input className="input" type="number" min={1} max={25} value={s.maxFileMB} onChange={(e) => set({ maxFileMB: Math.min(25, Math.max(1, num(e.target.value, 10))) })} dir="ltr" /></Field>
            <Field label={t('maxChars')}><input className="input" type="number" min={1000} max={300000} step={1000} value={s.maxFileChars} onChange={(e) => set({ maxFileChars: Math.min(300000, Math.max(1000, num(e.target.value, 60000))) })} dir="ltr" /></Field>
          </>}
          {tab === 'privacy' && <>
            <p className="text-sm leading-7 text-muted">{t('privNote')}</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-line !text-err" onClick={() => { if (confirm(t('delAll') + '?')) { setConvs([]); setActiveId(null) } }}>{t('delAll')}</button>
              <button className="btn btn-line" onClick={() => { if (confirm(t('resetAll') + '?')) resetSettings() }}>{t('resetAll')}</button>
            </div>
          </>}
        </Card>
      )}
    </PageShell>
  )
}
