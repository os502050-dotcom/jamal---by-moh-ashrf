# Route Metadata

`appRouteCatalog` is the new typed source of truth. Every entry defines a unique id and canonical path, Arabic labels, icon, group/order, optional effective-permission requirement, layout, screen key, data-source status, navigation visibility, searchability, feature status, aliases, and optional badges.

Canonical admin paths are stable (`/admin/structure`, `/admin/board/members`, `/admin/board/meetings-decisions`). Query-based legacy URLs remain aliases and are resolved without breaking bookmarks.
