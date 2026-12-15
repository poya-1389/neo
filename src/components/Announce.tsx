import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Megaphone, X } from 'lucide-react'
import type { Announcement } from '../types'
import { useApp } from '../store'
import { Markdown } from './Markdown'

const emptyCtx = { sources: [], msgId: 'ann', names: new Map<string, { name: string; version: number }>(), files: [], quickActive: false, streaming: false }

/** Renders one announcement: full markdown (highlights, icons, callouts) + optional action button. */
export function AnnBody({ a, onAct }: { a: Announcement; onAct?: () => void }) {
  const text = useMemo(() => a.text, [a.text])
  return (
    <div className="min-w-0">
      <Markdown text={text} ctx={emptyCtx} />
      {a.btnLabel && a.btnUrl && (
        <a href={a.btnUrl} target="_blank" rel="noopener noreferrer" onClick={onAct} className="btn btn-primary mt-2 !py-2 text-sm"><Megaphone size={15} />{a.btnLabel}</a>
      )}
    </div>
  )
}

/** Inline banner (chat top / sidebar card / login screen). */
export function AnnBanner({ a, compact, onDismiss }: { a: Announcement; compact?: boolean; onDismiss?: () => void }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl border border-accent/30 bg-card/90 ${compact ? 'p-3' : 'p-4'}`} role="status">
      <div className="pointer-events-none absolute inset-y-0 start-0 w-1 bg-accent/60" />
      <div className="md text-[.9rem] leading-7"><AnnBody a={a} /></div>
      {onDismiss && <button className="btn btn-ghost absolute end-1.5 top-1.5 !p-1.5" aria-label="×" onClick={onDismiss}><X size={15} /></button>}
    </div>
  )
}

/** Startup modal: centered after the app loads. freq=once → "don't show again" is remembered (per account/browser). */
export function AnnModal({ a, onClose }: { a: Announcement; onClose: () => void }) {
  const { t, annAck } = useApp()
  const once = a.freq === 'once'
  return createPortal(
    <AnimatePresence>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true">
        <motion.div initial={{ opacity: 0, scale: .96, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: .96 }}
          className="glass max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 sm:p-6" dir="auto">
          <AnnBody a={a} />
          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            {once && <button className="btn btn-line !py-2 text-sm" onClick={() => { annAck(a.id); onClose() }}>{t('annDontShow')}</button>}
            <button className="btn btn-primary !py-2 text-sm" onClick={onClose}>{t('annOk')}</button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>, document.body)
}
