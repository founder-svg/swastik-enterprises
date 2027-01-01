// Swastik Enterprises API — Cloudflare Worker (free tier) backed by GitHub repo JSON.
// Replaces Netlify Functions + Blobs. The GitHub token lives ONLY as a Worker secret
// (Settings -> Variables and Secrets -> GH_TOKEN). Never put a token in client code.
//
// Env vars: GH_TOKEN (required secret), GH_OWNER (default founder-svg),
//           GH_REPO (default swastik-data), GH_BRANCH (default main)
//
// Routes (identical contract to the old Netlify functions):
//   GET    /api/health
//   GET    /api/geo-calibrations/:slug
//   POST   /api/geo-calibrations/:slug        { corners, geojson, blocks, hiddenPlotIds, labelOverrides, dimensionOverrides, updatedAt }
//   GET    /api/tenant-projects               -> { projects: summaries[] }
//   GET    /api/tenant-projects?slug=xx       -> project (pin/pinHash stripped)
//   POST   /api/tenant-projects?slug=xx       -> upsert (body.pin converted to pinHash, never stored plain)
//   POST   /api/tenant-projects?slug=xx&action=verify-pin  { pin } -> { ok }
//   DELETE /api/tenant-projects?slug=xx
//   GET    /api/tenant-leads                  -> { leads: [] }
//   POST   /api/tenant-leads                  { name, mobile, projectName, ... }
//   POST   /api/auth/send-whatsapp-otp        { phone, role } -> generates hashed OTP, dispatches via Meta Cloud API / CRM webhook / CRM queue
//   POST   /api/auth/verify-whatsapp-otp      { phone, code, role } -> verifies hashed OTP (single-use, 5-min TTL)
//   GET    /api/auth/otp-requests             -> lists active OTP requests (requires x-crm-admin-pin if CRM_ADMIN_PIN/GEO_ADMIN_PIN set)
//   POST   /api/auth/crm-issue-otp            { phone, role } -> CRM operator issues OTP & dispatches via WhatsApp
//
// Optional Cloudflare Worker secrets:
//   WA_PHONE_NUMBER_ID  (Meta WhatsApp Business Phone Number ID)
//   WA_ACCESS_TOKEN     (Permanent System User Token with whatsapp_business_messaging)
//   WA_TEMPLATE_NAME    (optional approved auth template name; otherwise sends plain text message)
//   WA_TEMPLATE_LANG    (optional, default 'en')
//   CRM_OTP_WEBHOOK_URL (optional external CRM webhook called with { phone, otp, role, expiresAt })
//   CRM_ADMIN_PIN       (optional PIN protecting /api/auth/otp-requests and /api/auth/crm-issue-otp; falls back to GEO_ADMIN_PIN)

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const GEO_DIR = 'data/geo-calibrations';
const TENANT_DIR = 'data/tenant-projects';
const LEADS_PATH = 'data/tenant-leads/all.json';
const OTP_DIR = 'data/auth-otps';

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type',
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=0, must-revalidate', ...cors },
  });

const b64encode = (text) => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
};
const b64decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0)));

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const validCorners = (c) =>
  Array.isArray(c) && c.length === 4 &&
  c.every((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    const OWNER = env.GH_OWNER || 'founder-svg';
    const REPO = env.GH_REPO || 'swastik-data';
    const BRANCH = env.GH_BRANCH || 'main';
    const TOKEN = env.GH_TOKEN;
    if (!TOKEN) return json({ error: 'Server misconfigured: GH_TOKEN secret missing.' }, 500);

    const api = `https://api.github.com/repos/${OWNER}/${REPO}/contents/`;
    const gh = (path, init = {}) =>
      fetch(`${api}${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${TOKEN}`,
          accept: 'application/vnd.github+json',
          'x-github-api-version': '2022-11-28',
          'user-agent': 'swastik-api-worker',
          ...(init.headers || {}),
        },
      });

    // Returns { sha, data } or null when the file does not exist.
    async function getFile(path) {
      const res = await gh(`${path}?ref=${encodeURIComponent(BRANCH)}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`GitHub read failed (${res.status}) for ${path}`);
      const body = await res.json();
      return { sha: body.sha, data: JSON.parse(b64decode(body.content || '')) };
    }

    // Create/update a JSON file as a commit. Retries once with a fresh sha on conflict
    // (two saves racing each other) so neither write is silently lost.
    async function putFile(path, data, message) {
      const content = b64encode(JSON.stringify(data, null, 2) + '\n');
      for (let attempt = 0; attempt < 3; attempt++) {
        const existing = await getFile(path).catch(() => null);
        const res = await gh(path, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ message, content, branch: BRANCH, ...(existing ? { sha: existing.sha } : {}) }),
        });
        if (res.ok) return;
        if (res.status === 409 || res.status === 422) continue;
        throw new Error(`GitHub write failed (${res.status}) for ${path}: ${await res.text()}`);
      }
      throw new Error(`GitHub write conflict after retries for ${path}`);
    }

    async function deleteFile(path) {
      const existing = await getFile(path);
      if (!existing) return;
      const res = await gh(path, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: `Delete ${path} via Swastik API`, branch: BRANCH, sha: existing.sha }),
      });
      if (!res.ok && res.status !== 404) throw new Error(`GitHub delete failed (${res.status})`);
    }

    const sanitize = (record) => {
      if (!record) return null;
      const { pin: _pin, pinHash: _pinHash, ...safe } = record;
      return safe;
    };

    try {
      // ---------------- Health ----------------
      if (url.pathname === '/api/health') return json({ ok: true, service: 'swastik-api (worker+github)', phase: 2 });

      // ---------------- Geo calibrations ----------------
      const geoMatch = url.pathname.match(/^\/api\/geo-calibrations\/([^/]+)$/);
      if (geoMatch) {
        const slug = decodeURIComponent(geoMatch[1]);
        if (!SLUG_RE.test(slug)) return json({ error: 'Invalid project slug.' }, 400);
        const path = `${GEO_DIR}/${slug}.json`;
        if (req.method === 'GET') {
          const file = await getFile(path);
          if (!file) return json({ error: 'No saved calibration for this project yet.' }, 404);
          return json(file.data);
        }
        if (req.method === 'POST') {
          const expectedPin = env.GEO_ADMIN_PIN;
          if (expectedPin && req.headers.get('x-geo-admin-pin') !== expectedPin) {
            return json({ error: 'Admin PIN required or incorrect.' }, 401);
          }
          let body;
          try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
          if (!validCorners(body.corners)) return json({ error: 'corners must be 4 [lng, lat] pairs.' }, 400);
          const record = {
            slug,
            corners: body.corners,
            geojson: body.geojson ?? null,
            blocks: Array.isArray(body.blocks) ? body.blocks : [],
            hiddenPlotIds: Array.isArray(body.hiddenPlotIds) ? body.hiddenPlotIds : [],
            labelOverrides: body.labelOverrides && typeof body.labelOverrides === 'object' ? body.labelOverrides : {},
            dimensionOverrides: body.dimensionOverrides && typeof body.dimensionOverrides === 'object' ? body.dimensionOverrides : {},
            updatedAt: body.updatedAt ?? new Date().toISOString(),
          };
          await putFile(path, record, `geo-calibration ${slug}: save alignment/blocks`);
          return json({ ok: true, ...record });
        }
        return json({ error: 'Method not allowed. Use GET or POST.' }, 405);
      }

      // ---------------- Tenant projects ----------------
      if (url.pathname === '/api/tenant-projects') {
        const slug = url.searchParams.get('slug') ?? '';
        const action = url.searchParams.get('action') ?? '';

        if (req.method === 'GET' && !slug) {
          // List via the git trees API (one call), then read each summary file.
          const treeRes = await fetch(
            `https://api.github.com/repos/${OWNER}/${REPO}/git/trees/${encodeURIComponent(BRANCH)}?recursive=1`,
            { headers: { authorization: `Bearer ${TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'swastik-api-worker' } },
          );
          if (!treeRes.ok) throw new Error(`GitHub tree read failed (${treeRes.status})`);
          const tree = await treeRes.json();
          const paths = (tree.tree || [])
            .map((n) => n.path)
            .filter((p) => p.startsWith(`${TENANT_DIR}/`) && p.endsWith('.json'));
          const summaries = [];
          for (const p of paths) {
            const file = await getFile(p).catch(() => null);
            if (!file) continue;
            const safe = sanitize(file.data);
            summaries.push({
              slug: safe.slug,
              name: safe.project?.name ?? safe.slug,
              builderName: safe.builder?.name ?? '',
              mobile: safe.builder?.mobile ?? '',
              payment: safe.payment ?? null,
              active: safe.active !== false,
              plotCount: Array.isArray(safe.plots) ? safe.plots.length : 0,
              updatedAt: safe.updatedAt ?? null,
              createdAt: safe.createdAt ?? null,
            });
          }
          return json({ projects: summaries });
        }

        if (!SLUG_RE.test(slug)) return json({ error: 'Invalid slug.' }, 400);
        const path = `${TENANT_DIR}/${slug}.json`;

        if (req.method === 'GET') {
          const file = await getFile(path);
          if (!file) return json({ error: 'Project not found.' }, 404);
          return json(sanitize(file.data));
        }

        if (req.method === 'POST' && action === 'verify-pin') {
          const file = await getFile(path);
          if (!file) return json({ error: 'Project not found.' }, 404);
          let body;
          try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
          const record = file.data;
          if (record.pinHash) {
            const ok = (await sha256Hex(body.pin ?? '')) === record.pinHash;
            return ok ? json({ ok: true }) : json({ ok: false, error: 'Incorrect PIN.' }, 401);
          }
          if (record.pin) {
            const ok = String(body.pin ?? '') === String(record.pin);
            return ok ? json({ ok: true }) : json({ ok: false, error: 'Incorrect PIN.' }, 401);
          }
          return json({ ok: false, error: 'No PIN set for this project.' }, 400);
        }

        if (req.method === 'POST') {
          let body;
          try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
          if (body.slug && body.slug !== slug) return json({ error: 'Slug mismatch.' }, 400);
          if (body.geoCorners !== undefined && body.geoCorners !== null && !validCorners(body.geoCorners)) {
            return json({ error: 'geoCorners must be 4 [lng, lat] pairs.' }, 400);
          }
          if (body.plots !== undefined && (!Array.isArray(body.plots) || body.plots.length > 5000)) {
            return json({ error: 'plots must be an array (max 5000).' }, 400);
          }
          const record = { ...body, slug, updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : new Date().toISOString() };
          // Never store a plain PIN; keep only its hash. Preserve the old hash when a
          // PIN-stripped public copy is saved back.
          if (record.pin) { record.pinHash = await sha256Hex(record.pin); delete record.pin; }
          if (!record.pinHash) {
            const existing = await getFile(path).catch(() => null);
            if (existing?.data?.pinHash) record.pinHash = existing.data.pinHash;
            else if (existing?.data?.pin) record.pinHash = await sha256Hex(existing.data.pin);
          }
          delete record.pin;
          await putFile(path, record, `tenant-project ${slug}: save`);
          return json({ ok: true, slug, updatedAt: record.updatedAt });
        }

        if (req.method === 'DELETE') {
          await deleteFile(path);
          return json({ ok: true, slug });
        }
        return json({ error: 'Method not allowed.' }, 405);
      }

      // ---------------- Tenant leads ----------------
      if (url.pathname === '/api/tenant-leads') {
        if (req.method === 'GET') {
          const file = await getFile(LEADS_PATH);
          const leads = file && Array.isArray(file.data) ? file.data : [];
          return json({ leads });
        }
        if (req.method === 'POST') {
          let lead;
          try { lead = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
          if (!lead.name || !lead.mobile || !lead.projectName) {
            return json({ error: 'Lead requires name, mobile and projectName.' }, 400);
          }
          const file = await getFile(LEADS_PATH);
          const list = file && Array.isArray(file.data) ? file.data : [];
          list.push({ ...lead, id: `lead-${Date.now()}`, createdAt: String(lead.createdAt ?? new Date().toISOString()) });
          await putFile(LEADS_PATH, list.slice(-1000), 'tenant-lead: new enquiry');
          return json({ ok: true, id: list[list.length - 1].id });
        }
        return json({ error: 'Method not allowed.' }, 405);
      }

      // ---------------- WhatsApp / CRM OTP Auth ----------------
      const requireCrmPin = () => {
        const expected = env.CRM_ADMIN_PIN || env.GEO_ADMIN_PIN;
        if (!expected) return true;
        return (
          req.headers.get('x-crm-admin-pin') === expected ||
          req.headers.get('x-geo-admin-pin') === expected
        );
      };

      const issueAndStoreOtp = async (normalizedPhone, role, source) => {
        const arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        const otp = String(100000 + (arr[0] % 900000));
        const expiresAt = Date.now() + 5 * 60 * 1000;
        const otpHash = await sha256Hex(`${normalizedPhone}:${otp}:${role}`);
        const record = {
          phone: normalizedPhone,
          role,
          otpHash,
          source,
          status: 'pending',
          expiresAt,
          createdAt: new Date().toISOString(),
        };
        await putFile(`${OTP_DIR}/${normalizedPhone}.json`, record, `auth-otp ${normalizedPhone}: issue OTP (${source})`);
        return { otp, expiresAt, record };
      };

      if (url.pathname === '/api/auth/send-whatsapp-otp' && req.method === 'POST') {
        let body;
        try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
        const phone = String(body.phone || '').replace(/[^\d]/g, '');
        const normalizedPhone = phone.length === 10 ? `91${phone}` : phone;
        const role = String(body.role || 'customer');
        if (normalizedPhone.length < 10) {
          return json({ ok: false, error: 'Enter a valid WhatsApp number with country code.' }, 400);
        }

        const { otp, expiresAt } = await issueAndStoreOtp(normalizedPhone, role, 'login-request');
        const waToken = env.WA_ACCESS_TOKEN;
        const waPhoneId = env.WA_PHONE_NUMBER_ID;

        // 1) Direct Meta WhatsApp Business Cloud API delivery when secrets are configured
        if (waToken && waPhoneId) {
          const roleLabel = role.replace('_', ' ').toUpperCase();
          const waPayload = env.WA_TEMPLATE_NAME
            ? {
                messaging_product: 'whatsapp',
                to: normalizedPhone,
                type: 'template',
                template: {
                  name: env.WA_TEMPLATE_NAME,
                  language: { code: env.WA_TEMPLATE_LANG || 'en' },
                  components: [
                    { type: 'body', parameters: [{ type: 'text', text: otp }] },
                    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: otp }] },
                  ],
                },
              }
            : {
                messaging_product: 'whatsapp',
                to: normalizedPhone,
                type: 'text',
                text: {
                  body: `Your Swastik Enterprises login OTP (${roleLabel}) is: *${otp}*\n\nValid for 5 minutes. Do not share this code with anyone.`,
                },
              };

          const waRes = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
            method: 'POST',
            headers: {
              authorization: `Bearer ${waToken}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify(waPayload),
          });
          if (!waRes.ok) {
            const errTxt = await waRes.text();
            return json({ ok: false, error: `WhatsApp API error (${waRes.status}): ${errTxt}` }, 502);
          }
          return json({
            ok: true,
            expiresAt: new Date(expiresAt).toISOString(),
            message: `OTP sent automatically to WhatsApp +${normalizedPhone}.`,
          });
        }

        // 2) Optional external CRM webhook delivery
        if (env.CRM_OTP_WEBHOOK_URL) {
          const hookRes = await fetch(env.CRM_OTP_WEBHOOK_URL, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              ...(env.CRM_API_KEY ? { authorization: `Bearer ${env.CRM_API_KEY}` } : {}),
            },
            body: JSON.stringify({
              phone: normalizedPhone,
              role,
              otp,
              expiresAt: new Date(expiresAt).toISOString(),
            }),
          });
          if (!hookRes.ok) {
            return json({ ok: false, error: `CRM webhook failed (${hookRes.status}).` }, 502);
          }
          return json({
            ok: true,
            expiresAt: new Date(expiresAt).toISOString(),
            message: `OTP requested via CRM for WhatsApp +${normalizedPhone}.`,
          });
        }

        // 3) Default Swastik CRM queue (OTP is NEVER returned in public response!)
        return json({
          ok: true,
          expiresAt: new Date(expiresAt).toISOString(),
          message: `OTP request queued in Swastik CRM for +${normalizedPhone}. Enter the 6-digit OTP issued by your CRM on WhatsApp.`,
        });
      }

      if (url.pathname === '/api/auth/otp-requests' && req.method === 'GET') {
        if (!requireCrmPin()) return json({ ok: false, error: 'CRM Admin PIN required.' }, 401);
        const treeRes = await fetch(
          `https://api.github.com/repos/${OWNER}/${REPO}/git/trees/${encodeURIComponent(BRANCH)}?recursive=1`,
          { headers: { authorization: `Bearer ${TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'swastik-api-worker' } },
        );
        if (!treeRes.ok) throw new Error(`GitHub tree read failed (${treeRes.status})`);
        const tree = await treeRes.json();
        const paths = (tree.tree || [])
          .map((n) => n.path)
          .filter((p) => p.startsWith(`${OTP_DIR}/`) && p.endsWith('.json'));
        const requests = [];
        for (const p of paths) {
          const file = await getFile(p).catch(() => null);
          if (!file?.data) continue;
          const d = file.data;
          requests.push({
            phone: d.phone,
            role: d.role,
            source: d.source || 'login-request',
            expiresAt: d.expiresAt,
            createdAt: d.createdAt,
            expired: Date.now() > Number(d.expiresAt || 0),
          });
        }
        requests.sort((a, b) => Number(b.expiresAt || 0) - Number(a.expiresAt || 0));
        return json({ ok: true, requests });
      }

      if (url.pathname === '/api/auth/crm-issue-otp' && req.method === 'POST') {
        if (!requireCrmPin()) return json({ ok: false, error: 'CRM Admin PIN required.' }, 401);
        let body;
        try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
        const phone = String(body.phone || '').replace(/[^\d]/g, '');
        const normalizedPhone = phone.length === 10 ? `91${phone}` : phone;
        const role = String(body.role || 'customer');
        if (normalizedPhone.length < 10) {
          return json({ ok: false, error: 'Enter a valid WhatsApp number with country code.' }, 400);
        }
        const { otp, expiresAt } = await issueAndStoreOtp(normalizedPhone, role, 'crm-issued');
        return json({
          ok: true,
          phone: normalizedPhone,
          role,
          otp,
          expiresAt: new Date(expiresAt).toISOString(),
        });
      }

      if (url.pathname === '/api/auth/verify-whatsapp-otp' && req.method === 'POST') {
        let body;
        try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
        const phone = String(body.phone || '').replace(/[^\d]/g, '');
        const normalizedPhone = phone.length === 10 ? `91${phone}` : phone;
        const code = String(body.code || '').replace(/[^\d]/g, '');
        const role = String(body.role || 'customer');
        const path = `${OTP_DIR}/${normalizedPhone}.json`;
        const file = await getFile(path);
        if (!file?.data) return json({ ok: false, error: 'No pending OTP found for this number.' }, 404);
        if (Date.now() > Number(file.data.expiresAt || 0)) {
          await deleteFile(path).catch(() => {});
          return json({ ok: false, error: 'OTP expired. Please request a new code.' }, 401);
        }
        const expectedHash = await sha256Hex(`${normalizedPhone}:${code}:${role}`);
        if (expectedHash !== file.data.otpHash) {
          return json({ ok: false, error: 'Incorrect OTP code.' }, 401);
        }
        await deleteFile(path).catch(() => {});
        return json({ ok: true, phone: normalizedPhone, role });
      }

      // ---------------- Auto-Setup: Google Maps Short-Link Resolver ----------------
      if (url.pathname === '/api/resolve-map-link' && req.method === 'GET') {
        const rawUrl = url.searchParams.get('url') || '';
        let parsed;
        try { parsed = new URL(rawUrl); } catch { return json({ ok: false, error: 'Invalid URL.' }, 400); }
        const allowedHosts = new Set(['maps.app.goo.gl', 'goo.gl', 'g.co', 'www.google.com', 'maps.google.com', 'google.com']);
        if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
          return json({ ok: false, error: 'Only Google Maps links are allowed.' }, 400);
        }
        const extractCoords = (u) => {
          const m1 = u.match(/!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/);
          if (m1) return { lat: Number(m1[1]), lng: Number(m1[2]) };
          const m2 = u.match(/(?:\/place\/|[?&](?:q|ll|query|center)=)(-?\d{1,3}(?:\.\d+)?)(?:,|%2C|\s+)(-?\d{1,3}(?:\.\d+)?)/i);
          if (m2) return { lat: Number(m2[1]), lng: Number(m2[2]) };
          const m3 = u.match(/@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
          if (m3) return { lat: Number(m3[1]), lng: Number(m3[2]) };
          return null;
        };
        let current = rawUrl;
        for (let hop = 0; hop < 4; hop++) {
          const found = extractCoords(current);
          if (found && Number.isFinite(found.lat) && Number.isFinite(found.lng)) {
            return json({ ok: true, lat: found.lat, lng: found.lng, resolvedUrl: current });
          }
          const r = await fetch(current, {
            method: 'GET',
            redirect: 'manual',
            headers: { 'user-agent': 'Mozilla/5.0' },
          });
          const next = r.headers.get('location');
          if (!next) break;
          current = new URL(next, current).toString();
        }
        const finalCoords = extractCoords(current);
        if (finalCoords) return json({ ok: true, ...finalCoords, resolvedUrl: current });
        return json({ ok: false, error: 'Could not extract coordinates from that link.', resolvedUrl: current }, 422);
      }

      // ---------------- Auto-Setup: DWG -> DXF Conversion Webhook Hook ----------------
      if (url.pathname === '/api/convert-dwg' && req.method === 'POST') {
        const hook = env.DWG_CONVERT_WEBHOOK_URL;
        if (!hook) {
          return json({
            ok: false,
            error: 'DWG auto-converter webhook not configured. Set DWG_CONVERT_WEBHOOK_URL in Cloudflare Worker secrets (e.g. ODA File Converter / LibreDWG / CloudConvert service).',
          }, 501);
        }
        const formData = await req.formData();
        const file = formData.get('file');
        if (!file) return json({ ok: false, error: 'Missing file upload.' }, 400);
        const forward = new FormData();
        forward.append('file', file);
        const conv = await fetch(hook, { method: 'POST', body: forward });
        if (!conv.ok) return json({ ok: false, error: `Converter returned HTTP ${conv.status}` }, 502);
        const payload = await conv.json();
        return json({ ok: Boolean(payload?.dxfText), dxfText: payload?.dxfText || '' });
      }

      // ---------------- Auto-Setup: Customer Invite Links ----------------
      if (url.pathname === '/api/auto-invites') {
        const INVITES_PATH = 'data/auto-invites/all.json';
        if (req.method === 'GET') {
          const file = await getFile(INVITES_PATH);
          return json({ ok: true, invites: Array.isArray(file?.data) ? file.data : [] });
        }
        if (req.method === 'POST') {
          let body;
          try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
          const existing = await getFile(INVITES_PATH);
          const list = Array.isArray(existing?.data) ? existing.data : [];
          const invite = {
            id: body.id || `SWK-${Date.now().toString(36).toUpperCase()}`,
            name: String(body.name || ''),
            company: String(body.company || ''),
            phone: String(body.phone || ''),
            email: String(body.email || ''),
            projectName: String(body.projectName || ''),
            city: String(body.city || ''),
            plan: String(body.plan || 'growth'),
            paid: Boolean(body.paid),
            setupUrl: String(body.setupUrl || ''),
            status: String(body.status || 'sent'),
            projectSlug: body.projectSlug ? String(body.projectSlug) : undefined,
            createdAt: body.createdAt || new Date().toISOString(),
          };
          const next = [invite, ...list.filter((i) => i.id !== invite.id)].slice(0, 500);
          await putFile(INVITES_PATH, next, `auto-invite ${invite.id}: ${invite.status}`);
          return json({ ok: true, invite });
        }
        return json({ error: 'Method not allowed.' }, 405);
      }

      return json({ error: 'Not found.' }, 404);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Server error.' }, 500);
    }
  },
};
