# Beneficiaries Security Hardening Report

## 1. Executive Summary

Beneficiaries now has dedicated catalog permissions and no longer uses `manage_users` for Create or Details. Sensitive data and status policies are explicitly stabilized without adding workflows.

## 2. Permission Model

Added catalog entries for view, create, update, delete, archive, restore, and sensitive beneficiary data. All are tenant-scoped; destructive permissions retain high sensitivity/approval requirements.

## 3. RBAC Changes

Only Beneficiary route bindings changed: Create requires `create_beneficiaries`; Details requires `view_beneficiaries`. Users and global RBAC were not changed.

## 4. National ID Policy

National ID is accepted for creation and stored for duplicate prevention, but Details always masks it as `****` plus the final four characters. No full-ID response or sensitive permission bypass was introduced.

## 5. Profile Policy

Profile input remains persistence-only for Create and is never returned by the Details DTO. No raw profile JSON or sensitive profile permission workflow was added.

## 6. Status Policy

The Prisma default remains `ACTIVE`; the create repository applies `ACTIVE` when omitted. Schemas permit only the existing `RecordStatus` values. Status changes remain a separate workflow and are not implemented here.

## 7. DTO Updates

Details omits `profile` entirely and excludes raw profile, internal metadata, and relations. National ID is consistently masked.

## 8. Validation Updates

Create validation remains strict, trims national ID/name, rejects unknown fields, and does not accept organizationId from the client.

## 9. Tests Updated

Added focused tests for dedicated permissions, strict create validation, and national-ID masking policy. Existing Create and Details tests remain passing.

## 10. Validation Results

TypeScript, lint, build, and Beneficiaries-focused tests were run after hardening. Full suite execution was not claimed in this focused report; no schema or migration changed.

## 11. Remaining Workflows

Update, list, search, status, delete, archive/restore, duplicate review, household, documents, eligibility, and aid-request integration remain out of scope.

BENEFICIARIES SECURITY HARDENING: PASSED
