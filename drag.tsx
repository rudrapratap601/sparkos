// Mouse and pen drag-and-drop for the web build. Wrap a card in <Draggable>, mark drop zones
// with dataSet={{ drop: '…' }} (Press takes a `drop` prop), and receive the zone in onDrop.
// Touch keeps the existing tap controls, so scrolling on phones is never captured.
import React, { useRef, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

type DragState = { id: string | null; over: string | null };
let state: DragState = { id: null, over: null };
const listeners = new Set<() => void>();
const set = (next: Partial<DragState>) => {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => state;
// What is being dragged and which drop zone it is over, for highlighting.
export const useDrag = () => useSyncExternalStore(subscribe, read, read);
export const dropZone = (value: string) => ({ dataSet: { drop: value } }) as object;

function zoneAt(x: number, y: number) {
  for (const element of document.elementsFromPoint(x, y)) {
    const value = (element as HTMLElement).dataset?.drop;
    if (value) return value;
  }
  return null;
}
// A drag can end with a click on whatever is under the pointer; swallow that one click. The
// browser sends it in the same input turn, so the guard is gone before the next real click.
function swallowClick() {
  const stop = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
}
function makeGhost(label: string) {
  const element = document.createElement('div');
  element.textContent = label;
  Object.assign(element.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    zIndex: '10000',
    pointerEvents: 'none',
    maxWidth: '260px',
    padding: '8px 12px',
    borderRadius: '10px',
    font: '600 13px DMSemi, system-ui, sans-serif',
    color: '#fff8ef',
    background: 'rgba(38, 27, 19, 0.88)',
    boxShadow: '0 10px 28px rgba(30, 20, 12, 0.28)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  });
  document.body.appendChild(element);
  return element;
}

export function Draggable({
  id,
  label,
  onDrop,
  disabled,
  children,
}: {
  id: string;
  label: string;
  onDrop: (zone: string) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  // The latest drop handler, so a re-render during a drag never calls a stale one.
  const drop = useRef(onDrop);
  drop.current = onDrop;
  if (Platform.OS !== 'web' || disabled) return <>{children}</>;
  const begin = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' || event.button !== 0 || !event.isPrimary) return;
    const from = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
    let ghost: HTMLDivElement | null = null;
    const selection = document.body.style.userSelect;
    // After a press the pointer is followed anywhere on the page until it is released.
    const move = (e: PointerEvent) => {
      if (e.pointerId !== from.pointer || cancelled) return;
      if (!ghost) {
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return;
        ghost = makeGhost(label);
        document.body.style.userSelect = 'none';
        set({ id });
      }
      e.preventDefault();
      ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 10}px)`;
      const over = zoneAt(e.clientX, e.clientY);
      if (over !== state.over) set({ over });
    };
    let cancelled = false;
    const clear = () => {
      if (!ghost) return;
      ghost.remove();
      ghost = null;
      document.body.style.userSelect = selection;
      set({ id: null, over: null });
    };
    const detach = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', escape);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== from.pointer) return;
      detach();
      const dragged = !!ghost || cancelled;
      const zone = ghost ? zoneAt(e.clientX, e.clientY) : null;
      clear();
      if (!dragged) return; // a plain click: let it through
      swallowClick();
      if (zone) drop.current(zone);
    };
    const cancel = () => {
      detach();
      clear();
    };
    // Escape drops nothing; the release that follows does not count as a click either.
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !ghost) return;
      cancelled = true;
      clear();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', escape);
  };
  return React.createElement('div', { title: 'Drag to move', onPointerDown: begin }, children);
}
