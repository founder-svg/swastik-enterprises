import { useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Crosshair,
  Layers3,
  MessageCircle,
  Ruler,
  X,
} from 'lucide-react';
import { whatsappUrl } from '../../lib/contact';
import { formatAreaInUnit, type AreaUnitKey } from '../../lib/areaUnits';
import CompanyBranding from '../shared/CompanyBranding';
import PlotDimensionsPanel from './PlotDimensionsPanel';
import {
  AreaUnit,
  formatArea,
  NormalizedPlot,
  STATUS_COLORS,
  unitSuffix,
} from './plotGeometry';

type PlotInspectorCardProps = {
  projectName: string;
  plot: NormalizedPlot;
  areaUnit: AreaUnit;
  onChangeAreaUnit: (unit: AreaUnit) => void;
  onClose: () => void;
  onFocusPlot: (plot: NormalizedPlot) => void;
  onStepPlot: (direction: -1 | 1) => void;
  hasMultiplePlots: boolean;
  isCadIndicative?: boolean;
  whatsappNumber?: string;
  /** Admin-edited land dimensions keyed by original plot id. */
  dimensionOverrides?: Record<string, import('../../lib/geoCalibration').PlotDimensions>;
};

export default function PlotInspectorCard({
  projectName,
  plot,
  areaUnit,
  onChangeAreaUnit,
  onClose,
  onFocusPlot,
  onStepPlot,
  hasMultiplePlots,
  isCadIndicative = false,
  whatsappNumber,
  dimensionOverrides,
}: PlotInspectorCardProps) {
  const [copied, setCopied] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const statusPalette = STATUS_COLORS[plot.status];

  const handleCopyPlotLink = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('plot', plot.id);
    navigator.clipboard?.writeText(url.toString());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const whatsappMessage = `Hi, I am interested in Plot ${plot.id} (${plot.status}, ${formatArea(plot, areaUnit)}) at ${projectName}.`;
  const inquiryUrl = whatsappNumber
    ? `https://wa.me/${whatsappNumber.replace(/\D/g, '').replace(/^0/, '91')}?text=${encodeURIComponent(whatsappMessage)}`
    : whatsappUrl(whatsappMessage);

  return (
    <aside
      className="plot-inspector-card"
      role="region"
      aria-label={`Selected plot ${plot.id}`}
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
      <div className="inspector-card-top">
        <div className="inspector-id-group">
          <span className="inspector-kicker">Selected parcel</span>
          <div className="inspector-title-row">
            <h2>{plot.id}</h2>
            <span
              className="inspector-status-badge"
              style={{
                background: statusPalette.badgeBg,
                color: statusPalette.badgeText,
                borderColor: statusPalette.border,
              }}
            >
              <i style={{ background: statusPalette.fill }} />
              {plot.status}
            </span>
          </div>
        </div>

        <div className="inspector-top-controls">
          {hasMultiplePlots && (
            <div className="inspector-stepper" role="group" aria-label="Browse plots">
              <button
                type="button"
                onClick={() => onStepPlot(-1)}
                aria-label="Previous plot"
                title="Previous plot"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => onStepPlot(1)}
                aria-label="Next plot"
                title="Next plot"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}
          <button
            type="button"
            className="inspector-close-btn"
            onClick={onClose}
            aria-label="Clear plot selection"
            title="Clear selection (Esc)"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="inspector-unit-row">
        <span>Display unit</span>
        <div className="unit-switch" role="group" aria-label="Plot area unit">
          {(['sqft', 'sqyd', 'sqm', 'acre', 'hectare', 'katha', 'bigha'] as AreaUnitKey[]).map((candidate) => (
            <button
              key={candidate}
              type="button"
              className={areaUnit === candidate ? 'active' : ''}
              aria-pressed={areaUnit === candidate}
              onClick={() => onChangeAreaUnit(candidate as AreaUnit)}
            >
              {candidate === 'acre' ? 'Acre' : candidate === 'hectare' ? 'Hectare' : candidate === 'katha' ? 'Katha' : candidate === 'bigha' ? 'Bigha' : unitSuffix(candidate as AreaUnit)}
            </button>
          ))}
        </div>
      </div>

      <PlotDimensionsPanel plot={plot} defaultUnit={areaUnit as AreaUnitKey} dimensionOverrides={dimensionOverrides} />

      <div className="inspector-metrics-grid">
        <div className="inspector-metric">
          <span>
            <Layers3 size={11} aria-hidden="true" /> Area
          </span>
          <strong>{formatAreaInUnit(plot.areaSqFt, areaUnit as AreaUnitKey)}</strong>
        </div>
        <div className="inspector-metric">
          <span>
            <Ruler size={11} aria-hidden="true" /> Approx. span
          </span>
          <strong>{plot.dimensionsSummary}</strong>
        </div>
        <div className="inspector-metric">
          <span>
            <Compass size={11} aria-hidden="true" /> Orientation
          </span>
          <strong>{plot.orientation}</strong>
        </div>
        <div className="inspector-metric">
          <span>
            <Crosshair size={11} aria-hidden="true" /> Zone
          </span>
          <strong>{plot.zone}</strong>
        </div>
      </div>

      {isCadIndicative && (
        <p className="inspector-indicative-note">
          Indicative CAD dimensions derived from the layout preview.
        </p>
      )}

      <div className="inspector-cta-row">
        <a
          className="inspector-whatsapp-btn"
          href={inquiryUrl}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle size={14} aria-hidden="true" />
          <span>Inquire plot {plot.id}</span>
        </a>
        <button
          type="button"
          className="inspector-icon-btn"
          onClick={() => onFocusPlot(plot)}
          aria-label={`Zoom to plot ${plot.id}`}
          title="Center on plot"
        >
          <Crosshair size={15} />
        </button>
        <button
          type="button"
          className="inspector-icon-btn"
          onClick={handleCopyPlotLink}
          aria-label={`Copy share link for plot ${plot.id}`}
          title="Copy plot link"
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
        </button>
      </div>

      <div className="inspector-company">
        <CompanyBranding compact />
      </div>
    </aside>
  );
}
