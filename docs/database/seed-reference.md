# Seed Reference

`server-v2/prisma/seed/seed.ts` upserts only eight role codes: admin, board, finance, data_entry, field, auditor, viewer, and super_admin. It creates no users, passwords, emails, beneficiaries, transactions, Firebase IDs, or production organizations. Re-running is safe and non-destructive. Permission matrix seeding is deferred until the approved static permission catalog is finalized.
