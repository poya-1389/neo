import type { Lang } from '../types'

export const LEGAL: Record<Lang, [string, string[]][]> = {
  fa: [
    ['شرایط استفاده', ['نئو یک دستیار هوش مصنوعی است و پاسخ‌های آن ممکن است ناقص یا نادرست باشد. پیش از تصمیم‌های مهم پزشکی، حقوقی یا مالی، اطلاعات را از منابع معتبر راستی‌آزمایی کنید.', 'مسئولیت محتوایی که وارد می‌کنید و نحوه‌ی استفاده از خروجی‌ها با شماست.', 'استفاده‌ی غیرقانونی، آسیب‌زدن به دیگران، تلاش برای نفوذ یا سوءاستفاده از سرویس و ارسال هرزنامه ممنوع است.', 'ما ممکن است ویژگی‌ها را تغییر دهیم یا دسترسی کاربرانی که قوانین را نقض می‌کنند محدود کنیم.']],
    ['حریم خصوصی', ['اطلاعات حساب شامل نام کاربری، نام نمایشی و تاریخ تولد است. رمز عبور هرگز به‌صورت متن ساده ذخیره نمی‌شود.', 'پیام‌ها و فایل‌های پیوست‌شده برای تولید پاسخ به ارائه‌دهنده‌ی مدل هوش مصنوعی ارسال می‌شوند. هنگام استفاده از جست‌وجوی وب یا ایجنت، عبارت‌های جست‌وجو به سرویس جست‌وجو ارسال می‌شود.', 'فایل‌ها در مرورگر شما پردازش می‌شوند و فقط در صورت پیوست‌کردن همراه پیام ارسال می‌شوند.', 'گفتگوهای شما به حساب شما وابسته‌اند و برای دیگران قابل‌مشاهده نیستند. اطلاعات شما فروخته نمی‌شود.', 'در هر زمان می‌توانید گفتگوها یا کل حساب خود را حذف کنید.']],
    ['استفاده‌ی منصفانه', ['برای حفظ کیفیت سرویس، تعداد درخواست‌ها در بازه‌ی زمانی محدود است.', 'از ارسال اطلاعات حساس مانند رمز عبور یا شماره‌ی کارت در گفتگو خودداری کنید.']]
  ],
  en: [
    ['Terms of Use', ['Neo is an AI assistant and its answers may be incomplete or inaccurate. Verify important medical, legal or financial information with reliable sources.', 'You are responsible for the content you submit and how you use the results.', 'Illegal use, harming others, attempting to break into or abuse the service, and spam are prohibited.', 'We may change features or restrict access for users who violate these rules.']],
    ['Privacy', ['Account data includes your username, display name and date of birth. Passwords are never stored in plain text.', 'Your messages and attached files are sent to the AI model provider to generate answers. When web search or Agent is used, search queries are sent to the search provider.', 'Files are processed in your browser and are only sent if you attach them to a message.', 'Your conversations belong to your account and are not visible to others. Your data is not sold.', 'You can delete your conversations or your entire account at any time.']],
    ['Fair use', ['Requests are rate-limited to keep the service reliable for everyone.', 'Do not share sensitive information such as passwords or card numbers in a conversation.']]
  ]
}
