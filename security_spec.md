# Core Security Specification & Granular RBAC TDD

This security specification implements granular, enterprise-grade access control for the "مؤسسة جمال الخير" platform. Security rules are decoupled from rigid user types and bound tightly to individual permission assertions.

## 1. Data Security Invariants

* **Invariant 1 (RBAC Self-Escalation Guard):** Users may not modify their own `roleId`, `permissions`, or `isActive` status. Only approved operators or authorized managers can update account statuses and RBAC settings.
* **Invariant 2 (Secret Cases Visibility Vault):** Beneficiary cases flagged as `isSecret == true` cannot be read by users lacking `view_secret_cases` even if they have the general `view_beneficiaries` permission.
* **Invariant 3 (Finance Modification Guard):** Budgets, staff salaries, payroll records, and seasonal campaign allocations cannot be altered without `manage_finance`, `manage_payroll`, or `manage_budget` respectively.
* **Invariant 4 (Audit Trail Immutability):** Logs recorded in the `audit_logs` collection can only be appended (created) and can never be parsed, edited, or deleted.

---

## 2. The "Dirty Dozen" Malicious Exploitation Payloads

The rules are designed to prevent the following 12 state-breaching exploits:

### Payload 1: Self-Privilege Escalation on Signup
* **Collection:** `users/attacker_uid`
* **Exploit Details:** Attacker attempts to register a new profile directly setting `roleId: "admin"` and custom permissions.
```json
{
  "uid": "attacker_uid",
  "fullName": "Malicious User",
  "email": "attacker@gmail.com",
  "roleId": "admin",
  "permissions": ["manage_users", "manage_finance"],
  "isActive": true,
  "createdAt": "2026-05-23T21:11:29Z"
}
```
* **Expected Result:** `PERMISSION_DENIED` (only validated managers can set roles and permissions).

### Payload 2: Circumventing Custom Permission Overrides
* **Collection:** `users/existing_user_uid`
* **Exploit Details:** Attacker attempts to update their own field to append a privileged permission `approve_aid_requests`.
```json
{
  "uid": "existing_user_uid",
  "roleId": "data_entry",
  "permissions": ["view_beneficiaries", "approve_aid_requests"]
}
```
* **Expected Result:** `PERMISSION_DENIED` (affectedKeys().hasOnly forbids modification of RBAC maps by self).

### Payload 3: Accessing Sensitive PII (Secret Case Leak)
* **Collection:** `beneficiaries/secret_case_1`
* **Exploit Details:** A user possessing general `view_beneficiaries` permission attempts to read a record where `isSecret: true`.
```json
GET /beneficiaries/secret_case_1
// Content: { "fullName": "Jane Doe", "nationalId": "12345678", "isSecret": true }
```
* **Expected Result:** `PERMISSION_DENIED` (lacks explicit `view_secret_cases`).

### Payload 4: Arbitrary Creation of Aid Request Without permission
* **Collection:** `aidRequests/req_99`
* **Exploit Details:** Signed-in user without `create_aid_requests` attempting to submit a budget release or aid.
```json
{
  "beneficiaryId": "ben_1",
  "requestedAmount": 10000,
  "status": "Pending"
}
```
* **Expected Result:** `PERMISSION_DENIED`.

### Payload 5: Overwriting Closed/Terminal Financial Requests
* **Collection:** `aidRequests/req_123`
* **Exploit Details:** Attacker attempts to update/alter an already approved / terminal request.
* **Expected Result:** `PERMISSION_DENIED`.

### Payload 6: Erasing the Audit Evidence
* **Collection:** `audit_logs/log_999`
* **Exploit Details:** Attacker attempts to delete or clear audit lines.
```json
DELETE /audit_logs/log_999
```
* **Expected Result:** `PERMISSION_DENIED` (no delete operations are allowed for `audit_logs`).

### Payload 7: Modifying Existing System-Wide Logs
* **Collection:** `audit_logs/log_999`
* **Exploit Details:** Attacker attempts to modify log parameters to point to a different actor or override dates.
```json
UPDATE /audit_logs/log_999 SET userFullName = "Trusted Authority"
```
* **Expected Result:** `PERMISSION_DENIED`.

### Payload 8: Hijacking Board Meetings Setup
* **Collection:** `meetings/meeting_456`
* **Exploit Details:** A basic data entry employee attempts to alter the schedule/link of a high-priority board meeting.
```json
{
  "title": "تصريف مستحقات المجلس",
  "date": "2026-05-24",
  "createdBy": "attacker"
}
```
* **Expected Result:** `PERMISSION_DENIED` (lacks `manage_meetings`).

### Payload 9: Unauthorized Budget Inflow Alteration
* **Collection:** `budgets/budget_y26`
* **Exploit Details:** External client trying to insert fake collection logs or change spent balance values.
* **Expected Result:** `PERMISSION_DENIED` (lacks `manage_finance` or `manage_budget`).

### Payload 10: Injecting Malicious Document Assets
* **Collection:** `documents/doc_inject`
* **Exploit Details:** Non-authorized account trying to upload a board decree record.
* **Expected Result:** `PERMISSION_DENIED` (lacks `manage_documents`).

### Payload 11: Tampering with Employee Payroll & Bonuses
* **Collection:** `staffPayments/payment_jan_26`
* **Exploit Details:** A user attempts to write a salary payment item representing unapproved bonuses.
```json
{
  "staffId": "emp_1",
  "amount": 75000,
  "type": "Bonus"
}
```
* **Expected Result:** `PERMISSION_DENIED` (lacks `manage_payroll`).

### Payload 12: Campaign Funds Extraction
* **Collection:** `ramadanBudget/ram_entry_3`
* **Exploit Details:** A basic investigator attempting to write debit values to raw campaign accounts.
* **Expected Result:** `PERMISSION_DENIED` (lacks campaign or budget authority).

---

## 3. Rules Test Framework Definition

All core collection gates will be audited and covered by unit assertions to guarantee math logic safety. Security evaluations run recursively:
1. Integrity analysis
2. Strict schemas size restrictions
3. Relational access.
