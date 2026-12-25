# Dental Clinic OS — إصدار التطوير 2.2

نظام إدارة وحجز مواعيد لعيادة أسنان، مبني على Next.js 14 وPrisma وPostgreSQL (Supabase مناسب كمزوّد PostgreSQL). هذا الإصدار مبني على آخر أرشيف متاح للمشروع مع الحفاظ على واجهة الموقع والداشبورد ومحرك الحجز الحالي، وإضافة طبقة مصادقة وإدارة أساسية.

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
- منع تعارض المواعيد للطبيب نفسه باستخدام PostgreSQL transaction advisory lock.
- تحديث حجز البوت ضمن معاملة واحدة وقفل الـ Slot قبل إنشاء الموعد.
- حفظ جلسات محادثة الحجز في PostgreSQL مع انتهاء صلاحية بعد 30 دقيقة، بدلاً من الاعتماد على ذاكرة السيرفر فقط.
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
- قاعدة PostgreSQL مستقلة.
- دومين مستقل.
- إعدادات وهوية مستقلة لكل نشر.

احتفظ بمستودع Core واحد، وأنشئ إعدادات ومتغيرات بيئة منفصلة لكل عميل. لا تنسخ تعديلات عشوائية بين النسخ؛ اعتمد إصدارات Git tags عند إصدار تحديث جديد.

## 3) المتطلبات

- Node.js 20 LTS أو أحدث.
- PostgreSQL 14+ (يمكن استخدام Supabase PostgreSQL).
- حساب استضافة يدعم Next.js وبيئة Node.js.
- دومين HTTPS في الإنتاج.

## 4) التشغيل لأول مرة

1. فك ضغط المشروع.
2. انسخ `.env.example` إلى `.env`.
3. أنشئ مشروع PostgreSQL مستقل للعيادة في Supabase أو مزود آخر.
4. ضع عنوان الاتصال pooled في `DATABASE_URL` وعنوان الاتصال المباشر في `DIRECT_URL`.
5. أنشئ قيمة عشوائية طويلة لـ `AUTH_SECRET` (على Linux/macOS: `openssl rand -base64 48`).
6. أدخل بيانات المالك الأول في `ADMIN_NAME` و`ADMIN_EMAIL` و`ADMIN_PASSWORD`؛ كلمة المرور يجب ألا تقل عن 12 محرفاً.
7. نفّذ:

```bash
npm install
npx prisma generate
npm run db:deploy
npx prisma db seed
npm run admin:create
npm run build
npm run start
```

للتطوير المحلي استخدم `npm run dev` بدلاً من `npm run start`.

> لا تشغّل `prisma db push` فوق قاعدة بيانات فيها بيانات إنتاج. استخدم ملفات migrations، وخذ نسخة احتياطية قبل أي ترحيل.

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

اسم العيادة والوصف والشعار والألوان والخلفية يتم التحكم بها أنت من متغيرات البيئة وملف الإعدادات فقط، ولا توجد واجهة للعميل لتغيير الهوية. رقم الهاتف والعنوان ورابط الخريطة والمنطقة الزمنية وساعات الدوام تُدار من لوحة الإدارة. لا تضع `AUTH_SECRET` أو مفاتيح Supabase أو Twilio أو Telegram ضمن `NEXT_PUBLIC_*` أو ضمن كود الواجهة.

## 7) قاعدة البيانات وترحيل النسخة القديمة

النسخة السابقة كانت تستخدم SQLite. هذا الإصدار يستخدم PostgreSQL. لا يمكن تغيير `provider` فقط ثم توقع انتقال البيانات تلقائياً.

إذا كانت لديك بيانات فعلية في ملف SQLite القديم:
1. احتفظ بنسخة أصلية من مجلد المشروع وقاعدة SQLite.
2. لا تحذف ملف قاعدة البيانات القديمة.
3. صدّر البيانات من SQLite، ثم حوّلها واستوردها إلى PostgreSQL مع الحفاظ على العلاقات ومعرّفات السجلات.
4. تحقق من عدد المرضى والأطباء والخدمات والمواعيد والأوقات، ومن عدم وجود مواعيد مكررة.
5. اختبر نسخة Staging قبل تحويل الدومين للإنتاج.

أرشيف المشروع الذي تم استلامه هنا لم يتضمن ملف قاعدة بيانات SQLite فعلياً، لذلك لم أرفق ترحيلاً تلقائياً لبيانات غير موجودة.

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
- `prisma/schema.prisma` — مخطط PostgreSQL.
- `prisma/migrations/` — ترحيل قاعدة البيانات.
- `scripts/create-admin.ts` — إنشاء حساب المالك الأول.

---

**الإصدار:** 2.2.0-dev  
**قاعدة البيانات:** PostgreSQL  
**الواجهة:** Next.js 14 + React 18  
**المصادقة:** JWT HttpOnly Cookie + bcrypt

## Dental chart (v2.1)
The dashboard now includes `/dashboard/dental-chart`: an interactive 2D FDI odontogram for permanent and primary teeth. Select a patient, select a tooth, and record a finding, surface, status, and clinician note. Each entry is stored in the patient-linked clinical history. Apply the new migration with `npm run db:deploy` before using this feature. Only owner, admin, and doctor roles can create or delete dental findings. The diagram is a documentation aid and must not be treated as an automated diagnosis.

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
- Set `CLINICAL_FILES_DIR` to a persistent private directory on the clinic server. Back up this directory together with PostgreSQL; database backups alone do not contain the uploaded images. Do not deploy local-disk storage to an ephemeral/serverless filesystem.
- The five odontogram surfaces are O (occlusal), M (mesial), D (distal), B (buccal) and L (lingual/palatal), plus whole tooth. A clinician must verify every finding.

### Apply the new database migration
After backing up the PostgreSQL database, run `npx prisma migrate deploy` and then `npx prisma generate`. Existing patient, appointment and booking records are not rewritten by this migration.


## Security baseline (v2.5)

- Every clinic deployment has its own database, domain, environment secrets, and employee accounts. Do not share a database between clinics.
- Each employee has an individual account. Roles are `owner`, `admin`, `receptionist`, and `doctor`. Server actions and protected routes must enforce permissions; hiding UI controls is not authorization.
- Sessions are signed, HTTP-only, SameSite=Lax cookies. `sessionVersion` is checked against the database on every server-side session read. Deactivating an employee or resetting their password increments it and invalidates their existing sessions.
- Login attempts are limited to six failures per 15-minute window for an IP/email pair, followed by a 15-minute block. Configure the reverse proxy to overwrite `X-Forwarded-For`; do not trust client-supplied forwarding headers directly.
- Security headers include CSP, frame protection, MIME sniffing protection, referrer policy, permissions policy, and HSTS in production. Review CSP if adding external scripts, fonts, analytics, or image hosts.
- Secrets must remain in server-only environment variables. Never commit `.env` files or expose private clinical uploads under `public/`.

### Apply the security migration

Back up PostgreSQL first, then run `npx prisma migrate deploy` and `npx prisma generate`. Verify the migration on a staging database before production.

### Important verification limits

This source update is a security-hardening pass, not a penetration-test certificate. Before production, run dependency audit, Prisma validation, a production build, and manual authorization tests for every role and every API/Server Action. Verify TLS and proxy header configuration at the hosting layer.
