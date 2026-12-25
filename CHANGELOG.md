# Changelog

## 2.2.0-dev — AI Booking Agent
- Added Gemini conversational booking agent with server-side function calling.
- Replaced scripted chat flow for website, Telegram and WhatsApp with the AI agent.
- Added live service, doctor and availability lookup tools.
- Added pending booking preview and explicit patient confirmation before appointment creation.
- Booking is revalidated transactionally to prevent double booking.
- Added GEMINI_API_KEY and GEMINI_MODEL environment settings.
- Kept the simple interactive dental chart from v2.1; no periodontal chart or advanced clinical modules added.

## 2.1.0-dev
- Added basic interactive FDI tooth chart.

## 2.3.0-dev — Clinical essentials
- Added patient-linked treatment plans and procedure items: tooth number, selected surface, procedure, fee, assigned dentist, planned/completed sessions, status and notes.
- Added private clinical image/document upload and authenticated viewing for panoramic X-rays, dental X-rays, intraoral photos and PDFs.
- Added upload validation: 15 MB limit, allow-listed MIME types and file signature checks; files are stored outside `public/` with restrictive permissions.
- Expanded odontogram surface selection to the five dental surfaces (O, M, D, B, L), plus whole tooth.
- Added patient shortcuts to odontogram, treatment plans and imaging.


## 2.4.0 — UI refinement & guided booking
- Added doctor portrait upload (JPG/PNG/WEBP, 2MB limit) and public doctor portraits.
- Added first-contact numeric start flow: patients send 1 to begin.
- Added services shortcut, restart/menu help, and improved AI handling instructions for common Arabic synonyms and typos.
- Refined dashboard spacing, card density and responsive doctor cards.


## 2.5.0 — Security and employee accounts
- Added database-backed session versioning so staff deactivation and password reset revoke active sessions.
- Added per-IP/email login throttling with temporary lockout.
- Added doctor employee role creation and owner-controlled staff password reset.
- Added CSP and production HSTS alongside existing security headers.
- Added a PostgreSQL migration for session version and login-attempt records.
