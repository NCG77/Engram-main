# Security Policy

## Supported Versions

Security fixes are applied to the latest state of the `main` branch of `Engram-main`.

| Branch / Version | Supported |
| :--- | :--- |
| `main` (latest) | Yes |
| Older commits / archived forks | No |

---

## Reporting a Vulnerability

We take security issues seriously—especially those involving authentication (`JWT`), user diary/reflection privacy, prompt/API key exposure, CORS configuration, or database access.

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

Instead, please report them privately through either of these channels:

1. **GitHub Private Vulnerability Reporting** (Preferred):
   Submit a confidential security advisory via [GitHub Security Advisories](https://github.com/NCG77/Engram-main/security/advisories/new).
2. **Direct Email**:
   Send an email to `justin.cider.dm@gmail.com` with the subject line `[SECURITY] Engram Vulnerability Report`.

### What to Include in Your Report

To help us reproduce and resolve the issue quickly, please include:

- A clear description of the vulnerability and its potential impact
- Affected component(s) (`Backend/`, `engram-complete/`, routes, or models)
- Step-by-step reproduction instructions or proof-of-concept payload (without accessing other users' private data)
- Any suggested remediation if known

---

## Response Timeline

- **Acknowledgment**: Within **48–72 hours** of receiving the report
- **Assessment & Triage**: Within **5 business days**
- **Remediation & Disclosure**: We will coordinate a fix and credit reporters responsibly (upon request) once a patch has been deployed to `main`.

---

## Security Best Practices for Contributors

- Never commit `.env` files, database URIs, JWT secrets, Groq API keys, or hardcoded credentials.
- Validate and bound all external inputs on `Backend/` routes and enforce authentication middleware on private endpoints.
