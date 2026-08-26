# Constraints and Indexes

- Tenant uniqueness: organization + email, national_id, cost-center code, fiscal year, storage key, idempotency operation/key.
- Security: unique role/permission codes, composite user-role bridges, override uniqueness, hashed refresh-token uniqueness, pending authorization partial unique index, requester/approver check.
- Finance: Decimal(18,2), currency, direction/status, non-negative amount checks, reversal reference, restrictive deletes, tenant/date/cost-center indexes.
- Workflow: status history indexes, queue status/due-date index, separate idempotency table and expiration index.
- Operations: unread notifications, audit tenant/time, meetings, board decisions, document tenant/time, soft-delete partial indexes where applicable.
- Referential actions use Restrict for organization, finance, governance, audit, and idempotency parents; Cascade is limited to bridge records and budget lines; SetNull is used for optional historical references.
