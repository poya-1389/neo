import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Download, Eye, FileCode, Loader2, Play, Wrench, X } from 'lucide-react'
import { useApp } from '../store'
import { CopyBtn } from './ui'
import { fmtSize } from '../lib/files'
import { runJS, runPython, type RunResult } from '../lib/runner'

const EXT: Record<string, string> = { html: 'html', css: 'css', js: 'js', javascript: 'js', ts: 'ts', typescript: 'ts', tsx: 'tsx', jsx: 'jsx', python: 'py', py: 'py', json: 'json', sh: 'sh', bash: 'sh', sql: 'sql', svg: 'svg', md: 'md', markdown: 'md', csv: 'csv', java: 'java', c: 'c', cpp: 'cpp', go: 'go', rust: 'rs', php: 'php', xml: 'xml', yaml: 'yml', yml: 'yml' }
const MIME: Record<string, string> = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', csv: 'text/csv' }

export function Artifact({ code, lang, streaming, name: nameProp, version, incomplete }: { code: string; lang: string; streaming: boolean; name?: string; version?: number; incomplete?: boolean }) {
  const { t, setDraft } = useApp(); const [open, setOpen] = useState(false); const [prev, setPrev] = useState(false)
  const [res, setRes] = useState<RunResult | null>(null); const [running, setRunning] = useState(false); const [status, setStatus] = useState('')
  const ext = EXT[lang] || 'txt'
  const title = lang === 'html' ? /<title>\s*([\w -]{1,30})\s*<\/title>/i.exec(code)?.[1]?.trim().replace(/\s+/g, '-') : ''
  const name = nameProp || `${title ? 'Neo-' + title : lang === 'html' ? 'Neo-page' : 'Neo-file'}.${ext}`
  const lines = code.split('\n').length; const size = new Blob([code]).size
  const canRun = (ext === 'js' || ext === 'mjs' || ext === 'py') && !streaming
  const run = async () => {
    setRunning(true); setRes(null); setStatus('')
    const r = ext === 'py' ? await runPython(code, 60000, () => setStatus(t('runtimeLoading'))) : await runJS(code)
    setRes(r); setRunning(false); setStatus('')
  }
  const errText = res?.err === 'timeout' ? t('timeout') : res?.err
  const canPreview = (ext === 'html' || ext === 'svg') && !streaming
  const download = () => {
    const url = URL.createObjectURL(new Blob([code], { type: `${MIME[ext] || 'text/plain'};charset=utf-8` }))
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-line bg-card" dir="ltr">
      <div className="flex flex-wrap items-center gap-3 p-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-elev text-accent2">{streaming ? <Loader2 size={18} className="animate-spin" /> : <FileCode size={18} />}</span>
        <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className="truncate text-sm font-semibold" dir="ltr">{name}</span>{version && version > 1 && <span className="shrink-0 rounded-md bg-accent/15 px-1.5 text-[.65rem] font-semibold text-accent2">v{version}</span>}{incomplete && !streaming && <span className="shrink-0 rounded-md bg-orange-500/15 px-1.5 text-[.65rem] font-semibold text-orange-400">{t('incomplete')}</span>}</div><div className="text-xs text-muted">{streaming ? t('writingFile') : `${ext.toUpperCase()} · ${lines} ${t('lines')} · ${fmtSize(size)}`}</div></div>
        {!streaming && (
          <div className="flex items-center gap-1">
            {canRun && <button className="btn btn-line !py-1.5" disabled={running} onClick={run}>{running ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}{t('run')}</button>}
            {canPreview && <button className="btn btn-line !py-1.5" onClick={() => setPrev(true)}><Eye size={15} />{t('preview')}</button>}
            <button className="btn btn-line !py-1.5" onClick={download}><Download size={15} />{t('download')}</button>
            <CopyBtn text={code} />
            <button className="btn btn-ghost !p-1.5" aria-label={t('code')} aria-expanded={open} onClick={() => setOpen(!open)}><ChevronDown size={16} className={`transition ${open ? 'rotate-180' : ''}`} /></button>
          </div>
        )}
      </div>
      {(running || res) && (
        <div className="border-t border-line bg-[#07130f] p-3 font-mono text-xs leading-6" style={{ textAlign: 'left' }}>
          <div className="mb-1 flex items-center justify-between text-muted"><span>{t('output')}{res ? ` · ${res.ms} ms` : ''}</span>{status && <span>{status}</span>}</div>
          {running && !status && <div className="text-muted">{t('running')}</div>}
          {res?.out && <pre className="max-h-60 overflow-auto whitespace-pre-wrap text-ink">{res.out}</pre>}
          {errText && <pre className="max-h-60 overflow-auto whitespace-pre-wrap text-err">{errText}</pre>}
          {res && !res.out && !errText && <div className="text-muted">—</div>}
          {errText && <button className="btn btn-line mt-2 !py-1.5" onClick={() => setDraft(t('fixPrompt').replace('{err}', errText.slice(0, 1500)))}><Wrench size={14} />{t('fixWithNeo')}</button>}
        </div>
      )}
      {open && !streaming && <pre className="max-h-80 overflow-auto border-t border-line bg-[#0b1512] p-3 text-xs leading-6 text-ink" style={{ textAlign: 'left' }}>{code}</pre>}
      {createPortal(
        <AnimatePresence>
          {prev && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] flex flex-col bg-bg/95 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={name}>
              <div className="mb-3 flex items-center justify-between gap-3"><span className="truncate font-mono text-sm" dir="ltr">{name}</span>
                <button className="btn btn-line !p-2" onClick={() => setPrev(false)} aria-label={t('close')}><X size={18} /></button></div>
              <motion.iframe initial={{ scale: .98 }} animate={{ scale: 1 }} title={name} sandbox="allow-scripts allow-forms allow-modals allow-popups" srcDoc={code} className="min-h-0 w-full flex-1 rounded-2xl border border-line bg-white" />
            </motion.div>
          )}
        </AnimatePresence>, document.body)}
    </div>
  )
}
