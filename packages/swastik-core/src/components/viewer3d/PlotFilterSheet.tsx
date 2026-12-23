import { useId, useRef } from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  AreaHistogramBin,
  AreaUnit,
  formatNumericArea,
  PlotStatus,
  STATUS_COLORS,
  STATUS_ORDER,
  unitSuffix,
  ZONE_PALETTE,
} from './plotGeometry';

type PlotFilterSheetProps = {
  totalCount: number;
  matchCount: number;
  unit: AreaUnit;
  onChangeUnit: (unit: AreaUnit) => void;
  minBound: number;
  maxBound: number;
  areaRange: [number, number];
  onChangeAreaRange: (range: [number, number]) => void;
  histogram: AreaHistogramBin[];
  selectedStatuses: PlotStatus[];
  onToggleStatus: (status: PlotStatus) => void;
  statusCounts: Record<PlotStatus, number>;
  availableZones: string[];
  selectedZones: string[];
  onToggleZone: (zone: string) => void;
  hasActiveFilters: boolean;
  onReset: () => void;
  onClose: () => void;
};

export default function PlotFilterSheet({
  totalCount,
  matchCount,
  unit,
  onChangeUnit,
  minBound,
  maxBound,
  areaRange,
  onChangeAreaRange,
  histogram,
  selectedStatuses,
  onToggleStatus,
  statusCounts,
  availableZones,
  selectedZones,
  onToggleZone,
  hasActiveFilters,
  onReset,
  onClose,
}: PlotFilterSheetProps) {
  const minInputId = useId();
  const maxInputId = useId();
  const minSliderId = useId();
  const maxSliderId = useId();
  const dragStartY = useRef<number | null>(null);

  const span = Math.max(maxBound - minBound, 1);
  const leftPercent = Math.max(0, Math.min(100, ((areaRange[0] - minBound) / span) * 100));
  const rightPercent = Math.max(0, Math.min(100, ((areaRange[1] - minBound) / span) * 100));

  const handleMinChange = (val: number) => {
    const clamped = Math.min(Math.max(val, minBound), areaRange[1]);
    onChangeAreaRange([clamped, areaRange[1]]);
  };

  const handleMaxChange = (val: number) => {
    const clamped = Math.max(Math.min(val, maxBound), areaRange[0]);
    onChangeAreaRange([areaRange[0], clamped]);
  };

  return (
    <aside
      className="glass-panel filter-sheet"
      role="dialog"
      aria-label="Filter plots"
      onTouchStart={(event) => {
        dragStartY.current = event.touches[0]?.clientY ?? null;
      }}
      onTouchEnd={(event) => {
        if (dragStartY.current === null) return;
        const endY = event.changedTouches[0]?.clientY ?? dragStartY.current;
        if (endY - dragStartY.current > 64) {
          onClose();
        }
        dragStartY.current = null;
      }}
    >
      <div className="sheet-grip" aria-hidden="true" />
      <div className="sheet-header">
        <div className="sheet-title">
          <SlidersHorizontal size={14} aria-hidden="true" />
          <strong>Filter plots</strong>
        </div>
        <div className="sheet-header-actions">
          <span className="match-pill" aria-live="polite">
            {matchCount} / {totalCount}
          </span>
          <button
            type="button"
            className="close-panel"
            onClick={onClose}
            aria-label="Close filter panel"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="filter-section">
        <div className="filter-section-head">
          <span>Area ({unitSuffix(unit)})</span>
          <div className="unit-switch" role="group" aria-label="Area unit">
            {(['sqft', 'sqyd', 'sqm'] as AreaUnit[]).map((candidate) => (
              <button
                key={candidate}
                type="button"
                className={unit === candidate ? 'active' : ''}
                aria-pressed={unit === candidate}
                onClick={() => onChangeUnit(candidate)}
              >
                {unitSuffix(candidate)}
              </button>
            ))}
          </div>
        </div>

        {histogram.length > 0 && maxBound > minBound ? (
          <>
            <div className="area-histogram" aria-hidden="true">
              {histogram.map((bin, idx) => {
                const inRange = bin.to >= areaRange[0] && bin.from <= areaRange[1];
                const heightPct = bin.count === 0 ? 6 : Math.max(14, Math.round(bin.ratio * 100));
                return (
                  <span
                    key={idx}
                    className={`hist-bar ${inRange ? 'in-range' : ''}`}
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>

            <div className="dual-slider">
              <div className="dual-slider-track">
                <div
                  className="dual-slider-fill"
                  style={{ left: `${leftPercent}%`, width: `${Math.max(0, rightPercent - leftPercent)}%` }}
                />
              </div>
              <label htmlFor={minSliderId} className="sr-only">
                Minimum plot area
              </label>
              <input
                id={minSliderId}
                type="range"
                min={minBound}
                max={maxBound}
                value={areaRange[0]}
                onChange={(e) => handleMinChange(Number(e.target.value))}
              />
              <label htmlFor={maxSliderId} className="sr-only">
                Maximum plot area
              </label>
              <input
                id={maxSliderId}
                type="range"
                min={minBound}
                max={maxBound}
                value={areaRange[1]}
                onChange={(e) => handleMaxChange(Number(e.target.value))}
              />
            </div>

            <div className="area-bounds-inputs">
              <div>
                <label htmlFor={minInputId}>Min</label>
                <input
                  id={minInputId}
                  type="number"
                  min={minBound}
                  max={areaRange[1]}
                  value={Math.round(areaRange[0])}
                  onChange={(e) => handleMinChange(Number(e.target.value) || minBound)}
                />
              </div>
              <span className="bounds-sep" aria-hidden="true">
                –
              </span>
              <div>
                <label htmlFor={maxInputId}>Max</label>
                <input
                  id={maxInputId}
                  type="number"
                  min={areaRange[0]}
                  max={maxBound}
                  value={Math.round(areaRange[1])}
                  onChange={(e) => handleMaxChange(Number(e.target.value) || maxBound)}
                />
              </div>
            </div>
          </>
        ) : (
          <p className="filter-empty-note">
            {totalCount > 0 ? formatNumericArea(minBound, unit) : 'No area range available'}
          </p>
        )}
      </div>

      <div className="filter-section">
        <div className="filter-section-head">
          <span>Availability status</span>
        </div>
        <div className="chip-grid" role="group" aria-label="Filter by availability status">
          {STATUS_ORDER.map((statusKey) => {
            const count = statusCounts[statusKey] ?? 0;
            const active = selectedStatuses.includes(statusKey);
            return (
              <button
                key={statusKey}
                type="button"
                className={`filter-chip ${active ? 'active' : ''}`}
                aria-pressed={active}
                disabled={count === 0 && !active}
                onClick={() => onToggleStatus(statusKey)}
              >
                <i className="chip-dot" style={{ background: STATUS_COLORS[statusKey].fill }} />
                <span>{statusKey}</span>
                <b>{count}</b>
              </button>
            );
          })}
        </div>
      </div>

      {availableZones.length > 1 && (
        <div className="filter-section">
          <div className="filter-section-head">
            <span>Zones &amp; sectors</span>
          </div>
          <div className="chip-grid" role="group" aria-label="Filter by zone">
            {availableZones.map((zone) => {
              const active = selectedZones.includes(zone);
              return (
                <button
                  key={zone}
                  type="button"
                  className={`filter-chip ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onToggleZone(zone)}
                >
                  <i
                    className="chip-dot"
                    style={{ background: ZONE_PALETTE[zone] ?? '#d8a46c' }}
                  />
                  <span>{zone}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="filter-footer">
        <button
          type="button"
          className="filter-reset-btn"
          onClick={onReset}
          disabled={!hasActiveFilters}
        >
          <RotateCcw size={13} aria-hidden="true" />
          Reset filters
        </button>
        <button type="button" className="filter-done-btn" onClick={onClose}>
          Done
        </button>
      </div>
    </aside>
  );
}
