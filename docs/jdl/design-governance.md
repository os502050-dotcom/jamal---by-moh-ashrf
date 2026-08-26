# JDL Design Governance

## Ownership

JDL is jointly owned by Design, Frontend, Accessibility, Product, and Security/Domain representatives. A designated JDL maintainer approves taxonomy and token changes; domain owners validate terminology and workflow semantics. Backend contracts remain owned by backend architecture.

## Versioning

Use semantic versioning:

- **Patch:** documentation clarification or non-behavioral correction.
- **Minor:** additive token, pattern, template, or backwards-compatible variant.
- **Major:** removal, rename, semantic change, accessibility behavior change requiring migration, or visual contract incompatibility.

Every release has date, change log, migration notes, owner, and conformance status.

## Naming

Names describe role, not appearance: `action.primary`, not `tealButton`; `inlineStart`, not `right`; `status.danger`, not `red`. English token/API identifiers use lowercase dot notation; Arabic user-facing terminology is maintained in a controlled content glossary.

## Contribution process

1. Submit problem evidence and affected workflows.
2. Show why existing token/pattern cannot solve it.
3. Propose semantic contract, alternatives, and migration impact.
4. Review accessibility, RTL/bidi, responsive, content, security, and print implications.
5. Prototype/test in the future component workspace—never directly in a product screen.
6. Approve, document, version, and publish migration guidance.

## Review gates

Design consistency; WCAG 2.2 AA; keyboard/screen-reader; contrast/forced colors; Arabic/RTL and mixed text; responsive matrix/zoom; reduced motion; safe content; token compliance; tests; and backward compatibility. Financial, legal, beneficiary-sensitive, and destructive patterns require domain/security review.

## Breaking changes and deprecation

Breaking changes require major version, impact inventory, codemod/manual plan where applicable, compatibility window, and named migration owner. Deprecated contracts remain documented with replacement and removal version. Silent semantic repurposing is forbidden.

## Migration strategy

1. Freeze creation of new legacy primitives and arbitrary visual values.
2. Establish token source and documentation, then accessible primitives in isolation.
3. Build shell and templates without changing domain/data behavior.
4. Introduce data adapters and migrate one vertical route at a time.
5. Verify visual, accessibility, RTL, responsive, permission, data, print, and workflow parity.
6. Remove legacy components/Firebase coupling only after route-level cutover evidence.

## Compliance

New work must use the current JDL major version. Existing screens are labelled legacy, migrating, or conformant. Exceptions record reason, risk, compensating measure, owner, and expiry. Metrics include duplicate primitives, raw style values, accessibility violations, RTL regressions, task completion, support incidents, and migrated routes.

## Decision records

Material decisions receive a short design decision record: context, decision, alternatives, accessibility/RTL effect, affected tokens/patterns, migration, approvers, and date. JDL documentation is the source of truth; screenshots are illustrative, not normative.
