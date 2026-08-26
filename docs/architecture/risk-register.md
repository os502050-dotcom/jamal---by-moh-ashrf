# Risk Register

| ID | Risk | Priority | Mitigation |
|---|---|---|---|
| R1 | Firebase coupling spans client, server, scripts, rules | P0 | strangler adapters and dependency inventory |
| R2 | Tenant isolation regression during SQL/API rewrite | P0 | organization FK, policy tests, deny-by-default middleware |
| R3 | Auth/claims semantics differ from JWT/RBAC | P0 | contract tests and dual verification period |
| R4 | Historical secrets and dirty Git state | P0 | rotate/revoke and approved history remediation before Foundation |
| R5 | Realtime/offline conflict or duplicate writes | P1 | idempotency, outbox, reconciliation |
| R6 | Financial/audit integrity loss | P1 | immutable ledger/audit, transactions, checksums |
| R7 | Storage URLs and access rules drift | P1 | signed URLs and ownership tests |
| R8 | Large client rewrite and UX regressions | P2 | preserve components; replace data adapters incrementally |
| R9 | Vendor/service availability and cost | P2 | queues, retries, observability, budgets |
| R10 | Generated artifacts obscure source inventory | P3 | exclude build outputs and regenerate deterministically |
| R11 | Electron/Tauri clients omitted from migration | P1 | versioned REST contract, signed staged desktop releases |
| R12 | Per-user permission overrides lost in RBAC rewrite | P0 | preserve `user_permission_overrides`, dual-policy tests, deny by default |
| R13 | Legacy organization aliases break tenant access | P1 | alias table/resolver, reconciliation and compatibility tests |
| R14 | Execution Ambiguity | P1 | phase gates, named owners, entry/exit criteria, and one ordered migration plan |
| R15 | Incomplete Data Dictionary | P1 | this Prisma-ready dictionary with nullability, defaults, constraints, examples, and relations |
