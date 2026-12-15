import { useMemo, useState } from 'react'
import { Archive, ChevronDown, Download, FileWarning, Loader2 } from 'lucide-react'
import type { WFile } from '../lib/workspace'
import type { ZipSeg } from '../lib/md'
import { useApp } from '../store'
import { fmtSize } from '../lib/files'

/** Resolves the files the model listed in a ```zip block against the conversation's workspace and builds a real .zip. */
export function ZipCard({ zip, files, streaming }: { zip: ZipSeg; files: WFile[]; streaming: boolean }) {
  const { t } = useApp(); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const items = useMemo(() => {
    const find = (src: string) => {
      const s = src.toLowerCase().replace(/^\.\//, '')
      return files.find((f) => f.name.toLowerCase() === s)
        || files.find((f) => f.name.toLowerCase().endsWith('/' + s))
        || files.find((f) => f.name.toLowerCase().split('/').pop() === s.split('/').pop())
    }
    return zip.files.map((f) => ({ ...f, file: find(f.source) }))
  }, [zip, files])
  const ok = items.filter((x) => x.file).length
  const missing = items.length - ok
  const bytes = items.reduce((n, x) => n + (x.file ? new Blob([x.file.content]).size : 0), 0)
  const name = /\.zip$/i.test(zip.name) ? zip.name : `${zip.name}.zip`

  const download = async () => {
    if (busy) return; setBusy(true); setErr('')
    try {
      const JSZip = (await import('jszip')).default
      const z = new JSZip()
      for (const x of items) if (x.file) z.file(x.path, x.file.content)
      const blob = await z.generateAsync({ type: 'blob', compression: 'DEFLATE' })
      const url = URL.createObjectURL(blob); const a = document.createElement('a')
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (e) { setErr(String((e as Error).message || 'zip failed')) } finally { setBusy(false) }
  }

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-line bg-card" dir="ltr">
      <div className="flex flex-wrap items-center gap-3 p-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-elev text-accent2"><Archive size={18} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2"><span className="truncate text-sm font-semibold" dir="ltr">{name}</span>
            {!streaming && missing > 0 && <span className="shrink-0 rounded-md bg-orange-500/15 px-1.5 text-[.65rem] font-semibold text-orange-400">{missing} missing</span>}</div>
          <div className="text-xs text-muted">{streaming ? t('zipPreparing') : `${ok}/${items.length} ${t('zipFiles')} · ${fmtSize(bytes)}`}</div>
        </div>
        {!streaming && <div className="flex items-center gap-1">
          <button className="btn btn-primary !py-1.5" disabled={busy || !ok} onClick={download}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}{t('download')}</button>
          <button className="btn btn-ghost !p-1.5" aria-label={t('code')} aria-expanded={open} onClick={() => setOpen(!open)}><ChevronDown size={16} className={`transition ${open ? 'rotate-180' : ''}`} /></button>
        </div>}
      </div>
      {open && !streaming && (
        <ul className="max-h-56 overflow-auto border-t border-line bg-[#0b1512] p-2 font-mono text-xs leading-6" style={{ textAlign: 'left' }}>
          {items.map((x, i) => (
            <li key={i} className="flex items-center gap-1.5">
              {x.file ? <span className="text-ok">✓</span> : <FileWarning size={12} className="shrink-0 text-orange-400" />}
              <span className="truncate text-ink" dir="ltr">{x.path}</span>
              {x.path !== x.source && <span className="truncate text-muted" dir="ltr">← {x.source}</span>}
            </li>))}
        </ul>)}
      {err && <div className="border-t border-line px-3 py-2 text-xs text-err">{err}</div>}
    </div>
  )
}
