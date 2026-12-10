import { useCallback, useRef, useState } from 'react'
import { Check, ChevronsUpDown, LogOut, Plus, Settings as Cog } from 'lucide-react'
import { useApp } from '../store'
import { Popover } from './Popover'

export function ProfileMenu({ collapsed }: { collapsed: boolean }) {
  const { s, t, auth, go, logout, switchTo, setAdding } = useApp()
  const [open, setOpen] = useState(false); const btn = useRef<HTMLButtonElement>(null); const close = useCallback(() => setOpen(false), [])
  const name = auth.user?.displayName || s.userName || t('you')
  const row = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm hover:bg-elev'
  const avatar = (n: string) => <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigod font-semibold text-mint">{(n || 'N')[0].toUpperCase()}</span>
  return (
    <>
      <button ref={btn} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" className={`flex w-full items-center gap-3 rounded-xl bg-elev/60 p-2 text-start transition hover:bg-elev ${collapsed ? 'justify-center' : ''}`}>
        {avatar(name)}
        {!collapsed && <><div className="min-w-0 flex-1 text-sm"><div className="truncate font-medium" dir="auto">{name}</div>{auth.user && <div className="truncate text-xs text-muted" dir="ltr">@{auth.user.username}</div>}</div><ChevronsUpDown size={15} className="shrink-0 text-muted" /></>}
      </button>
      <Popover open={open} onClose={close} anchor={btn} width={270}>
        {auth.status === 'in' && (
          <>
            <div className="min-h-0 overflow-y-auto">{auth.accounts.map((a) => (
              <button key={a.id} className={row} onClick={() => { close(); if (a.id !== auth.user?.id) switchTo(a.id) }}>
                {avatar(a.displayName)}<span className="min-w-0 flex-1"><span className="block truncate" dir="auto">{a.displayName}</span><span className="block truncate text-xs text-muted" dir="ltr">@{a.username}</span></span>
                {a.id === auth.user?.id && <Check size={15} className="shrink-0 text-accent2" />}</button>))}</div>
            {auth.accounts.length < 3 && <button className={row} onClick={() => { close(); setAdding(true) }}><Plus size={16} />{t('addAccount')}</button>}
            <div className="my-1 border-t border-line" />
          </>
        )}
        <button className={row} onClick={() => { close(); go('settings') }}><Cog size={16} />{t('settings')}</button>
        {auth.status === 'in' && <button className={`${row} text-err`} onClick={() => { close(); logout() }}><LogOut size={16} />{t('signOut')}</button>}
      </Popover>
    </>
  )
}
