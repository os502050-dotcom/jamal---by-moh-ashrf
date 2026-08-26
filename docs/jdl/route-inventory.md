# Route Inventory

The application does not declare one `<Route>` per screen. `useAppNavigation` converts `location.pathname.substring(1)` to `activeTab`; `AppRoutes` conditionally renders a screen. All workspace screens inherit the Firebase-backed Auth gate and `DashboardShell`.

| Path | Module/screen | Protection | Lazy | Server V2 |
| --- | --- | --- | --- | --- |
| `/` / `/dashboard` | Dashboard | authenticated + matrix | embedded lazy | partial bridge |
| `/field-tasks` | Field tasks | matrix | yes | Firebase |
| `/operating-year` | Operating year | matrix | yes | Firebase |
| `/beneficiaries` | Beneficiaries | matrix | yes | Firebase |
| `/secret-cases` | Sensitive cases | `VIEW_SECRET_CASES` plus matrix | yes | Firebase |
| `/requests` | Aid requests | matrix/fine permissions | yes | Firebase |
| `/correspondence` | Internal messages | matrix | yes | Firebase |
| `/eid-adha` | Adha season | matrix | yes | Firebase |
| `/ramadan-eid` | Ramadan/Eid | matrix | yes | Firebase |
| `/winter-season` | Winter | matrix | yes | Firebase |
| `/education-solidarity` | Education | matrix | yes | Firebase |
| `/seasons-budget` | Seasonal budgets | matrix | yes | Firebase |
| `/budget` | Budget manager | matrix | yes | Firebase |
| `/admin?tab=structure` | Administrative structure | admin matrix | yes | Firebase/legacy models |
| `/admin?tab=board&section=members` | Board members | admin matrix | yes | Firebase |
| `/admin?tab=board&section=meetings-decisions` | Meetings/decisions | admin matrix | yes | Firebase |
| `/policy-rules` | Eligibility rules | any authenticated policy path | embedded | Firebase |
| `/policy-programs` | Programs/axes | any authenticated policy path | embedded | Firebase |
| `/policy-contact` | Contact metadata | any authenticated policy path | embedded | Firebase |
| `/audit-logs` | Audit log | matrix | yes | Firebase |
| `/notifications` | Notification center | matrix | yes | Firebase |
| `/settings` | Settings | matrix | embedded lazy | partial Server V2 |
| `/super-admin` | Super-admin | role/super-admin condition | yes | Firebase |
| `/admin-assistant` | AI assistant | custom access helper | yes | non-V2/AI |
| `/reports` | Reports | matrix | yes | mixed/mostly Firebase |

## Redirects and risks

`/admin-messages` redirects to `/correspondence`; `/admin`, `/admin-apparatus`, `/admin-resources`, `/admin-structure`, and `/admin-board` normalize to query-based admin routes. This is intentional legacy compatibility but creates duplicate URL identities. Unknown paths can become unmatched `activeTab` and rely on authorization/shell behavior rather than a dedicated declarative 404 route. Policy paths are broadly authorized by prefix and need explicit permission mapping in the redesign.
