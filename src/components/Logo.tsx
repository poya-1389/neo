import { useId } from 'react'

export function Logo({ size = 40, animated = false }: { size?: number; animated?: boolean }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label="Neo Ai">
      <defs>
        <linearGradient id={`b${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0B2923" /><stop offset="1" stopColor="#061A17" /></linearGradient>
        <linearGradient id={`n${id}`} x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#10B981" /><stop offset=".6" stopColor="#6EE7B7" /><stop offset="1" stopColor="#A7F3D0" /></linearGradient>
        <linearGradient id={`r${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#34D399" /><stop offset="1" stopColor="#4F46E5" /></linearGradient>
      </defs>
      <rect x="4" y="4" width="92" height="92" rx="28" fill={`url(#b${id})`} stroke={`url(#r${id})`} strokeWidth="2.5" />
      {animated && <circle className="spin-slow" cx="50" cy="50" r="40" fill="none" stroke={`url(#r${id})`} strokeWidth="2" strokeDasharray="14 10" strokeLinecap="round" opacity=".8" />}
      <path d="M32 70V30L68 70V30" fill="none" stroke={`url(#n${id})`} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="68" cy="30" r="6.5" fill="#4F46E5" stroke="#A7F3D0" strokeWidth="2" />
    </svg>
  )
}

export function Brand({ size = 34, showFa = true }: { size?: number; showFa?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Logo size={size} />
      <div className="leading-tight">
        <div className="text-[1.05rem] font-semibold tracking-wide text-ink" dir="ltr">𝙽𝚎𝚘 𝙰𝚒</div>
        {showFa && <div className="text-[.7rem] text-mint">هوش‌مصنوعی نئو</div>}
      </div>
    </div>
  )
}
