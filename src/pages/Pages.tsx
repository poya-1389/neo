import { Bot, FileText, Github, Globe, Instagram, Lock, MessageSquare, Search, Send, Twitter, Youtube, type LucideIcon } from 'lucide-react'
import { useApp } from '../store'
import { Card, PageShell } from '../components/ui'
import { Mira } from '../components/Mira'

const env = import.meta.env as Record<string, string | undefined>
const LINKS: [string, string, LucideIcon][] = [['NEO_WEBSITE_URL', 'Website', Globe], ['NEO_TELEGRAM_URL', 'Telegram', Send], ['NEO_INSTAGRAM_URL', 'Instagram', Instagram], ['NEO_X_URL', 'X', Twitter], ['NEO_GITHUB_URL', 'GitHub', Github], ['NEO_YOUTUBE_URL', 'YouTube', Youtube], ['NEO_DISCORD_URL', 'Discord', MessageSquare]]
const validUrl = (u?: string) => { try { return !!u && /^https?:$/.test(new URL(u).protocol) } catch { return false } }

const LEGAL: Record<'fa' | 'en', [string, string[]][]> = {
  fa: [
    ['شرایط استفاده', ['نئو یک دستیار هوش مصنوعی است و پاسخ‌های آن ممکن است ناقص یا نادرست باشد. پیش از تصمیم‌های مهم پزشکی، حقوقی یا مالی، اطلاعات را از منابع معتبر راستی‌آزمایی کنید.', 'مسئولیت محتوایی که وارد می‌کنید و نحوه‌ی استفاده از خروجی‌ها با شماست.', 'استفاده‌ی غیرقانونی، آسیب‌زدن به دیگران، تلاش برای نفوذ یا سوءاستفاده از سرویس و ارسال هرزنامه ممنوع است.', 'ما ممکن است ویژگی‌ها را تغییر دهیم یا دسترسی کاربرانی که قوانین را نقض می‌کنند محدود کنیم.']],
    ['حریم خصوصی', ['پیام‌ها و فایل‌های پیوست‌شده برای تولید پاسخ به ارائه‌دهنده‌ی مدل هوش مصنوعی ارسال می‌شوند. هنگام استفاده از جست‌وجوی وب یا Agent، عبارت‌های جست‌وجو به سرویس جست‌وجو ارسال می‌شود.', 'فایل‌ها در مرورگر شما پردازش می‌شوند و فقط در صورت پیوست‌کردن همراه پیام ارسال می‌شوند.', 'گفتگوها در حال حاضر روی همین دستگاه ذخیره می‌شوند. اطلاعات شما فروخته نمی‌شود.', 'در هر زمان می‌توانید گفتگوها را از بخش تنظیمات پاک کنید.']],
    ['قوانین استفاده‌ی منصفانه', ['برای حفظ کیفیت سرویس، تعداد درخواست‌ها در بازه‌ی زمانی محدود است.', 'از ارسال اطلاعات حساس مانند رمز عبور یا شماره‌ی کارت در گفتگو خودداری کنید.']]
  ],
  en: [
    ['Terms of Use', ['Neo is an AI assistant and its answers may be incomplete or inaccurate. Verify important medical, legal or financial information with reliable sources.', 'You are responsible for the content you submit and how you use the results.', 'Illegal use, harming others, attempting to break into or abuse the service, and spam are prohibited.', 'We may change features or restrict access for users who violate these rules.']],
    ['Privacy', ['Your messages and attached files are sent to the AI model provider to generate answers. When web search or Agent is used, search queries are sent to the search provider.', 'Files are processed in your browser and are only sent if you attach them to a message.', 'Conversations are currently stored on this device. Your data is not sold.', 'You can delete your conversations at any time from Settings.']],
    ['Fair use', ['Requests are rate-limited to keep the service reliable for everyone.', 'Do not share sensitive information such as passwords or card numbers in a conversation.']]
  ]
}

export function AboutPage() {
  const { lang, t } = useApp(); const fa = lang === 'fa'
  const feats: [LucideIcon, string, string][] = fa ? [
    [MessageSquare, 'گفتگوی هوشمند', 'پاسخ‌های روان و دقیق با پشتیبانی از Markdown و کد، ویرایش و ارسال مجدد پیام‌ها و فایل‌های قابل‌دانلود.'],
    [Bot, 'Agent', 'هدف شما را به مرحله‌ها تقسیم می‌کند، در وب جست‌وجو می‌کند و نتیجه‌ی نهایی را همراه با منابع ارائه می‌دهد.'],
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
