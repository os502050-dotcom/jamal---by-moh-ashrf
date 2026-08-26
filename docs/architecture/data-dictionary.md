# Data Dictionary (Prisma-ready contract)

All IDs are UUID unless noted. Tenant tables include `organization_id uuid NOT NULL FK`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`, optional `deleted_at`, and actor IDs.

| Table | Columns (type; null/default; constraints) | Relations/indexes |
|---|---|---|
| organizations | id uuid PK; slug/name text NN; legacy_aliases jsonb NN default [] ; status text NN default active | unique slug; alias index |
| users | id uuid PK; organization_id uuid NN; email citext NN; full_name/password_hash text NN; status text NN default Pending; role_id uuid NULL; is_super_admin bool NN default false | org/role FK; unique(org,email) |
| roles | id uuid PK; code/name text NN; description text NULL | unique code |
| permissions | id uuid PK; code/name text NN; sensitivity text NN | unique code |
| user_roles | user_id/role_id uuid NN | composite PK/FKs |
| role_permissions | role_id/permission_id uuid NN | composite PK/FKs |
| user_permission_overrides | id uuid PK; user_id/permission_id uuid NN; effect text NN; reason text NULL; expires_at timestamptz NULL | unique(user,permission,org); audited |
| refresh_tokens | id uuid PK; user_id uuid NN; token_hash text NN; expires_at timestamptz NN; revoked_at/replaced_by NULL | unique hash; active partial index |
| beneficiaries | id uuid PK; organization_id/national_id/name/status NN; profile jsonb NN default {} | unique(org,national_id); status index |
| aid_requests | id uuid PK; organization_id/beneficiary_id uuid NN; status text NN; requested_amount numeric(18,2) NN; approved_amount NULL; submitted_at timestamptz NN | amount >= 0; status/date index |
| budgets | id uuid PK; organization_id uuid NN; fiscal_year int NN; status text NN; total numeric(18,2) NN | unique(org,year); amount check |
| budget_lines | id uuid PK; budget_id uuid NN; cost_center_id uuid NULL; category text NN; amount numeric(18,2) NN | FK; amount check |
| cost_centers | id uuid PK; organization_id uuid NN; code/name text NN; active bool NN default true | unique(org,code) |
| financial_transactions | id uuid PK; organization_id uuid NN; budget_id/cost_center_id uuid NULL; amount numeric(18,2) NN; direction/status/idempotency_key text NN | FK RESTRICT; amount check; org/date index |
| financial_idempotency | id uuid PK; organization_id/operation/idempotency_key/result_hash text NN; response jsonb NN; expires_at timestamptz NN | unique(org,operation,key) |
| seasonal_projects | id uuid PK; organization_id/name/status NN; starts_on/ends_on date NULL | date check; org/status index |
| eligibility_criteria | id uuid PK; organization_id uuid NN; project_id uuid NULL; code text NN; definition jsonb NN; active bool NN default true | unique(org,code); project FK |
| counters | id uuid PK; organization_id/name text NN; value bigint NN default 0 | unique(org,name); atomic update |
| documents | id uuid PK; organization_id uuid NN; owner_id uuid NULL; storage_key/mime_type text NN; size_bytes bigint NN; checksum NULL | owner FK; unique storage key |
| notifications | id uuid PK; organization_id/recipient_id/type text NN; payload jsonb NN; read_at NULL | recipient/status index |
| meetings | id uuid PK; organization_id/title text NN; starts_at timestamptz NN; status text NN | org/date index |
| board_members | id uuid PK; organization_id uuid NN; user_id uuid NULL; name/role text NN; active bool default true | org/active index |
| board_decisions | id uuid PK; organization_id uuid NN; meeting_id uuid NULL; decision/status text NN; decided_at NULL | meeting FK; audit index |
| authorization_change_requests | id uuid PK; organization_id/requester_id/target_user_id uuid NN; requested_permissions jsonb NN; status text NN; approver_id/decided_at NULL | requester/target FKs; status index |
| audit_logs, governance_audit_logs, financial_audit_logs | id/org/actor/entity IDs; action/entity_type text NN; details jsonb NN; transaction_id NULL for financial | append-only; org/time indexes |
| workflow_tasks | id uuid PK; organization_id/request_id uuid NN; assignee_id NULL; status text NN; due_at NULL | request/status index |
| workflow_history | id uuid PK; organization_id/request_id uuid NN; from_status NULL; to_status text NN; actor_id NULL; created_at default now() | request/time index |
| workflow_idempotency | id uuid PK; organization_id/operation/idempotency_key/result_hash text NN; response jsonb NN; expires_at NN | unique(org,operation,key) |

`NN` means non-null. Business tables use soft delete; audit and ledger tables are append-only. Every FK is tenant-checked in service code.

Examples (illustrative, never production data): `organizations.slug='wama-ind-allah'`; `users.status='Approved'`; `roles.code='admin'`; `permissions.code='manage_finance'`; override `effect='deny'`; token `revoked_at=NULL`; beneficiary `national_id='placeholder'`; aid request `status='Pending'`; budget `fiscal_year=2026`; cost center `code='FOOD'`; transaction `direction='debit'`; idempotency `operation='create_transaction'`; project `status='active'`; criterion `code='income_limit'`; counter `name='beneficiary_sequence'`; document `mime_type='application/pdf'`; notification `read_at=NULL`; meeting `status='scheduled'`; board decision `status='approved'`; authorization request `status='PendingApproval'`; audit action `action='permission_granted'`; workflow task `status='pending'`. These examples are placeholders only.
