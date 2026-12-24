# Dental Clinic OS — Feature Audit & Roadmap

## What is present in this build
- Patient, doctor, service and appointment management.
- Available-slot generation and appointment status workflow.
- Clinic working hours/settings and staff accounts/roles.
- Dashboard, audit log and booking entry points for chat, Telegram and WhatsApp.
- New v2.1 patient-linked 2D odontogram using FDI numbering, permanent/primary dentition, tooth-level condition, surface, status, notes and dated history.

## Benchmark capabilities found in established dental systems
The following capabilities recur in product documentation for CareStack, OCLÜ, DentalTap, AppointSoft and other dental practice platforms:
- Interactive odontogram with adult/child dentition and tooth-level history.
- Periodontal charting (pocket depths, bleeding, mobility, recession and BPE).
- Treatment plans linked to teeth, surfaces, procedures, visits and fees.
- Clinical notes/templates, medical history, allergies and alerts.
- X-ray, intraoral photo and document storage/viewing.
- Digital prescriptions and signed consent forms.
- Patient portal, online booking, reminders and recall workflows.
- Billing, payments, outstanding balances, stock/lab cases and management reports.

## Recommended implementation order

### P1 — Core clinical record
1. Upgrade the current tooth chart from tooth-level marks to selectable tooth surfaces (occlusal, mesial, distal, buccal and lingual/palatal), with a visual surface map.
2. Add a periodontal chart with six-point probing per tooth, bleeding, recession, mobility, furcation and BPE.
3. Add structured clinical visit notes, templates, medical history, allergies and medical alerts.
4. Add treatment plans linked to a specific tooth/surface, procedure, price, assigned dentist, visit sequence and completion status.

### P2 — Imaging and patient documents
1. Add private image/document storage for panoramic X-rays, periapical images, intraoral photos and PDFs.
2. Add an image viewer, thumbnails, date/type labels and attachment links from the patient visit and tooth chart.
3. Use private object storage, signed short-lived URLs, file type/size validation, malware scanning where available, and access logging. Do not store clinical images in a public folder.

### P3 — Patient journey
1. Digital consent forms and signatures with version/time/user evidence.
2. Prescriptions with medication, dose, frequency, duration and prescriber.
3. Patient portal for appointments, treatment plans, shared images, prescriptions and documents.
4. Automated confirmations, reminders, cancellations, no-show tracking and recall scheduling.

### P4 — Clinic operations
1. Chair/room resource scheduling and a live waiting-room queue.
2. Invoices, partial payments, refunds, balances and receipts.
3. Stock, consumables, dental lab cases and supplier tracking.
4. Doctor commissions, expenses, cashbox and financial reports.
5. Advanced analytics and exportable reports.

## Important clinical and security rules
- Clinical records should be append-only or corrected through an auditable amendment workflow; avoid silent hard deletion.
- The odontogram is a documentation interface, not an automated diagnostic tool. A licensed clinician must verify and sign clinical findings.
- Restrict clinical chart editing to authorized clinical roles; reception should not create diagnoses or clinical findings.
- Keep patient data and imaging private. Apply least-privilege access, secure backups, retention rules and audit logging.
- Validate all inputs on the server. UI visibility is not an authorization control.

## Research references
- CareStack charting: https://carestack.com/dental-software/features/charting
- CareStack treatment charting: https://carestack.com/en-GB/dental-software/features/treatment-charting
- OCLÜ features: https://www.oclucrm.com/en/features
- DentalTap treatment processes: https://dentaltap.com/treatment-processes/
- AppointSoft dental practice management: https://appointsoft.com/dental-practice-management-scheduling-software
- Rezneed dental clinic software checklist: https://rezneed.com/en/blog/dental-clinic-software


## Implemented in v2.3-dev
- Patient-linked treatment plans with tooth number, one selected surface (or whole tooth), procedure, fee, assigned doctor, planned/completed sessions, status and notes.
- Private clinical file upload/view for panoramic X-rays, dental X-rays, intraoral images and PDFs. Local disk storage is intended for persistent self-hosted VPS deployments and must be included in backups.
- Interactive five-surface selection in the odontogram (O/M/D/B/L), with mesial/distal orientation adjusted for the selected tooth quadrant.
