import { AnimatePresence, motion } from 'framer-motion'
import { Bot, Compass, History, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings as Cog, Sparkles, BookMarked, Info, X, UserCog } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useApp } from '../store'
import type { Page } from '../types'
import { Brand, Logo } from './Logo'
import { ConvRow } from './ConvRow'

function Nav({ icon, label, page, collapsed }: { icon: ReactNode; label: string; page: Page; collapsed: boolean }) {
  const { page: cur, go } = useApp()
  return (
    <button onClick={() => go(page)} title={label} aria-current={cur === page} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${cur === page ? 'bg-elev text-ink shadow-[inset_0_0_0_1px_rgb(var(--accent)/.35)]' : 'text-muted hover:bg-elev/60 hover:text-ink'} ${collapsed ? 'justify-center' : ''}`}>
      {icon}{!collapsed && <span className="truncate">{label}</span>}
    </button>
  )
}

function Body({ collapsed }: { collapsed: boolean }) {
  const { t, convs, newChat, s, sidebarCollapsed, setSidebarCollapsed, setDrawer } = useApp()
  const [q, setQ] = useState('')
  const list = convs.filter((c) => c.title.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.updated - a.updated)
  const pinned = list.filter((c) => c.pinned); const recent = list.filter((c) => !c.pinned)
  const ic = 18
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className={`flex items-center ${collapsed ? 'flex-col gap-3' : 'justify-between'}`}>
        {collapsed ? <Logo size={34} /> : <Brand />}
        <button className="btn btn-ghost !p-1.5 hidden md:inline-flex" aria-label={collapsed ? t('expand') : t('collapse')} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
          {collapsed ? <PanelLeftOpen size={18} className="rtl:-scale-x-100" /> : <PanelLeftClose size={18} className="rtl:-scale-x-100" />}
        </button>
        <button className="btn btn-ghost !p-1.5 md:hidden" aria-label={t('collapse')} onClick={() => setDrawer(false)}><X size={18} /></button>
      </div>
      <button className="btn btn-primary w-full" onClick={newChat} title={t('newChat')}><Plus size={ic} />{!collapsed && t('newChat')}</button>
      {!collapsed && <div className="relative"><Search size={14} className="absolute start-3 top-3 text-muted" /><input className="input !ps-9 !py-2" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search')} /></div>}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
        {!collapsed && (
          <>
            {pinned.length > 0 && <div><div className="mb-1 px-3 text-[.7rem] font-semibold uppercase tracking-wider text-muted">{t('pinned')}</div>{pinned.map((c) => <ConvRow key={c.id} c={c} />)}</div>}
            <div><div className="mb-1 px-3 text-[.7rem] font-semibold uppercase tracking-wider text-muted">{t('recent')}</div>
              {recent.length === 0 ? <div className="px-3 py-2 text-sm text-muted">{t('noConvs')}</div> : recent.slice(0, 30).map((c) => <ConvRow key={c.id} c={c} />)}</div>
          </>
        )}
      </div>
      <div className="space-y-1 border-t border-line pt-3">
        <Nav collapsed={collapsed} page="agent" label={t('agents')} icon={<Bot size={ic} />} />
        <Nav collapsed={collapsed} page="models" label={t('models')} icon={<Compass size={ic} />} />
        <Nav collapsed={collapsed} page="prompts" label={t('prompts')} icon={<BookMarked size={ic} />} />
        <Nav collapsed={collapsed} page="history" label={t('history')} icon={<History size={ic} />} />
        <Nav collapsed={collapsed} page="role" label={t('role')} icon={<UserCog size={ic} />} />
        <Nav collapsed={collapsed} page="settings" label={t('settings')} icon={<Cog size={ic} />} />
        <Nav collapsed={collapsed} page="about" label={t('about')} icon={<Info size={ic} />} />
      </div>
      <div className={`flex items-center gap-3 rounded-xl bg-elev/60 p-2 ${collapsed ? 'justify-center' : ''}`}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigod font-semibold text-mint">{(s.userName || 'N')[0].toUpperCase()}</div>
        {!collapsed && <div className="min-w-0 text-sm"><div className="truncate font-medium" dir="auto">{s.userName || t('you')}</div><div className="flex items-center gap-1 text-xs text-muted"><Sparkles size={11} />Neo Ai</div></div>}
      </div>
    </div>
  )
}

export function Sidebar() {
  const { sidebarCollapsed, drawer, setDrawer } = useApp()
  return (
    <>
      <motion.aside animate={{ width: sidebarCollapsed ? 76 : 292 }} transition={{ duration: .25, ease: 'easeInOut' }} className="glass hidden h-full shrink-0 overflow-hidden border-0 border-e md:block"><Body collapsed={sidebarCollapsed} /></motion.aside>
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={() => setDrawer(false)} />
            <motion.aside initial={{ x: document.dir === 'rtl' ? '100%' : '-100%' }} animate={{ x: 0 }} exit={{ x: document.dir === 'rtl' ? '100%' : '-100%' }} transition={{ type: 'tween', duration: .25 }}
              className="fixed inset-y-0 start-0 z-50 w-[85vw] max-w-[20rem] md:hidden" style={{ background: 'rgb(var(--bg2))', borderInlineEnd: '1px solid rgb(var(--border))' }}><Body collapsed={false} /></motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
