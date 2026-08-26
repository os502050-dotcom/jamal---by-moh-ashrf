# JDL Design Philosophy

## Purpose

Jamal Design Language (JDL) is the institutional design contract for Jamal Al-Khair Platform. It turns complex charitable, administrative, financial, and governance work into calm, accountable, Arabic-first experiences. It governs decisions; it is not a theme, CSS library, or component implementation.

## System character

- **Enterprise:** predictable, durable, auditable, and suitable for dense operational work.
- **Human:** respectful language, understandable consequences, and assistance at moments of uncertainty.
- **Trustworthy:** truthful state, explicit authority, traceable actions, and no deceptive interaction.
- **Calm:** restrained color and motion; emphasis is earned by urgency or task priority.
- **Arabic first:** RTL is the default composition, not a translated variation.
- **Accessible:** WCAG 2.2 AA is a release requirement, not an enhancement.
- **Data intensive:** density is deliberate, scannable, and adjustable without hiding meaning.
- **Workflow driven:** the interface explains current state, available action, consequence, and next step.

## Principles

1. **Clarity before decoration.** Hierarchy, labels, state, and consequences must be understood before visual flourish.
2. **Trust through evidence.** Show request IDs, timestamps, actor-safe audit history, calculation context, and save state where relevant.
3. **One meaning, one pattern.** The same action, status, and feedback use the same semantics across modules.
4. **Progressive disclosure.** Present the next necessary decision; preserve details behind deliberate expansion.
5. **Safe by default.** Destructive, financial, approval, and cross-record actions require explicit scope and consequences.
6. **Permission-aware, never permission-dependent for safety.** Hidden actions improve clarity; backend enforcement remains authoritative.
7. **Inclusive density.** Dense tables remain readable by hierarchy, alignment, spacing, and alternatives—not tiny type.
8. **Resilient states.** Loading, empty, stale, partial, offline, forbidden, and error states are first-class.
9. **Logical direction.** Layout uses block/inline and start/end semantics; mixed-direction content is isolated.
10. **Measure outcomes.** Success is task completion, error prevention, accessibility, and confidence—not visual novelty.

## Target experience

Users should know where they are, what the record means, what they may do, what will happen, and whether the operation succeeded. Routine tasks should feel efficient; high-risk actions should feel deliberate. The system should remain comprehensible under long Arabic labels, large datasets, limited permissions, slow connections, and 200% zoom.

## Non-goals

JDL does not define business authorization, replace backend validation, invent workflow states, encode Firebase or Server V2 DTOs, or permit screen-specific visual dialects. Product modules may extend JDL only through governed semantic tokens and documented patterns.
