// Native logo loader: the SPARK mark breathing over a warm halo, with a running progress line.
// Web builds use splash.web.tsx, which drives the same design rendered in public/index.html.
import React from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { light, useReducedMotion } from './ui';

export function settleSplash() {}

export function Splash() {
  const reduced = useReducedMotion();
  const pulse = React.useRef(new Animated.Value(0)).current;
  const run = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (reduced) return;
    const wave = (toValue: number) =>
      Animated.timing(pulse, {
        toValue,
        duration: 1300,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      });
    const breathe = Animated.loop(Animated.sequence([wave(1), wave(0)]));
    const progress = Animated.loop(
      Animated.timing(run, {
        toValue: 1,
        duration: 1300,
        easing: Easing.bezier(0.45, 0, 0.2, 1),
        useNativeDriver: true,
      }),
    );
    breathe.start();
    progress.start();
    return () => {
      breathe.stop();
      progress.stop();
    };
  }, [pulse, run, reduced]);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading SPARK OS"
      style={[StyleSheet.absoluteFill, styles.screen]}
    >
      <View style={styles.logo}>
        <Animated.View
          style={[
            styles.halo,
            {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.05] }) }],
            },
          ]}
        >
          <Svg width={280} height={280}>
            <Defs>
              <RadialGradient id="splash-halo" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#ecc7a5" stopOpacity={0.62} />
                <Stop offset="0.66" stopColor="#ecc7a5" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width={280} height={280} fill="url(#splash-halo)" />
          </Svg>
        </Animated.View>
        <Animated.Image
          source={require('./spark-mark.png')}
          style={[
            styles.tile,
            { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] }) }] },
          ]}
        />
      </View>
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.runner,
            { transform: [{ translateX: run.interpolate({ inputRange: [0, 1], outputRange: [-42, 104] }) }] },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { alignItems: 'center', justifyContent: 'center', gap: 30, backgroundColor: light.base },
  logo: { width: 88, height: 88 },
  halo: { position: 'absolute', left: -96, top: -96, width: 280, height: 280 },
  tile: { width: 88, height: 88, borderRadius: 24 },
  track: {
    width: 104,
    height: 3,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: 'rgba(120,94,70,0.16)',
  },
  runner: { width: 40, height: 3, borderRadius: 3, backgroundColor: light.rust },
});
