# Database schemas

- `002_referrals_sqlite.sql` initializes the local SQLite database.
- `002_referrals_mysql.sql` defines the MySQL/TiDB tables for deployment.
- `001_demo_referrals.sql` is the unused legacy demonstration schema.

The API stores each referral document with indexed reference, status and creation fields. Facility settings are persisted separately.

- `003_patients_mysql.sql` adds the patient registry for MySQL/TiDB. The SQLite schema includes the registry.

- `004_auth_scope_migration.sql` upgrades an existing MySQL schema created with an earlier referrals and patients schema. Back up the database before applying migrations.
- Administrative deletion history is stored in `audit_logs`; new MySQL/TiDB installs receive the table from `002_referrals_mysql.sql`, while the API also creates it if it is missing.
