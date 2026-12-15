// Shared bits for the Admin panel (/admin): types, API helpers, small components, bilingual labels.
import { useState, type ReactNode } from 'react'

export interface Provider { id: string; name: string; baseUrl: string; enabled: boolean; keyHint?: string; apiKey?: string }
export interface MEntry { id: string; providerId: string; upstream: string; name: string; desc: string; tags: string[]; tier: '' | 'free' | 'paid'; locked: boolean; enabled: boolean; prompt: string; context?: number; order?: number }
export interface Ann { id: string; text: string; placements: string[]; freq: 'once' | 'always'; active: boolean; btnLabel: string; btnUrl: string; start: string; end: string }
export interface SiteCfg { maintenance?: { enabled?: boolean; message?: string }; accessCode?: string; tavilyKey?: string; image?: { enabled?: boolean; providerId?: string; model?: string; chatModel?: string }; maxTokens?: number; contextChars?: number; workspaceChars?: number }
export interface UserRow { id: string; username: string; display_name: string; role: string; disabled: boolean; disabled_until: string | null; disabled_note: string | null; created_at: string; requests30?: number; chars30?: number; lastSeen?: string }
export interface Snapshot { providers: Provider[]; models: MEntry[]; announcements: Ann[]; site: SiteCfg; prompt: string; env: Record<string, boolean>; actorId?: string }

export class AdminError extends Error { constructor(public code: string, public status: number, public detail?: string) { super(code) } }

export async function admGet(section: string): Promise<any> {
  const r = await fetch(`/api/admin?section=${section}`, { credentials: 'same-origin' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new AdminError(typeof j.error === 'string' ? j.error : 'server_error', r.status, typeof j.detail === 'string' ? j.detail : undefined)
  return j
}
export async function admPost(body: object): Promise<any> {
  const r = await fetch('/api/admin', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new AdminError(typeof j.error === 'string' ? j.error : 'server_error', r.status, typeof j.detail === 'string' ? j.detail : undefined)
  return j
}
/** Human-readable error line: localized base text + the real server detail (if any). */
export const errLine = (e: unknown, base: string): string => {
  const d = (e as AdminError)?.detail
  return d && typeof d === 'string' ? `${base} — ${d}` : base
}
export const uid = () => 'x' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)

// ---------------- bilingual labels (fa / en) ----------------
const FA: Record<string, string> = {
  title: 'پنل مدیریت نئو', openApp: 'رفتن به سایت', logout: 'خروج', save: 'ذخیره', saved: 'ذخیره شد', cancel: 'انصراف', delete: 'حذف', edit: 'ویرایش', add: 'افزودن', retry: 'تلاش مجدد', close: 'بستن', confirm: 'تایید', search: 'جستجو…',
  tabDash: 'داشبورد', tabModels: 'مدل‌ها', tabAnn: 'اعلان‌ها', tabPrompt: 'پرامپت', tabUsers: 'کاربران', tabSettings: 'تنظیمات', tabAudit: 'گزارش',
  loginTitle: 'ورود مدیر', loginPass: 'رمز پنل مدیریت', loginBtn: 'ورود', loginNoEnv: 'متغیر ADMIN_PASSWORD در ورسل تنظیم نشده است؛ می‌توانید با حساب مدیریتی (role=admin) وارد شوید یا متغیر را بسازید.', loginUser: 'نام کاربری', loginFail: 'رمز اشتباه است.', needDb: 'برای پنل مدیریت، اتصال Supabase لازم است (SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY).',
  req14: 'درخواست‌های ۱۴ روز', users: 'کاربران', convs: 'گفتگوها', msgs: 'پیام‌ها', active7: 'کاربران فعال ۷ روز', reqByDay: 'درخواست‌ها به تفکیک روز', topModels: 'پرکاربردترین مدل‌ها', noData: 'هنوز داده‌ای نیست',
  providers: 'ارائه‌دهنده‌ها (API Base + Key)', provAdd: 'افزودن ارائه‌دهنده', provName: 'نام', provBase: 'آدرس Base URL', provKey: 'کلید API', provEnabled: 'فعال', provTest: 'تست اتصال', provOk: 'متصل — {n} مدل', provFail: 'اتصال ناموفق', provKeepKey: 'برای حفظ کلید ذخیره‌شده، جای آن را خالی بگذارید.', provCount: '{n} ارائه‌دهنده',
  modelsList: 'مدل‌های نمایش‌داده‌شده به کاربران', modelAdd: 'افزودن مدل', modelFromUp: 'انتخاب از ارائه‌دهنده', modelUpstream: 'شناسه واقعی مدل', modelName: 'نام نمایشی', modelDesc: 'متن زیر مدل', modelTier: 'نوع', tierFree: 'رایگان', tierPaid: 'پولی', tierNone: 'بدون برچسب', modelTags: 'برچسب‌ها (با ویرگول)', modelLocked: 'قفل', modelEnabled: 'نمایش به کاربران', modelPrompt: 'پرامپت اختصاصی (خالی = از پرامپت اصلی پیروی می‌کند)', modelPromptNote: 'اگر بنویسید، مدل کاملاً از این پرامپت پیروی می‌کند و پرامپت اصلی برایش نادیده گرفته می‌شود (قوانین نمایش همیشه اضافه می‌شوند).', modelCopy: 'کپی مدل', modelDelete: 'حذف', modelDirty: 'تغییرات ذخیره‌نشده دارند', noProviders: 'اول یک ارائه‌دهنده بسازید.', manualId: 'افزودن دستی شناسه',
  annAdd: 'اعلان جدید', annText: 'متن اعلان (Markdown، هایلایت رنگی {{green|متن}} و آیکون‌ها ✅ و کالوت > [!tip] پشتیبانی می‌شود)', annPlacements: 'محل نمایش', annStart: 'نمایش در استارت', annChatTop: 'بالای چت', annChatEmpty: 'صفحه خالی چت', annSidebar: 'کارت سایدبار', annLogin: 'صفحه ورود', annFreq: 'تکرار', annOnce: 'فقط یک‌بار (با دکمه «دیگر نشان نده»)', annAlways: 'هر بار ورود', annActive: 'فعال', annBtn: 'دکمه (اختیاری)', annBtnLabel: 'متن دکمه', annBtnUrl: 'لینک دکمه', annFrom: 'شروع نمایش', annTo: 'پایان نمایش', annPreview: 'پیش‌نمایش',
  promptTitle: 'پرامپت اصلی (سراسری)', promptDesc: 'این متن جایگزین پرامپت داخلی می‌شود. اگر خالی بماند پرامپت پیش‌فرض استفاده می‌شود. قوانین نمایش (هایلایت، جدول، زیپ و…) همیشه به آن اضافه می‌شوند.', promptEmpty: 'بازگشت به پرامپت پیش‌فرض', promptChars: '{n} کاراکتر', promptDefaultHint: 'متن پیش‌فرض داخلی در server/ai/system-prompt.js قرار دارد و به‌عنوان جایگزین عمل می‌کند.',
  usersTitle: 'کاربران', userDisablePerm: 'غیرفعال دائمی', userDisableTemp: 'غیرفعال تا تاریخ', userEnable: 'فعال‌سازی', userMakeAdmin: 'ارتقا به مدیر', userDemote: 'سلب مدیریت', userDelete: 'حذف حساب', userDisabled: 'غیرفعال', userUntil: 'تا {d}', userLast: 'آخرین فعالیت', userReq30: 'درخواست ۳۰ روز', userNone: 'کاربری یافت نشد', userSelf: 'این کار خودتان است', userTempUntil: 'تاریخ', userAdmin: 'مدیر', userActive: 'فعال',
  setTitle: 'تنظیمات سایت', setMaintenance: 'حالت تعمیر', setMaintMsg: 'متن حالت تعمیر', setAccess: 'کد دسترسی (خالی = خاموش)', setTavily: 'کلید Tavily (جستجوی وب)', setImage: 'ساخت تصویر', setImgModel: 'مدل تصویر (/images/generations)', setImgChat: 'مدل چت با خروجی تصویر', setImgProv: 'ارائه‌دهنده تصویر', setImgEnabled: 'فعال', setTokens: 'حداکثر توکن خروجی', setContext: 'بودجه کاراکتر تاریخچه', setWs: 'بودجه کاراکتر ورک‌اسپیس', setEnvHint: 'پس از ذخیره این مقادیر در پنل، این متغیرهای ورسل دیگر لازم نیستند:',
  auditTitle: 'گزارش فعالیت مدیران', auditNone: 'گزارشی نیست',
  langToggle: 'EN', dirty: 'ذخیره نشده', none: '—'
}
const EN: Record<string, string> = {
  title: 'Neo Admin Panel', openApp: 'Open app', logout: 'Sign out', save: 'Save', saved: 'Saved', cancel: 'Cancel', delete: 'Delete', edit: 'Edit', add: 'Add', retry: 'Retry', close: 'Close', confirm: 'Confirm', search: 'Search…',
  tabDash: 'Dashboard', tabModels: 'Models', tabAnn: 'Announcements', tabPrompt: 'Prompt', tabUsers: 'Users', tabSettings: 'Settings', tabAudit: 'Audit log',
  loginTitle: 'Admin login', loginPass: 'Admin panel password', loginBtn: 'Sign in', loginNoEnv: 'ADMIN_PASSWORD is not set in Vercel; sign in with an admin-role account or add the variable.', loginUser: 'Username', loginFail: 'Wrong password.', needDb: 'The admin panel needs the Supabase connection (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).',
  req14: 'Requests (14 days)', users: 'Users', convs: 'Conversations', msgs: 'Messages', active7: 'Active users (7d)', reqByDay: 'Requests per day', topModels: 'Most used models', noData: 'No data yet',
  providers: 'Providers (API base + key)', provAdd: 'Add provider', provName: 'Name', provBase: 'Base URL', provKey: 'API key', provEnabled: 'Enabled', provTest: 'Test connection', provOk: 'Connected — {n} models', provFail: 'Connection failed', provKeepKey: 'Leave the key empty to keep the stored one.', provCount: '{n} providers',
  modelsList: 'Models shown to users', modelAdd: 'Add model', modelFromUp: 'Pick from provider', modelUpstream: 'Real model ID', modelName: 'Display name', modelDesc: 'Sub-text', modelTier: 'Tier', tierFree: 'Free', tierPaid: 'Paid', tierNone: 'No tag', modelTags: 'Tags (comma separated)', modelLocked: 'Locked', modelEnabled: 'Visible to users', modelPrompt: 'Model prompt (empty = follow the global prompt)', modelPromptNote: 'If set, this model follows ONLY this prompt; the global prompt is ignored for it (rendering rules are always appended).', modelCopy: 'Copy model', modelDelete: 'Delete', modelDirty: 'Unsaved changes', noProviders: 'Create a provider first.', manualId: 'Manual ID',
  annAdd: 'New announcement', annText: 'Text (Markdown, colour highlights {{green|text}}, icons ✅ and callouts > [!tip] are supported)', annPlacements: 'Placements', annStart: 'On startup', annChatTop: 'Chat top banner', annChatEmpty: 'Empty chat page', annSidebar: 'Sidebar card', annLogin: 'Login screen', annFreq: 'Frequency', annOnce: 'Once (with "don\'t show again")', annAlways: 'Every visit', annActive: 'Active', annBtn: 'Button (optional)', annBtnLabel: 'Button label', annBtnUrl: 'Button URL', annFrom: 'Show from', annTo: 'Show until', annPreview: 'Preview',
  promptTitle: 'Global system prompt', promptDesc: 'This text replaces the built-in prompt. Leave empty to use the default. Rendering rules (highlights, tables, zip…) are always appended.', promptEmpty: 'Reset to built-in default', promptChars: '{n} chars', promptDefaultHint: 'The built-in default lives in server/ai/system-prompt.js and acts as the fallback.',
  usersTitle: 'Users', userDisablePerm: 'Disable permanently', userDisableTemp: 'Disable until date', userEnable: 'Enable', userMakeAdmin: 'Make admin', userDemote: 'Remove admin', userDelete: 'Delete account', userDisabled: 'Disabled', userUntil: 'until {d}', userLast: 'Last activity', userReq30: 'Requests 30d', userNone: 'No users found', userSelf: 'This is you', userTempUntil: 'Date', userAdmin: 'Admin', userActive: 'Active',
  setTitle: 'Site settings', setMaintenance: 'Maintenance mode', setMaintMsg: 'Maintenance message', setAccess: 'Access code (empty = off)', setTavily: 'Tavily key (web search)', setImage: 'Image creation', setImgModel: 'Image model (/images/generations)', setImgChat: 'Chat model with image output', setImgProv: 'Image provider', setImgEnabled: 'Enabled', setTokens: 'Max output tokens', setContext: 'History character budget', setWs: 'Workspace character budget', setEnvHint: 'Once these are saved here, these Vercel variables are no longer needed:',
  auditTitle: 'Admin activity log', auditNone: 'Nothing logged',
  langToggle: 'FA', dirty: 'Unsaved', none: '—'
}
export const LANGS = { fa: FA, en: EN }
export type ALang = keyof typeof LANGS

export function useAdminLang(): [ALang, (l: ALang) => void] {
  const [lang, setLang] = useState<ALang>(() => {
    try { const s = JSON.parse(localStorage.getItem('neo.settings') || '{}'); if (s.lang === 'en') return 'en' } catch { /* default fa */ }
    try { return (localStorage.getItem('neo.adminLang') as ALang) || 'fa' } catch { return 'fa' }
  })
  const set = (l: ALang) => { setLang(l); try { localStorage.setItem('neo.adminLang', l) } catch { /* ignore */ } }
  return [lang, set]
}

// ---------------- tiny UI kit ----------------
export const Btn = ({ children, kind = 'line', ...p }: { children: ReactNode; kind?: 'primary' | 'line' | 'ghost' | 'danger' } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...p} className={`btn ${kind === 'primary' ? 'btn-primary' : kind === 'line' ? 'btn-line' : kind === 'danger' ? 'btn-line !border-err/60 !text-err' : 'btn-ghost'} ${p.className || ''}`}>{children}</button>
)
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block space-y-1.5"><span className="block text-sm font-medium text-ink">{label}</span>{children}{hint && <span className="block text-xs text-muted">{hint}</span>}</label>
}
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`input ${p.className || ''}`} />
export const Area = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={`input ${p.className || ''}`} />
export function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className="flex items-center gap-2 text-sm">
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'start-[1.125rem]' : 'start-0.5'}`} /></span>
      {label && <span className={on ? 'text-ink' : 'text-muted'}>{label}</span>}
    </button>
  )
}
export function BarChart({ data, height = 120 }: { data: { d: string; requests: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((x) => x.requests))
  return (
    <div className="flex items-end gap-1" style={{ height }} role="img" aria-label="chart">
      {data.map((x) => (
        <div key={x.d} className="group relative flex h-full flex-1 items-end">
          <div className="w-full rounded-t bg-accent/70 transition-all group-hover:bg-accent" style={{ height: `${Math.max(2, (x.requests / max) * 100)}%` }} />
          <span className="pointer-events-none absolute -top-6 start-1/2 z-10 -translate-x-1/2 rounded bg-elev px-1.5 py-0.5 text-[.6rem] text-ink opacity-0 group-hover:opacity-100">{x.requests}</span>
          <span className="pointer-events-none absolute -bottom-5 start-1/2 -translate-x-1/2 text-[.55rem] text-muted">{x.d.slice(5)}</span>
        </div>))}
    </div>
  )
}
export const num = (n: number) => new Intl.NumberFormat('en-US').format(n)
export const dateStr = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' }) : '—')
