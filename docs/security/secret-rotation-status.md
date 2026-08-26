# Secret Rotation Status

الحالة مبنية على فحص أسماء الملفات والمتغيرات فقط؛ لم تُعرض أي قيمة.

| Secret Name | File | Used By | Tracked In Git | Needs Rotation | Rotation Status |
|---|---|---|---|---|---|
| Gemini API key | `.env*` / server environment | Gemini OCR and admin AI | No (files removed from index) | Yes — historical exposure | MANUAL ROTATION REQUIRED |
| Firebase service-account credential | `.secrets/firebase-service-account.json`, `firebase-credentials.json` | Firebase Admin SDK | No (files removed from index) | Yes — historical exposure | MANUAL ROTATION REQUIRED |
| SMTP username/password or app password | `.env*` / server environment | Nodemailer email transport | No (environment files removed from index) | Yes — historical exposure | MANUAL ROTATION REQUIRED |
| TestSprite tokens | `.env.testsprite` / local environment | TestSprite scripts | No | Yes if previously valid | MANUAL ROTATION REQUIRED |
| Firebase web API key | `.env*` / Vite client environment | Firebase web client | No | No secret by itself; review restrictions | NOT APPLICABLE |
| Firebase project/database identifiers | `.env.example` | Client/server configuration | Yes (placeholder only) | No | NOT APPLICABLE |

`MANUAL ROTATION REQUIRED` means the application owner must rotate the credential outside this task.
