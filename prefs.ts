// Device preferences that stay out of the synced workspace.
import { useEffect, useState } from 'react';
import { readLocal, writeLocal } from './storage';

// How study time is recorded. 'studyos': you time sessions in StudyOS and SPARK asks how long you
// worked when you tick an activity. 'spark': SPARK's own focus timer.
export type Timing = 'studyos' | 'spark';
const KEY = 'spark-os:timing';
let timing: Timing = 'studyos';
let loaded = false;
const listeners = new Set<() => void>();

export function useTiming() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const listener = () => redraw((n) => n + 1);
    listeners.add(listener);
    if (!loaded) {
      loaded = true;
      readLocal(KEY)
        .then((saved) => {
          if ((saved === 'studyos' || saved === 'spark') && saved !== timing) {
            timing = saved;
            listeners.forEach((fn) => fn());
          }
        })
        .catch(() => {});
    }
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return {
    timing,
    setTiming(next: Timing) {
      timing = next;
      void writeLocal(KEY, next).catch(() => {});
      listeners.forEach((fn) => fn());
    },
  };
}

// The week planner remembers your study windows for each weekday (0 = Sunday … 6 = Saturday),
// so next week you only adjust what changed.
export type DraftPrefs = {
  windows: Record<number, Array<[number, number]>>;
  minutes: number;
  perDay: number;
  items: boolean;
};
const DRAFT_KEY = 'spark-os:draft';
let draft: DraftPrefs | null = null;
let draftLoaded = false;
const draftListeners = new Set<() => void>();
const validWindow = (w: unknown): w is [number, number] =>
  Array.isArray(w) &&
  w.length === 2 &&
  w.every((n) => Number.isInteger(n) && n >= 0 && n <= 1440) &&
  w[0] < w[1];

export function useDraftPrefs() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const listener = () => redraw((n) => n + 1);
    draftListeners.add(listener);
    if (!draftLoaded) {
      draftLoaded = true;
      readLocal(DRAFT_KEY)
        .then((saved) => {
          const value = saved as Partial<DraftPrefs> | null;
          if (!value || typeof value !== 'object') return;
          const windows: DraftPrefs['windows'] = {};
          for (let day = 0; day < 7; day++) {
            const list = (value.windows as Record<number, unknown> | undefined)?.[day];
            if (Array.isArray(list)) windows[day] = list.filter(validWindow);
          }
          draft = {
            windows,
            // 0 means "whole window": each window becomes one block of its own length.
            minutes: [0, 30, 45, 60, 90, 120].includes(Number(value.minutes))
              ? Number(value.minutes)
              : 0,
            perDay: [1, 2, 3, 4, 5, 6].includes(Number(value.perDay)) ? Number(value.perDay) : 4,
            items: value.items !== false,
          };
          draftListeners.forEach((fn) => fn());
        })
        .catch(() => {});
    }
    return () => {
      draftListeners.delete(listener);
    };
  }, []);
  return {
    prefs: draft,
    save(next: DraftPrefs) {
      draft = next;
      void writeLocal(DRAFT_KEY, next).catch(() => {});
      draftListeners.forEach((fn) => fn());
    },
  };
}
