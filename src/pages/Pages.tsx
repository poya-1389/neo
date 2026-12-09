import { Bot, FileText, Globe, Github, Instagram, Lock, MessageSquare, Send, Twitter, Youtube, type LucideIcon } from 'lucide-react'
import { useApp } from '../store'
import { Card, PageShell } from '../components/ui'
import { Logo } from '../components/Logo'

const env = import.meta.env as Record<string, string | undefined>
const LINKS: [string, string, LucideIcon][] = [['NEO_WEBSITE_URL', 'Website', Globe], ['NEO_TELEGRAM_URL', 'Telegram', Send], ['NEO_INSTAGRAM_URL', 'Instagram', Instagram], ['NEO_X_URL', 'X', Twitter], ['NEO_GITHUB_URL', 'GitHub', Github], ['NEO_YOUTUBE_URL', 'YouTube', Youtube], ['NEO_DISCORD_URL', 'Discord', MessageSquare]]
const validUrl = (u?: string) => { try { return !!u && /^https?:$/.test(new URL(u).protocol) } catch { return false } }

export function AboutPage() {
  const { lang, t } = useApp(); const fa = lang === 'fa'
  const feats: [LucideIcon, string, string][] = fa ? [
    [MessageSquare, 'گفتگوی هوشمند', 'پاسخ‌های روان و دقیق با پشتیبانی از Markdown، کد و ویرایش و ارسال مجدد پیام‌ها.'],
    [Bot, 'حالت عامل', 'تقسیم یک هدف پیچیده به مرحله‌ها و پیشبرد گام‌به‌گام آن‌ها، همراه با نمایش پیشرفت کار.'],
    [FileText, 'پردازش فایل', 'خواندن PDF، DOCX، متن، CSV، JSON و کد، و همچنین تصاویر برای مدل‌های بینایی.'],
    [Lock, 'حریم خصوصی', 'کلیدهای سرویس هرگز به مرورگر نمی‌رسند و گفتگوهای شما در اختیار خودتان است.']
  ] : [
    [MessageSquare, 'Intelligent chat', 'Fluent, accurate answers with Markdown, code, message editing and regeneration.'],
    [Bot, 'Agent mode', 'Break a complex goal into steps and work through them, with visible progress.'],
    [FileText, 'File understanding', 'Read PDF, DOCX, text, CSV, JSON and code files, plus images for vision-capable models.'],
    [Lock, 'Privacy first', 'Service keys never reach your browser, and your conversations stay yours.']
  ]
  const links = LINKS.filter(([k]) => validUrl(env[k]))
  return (
    <PageShell title={t('about')}>
      <Card className="mb-4 flex flex-col items-center gap-3 py-10 text-center">
        <Logo size={72} animated />
        <div className="text-xl font-semibold" dir="ltr">𝙽𝚎𝚘 𝙰𝚒</div><div className="-mt-2 text-sm text-mint">هوش مصنوعی نئو</div>
        <p className="max-w-lg text-sm leading-7 text-muted">{fa ? 'نئو یک دستیار هوش مصنوعی برای نوشتن، تحلیل، برنامه‌نویسی و کاوش ایده‌هاست؛ سریع، دقیق و ساده.' : 'Neo is an AI assistant for writing, analysis, coding and exploring ideas — fast, precise and simple.'}</p>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">{feats.map(([I, h, d]) => (
        <Card key={h} className="!p-4"><div className="mb-2 flex items-center gap-2 font-semibold"><I size={18} className="text-accent2" />{h}</div><p className="text-sm leading-7 text-muted">{d}</p></Card>
      ))}</div>
      {links.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{links.map(([k, n, I]) => <a key={k} href={env[k]} target="_blank" rel="noopener noreferrer" className="btn btn-line"><I size={16} />{n}</a>)}</div>}
    </PageShell>
  )
}
