import { useNavigate } from 'react-router-dom';
import { LogOut, Terminal } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function ImpersonationBanner() {
  const { impersonation, exitImpersonation } = useAuth();
  const navigate = useNavigate();

  if (!impersonation) return null;

  return (
    <div
      role="status"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 90,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        padding: '9px 18px',
        background: 'linear-gradient(90deg, #7f1d1d, #b45309)',
        borderBottom: '1px solid rgba(254, 243, 199, 0.35)',
        color: '#fffbeb',
        fontSize: 12.5,
        fontWeight: 700,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Terminal size={15} />
        <span>
          TECHNICIAN REMOTE SUPPORT MODE — Viewing{' '}
          {impersonation.companyName ? `${impersonation.companyName} (${impersonation.targetRole})` : impersonation.targetRole.toUpperCase()}
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          exitImpersonation();
          navigate('/tech-support', { replace: true });
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 12px',
          borderRadius: 8,
          border: '1px solid rgba(255,255,255,0.4)',
          background: 'rgba(15, 23, 42, 0.75)',
          color: '#ffffff',
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        <LogOut size={13} /> Exit Remote Session
      </button>
    </div>
  );
}
