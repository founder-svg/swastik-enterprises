import { FormEvent, useMemo, useState } from 'react';
import { Check, Clock, Download, FileUp, Filter, IndianRupee, Search, X } from 'lucide-react';
import {
  downloadReceiptPdf,
  formatInr,
  InstallmentMilestone,
  OwnedPlot,
  PaymentTransaction,
  submitPaymentProof,
} from '../../services/customerPortalApi';

type Props = {
  customerName: string;
  plots: OwnedPlot[];
  milestones: InstallmentMilestone[];
  transactions: PaymentTransaction[];
  onTransactionsUpdated: (tx: PaymentTransaction) => void;
};

export default function PaymentLedger({
  customerName,
  plots,
  milestones,
  transactions,
  onTransactionsUpdated,
}: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Verified' | 'Pending'>('ALL');
  const [showProofModal, setShowProofModal] = useState(false);

  const [proofPlotKey, setProofPlotKey] = useState(plots[0] ? `${plots[0].projectSlug}::${plots[0].plotId}` : '');
  const [proofMilestone, setProofMilestone] = useState(milestones.find((m) => m.status !== 'Paid')?.title ?? 'Installment Payment');
  const [proofMode, setProofMode] = useState<PaymentTransaction['mode']>('NEFT');
  const [proofUtr, setProofUtr] = useState('');
  const [proofAmount, setProofAmount] = useState(String(milestones.find((m) => m.status !== 'Paid')?.amount ?? 250000));
  const [proofFileName, setProofFileName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== 'ALL' && tx.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tx.receiptNo.toLowerCase().includes(q) ||
        tx.plotId.toLowerCase().includes(q) ||
        tx.projectName.toLowerCase().includes(q) ||
        tx.utrOrRef.toLowerCase().includes(q) ||
        tx.mode.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, statusFilter]);

  const handleSubmitProof = async (e: FormEvent) => {
    e.preventDefault();
    const [projectSlug, plotId] = proofPlotKey.split('::');
    if (!projectSlug || !plotId) return;
    setSubmitting(true);
    const created = await submitPaymentProof({
      projectSlug,
      plotId,
      milestoneTitle: proofMilestone,
      mode: proofMode,
      utrOrRef: proofUtr,
      amount: Number(proofAmount) || 0,
      proofFileName: proofFileName || undefined,
    });
    setSubmitting(false);
    onTransactionsUpdated(created);
    setShowProofModal(false);
    setProofUtr('');
    setProofFileName('');
  };

  return (
    <section className="portal-section">
      <div className="portal-two-col">
        {/* Installment Timeline */}
        <div className="portal-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <span className="portal-kicker">Installment Schedule</span>
              <h2 style={{ margin: '4px 0 0', fontSize: 19 }}>Milestone Timeline</h2>
            </div>
            <button type="button" className="portal-btn is-gold" onClick={() => setShowProofModal(true)}>
              <FileUp size={14} /> Upload Payment Proof
            </button>
          </div>

          <div className="portal-timeline">
            {milestones.map((m) => {
              const isPaid = m.status === 'Paid';
              const isDue = m.status === 'Due Soon';
              return (
                <div key={m.id} className="portal-milestone">
                  <div className={`portal-milestone-dot ${isPaid ? 'is-paid' : isDue ? 'is-due' : ''}`}>
                    {isPaid ? <Check size={13} /> : isDue ? <Clock size={12} /> : m.order}
                  </div>
                  <div className="portal-milestone-body">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <strong style={{ fontSize: 13 }}>{m.stage}</strong>
                      <span
                        className={`portal-pill ${isPaid ? '' : isDue ? 'is-gold' : ''}`}
                        style={{ padding: '2px 8px', fontSize: 11 }}
                      >
                        {m.status}
                      </span>
                    </div>
                    <p style={{ margin: '4px 0 6px', fontSize: 12.5, color: '#cbd5e1' }}>{m.title}</p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#94a3b8' }}>
                      <span>{isPaid ? `Paid ${m.paidDate}` : `Due ${m.dueDate}`}</span>
                      <strong style={{ color: '#f8fafc' }}>{formatInr(m.amount)}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Transaction Table */}
        <div className="portal-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <span className="portal-kicker"><IndianRupee size={12} /> Payment Ledger</span>
              <h2 style={{ margin: '4px 0 0', fontSize: 19 }}>Verified Receipts & Transfers</h2>
            </div>
          </div>

          <div className="portal-filter-bar">
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search size={14} style={{ position: 'absolute', left: 11, top: 12, color: '#94a3b8' }} />
              <input
                type="search"
                className="portal-input"
                style={{ paddingLeft: 32 }}
                placeholder="Search receipt no, UTR, plot…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Filter size={14} color="#94a3b8" />
              {(['ALL', 'Verified', 'Pending'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`portal-btn ${statusFilter === st ? 'is-gold' : 'is-outline'}`}
                  style={{ padding: '7px 11px', fontSize: 12 }}
                  onClick={() => setStatusFilter(st)}
                >
                  {st === 'ALL' ? 'All' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Receipt No.</th>
                  <th>Plot</th>
                  <th>Mode / UTR</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td>{tx.date}</td>
                    <td><strong>{tx.receiptNo}</strong></td>
                    <td>{tx.projectName}<br /><small style={{ color: '#94a3b8' }}>{tx.plotId}</small></td>
                    <td>{tx.mode}<br /><small style={{ color: '#94a3b8' }}>{tx.utrOrRef}</small></td>
                    <td><strong>{formatInr(tx.amount)}</strong></td>
                    <td>
                      <span className={`portal-pill ${tx.status === 'Pending' ? 'is-gold' : ''}`} style={{ padding: '3px 9px', fontSize: 11 }}>
                        {tx.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="portal-ghost-btn"
                        style={{ padding: '6px 10px', fontSize: 11.5 }}
                        onClick={() => downloadReceiptPdf(tx, customerName)}
                      >
                        <Download size={13} /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', color: '#94a3b8', padding: 24 }}>
                      No matching payment entries found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showProofModal && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true">
          <div className="portal-modal">
            <div className="portal-modal-head">
              <div>
                <span className="portal-kicker">Admin Verification</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 19 }}>Upload Payment Proof / UTR</h3>
              </div>
              <button type="button" className="portal-ghost-btn" onClick={() => setShowProofModal(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form className="portal-form" onSubmit={handleSubmitProof}>
              <div className="portal-field">
                <label>Plot</label>
                <select className="portal-select" value={proofPlotKey} onChange={(e) => setProofPlotKey(e.target.value)}>
                  {plots.map((p) => (
                    <option key={p.id} value={`${p.projectSlug}::${p.plotId}`}>
                      {p.plotLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div className="portal-field">
                <label>Installment Milestone</label>
                <input className="portal-input" value={proofMilestone} onChange={(e) => setProofMilestone(e.target.value)} required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="portal-field">
                  <label>Payment Mode</label>
                  <select className="portal-select" value={proofMode} onChange={(e) => setProofMode(e.target.value as PaymentTransaction['mode'])}>
                    <option value="NEFT">NEFT</option>
                    <option value="RTGS">RTGS</option>
                    <option value="UPI">UPI</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
                <div className="portal-field">
                  <label>Amount Paid (INR)</label>
                  <input type="number" className="portal-input" value={proofAmount} onChange={(e) => setProofAmount(e.target.value)} min={1} required />
                </div>
              </div>
              <div className="portal-field">
                <label>UTR / Transaction / Cheque Number</label>
                <input className="portal-input" value={proofUtr} onChange={(e) => setProofUtr(e.target.value)} placeholder="e.g. HDFCR5202612149981" required />
              </div>
              <div className="portal-field">
                <label>Bank Transfer Screenshot / Receipt (Optional)</label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="portal-input"
                  onChange={(e) => setProofFileName(e.target.files?.[0]?.name ?? '')}
                />
              </div>
              <button type="submit" className="portal-btn is-gold" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit for Admin Verification'}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
