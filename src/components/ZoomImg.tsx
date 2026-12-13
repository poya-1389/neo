import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Download, Sparkles, X } from 'lucide-react'
import { useApp } from '../store'

/** Inline picture: click to enlarge, broken links disappear, optional "reveal" (blur → sharp) for generated images. */
export function ZoomImg({ src, alt, download, reveal }: { src?: string; alt?: string; download?: boolean; reveal?: boolean }) {
  const { t } = useApp(); const [open, setOpen] = useState(false); const [bad, setBad] = useState(false); const [loaded, setLoaded] = useState(!reveal)
  if (!src || bad || !/^(https:\/\/|data:image\/)/.test(src)) return null
  return (
    <span className="my-3 block">
      <button type="button" onClick={() => setOpen(true)} className="relative block max-w-full overflow-hidden rounded-2xl border border-line bg-card" aria-label={alt || t('openImage')}>
        <motion.img src={src} alt={alt || ''} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} onLoad={() => setLoaded(true)}
          initial={reveal ? { opacity: 0, filter: 'blur(28px)', scale: 1.06 } : false} animate={loaded ? { opacity: 1, filter: 'blur(0px)', scale: 1 } : undefined} transition={{ duration: .9, ease: 'easeOut' }}
          className="max-h-[26rem] w-auto max-w-full object-contain" />
      </button>
      {alt && !reveal && <span className="mt-1 block text-xs text-muted" dir="auto">{alt}</span>}
      {download && <a href={src} download="neo-image.png" target="_blank" rel="noopener noreferrer" className="btn btn-line mt-2 !py-1 text-xs"><Download size={14} />{t('download')}</a>}
      {createPortal(<AnimatePresence>{open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] grid place-items-center bg-black/85 p-4" onClick={() => setOpen(false)} role="dialog" aria-modal="true">
          <button className="btn btn-line absolute end-4 top-4 !p-2" onClick={() => setOpen(false)} aria-label={t('close')}><X size={18} /></button>
          <img src={src} alt={alt || ''} referrerPolicy="no-referrer" className="max-h-full max-w-full rounded-xl object-contain" />
        </motion.div>)}</AnimatePresence>, document.body)}
    </span>
  )
}

/** Animated "creating image" card (soft moving gradient + shimmer) shown while an image is being generated. */
export function ImageGenCard({ prompt, error }: { prompt?: string; error?: string }) {
  const { t, errText } = useApp(); const [sec, setSec] = useState(0)
  useEffect(() => { if (error) return; const i = setInterval(() => setSec((s) => s + 1), 1000); return () => clearInterval(i) }, [error])
  if (error) return <div className="my-3 flex max-w-sm items-center gap-3 rounded-2xl border border-err/40 bg-err/10 p-4 text-sm text-err" role="alert"><AlertTriangle size={18} className="shrink-0" />{errText(error)}</div>
  return (
    <div className="imggen my-3 grid aspect-square w-full max-w-sm place-items-center overflow-hidden rounded-2xl border border-line" role="status" aria-label={t('stepImage')}>
      <div className="imggen-glow" /><div className="imggen-shimmer" />
      <div className="relative z-10 flex flex-col items-center gap-2 px-6 text-center">
        <Sparkles size={22} className="animate-pulse text-mint" />
        <div className="text-sm font-medium">{t('stepImage')}</div>
        {prompt && <div className="line-clamp-2 text-xs text-muted" dir="auto">{prompt}</div>}
        <div className="text-xs tabular-nums text-muted">{sec}s</div>
      </div>
    </div>
  )
}
