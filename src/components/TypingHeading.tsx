import { useEffect, useState } from 'react'
import { useApp } from '../store'

const PH = {
  fa: ['امروز دوست داری چه چیزی رو کشف کنیم؟', 'چه ایده‌ای توی ذهنت داری؟', 'آماده‌ای چیزی جدید بسازیم؟', 'امروز چه کاری رو با هم پیش ببریم؟', 'چه چیزی رو می‌خوای بهتر درک کنی؟'],
  en: ['What would you like to explore today?', 'What idea is on your mind?', 'Ready to build something new?', 'What shall we work on today?', 'What do you want to understand better?']
}

export function TypingHeading() {
  const { lang } = useApp(); const list = PH[lang]
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [i, setI] = useState(0); const [n, setN] = useState(0); const [del, setDel] = useState(false)
  useEffect(() => { setI(0); setN(0); setDel(false) }, [lang])
  useEffect(() => {
    if (reduce) return
    const full = list[i % list.length]; let id: number
    if (!del && n < full.length) id = window.setTimeout(() => setN(n + 1), 55 + Math.random() * 55)
    else if (!del) id = window.setTimeout(() => setDel(true), 2000)
    else if (n > 0) id = window.setTimeout(() => setN(n - 1), 24)
    else id = window.setTimeout(() => { setDel(false); setI(i + 1) }, 450)
    return () => clearTimeout(id)
  }, [n, del, i, list, reduce])
  const text = reduce ? list[0] : list[i % list.length].slice(0, n)
  return (
    <h1 className="mt-4 flex min-h-[4.5rem] items-start justify-center text-balance px-2 text-center text-2xl font-bold leading-[1.5] sm:min-h-[2.6rem] sm:text-3xl" aria-label={list[0]}>
      <span aria-hidden="true">{text}{!reduce && <span className="caret-bar" />}</span>
    </h1>
  )
}
