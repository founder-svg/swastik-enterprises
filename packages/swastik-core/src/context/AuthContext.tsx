import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  addPlatformPayment,
  getPlatformState,
  slugifyCompany,
  upsertCompanyWorkspace,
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
  companyName: string;
  companySlug: string;
  contactName: string;
  phone: string;
  address: string;
  email: string;
  paymentRef: string;
  otpCode: string;
  dispatchedTo: string;
  createdAt: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  impersonation: ImpersonationContext | null;
  effectiveRole: UserRole | null;
  effectiveCompanySlug: string | undefined;
  pendingOtp: PendingOtpSignup | null;
  login: (email: string, password: string) => Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }>;
  loginWithWhatsapp: (phoneDigits: string, role: UserRole) => AuthUser;
  logout: () => void;
  startSignupOtp: (payload: {
    companyName: string;
    contactName: string;
    phone: string;
    address: string;
    email: string;
    paymentRef: string;
  }) => Promise<{ ok: true; pending: PendingOtpSignup }>;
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

    // Check 4 built-in role credentials + any onboarded customer workspace
    let matched: AuthUser | null = null;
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

    if (!matched) {
      return {
        ok: false as const,
        error: 'Invalid credentials. See the quick-fill role accounts below to test any of the 4 panels.',
      };
    }

    setUser(matched);
    setImpersonation(null);
    writeJson(AUTH_STORAGE_KEY, matched);
    writeJson(IMPERSONATE_KEY, null);
    return { ok: true as const, user: matched };
  }, []);

  const loginWithWhatsapp = useCallback((phoneDigits: string, role: UserRole): AuthUser => {
    const cleanPhone = phoneDigits.replace(/[^\d]/g, '');
    const company =
      role === 'customer'
        ? getPlatformState().companies.find((c) => {
            const cDigits = (c.whatsappNumber || c.phone || '').replace(/[^\d]/g, '');
            return cDigits && (cDigits === cleanPhone || cDigits.endsWith(cleanPhone.slice(-10)));
          }) ?? getPlatformState().companies[0]
        : undefined;

    const matched: AuthUser =
      role === 'super_admin'
        ? { id: 'usr-owner', name: 'Swastik Founder', email: 'owner@swastiklands.online', role: 'super_admin' }
        : role === 'admin'
          ? { id: 'usr-admin', name: 'Swastik Operations Admin', email: 'admin@swastiklands.online', role: 'admin' }
          : role === 'technician'
            ? { id: 'usr-tech', name: 'Karan Chauhan (Technician)', email: 'tech@swastiklands.online', role: 'technician' }
            : {
                id: company?.id ?? 'comp-regal-commercial',
                name: company?.contactName ?? 'Swastik Customer',
                email: company?.email ?? 'customer@swastiklands.online',
                role: 'customer',
                companySlug: company?.companySlug ?? 'regal-commercial-plot',
                companyName: company?.companyName ?? 'Regal Commercial Plot',
              };

    setUser(matched);
    setImpersonation(null);
    writeJson(AUTH_STORAGE_KEY, matched);
    writeJson(IMPERSONATE_KEY, null);
    syncLegacySession(matched, null);
    return matched;
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setImpersonation(null);
    writeJson(AUTH_STORAGE_KEY, null);
    writeJson(IMPERSONATE_KEY, null);
    syncLegacySession(null, null);
  }, []);

  const startSignupOtp = useCallback(
    async (payload: {
      companyName: string;
      contactName: string;
      phone: string;
      address: string;
      email: string;
      paymentRef: string;
    }) => {
      const companySlug = slugifyCompany(payload.companyName);
      const otpCode = '749201';
      const pending: PendingOtpSignup = {
        ...payload,
        email: payload.email.trim().toLowerCase(),
        companySlug,
        otpCode,
        dispatchedTo: 'care@swastiklands.online',
        createdAt: new Date().toISOString(),
      };

      // Best-effort API dispatch (works when Netlify function is deployed, graceful fallback locally)
      try {
        await fetch('/api/auth/send-swastik-otp', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(pending),
        });
      } catch {
        // local fallback
      }

      setPendingOtp(pending);
      writeJson(PENDING_OTP_KEY, pending);
      return { ok: true as const, pending };
    },
    [],
  );

  const verifySignupOtp = useCallback(
    async (code: string) => {
      const pending = pendingOtp ?? readJson<PendingOtpSignup>(PENDING_OTP_KEY);
      if (!pending) {
        return { ok: false as const, error: 'No pending registration found. Please complete signup first.' };
      }
      if (code.trim() !== pending.otpCode) {
        return {
          ok: false as const,
          error: `Incorrect Swastik verification OTP. Use ${pending.otpCode} (dispatched to ${pending.dispatchedTo}).`,
        };
      }

      const now = new Date().toISOString();
      upsertCompanyWorkspace({
        id: `comp-${Date.now()}`,
        companyName: pending.companyName,
        companySlug: pending.companySlug,
        contactName: pending.contactName,
        phone: pending.phone,
        email: pending.email,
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
        companySlug: pending.companySlug,
        companyName: pending.companyName,
        paymentRef: pending.paymentRef || `TXN-${Date.now().toString().slice(-6)}`,
        amount: 5000,
        planName: 'Workspace Activation',
        status: 'Verified',
        date: now.slice(0, 10),
        verifiedBy: 'Swastik OTP Gate',
      });

      const activatedUser: AuthUser = {
        id: `usr-${Date.now()}`,
        name: pending.contactName,
        email: pending.email,
        role: 'customer',
        companySlug: pending.companySlug,
        companyName: pending.companyName,
      };
      setUser(activatedUser);
      setPendingOtp(null);
      writeJson(AUTH_STORAGE_KEY, activatedUser);
      writeJson(PENDING_OTP_KEY, null);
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
        loginWithWhatsapp,
        logout,
        startSignupOtp,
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
