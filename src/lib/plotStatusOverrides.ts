// Shared plot-status override storage.
// The admin workspace writes here, and the public viewer reads the same key so
// inventory changes made by the team are reflected on the buyer-facing map.

export type StoredPlotStatus = 'available' | 'hold' | 'reserved' | 'sold';

export type PlotStatusLabel = 'Available' | 'Hold' | 'Reserved' | 'Sold';

export const PLOT_STATUS_STORAGE_KEY = 'swastik_admin_plot_status_v1';
export const INVENTORY_SYNC_CHANNEL = 'swastik_inventory_sync';

export const STORED_STATUS_LABEL: Record<StoredPlotStatus, PlotStatusLabel> = {
  available: 'Available',
  hold: 'Hold',
  reserved: 'Reserved',
  sold: 'Sold',
};

export type InventorySyncMessage = {
  source: 'admin' | 'viewer';
  projectSlug?: string;
  plotId?: string;
  status?: StoredPlotStatus;
};

export const plotOverrideKey = (projectSlug: string, plotId: string) => `${projectSlug}::${plotId}`;

export function loadPlotStatusOverrides(): Record<string, StoredPlotStatus> {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PLOT_STATUS_STORAGE_KEY) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, StoredPlotStatus>;
  } catch {
    return {};
  }
}

export function savePlotStatusOverrides(overrides: Record<string, StoredPlotStatus>) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PLOT_STATUS_STORAGE_KEY, JSON.stringify(overrides));
}

export function getPlotStatusOverride(projectSlug: string, plotId: string): StoredPlotStatus | undefined {
  return loadPlotStatusOverrides()[plotOverrideKey(projectSlug, plotId)];
}

function broadcastInventoryChange(payload: InventorySyncMessage) {
  try {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(INVENTORY_SYNC_CHANNEL);
    channel.postMessage(payload);
    channel.close();
  } catch {
    // BroadcastChannel is a progressive enhancement; ignore unsupported browsers.
  }
}

export function setPlotStatusOverride(
  projectSlug: string,
  plotId: string,
  status: StoredPlotStatus,
) {
  const overrides = loadPlotStatusOverrides();
  overrides[plotOverrideKey(projectSlug, plotId)] = status;
  savePlotStatusOverrides(overrides);
  broadcastInventoryChange({ source: 'admin', projectSlug, plotId, status });
}

export function setPlotStatusOverrides(
  entries: Array<{ projectSlug: string; plotId: string; status: StoredPlotStatus }>,
) {
  const overrides = loadPlotStatusOverrides();
  for (const entry of entries) {
    overrides[plotOverrideKey(entry.projectSlug, entry.plotId)] = entry.status;
  }
  savePlotStatusOverrides(overrides);
  broadcastInventoryChange({ source: 'admin' });
}

export function clearPlotStatusOverrides() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(PLOT_STATUS_STORAGE_KEY);
  broadcastInventoryChange({ source: 'admin' });
}

/**
 * Applies saved admin overrides to a project's plot list without mutating the
 * original source data (the JSON layout remains the source of truth for shape).
 */
export function applyPlotStatusOverrides<T extends { id: string; status: string }>(
  projectSlug: string,
  plots: T[],
): T[] {
  const overrides = loadPlotStatusOverrides();
  if (Object.keys(overrides).length === 0) return plots;

  return plots.map((plot) => {
    const override = overrides[plotOverrideKey(projectSlug, plot.id)];
    if (!override) return plot;
    return { ...plot, status: STORED_STATUS_LABEL[override] as T['status'] };
  });
}

/**
 * Subscribes to inventory changes from another tab (storage event) or another
 * component in the same tab (BroadcastChannel). Returns a cleanup function.
 */
export function subscribeToInventoryChanges(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PLOT_STATUS_STORAGE_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);

  let channel: BroadcastChannel | undefined;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(INVENTORY_SYNC_CHANNEL);
      channel.onmessage = () => onChange();
    } catch {
      channel = undefined;
    }
  }

  return () => {
    window.removeEventListener('storage', onStorage);
    channel?.close();
  };
}
