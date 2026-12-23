# Multi-repo split — architecture & runbook

## Repos (all GitHub Pages, free, auto-deploy on push to `main`)

| Repo | Host | Portal | Entry |
|---|---|---|---|
| `founder-svg/swastik-enterprises` | `www.swastiklands.online` | Main website + client viewer | `/`, `/viewer/:slug`, `/p/:slug`, `/onboard` (redirects to create host) |
| `founder-svg/swastik-admin` | `admin.swastiklands.online` | Staff Workspace | `/admin/*` |
| `founder-svg/swastik-superadmin` | `superadmin.swastiklands.online` | Super Admin | `/super-admin/*` |
| `founder-svg/swastik-create` | `create.swastiklands.online` | Builder onboarding | `/onboard` |

## Shared code — `@swastik/core` (vendored package)

`packages/swastik-core` in the main repo is the source of truth. Panel repos
vendor it (copy the folder, referenced as `"@swastik/core": "file:./packages/swastik-core"`).
Sync after shared-code changes: `cd packages/swastik-core && npm run sync`
then copy the folder into each panel repo and commit.

## Shared data — Netlify Blobs API (already-live functions)

- `GET/POST /api/geo-calibrations/:slug` — calibrations, blocks, dimensions,
  labels (optional `GEO_ADMIN_PIN` write protection).
- `GET/POST /api/tenant-projects`, `POST …&action=verify-pin` — tenant projects.
- `GET/POST /api/tenant-leads` — onboarding leads.
- All clients call these at the **absolute Netlify origin**
  (`https://swastik-enterprises-rz8y.netlify.app`) so GitHub Pages panels
  sync cross-device without needing Netlify deploys. localStorage remains
  the instant/offline fallback everywhere.

## DNS (Namecheap → GitHub Pages)

| Type | Host | Value |
|---|---|---|
| A | `@` | `185.199.108.153` … `185.199.111.153` (4 records) |
| CNAME | `www` | `founder-svg.github.io.` |
| CNAME | `admin` | `founder-svg.github.io.` |
| CNAME | `superadmin` | `founder-svg.github.io.` |
| CNAME | `create` | `founder-svg.github.io.` |

Each repo's Pages custom domain = its host above (one per repo). The SPA
hostname guard (`SubdomainEntry` in `src/AppV2.tsx` / each panel's entry)
locks each host to its own portal paths.

## Rollback

Point any host's CNAME back to `swastik-enterprises-rz8y.netlify.app.` and
remove that host from its Pages repo settings — the Netlify deployment/code
path is unchanged (see `HOSTING_GITHUB_PAGES.md`).
