import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  SIGNUP_OTP_RECIPIENTS,
  loginAccount,
  requestSignupOtp,
  resendSignupOtp as resendSignupOtpRequest,
  verifySignupOtpCode,
  type AccountUser,
} from '../lib/emailOtp';
import {
  addPlatformPayment,
  getPlatformState,
  slugifyCompany,
  upsertCompanyWorkspace,
  upsertStaffMember,
  UserRole,
} from '../services/platformStore';

export type ImpersonationContext = {
  techEmail: string;
  techName: string;
  targetRole: UserRole;
  companySlug?: string;
  companyName?: string;
  startedAt: string;
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  companySlug?: string;
  companyName?: string;
};

export type PendingOtpSignup = {
  signupId: string;
  role: UserRole;
  companyName: string;
  companySlug: string;
  contactName: string;
  phone: string;
  address: string;
  email: string;
  paymentRef: string;
  dispatchedTo: string[];
  createdAt: string;
  expiresAt: string;
};

type SignupPayload = {
  role: UserRole;
  companyName: string;
  contactName: string;
  phone: string;
  address: string;
  email: string;
  paymentRef: string;
  password: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  impersonation: ImpersonationContext | null;
  effectiveRole: UserRole | null;
  effectiveCompanySlug: string | undefined;
  pendingOtp: PendingOtpSignup | null;
  login: (email: string, password: string) => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  logout: () => void;
  startSignupOtp: (
    payload: SignupPayload,
  ) => Promise<{ ok: true; pending: PendingOtpSignup } | { ok: false; error: string; retryAfter?: number }>;
  resendSignupOtp: () => Promise<
    | { ok: true; expiresAt: string; dispatchedTo: string[]; message: string }
    | { ok: false; error: string; retryAfter?: number }
  >;
  verifySignupOtp: (code: string) => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  impersonate: (target: { role: UserRole; companySlug?: string; companyName?: string; email?: string; name?: string }) => void;
  exitImpersonation: () => void;
};

const AUTH_STORAGE_KEY = 'swastik_rbac_auth_v2';
const IMPERSONATE_KEY = 'swastik_tech_impersonation_v2';
const PENDING_OTP_KEY = 'swastik_pending_otp_signup_v2';
const ADMIN_LEGACY_KEY = 'swastik_admin_auth_v1';
const CUSTOMER_LEGACY_KEY = 'swastik_customer_auth_v1';

const ROLE_HOME: Record<UserRole, string> = {
  super_admin: '/super-admin',
  admin: '/admin',
  customer: '/portal',
  technician: '/tech-support',
};

export const homeRouteForRole = (role: UserRole): string => ROLE_HOME[role];

function readJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage limits
  }
}

function accountToAuthUser(account: AccountUser): AuthUser {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    companySlug: account.companySlug || undefined,
    companyName: account.companyName || undefined,
  };
}

function syncLegacySession(user: AuthUser | null, impersonation: ImpersonationContext | null): void {
  if (typeof window === 'undefined') return;
  const activeRole = impersonation?.targetRole ?? user?.role ?? null;
  if (activeRole === 'super_admin' || activeRole === 'admin') {
    window.localStorage.setItem(ADMIN_LEGACY_KEY, '1');
  } else {
    window.localStorage.removeItem(ADMIN_LEGACY_KEY);
  }
  if (activeRole === 'customer') {
    window.localStorage.setItem(
      CUSTOMER_LEGACY_KEY,
      JSON.stringify({
        token: `cust-rbac-${Date.now()}`,
        role: 'customer',
        customerId: user?.id ?? 'CUST-SWK-2045',
        fullName: user?.name ?? impersonation?.companyName ?? 'Swastik Buyer',
        email: user?.email ?? 'nilesh@kumarestates.in',
        phone: '+91 95370 62209',
        loginMethod: 'password',
        loggedInAt: new Date().toISOString(),
      }),
    );
  } else {
    window.localStorage.removeItem(CUSTOMER_LEGACY_KEY);
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readJson<AuthUser>(AUTH_STORAGE_KEY));
  const [impersonation, setImpersonation] = useState<ImpersonationContext | null>(() =>
    readJson<ImpersonationContext>(IMPERSONATE_KEY),
  );
  const [pendingOtp, setPendingOtp] = useState<PendingOtpSignup | null>(() =>
    readJson<PendingOtpSignup>(PENDING_OTP_KEY),
  );

  useEffect(() => {
    syncLegacySession(user, impersonation);
  }, [user, impersonation]);

  const login = useCallback(async (rawEmail: string, password: string) => {
    const email = rawEmail.trim().toLowerCase();
    if (!email || !password.trim()) {
      return { ok: false as const, error: 'Enter your email and password.' };
    }

    // 1) Accounts created through the signup + OTP flow live on the Worker.
    const remote = await loginAccount(email, password);
    let matched: AuthUser | null = null;
    let remoteFailureCode: 'ACCOUNT_NOT_FOUND' | 'NETWORK' | 'ERROR' | null = null;

    if (remote.ok) {
      matched = accountToAuthUser(remote.user);
    } else if (remote.code === 'INVALID_PASSWORD' || remote.code === 'ACCOUNT_INACTIVE') {
      return { ok: false as const, error: remote.error };
    } else {
      remoteFailureCode = remote.code;
      // 2) Built-in demo accounts + previously onboarded local workspaces.
      if (email === 'owner@swastiklands.online' && password === 'owner@123') {
        matched = { id: 'usr-owner', name: 'Swastik Founder', email, role: 'super_admin' };
      } else if (email === 'admin@swastiklands.online' && password === 'swastik@123') {
        matched = { id: 'usr-admin', name: 'Swastik Operations Admin', email, role: 'admin' };
      } else if (email === 'tech@swastiklands.online' && password === 'tech@123') {
        matched = { id: 'usr-tech', name: 'Karan Chauhan (Technician)', email, role: 'technician' };
      } else {
        const company = getPlatformState().companies.find((c) => c.email.toLowerCase() === email);
        if (company && (password === 'swastik@123' || password === 'buyer@123')) {
          matched = {
            id: company.id,
            name: company.contactName,
            email,
            role: 'customer',
            companySlug: company.companySlug,
            companyName: company.companyName,
          };
        } else if (email === 'buyer@swastiklands.online' && password === 'buyer@123') {
          matched = {
            id: 'comp-riva-farms',
            name: 'Nilesh Kumar',
            email,
            role: 'customer',
            companySlug: 'riva-farms',
            companyName: 'Riva Farms Ventures',
          };
        }
      }
    }

    if (!matched) {
      return {
        ok: false as const,
        error:
          remoteFailureCode === 'NETWORK'
            ? 'Unable to reach the Swastik sign-in server. Please check your connection and try again.'
            : 'Invalid credentials. New users must sign up and verify the OTP sent to the Swastik verification desk.',
      };
    }

    setUser(matched);
    setImpersonation(null);
    writeJson(AUTH_STORAGE_KEY, matched);
    writeJson(IMPERSONATE_KEY, null);
    syncLegacySession(matched, null);
    return { ok: true as const, user: matched };
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setImpersonation(null);
    writeJson(AUTH_STORAGE_KEY, null);
    writeJson(IMPERSONATE_KEY, null);
    syncLegacySession(null, null);
  }, []);

  const startSignupOtp = useCallback(async (payload: SignupPayload) => {
    const role = payload.role;
    const companyName = payload.companyName.trim();
    const res = await requestSignupOtp({
      role,
      fullName: payload.contactName.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone.trim(),
      password: payload.password,
      companyName: companyName || undefined,
      address: payload.address.trim() || undefined,
      paymentRef: payload.paymentRef.trim() || undefined,
    });
    if (!res.ok) {
      return { ok: false as const, error: res.error, retryAfter: res.retryAfter };
    }

    const isCustomer = role === 'customer';
    const pending: PendingOtpSignup = {
      signupId: res.signupId,
      role,
      companyName: isCustomer ? companyName : companyName || 'Swastik Enterprises',
      companySlug: isCustomer ? slugifyCompany(companyName) : `${role.replace('_', '-')}-workspace`,
      contactName: payload.contactName.trim(),
      phone: payload.phone.trim(),
      address: payload.address.trim(),
      email: payload.email.trim().toLowerCase(),
      paymentRef: payload.paymentRef.trim(),
      dispatchedTo: res.dispatchedTo.length ? res.dispatchedTo : [...SIGNUP_OTP_RECIPIENTS],
      createdAt: new Date().toISOString(),
      expiresAt: res.expiresAt,
    };

    setPendingOtp(pending);
    writeJson(PENDING_OTP_KEY, pending);
    return { ok: true as const, pending };
  }, []);

  const resendSignupOtp = useCallback(async () => {
    const pending = pendingOtp ?? readJson<PendingOtpSignup>(PENDING_OTP_KEY);
    if (!pending?.signupId) {
      return { ok: false as const, error: 'No pending registration found. Please complete signup first.' };
    }
    const res = await resendSignupOtpRequest(pending.signupId);
    if (!res.ok) {
      return { ok: false as const, error: res.error, retryAfter: res.retryAfter };
    }
    const next: PendingOtpSignup = {
      ...pending,
      dispatchedTo: res.dispatchedTo.length ? res.dispatchedTo : [...SIGNUP_OTP_RECIPIENTS],
      expiresAt: res.expiresAt,
      createdAt: new Date().toISOString(),
    };
    setPendingOtp(next);
    writeJson(PENDING_OTP_KEY, next);
    return { ok: true as const, expiresAt: res.expiresAt, dispatchedTo: res.dispatchedTo, message: res.message };
  }, [pendingOtp]);

  const verifySignupOtp = useCallback(
    async (code: string) => {
      const pending = pendingOtp ?? readJson<PendingOtpSignup>(PENDING_OTP_KEY);
      if (!pending?.signupId) {
        return { ok: false as const, error: 'No pending registration found. Please complete signup first.' };
      }

      const res = await verifySignupOtpCode(pending.signupId, code);
      if (!res.ok) return { ok: false as const, error: res.error };

      const account = res.user;
      const now = new Date().toISOString();
      const activatedUser = accountToAuthUser(account);

      if (account.role === 'customer') {
        const companySlug = account.companySlug || pending.companySlug;
        const companyName = account.companyName || pending.companyName;
        upsertCompanyWorkspace({
          id: account.id,
          companyName,
          companySlug,
          contactName: pending.contactName,
          phone: pending.phone,
          email: account.email,
          address: pending.address,
          whatsappNumber: pending.phone.replace(/[^\d]/g, ''),
          instagramUrl: '',
          status: 'Active',
          paymentRef: pending.paymentRef || `TXN-${Date.now().toString().slice(-6)}`,
          amountPaid: 5000,
          plotCount: 0,
          calibrated: false,
          published: false,
          createdAt: now,
          updatedAt: now,
        });
        addPlatformPayment({
          companySlug,
          companyName,
          paymentRef: pending.paymentRef || `TXN-${Date.now().toString().slice(-6)}`,
          amount: 5000,
          planName: 'Workspace Activation',
          status: 'Verified',
          date: now.slice(0, 10),
          verifiedBy: 'Swastik OTP Gate',
        });
      } else {
        upsertStaffMember({
          id: account.id,
          name: account.name,
          email: account.email,
          role: account.role,
          permissions: [],
          active: true,
        });
      }

      setUser(activatedUser);
      setPendingOtp(null);
      writeJson(AUTH_STORAGE_KEY, activatedUser);
      writeJson(PENDING_OTP_KEY, null);
      writeJson(IMPERSONATE_KEY, null);
      syncLegacySession(activatedUser, null);
      return { ok: true as const, user: activatedUser };
    },
    [pendingOtp],
  );

  const impersonate = useCallback(
    (target: { role: UserRole; companySlug?: string; companyName?: string }) => {
      if (!user || (user.role !== 'technician' && user.role !== 'super_admin')) return;
      const ctx: ImpersonationContext = {
        techEmail: user.email,
        techName: user.name,
        targetRole: target.role,
        companySlug: target.companySlug,
        companyName: target.companyName,
        startedAt: new Date().toISOString(),
      };
      setImpersonation(ctx);
      writeJson(IMPERSONATE_KEY, ctx);
    },
    [user],
  );

  const exitImpersonation = useCallback(() => {
    setImpersonation(null);
    writeJson(IMPERSONATE_KEY, null);
  }, []);

  const effectiveRole: UserRole | null = impersonation?.targetRole ?? user?.role ?? null;
  const effectiveCompanySlug = impersonation?.companySlug ?? user?.companySlug;

  return (
    <AuthContext.Provider
      value={{
        user,
        impersonation,
        effectiveRole,
        effectiveCompanySlug,
        pendingOtp,
        login,
        logout,
        startSignupOtp,
        resendSignupOtp,
        verifySignupOtp,
        impersonate,
        exitImpersonation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
