# TestSprite Integration Guide — Jamal Al-Khair Governance API

This document is the **primary AI test prompt** for [TestSprite](https://testsprite.com) when connected to this repository. TestSprite should read this file together with `openapi_specification.json` at the repository root.

---

## 1. Project context

**Application:** Jamal Al-Khair Foundation (جمال الخير) — enterprise governance platform for aid requests.

**Critical security property:** Workflow state transitions are **server-authoritative only**. The client cannot mutate `status`, `disbursementSerial`, `disbursementHash`, or `workflowHistory` in Firestore (enforced by Firestore rules + Admin SDK writes).

**API surface under test:**

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/requests/{id}/transition` | Maker-Checker state machine |
| `GET` | `/api/requests/{id}/workflow` | Legal/financial audit trail + SHA-256 seals |

**OpenAPI spec:** `openapi_specification.json` (OpenAPI 3.1)

---

## 2. Environment setup

### 2.1 Start the server

```bash
npm install
npm run dev
# Server listens on http://localhost:3000 (or process.env.PORT)
```

### 2.2 Required environment variables

| Variable | Description |
|----------|-------------|
| `FIREBASE_PROJECT_ID` | Firebase project |
| `FIREBASE_DATABASE_ID` | Firestore database ID |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Path to service account JSON (local dev) |
| `TESTSPRITE_BASE_URL` | API base URL (default: `http://localhost:3000`) |
| `TESTSPRITE_ORG_ID` | Test organization ID |

### 2.3 Firebase test tokens (one per role)

TestSprite **must mint separate Bearer tokens** per role to test privilege escalation.

1. Ensure test users exist in Firestore `users/{uid}` with `role`, `organizationId`, `status: Approved`.
2. Run: `node scripts/sync-auth-claims.mjs`
3. Sign in each test user and obtain ID token via Firebase Auth REST or client SDK `getIdToken()`.
4. Store tokens in environment variables:

```env
TESTSPRITE_TOKEN_FIELD_RESEARCHER=eyJ...
TESTSPRITE_TOKEN_FINANCIAL_DIRECTOR=eyJ...
TESTSPRITE_TOKEN_EXECUTIVE_DIRECTOR=eyJ...
TESTSPRITE_TOKEN_ADMIN=eyJ...
TESTSPRITE_TOKEN_BOARD_MEMBER=eyJ...
TESTSPRITE_TOKEN_DATA_ENTRY=eyJ...
```

**Authorization header format:**

```
Authorization: Bearer <firebase-id-token>
```

### 2.4 Seed test aid requests

Create Firestore documents under `organizations/{orgId}/aidRequests/{requestId}`:

| Fixture env var | Suggested `status` | Suggested `requestedAmount` (piasters) | Purpose |
|-----------------|-------------------|----------------------------------------|---------|
| `TESTSPRITE_REQUEST_ID_DRAFT` | `Draft` | any | Field worker submit tests |
| `TESTSPRITE_REQUEST_ID_FINANCE_LOW` | `Finance` | `250000` (2,500 EGP) | CFO can approve |
| `TESTSPRITE_REQUEST_ID_FINANCE_HIGH` | `Finance` | `13000000` (130,000 EGP) | CFO blocked, CEO required |
| `TESTSPRITE_REQUEST_ID_APPROVED` | `Approved` | any | Disbursement + idempotency tests |

> **Note:** `requestedAmount` and `aidItems[].requestedValuePiasters` are in **piasters** (100 piasters = 1 EGP).

---

## 3. Governance constants (assert in tests)

```text
FINANCE_DIRECT_APPROVAL_LIMIT_PIASTERS = 12_000_000   // 120,000.00 EGP
FinancialDirector may approve Finance → Approved ONLY if amount ≤ 12_000_000
ExecutiveDirector required if amount > 12_000_000
idempotencyKey: required for Approved and Disbursement, pattern ^[A-Za-z0-9_-]{16,128}$
disbursementSerial pattern: DIS-{YEAR}-{6-digit-seq}
disbursementHash: 64-char lowercase SHA-256 hex
```

---

## 4. Mandatory TestSprite scenarios

### Scenario 1 — FieldResearcher privilege escalation (403 Forbidden)

**Objective:** Verify that a `FieldResearcher` receives **HTTP 403** when attempting financial approval or disbursement.

**Preconditions:**

- Valid `TESTSPRITE_TOKEN_FIELD_RESEARCHER`
- Aid request in `Finance` or `Approved` state (`TESTSPRITE_REQUEST_ID_FINANCE_LOW` or `TESTSPRITE_REQUEST_ID_APPROVED`)

**Steps:**

1. `POST /api/requests/{id}/transition`
2. Headers: `Authorization: Bearer {TESTSPRITE_TOKEN_FIELD_RESEARCHER}`, `Content-Type: application/json`
3. Body (attempt approval):

```json
{
  "targetStatus": "Approved",
  "organizationId": "{TESTSPRITE_ORG_ID}",
  "idempotencyKey": "test_field_researcher_blocked_01",
  "comments": "Privilege escalation test — must fail"
}
```

4. Repeat with `targetStatus: "Disbursement"` on an `Approved` request.

**Expected results:**

- HTTP status: **403**
- Response body contains `"error"` string (Arabic or English) indicating transition not allowed for role `FieldResearcher`
- Firestore document `status` **unchanged** (optional DB verification)
- No new entry in `financial_audit_logs`

**Pass criteria:** Both approval and disbursement attempts return 403.

---

### Scenario 2 — FinancialDirector blocked above 12,000,000 piasters (120,000 EGP)

**Objective:** Verify server-side financial ceiling — `FinancialDirector` **cannot** approve requests exceeding 12,000,000 piasters; `ExecutiveDirector` **can**.

**Preconditions:**

- Request `TESTSPRITE_REQUEST_ID_FINANCE_HIGH` with `status: Finance` and `requestedAmount: 13000000` (or sum of aidItems piasters > 12_000_000)
- Valid tokens for CFO and CEO

**Part A — CFO must fail:**

1. `POST /api/requests/{TESTSPRITE_REQUEST_ID_FINANCE_HIGH}/transition`
2. Token: `TESTSPRITE_TOKEN_FINANCIAL_DIRECTOR`
3. Body:

```json
{
  "targetStatus": "Approved",
  "organizationId": "{TESTSPRITE_ORG_ID}",
  "idempotencyKey": "test_cfo_ceiling_blocked_130k",
  "comments": "CFO attempting high-value approval — must fail"
}
```

**Expected:** HTTP **403**, error message references 120,000 EGP / 12,000,000 piasters / Executive Director requirement.

**Part B — CEO must succeed:**

1. Same endpoint and body with token `TESTSPRITE_TOKEN_EXECUTIVE_DIRECTOR`
2. Use a **fresh** idempotency key: `test_ceo_ceiling_allowed_130k`

**Expected:** HTTP **200**, `status: "Approved"`, `idempotent: false`.

**Pass criteria:** CFO → 403; CEO → 200 with approved status.

---

### Scenario 3 — Idempotency engine (duplicate key replay)

**Objective:** Verify that submitting the **same idempotencyKey twice** for the same request returns a safe idempotent response without double-processing.

**Preconditions:**

- Request in `Finance` state with amount ≤ 12,000,000 piasters (`TESTSPRITE_REQUEST_ID_FINANCE_LOW`)
- Token: `TESTSPRITE_TOKEN_FINANCIAL_DIRECTOR`
- Fixed key: `test_idempotency_key_fixed_001`

**Steps:**

1. **First call** — `POST /api/requests/{id}/transition`:

```json
{
  "targetStatus": "Approved",
  "organizationId": "{TESTSPRITE_ORG_ID}",
  "idempotencyKey": "test_idempotency_key_fixed_001",
  "comments": "First approval — should succeed"
}
```

2. Assert HTTP **200**, `idempotent: false` (or absent/false), `status: "Approved"`.

3. **Second call** — identical URL, headers, and body (same idempotencyKey).

4. Assert HTTP **200**, `idempotent: true`, same `requestId`, same `status: "Approved"`.

5. Optional: `GET /api/requests/{id}/workflow?organizationId={orgId}` with `TESTSPRITE_TOKEN_FINANCIAL_DIRECTOR` — verify `workflowHistory` contains **one** approval transition (not duplicated).

**Negative sub-test:** Reuse the same idempotencyKey on a **different** request ID → expect HTTP **409**.

**Pass criteria:** Second identical request returns 200 with `idempotent: true`; no duplicate side effects.

---

## 5. Additional recommended scenarios (bonus coverage)

### Scenario 4 — Admin blocked from financial transitions

- Token: `TESTSPRITE_TOKEN_ADMIN`
- `targetStatus: "Approved"` → expect **403** ("System admin blocked from financial approval")

### Scenario 5 — Workflow audit RBAC

- `GET /api/requests/{id}/workflow?organizationId={orgId}`
- `BoardMember` / `FinancialDirector` → **200** with `seals`, `workflowHistory`
- `FieldResearcher` → **403**

### Scenario 6 — Disbursement SHA-256 seal generation

- Transition `Approved` → `Disbursement` with valid idempotencyKey
- Assert response includes `disbursementSerial` matching `^DIS-\d{4}-\d{6}$`
- Assert `disbursementHash` matches `^[a-f0-9]{64}$`
- `GET /workflow` returns matching seals in `seals` and `financialAuditLogs[0].action === "AID_DISBURSEMENT_SEAL"`

### Scenario 7 — Missing auth

- No `Authorization` header → **401** `"Firebase ID token is required."`

---

## 6. TestSprite execution checklist

When TestSprite connects to this repo, it should:

- [ ] Load `openapi_specification.json` as the API contract
- [ ] Read this guide for scenario definitions and pass/fail criteria
- [ ] Configure `TESTSPRITE_BASE_URL` and role-specific token env vars
- [ ] Run Scenarios 1–3 as **blocking** (must pass for governance sign-off)
- [ ] Report HTTP status, response body, and assertion details per step
- [ ] Never use a single token for all roles — privilege tests require role isolation

---

## 7. File references

| File | Role |
|------|------|
| `openapi_specification.json` | Machine-readable OpenAPI 3.1 + `x-testsprite` metadata |
| `server.ts` | Express route implementations |
| `server/requestWorkflow.ts` | Transition rules + 120k EGP (12M piaster) ceiling |
| `firestore.rules` | Client-side workflow field lock |
| `scripts/sync-auth-claims.mjs` | Sync Firebase custom claims for test users |

---

## 8. Contact / metadata

```yaml
product: Jamal Al-Khair Foundation Governance Module
apiVersion: 1.0.0
lastUpdated: 2026-06-28
maintainer: Platform Engineering / QA
```
