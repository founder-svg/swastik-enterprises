import { apiUrl } from './apiBase';
import type { UserRole } from '../services/platformStore';

/**
 * Signup + OTP system for all Swastik portals.
 *
 * The OTP is generated on the Cloudflare Worker, stored hashed with a 10-minute
 * expiry, and emailed ONLY to these three fixed Swastik verification desks.
 * Nothing in the browser can generate, read or redirect the OTP.
 */
export const SIGNUP_OTP_RECIPIENTS = [
  'managementbyswastik@gmail.com',
  'adminbyswastik@gmail.com',
  'wixfoxtechnicianbyswastik@gmail.com',
] as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: 'Customer',
  admin: 'Admin',
  super_admin: 'Super Admin',
  technician: 'Technician',
};

export type SignupOtpPayload = {
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  companyName?: string;
  address?: string;
  paymentRef?: string;
};

export type AccountUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  companySlug?: string;
  companyName?: string;
};

export type SignupRequestRow = {
  signupId: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  companyName: string;
  companySlug: string;
  paymentRef: string;
  createdAt: string;
  otpIssuedAt: number;
  expiresAt: number;
  attempts: number;
  expired: boolean;
};

type ApiResult<T> = { status: number; data: T | null; networkError: boolean };

async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 25000,
): Promise<ApiResult<T>> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : undefined;
  try {
    const res = await fetch(apiUrl(path), {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(init.headers ?? {}),
      },
      signal: controller?.signal,
    });
    const data = (await res.json().catch(() => null)) as T | null;
    return { status: res.status, data, networkError: false };
  } catch {
    return { status: 0, data: null, networkError: true };
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

const NETWORK_ERROR = 'Unable to reach the Swastik signup server. Please check your connection and try again.';

export type RequestSignupOtpResult =
  | {
      ok: true;
      signupId: string;
      role: UserRole;
      expiresAt: string;
      dispatchedTo: string[];
      message: string;
    }
  | { ok: false; error: string; retryAfter?: number };

export async function requestSignupOtp(payload: SignupOtpPayload): Promise<RequestSignupOtpResult> {
  const res = await apiRequest<{
    ok?: boolean;
    signupId?: string;
    role?: UserRole;
    expiresAt?: string;
    dispatchedTo?: string[];
    message?: string;
    error?: string;
    retryAfter?: number;
  }>('/api/auth/signup/request-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (res.networkError || !res.data) return { ok: false, error: NETWORK_ERROR };
  if (res.status >= 200 && res.status < 300 && res.data.ok && res.data.signupId) {
    return {
      ok: true,
      signupId: res.data.signupId,
      role: res.data.role ?? payload.role,
      expiresAt: res.data.expiresAt ?? new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      dispatchedTo: res.data.dispatchedTo ?? [...SIGNUP_OTP_RECIPIENTS],
      message: res.data.message ?? 'Signup OTP emailed to Swastik verification Gmail accounts.',
    };
  }
  return {
    ok: false,
    error: res.data.error || `Could not send the signup OTP (HTTP ${res.status}).`,
    retryAfter: res.data.retryAfter,
  };
}

export type ResendSignupOtpResult =
  | { ok: true; expiresAt: string; dispatchedTo: string[]; message: string }
  | { ok: false; error: string; retryAfter?: number };

export async function resendSignupOtp(signupId: string): Promise<ResendSignupOtpResult> {
  const res = await apiRequest<{
    ok?: boolean;
    expiresAt?: string;
    dispatchedTo?: string[];
    message?: string;
    error?: string;
    retryAfter?: number;
  }>('/api/auth/signup/resend-otp', {
    method: 'POST',
    body: JSON.stringify({ signupId }),
  });

  if (res.networkError || !res.data) return { ok: false, error: NETWORK_ERROR };
  if (res.status >= 200 && res.status < 300 && res.data.ok) {
    return {
      ok: true,
      expiresAt: res.data.expiresAt ?? new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      dispatchedTo: res.data.dispatchedTo ?? [...SIGNUP_OTP_RECIPIENTS],
      message: res.data.message ?? 'A fresh OTP was emailed to the Swastik verification Gmail accounts.',
    };
  }
  return {
    ok: false,
    error: res.data.error || `Could not resend the OTP (HTTP ${res.status}).`,
    retryAfter: res.data.retryAfter,
  };
}

export type VerifySignupOtpResult =
  | { ok: true; user: AccountUser }
  | { ok: false; error: string };

export async function verifySignupOtpCode(signupId: string, code: string): Promise<VerifySignupOtpResult> {
  const cleanCode = code.replace(/[^\d]/g, '');
  if (cleanCode.length !== 6) {
    return { ok: false, error: 'Enter the 6-digit OTP provided by the Swastik team.' };
  }
  const res = await apiRequest<{ ok?: boolean; user?: AccountUser; error?: string }>(
    '/api/auth/signup/verify-otp',
    {
      method: 'POST',
      body: JSON.stringify({ signupId, code: cleanCode }),
    },
  );
  if (res.networkError || !res.data) return { ok: false, error: NETWORK_ERROR };
  if (res.status >= 200 && res.status < 300 && res.data.ok && res.data.user) {
    return { ok: true, user: res.data.user };
  }
  return { ok: false, error: res.data.error || `OTP verification failed (HTTP ${res.status}).` };
}

export type AccountLoginResult =
  | { ok: true; user: AccountUser }
  | {
      ok: false;
      code: 'ACCOUNT_NOT_FOUND' | 'INVALID_PASSWORD' | 'ACCOUNT_INACTIVE' | 'NETWORK' | 'ERROR';
      error: string;
    };

export async function loginAccount(rawEmail: string, password: string): Promise<AccountLoginResult> {
  const email = rawEmail.trim().toLowerCase();
  const res = await apiRequest<{
    ok?: boolean;
    user?: AccountUser;
    code?: string;
    error?: string;
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  if (res.networkError || !res.data) {
    return { ok: false, code: 'NETWORK', error: NETWORK_ERROR };
  }
  if (res.status >= 200 && res.status < 300 && res.data.ok && res.data.user) {
    return { ok: true, user: res.data.user };
  }
  if (res.data.code === 'ACCOUNT_NOT_FOUND') {
    return { ok: false, code: 'ACCOUNT_NOT_FOUND', error: res.data.error || 'Account not found.' };
  }
  if (res.data.code === 'INVALID_PASSWORD') {
    return { ok: false, code: 'INVALID_PASSWORD', error: res.data.error || 'Incorrect email or password.' };
  }
  if (res.data.code === 'ACCOUNT_INACTIVE') {
    return { ok: false, code: 'ACCOUNT_INACTIVE', error: res.data.error || 'This account is not active.' };
  }
  return { ok: false, code: 'ERROR', error: res.data.error || `Sign in failed (HTTP ${res.status}).` };
}

export type SignupRequestsResult =
  | { ok: true; requests: SignupRequestRow[]; otpRecipients: string[] }
  | { ok: false; error: string };

export async function listSignupRequests(adminPin = ''): Promise<SignupRequestsResult> {
  const res = await apiRequest<{
    ok?: boolean;
    requests?: SignupRequestRow[];
    otpRecipients?: string[];
    error?: string;
  }>('/api/auth/signup-requests', {
    method: 'GET',
    headers: adminPin ? { 'x-crm-admin-pin': adminPin, 'x-geo-admin-pin': adminPin } : {},
  });

  if (res.networkError || !res.data) return { ok: false, error: NETWORK_ERROR };
  if (res.status >= 200 && res.status < 300 && res.data.ok) {
    return {
      ok: true,
      requests: res.data.requests ?? [],
      otpRecipients: res.data.otpRecipients ?? [...SIGNUP_OTP_RECIPIENTS],
    };
  }
  return { ok: false, error: res.data.error || `Could not load signup requests (HTTP ${res.status}).` };
}
