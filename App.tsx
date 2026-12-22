import { SessionTools } from './flow';
import { HabitsMini } from './widgets';
import { Splash, settleSplash } from './splash';
import { linkItems } from './roadmap';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif/400Regular';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { readLocal, writeLocal } from './storage';
import { focusStreak } from './insights';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { DMSans_800ExtraBold } from '@expo-google-fonts/dm-sans/800ExtraBold';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  Flame,
  PanelLeft,
  Route,
  NotebookPen,
  ChevronsUpDown,
  Search,
  Gauge,
  ChartColumn,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  House,
  Laptop,
  Plus,
  Settings2,
  Smartphone,
  Target,
  type LucideIcon,
} from 'lucide-react-native';
import { dateKey, elapsed, mmss, modeFor, prettyDay, shift, type Mode, type Tab } from './model';
import { Gate, LinkContext, useLink, useWorkspace, type Boot } from './cloud';
import {
  AppContext,
  Btn,
  Caption,
  Col,
  Display,
  frost,
  gloss,
  NativeVeil,
  usePalette,
  IconBtn,
  Line,
  openStudyOS,
  Press,
  Row,
  styles,
  ThemeToggle,
  Txt,
  useApp,
  useReducedMotion,
  web,
  type Dialog,
} from './ui';
import Screens from './screens';
import Dialogs from './dialogs';

const sections: [Tab, LucideIcon][] = [
  ['Today', House],
  ['Plan', CalendarDays],
  ['Roadmap', Route],
  ['Goals', Target],
  ['Track', Activity],
  ['Review', ChartColumn],
];
const fonts = {
  Instrument: InstrumentSerif_400Regular,
  DMRegular: DMSans_400Regular,
  DMMedium: DMSans_500Medium,
  DMSemi: DMSans_600SemiBold,
  DMBold: DMSans_700Bold,
  DMHeavy: DMSans_800ExtraBold,
};

function Brand() {
  const { c, compact } = useApp();
  return (
    <Row
      gap={9}
      style={{ justifyContent: compact ? 'center' : 'flex-start', paddingHorizontal: compact ? 0 : 8 }}
    >
      <Image source={require('./spark-mark.png')} style={{ width: 31, height: 31, borderRadius: 8 }} />
      {!compact && (
        <Row gap={2}>
          <Display size={24} style={{ letterSpacing: -0.55 }}>
            SPARK
          </Display>
          <Txt w={3} size={19} color={c.rust} style={{ letterSpacing: -0.6 }}>
            OS
          </Txt>
        </Row>
      )}
    </Row>
  );
}
function Nav() {
  const { c, mobile, compact, tab, navigate, notify } = useApp();
  return (
    <View
      style={{
        flexDirection: mobile ? 'row' : 'column',
        gap: mobile ? 2 : 4,
        padding: mobile ? 6 : 0,
      }}
    >
      {sections.map(([name, Icon]) => {
        const selected = tab === name;
        const color = selected ? (mobile ? c.rust : c.ink) : c.sub;
        return (
          <Press
            key={name}
            label={name}
            onPress={() => navigate(name)}
            hover={selected ? c.chip : c.hover}
            style={{
              flex: mobile ? 1 : undefined,
              flexDirection: mobile ? 'column' : 'row',
              alignItems: 'center',
              justifyContent: compact ? 'center' : 'flex-start',
              gap: mobile ? 3 : 11,
              borderRadius: mobile ? 17 : 10,
              paddingVertical: mobile ? 6 : 10,
              paddingHorizontal: compact || mobile ? 0 : 12,
              backgroundColor: selected ? c.chip : undefined,
              borderWidth: 1,
              borderColor: selected ? c.edge : 'transparent',
              boxShadow: selected ? c.lift : 'none',
            }}
          >
            <Icon
              size={mobile ? 20 : 17}
              color={selected && !mobile ? c.accent : color}
              strokeWidth={selected ? 2.15 : 1.75}
            />
            {!compact && (
              <Txt color={color} size={mobile ? 11 : 14} w={selected ? 3 : 1}>
                {name}
              </Txt>
            )}
          </Press>
        );
      })}
      {/* StudyOS is a separate app: this tab opens it in a new browser tab. On phones the six
          SPARK tabs fill the bar, so StudyOS moves to the top bar instead. */}
      {!mobile && (
      <Press
        label="Open StudyOS in a new tab"
        onPress={() => {
          openStudyOS().catch(() => notify('Could not open StudyOS.'));
        }}
        hover={c.hover}
        style={{
          flex: mobile ? 1 : undefined,
          flexDirection: mobile ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: compact ? 'center' : 'flex-start',
          gap: mobile ? 3 : 11,
          borderRadius: mobile ? 17 : 10,
          paddingVertical: mobile ? 6 : 10,
          paddingHorizontal: compact || mobile ? 0 : 12,
          borderWidth: 1,
          borderColor: 'transparent',
          marginTop: mobile ? 0 : 6,
        }}
      >
        <Image
          source={require('./studyos-mark.png')}
          style={{
            width: mobile ? 20 : 17,
            height: mobile ? 20 : 17,
            borderRadius: mobile ? 6 : 5,
          }}
        />
        {!compact && (
          <Txt color={c.sub} size={mobile ? 11 : 14} w={1} style={mobile ? undefined : styles.flex}>
            StudyOS
          </Txt>
        )}
        {!compact && !mobile && <ArrowUpRight size={14} color={c.faint} />}
      </Press>
      )}
    </View>
  );
}
function Sidebar() {
  const { c, compact, open, nickname } = useApp();
  const link = useLink();
  const { height } = useWindowDimensions();
  return (
    <Col
      style={[
        {
          width: compact ? 70 : 202,
          backgroundColor: c.glassBar,
          borderRightWidth: 1,
          borderColor: c.edge,
          paddingHorizontal: compact ? 10 : 12,
          paddingTop: 19,
          paddingBottom: 16,
          boxShadow: c.night ? '6px 0 30px rgba(0,0,0,.22)' : '6px 0 30px rgba(54,36,23,.05)',
        },
        frost(18, 150),
      ]}
    >
      <Brand />
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: height < 680 ? 19 : 36, gap: 8, paddingBottom: 12 }}
      >
        {!compact && (
          <View style={{ paddingLeft: 11 }}>
            <Caption color={c.faint}>Workspace</Caption>
          </View>
        )}
        <Nav />
        {!compact && height >= 702 && (
          <>
            <View style={{ paddingLeft: 11, marginTop: 26 }}>
              <Caption color={c.faint}>Shortcuts</Caption>
            </View>
            <Press
              label="Add a block"
              onPress={() => open({ kind: 'task' })}
              hover={c.hover}
              style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10 }}
            >
              <Row gap={11}>
                <CalendarPlus size={17} color={c.sub} strokeWidth={1.7} />
                <Txt size={14} color={c.sub} w={1}>
                  Plan a block
                </Txt>
              </Row>
            </Press>
            <Press
              label="Daily journal"
              onPress={() => open({ kind: 'note' })}
              hover={c.hover}
              style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10 }}
            >
              <Row gap={11}>
                <NotebookPen size={17} color={c.sub} strokeWidth={1.7} />
                <Txt size={14} color={c.sub} w={1}>
                  Reflection
                </Txt>
              </Row>
            </Press>
          </>
        )}
      </ScrollView>
      {!compact && height > 545 && <HabitsMini />}
      <Press
        label="Settings"
        hover={c.hover}
        onPress={() => open({ kind: 'settings' })}
        style={{ padding: 12, borderRadius: 9 }}
      >
        <Row gap={10} style={{ justifyContent: compact ? 'center' : 'flex-start' }}>
          <Settings2 size={18} color={c.sub} />
          {!compact && (
            <Txt size={14} w={2}>
              Settings
            </Txt>
          )}
        </Row>
      </Press>
      {!compact && (
        <Col gap={15} style={{ marginTop: 7 }}>
          <Line />
          <Press label="Profile settings" onPress={() => open({ kind: 'settings' })}>
            <Row style={{ paddingHorizontal: 6 }}>
              <View
                style={[
                  styles.center,
                  {
                    width: 32,
                    height: 32,
                    borderRadius: 18,
                    backgroundColor: c.wash,
                    borderWidth: 1,
                    borderColor: c.rule,
                  },
                ]}
              >
                {nickname ? (
                  <Txt w={3} size={14}>
                    {nickname[0].toUpperCase()}
                  </Txt>
                ) : (
                  <Laptop size={16} color={c.sub} />
                )}
              </View>
              <Col gap={2} flex={1}>
                <Txt w={3} size={13} lines={1}>
                  {nickname || (link ? 'Private account' : 'Local prototype')}
                </Txt>
                <Txt size={11} color={c.sub} lines={1}>
                  {link?.status ?? 'Local · Sample data'}
                </Txt>
              </Col>
              <ChevronsUpDown size={14} color={c.faint} />
            </Row>
          </Press>
        </Col>
      )}
    </Col>
  );
}
// Soft colour fields behind every panel. The glass layers above pick up their warmth.
function Ambient() {
  const { c } = useApp();
  const night = c.night;
  // Placed behind the card columns, not only the corners, so the glass has colour to frost.
  const fields = [
    {
      id: 'copper',
      cx: '18%',
      cy: '2%',
      rx: '44%',
      ry: '42%',
      color: c.shade,
      alpha: night ? 0.36 : 0.72,
    },
    {
      id: 'sage',
      cx: '94%',
      cy: '24%',
      rx: '36%',
      ry: '48%',
      color: night ? '#2e4a3c' : '#c4dbca',
      alpha: night ? 0.52 : 0.78,
    },
    {
      id: 'blush',
      cx: '56%',
      cy: '50%',
      rx: '30%',
      ry: '34%',
      color: night ? '#4a2f22' : '#f6dccb',
      alpha: night ? 0.24 : 0.5,
    },
    {
      id: 'lilac',
      cx: '28%',
      cy: '94%',
      rx: '42%',
      ry: '40%',
      color: night ? '#3a2c46' : '#e2d1ec',
      alpha: night ? 0.52 : 0.72,
    },
    {
      id: 'amber',
      cx: '100%',
      cy: '102%',
      rx: '38%',
      ry: '42%',
      color: c.glow,
      alpha: night ? 0.28 : 0.52,
    },
  ];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg height="100%" width="100%">
        <Defs>
          {fields.map((field) => (
            <RadialGradient
              key={field.id}
              id={`ambient-${field.id}`}
              cx={field.cx}
              cy={field.cy}
              rx={field.rx}
              ry={field.ry}
            >
              <Stop offset="0" stopColor={field.color} stopOpacity={field.alpha} />
              <Stop offset="1" stopColor={field.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {fields.map((field) => (
          <Rect key={field.id} width="100%" height="100%" fill={`url(#ambient-${field.id})`} />
        ))}
      </Svg>
    </View>
  );
}
function Toolbar({ collapse, collapsed }: { collapse: () => void; collapsed: boolean }) {
  const { c, db, change, today, tab, mobile, compact, open, mode, pin, popup, navigate, notify } =
    useApp();
  const { width } = useWindowDimensions();
  const streak = React.useMemo(() => focusStreak(db, today), [db.sessions, today]);
  useEffect(() => {
    if (Platform.OS !== 'web' || popup) return;
    function keypress(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        open({ kind: 'search' });
      }
    }
    window.addEventListener('keydown', keypress);
    return () => window.removeEventListener('keydown', keypress);
  }, [popup, open]);
  return (
    <Row gap={mobile ? 3 : 12} style={{ paddingHorizontal: mobile ? 7 : 12, paddingVertical: 6 }}>
      {mobile ? (
        <Row flex={1} gap={7} style={{ paddingLeft: 3 }}>
          <Image
            source={require('./spark-mark.png')}
            style={{ width: 28, height: 28, borderRadius: 8 }}
          />
          {(width >= 350 || tab !== 'Today') && (
            <Row gap={2}>
              <Display size={20}>SPARK</Display>
              <Txt size={15} color={c.rust} w={3}>
                OS
              </Txt>
            </Row>
          )}
        </Row>
      ) : (
        <>
          {!compact && (
            <>
              <IconBtn
                icon={PanelLeft}
                size={17}
                box={31}
                label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onPress={collapse}
              />
              <View style={{ width: 1, height: 18, backgroundColor: c.rule }} />
            </>
          )}
          <Row gap={10} flex={1} style={{ paddingLeft: 4 }}>
            <Txt size={13} color={c.sub}>
              Workspace
            </Txt>
            <ChevronRight size={13} color={c.faint} />
            <Txt size={13} w={3}>
              {tab === 'Today' ? 'Dashboard' : tab}
            </Txt>
          </Row>
        </>
      )}
      {mobile && tab === 'Today' && (
        <Press
          label="Home mode"
          onPress={() => open({ kind: 'mode' })}
          hover={c.hover}
          style={{ paddingHorizontal: 8, paddingVertical: 9, borderRadius: 8 }}
        >
          <Row gap={5}>
            <Txt size={12} w={2}>
              {width > 520 && pin === 'Auto' ? 'Auto · ' : ''}
              {mode}
            </Txt>
            <ChevronDown size={13} color={c.faint} />
          </Row>
        </Press>
      )}
      {mobile && (
        <Press
          label="Open StudyOS in a new tab"
          onPress={() => {
            openStudyOS().catch(() => notify('Could not open StudyOS.'));
          }}
          hover={c.hover}
          style={[styles.center, { width: 35, height: 35, borderRadius: 12 }]}
        >
          <Image source={require('./studyos-mark.png')} style={{ width: 21, height: 21, borderRadius: 6 }} />
        </Press>
      )}
      {mobile ? (
        <IconBtn
          icon={Search}
          label="Search SPARK OS"
          box={35}
          onPress={() => open({ kind: 'search' })}
        />
      ) : (
        <>
          <Press
            label="Search SPARK OS"
            onPress={() => open({ kind: 'search' })}
            hover={c.hover}
            style={{
              width: width < 1040 ? 230 : 272,
              borderRadius: 9,
              paddingHorizontal: 10,
              height: 34,
              borderWidth: 1,
              borderColor: c.edge,
              backgroundColor: c.chip,
            }}
          >
            <Row gap={8} flex={1}>
              <Search size={15} color={c.faint} />
              <Txt color={c.sub} style={styles.flex} size={13}>
                Search SPARK OS
              </Txt>
              {Platform.OS === 'web' && (
                <Txt
                  color={c.sub}
                  size={11}
                  w={1}
                  style={{
                    backgroundColor: c.wash,
                    borderColor: c.rule,
                    borderWidth: 1,
                    paddingHorizontal: 5,
                    paddingVertical: 1,
                    borderRadius: 5,
                  }}
                >
                  Ctrl K
                </Txt>
              )}
            </Row>
          </Press>
          <View style={{ width: 1, height: 18, backgroundColor: c.rule }} />
          <Press
            label="View focus streak"
            onPress={() => navigate('Review')}
            style={{ paddingVertical: 6 }}
          >
            <Row gap={6}>
              <Flame size={16} color={c.accent} fill={c.mint} />
              <Txt w={2} size={13}>
                {streak ? `${streak} day streak` : 'Focus streak'}
              </Txt>
            </Row>
          </Press>
        </>
      )}
      <ThemeToggle box={mobile ? 35 : 32} onToggle={() => change((s) => ({ ...s, dark: !s.dark }))} />
      {mobile && (
        <IconBtn
          icon={Settings2}
          size={17}
          box={34}
          label="Settings"
          onPress={() => open({ kind: 'settings' })}
        />
      )}
    </Row>
  );
}
function Header() {
  const { tab, day, today, c, open, mobile, mode, pin, setDay, now, nickname } = useApp();
  const { width } = useWindowDimensions();
  const small = width < 560;
  const hour = new Date(now).getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const heading =
    tab === 'Today'
      ? day === today
        ? `${greeting}${nickname ? ', ' + nickname : ''}`
        : day > today
          ? 'Plan ahead'
          : 'Your day'
      : tab;
  const dateLabel = prettyDay(day, {
    weekday: small ? 'short' : 'long',
    month: small ? 'short' : 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const chooseAdd = () =>
    open({
      kind:
        tab === 'Goals'
          ? 'goal'
          : tab === 'Track'
            ? 'habit'
            : tab === 'Plan'
              ? 'task'
              : tab === 'Roadmap'
                ? 'plan'
                : 'add',
    });
  const action =
    tab === 'Goals'
      ? 'New goal'
      : tab === 'Track'
        ? 'New habit'
        : tab === 'Plan'
          ? 'Add activity'
          : tab === 'Roadmap'
            ? 'New plan'
            : 'Add';
  // Plan and Roadmap have their own date navigation; the day switcher belongs to the rest.
  const dated = tab !== 'Plan' && tab !== 'Roadmap';
  const dateControls = (
    <Row gap={4}>
      <Press label="Go to today" onPress={() => setDay(today)}>
        <Txt w={1} color={c.sub} size={small ? 12 : 13}>
          {dateLabel}
        </Txt>
      </Press>
      <IconBtn
        icon={ChevronLeft}
        size={14}
        box={25}
        label="Previous day"
        onPress={() => setDay(shift(day, -1))}
      />
      <IconBtn
        icon={ChevronRight}
        size={14}
        box={25}
        label="Next day"
        onPress={() => setDay(shift(day, 1))}
      />
    </Row>
  );
  return (
    <Col gap={6}>
      <Row style={styles.between} gap={6}>
        <Col gap={3} flex={1}>
          <Display size={small ? (width < 370 ? 30 : 35) : width < 1050 ? 40 : 48} lines={2}>
            {heading}
          </Display>
          {dated && dateControls}
        </Col>
        <Row gap={small ? 7 : 11}>
          {tab === 'Today' && !mobile && (
            <Press
              label="Home mode"
              onPress={() => open({ kind: 'mode' })}
              hover={c.hover}
              style={{
                borderWidth: 1,
                borderColor: c.edge,
                paddingHorizontal: 12,
                backgroundColor: c.chip,
                borderRadius: 9,
                height: 39,
                justifyContent: 'center',
                boxShadow: c.lift,
              }}
            >
              <Row gap={7}>
                <View style={{ height: 6, width: 6, borderRadius: 4, backgroundColor: c.accent }} />
                <Txt size={13} color={c.ink} w={2}>
                  {pin === 'Auto' ? 'Auto · ' : ''}
                  {mode}
                </Txt>
                <ChevronDown size={14} color={c.sub} />
              </Row>
            </Press>
          )}
          {tab === 'Plan' && (
            <Btn
              title="Busy day"
              icon={Gauge}
              tone="soft"
              small
              onPress={() => open({ kind: 'busy' })}
            />
          )}
          {small ? (
            <IconBtn
              label={tab === 'Plan' ? 'Add scheduled activity' : action}
              icon={Plus}
              color={c.onSolid}
              size={20}
              box={39}
              bg={c.solid}
              onPress={chooseAdd}
            />
          ) : (
            <Btn
              label={tab === 'Plan' ? 'Add scheduled activity' : action}
              title={tab === 'Today' ? 'Add activity' : action}
              icon={Plus}
              onPress={chooseAdd}
              style={{ borderRadius: 9, minHeight: 39, paddingVertical: 8, paddingHorizontal: 14 }}
            />
          )}
        </Row>
      </Row>
      {day !== today && dated && (
        <Row
          style={{
            backgroundColor: c.mint,
            borderRadius: 11,
            paddingHorizontal: 14,
            paddingVertical: 6,
            marginTop: 5,
          }}
        >
          <Txt w={2} size={13} color={c.accent} style={styles.flex}>
            {day > today ? 'Preview day · changes save to this date' : 'Viewing an earlier day'}
          </Txt>
          <Btn title="Back to today" tone="text" small onPress={() => setDay(today)} />
        </Row>
      )}
    </Col>
  );
}

type Bars = {
  hidden: () => boolean;
  set: (hidden: boolean) => void;
  subscribe: (listener: () => void) => () => void;
};
// The hidden flag lives outside React state so scrolling re-renders only the two bars.
function createBars(): Bars {
  let hidden = false;
  const listeners = new Set<() => void>();
  return {
    hidden: () => hidden,
    set(next) {
      if (next === hidden) return;
      hidden = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// A frosted bar that glides away while you scroll down and drifts back when you scroll up.
function Floating({
  bars,
  edge,
  distance,
  onSize,
  scroller,
  style,
  children,
}: {
  bars: Bars;
  edge: 'top' | 'bottom';
  distance: number;
  onSize: (height: number) => void;
  scroller: () => HTMLElement | null;
  style: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const hidden = useSyncExternalStore(bars.subscribe, bars.hidden, bars.hidden);
  const reduced = useReducedMotion();
  const shift = useRef(new Animated.Value(0)).current;
  const node = useRef<React.ComponentRef<typeof View>>(null);
  const offset = edge === 'top' ? -distance : distance;
  useEffect(() => {
    if (Platform.OS === 'web') {
      // While hidden, its buttons leave the tab order and the accessibility tree.
      (node.current as unknown as HTMLElement | null)?.toggleAttribute?.('inert', hidden);
      return;
    }
    const motion = Animated.timing(shift, {
      toValue: hidden ? 1 : 0,
      duration: reduced ? 0 : hidden ? 680 : 560,
      easing: hidden ? Easing.bezier(0.45, 0, 0.2, 1) : Easing.bezier(0.2, 0.75, 0.25, 1),
      useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [hidden, reduced, shift]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // The bar floats above the page, so pass mouse-wheel scrolling through to the page.
    const element = node.current as unknown as HTMLElement | null;
    const forward = (event: WheelEvent) => {
      const page = scroller();
      if (!page || event.ctrlKey) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? page.clientHeight : 1;
      page.scrollBy({ top: event.deltaY * unit, left: 0 });
    };
    element?.addEventListener('wheel', forward, { passive: true });
    return () => element?.removeEventListener('wheel', forward);
  }, [scroller]);
  // The web uses CSS transitions so the compositor animates even while scripts are busy.
  // Leaving is unhurried (ease-in-out, fading across the whole slide); returning eases out.
  const motion =
    Platform.OS === 'web'
      ? [
          { opacity: hidden ? 0 : 1, transform: [{ translateY: hidden ? offset : 0 }] },
          web({
            transitionProperty: 'transform, opacity',
            transitionDuration: reduced ? '0ms' : hidden ? '680ms, 620ms' : '560ms, 420ms',
            transitionTimingFunction: hidden
              ? 'cubic-bezier(.45,0,.2,1), cubic-bezier(.4,0,.6,1)'
              : 'cubic-bezier(.2,.75,.25,1), ease-out',
          }),
        ]
      : {
          opacity: shift.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [
            { translateY: shift.interpolate({ inputRange: [0, 1], outputRange: [0, offset] }) },
          ],
        };
  return (
    <Animated.View
      ref={node}
      aria-hidden={hidden}
      pointerEvents={hidden ? 'none' : 'auto'}
      onLayout={(event: LayoutChangeEvent) => onSize(Math.round(event.nativeEvent.layout.height))}
      style={[style, motion]}
    >
      {children}
    </Animated.View>
  );
}

function Frame() {
  const link = useLink();
  const { c, db, mobile, tab, day, now, open, saveError } = useApp();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { width } = useWindowDimensions();
  const small = width < 570;
  const [collapsed, fold] = useState(false);
  const narrow = width < 1110;
  const padTop = small ? 10 : 12;
  const padX = small ? 15 : width < 1250 ? 22 : 35;
  const spacing = small ? 15 : 19;
  const maxWidth = tab === 'Plan' ? 1460 : 1296;
  const [barHeight, setBarHeight] = useState(48);
  const [navHeight, setNavHeight] = useState(62);
  const bars = useMemo(createBars, []);
  const travel = useRef({ last: 0, distance: 0 });
  const scroller = useCallback(
    () => (scroll.current?.getScrollableNode() as HTMLElement | undefined) ?? null,
    [],
  );
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const state = travel.current;
      const y = contentOffset.y;
      const delta = y - state.last;
      state.last = y;
      // Bars always show near the top; overscroll past the end (iOS bounce) changes nothing.
      if (y < 64) {
        state.distance = 0;
        bars.set(false);
        return;
      }
      if (!delta || y + layoutMeasurement.height > contentSize.height + 1) return;
      // Count travel in one direction so small jitters do not flicker the bars.
      if (delta > 0 !== state.distance > 0) state.distance = 0;
      state.distance += delta;
      if (state.distance > 32) bars.set(true);
      else if (state.distance < -20) bars.set(false);
    },
    [bars],
  );
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    travel.current = { last: 0, distance: 0 };
    bars.set(false);
  }, [tab, day, bars]);
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: c.base }]}>
      <StatusBar style={c.night ? 'light' : 'dark'} />
      <Ambient />
      <Row gap={0} flex={1} style={{ alignItems: 'stretch' }}>
        {!mobile && (narrow || !collapsed) && <Sidebar />}
        <Col flex={1}>
          <ScrollView
            ref={scroll}
            testID="main-scroll"
            style={styles.flex}
            onScroll={onScroll}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Col
              gap={spacing}
              style={{
                maxWidth,
                width: '100%',
                alignSelf: 'center',
                // The floating bars overlay the page, so reserve their space here.
                paddingTop: padTop + barHeight + spacing,
                paddingHorizontal: padX,
                paddingBottom: 32 + (mobile ? navHeight + 10 : 0),
              }}
            >
              <Header />
              {link &&
                (!!link.conflicts.length ||
                  link.status.startsWith('Check') ||
                  link.status.startsWith('Offline') ||
                  link.status.startsWith('Sign in')) && (
                  <Press
                    label="Review sync status"
                    onPress={() => open({ kind: 'settings' })}
                    style={{ padding: 13, borderRadius: 12, backgroundColor: c.peach }}
                  >
                    <Row>
                      <CircleAlert color={c.amber} size={19} />
                      <Txt color={c.amber} w={2} style={styles.flex}>
                        {link.conflicts.length
                          ? 'Two devices changed the same entry. Review in Settings.'
                          : link.status + (link.pending ? ' · Changes pending' : '')}
                      </Txt>
                      <ArrowRight size={17} color={c.amber} />
                    </Row>
                  </Press>
                )}
              {link && tab === 'Today' && !db.goals.length && !db.tasks.length && (
                <Row style={{ padding: 15, borderRadius: 14, backgroundColor: c.mint }}>
                  <Txt w={2} color={c.accent} style={styles.flex}>
                    Begin with your first SPARK goal
                  </Txt>
                  <Btn small title="Create goal" onPress={() => open({ kind: 'goal' })} />
                </Row>
              )}
              {saveError && (
                <Row style={{ padding: 13, borderRadius: 12, backgroundColor: c.rose }}>
                  <CircleAlert color={c.red} size={19} />
                  <Txt color={c.red} w={2} style={styles.flex}>
                    Couldn’t save on this device. Keep this page open and check storage.
                  </Txt>
                </Row>
              )}
              {db.active && (
                <Press
                  label="Open active timer"
                  onPress={() => open({ kind: 'focus' })}
                  style={{ padding: 15, borderRadius: 14, backgroundColor: c.mint }}
                >
                  <Row>
                    <Clock3 color={c.accent} size={20} />
                    <Txt color={c.accent} w={3} lines={1} style={styles.flex}>
                      {db.active.task.title}
                    </Txt>
                    <Txt w={3} color={c.accent}>
                      {mmss(db.active.goalMinutes * 60000 - elapsed(db.active, now))}
                    </Txt>
                    <ArrowRight color={c.accent} size={18} />
                  </Row>
                </Press>
              )}
              <Screens />
              {mobile && (
                <Row gap={6} style={{ justifyContent: 'center' }}>
                  <Smartphone size={14} color={c.sub} />
                  <Txt size={12} color={c.sub}>
                    {link ? `Private account · ${link.status}` : 'Local prototype · Sample data'}
                  </Txt>
                </Row>
              )}
            </Col>
          </ScrollView>
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              alignItems: 'center',
              paddingTop: padTop,
              paddingHorizontal: padX,
            }}
          >
            <Floating
              bars={bars}
              edge="top"
              distance={barHeight + padTop + 28}
              onSize={setBarHeight}
              scroller={scroller}
              style={[
                {
                  width: '100%',
                  maxWidth: maxWidth - padX * 2,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: c.edge,
                  backgroundColor: c.glassBar,
                  boxShadow: c.float,
                },
                frost(22, 180),
                gloss(c),
              ]}
            >
              <Toolbar collapsed={collapsed} collapse={() => fold((v) => !v)} />
            </Floating>
          </View>
          {mobile && (
            <View
              pointerEvents="box-none"
              style={{ position: 'absolute', left: 12, right: 12, bottom: 10 }}
            >
              <Floating
                bars={bars}
                edge="bottom"
                distance={navHeight + 34}
                onSize={setNavHeight}
                scroller={scroller}
                style={[
                  {
                    borderRadius: 24,
                    borderWidth: 1,
                    borderColor: c.edge,
                    backgroundColor: c.glassBar,
                    boxShadow: c.float,
                  },
                  frost(22, 180),
                  gloss(c),
                ]}
              >
                <Nav />
              </Floating>
            </View>
          )}
        </Col>
      </Row>
      <Dialogs />
    </SafeAreaView>
  );
}

function WorkspaceApp(boot: Boot) {
  const [now, tick] = useState(Date.now);
  const today = dateKey(new Date(now));
  const [selected, selectDay] = useState<string | null>(null);
  const day = selected ?? today;
  const [pin, setPin] = useState<Mode>('Auto');
  const [tab, navigate] = useState<Tab>(() =>
    Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hash === '#plan'
      ? 'Plan'
      : Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hash === '#review'
        ? 'Review'
        : 'Today',
  );
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onHash = () => {
      if (window.location.hash === '#plan') navigate('Plan');
      if (window.location.hash === '#review') navigate('Review');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [popup, setPopup] = useState<Dialog | null>(boot.initial.db.active ? { kind: 'focus' } : null);
  const editorOpen = !!popup && !['focus', 'finish', 'settings', 'mode', 'add'].includes(popup.kind);
  const { db, change, saveError, link } = useWorkspace(boot, editorOpen);
  useEffect(() => {
    if (!db.active && (popup?.kind === 'focus' || popup?.kind === 'finish')) setPopup(null);
  }, [db.active, popup]);
  const [toast, notify] = useState('');
  const { width } = useWindowDimensions();
  const mobile = width < 830;
  const { c, veil } = usePalette(db.dark);
  const profileKey = `${boot.scope || 'spark-os:prototype'}:name`;
  const [nickname, name] = useState(boot.scope ? '' : 'Rudra');
  const nameChanged = useRef(false);
  useEffect(() => {
    let active = true;
    readLocal(profileKey)
      .then((saved) => {
        if (active && !nameChanged.current && typeof saved === 'string') name(saved.slice(0, 24));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profileKey]);
  const rename = (value: string) => {
    nameChanged.current = true;
    name(value.trim());
    void writeLocal(profileKey, value.trim()).catch(() =>
      notify('Could not save the display name on this device.'),
    );
  };
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), db.active ? 500 : 15000);
    return () => clearInterval(timer);
  }, [!!db.active]);
  useEffect(() => {
    setPin('Auto');
  }, [today]);
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => notify(''), 2800);
    return () => clearTimeout(timeout);
  }, [toast]);
  const mode = modeFor(db, day, today, new Date(now), pin);
  return (
    <AppContext.Provider
      value={{
        db,
        day,
        today,
        now,
        pin,
        setPin,
        mode,
        // Every edit passes through here, so finishing a calendar block ticks its roadmap item.
        change: (apply) => change((s) => linkItems(s, apply(s))),
        tab,
        // The Today tab always opens on today; other tabs keep the day you were looking at.
        navigate: (next) => {
          if (next === 'Today') selectDay(null);
          navigate(next);
        },
        setDay: (d) => selectDay(d === today ? null : d),
        popup,
        open: (p) => {
          tick(Date.now());
          setPopup(p);
        },
        close: () => setPopup(null),
        notify,
        c,
        veil,
        nickname,
        rename,
        mobile,
        compact: !mobile && width < 1110,
        split: width >= 960,
        wide: width >= 1260,
        saveError,
      }}
    >
      <LinkContext.Provider value={link}>
        <SessionTools>
          <Frame />
        </SessionTools>
      </LinkContext.Provider>
      {!!toast && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: mobile ? 90 : 25,
            alignSelf: 'center',
            backgroundColor: c.solid,
            paddingVertical: 12,
            paddingHorizontal: 20,
            borderRadius: 15,
            maxWidth: '94%',
          }}
        >
          <Txt color={c.onSolid} w={2} style={{ textAlign: 'center' }}>
            {toast}
          </Txt>
        </View>
      )}
      <NativeVeil />
    </AppContext.Provider>
  );
}

export default function App() {
  const [ready, fontError] = useFonts(fonts);
  useEffect(() => {
    settleSplash();
  }, []);
  return (
    <SafeAreaProvider>
      {ready || fontError ? <Gate component={WorkspaceApp} /> : <Splash />}
    </SafeAreaProvider>
  );
}
