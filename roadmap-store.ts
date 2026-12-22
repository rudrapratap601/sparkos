// Small UI state shared by the Roadmap tab and its dialogs (not synced, not saved).
import { useSyncExternalStore } from 'react';
import type { Workspace } from './model';
import { undoFor, type RoadmapUndo } from './roadmap';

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

// The most recent roadmap edit (delete, break down, copy, duplicate, move, close week), offered
// for undo for a few seconds.
export type Undo = { label: string; action: string; undo: RoadmapUndo; at: number };
export const lastChange = store<Undo | null>(null);
export const useLastChange = () =>
  useSyncExternalStore(lastChange.subscribe, lastChange.get, lastChange.get);
// Applies an edit and records how to take it back.
export function undoable(
  db: Workspace,
  change: (apply: (s: Workspace) => Workspace) => void,
  label: string,
  action: string,
  apply: (s: Workspace) => Workspace,
) {
  const undo = undoFor(db, apply(db));
  change(apply);
  const empty =
    !undo.created.plans.length &&
    !undo.created.steps.length &&
    !undo.before.plans.length &&
    !undo.before.steps.length;
  if (!empty) lastChange.set({ label, action, undo, at: Date.now() });
}

// Which zoom the Roadmap tab shows and the period it is focused on (null: around today).
// 'Day' is a close-up of one day of a week; its period is a YYYY-MM-DD date.
export type Zoom = 'Year' | 'Quarter' | 'Month' | 'Week' | 'Outline' | 'Day';
export const zoom = store<{ view: Zoom; period: string | null }>({ view: 'Year', period: null });
export const useZoom = () => useSyncExternalStore(zoom.subscribe, zoom.get, zoom.get);
// Jump to a quarter, month or week (keeps the shown year in step).
export function zoomTo(view: Zoom, period: string | null) {
  if (period) shownYear.set(Number(period.slice(0, 4)));
  zoom.set({ view, period });
}
