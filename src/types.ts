export type Lang = 'fa' | 'en'
export type Theme = 'dark' | 'light'
export type Page = 'chat' | 'agent' | 'history' | 'models' | 'prompts' | 'settings' | 'role' | 'about'

export interface Attachment {
  id: string; name: string; type: string; size: number
  status: 'uploading' | 'ready' | 'error'; progress: number
  kind: 'text' | 'image'; content?: string; truncated?: boolean; error?: string; fs?: Record<string, string>
}
export interface FileRef { id: string; name: string; type: string; size: number; kind: 'text' | 'image' }
export interface Msg {
  id: string; role: 'user' | 'assistant'; content: string; ts: number
  files?: FileRef[]; fileContext?: string; images?: string[]
  feedback?: 'up' | 'down'; error?: string
  activity?: Step[]; sources?: Source[]; notice?: string; cut?: boolean; gallery?: string[]; generated?: string[]; prompt?: string; imagePending?: string; imageError?: string; ms?: number
}
export interface Step { id: string; label?: 'plan' | 'search' | 'answer' | 'weather' | 'time' | 'currency' | 'wiki' | 'read' | 'calc' | 'image' | 'photos' | 'think'; status: 'running' | 'done' | 'error'; detail?: string; why?: string; count?: number; sources?: Source[] }
export interface Source { n: number; title: string; url: string }
export interface Conv { id: string; title: string; pinned: boolean; updated: number; msgs: Msg[] }
export interface ModelInfo { id: string; name: string; provider: string; owner?: string; description?: string; context?: number; manual?: boolean; tags?: string[]; tier?: '' | 'free' | 'paid'; locked?: boolean }
export interface SavedPrompt { id: string; title: string; text: string }

/** Announcement / offer written by the admin (startup modal, chat banner, sidebar card, login screen). */
export interface Announcement { id: string; text: string; placements: string[]; freq: 'once' | 'always'; btnLabel?: string; btnUrl?: string }
export const ANN_PLACEMENTS = ['startup', 'chat_top', 'chat_empty', 'sidebar', 'login'] as const

export interface Settings {
  lang: Lang; theme: Theme; accent: string; userName: string
  aiName: string; role: string; personality: string; behavior: string; special: string; systemPrompt: string
  model: string; temperature: number; maxTokens: number
  agentName: string; agentRole: string; agentInstructions: string; agentMaxSteps: number
  maxFileMB: number; maxFileChars: number
}
