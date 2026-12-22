import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  LockKeyhole,
  Minus,
  Pencil,
  Play,
  Plus,
  Redo2,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react-native';
import {
  calendarMove,
  clock,
  dateKey,
  duration,
  hourMinute,
  localDate,
  locked,
  prettyDay,
  shift,
  shortDay,
  slotError,
  upsert,
  validDate,
  type Task,
  type Workspace,
} from './model';
import {
  Btn,
  Card,
  Col,
  entrance,
  Field,
  frost,
  gloss,
  IconBtn,
  Line,
  Pill,
  Press,
  Row,
  Txt,
  useApp,
  useReducedMotion,
  styles,
  type Colors,
} from './ui';
import { useTiming } from './prefs';
import { DraftPanel } from './draft-week';

type ViewName = 'Day' | '3 days' | '5 days' | 'Week' | 'Month' | 'Agenda';
type Position = { x: number; y: number };
type Motion = 'move' | 'resize' | 'create';
type Drag = {
  kind: Motion;
  item: Task;
  column: number;
  anchor: Position;
  scrollY: number;
  offset: number;
  draft: boolean;
  moved: boolean;
  preview: Task;
  error: string;
};
type Snapshot = { tasks: Task[]; drafts: Task[] };
type History = { before: Snapshot; after: Snapshot };
type Palette = { paper: string; ink: string; edge: string };
const pad = 13;
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const span = (t: Task) =>
  `${clock(t.time)} – ${t.time + t.minutes === 1440 ? '12:00 AM' : clock(t.time + t.minutes)}`;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayRange(day: string, view: ViewName) {
  const dow = localDate(day).getDay();
  const start =
    view === 'Week'
      ? shift(day, -dow)
      : view === '5 days'
        ? shift(day, dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow)
        : day;
  const length = view === 'Week' ? 7 : view === '5 days' ? 5 : view === '3 days' ? 3 : 1;
  return Array.from({ length }, (_, i) => shift(start, i));
}
function rangeTitle(days: string[], view: ViewName) {
  const a = days[0],
    b = days[days.length - 1];
  if (view === 'Month') return prettyDay(a, { month: 'long', year: 'numeric' });
  if (a === b) return prettyDay(a, { month: 'short', day: 'numeric', year: 'numeric' });
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  const first = sameYear
    ? shortDay(a)
    : prettyDay(a, { month: 'short', day: 'numeric', year: 'numeric' });
  const last = a.slice(0, 7) === b.slice(0, 7) ? String(Number(b.slice(-2))) : shortDay(b);
  return `${first} – ${last}, ${b.slice(0, 4)}`;
}
function colours(c: Colors, s: Workspace, t: Task): Palette {
  if (t.done) return { paper: c.wash, ink: c.sub, edge: c.faint };
  const index = s.goals.findIndex((g) => g.id === t.goal);
  const tint =
    t.tint ?? (!t.goal ? 'Blue' : (['Coral', 'Iris', 'Mint', 'Gold'] as const)[Math.max(index, 0) % 4]);
  const light = {
    Mint: ['#e2ede4', '#345440', '#618d70'],
    Iris: ['#eee9f3', '#614779', '#9474ad'],
    Coral: ['#fae5d8', '#823e23', '#c46e41'],
    Blue: ['#e7edf5', '#375372', '#6c89ac'],
    Gold: ['#fbefd7', '#784b1b', '#c38b3e'],
  };
  const dark = {
    Mint: ['#2a4033', '#c6e3cc', '#8dbe9c'],
    Iris: ['#3c3045', '#e0c8ed', '#be97d8'],
    Coral: ['#503124', '#ffd3ae', '#eb9c6c'],
    Blue: ['#283847', '#c8e0f7', '#93b9e0'],
    Gold: ['#493720', '#ffe2ae', '#daa657'],
  };
  const [paper, ink, edge] = (c.night ? dark : light)[tint] ?? light.Mint;
  return { paper, ink, edge };
}

// The same geometry drives mouse, stylus and touch. Capture remains on the source
// block while a separate, non-interactive ghost moves between day columns.
type GripProps = {
  kind: Motion;
  label: string;
  title?: string;
  testId: string;
  disabled?: boolean;
  begin: (point: Position, offset: number) => void;
  drag: (point: Position) => void;
  end: (cancel?: boolean) => void;
  tap: () => void;
};
function Grip({ kind, label, title, testId, disabled, begin, drag, end, tap }: GripProps) {
  const pointer = useRef<number | null>(null);
  const isSlot = kind === 'create';
  if (Platform.OS === 'web') {
    return React.createElement('div', {
      role: 'button',
      tabIndex: 0,
      'aria-label': label,
      'data-testid': testId,
      title,
      style: {
        position: 'absolute',
        inset: 0,
        touchAction: isSlot ? 'pan-y' : 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        cursor: disabled ? 'pointer' : kind === 'resize' ? 'ns-resize' : isSlot ? 'crosshair' : 'grab',
      },
      onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0 || !event.isPrimary) return;
        const el = event.currentTarget;
        const rect = el.getBoundingClientRect();
        el.setPointerCapture(event.pointerId);
        pointer.current = event.pointerId;
        begin({ x: event.clientX, y: event.clientY }, event.clientY - rect.top);
      },
      onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
        if (pointer.current === event.pointerId) drag({ x: event.clientX, y: event.clientY });
      },
      onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => {
        if (pointer.current !== event.pointerId) return;
        pointer.current = null;
        end();
      },
      onLostPointerCapture: () => {
        if (pointer.current !== null) {
          pointer.current = null;
          end(true);
        }
      },
      onPointerCancel: () => {
        pointer.current = null;
        end(true);
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          tap();
        }
        if (event.key === 'Escape') {
          pointer.current = null;
          end(true);
        }
      },
    });
  }
  const point = (event: GestureResponderEvent) => ({
    x: event.nativeEvent.pageX,
    y: event.nativeEvent.pageY,
  });
  const fill = { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 };
  if (isSlot)
    return (
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        style={fill}
        onPress={(event) => {
          begin(point(event), event.nativeEvent.locationY);
          end();
        }}
      />
    );
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testId}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={tap}
      style={fill}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(event) => begin(point(event), event.nativeEvent.locationY)}
      onResponderMove={(event) => drag(point(event))}
      onResponderRelease={() => end()}
      onResponderTerminationRequest={() => false}
      onResponderTerminate={() => end(true)}
    />
  );
}

function Block({
  item,
  draft,
  width,
  height,
  ghost,
  error,
  hidden,
  grip,
  fade,
}: {
  item: Task;
  draft: boolean;
  width: number;
  height: number;
  ghost?: boolean;
  error?: boolean;
  hidden?: boolean;
  grip?: (mode: Motion) => GripProps;
  fade?: boolean;
}) {
  const { c, db } = useApp();
  const palette = colours(c, db, item);
  const inactive = locked(db, item);
  const tiny = height < 36;
  const padX = width < 98 ? 4 : 7;
  const timeRange =
    width < 120
      ? `${hourMinute(item.time)}–${hourMinute(item.time + item.minutes)}`
      : span(item).replace(/ (AM|PM) – (.*) \1$/, '–$2 $1');
  const tint = error ? c.red : palette.ink;
  return (
    <View
      style={{
        width,
        height,
        borderRadius: 9,
        overflow: 'hidden',
        backgroundColor: error ? c.rose : palette.paper,
        borderWidth: draft || ghost ? 1.5 : 0,
        borderStyle: draft && !ghost ? 'dashed' : 'solid',
        borderColor: error ? c.red : palette.edge,
        opacity: fade ? 0.3 : hidden ? 0.52 : 1,
        paddingHorizontal: padX,
        paddingVertical: tiny ? 1 : 5,
        justifyContent: tiny ? 'center' : 'flex-start',
      }}
    >
      {item.done &&
        Array.from({ length: Math.ceil((width + height) / 8) }, (_, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -height * 0.3,
              height: height * 1.6,
              left: i * 8 - height * 0.5,
              width: 1,
              backgroundColor: c.faint,
              opacity: 0.14,
              transform: [{ rotate: '38deg' }],
            }}
          />
        ))}
      <Row gap={2}>
        <Txt
          w={3}
          size={width < 110 ? 11 : 12.5}
          color={tint}
          lines={height > 69 ? 2 : 1}
          style={{
            flex: 1,
            lineHeight: width < 110 ? 14 : 16,
            textDecorationLine: item.done ? 'line-through' : 'none',
          }}
        >
          {hidden ? 'Reserved' : item.title}
        </Txt>
        {item.fixed && !item.done && <LockKeyhole size={11} color={tint} />}
        {item.done && <Check size={12} color={tint} />}
      </Row>
      {!tiny && height >= 40 && (
        <Txt
          size={width < 115 ? 10 : 11.5}
          color={tint}
          lines={1}
          style={{ lineHeight: 14, marginTop: 1 }}
        >
          {timeRange}
        </Txt>
      )}
      {height > 54 && !inactive && (
        <View
          style={{
            position: 'absolute',
            right: 7,
            bottom: 6,
            width: 8,
            height: 8,
            borderRadius: 8,
            backgroundColor: palette.edge,
          }}
        />
      )}
      {!ghost && grip && <Grip {...grip('move')} />}
      {!ghost && grip && !inactive && !hidden && (
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            left: '20%',
            right: '20%',
            height: Math.min(14, height * 0.38),
            alignItems: 'center',
            justifyContent: 'flex-end',
          }}
        >
          <View
            pointerEvents="none"
            style={{
              width: height < 30 ? 14 : 22,
              height: 3,
              backgroundColor: tint,
              opacity: 0.5,
              borderRadius: 3,
              marginBottom: 2,
            }}
          />
          <Grip {...grip('resize')} />
        </View>
      )}
    </View>
  );
}

type GridProps = {
  days: string[];
  columns: Task[];
  drafts: Task[];
  hour: number;
  filter: string;
  select: (item: Task) => void;
  move: (item: Task, draft: boolean) => void;
  chooseDay: (d: string) => void;
};
function WeekGrid({ days, columns, drafts, hour, filter, select, move, chooseDay }: GridProps) {
  const { db, c, day, today, now, open, notify, mobile } = useApp();
  const { height: winH, width: winW } = useWindowDimensions();
  const rail = mobile ? 44 : 66;
  const [available, size] = useState(0);
  const width = (available - rail) / days.length;
  const gridHeight = hour * 24;
  const viewport = Math.max(350, Math.min(780, winH - (mobile ? 340 : 295)));
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollY = useRef(0);
  const action = useRef<Drag | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [touchLock, setTouchLock] = useState(false);
  const stamp = new Date(now);
  const current = stamp.getHours() * 60 + stamp.getMinutes();
  function jump(minute: number) {
    const y = clamp((minute * hour) / 60, 0, Math.max(0, gridHeight + 2 * pad - viewport));
    scrollY.current = y;
    scroll.current?.scrollTo({ y, animated: false });
  }
  useEffect(() => {
    if (!available) return;
    const first = columns.reduce((min, t) => Math.min(min, t.time), db.wake);
    const timer = setTimeout(() => jump(Math.max(0, Math.floor(first / 60) * 60)), 30);
    return () => clearTimeout(timer);
  }, [available, days[0], days.length, hour, db.wake]);
  const isDraft = (t: Task) => drafts.some((d) => d.id === t.id);
  const isHidden = (t: Task) =>
    (filter === 'Goals' && !t.goal) || (filter === 'Responsibilities' && !!t.goal);
  const add = (slot: Task) =>
    open({
      kind: 'task',
      day: slot.day,
      time: slot.time,
      minutes: slot.minutes,
      goal: filter === 'Responsibilities' ? '' : undefined,
    });
  function track(point: Position) {
    const a = action.current;
    if (!a) return;
    const dx = point.x - a.anchor.x,
      dy = point.y - a.anchor.y;
    if (!a.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    a.moved = true;
    if (locked(db, a.item) || (isHidden(a.item) && a.kind !== 'create')) return;
    const originalY = a.kind === 'resize' ? a.item.time + a.item.minutes : a.item.time;
    const cursor = pad + (originalY * hour) / 60 + a.offset + dy - a.scrollY;
    if (cursor < 12 && dy < 0) jump(((scrollY.current - 10) * 60) / hour);
    if (cursor > viewport - 15 && dy > 0) jump(((scrollY.current + 10) * 60) / hour);
    const minutes = ((dy + scrollY.current - a.scrollY) * 60) / hour;
    const index = clamp(a.column + Math.round(dx / width), 0, days.length - 1);
    let target = calendarMove(a.item, days[index], minutes, a.kind === 'resize');
    if (a.kind === 'create') {
      const end = clamp(a.item.time + Math.round(minutes / 15) * 15, 0, 1440);
      target = {
        ...a.item,
        time: Math.min(a.item.time, end),
        minutes: Math.max(15, Math.abs(end - a.item.time)),
      };
    }
    const conflict = slotError([...db.tasks, ...drafts], target, a.item.id);
    a.preview = target;
    a.error = conflict;
    setDrag({ ...a });
  }
  function finish(cancel = false) {
    const a = action.current;
    action.current = null;
    setDrag(null);
    setTouchLock(false);
    if (!a || cancel) return;
    if (a.kind !== 'create' && !a.moved) {
      select(a.item);
      return;
    }
    if (locked(db, a.item)) {
      notify('Fixed, active and completed blocks stay in place.');
      return;
    }
    if (a.kind !== 'create' && isHidden(a.item)) {
      notify('Change the filter to move this block.');
      return;
    }
    if (a.error) {
      notify(a.error);
      return;
    }
    if (a.kind === 'create') {
      add(a.preview);
      return;
    }
    if (
      a.preview.day === a.item.day &&
      a.preview.time === a.item.time &&
      a.preview.minutes === a.item.minutes
    )
      return;
    move(a.preview, a.draft);
  }
  const starting = (kind: Motion, column: number, item?: Task): GripProps => {
    const disabled = !!item && (locked(db, item) || isHidden(item));
    const describe = item
      ? `${item.title} · ${shortDay(item.day)} · ${span(item)}`
      : `Add activity ${days[column]}`;
    return {
      kind,
      disabled,
      label: kind === 'resize' ? `Resize ${item?.title}` : describe,
      title: describe,
      testId: `${kind}-${item?.id ?? days[column]}`,
      begin: (anchor, offset) => {
        const time = clamp(Math.floor((offset / hour) * 4) * 15, 0, 1425);
        const t = item ?? {
          id: 'new',
          title: 'New activity',
          day: days[column],
          time,
          minutes: Math.min(30, 1440 - time),
          goal: '',
          step: '',
          question: '',
          fixed: false,
          done: false,
        };
        action.current = {
          item: t,
          column,
          kind,
          anchor,
          offset: kind === 'move' ? offset : 0,
          scrollY: scrollY.current,
          draft: isDraft(t),
          moved: false,
          preview: t,
          error: '',
        };
        if (Platform.OS !== 'web' && kind !== 'create') setTouchLock(true);
      },
      drag: track,
      end: finish,
      tap: () => (item ? select(item) : open({ kind: 'task', day: days[column] })),
    };
  };
  const heightOf = (t: Task) => Math.max(16, (t.minutes * hour) / 60 - 3);
  const indent = mobile ? 2 : 4;
  return (
    <View
      onLayout={(event) => size(event.nativeEvent.layout.width)}
      style={{ borderTopWidth: 1, borderColor: c.rule }}
    >
      <Row gap={0} style={{ borderColor: c.rule, borderBottomWidth: 1 }}>
        <Press
          label="Jump to current time"
          onPress={() => jump(current - 75)}
          style={[styles.center, { width: rail }]}
        >
          <Clock3 color={c.faint} size={16} />
        </Press>
        {days.map((d) => {
          const active = d === today;
          return (
            <Press
              key={d}
              label={`Open ${prettyDay(d)}`}
              onPress={() => chooseDay(d)}
              hover={c.wash}
              style={{
                flex: 1,
                borderLeftWidth: 1,
                borderColor: c.rule,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                flexDirection: 'row',
                backgroundColor: d === day ? c.wash : c.paper,
                height: 51,
              }}
            >
              <Txt w={2} size={mobile ? 12 : 13} color={active ? c.ink : c.sub}>
                {weekdays[localDate(d).getDay()]}
              </Txt>
              <View
                style={[
                  styles.center,
                  {
                    width: 26,
                    height: 26,
                    borderRadius: 14,
                    backgroundColor: active ? '#a95832' : 'transparent',
                  },
                ]}
              >
                <Txt size={14} w={3} color={active ? 'white' : c.ink}>
                  {Number(d.slice(-2))}
                </Txt>
              </View>
            </Press>
          );
        })}
      </Row>
      <ScrollView
        ref={scroll}
        nestedScrollEnabled
        scrollEnabled={!touchLock}
        scrollEventThrottle={16}
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
        showsVerticalScrollIndicator={false}
        style={{
          height: viewport,
          flexGrow: 0,
          flexShrink: 0,
          ...(Platform.OS === 'web' ? { overscrollBehavior: 'contain' as any } : {}),
        }}
      >
        <View style={{ height: gridHeight + pad * 2, paddingTop: pad }}>
          {Array.from({ length: 25 }, (_, i) => (
            <View
              key={i}
              style={{ position: 'absolute', top: pad + i * hour - 8, left: 0, width: rail - 7 }}
            >
              <Txt
                color={c.sub}
                size={mobile ? 10 : 11.5}
                w={1}
                style={{ textAlign: 'right', lineHeight: 16 }}
              >
                {hourLabel(i % 24)}
              </Txt>
            </View>
          ))}
          {width > 0 && (
            <View style={{ marginLeft: rail, height: gridHeight }}>
              {days.map((d, i) => (
                <View
                  key={d}
                  style={{
                    position: 'absolute',
                    height: gridHeight,
                    left: i * width,
                    width,
                    borderLeftWidth: 1,
                    borderColor: c.rule,
                    backgroundColor: d === today ? (c.night ? '#29231f' : '#faf8f4') : c.paper,
                  }}
                >
                  <View
                    style={{ height: (db.wake * hour) / 60, backgroundColor: c.wash, opacity: 0.55 }}
                  />
                  <View
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      height: ((1440 - db.bed) * hour) / 60,
                      left: 0,
                      right: 0,
                      backgroundColor: c.wash,
                      opacity: 0.55,
                    }}
                  />
                  <Grip {...starting('create', i)} />
                </View>
              ))}
              {Array.from({ length: 49 }, (_, half) => (
                <View
                  key={half}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: (half * hour) / 2,
                    left: 0,
                    right: 0,
                    height: 1,
                    backgroundColor: c.rule,
                    opacity: half % 2 ? 0.45 : 1,
                  }}
                />
              ))}
              {columns.map((item) => {
                const i = days.indexOf(item.day);
                if (i < 0) return null;
                return (
                  <View
                    key={item.id}
                    style={{
                      position: 'absolute',
                      top: (item.time * hour) / 60 + 1,
                      left: i * width + indent,
                    }}
                  >
                    <Block
                      item={item}
                      width={width - indent * 2}
                      height={heightOf(item)}
                      draft={isDraft(item)}
                      hidden={isHidden(item)}
                      fade={drag?.item.id === item.id}
                      grip={(kind) => starting(kind, i, item)}
                    />
                  </View>
                );
              })}
              {days.includes(today) && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: days.indexOf(today) * width,
                    width,
                    top: (current * hour) / 60,
                    height: 1.5,
                    backgroundColor: '#c97648',
                  }}
                >
                  <View
                    style={{
                      position: 'absolute',
                      left: -3,
                      top: -3,
                      width: 8,
                      height: 8,
                      borderRadius: 5,
                      backgroundColor: '#c97648',
                    }}
                  />
                </View>
              )}
              {drag && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: (drag.preview.time * hour) / 60,
                    left: width * days.indexOf(drag.preview.day) + indent,
                  }}
                >
                  <Block
                    item={drag.preview}
                    width={width - indent * 2}
                    height={heightOf(drag.preview)}
                    ghost
                    draft={drag.draft}
                    error={!!drag.error}
                  />
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>
      {!!drag && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: 8,
            alignSelf: 'center',
            maxWidth: winW * 0.84,
            backgroundColor: drag.error ? '#9e3535' : '#34302a',
            borderRadius: 11,
            paddingHorizontal: 15,
            paddingVertical: 8,
          }}
        >
          <Txt color="white" w={3} size={13}>
            {drag.error ||
              `${shortDay(drag.preview.day)} · ${span(drag.preview)} · ${duration(drag.preview.minutes)}`}
          </Txt>
        </View>
      )}
    </View>
  );
}

function MonthGrid({
  items,
  chooseDay,
  drafts,
}: {
  items: Task[];
  chooseDay: (d: string) => void;
  drafts: Task[];
}) {
  const { day, today, c, db, mobile } = useApp();
  const first = day.slice(0, 7) + '01';
  const start = shift(first, -localDate(first).getDay());
  const last = localDate(first);
  last.setMonth(last.getMonth() + 1, 0);
  const rows = Math.ceil((last.getDate() + localDate(first).getDay()) / 7);
  return (
    <Col>
      <Row gap={0}>
        {weekdays.map((n) => (
          <Txt
            key={n}
            w={2}
            color={c.sub}
            size={13}
            style={{ flex: 1, textAlign: 'center', paddingVertical: 11 }}
          >
            {n}
          </Txt>
        ))}
      </Row>
      {Array.from({ length: rows }, (_, r) => (
        <Row key={r} gap={0}>
          {weekdays.map((_, i) => {
            const d = shift(start, r * 7 + i);
            const tasks = items.filter((t) => t.day === d).sort((a, b) => a.time - b.time);
            return (
              <Press
                key={d}
                label={`Open ${prettyDay(d)}`}
                onPress={() => chooseDay(d)}
                hover={c.wash}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: mobile ? 69 : 105,
                  borderTopWidth: 1,
                  borderLeftWidth: i ? 1 : 0,
                  borderColor: c.rule,
                  padding: mobile ? 3 : 7,
                  backgroundColor: d === day ? c.wash : c.paper,
                }}
              >
                <View
                  style={[
                    styles.center,
                    {
                      width: 23,
                      height: 23,
                      borderRadius: 14,
                      backgroundColor: d === today ? '#a95832' : 'transparent',
                    },
                  ]}
                >
                  <Txt
                    size={13}
                    w={3}
                    color={d === today ? 'white' : d.slice(0, 7) === day.slice(0, 7) ? c.ink : c.faint}
                  >
                    {Number(d.slice(-2))}
                  </Txt>
                </View>
                <View
                  style={{
                    gap: 3,
                    flexDirection: mobile ? 'row' : 'column',
                    flexWrap: mobile ? 'wrap' : 'nowrap',
                    marginTop: 4,
                  }}
                >
                  {tasks.slice(0, mobile ? 4 : 2).map((t) => {
                    const tone = colours(c, db, t);
                    return (
                      <View
                        key={t.id}
                        style={{
                          height: mobile ? 7 : 20,
                          width: mobile ? 7 : undefined,
                          borderRadius: 5,
                          backgroundColor: mobile ? tone.edge : tone.paper,
                          paddingHorizontal: mobile ? 0 : 4,
                        }}
                      >
                        {!mobile && (
                          <Txt size={11} w={2} lines={1} color={tone.ink}>
                            {drafts.includes(t) ? '· ' : ''}
                            {t.title}
                          </Txt>
                        )}
                      </View>
                    );
                  })}
                </View>
                {tasks.length > (mobile ? 4 : 2) && (
                  <Txt size={11} color={c.sub}>
                    +{tasks.length - (mobile ? 4 : 2)}
                  </Txt>
                )}
              </Press>
            );
          })}
        </Row>
      ))}
    </Col>
  );
}

function Overlay({
  title,
  children,
  dismiss,
}: {
  title: string;
  children: React.ReactNode;
  dismiss: () => void;
}) {
  const { c } = useApp();
  const { height } = useWindowDimensions();
  const motion = !useReducedMotion() && entrance;
  return (
    <Modal transparent visible onRequestClose={dismiss}>
      <View style={[styles.center, { flex: 1, padding: 17 }]}>
        <Pressable
          accessibilityLabel="Dismiss calendar details"
          onPress={dismiss}
          style={[
            {
              position: 'absolute',
              inset: 0,
              backgroundColor: c.night ? 'rgba(8,6,5,.54)' : 'rgba(38,27,19,.34)',
            },
            frost(6, 115),
            motion && motion.fade,
          ]}
        />
        <ScrollView
          style={[
            {
              maxWidth: 440,
              width: '100%',
              maxHeight: height * 0.87,
              flexGrow: 0,
              backgroundColor: c.glassSheet,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: c.edge,
              boxShadow: c.float,
            },
            frost(30, 180),
            gloss(c),
            motion && motion.pop,
          ]}
          contentContainerStyle={{ padding: 21, gap: 16 }}
          keyboardShouldPersistTaps="handled"
        >
          <Row>
            <Txt style={{ flex: 1 }} size={20} w={3}>
              {title}
            </Txt>
            <IconBtn icon={X} label="Close details" onPress={dismiss} />
          </Row>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

export default function CalendarBoard({ children }: { children: React.ReactNode }) {
  const { c, mobile, db, day, today, open, change, setDay, now, notify } = useApp();
  const studyos = useTiming().timing === 'studyos';
  const { width: windowWidth } = useWindowDimensions();
  const phone = windowWidth < 630;
  const [selection, setView] = useState<ViewName>(phone ? '3 days' : 'Week');
  const view = phone && (selection === 'Week' || selection === '5 days') ? '3 days' : selection;
  const [drafts, setDrafts] = useState<Task[]>([]);
  const [selected, pick] = useState<Task | null>(null);
  const [filter, filterBy] = useState('All');
  const [undo, past] = useState<History[]>([]);
  const [redo, future] = useState<History[]>([]);
  const [hour, zoom] = useState(80);
  const [jumpTo, jump] = useState<string | null>(null);
  const days = dayRange(day, view);
  const grid = view !== 'Month' && view !== 'Agenda';
  const all = [...db.tasks, ...drafts];
  const columns = all.filter((t) => days.includes(t.day));
  const snapshot = { tasks: db.tasks, drafts };
  const previous = undo[undo.length - 1];
  const following = redo[redo.length - 1];
  const canUndo = previous?.after.tasks === db.tasks && previous.after.drafts === drafts;
  const canRedo = following?.before.tasks === db.tasks && following.before.drafts === drafts;
  const selectedDraft = !!selected && drafts.some((t) => t.id === selected.id);
  const apply = (state: Snapshot) => {
    if (state.tasks !== db.tasks) change((s) => ({ ...s, tasks: state.tasks }));
    setDrafts(state.drafts);
  };
  const record = (tasks: Task[], proposals: Task[]) => {
    const after = { tasks, drafts: proposals };
    past([...(canUndo ? undo.slice(-19) : []), { before: snapshot, after }]);
    future([]);
    apply(after);
  };
  function back() {
    if (!canUndo) return;
    past(undo.slice(0, -1));
    future([...redo, previous]);
    apply(previous.before);
  }
  function forward() {
    if (!canRedo) return;
    future(redo.slice(0, -1));
    past([...undo, following]);
    apply(following.after);
  }
  const move = (item: Task, draft: boolean) => {
    if (draft) record(db.tasks, upsert(drafts, item));
    else record(upsert(db.tasks, item), drafts);
    notify(`${draft ? 'Draft' : 'Plan'} · ${shortDay(item.day)}, ${span(item)}`);
  };
  const chooseDay = (d: string) => {
    setDay(d);
    setView('Day');
  };
  const page = (direction: number) => {
    if (view === 'Month') {
      const start = localDate(day.slice(0, 7) + '01');
      start.setMonth(start.getMonth() + direction);
      setDay(dateKey(start));
    } else if (view === '5 days') setDay(shift(days[0], direction * 7));
    else setDay(shift(day, direction * days.length));
  };
  // Draft week opens a planner that asks for this week's study windows before drafting.
  const proposedView: ViewName = grid ? view : phone ? '3 days' : 'Week';
  const [planning, setPlanning] = useState(false);
  function drafted(generated: Task[], unplaced: Array<{ title: string; count: number }>) {
    setPlanning(false);
    filterBy('All');
    setView(proposedView);
    record(db.tasks, generated);
    const missing = unplaced.reduce((n, u) => n + u.count, 0);
    notify(
      missing
        ? `${generated.length} blocks drafted · ${missing} didn’t fit (${unplaced.map((u) => u.title).join(', ')})`
        : `${generated.length} blocks drafted · move any, then accept`,
    );
  }
  function accept(items: Task[]) {
    const merged = db.tasks.slice();
    for (const t of items) {
      const err = slotError(merged, t);
      if (err || db.busy[t.day]) {
        notify(err || 'Move this suggestion off a protected busy day.');
        return;
      }
      merged.push(t);
    }
    record(
      merged,
      drafts.filter((t) => !items.includes(t)),
    );
    notify(items.length === 1 ? 'Block added to your plan' : `${items.length} activities added`);
  }
  const views: ViewName[] = phone
    ? ['Day', '3 days', 'Month', 'Agenda']
    : ['Day', '5 days', 'Week', 'Month', 'Agenda'];
  const RangeControl = (
    <Row gap={3}>
      <IconBtn label="Previous range" size={17} box={31} icon={ChevronLeft} onPress={() => page(-1)} />
      <Press label="Jump to a date" onPress={() => jump(day)}>
        <Txt size={phone ? 15 : 18} w={3}>
          {rangeTitle(days, view)}
        </Txt>
      </Press>
      <IconBtn label="Next range" size={17} box={31} icon={ChevronRight} onPress={() => page(1)} />
      <Btn
        small
        tone="line"
        title="Today"
        label="Calendar today"
        onPress={() => {
          if (view === '5 days' && [0, 6].includes(localDate(today).getDay())) setView('Week');
          setDay(today);
        }}
      />
    </Row>
  );
  return (
    <Col gap={13}>
      <Row gap={9} style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {RangeControl}
        <Row
          gap={3}
          style={{
            padding: 4,
            borderRadius: 13,
            backgroundColor: c.chip,
            borderWidth: 1,
            borderColor: c.edge,
          }}
        >
          {views.map((name) => (
            <Press
              label={`${name} view`}
              key={name}
              onPress={() => {
                setView(name);
                if (name === '5 days' && !dayRange(day, name).includes(day))
                  setDay(dayRange(day, name)[0]);
              }}
              style={{
                paddingVertical: 7,
                paddingHorizontal: phone ? 9 : 13,
                borderRadius: 9,
                backgroundColor: name === view ? c.mint : undefined,
              }}
            >
              <Txt size={13} w={name === view ? 3 : 2} color={name === view ? c.accent : c.sub}>
                {name}
              </Txt>
            </Press>
          ))}
        </Row>
        {!drafts.length && !planning && view !== 'Agenda' && (
          <Btn
            title={
              grid && days.length === 1
                ? 'Draft day'
                : grid && days.length === 3
                  ? 'Draft plan'
                  : 'Draft week'
            }
            icon={Sparkles}
            tone="soft"
            small={mobile}
            onPress={() => setPlanning(true)}
          />
        )}
      </Row>
      {planning && !drafts.length && (
        <DraftPanel
          dates={dayRange(day, proposedView)}
          onDraft={drafted}
          onClose={() => setPlanning(false)}
        />
      )}
      {drafts.length > 0 && (
        <Row
          gap={9}
          style={{ flexWrap: 'wrap', padding: 13, borderRadius: 15, backgroundColor: c.mint }}
        >
          <Sparkles color={c.accent} size={19} />
          <Col flex={1} style={{ minWidth: phone ? 210 : 170 }}>
            <Txt w={3} color={c.accent}>
              {drafts.length} goal-based suggestions
            </Txt>
            <Txt color={c.sub} size={12}>
              {phone
                ? 'Move dashed blocks before accepting.'
                : 'Dashed blocks are a preview. Move or select them before accepting.'}
            </Txt>
          </Col>
          <Row gap={14} style={{ justifyContent: 'flex-end', width: phone ? '100%' : undefined }}>
            <Btn title="Discard draft" tone="text" small onPress={() => record(db.tasks, [])} />
            <Btn title="Accept all" icon={Check} small onPress={() => accept(drafts)} />
          </Row>
        </Row>
      )}
      {db.busy[day] && view !== 'Agenda' && <Pill>Busy day · minimums protected</Pill>}
      {view === 'Agenda' ? (
        children
      ) : (
        <Card gap={0} style={{ padding: 0, overflow: 'hidden' }}>
          <Row
            gap={5}
            style={{ paddingVertical: 9, paddingHorizontal: phone ? 10 : 17, flexWrap: 'wrap' }}
          >
            {grid &&
              ['All', 'Goals', 'Responsibilities'].map((name) => (
                <Press
                  key={name}
                  label={`Filter ${name}`}
                  onPress={() => filterBy(name)}
                  hover={c.wash}
                  style={{
                    paddingVertical: 7,
                    paddingHorizontal: phone ? 6 : 10,
                    borderRadius: 10,
                    backgroundColor: filter === name ? c.wash : undefined,
                  }}
                >
                  <Row gap={5}>
                    {name !== 'All' && (
                      <View
                        style={{
                          backgroundColor: name === 'Goals' ? c.accent : c.blue,
                          width: 7,
                          height: 7,
                          borderRadius: 7,
                        }}
                      />
                    )}
                    <Txt
                      w={filter === name ? 3 : 1}
                      size={phone ? 11.5 : 13}
                      color={filter === name ? c.ink : c.sub}
                    >
                      {name}
                    </Txt>
                  </Row>
                </Press>
              ))}
            <View style={styles.flex} />
            {grid && !mobile && (
              <>
                <Txt color={c.faint} size={12}>
                  15 min snap
                </Txt>
                <View style={{ marginHorizontal: 7, backgroundColor: c.rule, width: 1, height: 17 }} />
                <IconBtn
                  label="Zoom out"
                  box={32}
                  disabled={hour <= 56}
                  icon={Minus}
                  onPress={() => zoom((h) => Math.max(56, h - 12))}
                />
                <IconBtn
                  label="Zoom in"
                  box={32}
                  disabled={hour >= 128}
                  icon={Plus}
                  onPress={() => zoom((h) => Math.min(128, h + 12))}
                />
                <View style={{ marginHorizontal: 7, backgroundColor: c.rule, width: 1, height: 17 }} />
              </>
            )}
            <IconBtn
              label="Undo calendar change"
              icon={Undo2}
              box={30}
              size={16}
              disabled={!canUndo}
              onPress={back}
            />
            <IconBtn
              label="Redo calendar change"
              icon={Redo2}
              box={30}
              size={16}
              disabled={!canRedo}
              onPress={forward}
            />
          </Row>
          {grid ? (
            <WeekGrid
              days={days}
              columns={columns}
              drafts={drafts}
              hour={hour}
              filter={filter}
              select={pick}
              move={move}
              chooseDay={chooseDay}
            />
          ) : (
            <MonthGrid items={all} drafts={drafts} chooseDay={chooseDay} />
          )}
          <Line />
          <Row
            gap={8}
            style={{
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              paddingHorizontal: 16,
              paddingVertical: 12,
            }}
          >
            <Txt size={12} color={c.sub}>
              {grid
                ? 'Drag to move · pull the bottom edge to resize · select open time to add'
                : 'Select a day to open its schedule.'}
            </Txt>
            <Press label="Edit routine" onPress={() => open({ kind: 'settings' })}>
              <Txt w={2} size={12} color={c.accent}>
                Routine · {clock(db.wake)} – {clock(db.bed)}
              </Txt>
            </Press>
          </Row>
        </Card>
      )}
      {jumpTo !== null && (
        <Overlay title="Jump to a date" dismiss={() => jump(null)}>
          <Field label="Date · YYYY-MM-DD" value={jumpTo} onChangeText={jump} />
          <Btn
            title="Show date"
            disabled={!validDate(jumpTo)}
            onPress={() => {
              if (view === '5 days' && !dayRange(jumpTo, view).includes(jumpTo)) setView('Week');
              setDay(jumpTo);
              jump(null);
            }}
          />
        </Overlay>
      )}
      {selected && (
        <Overlay title={selected.title} dismiss={() => pick(null)}>
          <Pill>
            {selectedDraft ? 'Draft · ' : ''}
            {selected.goal
              ? (db.goals.find((g) => g.id === selected.goal)?.area ?? 'Goal')
              : 'Responsibility'}
            {selected.fixed ? ' · Fixed' : ''}
          </Pill>
          <Txt w={2}>
            {prettyDay(selected.day)} · {span(selected)}
          </Txt>
          {!!selected.step && <Txt color={c.sub}>{selected.step}</Txt>}
          {selectedDraft ? (
            <>
              <Txt color={c.sub}>
                Suggested from your goal and open time. It won’t count as an activity until you accept
                it.
              </Txt>
              <Btn
                title="Accept block"
                icon={Check}
                onPress={() => {
                  pick(null);
                  accept([selected]);
                }}
              />
              <Btn
                title="Dismiss block"
                tone="line"
                onPress={() => {
                  pick(null);
                  record(
                    db.tasks,
                    drafts.filter((d) => d.id !== selected.id),
                  );
                }}
              />
            </>
          ) : db.active?.task.id === selected.id ? (
            <Btn
              title="Resume active session"
              onPress={() => {
                pick(null);
                open({ kind: 'focus' });
              }}
            />
          ) : (
            <>
              {selected.day <= today &&
                !selected.done &&
                (selected.goal !== '' || (studyos && !!selected.item)) &&
                !db.active && (
                  <Btn
                    title={studyos ? 'Done · log time' : 'Start focus'}
                    icon={studyos ? Check : Play}
                    onPress={() => {
                      pick(null);
                      open({ kind: studyos ? 'done' : 'start', id: selected.id });
                    }}
                  />
                )}
              <Btn
                title="Edit activity"
                icon={Pencil}
                tone="soft"
                onPress={() => {
                  pick(null);
                  open({ kind: 'task', id: selected.id });
                }}
              />
              <Btn
                title="Duplicate"
                icon={Copy}
                tone="line"
                onPress={() => {
                  pick(null);
                  open({ kind: 'task', copy: selected.id, day: shift(selected.day, 1) });
                }}
              />
              {(selected.day <= today || selected.done) && (
                <Btn
                  title={selected.done ? 'Reopen activity' : 'Mark complete'}
                  tone="line"
                  icon={Check}
                  onPress={() => {
                    pick(null);
                    // With StudyOS timing, finishing goal work asks for the time spent.
                    if (studyos && !selected.done && (selected.goal || selected.item))
                      open({ kind: 'done', id: selected.id });
                    else record(upsert(db.tasks, { ...selected, done: !selected.done }), drafts);
                  }}
                />
              )}
            </>
          )}
        </Overlay>
      )}
    </Col>
  );
}
