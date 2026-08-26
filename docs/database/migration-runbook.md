# Migration Runbook

1. Set `DATABASE_TEST_URL` to a dedicated non-production PostgreSQL database.
2. Run `npm ci`, `npm run prisma:format`, `npm run prisma:validate`, and `npm run prisma:generate`.
3. Run `npm run db:migrate:test`; the script rejects missing or production-like URLs.
4. Run `npm run db:seed` twice and inspect idempotence.
5. Run `npm run db:test`, `npm run db:status`, and `npm run schema:drift`.
6. Capture logs and constraint results; never use `migrate reset` outside a disposable test database.

Production application is a separate approved gate. Rollback is restore-from-backup plus forward corrective migration; Prisma does not generate automatic down migrations. No production URL belongs in `.env.example`.
