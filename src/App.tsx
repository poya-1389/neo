import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Menu, Plus } from 'lucide-react'
import { useApp } from './store'
import { Sidebar } from './components/Sidebar'
import { Logo } from './components/Logo'
import { Mira } from './components/Mira'
import { AuthScreen } from './components/AuthScreen'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AnnModal } from './components/Announce'
import Admin from './pages/Admin'
import Chat from './pages/Chat'
import Settings from './pages/Settings'
import { AboutPage } from './pages/Pages'

export default function App() {
  const { page, setDrawer, t, newChat, auth, adding, setAdding, refreshAuth, annsFor } = useApp()
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const isAdminRoute = typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '').endsWith('/admin')

  const modal = annsFor('startup').find((a) => !closed.has(a.id))
  if (isAdminRoute) return <ErrorBoundary label={t('retry')}><Admin /></ErrorBoundary>
  if (auth.status === 'loading') return <div className="grid h-full place-items-center"><Mira name="welcome" size={120} /></div>
  if (auth.status === 'error') return <div className="grid h-full place-items-center p-6 text-center"><div><Mira name="welcome" size={96} /><p className="my-3 text-sm text-muted">{t('err_server_error')}</p><button className="btn btn-primary" onClick={refreshAuth}>{t('retry')}</button></div></div>
  if (auth.status === 'out') return (
    <>
      <AuthScreen />
      {modal && <AnnModal a={modal} onClose={() => setClosed((o) => new Set(o).add(modal.id))} />}
    </>
  )
  const view = page === 'settings' ? <Settings /> : page === 'about' ? <AboutPage /> : <Chat />
  const title = page === 'settings' ? t('settings') : page === 'about' ? t('about') : ''
  return (
    <div className="flex h-full" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-2 px-3 md:hidden">
          <button className="btn btn-ghost !p-2" aria-label={t('menu')} onClick={() => setDrawer(true)}><Menu size={20} /></button>
          <Logo size={28} />
          <h2 className="truncate text-sm font-semibold text-muted">{title}</h2>
          {page === 'chat' && <button className="btn btn-ghost ms-auto !p-2" aria-label={t('newChat')} onClick={newChat}><Plus size={20} /></button>}
        </header>
        <div className="min-h-0 flex-1">
          <ErrorBoundary label={t('retry')}>
            <motion.div key={page} className="h-full" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .18 }}>{view}</motion.div>
          </ErrorBoundary>
        </div>
      </main>
      {adding && <AuthScreen onClose={() => setAdding(false)} />}
      {modal && <AnnModal a={modal} onClose={() => setClosed((o) => new Set(o).add(modal.id))} />}
    </div>
  )
}
