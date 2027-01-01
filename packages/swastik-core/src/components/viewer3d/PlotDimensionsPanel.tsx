import { useEffect, useMemo, useState } from 'react';
import { AREA_UNITS, formatAreaInUnit, summarizeDimensions, type AreaUnitKey } from '../../lib/areaUnits';
import type { NormalizedPlot } from './plotGeometry';
import './viewer3d.css';

type Props = {
  plot: NormalizedPlot;
  defaultUnit?: AreaUnitKey;
  dimensionOverrides?: Record<string, import('../../lib/geoCalibration').PlotDimensions>;
};

/**
 * Plot dimensions panel (customer viewer): area in any unit
 * (Sq.Ft / Sq.Yd / Sq.M / Acre / Hectare / Katha / Bigha) + length × width.
 */
export default function PlotDimensionsPanel({ plot, defaultUnit = 'sqyd', dimensionOverrides }: Props) {
  const [unit, setUnit] = useState<AreaUnitKey>(defaultUnit);
  const [lenUnit, setLenUnit] = useState<'m' | 'ft' | 'yd'>('m');

  useEffect(() => {
    setUnit(defaultUnit);
  }, [defaultUnit]);

  const dims = useMemo(() => {
    const derived = summarizeDimensions(plot.edges.map((e) => e.lengthMeters), plot.areaSqFt);
    const override = dimensionOverrides?.[plot.id];
    if (!override) {
      if (plot.edges.length === 4) {
        const [e0, e1, e2, e3] = plot.edges.map((e) => e.lengthMeters);
        const pairA = [e0, e2];
        const pairB = [e1, e3];
        const avgA = (e0 + e2) / 2;
        const avgB = (e1 + e3) / 2;
        const [lenPair, widPair] = avgA >= avgB ? [pairA, pairB] : [pairB, pairA];
        return {
          lengthM: lenPair[0],
          length2M: Math.abs(lenPair[1] - lenPair[0]) > 0.01 ? lenPair[1] : lenPair[0],
          breadthM: widPair[0],
          breadth2M: Math.abs(widPair[1] - widPair[0]) > 0.01 ? widPair[1] : widPair[0],
          widthM: widPair[0],
          areaSqFt: plot.areaSqFt,
          summary: derived.summary,
        };
      }
      return derived;
    }
    return {
      lengthM: override.lengthM > 0 ? override.lengthM : derived.lengthM,
      length2M: override.length2M && override.length2M > 0 ? override.length2M : undefined,
      breadthM: override.breadthM > 0 ? override.breadthM : derived.widthM,
      breadth2M: override.breadth2M && override.breadth2M > 0 ? override.breadth2M : undefined,
      widthM: override.breadthM > 0 ? override.breadthM : derived.widthM,
      areaSqFt: override.areaSqFt > 0 ? override.areaSqFt : derived.areaSqFt,
      summary:
        override.lengthM > 0 && override.breadthM > 0
          ? `${override.breadthM.toFixed(1)} × ${override.lengthM.toFixed(1)} m`
          : derived.summary,
    };
  }, [plot, dimensionOverrides]);

  const extraMeasurements = (dimensionOverrides?.[plot.id]?.extraMeasurements ?? []).filter((m) => m && (m.label || m.value > 0));

  const fmtLen = (m: number) =>
    !Number.isFinite(m) || m <= 0
      ? '—'
      : lenUnit === 'ft'
        ? `${(m * 3.28084).toFixed(2)} ft`
        : lenUnit === 'yd'
          ? `${(m * 1.09361).toFixed(2)} yd`
          : `${m.toFixed(2)} m`;

  return (
    <div className="plot-dims" aria-label={`Dimensions of plot ${plot.id}`}>
      <div className="plot-dims-head">
        <strong>Plot Dimensions</strong>
        <div className="plot-dims-selects">
          <label>
            Area unit
            <select value={unit} onChange={(e) => setUnit(e.target.value as AreaUnitKey)} aria-label="Area unit">
              {AREA_UNITS.map((u) => (
                <option key={u.key} value={u.key}>{u.label}</option>
              ))}
            </select>
          </label>
          <label>
            Length unit
            <select value={lenUnit} onChange={(e) => setLenUnit(e.target.value as 'm' | 'ft' | 'yd')} aria-label="Length unit">
              <option value="m">Metres</option>
              <option value="ft">Feet</option>
              <option value="yd">Yards</option>
            </select>
          </label>
        </div>
      </div>

      <div className="plot-dims-grid">
        <div className="plot-dims-cell is-primary">
          <span>Area</span>
          <strong>{formatAreaInUnit(dims.areaSqFt, unit)}</strong>
          <small>
            {unit === 'sqyd'
              ? `= ${Math.round(dims.areaSqFt).toLocaleString('en-IN')} sq ft`
              : `= ${Math.round(dims.areaSqFt / 9).toLocaleString('en-IN')} sq yd`}
          </small>
        </div>
        {'length2M' in dims && dims.length2M ? (
          <>
            <div className="plot-dims-cell">
              <span>Length 1</span>
              <strong>{fmtLen(dims.lengthM)}</strong>
            </div>
            <div className="plot-dims-cell">
              <span>Length 2</span>
              <strong>{fmtLen(dims.length2M)}</strong>
            </div>
          </>
        ) : (
          <div className="plot-dims-cell">
            <span>Length</span>
            <strong>{fmtLen(dims.lengthM)}</strong>
          </div>
        )}
        {'breadth2M' in dims && dims.breadth2M ? (
          <>
            <div className="plot-dims-cell">
              <span>Width 1</span>
              <strong>{fmtLen(dims.widthM)}</strong>
            </div>
            <div className="plot-dims-cell">
              <span>Width 2</span>
              <strong>{fmtLen(dims.breadth2M)}</strong>
            </div>
          </>
        ) : (
          <div className="plot-dims-cell">
            <span>Width</span>
            <strong>{fmtLen(dims.widthM)}</strong>
          </div>
        )}
        <div className="plot-dims-cell">
          <span>Frontage</span>
          <strong>{plot.orientation}</strong>
        </div>
      </div>

      {extraMeasurements.length > 0 && (
        <div className="plot-dims-extra" aria-label="Additional measurements">
          <strong className="plot-dims-extra-title">Measurements</strong>
          <div className="plot-dims-extra-grid">
            {extraMeasurements.map((m) => (
              <div className="plot-dims-cell" key={m.id}>
                <span>{m.label || 'Measurement'}</span>
                <strong>{m.value ? m.value + ' ' + m.unit : '—'}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="plot-dims-conversions" aria-label="Area in all units">
        {AREA_UNITS.map((u) => (
          <span key={u.key} className={u.key === unit ? 'active' : ''}>
            {formatAreaInUnit(plot.areaSqFt, u.key)}
          </span>
        ))}
      </div>
    </div>
  );
}
