// Regenerates public/cad-previews/regal-commercial.svg from src/lib/plotData.json
// so the masterplan overlay and homepage tile always match the interactive plots.
// Run: node scripts/generate-regal-masterplan.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(readFileSync(join(root, 'src/lib/plotData.json'), 'utf8'));
const project = data['regal-commercial-plot'];
if (!project) throw new Error('regal-commercial-plot missing from plotData.json');

const { w, h } = project.viewBox;
// Keep in sync with STATUS_COLORS in src/components/viewer3d/plotGeometry.ts
const STATUS_FILL = { Available: '#22c55e', Hold: '#f59e0b', Reserved: '#3b82f6', Sold: '#ef4444' };

const fmt = (n) => Math.round(n * 10) / 10;
const polygons = project.plots
  .map((plot) => {
    const points = plot.points.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ');
    const [cx, cy] = plot.center;
    const wide = plot.bbox.width >= 40;
    return [
      `  <polygon points="${points}" fill="${STATUS_FILL[plot.status] ?? '#e7d5a8'}" fill-opacity="0.5" stroke="#ffffff" stroke-opacity="0.92" stroke-width="0.55"/>`,
      `  <text x="${fmt(cx)}" y="${fmt(cy)}" fill="#ffffff" font-family="sans-serif" font-size="${wide ? 5 : 4.1}" font-weight="700" text-anchor="middle" dominant-baseline="middle" stroke="#0f172a" stroke-width="0.9" paint-order="stroke">${plot.id}</text>`,
    ].join('\n');
  })
  .join('\n');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 9}" height="${h * 9}" viewBox="0 0 ${w} ${h}">
  <defs>
    <pattern id="open-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="5" stroke="#e2e8f0" stroke-opacity="0.16" stroke-width="0.7"/>
    </pattern>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" rx="2" fill="#0f172a" fill-opacity="0.18" stroke="#f8fafc" stroke-opacity="0.5" stroke-width="0.6"/>
  <!-- South-west quadrant reserved as common/open space (no saleable plots in approved layout) -->
  <rect x="4" y="75.2" width="110.5" height="56.8" fill="url(#open-hatch)" stroke="#e2e8f0" stroke-opacity="0.45" stroke-width="0.4" stroke-dasharray="3 2"/>
  <text x="59.2" y="103.6" fill="#e2e8f0" fill-opacity="0.7" font-family="sans-serif" font-size="3.6" font-weight="600" letter-spacing="0.7" text-anchor="middle" dominant-baseline="middle">COMMON / OPEN SPACE</text>
  <!-- 12 m internal road -->
  <rect x="4" y="63.2" width="212" height="12" fill="#334155" fill-opacity="0.9" stroke="#94a3b8" stroke-opacity="0.45" stroke-width="0.3"/>
  <line x1="6" y1="69.2" x2="214" y2="69.2" stroke="#cbd5e1" stroke-opacity="0.5" stroke-width="0.3" stroke-dasharray="2.4 2.4"/>
  <text x="62" y="69.2" fill="#e2e8f0" fill-opacity="0.9" font-family="sans-serif" font-size="2.6" font-weight="600" letter-spacing="0.4" text-anchor="middle" dominant-baseline="middle">12.00 MT INTERNAL ROAD</text>
  <!-- Common plot between RC-005 and RC-006 -->
  <rect x="115.6" y="10.6" width="13.1" height="52.5" fill="#15803d" fill-opacity="0.78" stroke="#86efac" stroke-width="0.5"/>
  <text x="122.15" y="36.85" fill="#ffffff" font-family="sans-serif" font-size="3" font-weight="700" text-anchor="middle" dominant-baseline="middle" transform="rotate(-90 122.15 36.85)">COMMON PLOT</text>
  <!-- Green edge strip along east boundary -->
  <rect x="212.3" y="5" width="5" height="50" fill="#15803d" fill-opacity="0.5"/>
${polygons}
</svg>
`;

const out = join(root, 'public/cad-previews/regal-commercial.svg');
writeFileSync(out, svg);
console.log(`Wrote ${out} (${project.plots.length} plots)`);
