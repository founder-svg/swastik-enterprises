import { supabaseClient } from '../lib/supabaseClient';

// ---------------------------------------------------------------------------
// 4-Tier Multi-Tenant Platform Store (Companies, Staff, Payments, Telemetry)
// ---------------------------------------------------------------------------

export type UserRole = 'super_admin' | 'admin' | 'customer' | 'technician';

export type WorkspaceStatus = 'Active' | 'Pending Payment' | 'Suspended';

export interface BusinessGalleryItem {
  id: string;
  title: string;
  url: string;
}

export interface CompanyWorkspace {
  id: string;
  companyName: string;
  companySlug: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  logoUrl?: string;
  whatsappNumber: string;
  whatsappMessage?: string;
  instagramUrl: string;
  locationUrl?: string;
  brochureUrl?: string;
  brochureName?: string;
  gallery?: BusinessGalleryItem[];
  status: WorkspaceStatus;
  paymentRef: string;
  amountPaid: number;
  cadFileName?: string;
  cadFileFormat?: 'DXF' | 'DWG' | 'PDF' | 'SVG' | 'IMAGE';
  plotCount: number;
  calibrated: boolean;
  published: boolean;
  assignedAdminEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'technician' | 'super_admin';
  permissions: string[];
  active: boolean;
  lastActiveAt: string;
}

export interface PlatformPaymentRecord {
  id: string;
  companySlug: string;
  companyName: string;
  paymentRef: string;
  amount: number;
  planName: string;
  status: 'Verified' | 'Pending Verification' | 'Rejected';
  date: string;
  verifiedBy?: string;
}

export type IssueSeverity = 'Critical' | 'Warning' | 'Resolved';

export interface DiagnosticIssue {
  id: string;
  companySlug: string;
  companyName: string;
  category:
    | 'CAD File Parse Failed'
    | 'GPS Coordinates Out of Bounds'
    | 'Zero Plots Detected'
    | 'Client-Reported Bug'
    | 'API Latency / Error';
  severity: IssueSeverity;
  message: string;
  stackOrMeta?: string;
  fileMeta?: { name: string; sizeKb: number; format: string };
  gpsJson?: string;
  reportedAt: string;
  resolvedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  target: string;
  timestamp: string;
}

interface PlatformState {
  companies: CompanyWorkspace[];
  staff: StaffMember[];
  payments: PlatformPaymentRecord[];
  issues: DiagnosticIssue[];
  auditLogs: AuditLogEntry[];
}

const PLATFORM_KEY = 'swastik_platform_state_v2';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

const SEED_STATE: PlatformState = {
  companies: [
    {
      id: 'comp-riva-farms',
      companyName: 'Riva Farms Ventures',
      companySlug: 'riva-farms',
      contactName: 'Nilesh Kumar',
      phone: '+91 95370 62209',
      email: 'nilesh@kumarestates.in',
      address: 'Survey No. 210 & 212, Mathak–Shinay Road, Anjar, Kutch 370205',
      whatsappNumber: '919537062209',
      instagramUrl: 'https://instagram.com/rivafarms.kutch',
      status: 'Active',
      paymentRef: 'TXN-SWK-99184',
      amountPaid: 18000,
      cadFileName: '210-212 final sub 1-7-25.dwg',
      cadFileFormat: 'DWG',
      plotCount: 191,
      calibrated: true,
      published: true,
      assignedAdminEmail: 'admin@swastiklands.online',
      createdAt: hoursAgo(240),
      updatedAt: hoursAgo(2),
    },
    {
      id: 'comp-riva-residency',
      companyName: 'Anjani Developers (Riva Residency)',
      companySlug: 'riva-residency',
      contactName: 'Jitu Mistry',
      phone: '+91 97270 26747',
      email: 'anjani@rivaresidency.in',
      address: 'Survey No. 299, B/h BPC Petrol Pump, Shinay–Mathak Road, Gandhidham, Kutch 370205',
      whatsappNumber: '919727026747',
      whatsappMessage: 'Hi Anjani Developers, I am interested in Riva Residency (2 & 3 BHK Bungalows). Please share plot availability and pricing.',
      instagramUrl: 'https://instagram.com/rivaresidency',
      locationUrl: 'https://maps.app.goo.gl/pBXSX8J9eqwxhzySA?g_st=awb',
      status: 'Active',
      paymentRef: 'TXN-SWK-98412',
      amountPaid: 15000,
      cadFileName: '299-2 sub 17-3-22.dwg',
      cadFileFormat: 'DWG',
      plotCount: 60,
      calibrated: true,
      published: true,
      assignedAdminEmail: 'admin@swastiklands.online',
      createdAt: hoursAgo(360),
      updatedAt: hoursAgo(5),
    },
    {
      id: 'comp-regal-commercial',
      companyName: 'Regal Infra & Commercial',
      companySlug: 'regal-commercial-plot',
      contactName: 'Amit Patel',
      phone: '+91 99040 44410',
      email: 'amit@regalinfra.in',
      address: 'Plot 248 OP-2, Bhadreshwar–Mathak Road, Anjar Taluka, Kachchh, Gujarat 370110',
      whatsappNumber: '919904044410',
      instagramUrl: 'https://instagram.com/regalcommercial',
      locationUrl: 'https://maps.app.goo.gl/2xTj7F6cb8roBjBp7?g_st=awb',
      status: 'Active',
      paymentRef: 'TXN-SWK-97301',
      amountPaid: 10000,
      cadFileName: '248 op-2-Model.pdf',
      cadFileFormat: 'PDF',
      plotCount: 13,
      calibrated: true,
      published: true,
      assignedAdminEmail: 'admin@swastiklands.online',
      createdAt: hoursAgo(120),
      updatedAt: hoursAgo(12),
    },
    {
      id: 'comp-kutch-horizon',
      companyName: 'Kutch Horizon Estates',
      companySlug: 'kutch-horizon-estates',
      contactName: 'Darshan Mehta',
      phone: '+91 98795 11223',
      email: 'darshan@kutchhorizon.in',
      address: 'Mundra Highway, Sector 4, Gandhidham, Gujarat',
      whatsappNumber: '919879511223',
      instagramUrl: 'https://instagram.com/kutchhorizon',
      status: 'Pending Payment',
      paymentRef: 'UTR-PND-441092',
      amountPaid: 5000,
      cadFileName: 'sector4_phase2_draft.dxf',
      cadFileFormat: 'DXF',
      plotCount: 0,
      calibrated: false,
      published: false,
      assignedAdminEmail: 'admin@swastiklands.online',
      createdAt: hoursAgo(18),
      updatedAt: hoursAgo(3),
    },
  ],
  staff: [
    {
      id: 'st-owner',
      name: 'Swastik Founder',
      email: 'owner@swastiklands.online',
      role: 'super_admin',
      permissions: ['all_tenants', 'billing', 'staff_management', 'cad_studio', 'remote_diagnostics'],
      active: true,
      lastActiveAt: hoursAgo(1),
    },
    {
      id: 'st-admin-1',
      name: 'Swastik Operations Desk',
      email: 'admin@swastiklands.online',
      role: 'admin',
      permissions: ['verify_payments', 'client_onboarding', 'copilot_map_studio'],
      active: true,
      lastActiveAt: hoursAgo(0.5),
    },
    {
      id: 'st-tech-1',
      name: 'Karan Chauhan (Lead GIS Tech)',
      email: 'tech@swastiklands.online',
      role: 'technician',
      permissions: ['diagnostics', 'remote_impersonation', 'cad_repair', 'gps_calibration'],
      active: true,
      lastActiveAt: hoursAgo(0.2),
    },
  ],
  payments: [
    {
      id: 'pay-1',
      companySlug: 'riva-farms',
      companyName: 'Riva Farms Ventures',
      paymentRef: 'TXN-SWK-99184',
      amount: 18000,
      planName: '4-Year Enterprise 3D Plan',
      status: 'Verified',
      date: hoursAgo(240).slice(0, 10),
      verifiedBy: 'admin@swastiklands.online',
    },
    {
      id: 'pay-2',
      companySlug: 'riva-residency',
      companyName: 'Anjani Developers (Riva Residency)',
      paymentRef: 'TXN-SWK-98412',
      amount: 15000,
      planName: '3-Year Interactive Map Plan',
      status: 'Verified',
      date: hoursAgo(360).slice(0, 10),
      verifiedBy: 'owner@swastiklands.online',
    },
    {
      id: 'pay-3',
      companySlug: 'kutch-horizon-estates',
      companyName: 'Kutch Horizon Estates',
      paymentRef: 'UTR-PND-441092',
      amount: 5000,
      planName: '1-Year Starter Plan',
      status: 'Pending Verification',
      date: hoursAgo(18).slice(0, 10),
    },
  ],
  issues: [
    {
      id: 'ISS-901',
      companySlug: 'kutch-horizon-estates',
      companyName: 'Kutch Horizon Estates',
      category: 'Zero Plots Detected',
      severity: 'Critical',
      message: 'DXF upload parsed 0 closed LWPOLYLINE entities on layer A-PLOT. Customer workspace has 0 plots.',
      stackOrMeta: 'PlotLayoutEngine.autoGeneratePlots -> 0 closed rings found in sector4_phase2_draft.dxf',
      fileMeta: { name: 'sector4_phase2_draft.dxf', sizeKb: 1420, format: 'DXF' },
      reportedAt: hoursAgo(3),
    },
    {
      id: 'ISS-902',
      companySlug: 'regal-commercial-plot',
      companyName: 'Regal Infra & Commercial',
      category: 'GPS Coordinates Out of Bounds',
      severity: 'Warning',
      message: 'Corner pin BR drifted 18m east of Gandhidham sector boundary during manual drag.',
      stackOrMeta: 'GeoCalibration.validateQuad -> aspect ratio delta 1.14x',
      gpsJson: JSON.stringify({ center: [70.006299, 22.991583], corners: 4 }),
      reportedAt: hoursAgo(9),
    },
    {
      id: 'ISS-903',
      companySlug: 'riva-farms',
      companyName: 'Riva Farms Ventures',
      category: 'Client-Reported Bug',
      severity: 'Resolved',
      message: 'Customer reported slight rotation offset on South Enclave plots; calibrated -22 deg bearing.',
      reportedAt: hoursAgo(48),
      resolvedAt: hoursAgo(36),
    },
  ],
  auditLogs: [
    {
      id: 'aud-1',
      actorEmail: 'owner@swastiklands.online',
      actorRole: 'super_admin',
      action: 'Approved workspace activation',
      target: 'Riva Farms Ventures (riva-farms)',
      timestamp: hoursAgo(12),
    },
    {
      id: 'aud-2',
      actorEmail: 'tech@swastiklands.online',
      actorRole: 'technician',
      action: 'Resolved GPS bearing alignment',
      target: 'riva-farms (-22° rotation)',
      timestamp: hoursAgo(36),
    },
  ],
};

function readState(): PlatformState {
  if (typeof window === 'undefined') return SEED_STATE;
  try {
    const raw = window.localStorage.getItem(PLATFORM_KEY);
    if (!raw) {
      window.localStorage.setItem(PLATFORM_KEY, JSON.stringify(SEED_STATE));
      return SEED_STATE;
    }
    return JSON.parse(raw) as PlatformState;
  } catch {
    return SEED_STATE;
  }
}

function writeState(next: PlatformState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLATFORM_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('swastik:platform-updated'));
  } catch {
    // ignore storage limits
  }
}

export const getPlatformState = (): PlatformState => readState();

export const subscribePlatformState = (cb: () => void): (() => void) => {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb();
  window.addEventListener('swastik:platform-updated', handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener('swastik:platform-updated', handler);
    window.removeEventListener('storage', handler);
  };
};

export const normalizeInstagramUrl = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const handle = trimmed.replace(/^@+/, '').replace(/^instagram\.com\//i, '').replace(/^\/+/, '');
  return handle ? `https://instagram.com/${handle}` : '';
};

export const formatInstagramHandle = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/instagram\.com\/([^/?#]+)/i);
  const raw = match ? match[1] : trimmed.replace(/^@+/, '');
  return raw ? `@${raw}` : '';
};

export const slugifyCompany = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `company-${Date.now().toString().slice(-4)}`;

export const upsertCompanyWorkspace = (company: CompanyWorkspace): PlatformState => {
  const s = readState();
  const idx = s.companies.findIndex((c) => c.companySlug === company.companySlug || c.id === company.id);
  const companies = [...s.companies];
  if (idx >= 0) {
    companies[idx] = { ...companies[idx], ...company, updatedAt: new Date().toISOString() };
  } else {
    companies.unshift(company);
  }
  const next = { ...s, companies };
  writeState(next);
  void pushTenantToSupabase(company);
  return next;
};

export const getBusinessProfileBySlug = (slug?: string): CompanyWorkspace | undefined => {
  if (!slug) return undefined;
  return readState().companies.find((c) => c.companySlug === slug);
};

export async function pushTenantToSupabase(company: CompanyWorkspace): Promise<void> {
  if (!supabaseClient) return;
  try {
    await supabaseClient.from('tenant_workspaces').upsert(
      {
        company_slug: company.companySlug,
        company_name: company.companyName,
        contact_name: company.contactName,
        phone: company.phone,
        email: company.email,
        address: company.address,
        logo_url: company.logoUrl ?? null,
        whatsapp_number: company.whatsappNumber,
        instagram_url: company.instagramUrl,
        status: company.status,
        payment_ref: company.paymentRef,
        amount_paid: company.amountPaid,
        cad_file_name: company.cadFileName ?? null,
        cad_file_format: company.cadFileFormat ?? null,
        plot_count: company.plotCount,
        calibrated: company.calibrated,
        published: company.published,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'company_slug' },
    );
  } catch {
    // fallback to localStorage
  }
}

export async function syncTenantsFromSupabase(): Promise<CompanyWorkspace[] | null> {
  if (!supabaseClient) return null;
  try {
    const { data, error } = await supabaseClient
      .from('tenant_workspaces')
      .select('*')
      .order('updated_at', { ascending: false });
    if (error || !data) return null;
    const mapped: CompanyWorkspace[] = data.map((row) => ({
      id: String(row.id),
      companyName: String(row.company_name),
      companySlug: String(row.company_slug),
      contactName: String(row.contact_name),
      phone: String(row.phone),
      email: String(row.email),
      address: String(row.address ?? ''),
      logoUrl: row.logo_url ? String(row.logo_url) : undefined,
      whatsappNumber: String(row.whatsapp_number ?? ''),
      instagramUrl: String(row.instagram_url ?? ''),
      status: row.status as WorkspaceStatus,
      paymentRef: String(row.payment_ref ?? ''),
      amountPaid: Number(row.amount_paid ?? 0),
      cadFileName: row.cad_file_name ? String(row.cad_file_name) : undefined,
      cadFileFormat: row.cad_file_format as CompanyWorkspace['cadFileFormat'],
      plotCount: Number(row.plot_count ?? 0),
      calibrated: Boolean(row.calibrated),
      published: Boolean(row.published),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));
    if (mapped.length > 0) {
      const s = readState();
      writeState({ ...s, companies: mapped });
    }
    return mapped;
  } catch {
    return null;
  }
}

export const clientPortalUrl = (companySlug: string): string => {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.swastiklands.online';
  return `${origin}/portal/${companySlug}`;
};

export const clientWhatsappInviteUrl = (company: Pick<CompanyWorkspace, 'companyName' | 'companySlug' | 'phone' | 'email'>): string => {
  const portalLink = clientPortalUrl(company.companySlug);
  const publicMapLink = `${typeof window !== 'undefined' ? window.location.origin : 'https://www.swastiklands.online'}/view/${company.companySlug}`;
  const digits = company.phone.replace(/[^\d]/g, '');
  const cleanPhone = digits.length === 10 ? `91${digits}` : digits;
  const msg = `Hello ${company.companyName},\n\nYour Swastik Enterprises Customer Portal is active!\n\nPortal Link: ${portalLink}\nLogin Email: ${company.email}\nPublic 3D Map: ${publicMapLink}\n\nYou can upload your logo, AutoCAD drawing, pin GPS coordinates, and manage plot availability directly from your portal.`;
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`;
};

export const updateCompanyStatus = (companySlug: string, status: WorkspaceStatus, actorEmail: string, actorRole: UserRole): PlatformState => {
  const s = readState();
  const companies = s.companies.map((c) =>
    c.companySlug === companySlug ? { ...c, status, updatedAt: new Date().toISOString() } : c,
  );
  const auditLogs: AuditLogEntry[] = [
    {
      id: `aud-${Date.now()}`,
      actorEmail,
      actorRole,
      action: `Set workspace status to ${status}`,
      target: companySlug,
      timestamp: new Date().toISOString(),
    },
    ...s.auditLogs,
  ].slice(0, 60);
  const next = { ...s, companies, auditLogs };
  writeState(next);
  return next;
};

export const verifyPlatformPayment = (paymentId: string, verifierEmail: string, verifierRole: UserRole): PlatformState => {
  const s = readState();
  let targetSlug = '';
  const payments = s.payments.map((p) => {
    if (p.id !== paymentId) return p;
    targetSlug = p.companySlug;
    return { ...p, status: 'Verified' as const, verifiedBy: verifierEmail };
  });
  const companies = s.companies.map((c) =>
    c.companySlug === targetSlug ? { ...c, status: 'Active' as const, updatedAt: new Date().toISOString() } : c,
  );
  const auditLogs: AuditLogEntry[] = [
    {
      id: `aud-${Date.now()}`,
      actorEmail: verifierEmail,
      actorRole: verifierRole,
      action: 'Verified payment & activated workspace',
      target: targetSlug || paymentId,
      timestamp: new Date().toISOString(),
    },
    ...s.auditLogs,
  ].slice(0, 60);
  const next = { ...s, payments, companies, auditLogs };
  writeState(next);
  return next;
};

export const upsertStaffMember = (member: Omit<StaffMember, 'id' | 'lastActiveAt'> & { id?: string }): PlatformState => {
  const s = readState();
  const staff = [...s.staff];
  const idx = member.id ? staff.findIndex((m) => m.id === member.id) : -1;
  const record: StaffMember = {
    id: member.id ?? `st-${Date.now()}`,
    name: member.name,
    email: member.email.trim().toLowerCase(),
    role: member.role,
    permissions: member.permissions,
    active: member.active,
    lastActiveAt: new Date().toISOString(),
  };
  if (idx >= 0) staff[idx] = record;
  else staff.push(record);
  const next = { ...s, staff };
  writeState(next);
  return next;
};

export const recordDiagnosticIssue = (
  issue: Omit<DiagnosticIssue, 'id' | 'reportedAt'>,
): DiagnosticIssue => {
  const s = readState();
  const created: DiagnosticIssue = {
    ...issue,
    id: `ISS-${Math.floor(100 + Math.random() * 899)}`,
    reportedAt: new Date().toISOString(),
  };
  const next = { ...s, issues: [created, ...s.issues].slice(0, 100) };
  writeState(next);
  return created;
};

export const resolveDiagnosticIssue = (issueId: string): PlatformState => {
  const s = readState();
  const issues = s.issues.map((i) =>
    i.id === issueId ? { ...i, severity: 'Resolved' as const, resolvedAt: new Date().toISOString() } : i,
  );
  const next = { ...s, issues };
  writeState(next);
  return next;
};

export const addPlatformPayment = (payment: Omit<PlatformPaymentRecord, 'id'>): PlatformState => {
  const s = readState();
  const next = {
    ...s,
    payments: [{ ...payment, id: `pay-${Date.now()}` }, ...s.payments],
  };
  writeState(next);
  return next;
};
