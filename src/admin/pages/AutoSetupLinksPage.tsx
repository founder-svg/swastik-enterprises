import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle, Send, Sparkles, Zap } from 'lucide-react';
import { apiUrl } from '../../lib/apiBase';

interface AutoInvite {
  id: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  projectName: string;
  city: string;
  plan: 'starter' | 'growth' | 'premium';
  paid: boolean;
  setupUrl: string;
  status: string;
  projectSlug?: string;
  createdAt: string;
}

const INVITES_KEY = 'swastik_auto_invites_v1';

const loadLocalInvites = (): AutoInvite[] => {
  try {
    const raw = window.localStorage.getItem(INVITES_KEY);
    return raw ? (JSON.parse(raw) as AutoInvite[]) : [];
  } catch {
    return [];
  }
};

const saveLocalInvites = (list: AutoInvite[]) => {
  try {
    window.localStorage.setItem(INVITES_KEY, JSON.stringify(list));
  } catch {}
};

const digitsOnly = (v: string) => v.replace(/\D/g, '');

export default function AutoSetupLinksPage() {
  const [form, setForm] = useState({
    name: '',
    company: '',
    phone: '',
    email: '',
    projectName: '',
    city: '',
    plan: 'growth' as 'starter' | 'growth' | 'premium',
    paid: true,
  });
  const [generated, setGenerated] = useState<AutoInvite | null>(null);
  const [invites, setInvites] = useState<AutoInvite[]>(() => loadLocalInvites());
  const [copiedId, setCopiedId] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(apiUrl('/api/auto-invites'));
        if (res.ok) {
          const data = (await res.json()) as { invites?: AutoInvite[] };
          if (Array.isArray(data.invites) && data.invites.length > 0) {
            setInvites(data.invites);
            saveLocalInvites(data.invites);
          }
        }
      } catch {
        // Offline / Worker secret pending — local list still works
      }
    })();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `SWK-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.swastiklands.online';
    const params = new URLSearchParams({
      invite: id,
      plan: form.plan,
      ...(form.paid ? { paid: '1' } : {}),
      ...(form.name.trim() ? { name: form.name.trim() } : {}),
      ...(form.company.trim() ? { company: form.company.trim() } : {}),
      ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
      ...(form.projectName.trim() ? { project: form.projectName.trim() } : {}),
      ...(form.city.trim() ? { city: form.city.trim() } : {}),
    });
    const invite: AutoInvite = {
      id,
      name: form.name.trim(),
      company: form.company.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      projectName: form.projectName.trim(),
      city: form.city.trim(),
      plan: form.plan,
      paid: form.paid,
      setupUrl: `${origin}/onboard?${params.toString()}`,
      status: 'sent',
      createdAt: new Date().toISOString(),
    };
    const next = [invite, ...invites];
    setInvites(next);
    saveLocalInvites(next);
    setGenerated(invite);

    try {
      await fetch(apiUrl('/api/auto-invites'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(invite),
      });
    } catch {
      // Saved locally
    }
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {}
  };

  const waHref = (inv: AutoInvite) => {
    const num = digitsOnly(inv.phone);
    const phone = num.length === 10 ? `91${num}` : num;
    const msg =
      `Namaste ${inv.name || 'Sir/Madam'},\n\n` +
      `Thank you for choosing *Swastik Enterprises*! Your automated 3D Map Setup Link is ready.\n\n` +
      `Just open the link below, upload your layout file (DXF / PDF / DWG / Image) and paste your Google Maps location link — your interactive 3D satellite map will be created automatically:\n\n` +
      `${inv.setupUrl}\n\n` +
      `Invite ID: ${inv.id}`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div style={{ padding: '24px 28px 48px', maxWidth: 1180, margin: '0 auto', width: '100%' }}>
      <header
        style={{
          marginBottom: 22,
          paddingBottom: 16,
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: '#fb923c',
            }}
          >
            <Sparkles size={13} /> Map Automation Workflow
          </span>
          <h1 style={{ margin: '6px 0 4px', fontSize: 24, color: '#fff' }}>Send Auto-Setup Links</h1>
          <p style={{ margin: 0, fontSize: 13.5, color: 'rgba(255,255,255,0.68)' }}>
            After a customer buys your service, send them this pre-filled link. They upload their layout + Google Maps
            pin and their 3D map goes live automatically.
          </p>
        </div>
      </header>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        <form
          onSubmit={(e) => void handleGenerate(e)}
          style={{
            background: 'rgba(20, 24, 32, 0.9)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 16,
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 16, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Zap size={16} color="#fb923c" /> Generate Customer Link
          </h2>

          <label style={labelStyle}>
            Customer Name *
            <input
              required
              style={inputStyle}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Rajeshbhai Patel"
            />
          </label>
          <label style={labelStyle}>
            Agency / Company Name
            <input
              style={inputStyle}
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              placeholder="e.g. Anjani Developers"
            />
          </label>
          <label style={labelStyle}>
            Customer WhatsApp Number *
            <input
              required
              style={inputStyle}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="e.g. 9876543210"
              inputMode="tel"
            />
          </label>
          <label style={labelStyle}>
            Project Name (optional)
            <input
              style={inputStyle}
              value={form.projectName}
              onChange={(e) => setForm({ ...form, projectName: e.target.value })}
              placeholder="e.g. Green Valley Plots"
            />
          </label>
          <label style={labelStyle}>
            City / Location (optional)
            <input
              style={inputStyle}
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="e.g. Gandhidham, Kutch"
            />
          </label>
          <label style={labelStyle}>
            Plan Purchased
            <select
              style={inputStyle}
              value={form.plan}
              onChange={(e) => setForm({ ...form, plan: e.target.value as 'starter' | 'growth' | 'premium' })}
            >
              <option value="starter">Starter — ₹9,999/yr</option>
              <option value="growth">Growth — ₹19,999/yr</option>
              <option value="premium">Premium — ₹39,999/yr</option>
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#e2e8f0' }}>
            <input
              type="checkbox"
              checked={form.paid}
              onChange={(e) => setForm({ ...form, paid: e.target.checked })}
            />
            Mark payment confirmed (skips checkout screen for customer)
          </label>

          <button type="submit" className="a-btn a-btn-primary" style={{ marginTop: 6 }}>
            <Send size={14} /> Generate Auto-Setup Link
          </button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {generated && (
            <div
              style={{
                background: 'rgba(20, 83, 45, 0.25)',
                border: '1px solid rgba(74, 222, 128, 0.45)',
                borderRadius: 16,
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <strong style={{ color: '#86efac', fontSize: 14 }}>
                Link Ready — Invite {generated.id}
              </strong>
              <code
                style={{
                  display: 'block',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(0,0,0,0.45)',
                  color: '#fed7aa',
                  fontSize: 12,
                  wordBreak: 'break-all',
                }}
              >
                {generated.setupUrl}
              </code>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <a
                  href={waHref(generated)}
                  target="_blank"
                  rel="noreferrer"
                  className="a-btn a-btn-primary"
                >
                  <MessageCircle size={14} /> Send on WhatsApp
                </a>
                <button
                  type="button"
                  className="a-btn"
                  onClick={() => void copy(generated.id, generated.setupUrl)}
                >
                  {copiedId === generated.id ? <Check size={14} /> : <Copy size={14} />}
                  {copiedId === generated.id ? 'Copied!' : 'Copy Link'}
                </button>
                <a href={generated.setupUrl} target="_blank" rel="noreferrer" className="a-btn">
                  <ExternalLink size={14} /> Preview
                </a>
              </div>
            </div>
          )}

          <div
            style={{
              background: 'rgba(20, 24, 32, 0.9)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 16,
              padding: 18,
            }}
          >
            <h2 style={{ margin: '0 0 12px', fontSize: 15, color: '#fff' }}>
              Sent Setup Invites ({invites.length})
            </h2>
            {invites.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'rgba(255,255,255,0.58)' }}>
                No invite links sent yet. Generate one on the left when a customer purchases.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {invites.slice(0, 12).map((inv) => (
                  <div
                    key={inv.id}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      border: '1px solid rgba(255,255,255,0.08)',
                      background: 'rgba(255,255,255,0.03)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <div>
                      <strong style={{ color: '#fff', fontSize: 13.5 }}>
                        {inv.name || inv.company || inv.id}
                      </strong>
                      <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.62)' }}>
                        {inv.id} · {inv.plan} · {inv.phone}
                        {inv.projectName ? ` · ${inv.projectName}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background:
                            inv.status === 'live'
                              ? 'rgba(34,197,94,0.2)'
                              : inv.status === 'dwg-queued'
                                ? 'rgba(251,191,36,0.2)'
                                : 'rgba(251,146,60,0.2)',
                          color:
                            inv.status === 'live'
                              ? '#86efac'
                              : inv.status === 'dwg-queued'
                                ? '#fde68a'
                                : '#fed7aa',
                        }}
                      >
                        {inv.status}
                      </span>
                      {inv.projectSlug && (
                        <a
                          href={`/p/${inv.projectSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="a-btn a-btn-sm"
                        >
                          Open Map
                        </a>
                      )}
                      <button
                        type="button"
                        className="a-btn a-btn-sm"
                        onClick={() => void copy(inv.id, inv.setupUrl)}
                      >
                        {copiedId === inv.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  fontSize: 12.5,
  fontWeight: 600,
  color: 'rgba(255,255,255,0.82)',
};

const inputStyle: React.CSSProperties = {
  padding: '9px 11px',
  borderRadius: 10,
  border: '1px solid rgba(255,255,255,0.16)',
  background: 'rgba(10,12,18,0.85)',
  color: '#fff',
  fontSize: 13.5,
};
