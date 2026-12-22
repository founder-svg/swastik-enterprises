import type { Config } from '@netlify/functions';
import { getStore } from '@netlify/blobs';

const STORE_NAME = 'geo-calibrations';
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

type CalibrationPayload = {
  corners: unknown;
  geojson?: unknown;
  updatedAt?: string;
  blocks?: unknown;
  hiddenPlotIds?: unknown;
  labelOverrides?: unknown;
  dimensionOverrides?: unknown;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=0, must-revalidate' },
  });

const isValidCorners = (corners: unknown): boolean =>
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

const isValidBlocks = (blocks: unknown): blocks is Array<Record<string, unknown>> =>
  Array.isArray(blocks) &&
  blocks.length <= 500 &&
  blocks.every(
    (b) =>
      b &&
      typeof b === 'object' &&
      typeof (b as { id?: unknown }).id === 'string' &&
      typeof (b as { name?: unknown }).name === 'string' &&
      typeof (b as { color?: unknown }).color === 'string' &&
      Array.isArray((b as { polygon?: unknown }).polygon) &&
      ((b as { polygon: unknown[] }).polygon.length >= 3) &&
      ((b as { polygon: [number, number][] }).polygon.every(
        (pt) => Array.isArray(pt) && pt.length === 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]),
      )),
  );

export default async (req: Request, context: { params?: Record<string, string> }) => {
  const url = new URL(req.url);
  const slug =
    context?.params?.slug ??
    url.searchParams.get('slug') ??
    url.pathname.split('/').filter(Boolean).pop() ??
    '';

  if (!SLUG_RE.test(slug)) return json({ error: 'Invalid project slug.' }, 400);

  const store = getStore(STORE_NAME);

  if (req.method === 'GET') {
    try {
      const data = await store.get(slug, { type: 'json' });
      if (!data) return json({ error: 'No saved calibration for this project yet.' }, 404);
      return json(data);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Blobs read failed.' }, 500);
    }
  }

  if (req.method === 'POST') {
    // Optional write protection: set GEO_ADMIN_PIN in Netlify env vars to require it.
    const expectedPin = process.env.GEO_ADMIN_PIN;
    if (expectedPin) {
      const provided = req.headers.get('x-geo-admin-pin');
      if (provided !== expectedPin) {
        return json({ error: 'Admin PIN required or incorrect.' }, 401);
      }
    }
    let body: CalibrationPayload;
    try {
      body = (await req.json()) as CalibrationPayload;
    } catch {
      return json({ error: 'Invalid JSON body.' }, 400);
    }
    if (!isValidCorners(body.corners)) return json({ error: 'corners must be 4 [lng, lat] pairs.' }, 400);
    const blocks = body.blocks === undefined ? [] : body.blocks;
    if (!isValidBlocks(blocks)) return json({ error: 'blocks must be an array of {id,name,color,polygon[[lng,lat],...]}.' }, 400);
    const hiddenPlotIds = body.hiddenPlotIds === undefined ? [] : body.hiddenPlotIds;
    if (
      !Array.isArray(hiddenPlotIds) ||
      hiddenPlotIds.length > 5000 ||
      !hiddenPlotIds.every((x) => typeof x === 'string')
    ) {
      return json({ error: 'hiddenPlotIds must be an array of strings.' }, 400);
    }
    const labelOverrides = body.labelOverrides === undefined ? {} : body.labelOverrides;
    if (
      !labelOverrides ||
      typeof labelOverrides !== 'object' ||
      Array.isArray(labelOverrides) ||
      Object.keys(labelOverrides as object).length > 5000 ||
      !Object.values(labelOverrides as Record<string, unknown>).every((v) => typeof v === 'string' && v.length <= 80)
    ) {
      return json({ error: 'labelOverrides must be an object of string labels (max 80 chars each).' }, 400);
    }
    const dimensionOverrides = body.dimensionOverrides === undefined ? {} : body.dimensionOverrides;
    if (
      !dimensionOverrides ||
      typeof dimensionOverrides !== 'object' ||
      Array.isArray(dimensionOverrides) ||
      Object.keys(dimensionOverrides as object).length > 5000 ||
      !Object.values(dimensionOverrides as Record<string, unknown>).every(
        (v) =>
          !!v &&
          typeof v === 'object' &&
          Number.isFinite((v as { lengthM?: unknown }).lengthM) &&
          Number.isFinite((v as { breadthM?: unknown }).breadthM) &&
          Number.isFinite((v as { areaSqFt?: unknown }).areaSqFt) &&
          ((v as { lengthM: number }).lengthM >= 0) &&
          ((v as { breadthM: number }).breadthM >= 0) &&
          ((v as { areaSqFt: number }).areaSqFt >= 0),
      )
    ) {
      return json({ error: 'dimensionOverrides must map plot ids to {lengthM,breadthM,areaSqFt} numbers.' }, 400);
    }
    const record = {
      slug,
      corners: body.corners,
      geojson: body.geojson ?? null,
      blocks,
      hiddenPlotIds,
      labelOverrides,
      dimensionOverrides,
      updatedAt: body.updatedAt ?? new Date().toISOString(),
    };
    try {
      await store.setJSON(slug, record);
      return json({ ok: true, ...record });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Blobs write failed.' }, 500);
    }
  }

  return json({ error: 'Method not allowed. Use GET or POST.' }, 405);
};

export const config: Config = { path: '/api/geo-calibrations/:slug' };
