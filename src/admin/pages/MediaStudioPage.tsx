import { ChangeEvent, FormEvent, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FileImage,
  Film,
  Image as ImageIcon,
  LayoutTemplate,
  Plus,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { getProjects } from '../store';
import {
  addMedia,
  deleteMedia,
  loadMedia,
  MEDIA_TYPE_LABELS,
  projectDisplayName,
} from '../workspace';
import type { MediaItem, MediaType } from '../workspace';
import { notify } from '../ui';

const MAX_INLINE_BYTES = 1.2 * 1024 * 1024;

const resolveAsset = (url: string) => {
  if (!url) return '';
  if (/^(https?:|data:|blob:|\/)/i.test(url)) return url;
  return `${import.meta.env.BASE_URL}${url}`;
};

const isImage = (item: Pick<MediaItem, 'url' | 'mediaType'>) =>
  item.mediaType === 'layout' || item.url.startsWith('data:image') || /\.(png|jpe?g|webp|gif|avif|svg)(\?|#|$)/i.test(item.url);

const typeIcon = (type: MediaType) => {
  if (type === 'video') return Film;
  if (type === 'layout') return LayoutTemplate;
  return ImageIcon;
};

const emptyForm = {
  title: '',
  mediaType: 'photo' as MediaType,
  projectSlug: '',
  url: '',
  description: '',
};

export default function MediaStudioPage() {
  const projects = useMemo(() => getProjects(), []);
  const [items, setItems] = useState<MediaItem[]>(loadMedia);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MediaType>('all');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...emptyForm, projectSlug: projects[0]?.slug ?? '' });
  const fileRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => {
    const next: Record<string, number> = { all: items.length, photo: 0, video: 0, layout: 0 };
    for (const item of items) next[item.mediaType] += 1;
    return next;
  }, [items]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'all' && item.mediaType !== typeFilter) return false;
      if (
        term &&
        ![item.title, item.description, projectDisplayName(item.projectSlug)]
          .join(' ')
          .toLowerCase()
          .includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [items, query, typeFilter]);

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const type: MediaType = file.type.startsWith('video/')
      ? 'video'
      : /\.(svg|dwg|dxf|pdf)$/i.test(file.name)
        ? 'layout'
        : 'photo';
    const next = {
      ...form,
      mediaType: type,
      title: form.title || file.name.replace(/\.[^.]+$/, ''),
    };
    if (file.size > MAX_INLINE_BYTES) {
      next.url = '';
      notify('Large file — paste a hosted URL below to publish it.', 'error');
      setForm(next);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm({ ...next, url: String(reader.result || '') });
      notify(`${file.name} attached.`);
    };
    reader.readAsDataURL(file);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.title.trim() || !form.url.trim()) {
      notify('Add a title and an asset URL or upload.', 'error');
      return;
    }
    const item = addMedia({
      title: form.title.trim(),
      mediaType: form.mediaType,
      projectSlug: form.projectSlug,
      url: form.url.trim(),
      description: form.description.trim(),
    });
    setItems((previous) => [item, ...previous]);
    setTypeFilter('all');
    setForm({ ...emptyForm, projectSlug: form.projectSlug });
    setShowForm(false);
    notify(`"${item.title}" published to the media studio.`);
  };

  const onDelete = (item: MediaItem) => {
    if (!window.confirm(`Remove "${item.title}" from the media studio?`)) return;
    deleteMedia(item.id);
    setItems((previous) => previous.filter((entry) => entry.id !== item.id));
    notify('Media item removed.');
  };

  return (
    <>
      <header className="a-topbar">
        <div className="a-topbar-left">
          <div>
            <h1 className="a-page-title">Photos &amp; Video Studio</h1>
            <p className="a-page-subtitle">Curate the site photography, drone footage, and layouts buyers see first.</p>
          </div>
        </div>
        <div className="a-topbar-right">
          <div className="a-search">
            <Search size={16} />
            <input placeholder="Search media..." value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <button className="a-btn a-btn-primary" onClick={() => setShowForm((open) => !open)}>
            <Plus size={15} /> {showForm ? 'Close form' : 'Add media'}
          </button>
        </div>
      </header>

      <div className="a-content">
        <section className="a-stats">
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Total assets</span>
              <div className="a-stat-icon blue"><FileImage size={18} /></div>
            </div>
            <div className="a-stat-value">{counts.all}</div>
            <div className="a-stat-meta">In the content library</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Site photos</span>
              <div className="a-stat-icon green"><Camera size={18} /></div>
            </div>
            <div className="a-stat-value">{counts.photo}</div>
            <div className="a-stat-meta">Ready for listings</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Videos</span>
              <div className="a-stat-icon amber"><Film size={18} /></div>
            </div>
            <div className="a-stat-value">{counts.video}</div>
            <div className="a-stat-meta">Drone &amp; walkthroughs</div>
          </div>
          <div className="a-stat">
            <div className="a-stat-top">
              <span className="a-stat-label">Layouts</span>
              <div className="a-stat-icon lime"><LayoutTemplate size={18} /></div>
            </div>
            <div className="a-stat-value">{counts.layout}</div>
            <div className="a-stat-meta">Blueprints &amp; master plans</div>
          </div>
        </section>

        {showForm && (
          <section className="a-panel">
            <div className="a-panel-head">
              <div>
                <h2 className="a-panel-title">Publish a media asset</h2>
                <p className="a-panel-sub">Upload a small file or paste a hosted image / video URL.</p>
              </div>
            </div>
            <div className="a-panel-body">
              <form onSubmit={onSubmit}>
                <div className="a-form-grid a-form-grid-3">
                  <div className="a-field" style={{ marginTop: 0 }}>
                    <label htmlFor="media-title">Title</label>
                    <input
                      id="media-title"
                      className="a-control"
                      value={form.title}
                      onChange={(event) => setForm((previous) => ({ ...previous, title: event.target.value }))}
                      placeholder="Site aerial — phase 2"
                    />
                  </div>
                  <div className="a-field" style={{ marginTop: 0 }}>
                    <label htmlFor="media-type">Media type</label>
                    <select
                      id="media-type"
                      className="a-control"
                      value={form.mediaType}
                      onChange={(event) => setForm((previous) => ({ ...previous, mediaType: event.target.value as MediaType }))}
                    >
                      {(['photo', 'video', 'layout'] as MediaType[]).map((type) => (
                        <option value={type} key={type}>{MEDIA_TYPE_LABELS[type]}</option>
                      ))}
                    </select>
                  </div>
                  <div className="a-field" style={{ marginTop: 0 }}>
                    <label htmlFor="media-project">Project</label>
                    <select
                      id="media-project"
                      className="a-control"
                      value={form.projectSlug}
                      onChange={(event) => setForm((previous) => ({ ...previous, projectSlug: event.target.value }))}
                    >
                      {projects.map((project) => (
                        <option value={project.slug} key={project.slug}>{project.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="a-form-grid a-form-grid-2">
                  <div className="a-field">
                    <label htmlFor="media-url">Asset URL</label>
                    <input
                      id="media-url"
                      className="a-control"
                      value={form.url.startsWith('data:') ? '' : form.url}
                      onChange={(event) => setForm((previous) => ({ ...previous, url: event.target.value }))}
                      placeholder={form.url.startsWith('data:') ? 'Uploaded file attached — or paste a URL' : 'https://... or cad-previews/riva-farms.svg'}
                    />
                  </div>
                  <div className="a-field">
                    <label>Upload a small file</label>
                    <button type="button" className="a-upload-btn" onClick={() => fileRef.current?.click()}>
                      <UploadCloud size={16} /> Choose file
                      <span>Images / layouts up to 1.2 MB</span>
                    </button>
                    <input ref={fileRef} type="file" accept="image/*,.svg" onChange={onFile} hidden />
                  </div>
                </div>

                <div className="a-field">
                  <label htmlFor="media-description">Description</label>
                  <textarea
                    id="media-description"
                    className="a-control a-textarea"
                    rows={3}
                    value={form.description}
                    onChange={(event) => setForm((previous) => ({ ...previous, description: event.target.value }))}
                    placeholder="What does this asset show, and where will it be used?"
                  />
                </div>

                <div className="a-form-actions">
                  <button type="submit" className="a-btn a-btn-primary"><Check size={15} /> Publish asset</button>
                  <button type="button" className="a-btn" onClick={() => setShowForm(false)}>Cancel</button>
                </div>
              </form>
            </div>
          </section>
        )}

        <section className="a-panel">
          <div className="a-panel-head">
            <div>
              <h2 className="a-panel-title">Content library</h2>
              <p className="a-panel-sub">{filtered.length} of {items.length} assets shown.</p>
            </div>
            <div className="a-filters">
              {(['all', 'photo', 'video', 'layout'] as const).map((type) => (
                <button
                  key={type}
                  className={`a-filter-tab${typeFilter === type ? ' active' : ''}`}
                  onClick={() => setTypeFilter(type)}
                >
                  {type === 'all' ? 'All' : MEDIA_TYPE_LABELS[type].split(' ')[0]}
                  <span className="count">{counts[type] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="a-empty">No media assets match the current filters.</div>
          ) : (
            <div className="a-media-grid">
              {filtered.map((item) => {
                const Icon = typeIcon(item.mediaType);
                return (
                  <article className="a-media-card" key={item.id}>
                    <div className="a-media-preview">
                      {isImage(item) && item.url ? (
                        <img src={resolveAsset(item.url)} alt={item.title} loading="lazy" />
                      ) : item.mediaType === 'video' && /^https?:/i.test(item.url) ? (
                        <video src={item.url} controls preload="metadata" />
                      ) : (
                        <div className="a-media-placeholder"><Icon size={30} /><span>{MEDIA_TYPE_LABELS[item.mediaType]}</span></div>
                      )}
                      <span className="a-media-type"><Icon size={12} /> {MEDIA_TYPE_LABELS[item.mediaType]}</span>
                    </div>
                    <div className="a-media-body">
                      <div>
                        <h3 className="a-media-title">{item.title}</h3>
                        <div className="a-media-project">{projectDisplayName(item.projectSlug)}</div>
                      </div>
                      <p className="a-media-desc">{item.description || 'No description added.'}</p>
                      <div className="a-media-foot">
                        <span>{new Date(item.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                        <div className="a-row-actions">
                          {item.url && (
                            <a className="a-icon-link" href={resolveAsset(item.url)} target="_blank" rel="noreferrer" title="Open asset">
                              <FileImage size={15} />
                            </a>
                          )}
                          <button className="a-icon-link danger" onClick={() => onDelete(item)} title="Remove asset">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
