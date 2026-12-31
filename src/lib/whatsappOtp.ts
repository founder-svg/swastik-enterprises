import { apiUrl } from './apiBase';
import type { UserRole } from '../services/platformStore';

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

export type SendWhatsappOtpResult =
  | {
      ok: true;
      phoneDigits: string;
      role: UserRole;
      expiresAt: string;
      message: string;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Requests a real 6-digit OTP to be delivered silently to the user's WhatsApp
 * number via the Cloudflare Worker + Meta WhatsApp Business Cloud API.
 * Never generates or returns OTP codes in the browser.
 */
export async function requestWhatsappOtp(
  rawPhone: string,
  role: UserRole,
): Promise<SendWhatsappOtpResult> {
  const phoneDigits = normalizeWhatsappDigits(rawPhone);
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    return {
      ok: false,
      error: 'Enter a valid WhatsApp number with country code (e.g. +918511083277).',
    };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? window.setTimeout(() => controller.abort(), 12000) : undefined;
  try {
    const res = await fetch(apiUrl('/api/auth/send-whatsapp-otp'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: phoneDigits, role }),
      signal: controller?.signal,
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      expiresAt?: string;
      message?: string;
      error?: string;
    } | null;

    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error:
          data?.error ||
          `Unable to send WhatsApp OTP right now (HTTP ${res.status}). Ensure the Cloudflare Worker WhatsApp Cloud API secrets are configured.`,
      };
    }

    return {
      ok: true,
      phoneDigits,
      role,
      expiresAt: data.expiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      message: data.message || `OTP sent to WhatsApp ${formatWhatsappDisplay(phoneDigits)}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'WhatsApp OTP server timed out. Please try again.'
          : 'Unable to reach the WhatsApp OTP server. Please check your connection or Worker deployment.',
    };
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

/**
 * Verifies the 6-digit OTP server-side against the hashed OTP stored in the
 * Cloudflare Worker backend (single-use, 5-minute expiry).
 */
export async function verifyWhatsappOtpCode(
  rawPhone: string,
  code: string,
  role: UserRole,
): Promise<{ ok: true; phoneDigits: string; role: UserRole } | { ok: false; error: string }> {
  const phoneDigits = normalizeWhatsappDigits(rawPhone);
  const cleanCode = code.replace(/[^\d]/g, '');
  if (cleanCode.length !== 6) {
    return { ok: false, error: 'Please enter the 6-digit OTP received on WhatsApp.' };
  }

  try {
    const res = await fetch(apiUrl('/api/auth/verify-whatsapp-otp'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: phoneDigits, code: cleanCode, role }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;

    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Invalid or expired OTP.' };
    }
    return { ok: true, phoneDigits, role };
  } catch {
    return { ok: false, error: 'Unable to reach OTP verification server. Please try again.' };
  }
}
