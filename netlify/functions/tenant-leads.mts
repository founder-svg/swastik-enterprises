import type { Config } from '@netlify/functions';
import { getStore } from '@netlify/blobs';

const STORE_NAME = 'tenant-projects';
const LEADS_KEY = 'leads';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=0, must-revalidate' },
  });

export default async (req: Request) => {
  const store = getStore(STORE_NAME);

  if (req.method === 'GET') {
    try {
      const leads = (await store.get(LEADS_KEY, { type: 'json' })) ?? [];
      return json({ leads: Array.isArray(leads) ? leads : [] });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Read failed.' }, 500);
    }
  }

  if (req.method === 'POST') {
    let lead: Record<string, unknown>;
    try {
      lead = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: 'Invalid JSON body.' }, 400);
    }
    if (!lead.name || !lead.mobile || !lead.projectName) {
      return json({ error: 'Lead requires name, mobile and projectName.' }, 400);
    }
    try {
      const existing = ((await store.get(LEADS_KEY, { type: 'json' })) ?? []) as unknown[];
      const list = Array.isArray(existing) ? existing : [];
      const record = { ...lead, id: `lead-${Date.now()}`, createdAt: String(lead.createdAt ?? new Date().toISOString()) };
      list.push(record);
      await store.setJSON(LEADS_KEY, list.slice(-1000));
      return json({ ok: true, id: record.id });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Write failed.' }, 500);
    }
  }

  return json({ error: 'Method not allowed.' }, 405);
};

export const config: Config = { path: '/api/tenant-leads' };
