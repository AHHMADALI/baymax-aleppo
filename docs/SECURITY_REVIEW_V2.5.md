# Security review — Dental Clinic OS v2.5

## Scope implemented in this release

- Individual employee accounts per clinic deployment.
- Server-side role checks remain the authorization source; UI visibility is not treated as security.
- Session JWTs are verified with HS256 only and a database-backed `sessionVersion`.
- Disabling an employee and resetting their password increments `sessionVersion`, invalidating their existing tokens on the next server-side request.
- Login throttling tracks both source IP and normalized email: six failed attempts in a 15-minute window trigger a 15-minute block.
- Owner can create admin, receptionist, and doctor accounts; owner can deactivate accounts and reset staff passwords.
- CSP, HSTS in production, frame protection, MIME sniffing protection, referrer policy, and permissions policy headers.
- Private clinical files remain outside `public/`; uploads validate size, declared MIME, and file signature.

## Deployment requirements

1. Deploy one isolated application and one isolated PostgreSQL database per clinic.
2. Generate a unique `AUTH_SECRET` for each clinic deployment. Never reuse it between clinics.
3. Set TLS at the hosting/reverse-proxy layer. Configure the proxy to overwrite forwarding headers; otherwise IP-based throttling can be bypassed by spoofed headers.
4. Keep `.env` out of Git and keep Gemini, Telegram, Twilio, and database secrets server-side.
5. Keep `CLINICAL_FILES_DIR` on persistent private storage with restrictive filesystem permissions and backups.
6. Back up the database before `npx prisma migrate deploy`.

## Remaining verification before production

- Dependency vulnerability audit (`npm audit`).
- Prisma schema validation and migration test against a disposable PostgreSQL database.
- Full production build.
- Manual role matrix tests for every Server Action and API route.
- Tests for brute-force throttling, session invalidation, cross-origin requests, upload bypass attempts, and backup restoration.
- External penetration test and hosting/TLS review.

This document records code changes and required verification. It is not a penetration-test certificate and does not claim the application is production-certified.
