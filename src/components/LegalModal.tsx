import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useApp } from '../store'
import { LEGAL } from '../lib/legal'

export function LegalModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { lang, t } = useApp()
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true">
          <motion.div initial={{ y: 16, scale: .98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 8, opacity: 0 }} className="surface max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">{t('acceptTerms')}</h3><button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label={t('close')}><X size={18} /></button></div>
            {LEGAL[lang].map(([h, items]) => (
              <div key={h} className="mb-4"><div className="mb-1.5 text-sm font-semibold text-accent2">{h}</div>
                <ul className="list-disc space-y-1.5 ps-5 text-sm leading-7 text-muted">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>
            ))}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>, document.body)
}
