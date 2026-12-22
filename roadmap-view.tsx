// The Roadmap tab: plan a year top-down (year → quarter → month → week) and track it bottom-up.
import React, { useEffect, useMemo, useState } from 'react';
import { TextInput, View, type LayoutChangeEvent } from 'react-native';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListTree,
  Plus,
  Rows3,
  Tags,
  Undo2,
} from 'lucide-react-native';
import {
  isoWeek,
  key,
  localDate,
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
  progressOf,
  restoreRemoved,
  sortPlans,
  stepsOf,
  tintOf,
  yearWeeks,
  defaultYear,
  SHORT_MONTHS,
  type PaceState,
} from './roadmap';
import { lastRemoval, shownYear, useLastRemoval, useShownYear } from './roadmap-store';
import { Btn, Caption, Card, Col, Display, IconBtn, Press, Row, Txt, styles, useApp } from './ui';

type Value = (plan: RoadmapPlan) => number;
const percent = (n: number) => `${Math.round(n * 100)}%`;
const paceText: Record<PaceState, string> = {
  upcoming: 'Upcoming',
  'on track': 'On track',
  behind: 'Behind',
  ahead: 'Ahead',
  ended: 'Ended',
  done: 'Done',
  dropped: 'Dropped',
};

function useCategories() {
  const { db } = useApp();
  return useMemo(
    () => [...db.categories].filter((c) => !c.archived).sort((a, b) => a.order - b.order),
    [db.categories],
  );
}

export function Dot({ category, size = 9 }: { category?: Category; size?: number }) {
  const { c } = useApp();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size,
        backgroundColor: tintOf(category?.tint, c.night).edge,
      }}
    />
  );
}

export function PaceBadge({ state }: { state: PaceState }) {
  const { c } = useApp();
  const [bg, fg] =
    state === 'behind'
      ? [c.rose, c.red]
      : state === 'ahead'
        ? [c.sky, c.blue]
        : state === 'on track' || state === 'done'
          ? [c.mint, c.accent]
          : [c.wash, c.sub];
  return (
    <View
      style={{ backgroundColor: bg, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 }}
    >
      <Txt size={11} w={2} color={fg}>
        {paceText[state]}
      </Txt>
    </View>
  );
}

export function MiniBar({
  value,
  color,
  width = 64,
}: {
  value: number;
  color: string;
  width?: number;
}) {
  const { c } = useApp();
  return (
    <View
      style={{ width, height: 5, borderRadius: 5, backgroundColor: c.wash, overflow: 'hidden' }}
    >
      <View
        style={{
          width: `${Math.round(value * 100)}%`,
          height: 5,
          borderRadius: 5,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export default function Roadmap() {
  const { db, c, today, mobile, open } = useApp();
  const chosen = useShownYear();
  const year = chosen ?? defaultYear(db, today);
  const [view, setView] = useState<'Timeline' | 'Outline'>('Timeline');
  const [focus, setFocus] = useState('all');
  const categories = useCategories();
  const value = useMemo(() => progressOf(db, today), [db, today]);
  const shown = focus === 'all' ? categories : categories.filter((cat) => cat.id === focus);
  const inYear = db.plans.filter((p) => parsePeriod(p.period)?.year === year);
  const thisYear = Number(today.slice(0, 4));
  return (
    <Col gap={mobile ? 14 : 16}>
      <Row gap={10} style={{ flexWrap: 'wrap' }}>
        <Row gap={2}>
          <IconBtn
            icon={ChevronLeft}
            label="Previous year"
            size={18}
            box={34}
            onPress={() => shownYear.set(year - 1)}
          />
          <Display size={mobile ? 28 : 32} style={{ minWidth: 66, textAlign: 'center' }}>
            {year}
          </Display>
          <IconBtn
            icon={ChevronRight}
            label="Next year"
            size={18}
            box={34}
            onPress={() => shownYear.set(year + 1)}
          />
        </Row>
        {year !== thisYear && (
          <Btn small tone="line" title="This year" onPress={() => shownYear.set(thisYear)} />
        )}
        <View style={{ flex: 1 }} />
        <Segmented value={view} onPick={setView} />
        {mobile ? (
          <IconBtn
            icon={Tags}
            label="Categories"
            size={17}
            box={36}
            onPress={() => open({ kind: 'categories' })}
          />
        ) : (
          <Btn
            small
            tone="line"
            icon={Tags}
            title="Categories"
            onPress={() => open({ kind: 'categories' })}
          />
        )}
      </Row>
      <YearProgress year={year} />
      <CategoryChips
        categories={categories}
        focus={focus}
        setFocus={setFocus}
        year={year}
        value={value}
      />
      <UndoBar />
      {!inYear.length ? (
        <EmptyYear year={year} categories={shown.length ? shown : categories} />
      ) : view === 'Outline' ? (
        <Outline year={year} categories={shown} value={value} />
      ) : mobile ? (
        <Glance year={year} categories={shown} value={value} />
      ) : (
        <Timeline year={year} categories={shown} value={value} />
      )}
      <ThisWeek year={year} categories={shown} value={value} />
      {!!inYear.length && (
        <Txt size={12} color={c.faint}>
          Weeks run Monday to Sunday and belong to the month that holds their Thursday. Progress
          rolls up from week checklists; a plan can instead follow a number you track or a SPARK
          goal.
        </Txt>
      )}
    </Col>
  );
}

function Segmented({
  value,
  onPick,
}: {
  value: 'Timeline' | 'Outline';
  onPick: (next: 'Timeline' | 'Outline') => void;
}) {
  const { c } = useApp();
  return (
    <Row
      gap={3}
      style={{
        padding: 3,
        borderRadius: 12,
        backgroundColor: c.chip,
        borderWidth: 1,
        borderColor: c.edge,
      }}
    >
      {(['Timeline', 'Outline'] as const).map((option) => {
        const Icon = option === 'Timeline' ? Rows3 : ListTree;
        const selected = option === value;
        return (
          <Press
            key={option}
            label={`${option} view`}
            onPress={() => onPick(option)}
            hover={selected ? undefined : c.hover}
            style={{
              paddingHorizontal: 11,
              paddingVertical: 6,
              borderRadius: 9,
              backgroundColor: selected ? c.mint : undefined,
            }}
          >
            <Row gap={6}>
              <Icon size={14} color={selected ? c.accent : c.sub} />
              <Txt size={13} w={2} color={selected ? c.accent : c.sub}>
                {option}
              </Txt>
            </Row>
          </Press>
        );
      })}
    </Row>
  );
}

function YearProgress({ year }: { year: number }) {
  const { c, today } = useApp();
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  const days = (a: string, b: string) =>
    Math.round((localDate(b).getTime() - localDate(a).getTime()) / 86_400_000);
  const total = days(start, end) + 1;
  const weeks = yearWeeks(year).length;
  const now = isoWeek(today);
  let line: string;
  let fraction: number;
  if (today < start) {
    fraction = 0;
    const left = days(today, start);
    line = `Starts in ${left} day${left === 1 ? '' : 's'} · ${weeks} weeks to plan`;
  } else if (today > end) {
    fraction = 1;
    line = `${year} is complete`;
  } else {
    fraction = (days(start, today) + 1) / total;
    const week = now.year === year ? now.week : now.year < year ? 1 : weeks;
    line = `Week ${week} of ${weeks} · ${percent(fraction)} of the year gone · ${total - days(start, today) - 1} days left`;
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
  year,
  value,
}: {
  categories: Category[];
  focus: string;
  setFocus: (id: string) => void;
  year: number;
  value: Value;
}) {
  const { c, db } = useApp();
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
        const progress = categoryProgress(db, category.id, year, value);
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
  const removal = useLastRemoval();
  useEffect(() => {
    if (!removal) return;
    const timer = setTimeout(
      () => lastRemoval.set(null),
      Math.max(0, 12000 - (Date.now() - removal.at)),
    );
    return () => clearTimeout(timer);
  }, [removal]);
  if (!removal) return null;
  return (
    <Row style={{ padding: 12, borderRadius: 12, backgroundColor: c.peach }}>
      <Txt color={c.amber} w={2} style={styles.flex}>
        {removal.label}
      </Txt>
      <Btn
        small
        tone="text"
        icon={Undo2}
        title="Undo"
        label="Undo delete"
        onPress={() => {
          change((s) => restoreRemoved(s, removal.removed));
          lastRemoval.set(null);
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
                <Txt
                  key={q.quarter}
                  size={11}
                  w={3}
                  color={c.sub}
                  lines={1}
                  style={{
                    position: 'absolute',
                    left: q.first * cell + 4,
                    width: q.count * cell - 8,
                    letterSpacing: 0.6,
                  }}
                >
                  {periodLabel(`${year}-Q${q.quarter}`, 'long').toUpperCase()}
                </Txt>
              ))}
            </View>
            <View style={{ height: 20, marginLeft: LABEL }}>
              {months.map((m) => (
                <Txt
                  key={m.month}
                  size={12}
                  w={m.month === currentMonth ? 3 : 1}
                  color={m.month === currentMonth ? c.rust : c.sub}
                  lines={1}
                  style={{
                    position: 'absolute',
                    left: m.first * cell + 4,
                    width: m.count * cell - 6,
                  }}
                >
                  {m.name}
                </Txt>
              ))}
            </View>
            <View style={{ height: 16, marginLeft: LABEL }}>
              {weeks.map((w) => (
                <Txt
                  key={w.week}
                  size={9}
                  w={now.year === year && now.week === w.week ? 3 : 0}
                  color={now.year === year && now.week === w.week ? c.rust : c.faint}
                  style={{
                    position: 'absolute',
                    left: (w.week - 1) * cell,
                    width: cell,
                    textAlign: 'center',
                  }}
                >
                  {w.week}
                </Txt>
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
  const { c, db, open, today } = useApp();
  const tint = tintOf(category.tint, c.night);
  const mine = db.plans.filter(
    (p) => p.category === category.id && parsePeriod(p.period)?.year === year,
  );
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
            style={{
              position: 'absolute',
              left,
              width,
              top: top[level],
              height: ROW[level],
              borderRadius: 8,
              backgroundColor: c.night ? 'rgba(255,240,224,0.03)' : 'rgba(120,94,70,0.045)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ opacity: 0.5 }}>
              <Plus size={12} color={c.faint} />
            </View>
          </Press>
        );
      return list.map((plan, i) => (
        <PlanBar
          key={plan.id}
          plan={plan}
          value={value(plan)}
          tint={tint}
          style={{ left, width, top: top[level] + i * (ROW[level] + 4), height: ROW[level] }}
          lines={level === 'month' ? 2 : 1}
        />
      ));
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
                style={{
                  position: 'absolute',
                  left,
                  top: weekTop,
                  width: size,
                  height: size,
                  borderRadius: 5,
                  borderWidth: current ? 2 : 1,
                  borderColor: current ? c.rust : c.rule,
                }}
              />
            );
          const fill = list.reduce((n, p) => n + value(p), 0) / list.length;
          return (
            <Press
              key={w.key}
              label={`${periodLabel(w.key, 'long')} · ${list.map((p) => p.title).join(', ')} · ${percent(fill)}`}
              onPress={() => open({ kind: 'plan', id: list[0].id })}
              style={{
                position: 'absolute',
                left,
                top: weekTop,
                width: size,
                height: size,
                borderRadius: 5,
                borderWidth: current ? 2 : 1,
                borderColor: current ? c.rust : tint.edge,
                backgroundColor: tint.paper,
                overflow: 'hidden',
                justifyContent: 'flex-end',
              }}
            >
              <View style={{ height: `${Math.round(fill * 100)}%`, backgroundColor: tint.edge }} />
            </Press>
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
}: {
  plan: RoadmapPlan;
  value: number;
  tint: { paper: string; ink: string; edge: string };
  style: { left: number; width: number; top: number; height: number };
  lines: number;
}) {
  const { open, today } = useApp();
  const pace = paceOf(plan, value, today).state;
  const roomy = style.width > 110;
  return (
    <Press
      label={`Open plan ${plan.title}`}
      onPress={() => open({ kind: 'plan', id: plan.id })}
      style={{
        position: 'absolute',
        ...style,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: tint.edge,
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
                    <Caption>{periodLabel(quarterKey, 'long')}</Caption>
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
                        <Txt size={12} w={2} color={c.sub} style={{ width: 30 }}>
                          {SHORT_MONTHS[month - 1]}
                        </Txt>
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

function PlanLine({
  plan,
  value,
  tintEdge,
}: {
  plan: RoadmapPlan;
  value: number;
  tintEdge: string;
}) {
  const { c, open, today } = useApp();
  return (
    <Press label={`Open plan ${plan.title}`} onPress={() => open({ kind: 'plan', id: plan.id })}>
      <Row gap={8}>
        <Txt w={3} size={14} lines={2} style={styles.flex}>
          {plan.title}
        </Txt>
        <MiniBar value={value} color={tintEdge} width={56} />
        <Txt size={12} w={2} color={c.sub}>
          {percent(value)}
        </Txt>
        <PaceBadge state={paceOf(plan, value, today).state} />
      </Row>
    </Press>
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
  const { c, db, open, today, mobile } = useApp();
  const tint = tintOf(category.tint, c.night);
  const kids = db.plans.filter((p) => p.parent === plan.id).sort(sortPlans);
  const items = plan.level === 'week' ? stepsOf(db, plan.id) : [];
  const current =
    plan.period === periodKey('week', ...(Object.values(isoWeek(today)) as [number, number]));
  const [open_, setOpen] = useState(plan.level !== 'week' || current);
  const v = value(plan);
  const expandable = kids.length > 0 || items.length > 0;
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
        <Press
          label={`Open plan ${plan.title}`}
          onPress={() => open({ kind: 'plan', id: plan.id })}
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

// Tick items straight from the roadmap; progress everywhere updates at once.
export function Checklist({
  plan,
  indent = 0,
  quickAdd = false,
}: {
  plan: RoadmapPlan;
  indent?: number;
  quickAdd?: boolean;
}) {
  const { c, db, change } = useApp();
  const items = stepsOf(db, plan.id);
  const [draft, setDraft] = useState('');
  const toggle = (id: string) =>
    change((s) => ({
      ...s,
      steps: s.steps.map((x) => (x.id === id ? { ...x, done: !x.done } : x)),
    }));
  const add = () => {
    const words = draft.trim();
    if (!words) return;
    change((s) => ({
      ...s,
      steps: [
        ...s.steps,
        {
          id: key(),
          plan: plan.id,
          text: words.slice(0, 300),
          done: false,
          order: Math.max(-1, ...s.steps.filter((x) => x.plan === plan.id).map((x) => x.order)) + 1,
        },
      ],
    }));
    setDraft('');
  };
  return (
    <Col gap={2} style={{ marginLeft: indent }}>
      {items.map((item) => (
        <Press
          key={item.id}
          label={`${item.done ? 'Undo' : 'Complete'} ${item.text}`}
          onPress={() => toggle(item.id)}
        >
          <Row gap={9} style={{ minHeight: 30 }}>
            <View
              style={[
                styles.center,
                {
                  width: 18,
                  height: 18,
                  borderRadius: 6,
                  borderWidth: 1.5,
                  borderColor: item.done ? c.accent : c.faint,
                  backgroundColor: item.done ? c.accent : 'transparent',
                },
              ]}
            >
              {item.done && <Check size={12} color={c.onSolid} strokeWidth={3} />}
            </View>
            <Txt
              size={13}
              color={item.done ? c.sub : c.ink}
              style={[styles.flex, item.done ? { textDecorationLine: 'line-through' } : null]}
            >
              {item.text}
            </Txt>
          </Row>
        </Press>
      ))}
      {quickAdd && (
        <Row gap={8} style={{ marginTop: 4 }}>
          <TextInput
            accessibilityLabel={`Add an item to ${plan.title}`}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            placeholder="Add an item"
            placeholderTextColor={c.faint}
            maxLength={300}
            style={{
              flex: 1,
              color: c.ink,
              backgroundColor: c.chip,
              borderWidth: 1,
              borderColor: c.edge,
              borderRadius: 9,
              paddingHorizontal: 11,
              paddingVertical: 8,
              fontSize: 13,
              fontFamily: 'DMRegular',
            }}
          />
          <Btn
            small
            tone="soft"
            icon={Plus}
            title="Add"
            label={`Add item to ${plan.title}`}
            onPress={add}
          />
        </Row>
      )}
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
