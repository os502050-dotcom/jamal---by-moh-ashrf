# Beneficiaries Duplicate Check

## Executive Summary

Implemented a bounded, tenant-scoped duplicate check endpoint without changing the create/update workflows or database schema.

## Duplicate Policy

An exact duplicate is the same `nationalId` within the authenticated organization. A potential duplicate is an active beneficiary with the same normalized name (trimmed and collapsed whitespace, case-insensitive). No fuzzy matching, profile search, phone, or birth-date inference is performed.

## Endpoint and Contract

`POST /api/v2/beneficiaries/duplicate-check` accepts only `nationalId` and/or `name` and returns `hasExactDuplicate`, `hasPotentialDuplicates`, `matchLevel`, bounded `matches`, and safe reasons. Empty and unknown input is rejected.

## Repository, RBAC, and Tenant Isolation

Repository predicates always include `organizationId` and `deletedAt: null`; name candidates are capped at 10 and only summary fields are selected. The endpoint requires authentication and the existing `view_beneficiaries` permission. No organization ID is accepted from the body.

## Sensitive and Archived Record Policy

Archived records are excluded. National IDs in candidate summaries are masked; profile, relations, and raw sensitive values are never returned. Duplicate Check never creates, updates, merges, archives, or restores records.

## Audit Decision

The existing optional audit logger receives a redacted check event containing actor, organization, match level/count, and timestamp only.

## Validation Results

TypeScript exit code 0; lint exit code 0; focused Beneficiaries tests 9/9, exit code 0; Prisma validate exit code 0; build exit code 0. No schema, migration, frontend, or Firebase changes were made.

## Known Limitations and Remaining Workflows

Only exact national-ID and normalized-name matching are supported. Fuzzy matching and profile-based signals are intentionally unavailable. Merge, family members, attachments, eligibility, and aid-request workflows remain out of scope. The database composite unique constraint remains the final duplicate defense.

## Final Decision

BENEFICIARIES DUPLICATE CHECK: PASSED
