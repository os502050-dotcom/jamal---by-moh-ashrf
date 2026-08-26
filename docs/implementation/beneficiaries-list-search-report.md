# Beneficiaries List & Search

## Executive Summary

Implemented one tenant-scoped `GET /api/v2/beneficiaries` workflow supporting listing and search through query parameters.

## Endpoint and Security

The route requires authentication and the dedicated `view_beneficiaries` permission. The organization is always taken from the authenticated context; no organization filter is accepted from the client.

## Pagination, Filtering, and Sorting

Strict query validation supports `page`, `limit` (1–100), `search`, `status`, `sortBy` (`createdAt`, `updatedAt`, `name`), and `sortOrder` (`asc`, `desc`). Results include items, total, totalPages, currentPage, and pageSize.

## Repository and Performance

The repository always applies `organizationId` and `deletedAt: null`, performs database-level pagination and filtering, selects only summary fields, and executes the list/count pair in a single Prisma transaction. No profile or relations are loaded.

## Sensitive Data

Summary items contain no profile or internal relations. National IDs are masked consistently with the Details policy.

## Validation Results

TypeScript: 0. Lint: 0. Beneficiaries focused tests: 9 passed, exit code 0. Existing create/details/security behavior remains green. Prisma schema and migrations were not changed.

## Remaining Workflows

Delete, archive, restore, status, duplicate-check, family, attachments, eligibility, and aid-request integration remain out of scope.

## Final Decision

BENEFICIARIES LIST & SEARCH: PASSED
