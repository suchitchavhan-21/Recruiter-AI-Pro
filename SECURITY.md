# Security Policy

## Supported Versions

Security updates and patches are applied to the `main` branch.

| Version / Branch | Supported |
| --- | --- |
| `main` | Yes |
| Earlier snapshots | No |

## Reporting a Vulnerability

If you discover a security vulnerability in **Recruiter AI Pro**, please report it responsibly rather than opening a public GitHub issue:

1. Use **GitHub Private Vulnerability Reporting** (`Security -> Advisories -> Report a vulnerability` on [suchitchavhan-21/Recruiter-AI-Pro](https://github.com/suchitchavhan-21/Recruiter-AI-Pro/security/advisories)) if enabled, or contact the repository maintainer directly.
2. Include clear reproduction steps, affected files or endpoints, impact assessment, and any suggested remediation.
3. Allow reasonable time for triage and a patched release before public disclosure.

## Built-In Application Security Controls

* **Authentication & Sessions**: `HttpOnly` JWT cookies (`SameSite=Lax`, HTTPS-aware `Secure` flag), refresh token rotation preserving `authTime` and `mfaVerified` claims, double-submit CSRF protection on cookie writes, and server-side session revocation (`token_version`).
* **Password Recovery**: 8-digit CSPRNG OTP hashed via keyed HMAC (`OTP_HMAC_SECRET`), 8-minute TTL, 5-attempt lockout, 60-second resend cooldown, fail-safe invalidation on delivery error, and single-use reset grants.
* **Authorization & Admin Governance**: Granular role/permission checks, `super_admin` escalation prevention on role assignments, MFA lockout tracking, and append-only audit logs.
* **File Uploads & Parsing**: Strict MIME/extension allowlists, sanitized filenames, and magic-byte validation (`%PDF-`, `PK\x03\x04` DOCX, OLE2 `.doc`, plain-text binary/script guards) for resumes and RAG uploads.
* **Production Secret Requirements**: Never commit `.env` files or API keys (`GEMINI_API_KEY`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `EMAIL_API_KEY`, `JWT_SECRET`, `JWT_REFRESH_SECRET`). Use `.env.example` as a template only.
