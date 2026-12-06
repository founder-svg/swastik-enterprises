import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent, RefObject } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Layers3,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Ruler,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatStatus, getProject } from '../store';
import type { AdminPlot, AdminProject } from '../store';
import { notify, relativeTime } from '../ui';
import { whatsappLink } from '../workspace';
import {
  addCustomerDocument,
  addCustomerRequest,
  CUSTOMER_PLOTS,
  customerPlotKey,
  deleteCustomerDocument,
  DOCUMENT_KIND_LABELS,
  DOCUMENT_KIND_ORDER,
  loadCustomerDocuments,
  loadCustomerProfile,
  loadCustomerRequests,
  openRequestCount,
  projectNameFor,
  REQUEST_KIND_LABELS,
  resolveCustomerRequest,
  saveCustomerProfile,
} from '../customer';
import type {
  CustomerDocument,
  CustomerDocumentKind,
  CustomerPlot,
  CustomerProfile,
  CustomerRequest,
  CustomerRequestKind,
} from '../customer';

const MAX_INLINE_BYTES = 1.4 * 1024 * 1024;
const ACCEPTED_FILES = '.pdf,.jpg,.jpeg,.png,.webp,.svg,.dwg,.dxf,.doc,.docx,.xls,.xlsx';

type PlotRecord = CustomerPlot & { project: AdminProject; plot: AdminPlot };

type DocDraft = {
  plotKey: string;
  kind: CustomerDocumentKind;
  title: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  url: string;
};

const formatBytes = (bytes: number) => {
  if (!bytes) return 'Linked file';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const resolveAsset = (url: string) => {
  if (/^(data:|https?:|blob:)/i.test(url)) return url;
  return `${import.meta.env.BASE_URL}${url.replace(/^\//, '')}`;
};

export default function CustomerPanelPage() {
  const plotRecords = useMemo<PlotRecord[]>(
    () =>
      CUSTOMER_PLOTS.flatMap((entry) => {
        const project = getProject(entry.projectSlug);
        const plot = project?.plots.find((item) => item.id === entry.plotId);
        return project && plot ? [{ ...entry, project, plot }] : [];
      }),
    [],
  );

  const firstKey = plotRecords[0]
    ? customerPlotKey(plotRecords[0].projectSlug, plotRecords[0].plotId)
    : '';

  const [selectedKey, setSelectedKey] = useState(firstKey);
  const selected = useMemo(
    () =>
      plotRecords.find((record) => customerPlotKey(record.projectSlug, record.plotId) === selectedKey) ??
      plotRecords[0],
    [plotRecords, selectedKey],
  );

  const [profile, setProfile] = useState<CustomerProfile>(loadCustomerProfile);
  const [profileDraft, setProfileDraft] = useState<CustomerProfile>(profile);
  const [editingProfile, setEditingProfile] = useState(false);
  const [documents, setDocuments] = useState<CustomerDocument[]>(loadCustomerDocuments);
  const [requests, setRequests] = useState<CustomerRequest[]>(loadCustomerRequests);
  const [vaultFilter, setVaultFilter] = useState('all');
  const [docDraft, setDocDraft] = useState<DocDraft>({
    plotKey: firstKey,
    kind: 'allotment',
    title: '',
    fileName: '',
    fileSize: 0,
    fileType: '',
    url: '',
  });
  const [docError, setDocError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [requestDraft, setRequestDraft] = useState<{ kind: CustomerRequestKind; message: string }>({
    kind: 'callback',
    message: '',
  });

  const uploadRef = useRef<HTMLDivElement>(null);
  const vaultRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const totalArea = plotRecords.reduce((sum, record) => sum + record.plot.areaSqft, 0);
  const projectCount = new Set(plotRecords.map((record) => record.project.slug)).size;
  const layoutCount = documents.filter((document) => document.kind === 'layout').length;
  const openRequests = openRequestCount(requests);
  const memberYear = Number.isNaN(new Date(profile.memberSince).getTime())
    ? '2023'
    : String(new Date(profile.memberSince).getFullYear());

  const filteredDocuments = useMemo(
    () =>
      vaultFilter === 'all'
        ? documents
        : documents.filter(
            (document) => customerPlotKey(document.projectSlug, document.plotId) === vaultFilter,
          ),
    [documents, vaultFilter],
  );

  const scrollTo = (ref: RefObject<HTMLDivElement>) =>
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const selectPlot = (record: PlotRecord) => {
    const key = customerPlotKey(record.projectSlug, record.plotId);
    setSelectedKey(key);
    setDocDraft((previous) => ({ ...previous, plotKey: key }));
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setDocError('');
    if (!/\.(pdf|jpe?g|png|webp|svg|dwg|dxf|docx?|xlsx?)$/i.test(file.name)) {
      setDocError('Use a PDF, image, CAD, or Office document.');
      return;
    }
    if (file.size > MAX_INLINE_BYTES) {
      setDocDraft((previous) => ({
        ...previous,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || 'application/octet-stream',
        url: '',
      }));
      setDocError('This file is over 1.4 MB. Paste a hosted document link below instead.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setDocDraft((previous) => ({
        ...previous,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || 'application/octet-stream',
        url: String(reader.result || ''),
        title: previous.title || file.name.replace(/\.[^.]+$/, ''),
      }));
    };
    reader.readAsDataURL(file);
  };

  const submitDocument = (event: FormEvent) => {
    event.preventDefault();
    const record =
      plotRecords.find(
        (item) => customerPlotKey(item.projectSlug, item.plotId) === docDraft.plotKey,
      ) ?? selected;
    if (!record) return;
    if (!docDraft.title.trim()) {
      setDocError('Add a short title for this document.');
      return;
    }
    if (!docDraft.url.trim()) {
      setDocError('Attach a file or paste a hosted document link.');
      return;
    }
    const created = addCustomerDocument({
      projectSlug: record.project.slug,
      plotId: record.plot.id,
      kind: docDraft.kind,
      title: docDraft.title.trim(),
      fileName: docDraft.fileName || docDraft.title.trim(),
      fileSize: docDraft.fileSize,
      fileType: docDraft.fileType || 'link',
      url: docDraft.url.trim(),
    });
    if (!created) {
      setDocError('Browser storage is full. Use a hosted link or remove an older file.');
      return;
    }
    setDocuments(loadCustomerDocuments());
    setDocDraft({
      plotKey: docDraft.plotKey,
      kind: 'allotment',
      title: '',
      fileName: '',
      fileSize: 0,
      fileType: '',
      url: '',
    });
    setDocError('');
    if (fileRef.current) fileRef.current.value = '';
    notify('Document added to your vault.');
  };

  const removeDocument = (document: CustomerDocument) => {
    if (!window.confirm(`Remove "${document.title}" from your vault?`)) return;
    if (!deleteCustomerDocument(document.id)) {
      notify('Unable to remove this document.', 'error');
      return;
    }
    setDocuments(loadCustomerDocuments());
    notify('Document removed from your vault.');
  };

  const submitProfile = (event: FormEvent) => {
    event.preventDefault();
    if (!profileDraft.fullName.trim() || !profileDraft.company.trim()) {
      notify('Add the owner name and business name.', 'error');
      return;
    }
    if (!saveCustomerProfile(profileDraft)) {
      notify('Unable to save the profile in this browser.', 'error');
      return;
    }
    setProfile(profileDraft);
    setEditingProfile(false);
    notify('Estate business profile updated.');
  };

  const submitRequest = (event: FormEvent) => {
    event.preventDefault();
    if (!requestDraft.message.trim()) {
      notify('Write a short note for the relationship desk.', 'error');
      return;
    }
    const created = addCustomerRequest({
      kind: requestDraft.kind,
      message: requestDraft.message.trim(),
      plotKey: selected ? customerPlotKey(selected.project.slug, selected.plot.id) : undefined,
    });
    if (!created) {
      notify('Unable to send the request right now.', 'error');
      return;
    }
    setRequests(loadCustomerRequests());
    setRequestDraft({ kind: 'callback', message: '' });
    notify('Request sent to your relationship desk.');
  };

  const resolveRequest = (request: CustomerRequest) => {
    if (!resolveCustomerRequest(request.id)) {
      notify('Unable to update this request.', 'error');
      return;
    }
    setRequests(loadCustomerRequests());
    notify('Request marked as resolved.');
  };

  const plotLabel = (key?: string) => {
    if (!key) return 'General enquiry';
    const record = plotRecords.find(
      (item) => customerPlotKey(item.projectSlug, item.plotId) === key,
    );
    return record ? `${record.project.name} · ${record.plot.plotNumber}` : 'Linked property';
  };

  const profileInitials = profile.fullName
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <div>
            <h1 className="a-page-title">Customer Panel</h1>
            <p className="a-page-subtitle">My estate, records, and relationship desk.</p>
          </div>
        </div>
        <div className="a-topbar-right">
          <button className="a-btn a-btn-sm" onClick={() => scrollTo(uploadRef)}>
            <UploadCloud size={14} /> Upload document
          </button>
          <a
            className="a-btn a-btn-primary a-btn-sm"
            href={whatsappLink(profile.managerPhone, 'Hello, I need help with my Swastik estate.')}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={14} /> Contact manager
          </a>
        </div>
      </header>

      <div className="a-content">
        <section className="a-cust-hero">
          <div className="a-cust-hero-copy">
            <span className="a-cust-eyebrow">
              Customer workspace
              <span className="a-cust-verified">
                <BadgeCheck size={13} /> Verified
              </span>
            </span>
            <h1>
              Your land, <em>clearly</em> in view.
            </h1>
            <p>
              Welcome back, {profile.fullName.split(' ')[0]}. Track every plot, keep your documents
              in one place, and reach your relationship manager without leaving the portal.
            </p>
            <div className="a-cust-hero-actions">
              <button className="a-btn a-btn-primary" onClick={() => scrollTo(uploadRef)}>
                <UploadCloud size={16} /> Upload a document
              </button>
              <button className="a-btn" onClick={() => scrollTo(vaultRef)}>
                <FolderOpen size={16} /> Open document vault
              </button>
            </div>
            <div className="a-cust-trust">
              <span>
                <ShieldCheck size={14} /> Verified records
              </span>
              <span>
                <CalendarClock size={14} /> Member since {memberYear}
              </span>
              <span>
                <MapPin size={14} /> Gandhidham · Kachchh
              </span>
            </div>
          </div>

          <div className="a-cust-map" aria-hidden="true">
            <div className="a-cust-map-surface" />
            <div className="a-cust-map-top">
              <span>
                <i className="a-cust-live-dot" /> Live estate map
              </span>
              <span>{plotRecords.length} plots</span>
            </div>
            <div className="a-cust-map-polygon poly-a" />
            <div className="a-cust-map-polygon poly-b" />
            <div className="a-cust-map-polygon poly-c" />
            {plotRecords.slice(0, 3).map((record, index) => (
              <span
                className={`a-cust-map-tag tag-${index + 1}`}
                key={customerPlotKey(record.projectSlug, record.plotId)}
              >
                {record.plot.plotNumber}
                <small>{record.project.name}</small>
              </span>
            ))}
            <div className="a-cust-map-foot">
              GANDHIDHAM · KACHCHH <small>22.99°N / 70.03°E</small>
            </div>
          </div>
        </section>

        <section className="a-stats a-cust-stats">
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">My plots</span>
              <div className="a-stat-icon lime">
                <Layers3 size={18} />
              </div>
            </div>
            <div className="a-stat-value">{plotRecords.length}</div>
            <div className="a-stat-meta">
              Across {projectCount} project{projectCount === 1 ? '' : 's'}
            </div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Total land</span>
              <div className="a-stat-icon green">
                <Ruler size={18} />
              </div>
            </div>
            <div className="a-stat-value">{totalArea.toLocaleString('en-IN')}</div>
            <div className="a-stat-meta">sq ft in your estate</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Document vault</span>
              <div className="a-stat-icon blue">
                <FolderOpen size={18} />
              </div>
            </div>
            <div className="a-stat-value">{documents.length}</div>
            <div className="a-stat-meta">
              {layoutCount} layout plan{layoutCount === 1 ? '' : 's'} included
            </div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Open requests</span>
              <div className="a-stat-icon amber">
                <Clock3 size={18} />
              </div>
            </div>
            <div className="a-stat-value">{openRequests}</div>
            <div className="a-stat-meta">Relationship desk replies in 1 day</div>
          </div>
        </section>

        <section className="a-cust-section">
          <div className="a-cust-section-head">
            <div>
              <span className="a-cust-eyebrow">My estate</span>
              <h2>Your plots</h2>
              <p>Select a plot to see its record, location, and linked documents.</p>
            </div>
            <span className="a-cust-count">
              {plotRecords.length} propert{plotRecords.length === 1 ? 'y' : 'ies'}
            </span>
          </div>

          <div className="a-cust-plot-grid">
            {plotRecords.map((record, index) => {
              const key = customerPlotKey(record.projectSlug, record.plotId);
              const active = selected
                ? key === customerPlotKey(selected.projectSlug, selected.plotId)
                : false;
              return (
                <button
                  type="button"
                  className={`a-cust-plot${active ? ' active' : ''}`}
                  key={key}
                  onClick={() => selectPlot(record)}
                  aria-pressed={active}
                >
                  <div className={`a-cust-plot-art art-${(index % 3) + 1}`}>
                    <span className="a-cust-plot-live">
                      <i /> {record.ownership}
                    </span>
                    <span className="a-cust-plot-tag">{record.plot.plotNumber}</span>
                  </div>
                  <div className="a-cust-plot-body">
                    <span className="a-cust-plot-cat">{record.project.category}</span>
                    <h3>{record.project.name}</h3>
                    <p className="a-cust-plot-loc">
                      <MapPin size={12} /> {record.project.location}
                    </p>
                    <div className="a-cust-plot-metrics">
                      <span>
                        <b>{record.plot.areaSqft.toLocaleString('en-IN')}</b> sq ft
                      </span>
                      <span>
                        <b>
                          {record.plot.width} × {record.plot.height}
                        </b>{' '}
                        m
                      </span>
                    </div>
                    <div className="a-cust-plot-foot">
                      <span className={`a-status ${record.plot.status}`}>
                        <span className="dot" />
                        {formatStatus(record.plot.status)}
                      </span>
                      <span className="a-cust-plot-link">
                        View record <ArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <div className="a-cust-workspace">
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <span className="a-cust-eyebrow">Plot record</span>
                <h2 className="a-panel-title">
                  {selected ? `${selected.project.name} · ${selected.plot.plotNumber}` : 'No plot selected'}
                </h2>
                <p className="a-panel-sub">
                  {selected
                    ? `${selected.project.category} · ${selected.project.location}`
                    : 'Link a property to see its details.'}
                </p>
              </div>
              {selected && (
                <a
                  className="a-btn a-btn-sm"
                  href={selected.project.mapUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MapPin size={14} /> Google Maps <ArrowUpRight size={13} />
                </a>
              )}
            </div>
            {selected ? (
              <div className="a-panel-body">
                {selected.project.cadPreview && (
                  <div className="a-cust-record-map">
                    <img
                      src={`${import.meta.env.BASE_URL}${selected.project.cadPreview.asset}`}
                      alt={`${selected.project.name} layout`}
                    />
                    <span>{selected.project.name} layout</span>
                  </div>
                )}
                <dl className="a-cust-facts">
                  {[
                    ['Project', selected.project.name],
                    ['Plot number', selected.plot.plotNumber],
                    ['Zone', selected.plot.zone],
                    ['Area', `${selected.plot.areaSqft.toLocaleString('en-IN')} sq ft`],
                    ['Dimensions', `${selected.plot.width} × ${selected.plot.height} m`],
                    ['Ownership', selected.ownership],
                    ['Document reference', selected.reference],
                    ['Acquired', formatDate(selected.acquired)],
                    ['Live status', formatStatus(selected.plot.status)],
                  ].map(([label, value]) => (
                    <div className="a-cust-fact" key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="a-cust-record-actions">
                  <a
                    className="a-btn a-btn-sm"
                    href={`${import.meta.env.BASE_URL}viewer/${selected.project.slug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open buyer viewer <ArrowUpRight size={13} />
                  </a>
                  <Link className="a-btn a-btn-sm" to={`/admin/projects/${selected.project.slug}`}>
                    Project record <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="a-empty">No plots are linked to this account yet.</div>
            )}
          </section>

          <section className="a-panel" ref={uploadRef}>
            <div className="a-panel-head">
              <div>
                <span className="a-cust-eyebrow">Upload centre</span>
                <h2 className="a-panel-title">Add a document</h2>
                <p className="a-panel-sub">
                  Attach deeds, letters, receipts, or plans to any plot in your estate.
                </p>
              </div>
            </div>
            <div className="a-panel-body">
              <form className="a-cust-doc-form" onSubmit={submitDocument}>
                <div className="a-form-grid a-form-grid-2">
                  <div className="a-field">
                    <label htmlFor="doc-plot">Property</label>
                    <select
                      id="doc-plot"
                      className="a-control"
                      value={docDraft.plotKey}
                      onChange={(event) =>
                        setDocDraft((previous) => ({ ...previous, plotKey: event.target.value }))
                      }
                    >
                      {plotRecords.map((record) => (
                        <option
                          key={customerPlotKey(record.projectSlug, record.plotId)}
                          value={customerPlotKey(record.projectSlug, record.plotId)}
                        >
                          {record.project.name} · {record.plot.plotNumber}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="a-field">
                    <label htmlFor="doc-kind">Record type</label>
                    <select
                      id="doc-kind"
                      className="a-control"
                      value={docDraft.kind}
                      onChange={(event) =>
                        setDocDraft((previous) => ({
                          ...previous,
                          kind: event.target.value as CustomerDocumentKind,
                        }))
                      }
                    >
                      {DOCUMENT_KIND_ORDER.map((kind) => (
                        <option key={kind} value={kind}>
                          {DOCUMENT_KIND_LABELS[kind]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="a-field">
                  <label htmlFor="doc-title">Document title</label>
                  <input
                    id="doc-title"
                    className="a-control"
                    value={docDraft.title}
                    onChange={(event) =>
                      setDocDraft((previous) => ({ ...previous, title: event.target.value }))
                    }
                    placeholder="e.g. Registered sale deed — RI-045"
                  />
                </div>

                <label
                  className={`a-cust-drop${dragging ? ' is-dragging' : ''}`}
                  htmlFor="customer-doc-file"
                  onDragOver={(event: DragEvent<HTMLLabelElement>) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event: DragEvent<HTMLLabelElement>) => {
                    event.preventDefault();
                    setDragging(false);
                    handleFile(event.dataTransfer.files?.[0]);
                  }}
                >
                  <input
                    ref={fileRef}
                    id="customer-doc-file"
                    type="file"
                    accept={ACCEPTED_FILES}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                      handleFile(event.target.files?.[0])
                    }
                  />
                  <span className="a-cust-drop-icon">
                    <UploadCloud size={20} />
                  </span>
                  <strong>{docDraft.fileName || 'Drop a file here, or browse'}</strong>
                  <span>
                    {docDraft.fileName
                      ? `${formatBytes(docDraft.fileSize)} attached · ${docDraft.fileType || 'file'}`
                      : 'PDF, JPG, PNG, DWG, SVG, DOC or XLS · up to 1.4 MB'}
                  </span>
                </label>

                <div className="a-field">
                  <label htmlFor="doc-url">
                    <Link2 size={12} /> Or paste a hosted document link
                  </label>
                  <input
                    id="doc-url"
                    className="a-control"
                    value={docDraft.url.startsWith('data:') ? '' : docDraft.url}
                    onChange={(event) =>
                      setDocDraft((previous) => ({
                        ...previous,
                        url: event.target.value,
                        fileName:
                          previous.fileName || (event.target.value.split('/').pop() ?? ''),
                      }))
                    }
                    placeholder={
                      docDraft.url.startsWith('data:')
                        ? 'File attached — or replace it with a hosted link'
                        : 'https://drive.google.com/...'
                    }
                  />
                </div>

                {docError && <p className="a-cust-error">{docError}</p>}

                <button type="submit" className="a-btn a-btn-primary">
                  <UploadCloud size={15} /> Add to document vault
                </button>
              </form>
            </div>
          </section>
        </div>

        <section className="a-panel a-cust-vault" ref={vaultRef}>
          <div className="a-panel-head">
            <div>
              <span className="a-cust-eyebrow">Document vault</span>
              <h2 className="a-panel-title">Your records</h2>
              <p className="a-panel-sub">
                Every file stays linked to the right project and plot.
              </p>
            </div>
            <div className="a-toolbar-right">
              <select
                className="a-select"
                value={vaultFilter}
                onChange={(event) => setVaultFilter(event.target.value)}
                aria-label="Filter documents by property"
              >
                <option value="all">All properties</option>
                {plotRecords.map((record) => (
                  <option
                    key={customerPlotKey(record.projectSlug, record.plotId)}
                    value={customerPlotKey(record.projectSlug, record.plotId)}
                  >
                    {record.project.name} · {record.plot.plotNumber}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredDocuments.length === 0 ? (
            <div className="a-empty">No documents for this property yet. Upload one above.</div>
          ) : (
            <div className="a-cust-vault-list">
              {filteredDocuments.map((document) => (
                <div className="a-cust-vault-row" key={document.id}>
                  <div className="a-cust-doc-icon">
                    <FileText size={18} />
                  </div>
                  <div className="a-cust-doc-main">
                    <div className="a-cust-doc-title">
                      {document.title}
                      <span className="a-cust-tag">{DOCUMENT_KIND_LABELS[document.kind]}</span>
                    </div>
                    <div className="a-cust-doc-meta">
                      {projectNameFor(document.projectSlug)} · Plot {document.plotId} ·{' '}
                      {document.fileName} · {formatBytes(document.fileSize)} ·{' '}
                      {relativeTime(document.uploadedAt)}
                    </div>
                  </div>
                  <div className="a-cust-doc-actions">
                    <a
                      className="a-icon-link"
                      href={resolveAsset(document.url)}
                      target="_blank"
                      rel="noreferrer"
                      title="Open document"
                    >
                      <ExternalLink size={15} />
                    </a>
                    <a
                      className="a-icon-link"
                      href={resolveAsset(document.url)}
                      download={document.fileName}
                      title="Download document"
                    >
                      <Download size={15} />
                    </a>
                    <button
                      type="button"
                      className="a-icon-link danger"
                      onClick={() => removeDocument(document)}
                      title="Remove document"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="a-cust-workspace">
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <span className="a-cust-eyebrow">Estate business</span>
                <h2 className="a-panel-title">Business profile</h2>
                <p className="a-panel-sub">
                  These details appear on your document covers and correspondence.
                </p>
              </div>
              <button
                className="a-btn a-btn-sm"
                onClick={() => {
                  setProfileDraft(profile);
                  setEditingProfile((previous) => !previous);
                }}
              >
                {editingProfile ? (
                  <>
                    <X size={14} /> Cancel
                  </>
                ) : (
                  <>
                    <Pencil size={14} /> Edit
                  </>
                )}
              </button>
            </div>
            <div className="a-panel-body">
              {editingProfile ? (
                <form className="a-cust-profile-form" onSubmit={submitProfile}>
                  <div className="a-form-grid a-form-grid-2">
                    <div className="a-field">
                      <label htmlFor="profile-name">Owner name</label>
                      <input
                        id="profile-name"
                        className="a-control"
                        value={profileDraft.fullName}
                        onChange={(event) =>
                          setProfileDraft((previous) => ({
                            ...previous,
                            fullName: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="a-field">
                      <label htmlFor="profile-company">Business name</label>
                      <input
                        id="profile-company"
                        className="a-control"
                        value={profileDraft.company}
                        onChange={(event) =>
                          setProfileDraft((previous) => ({
                            ...previous,
                            company: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="a-field">
                      <label htmlFor="profile-type">Business type</label>
                      <input
                        id="profile-type"
                        className="a-control"
                        value={profileDraft.businessType}
                        onChange={(event) =>
                          setProfileDraft((previous) => ({
                            ...previous,
                            businessType: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="a-field">
                      <label htmlFor="profile-phone">Phone</label>
                      <input
                        id="profile-phone"
                        className="a-control"
                        value={profileDraft.phone}
                        onChange={(event) =>
                          setProfileDraft((previous) => ({
                            ...previous,
                            phone: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="a-field">
                      <label htmlFor="profile-email">Email</label>
                      <input
                        id="profile-email"
                        type="email"
                        className="a-control"
                        value={profileDraft.email}
                        onChange={(event) =>
                          setProfileDraft((previous) => ({
                            ...previous,
                            email: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="a-field">
                      <label htmlFor="profile-gstin">GSTIN</label>
                      <input
                        id="profile-gstin"
                        className="a-control"
                        value={profileDraft.gstin}
                        onChange={(event) =>
                          setProfileDraft((previous) => ({
                            ...previous,
                            gstin: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="a-field span-2">
                      <label htmlFor="profile-address">Registered address</label>
                      <textarea
                        id="profile-address"
                        className="a-control a-textarea"
                        value={profileDraft.address}
                        onChange={(event) =>
                          setProfileDraft((previous) => ({
                            ...previous,
                            address: event.target.value,
                          }))
                        }
                        rows={3}
                      />
                    </div>
                    <div className="a-field">
                      <label htmlFor="profile-since">Member since</label>
                      <input
                        id="profile-since"
                        type="date"
                        className="a-control"
                        value={profileDraft.memberSince}
                        onChange={(event) =>
                          setProfileDraft((previous) => ({
                            ...previous,
                            memberSince: event.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="a-form-actions">
                    <button className="a-btn a-btn-primary" type="submit">
                      <CheckCircle2 size={15} /> Save profile
                    </button>
                    <button
                      className="a-btn"
                      type="button"
                      onClick={() => setEditingProfile(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="a-cust-profile">
                    <div className="a-cust-profile-logo">
                      <Building2 size={22} />
                    </div>
                    <div className="a-cust-profile-copy">
                      <h3>{profile.company}</h3>
                      <p>{profile.businessType}</p>
                    </div>
                    <span className="a-status available">
                      <span className="dot" />
                      Verified
                    </span>
                  </div>
                  <div className="a-cust-profile-grid">
                    <div>
                      <span>Owner</span>
                      <strong>{profile.fullName}</strong>
                    </div>
                    <div>
                      <span>Phone</span>
                      <strong>{profile.phone}</strong>
                    </div>
                    <div>
                      <span>Email</span>
                      <strong>{profile.email}</strong>
                    </div>
                    <div>
                      <span>GSTIN</span>
                      <strong>{profile.gstin || 'Not added'}</strong>
                    </div>
                    <div className="span-2">
                      <span>Registered address</span>
                      <strong>{profile.address}</strong>
                    </div>
                    <div>
                      <span>Member since</span>
                      <strong>{formatDate(profile.memberSince)}</strong>
                    </div>
                    <div>
                      <span>Profile holder</span>
                      <strong>{profileInitials}</strong>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <span className="a-cust-eyebrow">Support</span>
                <h2 className="a-panel-title">Relationship desk</h2>
                <p className="a-panel-sub">Ask for documents, site visits, or a call back.</p>
              </div>
            </div>
            <div className="a-panel-body">
              <div className="a-cust-manager">
                <div className="a-cust-manager-avatar">
                  {profile.managerName
                    .split(' ')
                    .filter(Boolean)
                    .map((word) => word[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </div>
                <div>
                  <strong>{profile.managerName}</strong>
                  <span>
                    {profile.managerPhone} · {profile.managerEmail}
                  </span>
                </div>
              </div>

              <div className="a-cust-manager-actions">
                <a
                  className="a-btn a-btn-sm"
                  href={whatsappLink(
                    profile.managerPhone,
                    'Hello, I need help with my Swastik estate.',
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle size={14} /> WhatsApp
                </a>
                <a className="a-btn a-btn-sm" href={`tel:${profile.managerPhone.replace(/\s/g, '')}`}>
                  <Phone size={14} /> Call
                </a>
                <a className="a-btn a-btn-sm" href={`mailto:${profile.managerEmail}`}>
                  <Mail size={14} /> Email
                </a>
              </div>

              <div className="a-cust-request-list">
                {requests.slice(0, 4).map((request) => (
                  <div className="a-cust-request" key={request.id}>
                    <div className="a-cust-request-copy">
                      <span className="a-cust-tag">{REQUEST_KIND_LABELS[request.kind]}</span>
                      <p>{request.message}</p>
                      <span>
                        {plotLabel(request.plotKey)} · {relativeTime(request.createdAt)}
                      </span>
                    </div>
                    {request.status === 'open' ? (
                      <button
                        type="button"
                        className="a-icon-link"
                        title="Mark resolved"
                        onClick={() => resolveRequest(request)}
                      >
                        <CheckCircle2 size={16} />
                      </button>
                    ) : (
                      <span className="a-cust-resolved">Resolved</span>
                    )}
                  </div>
                ))}
              </div>

              <form className="a-cust-request-form" onSubmit={submitRequest}>
                <select
                  className="a-control"
                  value={requestDraft.kind}
                  onChange={(event) =>
                    setRequestDraft((previous) => ({
                      ...previous,
                      kind: event.target.value as CustomerRequestKind,
                    }))
                  }
                  aria-label="Request type"
                >
                  {(Object.keys(REQUEST_KIND_LABELS) as CustomerRequestKind[]).map((kind) => (
                    <option key={kind} value={kind}>
                      {REQUEST_KIND_LABELS[kind]}
                    </option>
                  ))}
                </select>
                <input
                  className="a-control"
                  value={requestDraft.message}
                  onChange={(event) =>
                    setRequestDraft((previous) => ({ ...previous, message: event.target.value }))
                  }
                  placeholder="Write a short note for the desk..."
                  aria-label="Request message"
                />
                <button className="a-btn a-btn-primary" type="submit">
                  <Plus size={15} /> Send
                </button>
              </form>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
