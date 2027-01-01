# Production Checklist — Frontend (React/Vite on Vercel)

Status legend: ✅ done in code · 🔧 manual step required · ↩️ rollback note

## Deploy & runtime

- ✅ SPA rewrite in `vercel.json` — `/forgot-password`, `/reset-password`
      and any future client route serve `index.html`
- ✅ Security headers via `vercel.json` (CSP, nosniff, frame-deny,
      referrer/permissions policy); `/assets/*` immutable caching
- ✅ `Cache-Control: no-store` on API responses (backend middleware)
- ✅ Cold-start UX: `prewarmBackend()` fires `/health` on load;
      `ServerWakeBanner` shows "Waking up the server, please wait…"
      (EN/UR) for slow first requests — no raw errors for cold starts
- ✅ Error boundary wraps every major section; session-expired handling
- ✅ Auth tokens in `sessionStorage` (cleared on tab close) — see
      `src/services/api.js`
- 🔧 Set `VITE_SENTRY_DSN` (+ optional `VITE_SENTRY_ENVIRONMENT`) in Vercel
      env vars to enable error monitoring — disabled by default; scrubber
      strips auth headers, cookies, bodies and message text
- 🔧 `VITE_API_BASE_URL` must point at the Modal backend URL
- 🔧 CI: `.github/workflows/ci.yml` runs `npm ci`, `npm test`, `vite build`,
      gitleaks on every PR/push
- 🔧 Dependabot enabled for npm + github-actions (weekly)

## Demo data honesty

- ✅ Every simulated panel carries a consistent **Demo data** badge:
      AlertFeed, StatsCards, ScanDashboard breakdown, FieldHealthMap,
      FarmViewer3D HUD, Minimap — none is presented as real AI output

## Security

- ✅ No secrets in repo — `.env*` files are not committed (only
      `.env.example` names); gitleaks CI gate on new commits
- ✅ CSP `connect-src` limited to self + https/wss; `object-src 'none'`
- 🔧 `SECURITY.md` at repo root — report vulnerabilities privately

## Rollback

- Vercel → Deployments → pick previous production deployment → "Promote to
  Production". Instant, no rebuild needed.
- Code-level: `git revert` the merge commit on `master` and push — Vercel
  redeploys automatically.
- Env vars: Vercel → Settings → Environment Variables → update + redeploy.
