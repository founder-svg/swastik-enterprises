// Embeds the standalone Regal Farms map (served from /regal-map/ on the main
// website) inside the admin workspace. The URL is same-origin when the admin
// app is served from the main site, otherwise it points at the main site.
const MAIN_SITE_HOSTS = ['www.swastiklands.online', 'localhost', '127.0.0.1'];

function resolveRegalMapUrl(): string {
  if (typeof window === 'undefined') return '/regal-map/';
  const host = window.location.hostname;
  return MAIN_SITE_HOSTS.includes(host) ? '/regal-map/' : 'https://www.swastiklands.online/regal-map/';
}

export default function RegalMapEmbedPage() {
  const regalMapUrl = resolveRegalMapUrl();
  return (
    <div style={{ padding: '8px 0', height: 'calc(100dvh - 64px)' }}>
      <iframe
        src={regalMapUrl}
        title="Regal Farms 3D Plot Map"
        style={{ width: '100%', height: '100%', border: 0, display: 'block', background: '#0b0f14' }}
      />
    </div>
  );
}
