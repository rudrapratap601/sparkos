// Small UI state shared by the Roadmap tab and its dialogs (not synced, not saved).
import { useSyncExternalStore } from 'react';
import type { Removed } from './roadmap';

function store<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// The year shown in the Roadmap tab; null means "pick the sensible default".
export const shownYear = store<number | null>(null);
export const useShownYear = () =>
  useSyncExternalStore(shownYear.subscribe, shownYear.get, shownYear.get);

// The most recent deletion, offered for undo for a few seconds.
export type Undo = { label: string; removed: Removed; at: number };
export const lastRemoval = store<Undo | null>(null);
export const useLastRemoval = () =>
  useSyncExternalStore(lastRemoval.subscribe, lastRemoval.get, lastRemoval.get);

// Which zoom the Roadmap tab shows and the period it is focused on (null: around today).
export type Zoom = 'Year' | 'Quarter' | 'Month' | 'Week' | 'Outline';
export const zoom = store<{ view: Zoom; period: string | null }>({ view: 'Year', period: null });
export const useZoom = () => useSyncExternalStore(zoom.subscribe, zoom.get, zoom.get);
// Jump to a quarter, month or week (keeps the shown year in step).
export function zoomTo(view: Zoom, period: string | null) {
  if (period) shownYear.set(Number(period.slice(0, 4)));
  zoom.set({ view, period });
}
