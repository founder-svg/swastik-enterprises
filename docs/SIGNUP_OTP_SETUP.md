# Signup + OTP verification setup (all Swastik portals)

Every Swastik portal (Buyer Portal, Admin Workspace, Super Admin, Technician Diagnostics, Builder Onboarding, and the main website) now shares one signup + OTP flow:

1. User opens `/signup` and picks a role: Customer, Admin, Super Admin or Technician.
2. The browser sends the signup details to the Cloudflare Worker `POST /api/auth/signup/request-otp`.
3. The Worker generates a random 6-digit OTP, stores only its SHA-256 hash (10-minute expiry, 5 attempts, single use), and emails it **only** to these fixed Swastik verification Gmail desks:
   - `managementbyswastik@gmail.com`
   - `adminbyswastik@gmail.com`
   - `wixfoxtechnicianbyswastik@gmail.com`
4. Recipients are hardcoded in the Worker (`SIGNUP_OTP_RECIPIENTS`). The request body can never choose or add a recipient, and the OTP is never returned in an API response or sent to the applicant's own inbox or WhatsApp.
5. The Swastik team checks the applicant's details and shares the 6-digit OTP with them.
6. The applicant enters the OTP on `/verify-otp`. `POST /api/auth/signup/verify-otp` activates the account (password stored as PBKDF2-SHA256 with a random salt) and the user is routed to their portal.
7. Later sign-ins use `POST /api/auth/login` with the registered email and password. The built-in demo accounts still work.

## Cloudflare Worker endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/signup/request-otp` | Create pending signup + email OTP to the 3 Gmail desks |
| `POST` | `/api/auth/signup/resend-otp` | Rotate OTP + re-email the 3 Gmail desks (30-second cooldown) |
| `POST` | `/api/auth/signup/verify-otp` | Verify OTP and activate the account |
| `POST` | `/api/auth/login` | Email + password sign-in for activated accounts |
| `GET` | `/api/auth/signup-requests` | Admin queue (requires `x-crm-admin-pin` when `CRM_ADMIN_PIN`/`GEO_ADMIN_PIN` is set) |

The old WhatsApp OTP endpoints (`/api/auth/send-whatsapp-otp`, `/api/auth/verify-whatsapp-otp`, `/api/auth/otp-requests`, `/api/auth/crm-issue-otp`) were removed.

Pending signups are stored in the `swastik-data` repository under `data/auth-signups/<signupId>.json`; activated accounts are stored under `data/auth-accounts/<hash>.json`. The Worker needs its existing `GH_TOKEN` secret (the same GitHub token already used by the other Worker routes).

## Required Worker secret: choose ONE email transport

The OTP email cannot be sent until one of the following is configured on the Worker. Nothing in the website repo contains an email password or API key.

### Option A (recommended): Google Apps Script Gmail relay

1. Open https://script.google.com with one of the three Gmail accounts (e.g. `managementbyswastik@gmail.com`) and create a new project.
2. Paste this `Code.gs`:

```javascript
const SHARED_SECRET = 'REPLACE_WITH_A_LONG_RANDOM_SECRET';

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (!SHARED_SECRET || body.secret !== SHARED_SECRET) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unauthorized' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    const allowed = [
      'managementbyswastik@gmail.com',
      'adminbyswastik@gmail.com',
      'wixfoxtechnicianbyswastik@gmail.com',
    ];
    const to = (Array.isArray(body.to) ? body.to : [])
      .filter((email) => allowed.includes(email))
      .join(',');
    if (!to) throw new Error('No allowed recipients');
    GmailApp.sendEmail(to, String(body.subject || 'Swastik Signup OTP'), String(body.text || ''), {
      htmlBody: String(body.html || ''),
      name: 'Swastik Enterprises',
    });
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
```

3. In Apps Script choose **Deploy → New deployment → Web app**. Set *Execute as: Me* and *Who has access: Anyone*. Deploy and authorize the Gmail send permission.
4. Copy the Web App URL (`https://script.google.com/macros/s/.../exec`).
5. Set Worker secrets (Wrangler, or Cloudflare dashboard → Worker → Settings → Variables and Secrets):

```powershell
wrangler secret put GMAIL_RELAY_URL      # paste the /exec URL
wrangler secret put GMAIL_RELAY_SECRET   # the same SHARED_SECRET string
```

The Apps Script relay sends from the Gmail account that owns the script. The Worker sends the email to all three Gmail desks in one message (`to` list), with every address in the fixed allowlist.

### Option B: Resend HTTP API

```powershell
wrangler secret put RESEND_API_KEY
# optional sender (domain must be verified in Resend):
wrangler secret put OTP_EMAIL_FROM   # e.g. Swastik Enterprises <otp@swastiklands.online>
```

Without `OTP_EMAIL_FROM`, Resend uses `onboarding@resend.dev` (Resend test mode only delivers to the account owner's address — use the custom domain sender for all three Gmail desks).

### Option C: SendGrid HTTP API

```powershell
wrangler secret put SENDGRID_API_KEY
wrangler secret put OTP_EMAIL_FROM   # must be a verified SendGrid sender email, e.g. otp@swastiklands.online
```

The Worker checks `RESEND_API_KEY`, then `SENDGRID_API_KEY`, then `GMAIL_RELAY_URL`.

### Optional admin queue PIN

```powershell
wrangler secret put CRM_ADMIN_PIN   # or GEO_ADMIN_PIN
```

When set, the Admin → **Signup OTP Center** page (`/admin/otp-center`) asks for the PIN before listing pending signups (`GET /api/auth/signup-requests`) and allows the team to resend a fresh OTP to the three Gmail desks.

## Deploying the Worker

```powershell
cd cloudflare
wrangler deploy swastik-api.js --name swastik-api
```

The frontend reaches the Worker at `https://swastik-api.teamwixfox.workers.dev` on non-localhost origins (see `src/lib/apiBase.ts`).

## Local testing

- Local dev (`npm run dev`) also calls the deployed Worker at `https://swastik-api.teamwixfox.workers.dev`; there is no local mock for OTPs (by design — the OTP is never exposed to the browser).
- Built-in demo sign-ins (`owner@swastiklands.online / owner@123`, `admin@swastiklands.online / swastik@123`, `tech@swastiklands.online / tech@123`, company emails with `swastik@123`, `buyer@swastiklands.online / buyer@123`) continue to work when the Worker has no record for that email.
- A signup for an email that already has an activated account returns HTTP 409 and asks the user to sign in instead.

## Files involved

- `cloudflare/swastik-api.js` — Worker endpoints + email transport + OTP/password hashing
- `src/lib/emailOtp.ts` — browser client for the Worker auth endpoints and fixed Gmail recipient list
- `src/context/AuthContext.tsx` — signup/OTP state, login, portal role routing
- `src/pages/auth/SignupPage.tsx`, `VerifyOtpPage.tsx`, `UnifiedLoginPage.tsx`
- `src/admin/pages/LoginPage.tsx`, `src/admin/pages/OtpCenterPage.tsx`, `src/admin/pages/AdminLayout.tsx`
- `src/pages/portal/PortalLoginPage.tsx`
- `swastik-admin/src/main.tsx`, `swastik-create/src/main.tsx`, `swastik-superadmin/src/main.tsx`
