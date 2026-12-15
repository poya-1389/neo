import { useState, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Apple, Check, Chrome, Eye, EyeOff, Github, Loader2, Mail, MessageSquare, Search, ShieldCheck, X } from 'lucide-react'
import { useApp } from '../store'
import { AuthError } from '../lib/auth'
import { Mira } from './Mira'
import { LegalModal } from './LegalModal'
import { AnnBanner } from './Announce'

const today = () => new Date().toISOString().slice(0, 10)

export function AuthScreen({ onClose }: { onClose?: () => void }) {
  const { t, login, register, annsFor, annAck } = useApp()
  const ann = annsFor('login')[0]
  const [tab, setTab] = useState<'in' | 'up'>('in'); const [step, setStep] = useState(1)
  const [f, setF] = useState({ username: '', password: '', confirm: '', name: '', birth: '', accepted: false })
  const [show, setShow] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [legal, setLegal] = useState(false)
  const up = (k: string, v: string | boolean) => { setF((o) => ({ ...o, [k]: v })); setErr('') }
  const msg = (code: string) => { const v = t('err_' + code); return v === 'err_' + code ? t('err_server_error') : v }
  const fail = (e: unknown) => setErr(msg(e instanceof AuthError ? e.code : 'server_error'))
  const uname = f.username.trim().toLowerCase()
  const switchTab = (k: 'in' | 'up') => { setTab(k); setStep(1); setErr('') }

  const submitIn = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return
    setBusy(true); try { await login(uname, f.password) } catch (x) { fail(x) } finally { setBusy(false) }
  }
  const next = (e: FormEvent) => {
    e.preventDefault()
    if (!/^[a-z0-9_.]{3,24}$/.test(uname)) return setErr(msg('invalid_username'))
    if (f.password.length < 8) return setErr(msg('invalid_password'))
    if (f.password !== f.confirm) return setErr(msg('pw_mismatch'))
    if (!f.accepted) return setErr(msg('terms'))
    setErr(''); setStep(2)
  }
  const submitUp = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return
    if (!f.name.trim()) return setErr(msg('invalid_name'))
    if (!f.birth) return setErr(msg('invalid_birth'))
    setBusy(true); try { await register({ username: uname, password: f.password, displayName: f.name.trim(), birthDate: f.birth, accepted: f.accepted }) } catch (x) { fail(x); if (x instanceof AuthError && x.code === 'username_taken') setStep(1) } finally { setBusy(false) }
  }
  const pwField = (k: 'password' | 'confirm', label: string, auto: string) => (
    <label className="block space-y-1.5"><span className="text-sm font-medium">{label}</span>
      <div className="relative"><input className="input !pe-11" type={show ? 'text' : 'password'} value={f[k]} onChange={(e) => up(k, e.target.value)} autoComplete={auto} dir="ltr" maxLength={128} required />
        {k === 'password' && <button type="button" className="btn btn-ghost absolute end-1 top-1/2 -translate-y-1/2 !p-1.5" onClick={() => setShow(!show)} aria-label={show ? t('hidePw') : t('showPw')}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>}</div></label>
  )
  const submitBtn = (label: string) => <button className="btn btn-primary w-full !py-2.5" type="submit" disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />}{label}</button>
  const social: [string, ReactNode][] = [['Google', <Chrome size={16} />], ['GitHub', <Github size={16} />], [t('email'), <Mail size={16} />], ['Apple', <Apple size={16} />]]
  const feats: [ReactNode, string][] = [[<MessageSquare size={18} />, t('authF1')], [<Search size={18} />, t('authF2')], [<ShieldCheck size={18} />, t('authF3')]]

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-bg">
      <div className="orb orb-a" /><div className="orb orb-b" />
      {onClose && <button className="btn btn-line absolute end-4 top-4 z-10 !p-2" onClick={onClose} aria-label={t('close')}><X size={18} /></button>}
      <div className="relative mx-auto grid min-h-full max-w-5xl items-center gap-10 px-4 py-10 lg:grid-cols-2">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5 }} className="hidden flex-col items-start gap-5 lg:flex">
          <Mira name="welcome" size={150} />
          <div><div className="text-4xl font-bold" dir="ltr">𝙽𝚎𝚘 𝙰𝚒</div><div className="mt-1 text-mint">هوش مصنوعی نئو</div></div>
          <p className="max-w-sm text-lg leading-8 text-muted">{t('welcomeSub')}</p>
          <ul className="space-y-3">{feats.map(([i, x], n) => (
            <motion.li key={n} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .25 + n * .12 }} className="flex items-center gap-3 text-sm"><span className="grid h-9 w-9 place-items-center rounded-xl bg-elev text-accent2">{i}</span>{x}</motion.li>))}</ul>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45, delay: .1 }} className="mx-auto w-full max-w-md space-y-3">
          {ann && <AnnBanner a={ann} compact onDismiss={() => annAck(ann.id)} />}
          <div className="surface rounded-3xl p-6 shadow-xl sm:p-8">
          <div className="mb-5 flex flex-col items-center gap-1 lg:hidden"><Mira name="welcome" size={72} /><div className="text-xl font-semibold" dir="ltr">𝙽𝚎𝚘 𝙰𝚒</div></div>
          <div className="relative mb-6 flex rounded-xl bg-elev p-1 text-sm" role="tablist">
            {(['in', 'up'] as const).map((k) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => switchTab(k)} className={`relative z-10 flex-1 rounded-lg py-2 font-medium transition-colors ${tab === k ? 'text-ink' : 'text-muted'}`}>
                {tab === k && <motion.span layoutId="authtab" className="absolute inset-0 -z-10 rounded-lg bg-card shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                {k === 'in' ? t('signIn') : t('signUp')}
              </button>))}
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab + step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .16 }}>
              {tab === 'in' && (
                <form onSubmit={submitIn} className="space-y-4">
                  <h2 className="text-lg font-bold">{t('welcomeBack')}</h2>
                  <label className="block space-y-1.5"><span className="text-sm font-medium">{t('username')}</span><input className="input" value={f.username} onChange={(e) => up('username', e.target.value)} autoComplete="username" dir="ltr" maxLength={24} required /></label>
                  {pwField('password', t('password'), 'current-password')}
                  {err && <div className="rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-sm text-err" role="alert">{err}</div>}
                  {submitBtn(t('signIn'))}
                </form>
              )}
              {tab === 'up' && step === 1 && (
                <form onSubmit={next} className="space-y-4">
                  <div className="flex items-center justify-between"><h2 className="text-lg font-bold">{t('joinNeo')}</h2><span className="text-xs text-muted">1 / 2</span></div>
                  <label className="block space-y-1.5"><span className="text-sm font-medium">{t('username')}</span><input className="input" value={f.username} onChange={(e) => up('username', e.target.value)} autoComplete="username" dir="ltr" maxLength={24} required /><span className="block text-xs text-muted">a–z, 0–9, _ .  (3–24)</span></label>
                  {pwField('password', t('password'), 'new-password')}{pwField('confirm', t('confirmPw'), 'new-password')}
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                    <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${f.accepted ? 'border-accent bg-accent text-white' : 'border-line bg-bg2'}`}>{f.accepted && <Check size={13} />}</span>
                    <input type="checkbox" className="sr-only" checked={f.accepted} onChange={(e) => up('accepted', e.target.checked)} />
                    <span>{t('acceptTerms')} <button type="button" className="text-accent2 underline" onClick={(e) => { e.preventDefault(); setLegal(true) }}>{t('readTerms')}</button></span>
                  </label>
                  {err && <div className="rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-sm text-err" role="alert">{err}</div>}
                  {submitBtn(t('next'))}
                </form>
              )}
              {tab === 'up' && step === 2 && (
                <form onSubmit={submitUp} className="space-y-4">
                  <div className="flex items-center justify-between"><h2 className="text-lg font-bold">{t('aboutYou')}</h2><span className="text-xs text-muted">2 / 2</span></div>
                  <label className="block space-y-1.5"><span className="text-sm font-medium">{t('displayName')}</span><input className="input" value={f.name} onChange={(e) => up('name', e.target.value)} autoComplete="name" maxLength={40} dir="auto" required /></label>
                  <label className="block space-y-1.5"><span className="text-sm font-medium">{t('birthDate')}</span><input className="input" type="date" value={f.birth} min="1900-01-01" max={today()} onChange={(e) => up('birth', e.target.value)} autoComplete="bday" dir="ltr" required /></label>
                  {err && <div className="rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-sm text-err" role="alert">{err}</div>}
                  <div className="flex gap-2"><button type="button" className="btn btn-line" onClick={() => { setStep(1); setErr('') }}>{t('back')}</button><div className="flex-1">{submitBtn(t('signUp'))}</div></div>
                </form>
              )}
            </motion.div>
          </AnimatePresence>
          <div className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />{t('orWith')}<span className="h-px flex-1 bg-line" /></div>
          <div className="grid grid-cols-2 gap-2">{social.map(([n, i]) => (
            <button key={n} type="button" disabled className="btn btn-line !justify-between !py-2 text-xs" title={t('soon')}><span className="flex items-center gap-2">{i}{n}</span><span className="rounded bg-elev px-1.5 py-0.5 text-[.62rem] text-muted">{t('soon')}</span></button>))}</div>
          </div>
        </motion.div>
      </div>
      <LegalModal open={legal} onClose={() => setLegal(false)} />
    </div>
  )
}
