import { useEffect, useState } from 'react'
import Lottie from 'lottie-react'
import { MIRA, type MiraName } from '../lib/mira'

const cache = new Map<string, Promise<object | null>>()
const load = (id: string) => {
  if (!cache.has(id)) cache.set(id, fetch(`/lottie/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null))
  return cache.get(id)!
}

/** Plays a Mira animation. With play=false it shows the first frame only (cheap for lists). */
export function Mira({ name, size = 64, play = true }: { name: MiraName; size?: number; play?: boolean }) {
  const [data, setData] = useState<object | null>(null)
  useEffect(() => {
    let alive = true
    load(MIRA[name]).then((d) => { if (alive && d) setData(d) })
    return () => { alive = false }
  }, [name])
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return (
    <div style={{ width: size, height: size }} className="shrink-0" aria-hidden="true">
      {data && <Lottie animationData={data} loop={play} autoplay={play && !reduce} />}
    </div>
  )
}
