# Legacy Coexistence

The legacy `DashboardShell`, `AppSidebar`, `GlobalHeader`, `AppRoutes`, Zustand navigation state, lazy screens, and Firebase-connected flows remain untouched. The new shell is not mounted in production. Admin canonical URLs map to the current query URLs, and `/admin-messages` resolves to correspondence.

The preview imports mock fixtures only and is intentionally excluded from the production barrel.
