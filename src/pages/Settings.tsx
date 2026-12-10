import { useState, type ReactNode } from 'react'
import { Check, Globe, LogOut, Moon, Palette, Plus, ShieldCheck, Sun, UserCog, UserRound } from 'lucide-react'
import { useApp } from '../store'
import { AuthError } from '../lib/auth'
import { Card, Field, PageShell } from '../components/ui'

function useDo() {
  const { t } = useApp(); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg(null)
    try { await fn(); setMsg({ ok: true, text: t('savedOk') }) } catch (e) {
      const code = e instanceof AuthError ? e.code : 'server_error'; const v = t('err_' + code)
      setMsg({ ok: false, text: v === 'err_' + code ? t('err_server_error') : v })
    } finally { setBusy(false) }
  }
  const note = msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`} role={msg.ok ? 'status' : 'alert'}>{msg.text}</span>
  return { busy, run, note, clear: () => setMsg(null) }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <div className="space-y-3 border-b border-line pb-5 last:border-0 last:pb-0"><h3 className="text-sm font-semibold text-accent2">{title}</h3>{children}</div>
}

function AccountPanel() {
  const { auth, t, updateProfile, changePassword, deleteAccount, logout, switchTo, setAdding } = useApp()
  const u = auth.user!; const [username, setUsername] = useState(u.username)
  const [pw, setPw] = useState({ cur: '', next: '', again: '' }); const [delPw, setDelPw] = useState(''); const [confirmDel, setConfirmDel] = useState(false)
  const a = useDo(); const b = useDo(); const c = useDo()
  return (
    <div className="space-y-5">
      <Section title={t('username')}>
        <div className="flex gap-2"><input className="input" dir="ltr" value={username} maxLength={24} onChange={(e) => { setUsername(e.target.value); a.clear() }} />
          <button className="btn btn-primary" disabled={a.busy || username.trim().toLowerCase() === u.username} onClick={() => a.run(() => updateProfile({ username: username.trim().toLowerCase() }))}>{t('save')}</button></div>{a.note}
      </Section>
      <Section title={t('changePassword')}>
        <Field label={t('currentPw')}><input className="input" type="password" dir="ltr" autoComplete="current-password" value={pw.cur} onChange={(e) => setPw({ ...pw, cur: e.target.value })} /></Field>
        <Field label={t('newPw')}><input className="input" type="password" dir="ltr" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
        <Field label={t('confirmPw')}><input className="input" type="password" dir="ltr" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} /></Field>
        <div className="flex items-center gap-3"><button className="btn btn-primary" disabled={b.busy || !pw.cur || pw.next.length < 8 || pw.next !== pw.again}
          onClick={() => b.run(async () => { await changePassword(pw.cur, pw.next); setPw({ cur: '', next: '', again: '' }) })}>{t('save')}</button>{b.note}</div>
      </Section>
      <Section title={t('accounts')}>
        <div className="space-y-1">{auth.accounts.map((x) => (
          <button key={x.id} className="flex w-full items-center gap-3 rounded-xl border border-line px-3 py-2 text-start text-sm transition hover:border-accent/60" onClick={() => x.id !== u.id && switchTo(x.id)}>
            <span className="min-w-0 flex-1"><span className="block truncate" dir="auto">{x.displayName}</span><span className="block truncate text-xs text-muted" dir="ltr">@{x.username}</span></span>{x.id === u.id && <Check size={16} className="text-accent2" />}</button>))}</div>
        <div className="flex flex-wrap gap-2">
          {auth.accounts.length < 3 && <button className="btn btn-line" onClick={() => setAdding(true)}><Plus size={16} />{t('addAccount')}</button>}
          <button className="btn btn-line" onClick={() => logout()}><LogOut size={16} />{t('signOut')}</button></div>
      </Section>
      <Section title={t('deleteAccount')}>
        <p className="text-sm text-muted">{t('deleteWarn')}</p>
        {confirmDel && <Field label={t('enterPw')}><input className="input" type="password" dir="ltr" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoComplete="current-password" /></Field>}
        <div className="flex items-center gap-3">
          <button className="btn btn-line !border-err/50 !text-err" disabled={c.busy || (confirmDel && !delPw)} onClick={() => { if (!confirmDel) return setConfirmDel(true); c.run(() => deleteAccount(delPw)) }}>{confirmDel ? t('confirmDel') : t('deleteAccount')}</button>{c.note}</div>
      </Section>
    </div>
  )
}

export default function Settings() {
  const { s, set, t, auth, updateProfile, setConvs, setActiveId, resetSettings } = useApp()
  const signed = auth.status === 'in'
  const [tab, setTab] = useState('appearance'); const [conf, setConf] = useState(''); const [name, setName] = useState(signed ? auth.user!.displayName : s.userName)
  const p = useDo()
  const tabs: [string, string, ReactNode][] = [['appearance', 'appearance', <Palette size={16} />], ['language', 'language', <Globe size={16} />], ['personal', 'personalization', <UserRound size={16} />], ...(signed ? [['account', 'account', <UserCog size={16} />] as [string, string, ReactNode]] : []), ['privacy', 'privData', <ShieldCheck size={16} />]]
  const dark = !String(s.theme).startsWith('light')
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
        {tab === 'personal' && (
          <Field label={t('displayName')}>
            <div className="flex gap-2"><input className="input" value={name} maxLength={40} onChange={(e) => { setName(e.target.value); p.clear(); if (!signed) set({ userName: e.target.value }) }} dir="auto" />
              {signed && <button className="btn btn-primary" disabled={p.busy || !name.trim() || name.trim() === auth.user!.displayName} onClick={() => p.run(() => updateProfile({ displayName: name.trim() }))}>{t('save')}</button>}</div>{p.note}
          </Field>
        )}
        {tab === 'account' && signed && <AccountPanel />}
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
