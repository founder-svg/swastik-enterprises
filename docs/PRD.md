# Swastik Enterprises — Interactive 3D Plot Viewer

## Product vision

Replace static layout PDFs and manual inventory sheets with a shareable, satellite-anchored plot viewer and role-based real-estate operations platform.

## Five phases

1. Foundation: brand site, project shell, deployment configuration, and product requirements.
2. Geometry: CAD/GeoJSON ingestion, plot polygons, dimensions, unit conversion, and satellite context.
3. Viewer: Three.js/React Three Fiber plot rendering, search, labels, zones, gallery, directions, and public/internal links.
4. Operations: Supabase Auth, role permissions, real-time inventory, holds, enquiries, employee workspace, and customer portal.
5. Launch: security review, performance testing, production deployment, documentation, and handover.

## Roles

- Super Admin: projects, layouts, pricing, users, and sharing controls.
- Employee: live plot status, holds, leads, visits, and WhatsApp sharing.
- Customer: viewer, shortlist, enquiries, booking details, and documents.

## Phase 1 acceptance criteria

- Vite/React/TypeScript project builds cleanly.
- Public landing page, viewer route, and workspace route exist.
- Netlify SPA routing and health function are configured.
- Supabase environment variables are documented without secrets in source control.
