# Architecture Decision Records

## ADR-001 — PostgreSQL
Relational transactions, constraints, reporting, and tenant integrity fit finance/governance better than document-only persistence.

## ADR-002 — Prisma
Typed schema, migrations, transactions, and repository ergonomics reduce SQL drift while preserving explicit query review.

## ADR-003 — JWT + rotating refresh tokens
Stateless API authorization with short access TTL; refresh rotation and revocation address session theft.

## ADR-004 — Existing RBAC
Roles/permissions already encode domain policy; retain vocabulary while moving authority server-side.

## ADR-005 — Permission overrides
`user_permission_overrides` preserves exceptional grants/denials without mutating global roles; sensitive changes require two-person approval.

## ADR-006 — Idempotency
Unique operation keys and stored result hashes prevent duplicate finance/workflow effects across retries and offline reconnects.

## ADR-007 — Strangler pattern
Route domains incrementally behind a stable API while Firebase remains read-only fallback during reconciliation.

## ADR-008 — Electron + Tauri
Both existing distribution channels remain supported; shared UI plus platform-native packaging provides desktop reach without database credentials in clients.
