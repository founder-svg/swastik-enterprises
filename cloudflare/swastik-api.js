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
//   POST   /api/auth/signup/request-otp       { role, fullName, email, phone, password, companyName?, address?, paymentRef? }
//                                             -> creates a pending signup + emails the OTP ONLY to the 3 fixed Swastik Gmail desks
//   POST   /api/auth/signup/resend-otp        { signupId } -> rotates the OTP + re-emails the 3 fixed Swastik Gmail desks
//   POST   /api/auth/signup/verify-otp        { signupId, code } -> verifies OTP (single-use, 10-min TTL, 5 attempts) + creates account
//   POST   /api/auth/login                    { email, password } -> verifies an account created via signup and returns the user
//   GET    /api/auth/signup-requests          -> lists pending signups (requires x-crm-admin-pin if CRM_ADMIN_PIN/GEO_ADMIN_PIN set)
//
// Signup OTP delivery (all recipients are fixed in code — never accepted from the client):
//   managementbyswastik@gmail.com, adminbyswastik@gmail.com, wixfoxtechnicianbyswastik@gmail.com
// Configure ONE of these Cloudflare Worker secrets so the Worker can send email:
//   GMAIL_RELAY_URL      (Google Apps Script Web App URL that calls GmailApp.sendEmail; recommended, see docs/SIGNUP_OTP_SETUP.md)
//   GMAIL_RELAY_SECRET   (shared secret checked by the Apps Script relay)
//   RESEND_API_KEY       (Resend HTTP API key; optional OTP_EMAIL_FROM, e.g. "Swastik <otp@swastiklands.online>")
//   SENDGRID_API_KEY     (SendGrid HTTP API key; optional OTP_EMAIL_FROM sender email)
//   CRM_ADMIN_PIN        (optional PIN protecting /api/auth/signup-requests; falls back to GEO_ADMIN_PIN)

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const GEO_DIR = 'data/geo-calibrations';
const TENANT_DIR = 'data/tenant-projects';
const LEADS_PATH = 'data/tenant-leads/all.json';
const SIGNUP_DIR = 'data/auth-signups';
const ACCOUNT_DIR = 'data/auth-accounts';
const SIGNUP_OTP_RECIPIENTS = [
  'managementbyswastik@gmail.com',
  'adminbyswastik@gmail.com',
  'wixfoxtechnicianbyswastik@gmail.com',
];
const signupRateBuckets = new Map();
function signupRateLimited(key, max = 25, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const bucket = (signupRateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (bucket.length >= max) {
    signupRateBuckets.set(key, bucket);
    return true;
  }
  bucket.push(now);
  signupRateBuckets.set(key, bucket);
  if (signupRateBuckets.size > 2000) signupRateBuckets.clear();
  return false;
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, x-crm-admin-pin, x-geo-admin-pin',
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

      // ---------------- Unified Signup + Email OTP Auth (Gmail verification desk) ----------------
      const requireCrmPin = () => {
        const expected = env.CRM_ADMIN_PIN || env.GEO_ADMIN_PIN;
        if (!expected) return true;
        return (
          req.headers.get('x-crm-admin-pin') === expected ||
          req.headers.get('x-geo-admin-pin') === expected
        );
      };

      const escapeHtml = (value) =>
        String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

      const randomHex = (bytes = 16) => {
        const arr = new Uint8Array(bytes);
        crypto.getRandomValues(arr);
        return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
      };

      const randomOtp = () => {
        const arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        return String(100000 + (arr[0] % 900000));
      };

      const SIGNUP_OTP_TTL_MS = 10 * 60 * 1000;
      const SIGNUP_RESEND_COOLDOWN_MS = 30 * 1000;
      const SIGNUP_MAX_ATTEMPTS = 5;
      const VALID_ROLES = new Set(['customer', 'admin', 'super_admin', 'technician']);
      const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const SIGNUP_ID_RE = /^sg-[a-f0-9]{20}$/;

      async function hashPassword(password, saltHex) {
        const enc = new TextEncoder();
        const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
        const salt = Uint8Array.from(saltHex.match(/.{2}/g).map((h) => parseInt(h, 16)));
        const bits = await crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
          key,
          256,
        );
        return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
      }

      const signupOtpHash = (signupId, otp, otpSalt) => sha256Hex(`${signupId}:${otpSalt}:${otp}`);
      const signupIdFor = async (email) => `sg-${(await sha256Hex(`swastik-signup:${email}`)).slice(0, 20)}`;
      const accountPathFor = async (email) =>
        `${ACCOUNT_DIR}/${(await sha256Hex(`swastik-account:${email}`)).slice(0, 24)}.json`;

      const slugifyCompany = (name) =>
        String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') ||
        `company-${Date.now().toString().slice(-4)}`;

      const roleLabel = (role) =>
        ({ customer: 'Customer', admin: 'Admin', super_admin: 'Super Admin', technician: 'Technician' }[role] || role);

      async function sendSignupOtpEmail({ record, otp }) {
        // Recipients are a fixed server-side allowlist. The request body is never used to pick recipients.
        const recipients = [...SIGNUP_OTP_RECIPIENTS];
        const expiresAtText = new Date(record.expiresAt).toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'medium',
          timeStyle: 'short',
        });
        const subject = `Swastik Signup OTP ${otp} - ${record.fullName} (${roleLabel(record.role)})`;
        const detailRows = [
          ['Role', roleLabel(record.role)],
          ['Full name', record.fullName],
          ['Email', record.email],
          ['Phone', record.phone || '-'],
          ['Company / Organisation', record.companyName || '-'],
          ['Address', record.address || '-'],
          ['Payment reference', record.paymentRef || '-'],
          ['Signup ID', record.signupId],
          ['Expires', expiresAtText],
        ];
        const text = [
          'New Swastik Enterprises signup verification request',
          '',
          `OTP: ${otp}  (valid 10 minutes, single use)`,
          ...detailRows.map(([k, v]) => `${k}: ${v}`),
          '',
          'Share this OTP with the applicant only after verifying their details. It is required on /verify-otp to activate the account.',
        ].join('\n');
        const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden">
    <div style="padding:18px 22px;background:#0b3b2e;color:#ffffff">
      <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#fbbf24">Swastik Enterprises</div>
      <div style="font-size:20px;font-weight:800;margin-top:4px">Signup verification OTP</div>
    </div>
    <div style="padding:22px">
      <p style="margin:0 0 14px;font-size:14px;line-height:1.55">A new account requested access to a Swastik portal. Share the OTP below with the applicant after verifying their details.</p>
      <div style="text-align:center;padding:16px;border-radius:12px;background:#fff7ed;border:1px solid #fed7aa;font-size:34px;font-weight:900;letter-spacing:10px;color:#9a3412">${otp}</div>
      <p style="margin:10px 0 18px;text-align:center;font-size:12px;color:#64748b">Valid for 10 minutes &middot; Single use &middot; Expires ${escapeHtml(expiresAtText)}</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px">${detailRows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:7px 0;color:#64748b;width:42%;border-top:1px solid #eef2f7">${escapeHtml(k)}</td><td style="padding:7px 0;font-weight:700;border-top:1px solid #eef2f7;overflow-wrap:anywhere">${escapeHtml(v)}</td></tr>`,
        )
        .join('')}</table>
    </div>
  </div>
</body></html>`;

        const from = env.OTP_EMAIL_FROM || 'Swastik Enterprises <onboarding@resend.dev>';

        if (env.RESEND_API_KEY) {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
            body: JSON.stringify({ from, to: recipients, subject, html, text }),
          });
          if (!res.ok) throw new Error(`Resend delivery failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
          return 'resend';
        }

        if (env.SENDGRID_API_KEY) {
          const senderEmail = (from.match(/<([^>]+)>/)?.[1] || from || 'managementbyswastik@gmail.com').trim();
          const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
            method: 'POST',
            headers: { authorization: `Bearer ${env.SENDGRID_API_KEY}`, 'content-type': 'application/json' },
            body: JSON.stringify({
              personalizations: recipients.map((email) => ({ to: [{ email }] })),
              from: { email: senderEmail, name: 'Swastik Enterprises' },
              subject,
              content: [
                { type: 'text/plain', value: text },
                { type: 'text/html', value: html },
              ],
            }),
          });
          if (!res.ok) throw new Error(`SendGrid delivery failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
          return 'sendgrid';
        }

        if (env.GMAIL_RELAY_URL) {
          const res = await fetch(env.GMAIL_RELAY_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              secret: env.GMAIL_RELAY_SECRET || '',
              to: recipients,
              subject,
              html,
              text,
            }),
          });
          if (!res.ok) throw new Error(`Gmail relay delivery failed (${res.status})`);
          const payload = await res.json().catch(() => null);
          if (!payload?.ok) throw new Error(payload?.error || 'Gmail relay rejected the message.');
          return 'gmail-relay';
        }

        throw new Error(
          'Email delivery is not configured on the Worker. Add the GMAIL_RELAY_URL secret (or RESEND_API_KEY / SENDGRID_API_KEY) and redeploy.',
        );
      }

      const freshOtpFields = async (signupId, now) => {
        const otp = randomOtp();
        const otpSalt = randomHex(8);
        return {
          otp,
          fields: {
            otpSalt,
            otpHash: await signupOtpHash(signupId, otp, otpSalt),
            attempts: 0,
            otpIssuedAt: now,
            expiresAt: now + SIGNUP_OTP_TTL_MS,
          },
        };
      };

      if (url.pathname === '/api/auth/signup/request-otp' && req.method === 'POST') {
        const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'local';
        if (signupRateLimited(`signup:${ip}`)) {
          return json({ ok: false, error: 'Too many signup attempts. Please wait a few minutes and try again.' }, 429);
        }
        let body;
        try { body = await req.json(); } catch { return json({ ok: false, error: 'Invalid JSON body.' }, 400); }
        const role = String(body.role || 'customer');
        if (!VALID_ROLES.has(role)) return json({ ok: false, error: 'Invalid account role.' }, 400);
        const fullName = String(body.fullName || body.contactName || '').trim().slice(0, 120);
        const email = String(body.email || '').trim().toLowerCase();
        const phone = String(body.phone || '').trim().slice(0, 30);
        const password = String(body.password || '');
        const companyName = String(body.companyName || '').trim().slice(0, 160);
        const address = String(body.address || '').trim().slice(0, 300);
        const paymentRef = String(body.paymentRef || '').trim().slice(0, 120);

        if (fullName.length < 2) return json({ ok: false, error: 'Enter your full name.' }, 400);
        if (!EMAIL_RE.test(email) || email.length > 160) return json({ ok: false, error: 'Enter a valid email address.' }, 400);
        if (password.length < 8 || password.length > 128) return json({ ok: false, error: 'Password must be 8 to 128 characters.' }, 400);
        if (role === 'customer' && companyName.length < 2) return json({ ok: false, error: 'Enter your company / developer name.' }, 400);
        if (phone.replace(/[^\d]/g, '').length < 10) return json({ ok: false, error: 'Enter a valid phone number with country code.' }, 400);

        const accountPath = await accountPathFor(email);
        const existingAccount = await getFile(accountPath).catch(() => null);
        if (existingAccount?.data) {
          return json({ ok: false, error: 'An account already exists for this email. Please sign in instead.' }, 409);
        }

        const signupId = await signupIdFor(email);
        const path = `${SIGNUP_DIR}/${signupId}.json`;
        const existing = await getFile(path).catch(() => null);
        const now = Date.now();
        if (existing?.data?.otpIssuedAt && now - Number(existing.data.otpIssuedAt) < SIGNUP_RESEND_COOLDOWN_MS) {
          const retryAfter = Math.ceil((SIGNUP_RESEND_COOLDOWN_MS - (now - Number(existing.data.otpIssuedAt))) / 1000);
          return json({ ok: false, error: `Please wait ${retryAfter}s before requesting another OTP.`, retryAfter }, 429);
        }

        const { otp, fields } = await freshOtpFields(signupId, now);
        const passwordSalt = randomHex(16);
        const record = {
          signupId,
          role,
          fullName,
          email,
          phone,
          companyName: companyName || (role === 'customer' ? '' : 'Swastik Enterprises'),
          companySlug: slugifyCompany(companyName || (role === 'customer' ? 'customer' : `${role}-workspace`)),
          address,
          paymentRef,
          passwordSalt,
          passwordHash: await hashPassword(password, passwordSalt),
          status: 'pending',
          createdAt: new Date(now).toISOString(),
          ...fields,
        };

        await putFile(path, record, `auth-signup ${signupId}: request OTP (${role})`);
        try {
          await sendSignupOtpEmail({ record, otp });
        } catch (emailErr) {
          await putFile(path, { ...record, otpIssuedAt: 0 }, `auth-signup ${signupId}: email failed, allow retry`).catch(() => {});
          return json({ ok: false, error: emailErr instanceof Error ? emailErr.message : 'Could not send OTP email.' }, 502);
        }

        return json({
          ok: true,
          signupId,
          role,
          expiresAt: new Date(record.expiresAt).toISOString(),
          dispatchedTo: [...SIGNUP_OTP_RECIPIENTS],
          message: 'Signup OTP emailed to Swastik verification Gmail accounts.',
        });
      }

      if (url.pathname === '/api/auth/signup/resend-otp' && req.method === 'POST') {
        const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'local';
        if (signupRateLimited(`resend:${ip}`, 15)) {
          return json({ ok: false, error: 'Too many OTP resend attempts. Please wait a few minutes and try again.' }, 429);
        }
        let body;
        try { body = await req.json(); } catch { return json({ ok: false, error: 'Invalid JSON body.' }, 400); }
        const signupId = String(body.signupId || '');
        if (!SIGNUP_ID_RE.test(signupId)) {
          return json({ ok: false, error: 'Invalid signup session. Please submit the signup form again.' }, 400);
        }
        const path = `${SIGNUP_DIR}/${signupId}.json`;
        const file = await getFile(path);
        if (!file?.data) {
          return json({ ok: false, error: 'No pending signup found. Please submit the signup form again.' }, 404);
        }
        const record = file.data;
        const now = Date.now();
        if (record.otpIssuedAt && now - Number(record.otpIssuedAt) < SIGNUP_RESEND_COOLDOWN_MS) {
          const retryAfter = Math.ceil((SIGNUP_RESEND_COOLDOWN_MS - (now - Number(record.otpIssuedAt))) / 1000);
          return json({ ok: false, error: `Please wait ${retryAfter}s before resending the OTP.`, retryAfter }, 429);
        }
        const { otp, fields } = await freshOtpFields(signupId, now);
        const next = { ...record, ...fields };
        await putFile(path, next, `auth-signup ${signupId}: resend OTP`);
        try {
          await sendSignupOtpEmail({ record: next, otp });
        } catch (emailErr) {
          await putFile(path, { ...next, otpIssuedAt: record.otpIssuedAt || 0 }, `auth-signup ${signupId}: email failed, allow retry`).catch(() => {});
          return json({ ok: false, error: emailErr instanceof Error ? emailErr.message : 'Could not send OTP email.' }, 502);
        }
        return json({
          ok: true,
          signupId,
          expiresAt: new Date(next.expiresAt).toISOString(),
          dispatchedTo: [...SIGNUP_OTP_RECIPIENTS],
          message: 'A fresh OTP was emailed to the Swastik verification Gmail accounts.',
        });
      }

      if (url.pathname === '/api/auth/signup/verify-otp' && req.method === 'POST') {
        let body;
        try { body = await req.json(); } catch { return json({ ok: false, error: 'Invalid JSON body.' }, 400); }
        const signupId = String(body.signupId || '');
        const code = String(body.code || '').replace(/[^\d]/g, '');
        if (!SIGNUP_ID_RE.test(signupId)) {
          return json({ ok: false, error: 'Invalid signup session. Please submit the signup form again.' }, 400);
        }
        if (code.length !== 6) return json({ ok: false, error: 'Enter the 6-digit OTP.' }, 400);
        const path = `${SIGNUP_DIR}/${signupId}.json`;
        const file = await getFile(path);
        if (!file?.data) {
          return json({ ok: false, error: 'No pending signup found. It may already be verified. Please sign in or sign up again.' }, 404);
        }
        const record = file.data;
        if (Date.now() > Number(record.expiresAt || 0)) {
          return json({ ok: false, error: 'OTP expired. Ask the Swastik team to resend a fresh OTP.' }, 410);
        }
        if (Number(record.attempts || 0) >= SIGNUP_MAX_ATTEMPTS) {
          return json({ ok: false, error: 'Too many incorrect attempts. Ask the Swastik team to resend the OTP.' }, 429);
        }
        const expected = await signupOtpHash(signupId, code, record.otpSalt);
        if (expected !== record.otpHash) {
          const attempts = Number(record.attempts || 0) + 1;
          await putFile(path, { ...record, attempts }, `auth-signup ${signupId}: failed OTP attempt ${attempts}`);
          const remaining = Math.max(0, SIGNUP_MAX_ATTEMPTS - attempts);
          return json(
            {
              ok: false,
              error: remaining > 0
                ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
                : 'Too many incorrect attempts. Ask the Swastik team to resend the OTP.',
            },
            401,
          );
        }

        const accountPath = await accountPathFor(record.email);
        const existingAccount = await getFile(accountPath).catch(() => null);
        if (existingAccount?.data) {
          await deleteFile(path).catch(() => {});
          return json({ ok: false, error: 'An account already exists for this email. Please sign in.' }, 409);
        }
        const account = {
          id: `usr-${Date.now().toString(36)}-${randomHex(3)}`,
          role: record.role,
          name: record.fullName,
          email: record.email,
          phone: record.phone,
          companyName: record.companyName,
          companySlug: record.companySlug,
          address: record.address || '',
          paymentRef: record.paymentRef || '',
          status: 'Active',
          passwordSalt: record.passwordSalt,
          passwordHash: record.passwordHash,
          createdAt: record.createdAt,
          verifiedAt: new Date().toISOString(),
        };
        await putFile(accountPath, account, `auth-account ${record.email}: verified signup (${record.role})`);
        await deleteFile(path).catch(() => {});
        return json({
          ok: true,
          user: {
            id: account.id,
            name: account.name,
            email: account.email,
            role: account.role,
            companySlug: account.companySlug,
            companyName: account.companyName,
          },
        });
      }

      if (url.pathname === '/api/auth/login' && req.method === 'POST') {
        let body;
        try { body = await req.json(); } catch { return json({ ok: false, error: 'Invalid JSON body.' }, 400); }
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!EMAIL_RE.test(email) || !password) {
          return json({ ok: false, error: 'Enter your email and password.' }, 400);
        }
        const path = await accountPathFor(email);
        const file = await getFile(path).catch(() => null);
        if (!file?.data) {
          return json({ ok: false, code: 'ACCOUNT_NOT_FOUND', error: 'No Swastik account found for this email.' }, 404);
        }
        const account = file.data;
        if (account.status && account.status !== 'Active') {
          return json({ ok: false, code: 'ACCOUNT_INACTIVE', error: 'This account is not active. Contact Swastik support.' }, 403);
        }
        const hash = await hashPassword(password, account.passwordSalt);
        if (hash !== account.passwordHash) {
          return json({ ok: false, code: 'INVALID_PASSWORD', error: 'Incorrect email or password.' }, 401);
        }
        return json({
          ok: true,
          user: {
            id: account.id,
            name: account.name,
            email: account.email,
            role: account.role,
            companySlug: account.companySlug || undefined,
            companyName: account.companyName || undefined,
          },
        });
      }

      if (url.pathname === '/api/auth/signup-requests' && req.method === 'GET') {
        if (!requireCrmPin()) return json({ ok: false, error: 'CRM Admin PIN required.' }, 401);
        const treeRes = await fetch(
          `https://api.github.com/repos/${OWNER}/${REPO}/git/trees/${encodeURIComponent(BRANCH)}?recursive=1`,
          { headers: { authorization: `Bearer ${TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'swastik-api-worker' } },
        );
        if (!treeRes.ok) throw new Error(`GitHub tree read failed (${treeRes.status})`);
        const tree = await treeRes.json();
        const paths = (tree.tree || [])
          .map((n) => n.path)
          .filter((p) => p.startsWith(`${SIGNUP_DIR}/`) && p.endsWith('.json'));
        const requests = [];
        for (const p of paths) {
          const file = await getFile(p).catch(() => null);
          if (!file?.data) continue;
          const d = file.data;
          requests.push({
            signupId: d.signupId,
            fullName: d.fullName,
            email: d.email,
            phone: d.phone || '',
            role: d.role,
            companyName: d.companyName || '',
            companySlug: d.companySlug || '',
            paymentRef: d.paymentRef || '',
            createdAt: d.createdAt,
            otpIssuedAt: d.otpIssuedAt || 0,
            expiresAt: d.expiresAt,
            attempts: Number(d.attempts || 0),
            expired: Date.now() > Number(d.expiresAt || 0),
          });
        }
        requests.sort((a, b) => Number(b.otpIssuedAt || 0) - Number(a.otpIssuedAt || 0));
        return json({ ok: true, requests, otpRecipients: [...SIGNUP_OTP_RECIPIENTS] });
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
