import { Bot, FileText, Github, Globe, Instagram, Lock, MessageSquare, Search, Send, Twitter, Youtube, type LucideIcon } from 'lucide-react'
import { useApp } from '../store'
import { Card, PageShell } from '../components/ui'
import { Mira } from '../components/Mira'
import { LEGAL } from '../lib/legal'

const env = import.meta.env as Record<string, string | undefined>
const LINKS: [string, string, LucideIcon][] = [['NEO_WEBSITE_URL', 'Website', Globe], ['NEO_TELEGRAM_URL', 'Telegram', Send], ['NEO_INSTAGRAM_URL', 'Instagram', Instagram], ['NEO_X_URL', 'X', Twitter], ['NEO_GITHUB_URL', 'GitHub', Github], ['NEO_YOUTUBE_URL', 'YouTube', Youtube], ['NEO_DISCORD_URL', 'Discord', MessageSquare]]
const validUrl = (u?: string) => { try { return !!u && /^https?:$/.test(new URL(u).protocol) } catch { return false } }

export function AboutPage() {
  const { lang, t } = useApp(); const fa = lang === 'fa'
  const feats: [LucideIcon, string, string][] = fa ? [
    [MessageSquare, 'گفتگوی هوشمند', 'پاسخ‌های روان و دقیق با پشتیبانی از Markdown و کد، ویرایش و ارسال مجدد پیام‌ها و فایل‌های قابل‌دانلود.'],
    [Bot, 'ایجنت', 'هدف شما را به مرحله‌ها تقسیم می‌کند، در وب جست‌وجو می‌کند و نتیجه‌ی نهایی را همراه با منابع ارائه می‌دهد.'],
    [Search, 'اطلاعات به‌روز', 'جست‌وجوی وب با نمایش منابع و ارجاع، و آگاهی از تاریخ و ساعت.'],
    [FileText, 'پردازش فایل', 'خواندن PDF، DOCX، متن، CSV، JSON و کد، و تصاویر برای مدل‌های بینایی.'],
    [Lock, 'امنیت و حریم خصوصی', 'کلیدهای سرویس هرگز به مرورگر نمی‌رسند و پیش‌نمایش کدها در محیط ایزوله اجرا می‌شود.']
  ] : [
    [MessageSquare, 'Intelligent chat', 'Fluent, accurate answers with Markdown and code, message editing, regeneration and downloadable files.'],
    [Bot, 'Agent', 'Breaks your goal into steps, researches the web and delivers a final result with sources.'],
    [Search, 'Up-to-date answers', 'Web search with visible sources and citations, plus awareness of the current date and time.'],
    [FileText, 'File understanding', 'Read PDF, DOCX, text, CSV, JSON and code files, plus images for vision-capable models.'],
    [Lock, 'Security & privacy', 'Service keys never reach your browser, and code previews run in an isolated sandbox.']
  ]
  const links = LINKS.filter(([k]) => validUrl(env[k]))
  return (
    <PageShell title={t('about')}>
      <Card className="mb-4 flex flex-col items-center gap-3 py-10 text-center">
        <Mira name="welcome" size={96} />
        <div className="text-xl font-semibold" dir="ltr">𝙽𝚎𝚘 𝙰𝚒</div><div className="-mt-2 text-sm text-mint">هوش مصنوعی نئو</div>
        <p className="max-w-lg text-sm leading-7 text-muted">{fa ? 'نئو دستیار هوش مصنوعی شما برای نوشتن، تحلیل، برنامه‌نویسی و پژوهش است؛ سریع، دقیق و قابل‌اعتماد.' : 'Neo is your AI assistant for writing, analysis, coding and research — fast, precise and dependable.'}</p>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">{feats.map(([I, h, d]) => (
        <Card key={h} className="!p-4"><div className="mb-2 flex items-center gap-2 font-semibold"><I size={18} className="text-accent2" />{h}</div><p className="text-sm leading-7 text-muted">{d}</p></Card>
      ))}</div>
      <div className="mt-5 space-y-2">{LEGAL[lang].map(([h, items]) => (
        <details key={h} className="group rounded-2xl border border-line bg-card px-4 py-3">
          <summary className="cursor-pointer list-none text-sm font-semibold marker:hidden">{h}</summary>
          <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm leading-7 text-muted">{items.map((x) => <li key={x}>{x}</li>)}</ul>
        </details>
      ))}</div>
      {links.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{links.map(([k, n, I]) => <a key={k} href={env[k]} target="_blank" rel="noopener noreferrer" className="btn btn-line"><I size={16} />{n}</a>)}</div>}
    </PageShell>
  )
}
