import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent } from 'react';
import { ArrowUpRight, CheckCircle2, FileUp, Layers3, Map, MapPin, UploadCloud } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getProjects } from '../store';
import type { AdminProject } from '../store';
import { loadLayoutMeta, getLayoutMeta, saveLayoutMeta } from '../workspace';
import type { LayoutMeta } from '../workspace';
import { notify } from '../ui';
import GeoCalibrationMap from '../../components/viewer3d/GeoCalibrationMap';
import type { SvgProjectPlotData } from '../../components/viewer3d/plotGeometry';
import plotDataJson from '../../lib/plotData.json';

const allPlotData = plotDataJson as unknown as Record<string, SvgProjectPlotData>;

const ACCEPTED_LAYOUTS = '.dwg,.dxf,.json,.geojson,.glb,.gltf,.pdf,.svg';
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_INLINE_BYTES = 1.2 * 1024 * 1024;

type LayoutForm = {
  projectSlug: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  rera: string;
  notes: string;
  googleMapsUrl: string;
  status: 'published' | 'draft';
  previewUrl?: string;
};

const formatBytes = (bytes: number) => {
  if (!bytes) return 'Published asset';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const defaultFormFor = (project: AdminProject | undefined, meta?: LayoutMeta): LayoutForm => ({
  projectSlug: project?.slug ?? '',
  fileName: meta?.fileName ?? (project?.cadPreview ? project.cadPreview.asset.split('/').pop() ?? '' : ''),
  fileSize: meta?.fileSize ?? 0,
  fileType: meta?.fileType ?? (project?.cadPreview ? 'SVG layout' : ''),
  rera: meta?.rera ?? '',
  notes: meta?.notes ?? project?.summary ?? '',
  googleMapsUrl: meta?.googleMapsUrl ?? project?.mapUrl ?? '',
  status: meta?.status ?? (project?.cadPreview ? 'published' : 'draft'),
  previewUrl: meta?.previewUrl,
});

export default function MapStudioPage() {
  const projects = useMemo(() => getProjects(), []);
  const [metaBySlug, setMetaBySlug] = useState<Record<string, LayoutMeta>>(() => loadLayoutMeta());
  const firstProject = projects[0];
  const [form, setForm] = useState<LayoutForm>(() =>
    defaultFormFor(firstProject, firstProject ? getLayoutMeta(firstProject.slug) : undefined),
  );
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedProject = projects.find((project) => project.slug === form.projectSlug);
  const publishedCount = projects.filter((project) => {
    const meta = metaBySlug[project.slug];
    return (meta?.status ?? (project.cadPreview ? 'published' : 'draft')) === 'published';
  }).length;
  const draftCount = projects.length - publishedCount;
  const totalPlots = projects.reduce((sum, project) => sum + project.plotCount, 0);

  const selectProject = (slug: string) => {
    const project = projects.find((item) => item.slug === slug);
    setForm(defaultFormFor(project, metaBySlug[slug] ?? getLayoutMeta(slug)));
  };

  const chooseFile = (file: File | undefined) => {
    if (!file) return;
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!/(dwg|dxf|json|geojson|glb|gltf|pdf|svg)/.test(extension)) {
      notify('Choose a DWG, DXF, GeoJSON, GLB, PDF, or SVG layout file.', 'error');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      notify('Layout files must be 50 MB or smaller.', 'error');
      return;
    }
    setForm((previous) => ({
      ...previous,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type || extension.toUpperCase(),
      status: 'draft',
      previewUrl: undefined,
    }));
    if ((extension === 'svg' || file.type.startsWith('image/')) && file.size <= MAX_INLINE_BYTES) {
      const reader = new FileReader();
      reader.onload = () => {
        setForm((previous) => ({ ...previous, previewUrl: String(reader.result || '') }));
      };
      reader.readAsDataURL(file);
    }
    notify(`${file.name} ready to attach.`);
  };

  const onFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    chooseFile(event.target.files?.[0]);
    event.target.value = '';
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    chooseFile(event.dataTransfer.files?.[0]);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.fileName.trim()) {
      notify('Attach or name the layout file before saving.', 'error');
      return;
    }
    const record = saveLayoutMeta({
      projectSlug: form.projectSlug,
      fileName: form.fileName.trim(),
      fileSize: form.fileSize,
      fileType: form.fileType,
      rera: form.rera.trim(),
      notes: form.notes.trim(),
      googleMapsUrl: form.googleMapsUrl.trim(),
      status: form.status,
      previewUrl: form.previewUrl,
    });
    setMetaBySlug((previous) => ({ ...previous, [record.projectSlug]: record }));
    notify(
      record.status === 'published'
        ? `Layout record published for ${selectedProject?.name ?? 'project'}.`
        : `Layout draft saved for ${selectedProject?.name ?? 'project'}.`,
    );
  };

  const previewUrl = form.previewUrl || (selectedProject?.cadPreview ? `${import.meta.env.BASE_URL}${selectedProject.cadPreview.asset}` : '');

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <div>
            <h1 className="a-page-title">Map &amp; Layout Studio</h1>
            <p className="a-page-subtitle">Keep the CAD source, title notes, and published layout status in one place.</p>
          </div>
        </div>
        <div className="a-topbar-right">
          <Link className="a-btn a-btn-sm" to="/admin/inventory"><Layers3 size={14} /> Open inventory</Link>
          {selectedProject && (
            <Link className="a-btn a-btn-primary a-btn-sm" to={`/viewer/${selectedProject.slug}`}>
              Open live map <ArrowUpRight size={14} />
            </Link>
          )}
        </div>
      </header>

      <div className="a-content">
        <section className="a-stats">
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Projects</span>
              <div className="a-stat-icon lime"><Map size={18} /></div>
            </div>
            <div className="a-stat-value">{projects.length}</div>
            <div className="a-stat-meta">Layouts in the workspace</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Published</span>
              <div className="a-stat-icon green"><CheckCircle2 size={18} /></div>
            </div>
            <div className="a-stat-value">{publishedCount}</div>
            <div className="a-stat-meta">Maps currently live</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Draft layouts</span>
              <div className="a-stat-icon amber"><FileUp size={18} /></div>
            </div>
            <div className="a-stat-value">{draftCount}</div>
            <div className="a-stat-meta">Awaiting final import</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Plots mapped</span>
              <div className="a-stat-icon blue"><Layers3 size={18} /></div>
            </div>
            <div className="a-stat-value">{totalPlots}</div>
            <div className="a-stat-meta">Across every layout</div>
          </div>
        </section>

        <section className="a-panel">
          <div className="a-panel-head">
            <div>
              <h2 className="a-panel-title">Rotate &amp; Align Layout — Live Demo Map</h2>
              <p className="a-panel-sub">
                Super Admin only. Rotate the whole layout with the slider, drag the 4 corner markers onto the
                real compound corners on satellite, nudge for pixel-perfect fit — every road and plot updates
                live. Press <strong>Save Alignment</strong> to publish the exact [lng, lat] GeoJSON to all views.
              </p>
            </div>
          </div>
          <div className="a-panel-body">
            {selectedProject ? (
              <GeoCalibrationMap
                key={selectedProject.slug}
                projectSlug={selectedProject.slug}
                projectName={selectedProject.name}
                center={selectedProject.center}
                cadPreview={selectedProject.cadPreview}
                svgPlotData={allPlotData[selectedProject.slug]}
                onSaved={(message) => notify(message)}
              />
            ) : (
              <p className="a-panel-sub">Select a project above to calibrate its layout.</p>
            )}
          </div>
        </section>

        <div className="a-split">
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Layout record</h2>
                <p className="a-panel-sub">Attach the latest drawing and mark whether it is live.</p>
              </div>
            </div>
            <div className="a-panel-body">
              <form onSubmit={onSubmit}>
                <div className="a-form-grid a-form-grid-2">
                  <div className="a-field" style={{ marginTop: 0 }}>
                    <label htmlFor="layout-project">Project</label>
                    <select
                      id="layout-project"
                      className="a-control"
                      value={form.projectSlug}
                      onChange={(event) => selectProject(event.target.value)}
                    >
                      {projects.map((project) => (
                        <option value={project.slug} key={project.slug}>{project.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="a-field" style={{ marginTop: 0 }}>
                    <label htmlFor="layout-status">Publishing status</label>
                    <select
                      id="layout-status"
                      className="a-control"
                      value={form.status}
                      onChange={(event) => setForm((previous) => ({ ...previous, status: event.target.value as LayoutForm['status'] }))}
                    >
                      <option value="published">Published — live map</option>
                      <option value="draft">Draft — internal only</option>
                    </select>
                  </div>
                </div>

                <div
                  className={`a-dropzone${dragging ? ' is-dragging' : ''}`}
                  onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  onClick={() => inputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click(); }}
                >
                  <input ref={inputRef} type="file" accept={ACCEPTED_LAYOUTS} onChange={onFileInput} hidden />
                  <div className="a-dropzone-icon"><UploadCloud size={22} /></div>
                  <strong>Drop a layout file or click to browse</strong>
                  <span>DWG, DXF, GeoJSON, GLB, PDF, or SVG · up to 50 MB</span>
                  {form.fileName && (
                    <div className="a-file-pill">
                      <CheckCircle2 size={13} />
                      <span>{form.fileName}</span>
                      <small>{formatBytes(form.fileSize)}</small>
                    </div>
                  )}
                </div>

                <div className="a-form-grid a-form-grid-2">
                  <div className="a-field">
                    <label htmlFor="layout-rera">RERA / title notes</label>
                    <input
                      id="layout-rera"
                      className="a-control"
                      value={form.rera}
                      onChange={(event) => setForm((previous) => ({ ...previous, rera: event.target.value }))}
                      placeholder="e.g. RERA clear title · 7/12 verified"
                    />
                  </div>
                  <div className="a-field">
                    <label htmlFor="layout-file">Source file name</label>
                    <input
                      id="layout-file"
                      className="a-control"
                      value={form.fileName}
                      onChange={(event) => setForm((previous) => ({ ...previous, fileName: event.target.value }))}
                      placeholder="Master_AutoCAD_Layout.dwg"
                    />
                  </div>
                </div>

                <div className="a-field">
                  <label htmlFor="layout-notes">Layout notes</label>
                  <textarea
                    id="layout-notes"
                    className="a-control a-textarea"
                    value={form.notes}
                    onChange={(event) => setForm((previous) => ({ ...previous, notes: event.target.value }))}
                    placeholder="Road widths, phases, zoning notes, and anything the sales team should know about this layout."
                    rows={4}
                  />
                </div>

                <div className="a-field">
                  <label htmlFor="layout-gmaps">Google Maps location link</label>
                  <input
                    id="layout-gmaps"
                    className="a-control"
                    value={form.googleMapsUrl}
                    onChange={(event) => setForm((previous) => ({ ...previous, googleMapsUrl: event.target.value }))}
                    placeholder="Paste Google Maps share link — visitors tap “Google Maps” on the client map to route here"
                  />
                  <p className="a-panel-sub" style={{ marginTop: 6 }}>Visitors on the public map get a Google Maps button that opens directions to this exact pin.</p>
                </div>

                <div className="a-form-actions">
                  <button type="submit" className="a-btn a-btn-primary"><UploadCloud size={15} /> Save layout record</button>
                  {selectedProject && (
                    <Link className="a-btn" to={`/admin/projects/${selectedProject.slug}`}>Manage plot inventory</Link>
                  )}
                </div>
              </form>
            </div>
          </section>

          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Preview</h2>
                <p className="a-panel-sub">{selectedProject?.name ?? 'Select a project'}</p>
              </div>
            </div>
            <div className="a-panel-body">
              <div className="a-layout-preview">
                {previewUrl ? (
                  <img src={previewUrl} alt={`${selectedProject?.name ?? 'Project'} layout preview`} />
                ) : (
                  <div className="a-layout-preview-empty"><Map size={30} /><span>No preview available</span></div>
                )}
              </div>
              {selectedProject && (
                <div className="a-summary-list" style={{ marginTop: 18 }}>
                  <div className="a-summary-row">
                    <span className="a-summary-label"><MapPin size={14} /> Location</span>
                    <span className="a-summary-value a-summary-value-sm">{selectedProject.location}</span>
                  </div>
                  <div className="a-summary-row">
                    <span className="a-summary-label">Plots</span>
                    <span className="a-summary-value">{selectedProject.plotCount}</span>
                  </div>
                  <div className="a-summary-row">
                    <span className="a-summary-label">Layout scale</span>
                    <span className="a-summary-value a-summary-value-sm">
                      {selectedProject.cadPreview
                        ? `${selectedProject.cadPreview.widthMeters} × ${selectedProject.cadPreview.heightMeters} m`
                        : 'Not recorded'}
                    </span>
                  </div>
                  <div className="a-summary-row">
                    <span className="a-summary-label">Last update</span>
                    <span className="a-summary-value a-summary-value-sm">
                      {metaBySlug[selectedProject.slug]
                        ? new Date(metaBySlug[selectedProject.slug].updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                        : 'Published asset'}
                    </span>
                  </div>
                </div>
              )}
              <div className="a-callout" style={{ marginTop: 16 }}>
                SVG and image layouts up to 1.2 MB are saved with the record for instant preview. Larger CAD files keep
                their file name and metadata here; plot geometry imports are handled by the Wixfox team so the live map
                is never replaced with an unverified drawing.
              </div>
            </div>
          </section>
        </div>

        <section className="a-panel">
          <div className="a-panel-head">
            <div>
              <h2 className="a-panel-title">Project layouts</h2>
              <p className="a-panel-sub">Open a project, review its layout, or jump straight to inventory.</p>
            </div>
          </div>
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Location</th>
                  <th>Plots</th>
                  <th>Layout source</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => {
                  const meta = metaBySlug[project.slug];
                  const status = meta?.status ?? (project.cadPreview ? 'published' : 'draft');
                  return (
                    <tr key={project.slug}>
                      <td>
                        <button className="a-link-button" onClick={() => selectProject(project.slug)}>{project.name}</button>
                        <div className="a-row-sub">{project.category}</div>
                      </td>
                      <td className="a-muted">{project.location}</td>
                      <td>{project.plotCount}</td>
                      <td className="a-muted">{meta?.fileName ?? project.cadPreview?.asset.split('/').pop() ?? 'Not attached'}</td>
                      <td>
                        <span className={`a-status ${status === 'published' ? 'available' : 'hold'}`}>
                          <span className="dot" />{status === 'published' ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td>
                        <div className="a-row-actions">
                          <Link className="a-arrow-link" to={`/admin/projects/${project.slug}`}>Inventory</Link>
                          <a className="a-icon-link" href={`${import.meta.env.BASE_URL}viewer/${project.slug}`} target="_blank" rel="noreferrer" title="Open viewer">
                            <ArrowUpRight size={15} />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
