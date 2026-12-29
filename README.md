# ReferralHub

A database-backed referral and transfer workspace with a digital external transfer form, record tracking, feedback, reports and printable documents.

## Start locally

Install Node.js 22.18 or later. From the project root run

```powershell
npm ci
npm run dev
```

Open the Vite URL, usually http://localhost:5173. The command starts the frontend and backend together. The backend reads `backend/.env`. The database URL stays on the server, and a local SQLite database is used when no URL is set. Records and facility settings persist across restarts.

Open **Facilities** and enter the referring facility, receiving hospital, province, district and unit. Save the details, then select **New referral**. Open a record and choose **View transfer form** to preview the document or print it to PDF.

Use Ctrl+C to stop both processes. If Vite reports another instance, reuse its URL or stop the old terminal before restarting.

The home page provides shortcuts to incoming and outgoing referrals, tracking and reports. Use **Patients** to register, edit or refer a patient. Workspace search opens matching referral records.

## Layout

- `frontend/` contains React, TypeScript, Tailwind and the transfer document.
- `backend/` contains the Express API and local database adapter.
- `database/` contains SQLite and MySQL schema definitions.
- `tests/` contains API, frontend and data tests.

## Sign in and roles

The sign-in page uses server sessions stored in the database. Passwords are hashed with scrypt. Roles are **System administrator**, **Health centre staff** and **District hospital staff**. API routes enforce role and facility checks.

A first administrator account has been created for the configured database. Its one-time credentials are in the git-ignored file `backend/initial-admin.txt`. Sign in and change the generated password in Settings. Create staff accounts from **Users**, assigning the health centre or hospital facility ID configured in Facilities.

## Database

Local development defaults to SQLite. The configured MySQL/TiDB connection uses TLS. Fresh MySQL databases need `database/002_referrals_mysql.sql` and `database/003_patients_mysql.sql`. Existing databases that used the older schema should apply `database/004_auth_scope_migration.sql` after backing up data. The older `001_demo_referrals.sql` is unused. Database connectivity and schema setup were verified during this session.

## Verification

```powershell
npm test
npm run build
```

Tests use an in-memory SQLite database and synthetic records.

## Vercel

The frontend and backend have separate Vercel configurations. The backend requires a MySQL/TiDB connection and the MySQL schema. Set `VITE_API_BASE_URL` on the frontend to the backend API origin ending in `/api` (for example, `https://your-api.vercel.app/api`). Set the backend `APP_ORIGINS` to the exact frontend origin. For different Vercel origins, set `COOKIE_SAME_SITE=none`; the backend adds `Secure` to that cookie setting. Keep `strict` for the local same-origin Vite proxy. All frontend pages use the shared API base setting.

The optional `frontend/vercel.split.example.json` rewrite is an alternative to `VITE_API_BASE_URL`; configure one approach and replace the placeholder backend hostname before deploying.

## Clinical deployment limitation

Authentication and the initial role checks are implemented. A complete audit trail, approved clinical workflows and institutional review remain outstanding. **Do not enter real patient information or publicly deploy this API for clinical use** until security and clinical teams review the deployment. The QR code contains the transfer reference only.
