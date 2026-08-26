# Implementation Roadmap

| Phase | Entry criteria | Deliverables | Success/exit criteria | Decision gate | Dependencies |
|---|---|---|---|---|---|
| Secret rotation | Owner approval; inventory | revoked/replaced secrets, history plan | no active legacy credential | Security owner | provider access |
| Foundation | A4 approved; VPS confirmed | Prisma, repositories, JWT, adapters | tests and security review pass | Architecture | PostgreSQL/VPS |
| Governance | Foundation stable | roles, permissions, audits, aliases | policy parity | Governance owner | Foundation |
| Authorization | Governance approved | change requests, dual approval | deny-by-default | Security owner | Governance |
| Overrides | Authorization approved | override table/service | effective-permission parity | Security owner | Authorization |
| Idempotency | Overrides approved | keys and replay store | duplicate effects impossible | Finance owner | Overrides |
| Finance | prior gates pass | budgets, ledger, cost centers | reconciled totals | Finance/audit | Idempotency |
| Shadow/cutover | domain tests green | comparison and freeze runbooks | tolerance/alias checks pass | Cutover board | all domains |
| Desktop/release | API versioned | signed Electron/Tauri artifacts | staged update/rollback verified | Release owner | API/security |

Rollback keeps the last signed client/API and Firebase read-only during the window; traffic can revert without replaying a mutation lacking its idempotency key. Foundation cannot start before secret rotation.
