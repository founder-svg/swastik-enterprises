import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';

type ToastTone = 'success' | 'error';

type Toast = {
  id: number;
  message: string;
  tone: ToastTone;
};

type NotifyDetail = {
  message: string;
  tone?: ToastTone;
};

const NOTIFY_EVENT = 'swastik-admin-notify';

export function notify(message: string, tone: ToastTone = 'success') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<NotifyDetail>(NOTIFY_EVENT, { detail: { message, tone } }));
}

export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '—';
  const diff = Date.now() - then;
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function AdminToaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    let sequence = 0;
    const timers: number[] = [];

    const onNotify = (event: Event) => {
      const detail = (event as CustomEvent<NotifyDetail>).detail;
      if (!detail?.message) return;
      const id = (sequence += 1);
      setToasts((previous) => [...previous.slice(-2), { id, message: detail.message, tone: detail.tone ?? 'success' }]);
      timers.push(
        window.setTimeout(() => {
          setToasts((previous) => previous.filter((toast) => toast.id !== id));
        }, 3600),
      );
    };

    window.addEventListener(NOTIFY_EVENT, onNotify);
    return () => {
      window.removeEventListener(NOTIFY_EVENT, onNotify);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  return (
    <div className="a-toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div className={`a-toast ${toast.tone}`} key={toast.id} role="status">
          {toast.tone === 'error' ? <XCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}
