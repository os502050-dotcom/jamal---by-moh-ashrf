# Design Debt Register

| Priority | Debt | Type |
| --- | --- | --- |
| P0 | Firebase-centric identity/data contracts conflict with Server V2 | technical/integration |
| P0 | No single route metadata/permission/source-of-truth | architecture/UX |
| P0 | Duplicate DesignSystem primitives with incompatible behavior | component/accessibility |
| P0 | No systematic accessibility gate | accessibility |
| P1 | Monolithic store and broad realtime subscriptions | performance/technical |
| P1 | Hardcoded Tailwind colors/radii/shadows/spacing across screens | visual/CSS |
| P1 | Global dark-mode overrides rely on `!important` and class interception | CSS/theme |
| P1 | Modal/table patterns are inconsistent and desktop-biased | responsive/UX |
| P1 | Physical RTL spacing and icon direction are not governed | RTL |
| P1 | Three feedback/toast ecosystems and inconsistent async states | UX/component |
| P2 | Legacy/canonical admin route aliases coexist | routing |
| P2 | Seasonal screens and board/admin surfaces duplicate patterns | component |
| P2 | Print system diverges from screen design tokens | visual/maintenance |
| P2 | Mixed date/number/currency formatting | content/design |
| P3 | Optional AI, PWA, Electron and Tauri surfaces complicate testing | platform |

## Recommended remediation sequence

Tokens and accessibility contract → primitives → shell/navigation → Server V2 adapters/auth → high-value workflows → tables/forms/dialogs → dashboards/reports → secondary/seasonal screens → legacy deletion.
