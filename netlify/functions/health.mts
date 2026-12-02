import type { Config } from '@netlify/functions';

export default async () => new Response(JSON.stringify({ ok: true, service: 'swastik-enterprises', phase: 1 }), {
  headers: { 'content-type': 'application/json' },
});

export const config: Config = { path: '/api/health' };
