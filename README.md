# ReferralHub

A database-backed referral and transfer workspace with a digital external transfer form, record tracking, feedback, reports and printable documents.

## Start locally

Install Node.js 22.18 or later. From the project root run

```powershell
npm ci
npm run dev
```

Open the Vite URL, usually http://localhost:5173. The command starts the frontend and backend together. The local SQLite database is created in `backend/data/` on first use. Records and facility settings persist across restarts.

Open **Facilities** and enter the referring facility, receiving hospital, province, district and unit. Save the details, then select **New referral**. Open a record and choose **View transfer form** to preview the document or print it to PDF.

Use Ctrl+C to stop both processes. If Vite reports another instance, reuse its URL or stop the old terminal before restarting.

The home page provides shortcuts to incoming and outgoing referrals, tracking and reports. Use **Patients** to register, edit or refer a patient. Workspace search opens matching referral records.

## Layout

- `frontend/` contains React, TypeScript, Tailwind and the transfer document.
- `backend/` contains the Express API and local database adapter.
- `database/` contains SQLite and MySQL schema definitions.
- `tests/` contains API, frontend and data tests.

## Database

Local development defaults to SQLite. To use MySQL/TiDB, provide `DATABASE_URL` in `backend/.env` and apply `database/002_referrals_mysql.sql` and `database/003_patients_mysql.sql` to the intended database. The older `001_demo_referrals.sql` is a legacy schema and is unused by the current application. No live MySQL connection has been verified.

## Verification

```powershell
npm test
npm run build
```

Tests use an in-memory SQLite database and synthetic records.

## Vercel

The frontend and backend have separate Vercel configurations. The backend requires a MySQL/TiDB connection and the MySQL schema. The frontend can route API requests through a rewrite to the backend using `frontend/vercel.split.example.json` as the configuration template.

## Clinical deployment limitation

The current application has no authenticated accounts or facility-based access controls. It also lacks a complete audit trail and institutional clinical validation. **Do not enter real patient information or publicly deploy this API for clinical use.** These requirements must be completed and reviewed before a clinical rollout. The QR code contains the transfer reference only.
