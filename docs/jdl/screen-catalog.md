# Screen Catalog

Status vocabulary: **active**, **partial**, **legacy-active**, **placeholder/mixed**.

| Screen | Audience | Current status | Data source |
| --- | --- | --- | --- |
| Auth gate/loading/registration | all users | active legacy | Firebase Auth/Firestore |
| Dashboard | operational users | partial bridge | mixed; Server V2 bridge exists |
| Field tasks | field staff | active legacy | Firestore |
| Operating year | admins | active legacy | Firestore collections |
| Beneficiaries | beneficiary staff | active legacy | Firestore |
| Secret cases | privileged staff | active legacy | Firestore |
| Aid requests | case/workflow staff | active legacy | Firestore |
| Correspondence | staff | active legacy | Firestore |
| Four seasonal projects | program staff | active legacy/duplicated | Firestore |
| Seasonal budgets | finance/program staff | active legacy | Firestore |
| General budget | finance | active legacy | Firestore |
| Administrative structure | admins | legacy-active | Firestore; not Server V2 module UI |
| Board members | board admins | active legacy | Firestore |
| Meetings and decisions | board admins | active legacy | Firestore |
| Eligibility policy | policy admins | active legacy | Firestore |
| Programs/axes policy | policy admins | mixed/deprecated axes present | Firestore/config |
| Contact policy | policy admins | active legacy | Firestore |
| Audit logs | privileged admins | active legacy | Firestore |
| Notifications | authenticated users | active legacy | Firestore listeners |
| Settings | admins | partial Server V2 bridge | mixed |
| Super-admin | system admin | active legacy | Firebase organizations/users |
| AI assistant | selected admins | optional active | Gemini integration |
| Reports | privileged users | mixed | local/Firebase; partial V2 |
| Documents manager | embedded feature | active legacy | Firestore/Storage abstraction absent in UI |

No screen is yet considered production-integrated with Server V2 end to end. Visual completeness does not imply backend integration completeness.
