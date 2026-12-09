import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'

interface Pos { left: number; w: number; max: number; top?: number; bottom?: number }

/** Floating panel anchored to an element. Always stays inside the viewport; opens upward or downward depending on space. */
export function Popover({ open, onClose, anchor, width = 288, children }: { open: boolean; onClose: () => void; anchor: RefObject<HTMLElement>; width?: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null); const [pos, setPos] = useState<Pos | null>(null)
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const a = anchor.current; if (!a) return
      const r = a.getBoundingClientRect(); const vw = window.innerWidth; const vh = (window.visualViewport?.height ?? window.innerHeight)
      const w = Math.min(width, vw - 16); const left = Math.max(8, Math.min(r.left, vw - w - 8))
      const above = r.top - 12; const below = vh - r.bottom - 12
      setPos(above >= below || above > 320 ? { left, w, max: Math.min(380, above), bottom: window.innerHeight - r.top + 8 } : { left, w, max: Math.min(380, below), top: r.bottom + 8 })
    }
    place(); window.addEventListener('resize', place); window.visualViewport?.addEventListener('resize', place)
    return () => { window.removeEventListener('resize', place); window.visualViewport?.removeEventListener('resize', place) }
  }, [open, anchor, width])
  useEffect(() => {
    if (!open) return
    const down = (e: Event) => { const n = e.target as Node; if (!ref.current?.contains(n) && !anchor.current?.contains(n)) onClose() }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', down); document.addEventListener('touchstart', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('touchstart', down); document.removeEventListener('keydown', key) }
  }, [open, onClose, anchor])
  return createPortal(
    <AnimatePresence>
      {open && pos && (
        <motion.div ref={ref} initial={{ opacity: 0, scale: .97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .97 }} transition={{ duration: .12 }}
          className="surface fixed z-[60] flex flex-col overflow-hidden rounded-2xl p-1.5 shadow-xl" style={{ left: pos.left, width: pos.w, maxHeight: pos.max, top: pos.top, bottom: pos.bottom }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>, document.body)
}
