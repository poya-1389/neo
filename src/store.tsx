import { createContext, useCallback, useContext, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import type { Conv, Lang, ModelInfo, Page, SavedPrompt, Settings } from './types'
import { tr } from './lib/i18n'
import { fetchModels } from './lib/api'
import { uid } from './lib/files'

export const DEFAULTS: Settings = {
  lang: 'fa', theme: 'dark', accent: '#10B981', userName: '',
  aiName: 'Neo', role: 'You are Neo, a helpful, precise and friendly AI assistant.',
  personality: 'Warm, clear, concise and curious.', behavior: 'Be honest. Ask a clarifying question when a request is ambiguous. Never invent facts or sources; say when you are unsure.', special: '',
  systemPrompt: 'You are an AI assistant inside the Neo Ai app.',
  model: '', temperature: 0.7, maxTokens: 2048,
  agentName: 'Neo Agent', agentRole: 'A careful planner and problem solver that breaks goals into steps.', agentInstructions: 'Be systematic. Show your reasoning briefly. Prefer concrete, actionable results.', agentMaxSteps: 5,
  maxFileMB: 10, maxFileChars: 60000
}

function useLS<T>(key: string, init: T, replacer?: (k: string, v: unknown) => unknown): [T, Dispatch<SetStateAction<T>>] {
  const [v, setV] = useState<T>(() => {
    try { const r = localStorage.getItem(key); if (!r) return init; const p = JSON.parse(r); return Array.isArray(init) ? p : { ...init, ...p } } catch { return init }
  })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v, replacer)) } catch { /* quota */ } }, [key, v, replacer])
  return [v, setV]
}
const stripImages = (k: string, v: unknown) => (k === 'images' ? undefined : v)

const hexRgb = (h: string) => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(h); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null }

export const DEFAULT_PROMPTS: SavedPrompt[] = [
  { id: 'p1', title: 'Summarize', text: 'Summarize the following text into 5 key bullet points:\n\n' },
  { id: 'p2', title: 'Explain simply', text: 'Explain this like I am a smart beginner, with one analogy:\n\n' },
  { id: 'p3', title: 'Code review', text: 'Review this code for bugs, readability and performance. Suggest concrete fixes:\n\n' }
]

interface Ctx {
  s: Settings; set: (p: Partial<Settings>) => void; resetSettings: () => void
  lang: Lang; t: (k: string) => string
  convs: Conv[]; setConvs: Dispatch<SetStateAction<Conv[]>>; activeId: string | null; setActiveId: (id: string | null) => void
  page: Page; go: (p: Page) => void; newChat: () => void
  draft: string; setDraft: (t: string) => void
  prompts: SavedPrompt[]; setPrompts: Dispatch<SetStateAction<SavedPrompt[]>>
  mode: 'chat' | 'agent'; setMode: (m: 'chat' | 'agent') => void; webSearch: boolean; setWebSearch: (b: boolean) => void; features: { search: boolean }
  models: ModelInfo[]; addModel: (id: string) => void; removeModel: (id: string) => void; modelStatus: 'loading' | 'ready' | 'error'; modelError: string; reloadModels: () => void
  sidebarCollapsed: boolean; setSidebarCollapsed: (b: boolean) => void; drawer: boolean; setDrawer: (b: boolean) => void
}
const C = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(C)

export function Provider({ children }: { children: ReactNode }) {
  const [s, setS] = useLS<Settings>('neo.settings', DEFAULTS)
  const [convs, setConvs] = useLS<Conv[]>('neo.convs', [], stripImages)
  const [prompts, setPrompts] = useLS<SavedPrompt[]>('neo.prompts', DEFAULT_PROMPTS)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [page, setPage] = useState<Page>('chat')
  const [draft, setDraft] = useState('')
  const [serverModels, setServerModels] = useState<ModelInfo[]>([])
  const [custom, setCustom] = useLS<string[]>('neo.customModels', [])
  const [modelStatus, setModelStatus] = useState<Ctx['modelStatus']>('loading')
  const [modelError, setModelError] = useState('')
  const [sidebarCollapsed, setSidebarCollapsed] = useLS('neo.collapsed', false)
  const [drawer, setDrawer] = useState(false)
  const [mode, setMode] = useState<'chat' | 'agent'>('chat'); const [webSearch, setWebSearch] = useState(false); const [features, setFeatures] = useState({ search: false })

  const set = useCallback((p: Partial<Settings>) => setS((o) => ({ ...o, ...p })), [setS])
  const resetSettings = useCallback(() => setS(DEFAULTS), [setS])

  const reloadModels = useCallback(() => {
    setModelStatus('loading'); setModelError('')
    fetchModels().then(({ models: m, features: f }) => {
      setServerModels(m); setFeatures(f); setModelStatus('ready')
      setS((o) => (!o.model ? { ...o, model: m[0]?.id ?? '' } : o))
    }).catch((e: Error) => { setServerModels([]); setModelStatus('error'); setModelError(e.message) })
  }, [setS])
  useEffect(reloadModels, [reloadModels])

  useEffect(() => {
    const d = document.documentElement
    d.lang = s.lang; d.dir = s.lang === 'fa' ? 'rtl' : 'ltr'
    d.dataset.theme = String(s.theme).startsWith('light') ? 'light' : 'dark'
  }, [s.lang, s.theme])

  const models = useMemo<ModelInfo[]>(() => [...serverModels, ...custom.filter((id) => !serverModels.some((m) => m.id === id)).map((id) => ({ id, name: id, provider: 'manual', manual: true }))], [serverModels, custom])
  const addModel = useCallback((raw: string) => {
    const id = raw.trim(); if (!id || id.length > 120) return
    setCustom((a) => (a.includes(id) ? a : [...a, id])); setS((o) => ({ ...o, model: id }))
  }, [setCustom, setS])
  const removeModel = useCallback((id: string) => setCustom((a) => a.filter((x) => x !== id)), [setCustom])
  const t = useCallback((k: string) => tr(s.lang, k), [s.lang])
  const go = useCallback((p: Page) => { setPage(p); setDrawer(false) }, [])
  const newChat = useCallback(() => { setActiveId(null); setPage('chat'); setDrawer(false) }, [])
  const _ = uid // keep tree-shaking friendly import usage
  void _

  const v = useMemo<Ctx>(() => ({
    s, set, resetSettings, lang: s.lang, t, convs, setConvs, activeId, setActiveId, page, go, newChat, draft, setDraft,
    prompts, setPrompts, models, addModel, removeModel, modelStatus, modelError, reloadModels, sidebarCollapsed, setSidebarCollapsed, drawer, setDrawer,
    mode, setMode, webSearch, setWebSearch, features
  }), [mode, webSearch, features, s, set, resetSettings, t, convs, setConvs, activeId, page, go, newChat, draft, prompts, setPrompts, models, addModel, removeModel, modelStatus, modelError, reloadModels, sidebarCollapsed, setSidebarCollapsed, drawer])
  return <C.Provider value={v}>{children}</C.Provider>
}
