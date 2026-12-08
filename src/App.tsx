import { AnimatePresence, motion } from 'framer-motion'
import { Menu, Plus } from 'lucide-react'
import { useApp } from './store'
import { Sidebar } from './components/Sidebar'
import { ModelSelect } from './components/ModelSelect'
import { Logo } from './components/Logo'
import Chat from './pages/Chat'
import Agent from './pages/Agent'
import { HistoryPage, ModelsPage, PromptsPage, AboutPage } from './pages/Pages'
import Settings, { RoleEditor } from './pages/Settings'
import { PageShell } from './components/ui'

export default function App() {
  const { page, setDrawer, t, newChat } = useApp()
  const view = {
    chat: <Chat />, agent: <Agent />, history: <HistoryPage />, models: <ModelsPage />, prompts: <PromptsPage />, settings: <Settings />,
    role: <PageShell title={t('role')} desc={t('saved')}><RoleEditor /></PageShell>, about: <AboutPage />
  }[page]
  const title = { chat: 'chat', agent: 'agents', history: 'history', models: 'models', prompts: 'prompts', settings: 'settings', role: 'role', about: 'about' }[page]
  return (
    <div className="flex h-full" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="glass flex h-14 shrink-0 items-center gap-2 border-0 border-b px-3">
          <button className="btn btn-ghost !p-2 md:hidden" aria-label={t('menu')} onClick={() => setDrawer(true)}><Menu size={20} /></button>
          <div className="md:hidden"><Logo size={28} /></div>
          <h2 className="hidden truncate text-sm font-semibold text-muted sm:block">{t(title)}</h2>
          <div className="ms-auto flex items-center gap-2">
            <ModelSelect />
            {page === 'chat' && <button className="btn btn-line !p-2 md:hidden" aria-label={t('newChat')} onClick={newChat}><Plus size={18} /></button>}
          </div>
        </header>
        <div className="min-h-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.div key={page} className="h-full" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .18 }}>{view}</motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  )
}
