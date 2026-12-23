// Land area unit conversions + plot dimension formatting.
// Canonical storage is always square feet. 1 katha = 720 sq ft (standard
// Bengal/Assam/Uttar Pradesh katha); 1 bigha (UP) = 27,225 sq ft (20 katha).
// Regional variants exist — these are the most commonly used definitions.

export type AreaUnitKey = 'sqft' | 'sqyd' | 'sqm' | 'acre' | 'hectare' | 'katha' | 'bigha';

export interface AreaUnit {
  key: AreaUnitKey;
  label: string;
  short: string;
  /** Square feet per one unit. */
  sqftPerUnit: number;
  decimals: number;
}

export const AREA_UNITS: AreaUnit[] = [
  { key: 'sqft', label: 'Sq. Ft', short: 'sq ft', sqftPerUnit: 1, decimals: 0 },
  { key: 'sqyd', label: 'Sq. Yd', short: 'sq yd', sqftPerUnit: 9, decimals: 0 },
  { key: 'sqm', label: 'Sq. Mtr', short: 'm²', sqftPerUnit: 10.7639104167, decimals: 1 },
  { key: 'acre', label: 'Acre', short: 'acre', sqftPerUnit: 43560, decimals: 3 },
  { key: 'hectare', label: 'Hectare', short: 'ha', sqftPerUnit: 107639.104167, decimals: 3 },
  { key: 'katha', label: 'Katha', short: 'katha', sqftPerUnit: 720, decimals: 2 },
  { key: 'bigha', label: 'Bigha', short: 'bigha', sqftPerUnit: 27225, decimals: 2 },
];

const unitByKey = (key: AreaUnitKey): AreaUnit => AREA_UNITS.find((u) => u.key === key) ?? AREA_UNITS[0]!;

export function convertArea(sqft: number, to: AreaUnitKey): number {
  if (!Number.isFinite(sqft) || sqft <= 0) return 0;
  return sqft / unitByKey(to).sqftPerUnit;
}

export function formatAreaInUnit(sqft: number, to: AreaUnitKey): string {
  const unit = unitByKey(to);
  const value = convertArea(sqft, to);
  const formatted =
    value >= 1000
      ? Math.round(value).toLocaleString('en-IN')
      : value >= 100
        ? Math.round(value).toLocaleString('en-IN')
        : value.toFixed(unit.decimals).replace(/\.?0+$/, '');
  return `${formatted} ${unit.short}`;
}

/** Convert a user-entered value in `from` units back to canonical sq ft. */
export function areaToSqft(value: number, from: AreaUnitKey): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * unitByKey(from).sqftPerUnit);
}

/** Format one edge length (metres) in the chosen dimension unit (m / ft / yd). */
export function formatLengthMeters(meters: number, unit: 'm' | 'ft' | 'yd'): string {
  if (!Number.isFinite(meters) || meters <= 0) return '—';
  if (unit === 'ft') return `${(meters * 3.28084).toFixed(1)} ft`;
  if (unit === 'yd') return `${(meters * 1.09361).toFixed(1)} yd`;
  return `${meters.toFixed(1)} m`;
}

export interface PlotDimensions {
  lengthM: number;
  widthM: number;
  areaSqFt: number;
  summary: string;
}

const fmtTrimNum = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(r).replace(/0$/, '');
};

/** Compact map-label segment, e.g. "12.5m×9m · 1,208 sq ft" (parts omitted when unknown). */
export function fmtDimsLabel(lengthM: number, breadthM: number, areaSqFt: number, areaUnit: AreaUnitKey): string {
  const parts: string[] = [];
  const lenTxt = Number.isFinite(lengthM) && lengthM > 0 ? `${fmtTrimNum(lengthM)}m` : '';
  const brTxt = Number.isFinite(breadthM) && breadthM > 0 ? `${fmtTrimNum(breadthM)}m` : '';
  if (lenTxt && brTxt) parts.push(`${lenTxt}×${brTxt}`);
  else if (lenTxt) parts.push(lenTxt);
  else if (brTxt) parts.push(brTxt);
  if (Number.isFinite(areaSqFt) && areaSqFt > 0) parts.push(formatAreaInUnit(areaSqFt, areaUnit));
  return parts.join(' · ');
}

/** Longest/shortest edge pair from a plot's normalized ring (meters via GIS bounds is handled by caller passing edge lengths). */
export function summarizeDimensions(edgeLengthsM: number[], areaSqFt: number): PlotDimensions {
  const valid = edgeLengthsM.filter((n) => Number.isFinite(n) && n > 1);
  const sorted = [...valid].sort((a, b) => b - a);
  const lengthM = sorted[0] ?? 0;
  const widthM = sorted.find((n) => Math.abs(n - lengthM) > 0.3) ?? sorted[1] ?? 0;
  const summary =
    lengthM > 0 && widthM > 0
      ? `${widthM.toFixed(1)} × ${lengthM.toFixed(1)} m`
      : lengthM > 0
        ? `${lengthM.toFixed(1)} m`
        : '—';
  return { lengthM, widthM, areaSqFt, summary };
}
