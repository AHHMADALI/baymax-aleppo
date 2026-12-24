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
