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
