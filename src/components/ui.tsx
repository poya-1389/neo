import { useState, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import { useApp } from '../store'

export function useCopy() {
  const [ok, setOk] = useState(false)
  return [ok, (txt: string) => { navigator.clipboard?.writeText(txt).then(() => { setOk(true); setTimeout(() => setOk(false), 1500) }).catch(() => {}) }] as const
}
export function CopyBtn({ text, className = '' }: { text: string; className?: string }) {
  const { t } = useApp(); const [ok, copy] = useCopy()
  return (
    <button className={`btn btn-ghost !p-1.5 ${className}`} title={ok ? t('copied') : t('copy')} aria-label={t('copy')} onClick={() => copy(text)}>
      {ok ? <Check size={15} className="text-ok" /> : <Copy size={15} />}
    </button>
  )
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  )
}
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`glass rounded-2xl p-5 ${className}`}>{children}</div>
}
export function PageShell({ title, desc, actions, children }: { title: string; desc?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-2xl font-bold">{title}</h1>{desc && <p className="mt-1 text-sm text-muted">{desc}</p>}</div>
          {actions}
        </div>
        {children}
      </div>
    </div>
  )
}
export function ErrorBox({ msg, onRetry }: { msg: string; onRetry?: () => void }) {
  const { t } = useApp()
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err" role="alert">
      <span className="break-words" dir="auto">{msg}</span>
      {onRetry && <button className="btn btn-line !py-1 text-ink" onClick={onRetry}>{t('retry')}</button>}
    </div>
  )
}
export const timeFmt = (ts: number, lang: string) => new Date(ts).toLocaleTimeString(lang === 'fa' ? 'fa-IR' : 'en-US', { hour: '2-digit', minute: '2-digit' })
export const dateFmt = (ts: number, lang: string) => new Date(ts).toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-US', { month: 'short', day: 'numeric' })
