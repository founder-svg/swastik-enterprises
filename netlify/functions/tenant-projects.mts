import type { Config } from '@netlify/functions';
import { getStore } from '@netlify/blobs';

const STORE_NAME = 'tenant-projects';
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=0, must-revalidate' },
  });

type AnyRecord = Record<string, unknown> & { slug?: string; pin?: string };

/** Strip the admin PIN from anything returned to public/admin-list readers. */
const sanitize = (record: AnyRecord | null) => {
  if (!record) return null;
  const { pin: _pin, ...safe } = record;
  return safe;
};

const validCorners = (corners: unknown): boolean =>
  Array.isArray(corners) &&
  corners.length === 4 &&
  corners.every(
    (c) =>
      Array.isArray(c) &&
      c.length === 2 &&
      Number.isFinite(c[0]) &&
      Number.isFinite(c[1]) &&
      Math.abs(c[0]) <= 180 &&
      Math.abs(c[1]) <= 90,
  );

export default async (req: Request) => {
  const url = new URL(req.url);
  const slug = url.searchParams.get('slug') ?? '';
  const action = url.searchParams.get('action') ?? '';
  const store = getStore(STORE_NAME);

  // GET ?slug=xx  -> one project (PIN stripped)
  // GET (no slug) -> summary list of all projects (PINs stripped)
  if (req.method === 'GET') {
    try {
      if (!slug) {
        const { blobs } = await store.list({ prefix: 'project:' });
        const summaries = [];
        for (const blob of blobs) {
          const record = (await store.get(blob.key, { type: 'json' })) as AnyRecord | null;
          if (!record) continue;
          const safe = sanitize(record) as AnyRecord;
          summaries.push({
            slug: safe.slug,
            name: (safe.project as { name?: string } | undefined)?.name ?? safe.slug,
            builderName: (safe.builder as { name?: string } | undefined)?.name ?? '',
            mobile: (safe.builder as { mobile?: string } | undefined)?.mobile ?? '',
            payment: safe.payment ?? null,
            active: safe.active !== false,
            plotCount: Array.isArray(safe.plots) ? (safe.plots as unknown[]).length : 0,
            updatedAt: safe.updatedAt ?? null,
            createdAt: safe.createdAt ?? null,
          });
        }
        return json({ projects: summaries });
      }
      if (!SLUG_RE.test(slug)) return json({ error: 'Invalid slug.' }, 400);
      const record = (await store.get(`project:${slug}`, { type: 'json' })) as AnyRecord | null;
      if (!record) return json({ error: 'Project not found.' }, 404);
      return json(sanitize(record));
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Read failed.' }, 500);
    }
  }

  // POST ?slug=xx&action=verify-pin  { pin } -> { ok }
  if (req.method === 'POST' && action === 'verify-pin') {
    if (!SLUG_RE.test(slug)) return json({ error: 'Invalid slug.' }, 400);
    let body: { pin?: string };
    try {
      body = (await req.json()) as { pin?: string };
    } catch {
      return json({ error: 'Invalid JSON body.' }, 400);
    }
    const record = (await store.get(`project:${slug}`, { type: 'json' })) as AnyRecord | null;
    if (!record) return json({ error: 'Project not found.' }, 404);
    if (!record.pin) return json({ ok: false, error: 'No PIN set for this project.' }, 400);
    if (String(body.pin ?? '') !== String(record.pin)) return json({ ok: false, error: 'Incorrect PIN.' }, 401);
    return json({ ok: true });
  }

  // POST ?slug=xx  { ...project } -> upsert (PIN inside body is stored server-side only)
  if (req.method === 'POST') {
    if (!SLUG_RE.test(slug)) return json({ error: 'Invalid slug.' }, 400);
    let body: AnyRecord;
    try {
      body = (await req.json()) as AnyRecord;
    } catch {
      return json({ error: 'Invalid JSON body.' }, 400);
    }
    if (body.slug && body.slug !== slug) return json({ error: 'Slug mismatch.' }, 400);
    if (body.geoCorners !== undefined && body.geoCorners !== null && !validCorners(body.geoCorners)) {
      return json({ error: 'geoCorners must be 4 [lng, lat] pairs.' }, 400);
    }
    if (body.plots !== undefined && (!Array.isArray(body.plots) || body.plots.length > 5000)) {
      return json({ error: 'plots must be an array (max 5000).' }, 400);
    }
    const record: AnyRecord = {
      ...body,
      slug,
      updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : new Date().toISOString(),
    };
    // Never let a PIN-stripped public copy erase the stored Admin PIN.
    if (!record.pin) {
      try {
        const existing = (await store.get(`project:${slug}`, { type: 'json' })) as AnyRecord | null;
        if (existing?.pin) record.pin = existing.pin;
      } catch {}
    }
    try {
      await store.setJSON(`project:${slug}`, record);
      return json({ ok: true, slug, updatedAt: record.updatedAt });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Write failed.' }, 500);
    }
  }

  // DELETE ?slug=xx -> remove project (Super Admin cleanup)
  if (req.method === 'DELETE') {
    if (!SLUG_RE.test(slug)) return json({ error: 'Invalid slug.' }, 400);
    try {
      await store.delete(`project:${slug}`);
      return json({ ok: true, slug });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Delete failed.' }, 500);
    }
  }

  return json({ error: 'Method not allowed.' }, 405);
};

export const config: Config = { path: '/api/tenant-projects' };
