# Migration Plan (single authoritative order)

Hostinger feasibility and measured scope are governed by [`docs/hostinger-migration-plan.md`](../hostinger-migration-plan.md): 44 browser Firestore writers, 15 readers, 6 realtime listeners, 747 Firestore-rule lines, 161 storage-rule lines, and about 990 offline-sync lines. VPS is required; shared hosting is incompatible with Node/Express.

1. **Secret Rotation (before Foundation):** revoke/replace Firebase, Gemini, SMTP, JWT/session, and test credentials; update managed secrets and remediate history. Gate: owner evidence and no active legacy credential.
2. **Foundation:** Prisma schema, repositories, JWT/refresh service, adapters, and observability. Gate: dry-run, contract, and security tests.
3. **Governance:** roles, permissions, audit streams, governance audit, board records, and legacy organization aliases.
4. **Authorization:** authorization change requests and two-person approval workflow. Gate: deny-by-default tests.
5. **Permission Overrides:** per-user grants/denials and effective permissions. Gate: escalation tests.
6. **Idempotency:** financial/workflow keys, result hashes, expiry, and counters. Gate: replay has one effect.
7. **Finance:** cost centers, budgets, transactions, payroll, and reports only after gates 3–6. Gate: totals and ledger integrity.
8. **Read shadowing:** compare counts/hashes against Firebase without writes, including aliases and agreed tolerance.
9. **API strangler and clients:** versioned REST, then Electron/Tauri/web clients. Gate: contract, integration, rate-limit, and tenant tests.
10. **Cutover validation:** freeze, compare records/totals/permissions/aliases/idempotency. Any security or ledger mismatch blocks cutover.
11. **Rollback:** retain Firebase read-only and prior signed API/desktop release; switch back and replay only verified idempotent operations.
12. **Decommission (future approval only):** remove Firebase after retention/legal sign-off. Not part of A4.
