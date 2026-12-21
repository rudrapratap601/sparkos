// Web side of the logo loader. The animated loader itself is plain HTML in public/index.html, so it
// appears before any script downloads. While at least one <Splash /> is mounted (fonts, session
// check, workspace load) it stays up; when the last one unmounts it cross-fades over the ready app.
import React from 'react';
import { View } from 'react-native';
import { dark, light } from './ui';

let mounted = 0;
let leaving: ReturnType<typeof setTimeout> | undefined;
let hiding: ReturnType<typeof setTimeout> | undefined;

const loader = () => (typeof document === 'undefined' ? null : document.getElementById('spark-splash'));

function show() {
  clearTimeout(leaving);
  clearTimeout(hiding);
  loader()?.classList.remove('spark-out', 'spark-hidden');
}

function dismiss() {
  const element = loader();
  if (!element || element.classList.contains('spark-out')) return;
  element.classList.add('spark-out');
  hiding = setTimeout(() => element.classList.add('spark-hidden'), 480);
}

// Safety net for a first render that never shows a loading state.
export function settleSplash() {
  if (!mounted) dismiss();
}

export function Splash() {
  React.useLayoutEffect(() => {
    mounted += 1;
    show();
    return () => {
      mounted -= 1;
      // Loading steps hand over to each other in the same commit; only leave once none remain.
      if (!mounted) leaving = setTimeout(settleSplash, 80);
    };
  }, []);
  const night =
    typeof document !== 'undefined' && document.documentElement.classList.contains('spark-dark');
  // The HTML loader covers this; it only keeps the right background colour underneath.
  return <View style={{ flex: 1, backgroundColor: (night ? dark : light).base }} />;
}
