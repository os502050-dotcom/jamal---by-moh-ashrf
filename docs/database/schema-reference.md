# Schema Reference

The authoritative field-level reference is `docs/architecture/data-dictionary.md`; the executable Prisma representation is `server-v2/prisma/schema.prisma`. All model IDs are UUID; mapped SQL names are snake_case. Tenant tables use `organization_id`; business entities may use `deleted_at`; audit, ledger, and idempotency records are retained. Financial amounts are `Decimal(18,2)`, statuses are enums, and composite indexes/uniques are declared beside each model.

The schema includes organization aliases, auth/RBAC/overrides/refresh tokens, beneficiaries/eligibility/aid workflow, budgets/finance/cost centers, governance/authorization/audit, idempotency/counters, documents/notifications, meetings/board, and email templates. See the data dictionary for nullable/default/relationship examples and this Prisma file for exact constraints.
