# Data Retention Policy

Financial transactions, posted records, audit/governance logs, authorization decisions, and idempotency evidence are append-only and retained according to legal/finance policy; they are never cascaded or hard-deleted. Business records use soft delete with actor/time fields. Expired refresh tokens and idempotency records may be purged only by an approved retention job after their audit window. Documents follow legal retention and storage lifecycle controls. No retention job is implemented in Phase 2.
