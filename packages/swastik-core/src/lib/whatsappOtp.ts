import { apiUrl } from './apiBase';
import type { UserRole } from '../services/platformStore';

/**
 * Primary WhatsApp number used for OTP testing across all roles
 * (Customer, Admin, Super Admin, Technician).
 */
export const TEST_WHATSAPP_NUMBER = '+918511083277';
export const TEST_WHATSAPP_DIGITS = '918511083277';

/** Normalize Indian / international phone numbers to digits with country code (e.g. 918511083277). */
export function normalizeWhatsappDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function formatWhatsappDisplay(raw: string): string {
  const d = normalizeWhatsappDigits(raw);
  if (d.length === 12 && d.startsWith('91')) {
    return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  }
  return d ? `+${d}` : '';
}

export type SendWhatsappOtpResult = {
  ok: true;
  mode: 'live' | 'test';
  phoneDigits: string;
  role: UserRole;
  expiresAt: string;
  whatsappUrl?: string;
  demoOtp?: string;
  message: string;
} | {
  ok: false;
  error: string;
};

type LocalOtpRecord = {
  phoneDigits: string;
  role: UserRole;
  otp: string;
  expiresAt: number;
};

const LOCAL_OTP_KEY = 'swastik_wa_otp_pending_v1';
const OTP_TTL_MS = 5 * 60 * 1000;

function generateSixDigitOtp(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

function saveLocalOtp(rec: LocalOtpRecord): void {
  try {
    sessionStorage.setItem(LOCAL_OTP_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage limits
  }
}

function readLocalOtp(): LocalOtpRecord | null {
  try {
    const raw = sessionStorage.getItem(LOCAL_OTP_KEY);
    return raw ? (JSON.parse(raw) as LocalOtpRecord) : null;
  } catch {
    return null;
  }
}

function clearLocalOtp(): void {
  try {
    sessionStorage.removeItem(LOCAL_OTP_KEY);
  } catch {
    // ignore
  }
}

/**
 * Request a 6-digit OTP to be sent to the user's WhatsApp number.
 * 1. Tries the Cloudflare Worker (`POST /api/auth/send-whatsapp-otp`), which
 *    delivers real automated WhatsApp messages when Meta Cloud API secrets
 *    (`WA_PHONE_NUMBER_ID` + `WA_ACCESS_TOKEN`) are configured.
 * 2. When the backend API is unavailable or running in test mode without live
 *    WhatsApp API keys, falls back cleanly to test mode with a one-tap
 *    `wa.me` link so the entire OTP login flow can be tested immediately.
 */
export async function requestWhatsappOtp(
  rawPhone: string,
  role: UserRole,
): Promise<SendWhatsappOtpResult> {
  const phoneDigits = normalizeWhatsappDigits(rawPhone);
  if (phoneDigits.length < 10) {
    return { ok: false, error: 'Enter a valid WhatsApp number with country code (e.g. +918511083277).' };
  }

  // Try real server-side WhatsApp delivery via Cloudflare Worker
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? window.setTimeout(() => controller.abort(), 6000) : undefined;
  try {
    const res = await fetch(apiUrl('/api/auth/send-whatsapp-otp'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: phoneDigits, role }),
      signal: controller?.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        mode?: 'live' | 'test';
        expiresAt?: string;
        demoOtp?: string;
        message?: string;
        error?: string;
      };
      if (data.ok && data.mode === 'live') {
        clearLocalOtp();
        return {
          ok: true,
          mode: 'live',
          phoneDigits,
          role,
          expiresAt: data.expiresAt || new Date(Date.now() + OTP_TTL_MS).toISOString(),
          message: data.message || `OTP sent automatically to WhatsApp ${formatWhatsappDisplay(phoneDigits)}.`,
        };
      }
      if (data.ok && data.demoOtp) {
        const expiresAtMs = Date.now() + OTP_TTL_MS;
        saveLocalOtp({ phoneDigits, role, otp: data.demoOtp, expiresAt: expiresAtMs });
        const msg = `Swastik Login OTP (${role.replace('_', ' ').toUpperCase()}): ${data.demoOtp}. Valid for 5 minutes. Do not share this code.`;
        return {
          ok: true,
          mode: 'test',
          phoneDigits,
          role,
          expiresAt: new Date(expiresAtMs).toISOString(),
          demoOtp: data.demoOtp,
          whatsappUrl: `https://wa.me/${phoneDigits}?text=${encodeURIComponent(msg)}`,
          message:
            data.message ||
            'Test mode active (Meta WhatsApp Cloud API secrets not added yet on Cloudflare Worker). Tap "Send on WhatsApp" or enter the generated OTP below.',
        };
      }
    }
  } catch {
    // Graceful fallback to test mode below
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }

  // Test mode fallback (no server API keys configured yet)
  const otp = generateSixDigitOtp();
  const expiresAtMs = Date.now() + OTP_TTL_MS;
  saveLocalOtp({ phoneDigits, role, otp, expiresAt: expiresAtMs });
  const msg = `Swastik Login OTP (${role.replace('_', ' ').toUpperCase()}): ${otp}. Valid for 5 minutes. Do not share this code.`;

  return {
    ok: true,
    mode: 'test',
    phoneDigits,
    role,
    expiresAt: new Date(expiresAtMs).toISOString(),
    demoOtp: otp,
    whatsappUrl: `https://wa.me/${phoneDigits}?text=${encodeURIComponent(msg)}`,
    message: `Test OTP generated for ${formatWhatsappDisplay(phoneDigits)}. Connect Meta WhatsApp Cloud API secrets in Cloudflare Worker for automatic silent delivery.`,
  };
}

export async function verifyWhatsappOtpCode(
  rawPhone: string,
  code: string,
  role: UserRole,
  mode: 'live' | 'test',
): Promise<{ ok: true; phoneDigits: string; role: UserRole } | { ok: false; error: string }> {
  const phoneDigits = normalizeWhatsappDigits(rawPhone);
  const cleanCode = code.replace(/[^\d]/g, '');
  if (cleanCode.length !== 6) {
    return { ok: false, error: 'Please enter the 6-digit OTP code.' };
  }

  if (mode === 'live') {
    try {
      const res = await fetch(apiUrl('/api/auth/verify-whatsapp-otp'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: phoneDigits, code: cleanCode, role }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (res.ok && data?.ok) {
        return { ok: true, phoneDigits, role };
      }
      return { ok: false, error: data?.error || 'Invalid or expired OTP.' };
    } catch {
      return { ok: false, error: 'Unable to reach OTP verification server. Please try again.' };
    }
  }

  // Test mode verification against session record
  const rec = readLocalOtp();
  if (!rec || rec.phoneDigits !== phoneDigits) {
    return { ok: false, error: 'No OTP found for this number. Please tap "Send OTP on WhatsApp" first.' };
  }
  if (Date.now() > rec.expiresAt) {
    clearLocalOtp();
    return { ok: false, error: 'OTP expired. Please request a new OTP.' };
  }
  if (cleanCode !== rec.otp) {
    return { ok: false, error: 'Incorrect OTP. Check the 6-digit code and try again.' };
  }
  clearLocalOtp();
  return { ok: true, phoneDigits, role };
}
