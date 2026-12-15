// Neo Admin panel — route /admin. Password (ADMIN_PASSWORD) or an admin-role account.
// Mobile-first: tabs scroll horizontally, cards stack, editor drawers open from the bottom on phones.
import { useCallback, useEffect, useState } from 'react'
import { Activity, BarChart3, ExternalLink, FileClock, KeyRound, LogOut, Megaphone, RefreshCw, ScrollText, Settings2, Users } from 'lucide-react'
import { useApp } from '../store'
import { Mira } from '../components/Mira'
import { PageShell } from '../components/ui'
import { BarChart, Btn, Input, LANGS, admGet, admPost, num, useAdminLang, type Snapshot } from './admin/ui'
import { ModelsPanel } from './admin/ModelsPanel'
import { AnnouncementsPanel, PromptPanel, SettingsPanel, UsersPanel } from './admin/OtherPanels'

type Tab = 'dash' | 'models' | 'ann' | 'prompt' | 'users' | 'settings' | 'audit'
interface Stats { requests14: number; charsOut: number; activeUsers7: number; users: number; conversations: number; messages: number; avgMs: number; days: { d: string; requests: number; chars: number }[]; topModels: { model: string; requests: number; chars: number }[] }

export default function Admin() {
  const [lang, setLang] = useAdminLang()
  const L = LANGS[lang]
  const g = (k: string, n?: Record<string, string | number>) => { let v = L[k] || k; if (n) for (const [a, b] of Object.entries(n)) v = v.replace(`{${a}}`, String(b)); return v }
  const [phase, setPhase] = useState<'check' | 'login' | 'ready' | 'nodb'>('check')
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [audit, setAudit] = useState<any[]>([])
  const [tab, setTab] = useState<Tab>('dash')
  const [busy, setBusy] = useState(false)
  const [loginErr, setLoginErr] = useState('')
  const [needUser, setNeedUser] = useState(false)

  const loadAll = useCallback(async () => {
    try {
      const j = await admGet('all')
      setSnap({ providers: j.providers || [], models: j.models || [], announcements: j.announcements || [], site: j.site || {}, prompt: j.prompt || '', env: j.env || {}, actorId: j.actorId })
      setPhase('ready')
      admGet('stats').then((r) => setStats(r.stats)).catch(() => {})
      admGet('audit').then((r) => setAudit(r.audit || [])).catch(() => {})
    } catch (e) {
      const code = (e as Error).message
      if (code === 'not_configured') setPhase('nodb')
      else setPhase('login')
    }
  }, [])
  useEffect(() => { loadAll() }, [loadAll])

  const login = async (payload: object) => {
    setBusy(true); setLoginErr('')
    try { await admPost(payload); await loadAll() }
    catch (e) {
      const code = (e as Error).message
      if (code === 'no_password_set') { setNeedUser(true); setLoginErr(g('loginNoEnv')) }
      else setLoginErr(g('loginFail'))
    } finally { setBusy(false) }
  }
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const username = String(f.get('username') || '').trim()
    const password = String(f.get('password') || '')
    if (username) login({ action: 'login_user', username, password })
    else login({ action: 'login', password })
  }
  const logout = async () => { await admPost({ action: 'logout' }).catch(() => {}); setSnap(null); setPhase('login') }

  if (phase === 'check') return <div className="grid h-full place-items-center"><Mira name="network" size={90} /></div>

  if (phase === 'nodb') return (
    <div className="grid h-full place-items-center p-6 text-center"><div className="glass max-w-md space-y-3 rounded-3xl p-8"><Mira name="welcome" size={80} /><p className="text-sm leading-7 text-muted" dir="auto">{g('needDb')}</p></div></div>
  )

  if (phase === 'login') return (
    <div className="grid min-h-dvh place-items-center bg-bg p-4">
      <div className="orb orb-a" /><div className="orb orb-b" />
      <div className="glass relative z-10 w-full max-w-sm space-y-4 rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col items-center gap-2"><Mira name="welcome" size={72} /><h1 className="text-lg font-bold">{g('title')}</h1></div>
        {needUser && <p className="rounded-xl bg-bg2 p-3 text-xs leading-6 text-muted" dir="auto">{g('loginNoEnv')}</p>}
        <form className="space-y-3" onSubmit={submit}>
          <Input name="username" dir="ltr" placeholder={g('loginUser')} required={needUser} className={needUser ? '' : 'hidden'} autoComplete="off" />
          <Input name="password" type="password" dir="ltr" placeholder={g('loginPass')} required autoComplete="current-password" />
          <Btn kind="primary" className="w-full" disabled={busy}>{busy ? '…' : g('loginBtn')}</Btn>
        </form>
        {loginErr && <p className="text-sm text-err" dir="auto">{loginErr}</p>}
        <button className="mx-auto block text-xs text-muted underline" onClick={() => { window.history.replaceState({}, '', '/'); window.location.reload() }}>{g('openApp')}</button>
      </div>
    </div>
  )

  const TABS: [Tab, string, React.ReactNode][] = [
    ['dash', 'tabDash', <BarChart3 size={16} />], ['models', 'tabModels', <KeyRound size={16} />], ['ann', 'tabAnn', <Megaphone size={16} />],
    ['prompt', 'tabPrompt', <ScrollText size={16} />], ['users', 'tabUsers', <Users size={16} />], ['settings', 'tabSettings', <Settings2 size={16} />], ['audit', 'tabAudit', <FileClock size={16} />]
  ]

  return (
    <PageShell title={g('title')} actions={
      <div className="flex items-center gap-2">
        <Btn onClick={() => setLang(lang === 'fa' ? 'en' : 'fa')}>{g('langToggle')}</Btn>
        <a className="btn btn-line !py-2" href="/" title={g('openApp')}><ExternalLink size={15} /></a>
        <Btn onClick={logout}><LogOut size={15} />{g('logout')}</Btn>
      </div>}>
      <nav className="mb-5 flex gap-1 overflow-x-auto pb-1" role="tablist">
        {TABS.map(([id, k, ic]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`btn shrink-0 !py-2 ${tab === id ? 'btn-primary' : 'btn-line'}`}>{ic}{g(k)}</button>)}
      </nav>

      {tab === 'dash' && <Dash stats={stats} g={g} lang={lang} />}
      {tab === 'models' && snap && <ModelsPanel snap={snap} reload={loadAll} lang={lang} L={L} />}
      {tab === 'ann' && snap && <AnnouncementsPanel snap={snap} lang={lang} L={L} />}
      {tab === 'prompt' && snap && <PromptPanel snap={snap} lang={lang} L={L} />}
      {tab === 'users' && <UsersPanel lang={lang} L={L} />}
      {tab === 'settings' && snap && <SettingsPanel snap={snap} lang={lang} L={L} />}
      {tab === 'audit' && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-accent2">{g('auditTitle')}</h3>
          {audit.length === 0 && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">{g('auditNone')}</p>}
          <ul className="glass divide-y divide-line rounded-2xl">
            {audit.map((a, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 text-sm">
                <Activity size={14} className="shrink-0 text-muted" />
                <span className="font-mono text-xs" dir="ltr">{a.action}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted" dir="ltr">{a.target || ''}</span>
                <span className="text-[.7rem] text-muted" dir="ltr">{new Date(a.created_at).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB')}</span>
              </li>))}
          </ul>
        </div>)}
    </PageShell>
  )
}

function Dash({ stats, g, lang }: { stats: Stats | null; g: (k: string, n?: Record<string, string | number>) => string; lang: 'fa' | 'en' }) {
  const cards: [string, number][] = stats ? [
    [g('req14'), stats.requests14], [g('users'), stats.users], [g('convs'), stats.conversations], [g('msgs'), stats.messages], [g('active7'), stats.activeUsers7]
  ] : []
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([k, v]) => (
          <div key={k} className="glass rounded-2xl p-4">
            <div className="text-xs text-muted">{k}</div>
            <div className="mt-1 text-2xl font-bold tabular-nums" dir="ltr">{num(v)}</div>
          </div>))}
        {!stats && <div className="col-span-full flex items-center justify-center gap-2 p-8 text-sm text-muted"><RefreshCw size={16} className="animate-spin" />…</div>}
      </div>
      {stats && (
        <div className="glass rounded-2xl p-4 sm:p-5">
          <h3 className="mb-4 text-sm font-bold text-accent2">{g('reqByDay')}</h3>
          <div className="pb-6"><BarChart data={stats.days} /></div>
        </div>)}
      {stats && (
        <div className="glass rounded-2xl p-4 sm:p-5">
          <h3 className="mb-3 text-sm font-bold text-accent2">{g('topModels')}</h3>
          {stats.topModels.length === 0 ? <p className="text-sm text-muted">{g('noData')}</p> : (
            <ul className="divide-y divide-line">
              {stats.topModels.map((m) => (
                <li key={m.model} className="flex items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs" dir="ltr">{m.model}</span>
                  <span className="shrink-0 tabular-nums text-xs text-muted" dir="ltr">{num(m.requests)} · {num(m.chars)}ch</span>
                </li>))}
            </ul>)}
          <p className="mt-3 text-[.7rem] text-muted">{lang === 'fa' ? `میانگین پاسخ‌دهی: ${Math.round(stats.avgMs / 1000)}s · کاراکتر خروجی ۱۴ روز: ${num(stats.charsOut)}` : `avg response ${Math.round(stats.avgMs / 1000)}s · 14-day output ${num(stats.charsOut)} chars`}</p>
        </div>)}
    </div>
  )
}
