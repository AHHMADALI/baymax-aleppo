# Dental Clinic OS — إصدار 2.3 (SQLite / Drizzle)

نظام إدارة وحجز مواعيد لعيادة أسنان، مبني على Next.js 14 وDrizzle ORM + ‎@libsql/client‎ فوق ملف SQLite (`DATABASE_URL=file:./dev.db`)، بدون أي قاعدة بيانات خارجية. طبقة `src/lib/db.ts` توفر واجهة متوافقة مع استدعاءات Prisma الأصلية فوق SQL مُعامَل (parameterized)، فبقيت كل الميزات والواجهة العربية كما هي. مجلد `prisma/` حُذف لتجنب الالتباس؛ نسخة من المخطط الأصلي محفوظة في `docs/legacy-prisma-schema.prisma.txt`، والرجوع إلى Supabase/PostgreSQL لاحقاً ممكن ببيانات اعتماد حقيقية توضع في لوحة الاستضافة فقط (لا تمر عبر المحادثة). هذا الإصدار مبني على آخر أرشيف متاح للمشروع مع الحفاظ على واجهة الموقع والداشبورد ومحرك الحجز الحالي، وإضافة طبقة مصادقة وإدارة أساسية.

## 1) ما الذي تم تطويره؟

### الأمان وتسجيل الدخول
- صفحة تسجيل دخول بالبريد وكلمة المرور.
- كلمات المرور مخزنة باستخدام bcrypt مع cost factor 12.
- جلسة JWT موقعة باستخدام `jose` داخل Cookie من نوع HttpOnly وSameSite=Lax، وSecure في بيئة الإنتاج، وصلاحية 8 ساعات.
- حماية مسارات `/dashboard/*` عبر Middleware.
- تحقق صلاحيات إضافي داخل Server Actions والصفحات الحساسة؛ لا يعتمد النظام على إخفاء الروابط فقط.
- الأدوار المتاحة حالياً: `owner` و`admin` و`receptionist`.
- إنشاء وتعطيل حسابات الموظفين من صفحة الفريق (المالك فقط).
- لا يوجد تسجيل عام مفتوح؛ الحساب الأول ينشأ من متغيرات البيئة.

### الحجز وإدارة البيانات
- استمرار صفحات المرضى والأطباء والخدمات والمواعيد والأوقات.
- منع حذف المريض أو الطبيب أو الخدمة إذا كان مرتبطاً بسجل مواعيد، لحماية السجل التاريخي.
- تحقق من بيانات الحجز اليدوي والتأكد أن الطبيب يقدم الخدمة.
- منع تعارض المواعيد للطبيب نفسه داخل معاملة قاعدة بيانات واحدة مع فحص التعارض وقفل الـ Slot.
- تحديث حجز البوت ضمن معاملة واحدة وقفل الـ Slot قبل إنشاء الموعد.
- حفظ جلسات محادثة الحجز في قاعدة البيانات مع انتهاء صلاحية بعد 30 دقيقة، بدلاً من الاعتماد على ذاكرة السيرفر فقط.
- حفظ هوية جلسة زائر الموقع محلياً ليستطيع متابعة المحادثة بعد تحديث الصفحة.

### لوحة الإدارة والتصميم
- الإبقاء على الواجهة المتجاوبة الحالية.
- شريط تنقل سفلي للجوال يحتوي الأقسام الرئيسية فقط، مع قائمة جانبية كاملة على الشاشات الكبيرة.
- زر تسجيل خروج فعلي ينهي جلسة الدخول.
- صفحة إعدادات لاسم العيادة ومعلومات الاتصال والعنوان ورابط الخريطة والمنطقة الزمنية.
- إدارة أوقات الدوام الأسبوعية، وتظهر على صفحة الموقع.
- صفحة إدارة الفريق.
- سجل عمليات إدارية Audit Log للعمليات المضافة ضمن هذا الإصدار.
- إعداد هوية كل نشر من متغيرات البيئة وملف `src/config/clinic.config.ts`، من دون وضع أسرار في ملفات الواجهة.

### قنوات الحجز
- الإبقاء على Chatbot وTelegram وWhatsApp.
- Telegram يستخدم ترويسة `X-Telegram-Bot-Api-Secret-Token` بدلاً من وضع التوكن في Query String.
- WhatsApp يتحقق من توقيع Twilio قبل معالجة الطلب.
- حد أولي للطلبات على Chatbot العام.

## 2) بنية النشر التجاري

القرار المعتمد لهذا المنتج هو نسخة مستقلة لكل عيادة:
- مشروع استضافة مستقل.
- قاعدة بيانات مستقلة لكل عيادة (ملف SQLite أو Turso).
- دومين مستقل.
- إعدادات وهوية مستقلة لكل نشر.

احتفظ بمستودع Core واحد، وأنشئ إعدادات ومتغيرات بيئة منفصلة لكل عميل. لا تنسخ تعديلات عشوائية بين النسخ؛ اعتمد إصدارات Git tags عند إصدار تحديث جديد.

## 3) المتطلبات

- Node.js 20 LTS أو أحدث.
- لا حاجة لقاعدة بيانات خارجية: SQLite مدمج عبر libSQL. لاحقاً يمكن وضع رابط Turso (`libsql://...`) في `DATABASE_URL` للاستمرارية.
- حساب استضافة يدعم Next.js وبيئة Node.js.
- دومين HTTPS في الإنتاج.

## 4) التشغيل لأول مرة

1. فك ضغط المشروع.
2. انسخ `.env.example` إلى `.env` وعدّل `AUTH_SECRET` (على Linux/macOS: `openssl rand -base64 48`) وبيانات المالك `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
3. نفّذ:

```bash
npm install --no-audit --ignore-scripts
npm run build
npm run start
```

عند إقلاع السيرفر (`src/instrumentation.ts` + `src/lib/seed.ts`) تُنشأ الجداول إن لم توجد، وتُزرع إعدادات العيادة وأوقات الدوام وحساب المالك وبيانات تجريبية (أطباء/خدمات/مرضى/مواعيد) وأوقات حجز لسبعة أيام قادمة إن كانت القاعدة فارغة. لذلك يعمل النظام مباشرة حتى على استضافة ذات قرص مؤقت (ephemeral) — لكن البيانات تُعاد زراعتها عند كل إعادة تشغيل للحاوية، فلا تعتمد عليه لبيانات حقيقية قبل ربط قاعدة دائمة (Turso أو قرص ثابت).
للتطوير المحلي: `npm run db:init` مرة واحدة ثم `npm run dev`.
حساب الدخول التجريبي الافتراضي: `owner@baymax.local` / `BaymaxDemo2026!` — غيّره فوراً في أي نشر حقيقي (`npm run admin:create` بعد تعديل متغيرات البيئة).

## 5) إعداد Telegram وWhatsApp

### Telegram
- ضع `TELEGRAM_BOT_TOKEN`.
- ضع `TELEGRAM_WEBHOOK_URL` كرابط HTTPS كامل ينتهي بـ `/api/telegram`.
- ضع قيمة عشوائية في `TELEGRAM_WEBHOOK_SECRET` (أحرف وأرقام وشرطة وشرطة سفلية، وبطول مناسب).
- بعد النشر افتح مرة واحدة: `https://YOUR-DOMAIN/api/telegram?setup=1`.
- لا تشارك رابط إعداد الـ webhook أو أسرار البوت.

### WhatsApp عبر Twilio
- ضع `WHATSAPP_AUTH_TOKEN` و`WHATSAPP_ACCOUNT_SID` و`WHATSAPP_FROM`.
- ضع `WHATSAPP_WEBHOOK_URL` مطابقاً تماماً للرابط الذي تضبطه في Twilio.
- اضبط Webhook الوارد في Twilio على `POST https://YOUR-DOMAIN/api/whatsapp`.

## 6) تخصيص هوية كل عيادة

تعديل متغيرات البيئة الخاصة بكل نشر:
- `NEXT_PUBLIC_CLINIC_NAME`
- `NEXT_PUBLIC_CLINIC_TAGLINE`
- `NEXT_PUBLIC_CLINIC_LOGO`
- `NEXT_PUBLIC_BRAND_COLOR`
- `NEXT_PUBLIC_BACKGROUND_COLOR`
- `NEXT_PUBLIC_CLINIC_TIMEZONE`

اسم العيادة والوصف والشعار والألوان والخلفية يتم التحكم بها أنت من متغيرات البيئة وملف الإعدادات فقط، ولا توجد واجهة للعميل لتغيير الهوية. رقم الهاتف والعنوان ورابط الخريطة والمنطقة الزمنية وساعات الدوام تُدار من لوحة الإدارة. لا تضع `AUTH_SECRET` أو مفاتيح Twilio أو Telegram ضمن `NEXT_PUBLIC_*` أو ضمن كود الواجهة.

## 7) قاعدة البيانات

القاعدة ملف SQLite واحد (`dev.db` افتراضياً) عبر Drizzle + ‎@libsql/client‎. التواريخ تُحفظ نص ISO وتُرجع كـ `Date`، والقيم المنطقية 0/1. أقفال PostgreSQL الاستشارية (`pg_advisory_xact_lock`) أصبحت بلا أثر لأن SQLite كاتب-واحد والمعاملة + فحص تعارض المواعيد يوفران الضمان نفسه. للنسخ الاحتياطي انسخ ملف `dev.db` ومجلد `private/clinical-files` معاً. للاستمرارية على استضافة مؤقتة القرص، ضع رابط Turso في `DATABASE_URL`.

## 8) ملاحظات أمنية وتشغيلية قبل البيع

هذه نسخة تطوير متقدمة وليست شهادة جاهزية إنتاجية نهائية. قبل تسليمها لعيادة حقيقية يجب إجراء اختبار فعلي على بيئة staging، خصوصاً:
- مراجعة صلاحيات كل صفحة وكل Server Action حسب الدور، وإضافة ربط حساب الطبيب بسجل الطبيب إذا أردت حساباً مستقلاً للطبيب.
- استكمال سياسة حماية محاولات تسجيل الدخول وRate Limiting باستخدام Redis أو خدمة مركزية؛ المحدد الموجود على Chatbot حالياً داخل ذاكرة العملية، لذلك لا يكفي وحده عند تعدد النسخ أو الخوادم.
- إضافة MFA واستعادة كلمة المرور وتدوير الجلسات عند تغيير كلمة المرور.
- إضافة سياسة نسخ احتياطي مجدولة واختبار استعادة النسخة فعلياً.
- مراقبة أخطاء الإنتاج، وتسجيل محاولات الدخول الفاشلة، وإضافة تنبيهات تشغيلية.
- جلسات محادثة الحجز أصبحت دائمة في قاعدة البيانات، لكن يلزم إعداد مهمة دورية لحذف الجلسات المنتهية.
- يجب مراجعة إعدادات الخصوصية والاحتفاظ ببيانات المرضى وفق قوانين البلد الذي تعمل فيه العيادة.
- اختبار توقيع Twilio على عنوان الإنتاج الفعلي، لأن اختلاف البروتوكول أو الدومين خلف Proxy قد يؤدي إلى فشل التحقق.

## 9) الملفات المهمة

- `src/lib/auth/session.ts` — الجلسات والصلاحيات وسجل العمليات.
- `src/app/login/` — تسجيل الدخول والخروج.
- `middleware.ts` — حماية مسارات لوحة الإدارة.
- `src/app/dashboard/actions.ts` — عمليات المرضى والأطباء والخدمات والمواعيد والأوقات.
- `src/app/dashboard/settings/` — بيانات العيادة وأوقات الدوام.
- `src/app/dashboard/team/` — إدارة حسابات الفريق.
- `src/app/dashboard/audit/` — سجل العمليات.
- `src/lib/booking.ts` — محرك الحجز الموحد.
- `src/lib/db.ts` — طبقة قاعدة البيانات (Drizzle/libSQL + واجهة متوافقة مع Prisma).
- `scripts/init-db.mjs` — إنشاء الجداول والزرع التجريبي.
- `scripts/create-admin.mjs` — إنشاء/إعادة تعيين حساب المالك.
- `docs/legacy-prisma-schema.prisma.txt` — نسخة المخطط الأصلي (مرجع فقط).

---

**الإصدار:** 2.3.0  
**قاعدة البيانات:** SQLite عبر Drizzle + ‎@libsql/client‎  
**الواجهة:** Next.js 14 + React 18  
**المصادقة:** JWT HttpOnly Cookie + bcrypt

## Dental chart (v2.1)
The dashboard now includes `/dashboard/dental-chart`: an interactive 2D FDI odontogram for permanent and primary teeth. Select a patient, select a tooth, and record a finding, surface, status, and clinician note. Each entry is stored in the patient-linked clinical history. Tables are created automatically on server start. Only owner, admin, and doctor roles can create or delete dental findings. The diagram is a documentation aid and must not be treated as an automated diagnosis.

## Dental product gap analysis
See `docs/DENTAL_FEATURE_ROADMAP.md` for a benchmark-based feature audit and prioritized roadmap covering periodontal charting, treatment plans, clinical notes, medical history, X-ray/image storage, prescriptions, consent, patient portal, reminders, billing, inventory and clinic operations. Clinical findings are intentionally not hard-deleted in this version; future corrections should be implemented as auditable amendments.

## وكيل الحجز بالذكاء الاصطناعي (v2.2)
- تم ربط مساعد الموقع وTelegram وWhatsApp بوكيل Gemini بدلاً من تدفق الأسئلة الثابت.
- يفهم الرسائل الطبيعية، ويستعلم من قاعدة بيانات العيادة عن الخدمات والأطباء والأوقات الفعلية.
- يحضّر ملخص الحجز أولاً، ولا ينشئ الموعد إلا بعد تأكيد صريح من المريض.
- ينفذ الحجز عبر وظائف خادمية محددة مع إعادة التحقق من الطبيب والخدمة والوقت وقفل قاعدة البيانات لمنع الحجز المزدوج.
- لا يقدم تشخيصاً طبياً، ويمكنه تحويل الحالات التي تحتاج موظفاً للاستقبال.

### إعداد Gemini
1. أنشئ مفتاح API من Google AI Studio.
2. ضعه في `GEMINI_API_KEY` داخل `.env` (على السيرفر فقط، ولا تضعه في `NEXT_PUBLIC_*`).
3. اختر الموديل في `GEMINI_MODEL`، والقيمة الافتراضية `gemini-3.8-flash`.
4. أعد تشغيل التطبيق. إذا لم تضع المفتاح، يعود النظام مؤقتاً إلى تدفق الحجز التقليدي حتى لا تتوقف الحجوزات.

### أدوات الوكيل
`get_clinic_info`, `list_services`, `list_doctors`, `find_available_slots`, `prepare_booking`, `confirm_pending_booking`.

المحادثات تحفظ في جدول `BookingSession` وتنتهي بعد 30 دقيقة من آخر تحديث. قبل الإنتاج اختبر العربية واللهجات، الأوقات الصيفية/الشتوية، حدود المعدل، حالات انقطاع Gemini، وتأكيد الحجز المتزامن.


## Clinical essentials (v2.3)
- Treatment plans are available at `/dashboard/treatment-plans` and are restricted to owner/admin/doctor roles. Each procedure stores its tooth, surface, fee, dentist, planned sessions, completed sessions and status.
- Patient images and PDFs are available at `/dashboard/imaging`. Uploads are restricted to owner/admin/doctor, limited to 15 MB, signature-checked, and stored outside `public/`.
- Set `CLINICAL_FILES_DIR` to a persistent private directory on the clinic server. Back up this directory together with the SQLite database file; database backups alone do not contain the uploaded images. Do not deploy local-disk storage to an ephemeral/serverless filesystem.
- The five odontogram surfaces are O (occlusal), M (mesial), D (distal), B (buccal) and L (lingual/palatal), plus whole tooth. A clinician must verify every finding.

### Database setup
No migration step: on server start (`src/instrumentation.ts`) all tables are created and demo data is seeded if the database is empty; `scripts/init-db.mjs` does the same for local runs.
