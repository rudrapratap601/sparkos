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
