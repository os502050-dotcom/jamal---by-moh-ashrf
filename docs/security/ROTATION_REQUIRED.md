# ROTATION REQUIRED

The following credentials may have been exposed through the current or historical Git tree. Rotate them manually before production release; do not paste replacement values into the repository.

| Credential | Why | Where to change it | Still valid? | Blocks launch? |
|---|---|---|---|---|
| Firebase Service Account / private key | Previously tracked credential files | Google Cloud IAM / Firebase service accounts, then deployment environment | Unknown until revoked | Yes |
| Gemini API Key | Previously present in environment files and used by server AI/OCR | Google AI Studio or Google Cloud credentials and server environment | Unknown until revoked | Yes |
| SMTP password or Gmail App Password | Previously present in environment files and used by Nodemailer | Mail provider security settings and server environment | Unknown until revoked | Yes |
| TestSprite tokens | Previously present in test environment file | TestSprite account/project settings | Unknown | No, unless tests are required for release |
| Any JWT/session secret discovered in history | Requires history scan and owner confirmation | The issuing service and server environment | Unknown | Yes if used in production |

After rotation, revoke the old values, update the deployment secret store, and record completion as `ROTATED` in `secret-rotation-status.md`.
