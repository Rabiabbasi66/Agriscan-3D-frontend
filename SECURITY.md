# Security Policy

## Reporting a vulnerability

Please report security issues privately — do **not** open a public issue.

- Email: **security@agriscan.example** *(placeholder — replace with a real
  monitored address before sharing this repo publicly)*
- Or use GitHub's private vulnerability reporting: repo → Security →
  "Report a vulnerability".

Include: affected page/component, reproduction steps, and impact.
We aim to acknowledge within 72 hours.

## Secrets

- **Secrets are never committed.** Only `VITE_*` public config (API base
  URL, optional Sentry DSN) belongs in frontend env vars — never API keys
  with secret scopes.
- The backend URL is public by design; all sensitive operations require a
  JWT from the backend.
- If you believe a secret leaked, rotate it on the backend side
  (`backend/docs/ROTATION_RUNBOOK.md`) — the frontend holds no server
  secrets.
- CI runs gitleaks on every PR/push to catch newly introduced secrets.
