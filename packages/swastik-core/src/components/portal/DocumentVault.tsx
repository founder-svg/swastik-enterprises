import { FormEvent, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Download, Eye, FileText, FolderLock, UploadCloud, X } from 'lucide-react';
import {
  DocumentCategory,
  PortalDocument,
  uploadCustomerKycDocument,
} from '../../services/customerPortalApi';

const CATEGORIES: Array<'ALL' | DocumentCategory> = [
  'ALL',
  'Allotment Letter',
  'Agreement to Sale / Sale Deed',
  'Approved Layout / CAD Plot Map',
  'NOC & Tax Receipts',
  'Uploaded KYC (Aadhaar / PAN)',
];

type Props = {
  documents: PortalDocument[];
  onDocumentAdded: (doc: PortalDocument) => void;
};

export default function DocumentVault({ documents, onDocumentAdded }: Props) {
  const [activeCategory, setActiveCategory] = useState<'ALL' | DocumentCategory>('ALL');
  const [previewDoc, setPreviewDoc] = useState<PortalDocument | null>(null);
  const [showKycModal, setShowKycModal] = useState(false);

  const [kycType, setKycType] = useState<'Aadhaar Card' | 'PAN Card' | 'Address Proof'>('Aadhaar Card');
  const [kycRef, setKycRef] = useState('');
  const [kycFile, setKycFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const visibleDocs = useMemo(
    () => (activeCategory === 'ALL' ? documents : documents.filter((d) => d.category === activeCategory)),
    [documents, activeCategory],
  );

  const handleDownload = (doc: PortalDocument) => {
    if (doc.previewUrl) {
      const link = document.createElement('a');
      link.href = doc.previewUrl;
      link.download = `${doc.referenceCode}.${doc.format.toLowerCase()}`;
      link.click();
      return;
    }
    const content = `SWASTIK ENTERPRISES — DIGITAL DOCUMENT RECORD\nTitle: ${doc.title}\nCategory: ${doc.category}\nReference: ${doc.referenceCode}\nUploaded: ${doc.uploadedAt}\nStatus: ${doc.verified ? 'Verified' : 'Pending Verification'}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${doc.referenceCode}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleKycSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setUploading(true);
    let previewUrl: string | undefined;
    if (kycFile && kycFile.type.startsWith('image/')) {
      previewUrl = URL.createObjectURL(kycFile);
    }
    const created = await uploadCustomerKycDocument({
      title: `${kycType} — Buyer KYC Upload`,
      fileName: kycFile?.name ?? `${kycType.toLowerCase().replace(/\s+/g, '-')}.pdf`,
      fileSize: kycFile ? `${Math.max(12, Math.round(kycFile.size / 1024))} KB` : '240 KB',
      referenceCode: kycRef.trim() || `KYC-${Date.now().toString().slice(-6)}`,
      previewUrl,
    });
    setUploading(false);
    onDocumentAdded(created);
    setShowKycModal(false);
    setKycRef('');
    setKycFile(null);
  };

  return (
    <section className="portal-section">
      <div className="portal-card">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <span className="portal-kicker"><FolderLock size={12} /> Digital KYC & Property Papers</span>
            <h2 style={{ margin: '4px 0 0', fontSize: 20 }}>Document Vault</h2>
          </div>
          <button type="button" className="portal-btn is-gold" onClick={() => setShowKycModal(true)}>
            <UploadCloud size={15} /> Upload Missing KYC (Aadhaar / PAN)
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`portal-btn ${activeCategory === cat ? '' : 'is-outline'}`}
              style={{ padding: '7px 12px', fontSize: 12 }}
              onClick={() => setActiveCategory(cat)}
            >
              {cat === 'ALL' ? `All Papers (${documents.length})` : cat}
            </button>
          ))}
        </div>

        <div className="portal-docs-grid">
          {visibleDocs.map((doc) => (
            <article key={doc.id} className="portal-doc-card">
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="portal-pill" style={{ padding: '2px 8px', fontSize: 10.5 }}>
                    {doc.format} · {doc.fileSize}
                  </span>
                  <span className={`portal-pill ${doc.verified ? '' : 'is-gold'}`} style={{ padding: '2px 8px', fontSize: 10.5 }}>
                    {doc.verified ? <><CheckCircle2 size={11} /> Verified</> : <><Clock size={11} /> Pending</>}
                  </span>
                </div>
                <h3 style={{ margin: '10px 0 4px', fontSize: 14.5, lineHeight: 1.4 }}>{doc.title}</h3>
                <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>
                  {doc.category} · Ref: {doc.referenceCode}
                </p>
                <p style={{ margin: '4px 0 0', fontSize: 11.5, color: '#64748b' }}>Added {doc.uploadedAt}</p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="portal-ghost-btn"
                  style={{ flex: 1 }}
                  onClick={() => setPreviewDoc(doc)}
                >
                  <Eye size={13} /> Preview
                </button>
                <button
                  type="button"
                  className="portal-btn"
                  style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}
                  onClick={() => handleDownload(doc)}
                >
                  <Download size={13} /> Download
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Document Preview Modal */}
      {previewDoc && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true">
          <div className="portal-modal" style={{ width: 'min(680px, 100%)' }}>
            <div className="portal-modal-head">
              <div>
                <span className="portal-kicker">{previewDoc.category}</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 18 }}>{previewDoc.title}</h3>
              </div>
              <button type="button" className="portal-ghost-btn" onClick={() => setPreviewDoc(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {previewDoc.previewUrl ? (
              <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid rgba(148,163,184,0.2)', background: '#09110f', padding: 12, textAlign: 'center' }}>
                <img src={previewDoc.previewUrl} alt={previewDoc.title} style={{ maxWidth: '100%', maxHeight: 420, objectFit: 'contain' }} />
              </div>
            ) : (
              <div style={{ padding: 22, borderRadius: 12, background: 'rgba(15,23,42,0.7)', border: '1px solid rgba(148,163,184,0.2)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <FileText size={22} color="#fbbf24" />
                  <div>
                    <strong>Official Swastik Digital Vault Record</strong>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>Reference: {previewDoc.referenceCode}</div>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.7 }}>
                  Document verified by Swastik Legal & Allotment Desk on {previewDoc.uploadedAt}. Click Download to save a copy for your records.
                </p>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button type="button" className="portal-ghost-btn" onClick={() => setPreviewDoc(null)}>Close</button>
              <button type="button" className="portal-btn is-gold" onClick={() => handleDownload(previewDoc)}>
                <Download size={14} /> Download {previewDoc.format}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Missing KYC Modal */}
      {showKycModal && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true">
          <div className="portal-modal">
            <div className="portal-modal-head">
              <div>
                <span className="portal-kicker">KYC Compliance</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 19 }}>Upload KYC Document</h3>
              </div>
              <button type="button" className="portal-ghost-btn" onClick={() => setShowKycModal(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form className="portal-form" onSubmit={handleKycSubmit}>
              <div className="portal-field">
                <label>Document Type</label>
                <select className="portal-select" value={kycType} onChange={(e) => setKycType(e.target.value as typeof kycType)}>
                  <option value="Aadhaar Card">Aadhaar Card (Front & Back)</option>
                  <option value="PAN Card">PAN Card</option>
                  <option value="Address Proof">Passport / Utility Address Proof</option>
                </select>
              </div>
              <div className="portal-field">
                <label>Document Number / Last 4 Digits</label>
                <input className="portal-input" value={kycRef} onChange={(e) => setKycRef(e.target.value)} placeholder="e.g. AADHAAR-XXXX-8821" required />
              </div>
              <div className="portal-field">
                <label>Select File (PDF, JPG, PNG)</label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="portal-input"
                  onChange={(e) => setKycFile(e.target.files?.[0] ?? null)}
                  required
                />
              </div>
              <button type="submit" className="portal-btn is-gold" disabled={uploading}>
                {uploading ? 'Uploading…' : 'Upload to Secure Vault'}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
