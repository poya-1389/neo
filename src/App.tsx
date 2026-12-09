import { AnimatePresence, motion } from 'framer-motion'
import { Menu, Plus } from 'lucide-react'
import { useApp } from './store'
import { Sidebar } from './components/Sidebar'
import { Logo } from './components/Logo'
import Chat from './pages/Chat'
import Agent from './pages/Agent'
import Settings from './pages/Settings'
import { AboutPage } from './pages/Pages'

export default function App() {
  const { page, setDrawer, t, newChat } = useApp()
  const view = page === 'agent' ? <Agent /> : page === 'settings' ? <Settings /> : page === 'about' ? <AboutPage /> : <Chat />
  const title = page === 'agent' ? t('agentMode') : page === 'settings' ? t('settings') : page === 'about' ? t('about') : ''
  return (
    <div className="flex h-full" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-2 px-3 md:hidden">
          <button className="btn btn-ghost !p-2" aria-label={t('menu')} onClick={() => setDrawer(true)}><Menu size={20} /></button>
          <Logo size={26} />
          <h2 className="truncate text-sm font-semibold text-muted">{title}</h2>
          {page === 'chat' && <button className="btn btn-ghost ms-auto !p-2" aria-label={t('newChat')} onClick={newChat}><Plus size={20} /></button>}
        </header>
        <div className="min-h-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.div key={page} className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .15 }}>{view}</motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  )
}
