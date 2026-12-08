# 𝙽𝚎𝚘 𝙰𝚒 | هوش‌مصنوعی نئو

دستیار و پلتفرم عامل هوشمند — React + TypeScript + Vite + Tailwind + Framer Motion، آماده‌ی استقرار روی Vercel.
Premium AI assistant & agent workspace. Your API key stays on the server (Vercel Functions) and never reaches the browser.

## اجرا روی کامپیوتر / Run locally
```bash
npm install
cp .env.example .env.local    # fill AI_API_KEY
npm i -g vercel               # needed so /api functions run locally
vercel dev                    # open the printed URL
```
(`npm run dev` فقط فرانت‌اند را اجرا می‌کند و `/api` کار نمی‌کند؛ از `vercel dev` استفاده کنید.)

## استقرار روی Vercel / Deploy
1. پروژه را در GitHub آپلود کنید (`git init && git add . && git commit -m init`, سپس push به یک ریپوی جدید).
2. در vercel.com → **Add New → Project** → ریپو را Import کنید. Framework: **Vite** (خودکار تشخیص داده می‌شود).
3. قبل از Deploy، در **Environment Variables** اضافه کنید:
   - `AI_API_KEY` = کلید API شما (**بدون** پیشوند `VITE_`)
   - `AI_BASE_URL` = مثلا `https://api.openai.com/v1` (هر ارائه‌دهنده‌ی سازگار با OpenAI: OpenRouter، Groq، DeepSeek، …)
   - `AI_PROVIDER_NAME` = نام نمایشی (اختیاری)
   - `ACCESS_CODE` = یک رمز دلخواه (اختیاری ولی **قویا توصیه می‌شود** تا دیگران از اعتبار شما مصرف نکنند؛ بعدش در Settings → API Configuration وارد کنید)
4. **Deploy** را بزنید. بعد از هر تغییر در Environment Variables باید Redeploy کنید.
5. اگر لیست مدل‌ها خالی بود: Settings → API Configuration وضعیت و پیام خطا را نشان می‌دهد.

## ساختار / Structure
- `api/chat.ts` — streaming proxy, validation, error handling · `api/models.ts` — loads models from the provider (nothing hardcoded)
- `src/` — UI: Chat, Agent, History, Models, Prompts, Settings, Role, About
- `public/` — favicon.svg, PNG icons, `lottie/` (your TGS pack converted to Lottie JSON, recolored mint)

## یادداشت‌ها / Notes
- Files are parsed in the browser (PDF/DOCX/text); a file is only sent if its status is **Ready**. Images need a vision-capable model and are not kept after reload (localStorage size).
- Agent mode = plan → execute steps → final result, all real model calls. No external tools are connected, and the UI says so.
- Chats and settings live in localStorage of each visitor's browser.
