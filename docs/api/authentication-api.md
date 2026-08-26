# Authentication API (Identity Core)

Auth Foundation registers login, refresh, logout, logout-all, me, sessions, session revoke, change-password, and password-reset routes under `/api/v2/auth`. Workflow handlers are fail-closed with `AUTH_WORKFLOW_NOT_ENABLED`; no login or token workflow is claimed as implemented. Protected routes require Bearer authentication.
