import Svg, { Circle } from 'react-native-svg';
import React, { createContext, useContext } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  Animated,
  AccessibilityInfo,
  Easing,
  StyleSheet,
  Platform,
  type TextStyle,
  type ViewStyle,
  type StyleProp,
  type TextInputProps,
  type PressableProps,
} from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import type { Workspace, Tab, Mode } from './model';

export const light = {
  base: '#faf8f4',
  paper: '#ffffff',
  side: '#fdfbf8',
  ink: '#211c19',
  sub: '#645e57',
  faint: '#79716a',
  rule: '#e7e1d9',
  wash: '#f5f2ed',
  accent: '#395f50',
  mint: '#e8f0e9',
  solid: '#211c19',
  onSolid: '#fffdf9',
  rust: '#a35430',
  glow: '#ecc7a5',
  shade: '#ead5c5',
  blue: '#496383',
  sky: '#eaf0f6',
  peach: '#fbefde',
  amber: '#905113',
  violet: '#755888',
  lilac: '#f4eef6',
  red: '#a43a36',
  rose: '#fbebe6',
  night: false,
};
export type Colors = typeof light;
export const dark: Colors = {
  base: '#151311',
  paper: '#211e1b',
  side: '#1b1816',
  ink: '#f9f3ea',
  sub: '#c3b9ae',
  faint: '#a49a8f',
  rule: '#3c352f',
  wash: '#302b26',
  accent: '#acd2bb',
  mint: '#293d33',
  solid: '#f4e9d8',
  onSolid: '#241d18',
  rust: '#efaa78',
  glow: '#855336',
  shade: '#623c28',
  blue: '#aac6e2',
  sky: '#283340',
  peach: '#493421',
  amber: '#f2be83',
  violet: '#d5b8e5',
  lilac: '#3d3046',
  red: '#ffaca2',
  rose: '#472a2a',
  night: true,
};
export type Dialog = {
  kind:
    | 'search'
    | 'log'
    | 'add'
    | 'settings'
    | 'mode'
    | 'reset'
    | 'busy'
    | 'note'
    | 'focus'
    | 'finish'
    | 'start'
    | 'check'
    | 'goal'
    | 'task'
    | 'habit'
    | 'mark';
  id?: string;
  goal?: string;
  quick?: boolean;
  day?: string;
  time?: number;
  minutes?: number;
  copy?: string;
  title?: string;
};
export type Context = {
  db: Workspace;
  veil: Animated.Value;
  nickname: string;
  rename: (next: string) => void;
  change: (apply: (s: Workspace) => Workspace) => void;
  day: string;
  today: string;
  setDay: (day: string) => void;
  now: number;
  pin: Mode;
  setPin: (mode: Mode) => void;
  mode: Exclude<Mode, 'Auto'>;
  tab: Tab;
  navigate: (tab: Tab) => void;
  popup: Dialog | null;
  open: (dialog: Dialog) => void;
  close: () => void;
  notify: (message: string) => void;
  saveError: boolean;
  c: Colors;
  mobile: boolean;
  compact: boolean;
  split: boolean;
  wide: boolean;
};
export const AppContext = createContext<Context>(null!);
export const useApp = () => useContext(AppContext);
export const families = ['DMRegular', 'DMMedium', 'DMSemi', 'DMBold', 'DMHeavy'] as const;
type Child = { children?: React.ReactNode };
type Block = Child & { style?: StyleProp<ViewStyle>; gap?: number; flex?: number };
export function Col({ style, gap = 0, flex, children }: Block) {
  return <View style={[{ gap, flex, minWidth: 0 }, style]}>{children}</View>;
}
export function Row({ style, gap = 10, flex, children }: Block) {
  return <View style={[styles.row, { gap, flex }, style]}>{children}</View>;
}
type FontWeight = 0 | 1 | 2 | 3 | 4;
export function Txt({
  children,
  size = 14,
  w = 0,
  color,
  style,
  lines,
}: Child & {
  size?: number;
  w?: FontWeight;
  color?: string;
  style?: StyleProp<TextStyle>;
  lines?: number;
}) {
  const { c } = useApp();
  return (
    <Text
      numberOfLines={lines}
      style={[
        {
          color: color ?? c.ink,
          fontSize: size,
          fontFamily: families[w],
          lineHeight: Math.ceil(size * 1.36),
          letterSpacing: size >= 24 ? -0.85 : size >= 15 ? -0.25 : 0,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Caption({ children, color }: Child & { color?: string }) {
  const { c } = useApp();
  return (
    <Txt
      color={color ?? c.sub}
      w={3}
      size={10}
      style={{ letterSpacing: 1.35, textTransform: 'uppercase' }}
    >
      {children}
    </Txt>
  );
}
export function Press({
  children,
  onPress,
  label,
  disabled,
  style,
  hover,
  testID,
}: Child & {
  onPress: PressableProps['onPress'];
  label: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hover?: string;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed, hovered }: any) => [
        style,
        hovered && hover ? { backgroundColor: hover } : null,
        { opacity: disabled ? 0.48 : pressed ? 0.7 : hovered && !hover ? 0.84 : 1 },
      ]}
    >
      {children}
    </Pressable>
  );
}
type Tone = 'primary' | 'soft' | 'line' | 'text' | 'danger' | 'glass' | 'white';
export function Btn({
  title,
  icon: Icon,
  onPress,
  tone = 'primary',
  small,
  disabled,
  style,
  label,
  fill,
}: {
  title: string;
  icon?: LucideIcon;
  onPress: () => void;
  tone?: Tone;
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  label?: string;
  fill?: boolean;
}) {
  const { c } = useApp();
  const [bg, fg, border]: string[] = {
    primary: [c.solid, c.onSolid, c.solid],
    soft: [c.mint, c.accent, c.mint],
    line: [c.paper, c.ink, c.rule],
    text: ['transparent', c.accent, 'transparent'],
    danger: [c.rose, c.red, c.rose],
    white: ['#fffaf2', '#231c18', '#fffaf2'],
    glass: ['rgba(25,19,16,0.4)', '#fff6ec', 'rgba(255,240,224,.38)'],
  }[tone];
  return (
    <Press
      label={label ?? title}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.row,
        {
          gap: 7,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: bg,
          borderRadius: small ? 8 : 10,
          paddingHorizontal: tone === 'text' ? 1 : small ? 12 : 17,
          paddingVertical: small ? 7 : 11,
          minHeight: small ? 34 : 44,
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {Icon && <Icon size={small ? 15 : 17} color={fg} fill={fill ? fg : 'none'} strokeWidth={2.1} />}
      <Txt w={2} size={small ? 13 : 14} color={fg} style={{ flexShrink: 1, textAlign: 'center' }}>
        {title}
      </Txt>
    </Press>
  );
}
export function IconBtn({
  icon: Icon,
  onPress,
  label,
  bg,
  color,
  size = 18,
  box = 38,
  disabled,
}: {
  icon: LucideIcon;
  onPress: () => void;
  label: string;
  bg?: string;
  color?: string;
  size?: number;
  box?: number;
  disabled?: boolean;
}) {
  const { c } = useApp();
  return (
    <Press
      label={label}
      onPress={onPress}
      disabled={disabled}
      hover={bg ? undefined : c.wash}
      style={[
        styles.center,
        { width: box, height: box, backgroundColor: bg, borderRadius: Math.min(12, box / 2) },
      ]}
    >
      <Icon size={size} color={color ?? c.sub} strokeWidth={2} />
    </Press>
  );
}
export function Token({
  icon: Icon,
  bg,
  color,
  size = 38,
}: {
  icon: LucideIcon;
  bg?: string;
  color?: string;
  size?: number;
}) {
  const { c } = useApp();
  return (
    <View
      style={[
        styles.center,
        { width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg ?? c.mint },
      ]}
    >
      <Icon size={size * 0.51} color={color ?? c.accent} strokeWidth={2} />
    </View>
  );
}
export function Pill({
  children,
  bg,
  color,
  icon: Icon,
}: Child & { bg?: string; color?: string; icon?: LucideIcon }) {
  const { c } = useApp();
  return (
    <Row
      gap={5}
      style={{
        backgroundColor: bg ?? c.mint,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 18,
        alignSelf: 'flex-start',
        maxWidth: '100%',
      }}
    >
      {Icon && <Icon size={13} color={color ?? c.accent} />}
      <Txt size={12} w={2} color={color ?? c.accent} lines={1} style={{ flexShrink: 1 }}>
        {children}
      </Txt>
    </Row>
  );
}
export function Card({ gap = 16, children, style, flex }: Block) {
  const { c, mobile } = useApp();
  return (
    <Col
      gap={gap}
      flex={flex}
      style={[
        styles.card,
        { padding: mobile ? 17 : 22, backgroundColor: c.paper, borderColor: c.rule },
        style,
      ]}
    >
      {children}
    </Col>
  );
}
export function Heading({ title, children }: { title: string } & Child) {
  return (
    <Row>
      <Txt size={16} w={3} style={{ flex: 1 }}>
        {title}
      </Txt>
      {children}
    </Row>
  );
}
export function Line() {
  const { c } = useApp();
  return <View style={{ height: 1, backgroundColor: c.rule }} />;
}
export function Bar({
  fraction,
  color,
  height = 5,
}: {
  fraction: number;
  color?: string;
  height?: number;
}) {
  const { c } = useApp();
  return (
    <View style={{ height, backgroundColor: c.wash, borderRadius: 50, overflow: 'hidden' }}>
      <View
        style={{
          height,
          borderRadius: 50,
          backgroundColor: color ?? c.accent,
          width: `${100 * Math.min(1, Math.max(0, fraction || 0))}%`,
        }}
      />
    </View>
  );
}
export function Field({
  label,
  hint,
  style,
  ...props
}: TextInputProps & { label: string; hint?: string }) {
  const { c } = useApp();
  const [focused, setFocused] = React.useState(false);
  return (
    <Col gap={7}>
      <Txt w={2}>{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.faint}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selectionColor={c.accent}
        maxLength={props.multiline ? 1200 : 96}
        style={[
          {
            backgroundColor: c.base,
            color: c.ink,
            paddingHorizontal: 13,
            paddingVertical: 11,
            borderWidth: 1,
            borderRadius: 11,
            borderColor: focused ? c.accent : c.rule,
            fontFamily: families[0],
            fontSize: 15,
            minHeight: props.multiline ? 80 : 44,
            textAlignVertical: props.multiline ? 'top' : 'center',
            ...(Platform.OS === 'web' ? { outlineStyle: 'none' as any } : {}),
          },
          style,
        ]}
        {...props}
      />
      {hint && (
        <Txt size={12} color={c.sub}>
          {hint}
        </Txt>
      )}
    </Col>
  );
}
export function Choices<T extends string>({
  options,
  value,
  onPick,
}: {
  options: readonly T[];
  value: T;
  onPick: (v: T) => void;
}) {
  const { c } = useApp();
  return (
    <Row gap={7} style={{ flexWrap: 'wrap' }}>
      {options.map((option) => (
        <Press
          key={option}
          label={option}
          onPress={() => onPick(option)}
          style={{
            paddingHorizontal: 13,
            paddingVertical: 10,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: option === value ? c.accent : c.rule,
            backgroundColor: option === value ? c.mint : c.paper,
          }}
        >
          <Txt size={13} w={2} color={option === value ? c.accent : c.sub}>
            {option}
          </Txt>
        </Press>
      ))}
    </Row>
  );
}
export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 15, borderWidth: 1, boxShadow: '0 2px 4px rgba(48,34,19,0.028)' },
  between: { justifyContent: 'space-between' },
  flex: { flex: 1, minWidth: 0 },
});

export function Ring({
  size,
  fraction,
  title,
  caption,
}: {
  size: number;
  fraction: number;
  title: string;
  caption: string;
}) {
  const { c } = useApp();
  const stroke = size > 120 ? 10 : 8;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  return (
    <View style={[styles.center, { width: size, height: size }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.wash} strokeWidth={stroke} />
        {fraction > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={c.accent}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={[length, length]}
            strokeDashoffset={length * (1 - Math.min(1, fraction))}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <Txt size={size > 120 ? 40 : 23} w={4} style={{ fontVariant: ['tabular-nums'] }}>
        {title}
      </Txt>
      <Txt size={size > 120 ? 14 : 11} w={2} color={c.sub}>
        {caption}
      </Txt>
    </View>
  );
}

export function Display({
  children,
  size,
  color,
  lines,
  style,
}: Child & { size: number; color?: string; lines?: number; style?: StyleProp<TextStyle> }) {
  const { c } = useApp();
  return (
    <Text
      numberOfLines={lines}
      style={[
        {
          fontSize: size,
          color: color ?? c.ink,
          fontFamily: 'Instrument',
          lineHeight: Math.ceil(size * 1.14),
          letterSpacing: -0.018 * size,
          includeFontPadding: false,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

// Keep one live tree, including timers, open forms and scroll positions. On the web the
// browser composites snapshots; Android animates a native-driver layer between palettes.
export function usePalette(night: boolean) {
  const [visible, show] = React.useState(night);
  const shown = React.useRef(night);
  const reduced = React.useRef(false);
  const complete = React.useRef<(() => void) | null>(null);
  const veil = React.useRef(new Animated.Value(0)).current;
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'web') {
      const set = (value: boolean) => {
        reduced.current = value;
      };
      AccessibilityInfo.isReduceMotionEnabled()
        .then(set)
        .catch(() => {});
      const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', set);
      return () => subscription.remove();
    }
    const css = document.createElement('style');
    css.textContent = `
      @media (prefers-reduced-motion:no-preference){
        ::view-transition-group(root),::view-transition-new(root),::view-transition-old(root){
          animation-duration:410ms;animation-timing-function:cubic-bezier(.33,0,.18,1);
        }
        html.spark-color-fade body,html.spark-color-fade body *{
          transition-property:background-color,color,border-color,box-shadow,fill,stroke;
          transition-timing-function:cubic-bezier(.33,0,.18,1);transition-duration:360ms;
        }
      }
      @media (prefers-reduced-motion:reduce){::view-transition-group(root),::view-transition-new(root),::view-transition-old(root){animation:none!important}}
    `;
    document.head.appendChild(css);
    return () => {
      css.remove();
      document.documentElement.classList.remove('spark-color-fade');
      document.documentElement.style.colorScheme = '';
      document.body.style.backgroundColor = light.base;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light.base);
    };
  }, []);
  React.useLayoutEffect(() => {
    shown.current = visible;
    if (Platform.OS === 'web') {
      const color = visible ? dark.base : light.base;
      document.documentElement.style.colorScheme = visible ? 'dark' : 'light';
      document.body.style.backgroundColor = color;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    }
    complete.current?.();
    complete.current = null;
  }, [visible]);
  React.useLayoutEffect(() => {
    if (shown.current === night) {
      veil.setValue(0);
      return;
    }
    if (Platform.OS === 'web') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
        show(night);
        return;
      }
      if (typeof document.startViewTransition === 'function') {
        let cancelled = false;
        const transition = document.startViewTransition(
          () =>
            new Promise<void>((resolve) => {
              if (cancelled) {
                resolve();
                return;
              }
              complete.current = resolve;
              show(night);
              // Do not stall the compositor if the app was backgrounded mid-commit.
              setTimeout(resolve, 160);
            }),
        );
        transition.ready.catch(() => {});
        transition.finished.catch(() => {
          if (!cancelled) show(night);
        });
        return () => {
          cancelled = true;
          complete.current?.();
          complete.current = null;
          transition.skipTransition();
        };
      }
      const root = document.documentElement;
      root.classList.add('spark-color-fade');
      show(night);
      const timer = setTimeout(() => root.classList.remove('spark-color-fade'), 460);
      return () => {
        clearTimeout(timer);
        root.classList.remove('spark-color-fade');
      };
    }
    if (reduced.current) {
      show(night);
      return;
    }
    let active = true;
    const fadeIn = Animated.timing(veil, {
      toValue: 1,
      duration: 155,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    const fadeOut = Animated.timing(veil, {
      toValue: 0,
      duration: 235,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    fadeIn.start(({ finished }) => {
      if (!active || !finished) return;
      complete.current = () => {
        if (active) fadeOut.start();
      };
      show(night);
    });
    return () => {
      active = false;
      complete.current = null;
      veil.stopAnimation();
    };
  }, [night, veil]);
  return { c: visible ? dark : light, veil };
}
export function NativeVeil() {
  const { veil } = useApp();
  if (Platform.OS === 'web') return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: '#736356', opacity: veil }]}
    />
  );
}
