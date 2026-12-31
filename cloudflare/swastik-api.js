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
//   POST   /api/auth/send-whatsapp-otp        { phone, role } -> sends OTP via Meta WhatsApp Cloud API
//   POST   /api/auth/verify-whatsapp-otp      { phone, code, role } -> verifies hashed OTP
//
// Optional WhatsApp Cloud API Worker secrets for automatic OTP delivery:
//   WA_PHONE_NUMBER_ID  (Meta WhatsApp Business Phone Number ID)
//   WA_ACCESS_TOKEN     (Permanent System User Token with whatsapp_business_messaging)
//   WA_TEMPLATE_NAME    (optional approved auth template name; otherwise sends plain text message)
//   WA_TEMPLATE_LANG    (optional, default 'en')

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

      // ---------------- WhatsApp OTP Auth ----------------
      if (url.pathname === '/api/auth/send-whatsapp-otp' && req.method === 'POST') {
        let body;
        try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
        const phone = String(body.phone || '').replace(/[^\d]/g, '');
        const normalizedPhone = phone.length === 10 ? `91${phone}` : phone;
        const role = String(body.role || 'customer');
        if (normalizedPhone.length < 10) {
          return json({ ok: false, error: 'Enter a valid WhatsApp number with country code.' }, 400);
        }
        const arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        const otp = String(100000 + (arr[0] % 900000));
        const expiresAt = Date.now() + 5 * 60 * 1000;
        const otpHash = await sha256Hex(`${normalizedPhone}:${otp}:${role}`);

        await putFile(
          `${OTP_DIR}/${normalizedPhone}.json`,
          { phone: normalizedPhone, role, otpHash, expiresAt, createdAt: new Date().toISOString() },
          `auth-otp ${normalizedPhone}: issue OTP`,
        );

        const waToken = env.WA_ACCESS_TOKEN;
        const waPhoneId = env.WA_PHONE_NUMBER_ID;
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
            mode: 'live',
            expiresAt: new Date(expiresAt).toISOString(),
            message: `OTP sent to WhatsApp +${normalizedPhone}.`,
          });
        }

        // Secrets not configured yet -> return test OTP transparently
        return json({
          ok: true,
          mode: 'test',
          demoOtp: otp,
          expiresAt: new Date(expiresAt).toISOString(),
          message: 'Test mode: add WA_PHONE_NUMBER_ID and WA_ACCESS_TOKEN secrets to Cloudflare Worker for automatic WhatsApp delivery.',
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

      return json({ error: 'Not found.' }, 404);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Server error.' }, 500);
    }
  },
};
