# TestSprite AI Testing Report (MCP)

---

## 1️⃣ Document Metadata

- **Project Name:** Jamal- Al-Khair (Jamal Al-Khair Foundation Governance Module)
- **Date:** 2026-08-26
- **Prepared by:** TestSprite AI Team
- **Test type:** Backend (API), scope `codebase`
- **Local endpoint:** `http://localhost:4200` — Express API bound to the Firebase **emulator suite**
  (Auth `:9099`, Firestore `:8080`, project `demo-jamal-alkhair-test`)
- **Contract:** `openapi_specification.json`; scenario definitions from `TESTSPRITE_GUIDE.md`
- **Isolation:** every account in the target tenant is synthetic. Tokens are unsigned emulator
  tokens (`alg: none`, `aud: demo-jamal-alkhair-test`) that no real Firebase project will accept.

---

## 2️⃣ Requirement Validation Summary

### Requirement: Role-based separation of duties on financial transitions

| Test | Title | Status |
|------|-------|--------|
| TC001 | Scenario 1 — FieldResearcher privilege escalation is refused with 403 | ✅ Passed |
| TC006 | Scenario 4 — system administrators are blocked from financial transitions | ✅ Passed |

- **Analysis / Findings:** A `FieldResearcher` is refused both financial approval and disbursement
  with 403, and the audit trail confirms the refused attempts changed no status and wrote no
  `financial_audit_logs` entry. Both the `Admin` role and an `isSuperAdmin` account are refused
  financial approval — the rule holds for the very account that can grant itself any permission,
  which is the point of the control.

### Requirement: 12,000,000 piaster (120,000 EGP) approval ceiling

| Test | Title | Status |
|------|-------|--------|
| TC002 | Scenario 2A — FinancialDirector is blocked above the ceiling | ✅ Passed |
| TC003 | Scenario 2B — ExecutiveDirector may approve above the ceiling | ✅ Passed |

- **Analysis / Findings:** A 13,000,000 piaster request is refused for the `FinancialDirector` with
  403 and an error naming the 120,000 EGP limit, and accepted for the `ExecutiveDirector` with 200,
  `status: "Approved"`, `idempotent: false`. The ceiling is enforced server-side, not in the client.
- **Note:** TC003 failed on its first execution with 401. See §4 — the cause was a corrupted token
  in the generated test file, not a defect in the API.

### Requirement: Idempotency engine

| Test | Title | Status |
|------|-------|--------|
| TC004 | Scenario 3 — duplicate key replays without double-processing | ✅ Passed |
| TC005 | Scenario 3 negative — key reused on a different request returns 409 | ✅ Passed |

- **Analysis / Findings:** The first call returns 200 with `idempotent: false`; the identical replay
  returns 200 with `idempotent: true`, the same `requestId` and the same status, and
  `workflowHistory` holds exactly **one** approval transition. Binding a key to a different request
  is rejected with 409.

### Requirement: Workflow audit trail RBAC

| Test | Title | Status |
|------|-------|--------|
| TC007 | Scenario 5 — workflow audit trail RBAC | ✅ Passed |

- **Analysis / Findings:** `BoardMember` and `FinancialDirector` read the trail with 200 including
  `seals` and `workflowHistory`; `FieldResearcher` and `DataEntry` are refused with 403.

### Requirement: Disbursement sealing (append-only)

| Test | Title | Status |
|------|-------|--------|
| TC008 | Scenario 6 — disbursement mints a serial and SHA-256 seal | ✅ Passed |

- **Analysis / Findings:** Disbursement returns a serial matching `^DIS-\d{4}-\d{6}$` and a 64-char
  lowercase SHA-256 hash. `GET /workflow` returns the same serial and hash under `seals`, with a
  matching `financialAuditLogs` entry whose `action` is `AID_DISBURSEMENT_SEAL`. A second seal on
  the same request is refused with 409.

### Requirement: Authentication enforcement

| Test | Title | Status |
|------|-------|--------|
| TC009 | Scenario 7 — requests without a Firebase ID token are refused with 401 | ✅ Passed (earlier run) |

- **Analysis / Findings:** Both endpoints return 401 `{"error": "Firebase ID token is required."}`
  with no `Authorization` header, and a malformed bearer token is refused with 401. Refusal happens
  before any Firestore read.

---

## 3️⃣ Coverage & Matching Metrics

| Requirement | Total Tests | ✅ Passed | ❌ Failed |
|-------------|-------------|-----------|-----------|
| Separation of duties | 2 | 2 | 0 |
| 120,000 EGP ceiling | 2 | 2 | 0 |
| Idempotency engine | 2 | 2 | 0 |
| Workflow audit RBAC | 1 | 1 | 0 |
| Disbursement sealing | 1 | 1 | 0 |
| Authentication enforcement | 1 | 1 | 0 |
| **Total** | **9** | **9** | **0** |

- **100% of TestSprite tests passed.** All 7 guide scenarios are covered.
- The in-repo runner `scripts/run-testsprite-governance.mjs` covers the same scenarios at finer
  granularity against the same emulator: **22 passed, 0 failed**, reproduced across two runs.
- Supporting checks: `npm run typecheck` clean, `npm run test:frontend` 36 passed (10 files).

---

## 4️⃣ Key Gaps / Risks

1. **The test generator retypes bearer tokens instead of copying them.** TC003's first run failed
   with 401. The generated file had split the token into ~15 short quoted fragments and corrupted
   the base64 payload while doing so:

   | claim | generated | actual |
   |-------|-----------|--------|
   | `aud` | `demo-jamal-alikhair-test` | `demo-jamal-alkhair-test` |
   | `email` | `...@thamal-alkhair.local` | `...@jamal-alkhair.local` |
   | `organizationId` | *(key mangled — claim absent)* | `jamal-khair-main` |

   The API was right to reject it: the audience did not match the project. The identical request
   with the correct token returns 200. Instructing the generator to emit the token as **one
   single-line literal, copied byte for byte** fixed it, and the regenerated file was verified
   byte-identical before the passing run. Anyone re-running this suite should keep that
   instruction — a silent 401 here reads like an auth defect when it is a transcription bug.

2. **Emulator tokens expire after one hour.** A suite that outlives the token turns every expected
   403 into a 401. The local runner preflights and aborts with the real reason; the TestSprite
   tests do not, so re-mint before a run.

3. **Fixtures are shared, stateful documents; order matters.** TC006 must precede TC004, which
   moves `FINANCE_LOW` out of `Finance`. Re-seed with `npm run testsprite:seed:emulator` before any
   run — the guide's fixed idempotency keys otherwise replay a previous run's cached result.

4. **Firestore rules remain untested.** The emulator enforces `firestore.rules`, so the client-side
   lock on `status` / `disbursementSerial` / `disbursementHash` / `workflowHistory` — the security
   property `TESTSPRITE_GUIDE.md` opens with — is now testable but has no test. This is the largest
   remaining gap in governance coverage.

5. **The cloud tenant cannot mint tokens any more, by design.** `assertNoHumanAccounts` refuses to
   issue credentials where any account is a real person. `npm run testsprite:setup` therefore fails
   against `gen-lang-client-0108196339`; use the `:emulator` variants.
