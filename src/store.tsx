import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import type { Announcement, Conv, Lang, Msg, ModelInfo, Page, SavedPrompt, Settings } from './types'
import { tr } from './lib/i18n'
import { fetchAnnouncements, fetchModels } from './lib/api'
import { authGet, authPost, chatsGet, chatsPost, type AuthSnapshot, type AuthUser } from './lib/auth'

export const DEFAULTS: Settings = {
  lang: 'fa', theme: 'dark', accent: '#10B981', userName: '',
  aiName: 'Neo', role: '', personality: '', behavior: '', special: '', systemPrompt: '',
  model: '', temperature: 0.7, maxTokens: 8192,
  agentName: 'Neo Agent', agentRole: '', agentInstructions: '', agentMaxSteps: 5,
  maxFileMB: 10, maxFileChars: 60000
}

function useLS<T>(key: string, init: T): [T, Dispatch<SetStateAction<T>>] {
  const [v, setV] = useState<T>(() => {
    try { const r = localStorage.getItem(key); if (!r) return init; const p = JSON.parse(r); return Array.isArray(init) ? p : { ...init, ...p } } catch { return init }
  })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* quota */ } }, [key, v])
  return [v, setV]
}
const stripImages = (k: string, v: unknown) => (k === 'images' ? undefined : k === 'generated' && Array.isArray(v) ? v.filter((u) => !String(u).startsWith('data:')) : v)
const toServerMsg = (m: Msg) => ({ id: m.id, role: m.role, content: m.content, ts: m.ts, files: m.files, fileContext: m.fileContext, feedback: m.feedback, error: m.error, activity: m.activity, sources: m.sources, gallery: m.gallery, generated: m.generated?.filter((u) => u.startsWith('https://')), prompt: m.prompt, ms: m.ms, notice: m.notice, cut: m.cut })
const sig = (c: Conv) => JSON.stringify({ t: c.title, p: c.pinned, m: c.msgs.map(toServerMsg) })

export const DEFAULT_PROMPTS: SavedPrompt[] = [
  { id: 'p1', title: 'Summarize', text: 'Summarize the following text into 5 key bullet points:\n\n' },
  { id: 'p2', title: 'Explain simply', text: 'Explain this like I am a smart beginner, with one analogy:\n\n' },
  { id: 'p3', title: 'Code review', text: 'Review this code for bugs, readability and performance. Suggest concrete fixes:\n\n' }
]

type AuthStatus = 'loading' | 'error' | 'guest' | 'out' | 'in'
interface AuthState { status: AuthStatus; configured: boolean; user: AuthUser | null; accounts: AuthUser[] }
interface Ctx {
  s: Settings; set: (p: Partial<Settings>) => void; resetSettings: () => void
  lang: Lang; t: (k: string) => string
  convs: Conv[]; setConvs: Dispatch<SetStateAction<Conv[]>>; activeId: string | null; setActiveId: (id: string | null) => void
  page: Page; go: (p: Page) => void; newChat: () => void
  draft: string; setDraft: (t: string) => void
  prompts: SavedPrompt[]; setPrompts: Dispatch<SetStateAction<SavedPrompt[]>>
  mode: 'chat' | 'agent'; setMode: (m: 'chat' | 'agent') => void; plugins: { web: boolean; image: boolean }; setPlugin: (k: 'web' | 'image', v: boolean) => void; features: { search: boolean; images: boolean }; errText: (code: string) => string
  models: ModelInfo[]; modelStatus: 'loading' | 'ready' | 'error'; modelError: string; reloadModels: () => void
  anns: Announcement[]; annAck: (id: string) => void; annsFor: (placement: string) => Announcement[]
  sidebarCollapsed: boolean; setSidebarCollapsed: (b: boolean) => void; drawer: boolean; setDrawer: (b: boolean) => void
  auth: AuthState; adding: boolean; setAdding: (b: boolean) => void; refreshAuth: () => void
  login: (username: string, password: string) => Promise<void>
  register: (d: { username: string; password: string; displayName: string; birthDate: string; accepted: boolean }) => Promise<void>
  logout: () => Promise<void>; switchTo: (id: string) => Promise<void>
  updateProfile: (p: { displayName?: string; username?: string }) => Promise<void>
  changePassword: (cur: string, next: string) => Promise<void>; deleteAccount: (password: string) => Promise<void>
}
const C = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(C)

export function Provider({ children }: { children: ReactNode }) {
  const [s, setS] = useLS<Settings>('neo.settings', DEFAULTS)
  const [convs, setConvs] = useState<Conv[]>([])
  const [prompts, setPrompts] = useLS<SavedPrompt[]>('neo.prompts', DEFAULT_PROMPTS)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [page, setPage] = useState<Page>('chat')
  const [draft, setDraft] = useState('')
  const [serverModels, setServerModels] = useState<ModelInfo[]>([])
  const [modelStatus, setModelStatus] = useState<Ctx['modelStatus']>('loading')
  const [modelError, setModelError] = useState('')
  const [sidebarCollapsed, setSidebarCollapsed] = useLS('neo.collapsed', false)
  const [drawer, setDrawer] = useState(false)
  const [mode, setMode] = useState<'chat' | 'agent'>('chat'); const [features, setFeatures] = useState({ search: false, images: false })
  const [plugins, setPlugins] = useLS('neo.plugins', { web: true, image: true })
  const setPlugin = useCallback((k: 'web' | 'image', v: boolean) => setPlugins((o) => ({ ...o, [k]: v })), [setPlugins])
  const [auth, setAuth] = useState<AuthState>({ status: 'loading', configured: false, user: null, accounts: [] })
  const [adding, setAdding] = useState(false)
  const [anns, setAnns] = useState<Announcement[]>([])
  const [annSeen, setAnnSeen] = useLS<Record<string, number>>('neo.annSeen', {})
  const ready = useRef(false); const saved = useRef(new Map<string, string>())

  const set = useCallback((p: Partial<Settings>) => setS((o) => ({ ...o, ...p })), [setS])
  const resetSettings = useCallback(() => setS(DEFAULTS), [setS])

  // ---------- auth ----------
  const apply = useCallback((snap: AuthSnapshot) => setAuth({ status: !snap.configured ? 'guest' : snap.user ? 'in' : 'out', configured: snap.configured, user: snap.user, accounts: snap.accounts }), [])
  const refreshAuth = useCallback(() => { authGet().then(apply).catch(() => setAuth((o) => ({ ...o, status: 'error' }))) }, [apply])
  useEffect(refreshAuth, [refreshAuth])
  useEffect(() => { window.addEventListener('neo:unauthorized', refreshAuth); return () => window.removeEventListener('neo:unauthorized', refreshAuth) }, [refreshAuth])
  const act = useCallback(async (p: Promise<AuthSnapshot>) => { apply(await p) }, [apply])
  const login = useCallback(async (username: string, password: string) => { await act(authPost('login', { username, password })); setAdding(false) }, [act])
  const register = useCallback(async (d: object) => { await act(authPost('register', d)); setAdding(false) }, [act])
  const logout = useCallback(() => act(authPost('logout')), [act])
  const switchTo = useCallback((userId: string) => act(authPost('switch', { userId })), [act])
  const updateProfile = useCallback((p: object) => act(authPost('update', p)), [act])
  const changePassword = useCallback((current: string, next: string) => act(authPost('password', { current, next })), [act])
  const deleteAccount = useCallback((password: string) => act(authPost('delete', { password })), [act])

  // ---------- conversations: load per identity, sync to server (accounts) or localStorage (no accounts) ----------
  const userId = auth.user?.id ?? null
  useEffect(() => {
    if (auth.status === 'loading' || auth.status === 'error') return
    ready.current = false; saved.current = new Map(); setActiveId(null); setPage('chat'); setConvs([])
    if (auth.status === 'guest') {
      try { setConvs(JSON.parse(localStorage.getItem('neo.convs') || '[]')) } catch { /* empty */ }
      ready.current = true; return
    }
    if (auth.status === 'out') return
    let alive = true
    chatsGet().then((list) => { if (!alive) return; list.forEach((c) => saved.current.set(c.id, sig(c))); setConvs(list); ready.current = true }).catch(() => { /* retried on next identity change */ })
    return () => { alive = false }
  }, [auth.status, userId])
  useEffect(() => {
    if (!ready.current) return
    if (auth.status === 'guest') { try { localStorage.setItem('neo.convs', JSON.stringify(convs, stripImages)) } catch { /* quota */ } return }
    if (auth.status !== 'in') return
    const id = setTimeout(() => {
      const ids = new Set(convs.map((c) => c.id))
      for (const cid of [...saved.current.keys()]) if (!ids.has(cid)) { saved.current.delete(cid); chatsPost({ action: 'delete', id: cid }).catch(() => {}) }
      for (const c of convs) {
        const sg = sig(c); if (saved.current.get(c.id) === sg) continue
        saved.current.set(c.id, sg)
        chatsPost({ action: 'save', conversation: { id: c.id, title: c.title, pinned: c.pinned, updated: c.updated }, messages: c.msgs.map(toServerMsg) }).catch(() => saved.current.delete(c.id))
      }
    }, 1500)
    return () => clearTimeout(id)
  }, [convs, auth.status])
  useEffect(() => { if (auth.user && auth.user.displayName !== s.userName) setS((o) => ({ ...o, userName: auth.user!.displayName })) }, [auth.user, s.userName, setS])

  // ---------- announcements / offers from the admin panel ----------
  useEffect(() => { fetchAnnouncements().then(setAnns) }, [])
  const annAck = useCallback((id: string) => setAnnSeen((o) => ({ ...o, [id]: Date.now() })), [setAnnSeen])
  const annsFor = useCallback((placement: string) => {
    const who = auth.user?.id || 'guest'
    return anns.filter((a) => a.placements.includes(placement) && (a.freq === 'always' || !(annSeen[`${who}|${a.id}`] || annSeen[a.id])))
  }, [anns, annSeen, auth.user?.id])

  // ---------- models ----------
  const reloadModels = useCallback(() => {
    setModelStatus('loading'); setModelError('')
    fetchModels().then(({ models: m, features: f }) => {
      setServerModels(m); setFeatures(f); setModelStatus('ready')
      setS((o) => (!o.model ? { ...o, model: m[0]?.id ?? '' } : o))
    }).catch((e: Error) => { setServerModels([]); setModelStatus('error'); setModelError(e.message) })
  }, [setS])
  useEffect(() => { if (auth.status === 'guest' || auth.status === 'in') reloadModels() }, [auth.status, userId, reloadModels])

  useEffect(() => {
    const d = document.documentElement
    d.lang = s.lang; d.dir = s.lang === 'fa' ? 'rtl' : 'ltr'
    d.dataset.theme = String(s.theme).startsWith('light') ? 'light' : 'dark'
  }, [s.lang, s.theme])

  // the model list is fully curated by the admin panel; users only pick from it
  const models = useMemo<ModelInfo[]>(() => serverModels, [serverModels])
  const t = useCallback((k: string) => tr(s.lang, k), [s.lang])
  const errText = useCallback((code: string) => { const v = tr(s.lang, 'e_' + code); return v === 'e_' + code ? tr(s.lang, 'e_provider_error') : v }, [s.lang])
  const go = useCallback((p: Page) => { setPage(p); setDrawer(false) }, [])
  const newChat = useCallback(() => { setActiveId(null); setPage('chat'); setDrawer(false) }, [])

  const v = useMemo<Ctx>(() => ({
    s, set, resetSettings, lang: s.lang, t, convs, setConvs, activeId, setActiveId, page, go, newChat, draft, setDraft,
    prompts, setPrompts, models, modelStatus, modelError, reloadModels, sidebarCollapsed, setSidebarCollapsed, drawer, setDrawer, anns, annAck, annsFor,
    mode, setMode, plugins, setPlugin, features, errText, auth, adding, setAdding, refreshAuth, login, register, logout, switchTo, updateProfile, changePassword, deleteAccount
  }), [s, set, resetSettings, t, errText, plugins, setPlugin, convs, activeId, page, go, newChat, draft, prompts, setPrompts, models, modelStatus, modelError, reloadModels, sidebarCollapsed, setSidebarCollapsed, drawer, mode, features, auth, adding, refreshAuth, login, register, logout, switchTo, updateProfile, changePassword, deleteAccount, anns, annAck, annsFor])
  return <C.Provider value={v}>{children}</C.Provider>
}
