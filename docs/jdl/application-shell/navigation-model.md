# Navigation Model

`buildNavigation()` derives desktop or mobile groups from route metadata and a list of effective permission codes. It performs no role-name checks, removes unauthorized entries, removes empty groups, and preserves metadata ordering. `searchNavigation()` uses the same filtered result, so global search cannot reveal inaccessible routes.

`legacyCompatibleHref()` keeps current query-based admin navigation operational during migration. `resolveRoute()` identifies both canonical and legacy URLs.
