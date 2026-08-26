# Route-by-route Migration Plan

1. Validate preview with representative effective-permission sets.
2. Add a development-only host outside production navigation.
3. Introduce a router adapter that supplies location and `onNavigate`.
4. Migrate one low-risk static policy route.
5. Validate authorization, RTL, focus, PWA, and rollback.
6. Migrate read-only reports and notifications.
7. Migrate operational screens individually.
8. Retire `activeTab` only after all aliases and bookmarks are proven.

Rollback is removal of the per-route adapter; the legacy shell remains available throughout.
