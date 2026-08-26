# Users List Report

## Executive Summary

The tenant-scoped users listing supports strict pagination, case-insensitive name/email search, status and role filters, allowlisted sorting, and safe DTO projection.

## Files Modified

Users schemas, repository, service, and this report.

## Pagination

`page` defaults to 1 and `limit` to 20, capped at 100. The response includes `items`, `total`, `totalPages`, `currentPage`, and the existing compatibility pagination object.

## Search, Filters, and Sorting

Search uses case-insensitive `fullName` and email predicates. Existing `status` and `roleId` fields are supported. Sorting accepts only `createdAt`, `updatedAt`, and public `name` (mapped safely to `fullName`), with `asc`/`desc` direction.

## Security and Tenant Isolation

The repository always applies the authenticated organization predicate. No client organization filter is accepted and no cross-tenant data is queried.

## Tests and Validation

Existing users listing tests plus TypeScript, lint, and build checks were run. No schema, migration, authentication, or frontend changes were made.

## Limitations

`branchId`, username, and organization-wide filtering are not present in the current User schema, so they were not invented or added.
