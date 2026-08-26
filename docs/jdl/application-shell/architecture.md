# Application Shell Architecture

The new shell lives exclusively in `src/app-shell`. Its layers are: typed route metadata, pure navigation derivation, injected shell view models, JDL-based components, isolated preview, and tests. It imports no product screen, Firebase adapter, backend client, or legacy shell. The production `App.tsx`, `AuthenticatedWorkspace`, and `DashboardShell` remain unchanged.

Dependency direction is `types → route metadata → navigation → components → preview`. Product screens may later consume the public barrel; the shell never imports them.
