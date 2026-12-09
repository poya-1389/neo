import { useEffect, useState } from 'react'
import Lottie from 'lottie-react'
import { MIRA, type MiraName } from '../lib/mira'
import { Logo } from './Logo'

const cache = new Map<string, Promise<object | null>>()
const load = (id: string) => {
  if (!cache.has(id)) cache.set(id, fetch(`/lottie/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null))
  return cache.get(id)!
}

export function Mira({ name, size = 64, loop = true }: { name: MiraName; size?: number; loop?: boolean }) {
  const [data, setData] = useState<object | null>(null); const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    load(MIRA[name]).then((d) => { if (!alive) return; d ? setData(d) : setFailed(true) })
    return () => { alive = false }
  }, [name])
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (failed) return <Logo size={size} />
  if (!data) return <div style={{ width: size, height: size }} />
  return <div style={{ width: size, height: size }} aria-hidden="true"><Lottie animationData={data} loop={loop} autoplay={!reduce} /></div>
}
