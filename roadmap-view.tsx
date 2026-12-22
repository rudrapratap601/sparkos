// The Roadmap tab: plan a year top-down (year → quarter → month → week) and track it bottom-up.
import React, { useEffect, useMemo, useState } from 'react';
import { TextInput, View, type LayoutChangeEvent } from 'react-native';
import {
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListTree,
  LocateFixed,
  Pencil,
  Plus,
  Tags,
  Undo2,
} from 'lucide-react-native';
import {
  isoWeek,
  key,
  localDate,
  prettyDay,
  shift,
  type Category,
  type RoadmapLevel,
  type RoadmapPlan,
} from './model';
import {
  below,
  categoryProgress,
  levelNames,
  paceOf,
  parsePeriod,
  periodKey,
  periodLabel,
  periodOfDay,
  periodRange,
  applyUndo,
  descendants,
  moveTree,
  progressOf,
  shiftPeriod,
  sortPlans,
  stepsOf,
  tintOf,
  yearWeeks,
  defaultYear,
  SHORT_MONTHS,
} from './roadmap';
import {
  lastChange,
  shownYear,
  undoable,
  useLastChange,
  useShownYear,
  useZoom,
  zoom,
  zoomTo,
  type Zoom,
} from './roadmap-store';
import { DayView, MonthView, QuarterView, WeekView } from './roadmap-zoom';
import { Draggable, useDrag } from './drag';
import {
  Checklist,
  Dot,
  HabitBadges,
  MiniBar,
  PaceBadge,
  PlanLine,
  percent,
  type Value,
} from './roadmap-parts';
import { Btn, Caption, Card, Col, Display, IconBtn, Press, Row, Txt, styles, useApp } from './ui';

function useCategories() {
  const { db } = useApp();
  return useMemo(
    () => [...db.categories].filter((c) => !c.archived).sort((a, b) => a.order - b.order),
    [db.categories],
  );
}

export default function Roadmap() {
  const { db, c, today, mobile, open } = useApp();
  const chosen = useShownYear();
  const { view: zoomView, period: zoomed } = useZoom();
  // Day is a close-up of Week: the switch shows Week, the header steps day by day.
  const dayMode = zoomView === 'Day';
  const day = dayMode && zoomed && /^\d{4}-\d\d-\d\d$/.test(zoomed) ? zoomed : today;
  const view: Zoom = dayMode ? 'Week' : zoomView;
  const year = chosen ?? defaultYear(db, today);
  const [focus, setFocus] = useState('all');
  const categories = useCategories();
  const value = useMemo(() => progressOf(db, today), [db, today]);
  const shown = focus === 'all' ? categories : categories.filter((cat) => cat.id === focus);
  const inYear = db.plans.filter((p) => parsePeriod(p.period)?.year === year);
  const level: RoadmapLevel =
    view === 'Quarter' ? 'quarter' : view === 'Month' ? 'month' : view === 'Week' ? 'week' : 'year';
  // The focused period: the one chosen, else the one holding today, else the first of the year.
  const around = periodOfDay(level, today);
  const period = dayMode
    ? periodOfDay('week', day)
    : level === 'year'
      ? `${year}`
      : zoomed && parsePeriod(zoomed)?.level === level
        ? zoomed
        : parsePeriod(around)?.year === year
          ? around
          : periodKey(level, year, 1);
  const step = (delta: number) =>
    dayMode
      ? zoomTo('Day', shift(day, delta))
      : level === 'year'
        ? shownYear.set(year + delta)
        : zoomTo(view, shiftPeriod(period, delta));
  const onToday = dayMode
    ? day === today
    : period === (level === 'year' ? today.slice(0, 4) : around);
  // Phones leave out the current year on week and quarter labels so the label stays whole.
  const periodYear = parsePeriod(period)!.year;
  const title = dayMode
    ? prettyDay(day, {
        weekday: mobile ? 'short' : 'long',
        day: 'numeric',
        month: mobile ? 'short' : 'long',
        ...(mobile && Number(day.slice(0, 4)) === Number(today.slice(0, 4))
          ? {}
          : { year: 'numeric' }),
      })
    : level === 'year'
      ? `${year}`
      : level === 'month' || (mobile && periodYear === Number(today.slice(0, 4)))
        ? periodLabel(period, 'long')
        : `${periodLabel(period, 'long')}, ${periodYear}`;
  const progressFor = (category: Category) => {
    if (level === 'year') return categoryProgress(db, category.id, year, value);
    const here = db.plans.filter(
      (p) => p.category === category.id && p.period === period && p.status !== 'dropped',
    );
    return here.length ? here.reduce((n, p) => n + value(p), 0) / here.length : null;
  };
  const goToToday = () =>
    dayMode
      ? zoomTo('Day', today)
      : level === 'year'
        ? shownYear.set(Number(today.slice(0, 4)))
        : zoomTo(view, around);
  const unit = dayMode ? 'day' : level;
  const switcher = (
    <Segmented
      value={view}
      onPick={(next) =>
        // From a day, Week returns to that day's week.
        zoom.set({ view: next, period: dayMode && next === 'Week' ? period : null })
      }
    />
  );
  const stepper = (
    <Row gap={2} style={{ flexShrink: 1 }}>
      <IconBtn
        icon={ChevronLeft}
        label={`Previous ${unit}`}
        size={18}
        box={34}
        onPress={() => step(-1)}
      />
      {level === 'year' ? (
        <Display size={mobile ? 28 : 32} style={{ minWidth: 66, textAlign: 'center' }}>
          {title}
        </Display>
      ) : (
        <Txt
          size={mobile ? 17 : 20}
          w={3}
          lines={1}
          style={{ textAlign: 'center', paddingHorizontal: 4, flexShrink: 1 }}
        >
          {title}
        </Txt>
      )}
      <IconBtn
        icon={ChevronRight}
        label={`Next ${unit}`}
        size={18}
        box={34}
        onPress={() => step(1)}
      />
    </Row>
  );
  return (
    <Col gap={mobile ? 14 : 16}>
      {mobile ? (
        // Phones: the period and icon buttons share one line; the zoom switch takes the next.
        <Col gap={10}>
          <Row gap={4}>
            {stepper}
            <View style={{ flex: 1 }} />
            {!onToday && (
              <IconBtn
                icon={LocateFixed}
                label={dayMode ? 'Today' : `This ${level}`}
                size={17}
                box={36}
                onPress={goToToday}
              />
            )}
            {level === 'year' && (
              <IconBtn
                icon={ChartColumn}
                label="Year review"
                size={17}
                box={36}
                onPress={() => open({ kind: 'recap', period: `${year}` })}
              />
            )}
            <IconBtn
              icon={Tags}
              label="Categories"
              size={17}
              box={36}
              onPress={() => open({ kind: 'categories' })}
            />
          </Row>
          {switcher}
        </Col>
      ) : (
        <Row gap={10} style={{ flexWrap: 'wrap' }}>
          {stepper}
          {!onToday && (
            <Btn
              small
              tone="line"
              title={dayMode ? 'Today' : `This ${level}`}
              onPress={goToToday}
            />
          )}
          <View style={{ flex: 1 }} />
          {switcher}
          {level === 'year' && (
            <Btn
              small
              tone="line"
              icon={ChartColumn}
              title="Year review"
              onPress={() => open({ kind: 'recap', period: `${year}` })}
            />
          )}
          <Btn
            small
            tone="line"
            icon={Tags}
            title="Categories"
            onPress={() => open({ kind: 'categories' })}
          />
        </Row>
      )}
      <PeriodProgress period={period} />
      <CategoryChips
        categories={categories}
        focus={focus}
        setFocus={setFocus}
        progressFor={progressFor}
      />
      <UndoBar />
      {view === 'Quarter' ? (
        <QuarterView period={period} categories={shown} value={value} />
      ) : view === 'Month' ? (
        <MonthView period={period} categories={shown} value={value} />
      ) : dayMode ? (
        <DayView day={day} categories={shown} />
      ) : view === 'Week' ? (
        <WeekView period={period} categories={shown} value={value} />
      ) : !inYear.length ? (
        <EmptyYear year={year} categories={shown.length ? shown : categories} />
      ) : view === 'Outline' ? (
        <Outline year={year} categories={shown} value={value} />
      ) : mobile ? (
        <Glance year={year} categories={shown} value={value} />
      ) : (
        <Timeline year={year} categories={shown} value={value} />
      )}
      {(view === 'Year' || view === 'Outline') && (
        <ThisWeek year={year} categories={shown} value={value} />
      )}
      {!!inYear.length && (
        <Txt size={12} color={c.faint}>
          Weeks run Monday to Sunday and belong to the month that holds their Thursday. Progress
          rolls up from week checklists; a plan can instead follow a number you track or a SPARK
          goal. Tap a quarter, month or week label to zoom in.
        </Txt>
      )}
    </Col>
  );
}

const ZOOMS: Zoom[] = ['Year', 'Quarter', 'Month', 'Week', 'Outline'];
function Segmented({ value, onPick }: { value: Zoom; onPick: (next: Zoom) => void }) {
  const { c, mobile } = useApp();
  return (
    <Row
      gap={2}
      style={{
        padding: 3,
        borderRadius: 12,
        backgroundColor: c.chip,
        borderWidth: 1,
        borderColor: c.edge,
        alignSelf: mobile ? 'flex-start' : undefined,
      }}
    >
      {ZOOMS.map((option) => {
        const selected = option === value;
        return (
          <Press
            key={option}
            label={`${option} view`}
            onPress={() => onPick(option)}
            hover={selected ? undefined : c.hover}
            style={{
              paddingHorizontal: mobile ? 8 : 11,
              paddingVertical: 6,
              borderRadius: 9,
              backgroundColor: selected ? c.mint : undefined,
            }}
          >
            <Row gap={5}>
              {option === 'Outline' && <ListTree size={14} color={selected ? c.accent : c.sub} />}
              <Txt size={mobile ? 12 : 13} w={2} color={selected ? c.accent : c.sub}>
                {option}
              </Txt>
            </Row>
          </Press>
        );
      })}
    </Row>
  );
}

function PeriodProgress({ period }: { period: string }) {
  const { c, today } = useApp();
  const p = parsePeriod(period)!;
  const { start, end } = periodRange(period);
  const days = (a: string, b: string) =>
    Math.round((localDate(b).getTime() - localDate(a).getTime()) / 86_400_000);
  const total = days(start, end) + 1;
  const name = p.level === 'year' ? `${p.year}` : periodLabel(period);
  let line: string;
  let fraction: number;
  if (today < start) {
    fraction = 0;
    const left = days(today, start);
    line =
      p.level === 'year'
        ? `Starts in ${left} day${left === 1 ? '' : 's'} · ${yearWeeks(p.year).length} weeks to plan`
        : `${name} starts in ${left} day${left === 1 ? '' : 's'}`;
  } else if (today > end) {
    fraction = 1;
    line = `${name} is complete`;
  } else {
    const gone = days(start, today) + 1;
    fraction = gone / total;
    const left = total - gone;
    const now = isoWeek(today);
    line =
      p.level === 'year'
        ? `Week ${now.year === p.year ? now.week : 1} of ${yearWeeks(p.year).length} · ${percent(fraction)} of the year gone · ${left} days left`
        : p.level === 'week'
          ? `Day ${gone} of 7 · ${left} day${left === 1 ? '' : 's'} left this week`
          : `${percent(fraction)} of ${name} gone · ${left} day${left === 1 ? '' : 's'} left`;
  }
  return (
    <Col gap={7}>
      <Txt size={13} color={c.sub} w={1}>
        {line}
      </Txt>
      <View style={{ height: 4, borderRadius: 4, backgroundColor: c.wash, overflow: 'hidden' }}>
        <View
          style={{
            width: `${fraction * 100}%`,
            height: 4,
            borderRadius: 4,
            backgroundColor: c.rust,
          }}
        />
      </View>
    </Col>
  );
}

function CategoryChips({
  categories,
  focus,
  setFocus,
  progressFor,
}: {
  categories: Category[];
  focus: string;
  setFocus: (id: string) => void;
  progressFor: (category: Category) => number | null;
}) {
  const { c } = useApp();
  return (
    <Row gap={8} style={{ flexWrap: 'wrap' }}>
      <Press
        label="Show all categories"
        onPress={() => setFocus('all')}
        hover={c.hover}
        style={{
          paddingHorizontal: 13,
          paddingVertical: 7,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: focus === 'all' ? c.accent : c.edge,
          backgroundColor: focus === 'all' ? c.mint : c.chip,
        }}
      >
        <Txt size={13} w={2} color={focus === 'all' ? c.accent : c.sub}>
          All
        </Txt>
      </Press>
      {categories.map((category) => {
        const tint = tintOf(category.tint, c.night);
        const selected = focus === category.id;
        const progress = progressFor(category);
        return (
          <Press
            key={category.id}
            label={`Show ${category.name}`}
            onPress={() => setFocus(selected ? 'all' : category.id)}
            hover={c.hover}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: selected ? tint.edge : c.edge,
              backgroundColor: selected ? tint.paper : c.chip,
            }}
          >
            <Row gap={7}>
              <Dot category={category} />
              <Txt size={13} w={2} color={selected ? tint.ink : c.ink}>
                {category.name}
              </Txt>
              {progress !== null && (
                <Txt size={12} w={1} color={selected ? tint.ink : c.sub}>
                  {percent(progress)}
                </Txt>
              )}
            </Row>
          </Press>
        );
      })}
    </Row>
  );
}

function UndoBar() {
  const { c, change } = useApp();
  const last = useLastChange();
  useEffect(() => {
    if (!last) return;
    const timer = setTimeout(
      () => lastChange.set(null),
      Math.max(0, 15000 - (Date.now() - last.at)),
    );
    return () => clearTimeout(timer);
  }, [last]);
  if (!last) return null;
  return (
    <Row style={{ padding: 12, borderRadius: 12, backgroundColor: c.peach }}>
      <Txt color={c.amber} w={2} style={styles.flex}>
        {last.label}
      </Txt>
      <Btn
        small
        tone="text"
        icon={Undo2}
        title="Undo"
        label={`Undo ${last.action}`}
        onPress={() => {
          change((s) => applyUndo(s, last.undo));
          lastChange.set(null);
        }}
      />
    </Row>
  );
}

function EmptyYear({ year, categories }: { year: number; categories: Category[] }) {
  const { c, open } = useApp();
  return (
    <Card gap={14}>
      <Display size={30}>Plan {year} from the top</Display>
      <Txt color={c.sub}>
        Start with one plan per category for the year, then break it into quarters, months and
        weekly checklists. Progress rolls up from what you tick off each week.
      </Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {categories.map((category) => (
          <Btn
            key={category.id}
            tone="soft"
            icon={Plus}
            title={`${category.name} ${year}`}
            label={`Start the ${year} ${category.name} plan`}
            onPress={() =>
              open({ kind: 'plan', level: 'year', period: `${year}`, category: category.id })
            }
          />
        ))}
        <Btn
          tone="text"
          icon={Tags}
          title="Manage categories"
          onPress={() => open({ kind: 'categories' })}
        />
      </Row>
    </Card>
  );
}

// Desktop timeline: one lane per category; year, quarter and month bars above a strip of weeks.
const LABEL = 176;
const ROW = { year: 28, quarter: 28, month: 40, week: 22 } as const;
const GAP = 5;

function Timeline({
  year,
  categories,
  value,
}: {
  year: number;
  categories: Category[];
  value: Value;
}) {
  const { c, today } = useApp();
  const [width, setWidth] = useState(0);
  const weeks = useMemo(() => yearWeeks(year), [year]);
  const cell = width > LABEL ? (width - LABEL) / weeks.length : 0;
  const months = useMemo(
    () =>
      SHORT_MONTHS.map((name, i) => {
        const list = weeks.filter((w) => w.month === i + 1);
        return { name, month: i + 1, first: list[0].week - 1, count: list.length };
      }),
    [weeks],
  );
  const quarters = [1, 2, 3, 4].map((q) => {
    const list = months.filter((m) => Math.ceil(m.month / 3) === q);
    return { quarter: q, first: list[0].first, count: list.reduce((n, m) => n + m.count, 0) };
  });
  const now = isoWeek(today);
  const todayIndex =
    now.year === year ? now.week - 1 + ((localDate(today).getDay() + 6) % 7) / 7 : -1;
  const currentMonth = today.slice(0, 4) === String(year) ? Number(today.slice(5, 7)) : 0;
  return (
    <Card gap={0} style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
      <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {cell > 0 && (
          <>
            <View style={{ height: 18, marginLeft: LABEL }}>
              {quarters.map((q) => (
                <Press
                  key={q.quarter}
                  label={`Zoom to ${periodLabel(`${year}-Q${q.quarter}`, 'long')}`}
                  onPress={() => zoomTo('Quarter', periodKey('quarter', year, q.quarter))}
                  style={{
                    position: 'absolute',
                    left: q.first * cell + 4,
                    width: q.count * cell - 8,
                  }}
                >
                  <Txt size={11} w={3} color={c.sub} lines={1} style={{ letterSpacing: 0.6 }}>
                    {periodLabel(`${year}-Q${q.quarter}`, 'long').toUpperCase()}
                  </Txt>
                </Press>
              ))}
            </View>
            <View style={{ height: 20, marginLeft: LABEL }}>
              {months.map((m) => (
                <Press
                  key={m.month}
                  label={`Zoom to ${periodLabel(periodKey('month', year, m.month), 'long')}`}
                  onPress={() => zoomTo('Month', periodKey('month', year, m.month))}
                  style={{
                    position: 'absolute',
                    left: m.first * cell + 4,
                    width: m.count * cell - 6,
                  }}
                >
                  <Txt
                    size={12}
                    w={m.month === currentMonth ? 3 : 1}
                    color={m.month === currentMonth ? c.rust : c.sub}
                    lines={1}
                  >
                    {m.name}
                  </Txt>
                </Press>
              ))}
            </View>
            <View style={{ height: 16, marginLeft: LABEL }}>
              {weeks.map((w) => (
                <Press
                  key={w.week}
                  label={`Zoom to ${periodLabel(w.key, 'long')}`}
                  onPress={() => zoomTo('Week', w.key)}
                  style={{ position: 'absolute', left: (w.week - 1) * cell, width: cell }}
                >
                  <Txt
                    size={9}
                    w={now.year === year && now.week === w.week ? 3 : 0}
                    color={now.year === year && now.week === w.week ? c.rust : c.faint}
                    style={{ textAlign: 'center' }}
                  >
                    {w.week}
                  </Txt>
                </Press>
              ))}
            </View>
            {categories.map((category) => (
              <Lane
                key={category.id}
                year={year}
                category={category}
                value={value}
                cell={cell}
                weeks={weeks}
                months={months}
                quarters={quarters}
                todayIndex={todayIndex}
              />
            ))}
          </>
        )}
      </View>
    </Card>
  );
}

type Span = { first: number; count: number };
function Lane({
  year,
  category,
  value,
  cell,
  weeks,
  months,
  quarters,
  todayIndex,
}: {
  year: number;
  category: Category;
  value: Value;
  cell: number;
  weeks: ReturnType<typeof yearWeeks>;
  months: Array<Span & { month: number }>;
  quarters: Array<Span & { quarter: number }>;
  todayIndex: number;
}) {
  const { c, db, open, today, change } = useApp();
  const tint = tintOf(category.tint, c.night);
  const drag = useDrag();
  const mine = db.plans.filter(
    (p) => p.category === category.id && parsePeriod(p.period)?.year === year,
  );
  // Drag a quarter, month or week plan to another slot of its level in this lane.
  const zone = (level: RoadmapLevel, period: string) => `${level}:${period}:${category.id}`;
  const moveTo = (plan: RoadmapPlan) => (target: string) => {
    const [level, period, lane] = target.split(':');
    if (level !== plan.level || lane !== category.id || period === plan.period) return;
    const moved = descendants(db, plan.id).length;
    undoable(
      db,
      change,
      `Moved “${plan.title}” to ${periodLabel(period, 'long')}${moved ? ` with ${moved} sub-plan${moved === 1 ? '' : 's'}` : ''}`,
      'move',
      (s) => moveTree(s, plan.id, period),
    );
  };
  const lit = (level: RoadmapLevel, period: string) =>
    !!drag.id && drag.over === zone(level, period);
  const group = (level: RoadmapLevel) => {
    const map = new Map<string, RoadmapPlan[]>();
    for (const plan of mine.filter((p) => p.level === level).sort(sortPlans))
      map.set(plan.period, [...(map.get(plan.period) ?? []), plan]);
    return map;
  };
  const years = group('year');
  const quarterPlans = group('quarter');
  const monthPlans = group('month');
  const weekPlans = group('week');
  const depth = (map: Map<string, RoadmapPlan[]>) =>
    Math.max(1, ...[...map.values()].map((l) => l.length));
  const heights = {
    year: depth(years) * (ROW.year + 4) - 4,
    quarter: depth(quarterPlans) * (ROW.quarter + 4) - 4,
    month: depth(monthPlans) * (ROW.month + 4) - 4,
  };
  const top = {
    year: 0,
    quarter: heights.year + GAP,
    month: heights.year + heights.quarter + GAP * 2,
  };
  const weekTop = top.month + heights.month + GAP;
  const height = weekTop + ROW.week;
  const progress = categoryProgress(db, category.id, year, value);
  const add = (level: RoadmapLevel, period: string) =>
    open({ kind: 'plan', level, period, category: category.id });
  const bars = (
    level: 'year' | 'quarter' | 'month',
    map: Map<string, RoadmapPlan[]>,
    spans: Array<Span & { key: string }>,
  ) =>
    spans.map((span) => {
      const list = map.get(span.key) ?? [];
      const left = span.first * cell + 1;
      const width = span.count * cell - 2;
      if (!list.length)
        return (
          <Press
            key={span.key}
            label={`Add ${levelNames[level].toLowerCase()} plan for ${periodLabel(span.key, 'long')} in ${category.name}`}
            onPress={() => add(level, span.key)}
            hover={c.hover}
            drop={level === 'year' ? undefined : zone(level, span.key)}
            style={{
              position: 'absolute',
              left,
              width,
              top: top[level],
              height: ROW[level],
              borderRadius: 8,
              backgroundColor: lit(level, span.key)
                ? c.mint
                : c.night
                  ? 'rgba(255,240,224,0.03)'
                  : 'rgba(120,94,70,0.045)',
              borderWidth: lit(level, span.key) ? 1.5 : 0,
              borderColor: c.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ opacity: 0.5 }}>
              <Plus size={12} color={c.faint} />
            </View>
          </Press>
        );
      return list.map((plan, i) => {
        const bar = (
          <PlanBar
            key={plan.id}
            plan={plan}
            value={value(plan)}
            tint={tint}
            style={{ left, width, top: top[level] + i * (ROW[level] + 4), height: ROW[level] }}
            lines={level === 'month' ? 2 : 1}
            drop={level === 'year' ? undefined : zone(level, span.key)}
            lit={lit(level, span.key)}
          />
        );
        return level === 'year' ? (
          bar
        ) : (
          <Draggable key={plan.id} id={plan.id} label={plan.title} onDrop={moveTo(plan)}>
            {bar}
          </Draggable>
        );
      });
    });
  return (
    <View
      style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: c.rule, paddingVertical: 12 }}
    >
      <Col gap={6} style={{ width: LABEL, paddingRight: 12 }}>
        <Row gap={7}>
          <Dot category={category} size={10} />
          <Txt w={3} size={14} lines={2} style={styles.flex}>
            {category.name}
          </Txt>
        </Row>
        {progress !== null && (
          <Row gap={7}>
            <MiniBar value={progress} color={tint.edge} width={72} />
            <Txt size={12} w={2} color={c.sub}>
              {percent(progress)}
            </Txt>
          </Row>
        )}
        <HabitBadges category={category} />
        <Press
          label={`Add a ${year} plan for ${category.name}`}
          onPress={() => add('year', `${year}`)}
          style={{ alignSelf: 'flex-start', paddingVertical: 2 }}
        >
          <Row gap={4}>
            <Plus size={12} color={c.accent} />
            <Txt size={12} w={2} color={c.accent}>
              Year plan
            </Txt>
          </Row>
        </Press>
      </Col>
      <View style={{ flex: 1, height }}>
        {quarters.map((q) => (
          <View
            key={`q${q.quarter}`}
            style={{
              position: 'absolute',
              left: q.first * cell,
              top: -6,
              bottom: -6,
              width: 1,
              backgroundColor: c.rule,
            }}
          />
        ))}
        {bars('year', years, [{ key: `${year}`, first: 0, count: weeks.length }])}
        {bars(
          'quarter',
          quarterPlans,
          quarters.map((q) => ({ ...q, key: periodKey('quarter', year, q.quarter) })),
        )}
        {bars(
          'month',
          monthPlans,
          months.map((m) => ({ ...m, key: periodKey('month', year, m.month) })),
        )}
        {weeks.map((w) => {
          const list = weekPlans.get(w.key) ?? [];
          const size = Math.max(8, Math.min(ROW.week, cell - 3));
          const current =
            periodKey('week', ...(Object.values(isoWeek(today)) as [number, number])) === w.key;
          const left = (w.week - 1) * cell + (cell - size) / 2;
          if (!list.length)
            return (
              <Press
                key={w.key}
                label={`Add week plan for ${periodLabel(w.key, 'long')} in ${category.name}`}
                onPress={() => add('week', w.key)}
                hover={c.hover}
                drop={zone('week', w.key)}
                style={{
                  position: 'absolute',
                  left,
                  top: weekTop,
                  width: size,
                  height: size,
                  borderRadius: 5,
                  borderWidth: current || lit('week', w.key) ? 2 : 1,
                  borderColor: lit('week', w.key) ? c.accent : current ? c.rust : c.rule,
                  backgroundColor: lit('week', w.key) ? c.mint : undefined,
                }}
              />
            );
          const fill = list.reduce((n, p) => n + value(p), 0) / list.length;
          return (
            <Draggable
              key={w.key}
              id={list[0].id}
              label={`${periodLabel(w.key)} · ${list[0].title}`}
              onDrop={moveTo(list[0])}
            >
              <Press
                label={`${periodLabel(w.key, 'long')} · ${list.map((p) => p.title).join(', ')} · ${percent(fill)}`}
                onPress={() => open({ kind: 'plan', id: list[0].id })}
                drop={zone('week', w.key)}
                style={{
                  position: 'absolute',
                  left,
                  top: weekTop,
                  width: size,
                  height: size,
                  borderRadius: 5,
                  borderWidth: current || lit('week', w.key) ? 2 : 1,
                  borderColor: lit('week', w.key) ? c.accent : current ? c.rust : tint.edge,
                  backgroundColor: tint.paper,
                  overflow: 'hidden',
                  justifyContent: 'flex-end',
                }}
              >
                <View
                  style={{ height: `${Math.round(fill * 100)}%`, backgroundColor: tint.edge }}
                />
              </Press>
            </Draggable>
          );
        })}
        {todayIndex >= 0 && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: todayIndex * cell,
              top: -6,
              bottom: -6,
              width: 2,
              borderRadius: 2,
              backgroundColor: c.rust,
              opacity: 0.55,
            }}
          />
        )}
      </View>
    </View>
  );
}

function PlanBar({
  plan,
  value,
  tint,
  style,
  lines,
  drop,
  lit,
}: {
  plan: RoadmapPlan;
  value: number;
  tint: { paper: string; ink: string; edge: string };
  style: { left: number; width: number; top: number; height: number };
  lines: number;
  drop?: string;
  lit?: boolean;
}) {
  const { open, today, c } = useApp();
  const pace = paceOf(plan, value, today).state;
  const roomy = style.width > 110;
  return (
    <Press
      label={`Open plan ${plan.title}`}
      onPress={() => open({ kind: 'plan', id: plan.id })}
      drop={drop}
      style={{
        position: 'absolute',
        ...style,
        borderRadius: 8,
        borderWidth: lit ? 2 : 1,
        borderColor: lit ? c.accent : tint.edge,
        backgroundColor: tint.paper,
        overflow: 'hidden',
        justifyContent: 'center',
        opacity: plan.status === 'dropped' ? 0.45 : 1,
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${Math.round(value * 100)}%`,
          backgroundColor: tint.edge,
          opacity: 0.22,
        }}
      />
      {style.width > 34 && (
        <Row gap={5} style={{ paddingHorizontal: 7 }}>
          {plan.status === 'done' && <Check size={12} color={tint.ink} strokeWidth={2.6} />}
          <Txt
            size={lines > 1 ? 11 : 12}
            w={2}
            color={tint.ink}
            lines={lines}
            style={[styles.flex, { lineHeight: lines > 1 ? 13 : 16 }]}
          >
            {plan.title}
          </Txt>
          {roomy && (
            <Txt size={11} w={3} color={tint.ink}>
              {percent(value)}
            </Txt>
          )}
          {roomy && pace === 'behind' && (
            <View style={{ width: 6, height: 6, borderRadius: 6, backgroundColor: '#c0392b' }} />
          )}
        </Row>
      )}
    </Press>
  );
}

// Phone layout: the same year as month rows with week squares, one card per category.
function Glance({
  year,
  categories,
  value,
}: {
  year: number;
  categories: Category[];
  value: Value;
}) {
  const { c, db, open, today } = useApp();
  const weeks = useMemo(() => yearWeeks(year), [year]);
  const now = isoWeek(today);
  return (
    <Col gap={14}>
      {categories.map((category) => {
        const tint = tintOf(category.tint, c.night);
        const mine = db.plans.filter(
          (p) => p.category === category.id && parsePeriod(p.period)?.year === year,
        );
        const at = (period: string) => mine.filter((p) => p.period === period).sort(sortPlans);
        const progress = categoryProgress(db, category.id, year, value);
        return (
          <Card key={category.id} gap={12}>
            <Row gap={8}>
              <Dot category={category} size={10} />
              <Txt w={3} size={16} style={styles.flex}>
                {category.name}
              </Txt>
              {progress !== null && (
                <Txt size={13} w={2} color={c.sub}>
                  {percent(progress)}
                </Txt>
              )}
            </Row>
            <HabitBadges category={category} />
            {at(`${year}`).map((plan) => (
              <PlanLine key={plan.id} plan={plan} value={value(plan)} tintEdge={tint.edge} />
            ))}
            {!at(`${year}`).length && (
              <Btn
                small
                tone="line"
                icon={Plus}
                title={`${year} plan`}
                label={`Add a ${year} plan for ${category.name}`}
                onPress={() =>
                  open({ kind: 'plan', level: 'year', period: `${year}`, category: category.id })
                }
              />
            )}
            {[1, 2, 3, 4].map((q) => {
              const quarterKey = periodKey('quarter', year, q);
              return (
                <Col
                  key={q}
                  gap={6}
                  style={{ borderTopWidth: 1, borderColor: c.rule, paddingTop: 10 }}
                >
                  <Row gap={8}>
                    <Press
                      label={`Zoom to ${periodLabel(quarterKey, 'long')}`}
                      onPress={() => zoomTo('Quarter', quarterKey)}
                    >
                      <Caption>{periodLabel(quarterKey, 'long')}</Caption>
                    </Press>
                    <View style={{ flex: 1 }} />
                    {!at(quarterKey).length && (
                      <Press
                        label={`Add quarter plan for ${periodLabel(quarterKey, 'long')} in ${category.name}`}
                        onPress={() =>
                          open({
                            kind: 'plan',
                            level: 'quarter',
                            period: quarterKey,
                            category: category.id,
                          })
                        }
                      >
                        <Plus size={15} color={c.faint} />
                      </Press>
                    )}
                  </Row>
                  {at(quarterKey).map((plan) => (
                    <PlanLine key={plan.id} plan={plan} value={value(plan)} tintEdge={tint.edge} />
                  ))}
                  {[0, 1, 2].map((i) => {
                    const month = q * 3 - 2 + i;
                    const monthKey = periodKey('month', year, month);
                    const plan = at(monthKey)[0];
                    return (
                      <Row key={month} gap={8} style={{ minHeight: 30 }}>
                        <Press
                          label={`Zoom to ${periodLabel(monthKey, 'long')}`}
                          onPress={() => zoomTo('Month', monthKey)}
                          style={{ width: 30 }}
                        >
                          <Txt size={12} w={2} color={c.sub}>
                            {SHORT_MONTHS[month - 1]}
                          </Txt>
                        </Press>
                        <Press
                          label={
                            plan
                              ? `Open plan ${plan.title}`
                              : `Add month plan for ${periodLabel(monthKey, 'long')} in ${category.name}`
                          }
                          onPress={() =>
                            open(
                              plan
                                ? { kind: 'plan', id: plan.id }
                                : {
                                    kind: 'plan',
                                    level: 'month',
                                    period: monthKey,
                                    category: category.id,
                                  },
                            )
                          }
                          style={styles.flex}
                        >
                          {plan ? (
                            <Txt size={13} w={2} lines={1}>
                              {plan.title}
                            </Txt>
                          ) : (
                            <View style={{ opacity: 0.55 }}>
                              <Plus size={14} color={c.faint} />
                            </View>
                          )}
                        </Press>
                        <Row gap={3}>
                          {weeks
                            .filter((w) => w.month === month)
                            .map((w) => {
                              const list = at(w.key);
                              const fill = list.length
                                ? list.reduce((n, p) => n + value(p), 0) / list.length
                                : 0;
                              const current = now.year === year && now.week === w.week;
                              return (
                                <Press
                                  key={w.key}
                                  label={
                                    list.length
                                      ? `${periodLabel(w.key, 'long')} · ${list[0].title}`
                                      : `Add week plan for ${periodLabel(w.key, 'long')} in ${category.name}`
                                  }
                                  onPress={() =>
                                    open(
                                      list.length
                                        ? { kind: 'plan', id: list[0].id }
                                        : {
                                            kind: 'plan',
                                            level: 'week',
                                            period: w.key,
                                            category: category.id,
                                          },
                                    )
                                  }
                                  style={{
                                    width: 16,
                                    height: 16,
                                    borderRadius: 5,
                                    borderWidth: current ? 2 : 1,
                                    borderColor: current
                                      ? c.rust
                                      : list.length
                                        ? tint.edge
                                        : c.rule,
                                    backgroundColor: list.length ? tint.paper : undefined,
                                    overflow: 'hidden',
                                    justifyContent: 'flex-end',
                                  }}
                                >
                                  {!!list.length && (
                                    <View
                                      style={{
                                        height: `${Math.round(fill * 100)}%`,
                                        backgroundColor: tint.edge,
                                      }}
                                    />
                                  )}
                                </Press>
                              );
                            })}
                        </Row>
                        <Txt
                          size={11}
                          w={2}
                          color={c.sub}
                          style={{ width: 34, textAlign: 'right' }}
                        >
                          {plan ? percent(value(plan)) : ''}
                        </Txt>
                      </Row>
                    );
                  })}
                </Col>
              );
            })}
          </Card>
        );
      })}
    </Col>
  );
}

// Outline: the whole tree, quickest for editing; week rows expand into their checklist.
function Outline({
  year,
  categories,
  value,
}: {
  year: number;
  categories: Category[];
  value: Value;
}) {
  const { c, db } = useApp();
  return (
    <Col gap={14}>
      {categories.map((category) => {
        const mine = db.plans
          .filter((p) => p.category === category.id && parsePeriod(p.period)?.year === year)
          .sort(sortPlans);
        const ids = new Set(mine.map((p) => p.id));
        const roots = mine.filter((p) => !p.parent || !ids.has(p.parent));
        const progress = categoryProgress(db, category.id, year, value);
        return (
          <Card key={category.id} gap={6} style={{ paddingVertical: 16 }}>
            <Row gap={8} style={{ marginBottom: 4 }}>
              <Dot category={category} size={10} />
              <Txt w={3} size={16} style={styles.flex}>
                {category.name}
              </Txt>
              {progress !== null && (
                <Txt size={13} w={2} color={c.sub}>
                  {percent(progress)}
                </Txt>
              )}
            </Row>
            <HabitBadges category={category} />
            {roots.map((plan) => (
              <OutlineRow key={plan.id} plan={plan} depth={0} value={value} category={category} />
            ))}
            {!roots.length && (
              <Txt size={13} color={c.faint}>
                Nothing planned in {year} yet.
              </Txt>
            )}
          </Card>
        );
      })}
    </Col>
  );
}

function OutlineRow({
  plan,
  depth,
  value,
  category,
}: {
  plan: RoadmapPlan;
  depth: number;
  value: Value;
  category: Category;
}) {
  const { c, db, open, today, mobile, change } = useApp();
  const tint = tintOf(category.tint, c.night);
  const kids = db.plans.filter((p) => p.parent === plan.id).sort(sortPlans);
  const items = plan.level === 'week' ? stepsOf(db, plan.id) : [];
  const current =
    plan.period === periodKey('week', ...(Object.values(isoWeek(today)) as [number, number]));
  // Opens around today: this year's current quarter, month and week. A year being planned
  // ahead (or looked back on) opens fully.
  const range = periodRange(plan.period);
  const now = range.start <= today && today <= range.end;
  const elsewhere = parsePeriod(plan.period)!.year !== Number(today.slice(0, 4));
  const [open_, setOpen] = useState(
    plan.level === 'year' || (plan.level === 'week' ? current : now || elsewhere),
  );
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(plan.title);
  const v = value(plan);
  const expandable = kids.length > 0 || items.length > 0;
  const startRename = () => {
    setDraft(plan.title);
    setRenaming(true);
  };
  const commit = () => {
    const next = draft.trim().slice(0, 160);
    setRenaming(false);
    if (next && next !== plan.title)
      change((s) => ({
        ...s,
        plans: s.plans.map((p) => (p.id === plan.id ? { ...p, title: next } : p)),
      }));
  };
  return (
    <Col gap={2} style={{ marginLeft: depth ? (mobile ? 12 : 20) : 0 }}>
      <Row gap={8} style={{ minHeight: 36, borderRadius: 9 }}>
        <Press
          label={`${open_ ? 'Collapse' : 'Expand'} ${plan.title}`}
          onPress={() => setOpen((v) => !v)}
          disabled={!expandable}
          style={{ width: 22, alignItems: 'center', opacity: expandable ? 1 : 0 }}
        >
          {open_ ? (
            <ChevronDown size={15} color={c.sub} />
          ) : (
            <ChevronRight size={15} color={c.sub} />
          )}
        </Press>
        <View
          style={{
            minWidth: 42,
            paddingHorizontal: 7,
            paddingVertical: 2,
            borderRadius: 7,
            backgroundColor: tint.paper,
            alignItems: 'center',
          }}
        >
          <Txt size={11} w={3} color={tint.ink}>
            {periodLabel(plan.period)}
          </Txt>
        </View>
        {renaming ? (
          <TextInput
            accessibilityLabel={`New title for ${plan.title}`}
            autoFocus
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={commit}
            onBlur={commit}
            onKeyPress={(event) => {
              if (event.nativeEvent.key === 'Escape') {
                setDraft(plan.title);
                setRenaming(false);
              }
            }}
            maxLength={160}
            style={{
              flex: 1,
              minWidth: 0,
              color: c.ink,
              backgroundColor: c.base,
              borderWidth: 1,
              borderColor: c.accent,
              borderRadius: 8,
              paddingHorizontal: 9,
              paddingVertical: 5,
              fontSize: 14,
              fontFamily: 'DMMedium',
            }}
          />
        ) : (
          <Press
            label={`Open plan ${plan.title}`}
            onPress={() => open({ kind: 'plan', id: plan.id })}
            onLongPress={startRename}
            style={styles.flex}
          >
            <Txt
              size={14}
              w={2}
              lines={2}
              color={plan.status === 'dropped' ? c.faint : c.ink}
              style={plan.status === 'dropped' ? { textDecorationLine: 'line-through' } : undefined}
            >
              {plan.title}
              {items.length ? (
                <Txt size={12} color={c.sub}>
                  {`  ${items.filter((s) => s.done).length}/${items.length}`}
                </Txt>
              ) : null}
            </Txt>
          </Press>
        )}
        {!mobile && !renaming && (
          <IconBtn
            icon={Pencil}
            label={`Rename ${plan.title}`}
            size={13}
            box={26}
            color={c.faint}
            onPress={startRename}
          />
        )}
        {!mobile && <MiniBar value={v} color={tint.edge} width={70} />}
        <Txt size={12} w={2} color={c.sub} style={{ width: 36, textAlign: 'right' }}>
          {percent(v)}
        </Txt>
        {!mobile && <PaceBadge state={paceOf(plan, v, today).state} />}
        {below[plan.level] ? (
          <Press
            label={`Break down ${plan.title}`}
            onPress={() => open({ kind: 'breakdown', id: plan.id })}
            hover={c.hover}
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Plus size={15} color={c.accent} />
          </Press>
        ) : (
          <View style={{ width: 28 }} />
        )}
      </Row>
      {open_ && items.length > 0 && <Checklist plan={plan} indent={mobile ? 34 : 56} />}
      {open_ &&
        kids.map((kid) => (
          <OutlineRow key={kid.id} plan={kid} depth={depth + 1} value={value} category={category} />
        ))}
    </Col>
  );
}

// This week's checklists across categories, right where the plan lives.
function ThisWeek({
  year,
  categories,
  value,
}: {
  year: number;
  categories: Category[];
  value: Value;
}) {
  const { c, db, open, today } = useApp();
  const now = isoWeek(today);
  if (now.year !== year) return null;
  const weekKey = periodKey('week', now.year, now.week);
  const sections = categories.map((category) => ({
    category,
    plans: db.plans
      .filter(
        (p) =>
          p.level === 'week' &&
          p.period === weekKey &&
          p.category === category.id &&
          p.status !== 'dropped',
      )
      .sort(sortPlans),
  }));
  const planned = sections.flatMap((s) => s.plans);
  const overall = planned.length
    ? planned.reduce((n, p) => n + value(p), 0) / planned.length
    : null;
  return (
    <Card gap={14}>
      <Row gap={10}>
        <Col flex={1} gap={2}>
          <Caption>This week</Caption>
          <Txt size={17} w={3}>
            {periodLabel(weekKey, 'long')}
          </Txt>
        </Col>
        {overall !== null && (
          <Txt size={13} w={2} color={c.sub}>
            {percent(overall)} done
          </Txt>
        )}
      </Row>
      {sections.map(({ category, plans }) => {
        const tint = tintOf(category.tint, c.night);
        if (!plans.length)
          return (
            <Press
              key={category.id}
              label={`Plan this week for ${category.name}`}
              onPress={() =>
                open({ kind: 'plan', level: 'week', period: weekKey, category: category.id })
              }
              hover={c.hover}
              style={{
                borderRadius: 10,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: c.edge,
                padding: 11,
              }}
            >
              <Row gap={8}>
                <Dot category={category} />
                <Txt size={13} color={c.sub} style={styles.flex}>
                  Plan this week for {category.name}
                </Txt>
                <Plus size={15} color={c.faint} />
              </Row>
            </Press>
          );
        return plans.map((plan) => (
          <Col
            key={plan.id}
            gap={8}
            style={{ borderRadius: 12, padding: 12, backgroundColor: tint.paper }}
          >
            <Press
              label={`Open plan ${plan.title}`}
              onPress={() => open({ kind: 'plan', id: plan.id })}
            >
              <Row gap={8}>
                <Dot category={category} />
                <Txt w={3} size={14} color={tint.ink} style={styles.flex} lines={2}>
                  {plan.title}
                </Txt>
                <Txt size={12} w={3} color={tint.ink}>
                  {percent(value(plan))}
                </Txt>
              </Row>
            </Press>
            <Checklist plan={plan} quickAdd />
          </Col>
        ));
      })}
    </Card>
  );
}
