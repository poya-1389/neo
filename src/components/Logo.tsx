import { Mira } from './Mira'

export function Logo({ size = 40, animated = false }: { size?: number; animated?: boolean }) {
  return <Mira name="thinking" size={size} play={animated} />
}

export function Brand({ size = 40, showFa = true }: { size?: number; showFa?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Logo size={size} animated />
      <div className="leading-tight">
        <div className="text-[1.05rem] font-semibold tracking-wide text-ink" dir="ltr">𝙽𝚎𝚘 𝙰𝚒</div>
        {showFa && <div className="text-[.7rem] text-mint">هوش مصنوعی نئو</div>}
      </div>
    </div>
  )
}
