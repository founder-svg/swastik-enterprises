# Hosting switch — GitHub Pages is the primary host (Option 3)

Netlify production deploys are paused for this billing cycle, so the live
website runs on **GitHub Pages** (free, auto-deploys on every push to
`main` via `.github/workflows/deploy-pages.yml`).

## Current production DNS (Namecheap → GitHub Pages)

| Type | Host | Value | Notes |
|---|---|---|---|
| A | `@` | `185.199.108.153` | GitHub Pages apex |
| A | `@` | `185.199.109.153` | GitHub Pages apex |
| A | `@` | `185.199.110.153` | GitHub Pages apex |
| A | `@` | `185.199.111.153` | GitHub Pages apex |
| CNAME | `www` | `founder-svg.github.io.` | Main website |
| CNAME | `admin` | `founder-svg.github.io.` | Staff Workspace entry (`/admin`) |
| CNAME | `superadmin` | `founder-svg.github.io.` | Super Admin entry (`/super-admin`) |
| CNAME | `create` | `founder-svg.github.io.` | Builder onboarding entry (`/onboard`) |

Repo setting: **Settings → Pages → Custom domain** = `www.swastiklands.online`
(root `CNAME` file in the repo root included in builds), HTTPS enforced.

> GitHub Pages serves one custom domain per repository. The `admin`,
> `superadmin`, and `create` hosts therefore resolve to the same Pages
> deployment; the SPA detects the hostname (`SubdomainEntry` in
> `src/AppV2.tsx`) and routes each host to its portal:
> `admin… → /admin`, `superadmin… → /super-admin`, `create… → /onboard`.

## Role-separated entry points (single GitHub Pages deployment)

Each staff hostname is locked to exactly one portal by the SPA guard
(`SubdomainEntry` in `src/AppV2.tsx`) — any other path on that host bounces
to its home portal; deep links inside the allowed portal still work:

| Host | Allowed paths | Landing |
|---|---|---|
| `admin.swastiklands.online` | `/admin`, `/login`, `/signup` | Staff Workspace |
| `superadmin.swastiklands.online` | `/super-admin/*`, `/login`, `/signup` | Super Admin |
| `create.swastiklands.online` | `/onboard`, `/create` | Builder Onboarding |
| `www.swastiklands.online` / apex | everything (public + portal paths) | Client website |

## Rollback to Netlify (if/when the billing pause lifts)

1. Namecheap: replace the four `@` A records with Netlify's apex IPs
   `75.2.60.5` and `99.83.190.102`.
2. Change `www`, `admin`, `superadmin`, `create` CNAME values to
   `swastik-enterprises-rz8y.netlify.app.`
3. Netlify → Trigger deploy → Clear cache and deploy site.
4. Use the Netlify token/API only if a certificate renewal is needed;
   revoke any personal access token immediately after use.

## Feature impact on GitHub Pages

- ✅ Website, viewer, Admin, Builder Portal, Super Admin: fully working.
- ✅ Blocks, dimensions, calibrations: saved in browser localStorage.
- ⚠️ Netlify Functions/Blobs (`/api/geo-calibrations`, `/api/tenant-*`)
  are unavailable on GitHub Pages — cloud saves report
  `not-configured` and fall back to local storage + baked defaults.
  Cross-device sync resumes automatically if/when the site is
  redeployed on Netlify.
