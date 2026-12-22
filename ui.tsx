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
  Linking,
  StyleSheet,
  Platform,
  type TextStyle,
  type ViewStyle,
  type StyleProp,
  type TextInputProps,
  type PressableProps,
} from 'react-native';
import { Moon, Sun, type LucideIcon } from 'lucide-react-native';
import type { Workspace, Tab, Mode, RoadmapLevel } from './model';

// StudyOS, the separate study and Pomodoro app. SPARK links out to it in a new tab.
export const STUDYOS_URL = 'https://studyos-three-rose.vercel.app/app#dashboard';
export const openStudyOS = () => Linking.openURL(STUDYOS_URL);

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
  // Glass layers: translucent panels over the ambient backdrop, with a glossy top edge.
  glass: 'rgba(255,255,255,0.5)',
  glassBar: 'rgba(255,253,250,0.72)',
  glassSheet: 'rgba(255,253,250,0.86)',
  edge: 'rgba(120,94,70,0.15)',
  chip: 'rgba(255,255,255,0.68)',
  hover: 'rgba(72,50,32,0.06)',
  sheen:
    'linear-gradient(180deg,rgba(255,255,255,.78) 0%,' +
    'rgba(255,255,255,.24) 30%,rgba(255,255,255,0) 58%)',
  lift:
    '0 1px 2px rgba(63,43,30,.045),0 14px 34px -16px rgba(63,43,30,.22),' +
    'inset 0 1px 0 rgba(255,255,255,.92)',
  float:
    '0 18px 44px -18px rgba(63,43,30,.34),0 2px 8px rgba(63,43,30,.06),' +
    'inset 0 1px 0 rgba(255,255,255,.95)',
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
  glass: 'rgba(46,40,35,0.5)',
  glassBar: 'rgba(33,29,26,0.64)',
  glassSheet: 'rgba(31,27,24,0.88)',
  edge: 'rgba(255,236,214,0.1)',
  chip: 'rgba(255,244,232,0.065)',
  hover: 'rgba(255,240,224,0.075)',
  sheen:
    'linear-gradient(180deg,rgba(255,240,224,.08) 0%,' +
    'rgba(255,240,224,.02) 36%,rgba(255,240,224,0) 62%)',
  lift:
    '0 1px 2px rgba(0,0,0,.3),0 18px 40px -18px rgba(0,0,0,.62),' +
    'inset 0 1px 0 rgba(255,240,224,.07)',
  float:
    '0 20px 48px -16px rgba(0,0,0,.7),0 2px 8px rgba(0,0,0,.22),' +
    'inset 0 1px 0 rgba(255,240,224,.1)',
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
    | 'mark'
    | 'plan'
    | 'breakdown'
    | 'categories'
    | 'item'
    | 'review'
    | 'recap'
    | 'import'
    | 'chapter'
    | 'journey'
    | 'done';
  id?: string;
  level?: RoadmapLevel;
  period?: string;
  parent?: string;
  category?: string;
  goal?: string;
  quick?: boolean;
  day?: string;
  time?: number;
  minutes?: number;
  copy?: string;
  title?: string;
  item?: string; // a roadmap checklist item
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
  onLongPress,
  label,
  disabled,
  style,
  hover,
  testID,
  drop,
}: Child & {
  onPress: PressableProps['onPress'];
  onLongPress?: PressableProps['onLongPress'];
  label: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hover?: string;
  testID?: string;
  drop?: string; // marks a drag-and-drop zone on the web
}) {
  return (
    <Pressable
      {...((drop ? { dataSet: { drop } } : {}) as object)}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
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
    line: [c.chip, c.ink, c.edge],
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
      hover={bg ? undefined : c.hover}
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
        {
          padding: mobile ? 17 : 22,
          backgroundColor: c.glass,
          borderColor: c.edge,
          boxShadow: c.lift,
        },
        gloss(c),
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
            borderColor: option === value ? c.accent : c.edge,
            backgroundColor: option === value ? c.mint : c.chip,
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

// Browser-only CSS (backdrop blur, gradients, transitions). Native builds ignore these styles.
export const web = (style: Record<string, unknown>): ViewStyle | undefined =>
  Platform.OS === 'web' ? (style as unknown as ViewStyle) : undefined;
// Frosted glass: blurs whatever scrolls underneath. Reserve it for floating layers.
export const frost = (blur = 20, saturate = 170) =>
  web({
    backdropFilter: `blur(${blur}px) saturate(${saturate}%)`,
    WebkitBackdropFilter: `blur(${blur}px) saturate(${saturate}%)`,
  });
// Soft specular highlight across the top of a glass panel.
export const gloss = (c: Colors) => web({ backgroundImage: c.sheen });

// Entrance animations run as CSS keyframes on the web, so the compositor keeps them smooth.
// Keyframes must live in StyleSheet.create; inline styles cannot declare them on the web.
const enter = (from: Record<string, unknown>, duration: number) =>
  ({
    animationKeyframes: [{ from, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } }],
    animationDuration: `${duration}ms`,
    animationTimingFunction: 'cubic-bezier(.22,1,.36,1)',
    animationFillMode: 'both',
  }) as unknown as ViewStyle;
export const entrance =
  Platform.OS === 'web'
    ? StyleSheet.create({
        fade: {
          animationKeyframes: [{ from: { opacity: 0 }, to: { opacity: 1 } }],
          animationDuration: '260ms',
          animationTimingFunction: 'ease-out',
          animationFillMode: 'both',
        } as unknown as ViewStyle,
        rise: enter({ opacity: 0, transform: [{ translateY: 34 }, { scale: 1 }] }, 380),
        pop: enter({ opacity: 0, transform: [{ translateY: 12 }, { scale: 0.97 }] }, 320),
      })
    : null;

export function useReducedMotion() {
  const [reduced, setReduced] = React.useState(
    () =>
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  React.useEffect(() => {
    if (Platform.OS === 'web') {
      const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      if (!query) return;
      const update = () => setReduced(query.matches);
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduced(value);
      })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

// A theme change the user just asked for gets the circular reveal; synced changes cross-fade.
let themeIntentAt = 0;
export function markThemeIntent() {
  themeIntentAt = Date.now();
}

export function ThemeToggle({ box, onToggle }: { box: number; onToggle: () => void }) {
  const { c } = useApp();
  const reduced = useReducedMotion();
  const turn = React.useRef(new Animated.Value(c.night ? 1 : 0)).current;
  React.useEffect(() => {
    if (Platform.OS === 'web') return;
    if (reduced) {
      turn.setValue(c.night ? 1 : 0);
      return;
    }
    const motion = Animated.spring(turn, {
      toValue: c.night ? 1 : 0,
      friction: 6,
      tension: 70,
      useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [c.night, reduced, turn]);
  // On the web the icons swap with CSS transitions: the outgoing one spins away and shrinks,
  // the incoming one springs in. Native drives the same motion with one Animated value.
  const webGlyph = (shown: boolean, away: string) => [
    {
      opacity: shown ? 1 : 0,
      transform: [{ rotate: shown ? '0deg' : away }, { scale: shown ? 1 : 0.3 }],
    },
    web({
      transitionProperty: 'transform, opacity',
      transitionDuration: reduced ? '0ms' : '640ms, 300ms',
      transitionDelay: shown && !reduced ? '70ms' : '0ms',
      transitionTimingFunction: 'cubic-bezier(.34,1.56,.64,1), ease-out',
    }),
  ];
  const sun =
    Platform.OS === 'web'
      ? webGlyph(c.night, '-120deg')
      : {
          opacity: turn.interpolate({
            inputRange: [0.3, 1],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          }),
          transform: [
            { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['-120deg', '0deg'] }) },
            { scale: turn.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
          ],
        };
  const moon =
    Platform.OS === 'web'
      ? webGlyph(!c.night, '120deg')
      : {
          opacity: turn.interpolate({
            inputRange: [0, 0.7],
            outputRange: [1, 0],
            extrapolate: 'clamp',
          }),
          transform: [
            { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '120deg'] }) },
            { scale: turn.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) },
          ],
        };
  return (
    <Press
      label="Toggle theme"
      hover={c.hover}
      onPress={() => {
        markThemeIntent();
        onToggle();
      }}
      style={[styles.center, { width: box, height: box, borderRadius: Math.min(12, box / 2) }]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, sun]}>
        <Sun size={18} color={c.ink} strokeWidth={2} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, moon]}>
        <Moon size={18} color={c.ink} strokeWidth={2} />
      </Animated.View>
    </Press>
  );
}

type Point = { x: number; y: number };
// Start the reveal where the user clicked, or from the focused control after keyboard use.
function revealOrigin(pointer: (Point & { at: number }) | null): Point {
  if (pointer && Date.now() - pointer.at < 2000) return pointer;
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused !== document.body) {
    const box = focused.getBoundingClientRect();
    if (box.width && box.height) return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }
  return { x: window.innerWidth - 60, y: 32 };
}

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
  const pointer = React.useRef<(Point & { at: number }) | null>(null);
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
        html.spark-reveal::view-transition-old(root),html.spark-reveal::view-transition-new(root){
          animation:none;mix-blend-mode:normal;
        }
        html.spark-reveal::view-transition-old(root){z-index:1}
        html.spark-reveal::view-transition-new(root){z-index:2}
      }
      @media (prefers-reduced-motion:reduce){::view-transition-group(root),::view-transition-new(root),::view-transition-old(root){animation:none!important}}
    `;
    document.head.appendChild(css);
    const remember = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY, at: Date.now() };
    };
    window.addEventListener('pointerdown', remember, true);
    return () => {
      css.remove();
      window.removeEventListener('pointerdown', remember, true);
      document.documentElement.classList.remove('spark-color-fade');
      document.documentElement.classList.remove('spark-reveal');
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
      // Remember the theme so the logo loader (public/index.html) opens in it next time.
      document.documentElement.classList.toggle('spark-dark', visible);
      try {
        localStorage.setItem('spark-theme', visible ? 'dark' : 'light');
      } catch {
        // Storage may be blocked; the loader then simply opens in the light theme.
      }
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
        const root = document.documentElement;
        // Requested switches grow the new theme out of the control that was used.
        const origin = Date.now() - themeIntentAt < 1500 ? revealOrigin(pointer.current) : null;
        themeIntentAt = 0;
        if (origin) root.classList.add('spark-reveal');
        const settle = () => root.classList.remove('spark-reveal');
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
        transition.ready
          .then(() => {
            if (!origin) return;
            const radius = Math.hypot(
              Math.max(origin.x, window.innerWidth - origin.x),
              Math.max(origin.y, window.innerHeight - origin.y),
            );
            root.animate(
              {
                clipPath: [
                  `circle(0px at ${origin.x}px ${origin.y}px)`,
                  `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
                ],
              },
              {
                duration: 700,
                easing: 'cubic-bezier(.65,0,.35,1)',
                pseudoElement: '::view-transition-new(root)',
              },
            );
          })
          .catch(settle);
        transition.finished.then(settle, () => {
          settle();
          if (!cancelled) show(night);
        });
        return () => {
          cancelled = true;
          settle();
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
