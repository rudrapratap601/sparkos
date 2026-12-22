// Zoomed roadmap views (quarter, month, week) and the roadmap card on the Today screen.
import React from 'react';
import { View } from 'react-native';
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronRight,
  ClipboardCheck,
  Plus,
} from 'lucide-react-native';
import { clock, isoWeek, localDate, type Category, type RoadmapLevel } from './model';
import {
  blocksOf,
  childPeriods,
  levelNames,
  paceOf,
  periodKey,
  periodLabel,
  periodOfDay,
  progressOf,
  sortPlans,
  tintOf,
  weekDays,
  weekItems,
  yearRecap,
  type WeekItem,
} from './roadmap';
import { undoable, zoomTo } from './roadmap-store';
import { Draggable, dropZone, useDrag } from './drag';
import { Dot, MiniBar, PaceBadge, percent, type Value } from './roadmap-parts';
import { Btn, Caption, Card, Col, IconBtn, Press, Row, Txt, styles, useApp } from './ui';

const weekday = (day: string, form: 'short' | 'narrow' = 'short') =>
  localDate(day).toLocaleDateString('en-US', { weekday: form });

// The plans of one period, one card per category, with a ghost to add the missing ones.
function PlansStrip({
  level,
  period,
  categories,
  value,
}: {
  level: RoadmapLevel;
  period: string;
  categories: Category[];
  value: Value;
}) {
  const { c, db, open, today, split } = useApp();
  return (
    <View style={{ flexDirection: split ? 'row' : 'column', flexWrap: 'wrap', gap: 12 }}>
      {categories.map((category) => {
        const tint = tintOf(category.tint, c.night);
        const plans = db.plans
          .filter((p) => p.period === period && p.category === category.id)
          .sort(sortPlans);
        if (!plans.length)
          return (
            <Press
              key={category.id}
              label={`Add ${levelNames[level].toLowerCase()} plan for ${periodLabel(period, 'long')} in ${category.name}`}
              onPress={() => open({ kind: 'plan', level, period, category: category.id })}
              hover={c.hover}
              style={{
                flexGrow: 1,
                flexBasis: split ? 220 : undefined,
                padding: 14,
                borderRadius: 14,
                backgroundColor: c.night ? 'rgba(255,240,224,0.03)' : 'rgba(120,94,70,0.045)',
              }}
            >
              <Row gap={8}>
                <Dot category={category} />
                <Txt size={13} color={c.sub} style={styles.flex}>
                  Add a {levelNames[level].toLowerCase()} plan for {category.name}
                </Txt>
                <Plus size={15} color={c.faint} />
              </Row>
            </Press>
          );
        return plans.map((plan) => {
          const v = value(plan);
          return (
            <Press
              key={plan.id}
              label={`Open plan ${plan.title}`}
              onPress={() => open({ kind: 'plan', id: plan.id })}
              style={{
                flexGrow: 1,
                flexBasis: split ? 220 : undefined,
                padding: 14,
                borderRadius: 14,
                backgroundColor: tint.paper,
                borderWidth: 1,
                borderColor: tint.edge,
                gap: 9,
                opacity: plan.status === 'dropped' ? 0.5 : 1,
              }}
            >
              <Row gap={8}>
                <Dot category={category} />
                <Txt size={12} w={2} color={tint.ink} style={styles.flex}>
                  {category.name}
                </Txt>
                <PaceBadge state={paceOf(plan, v, today).state} />
              </Row>
              <Txt size={16} w={3} color={tint.ink} lines={2}>
                {plan.title}
              </Txt>
              {!!plan.outcome && (
                <Txt size={12} color={tint.ink} lines={2} style={{ opacity: 0.8 }}>
                  Done when: {plan.outcome}
                </Txt>
              )}
              <Row gap={8}>
                <MiniBar value={v} color={tint.edge} width={120} />
                <Txt size={12} w={3} color={tint.ink}>
                  {percent(v)}
                </Txt>
              </Row>
            </Press>
          );
        });
      })}
    </View>
  );
}

function WeekLine({
  week,
  categories,
  value,
}: {
  week: string;
  categories: Category[];
  value: Value;
}) {
  const { c, db } = useApp();
  const items = weekItems(db, week).filter((x) => categories.some((k) => k.id === x.plan.category));
  const done = items.filter((x) => x.step.done).length;
  return (
    <Press
      label={`Open week ${periodLabel(week, 'long')}`}
      onPress={() => zoomTo('Week', week)}
      hover={c.hover}
      style={{ borderRadius: 9, paddingVertical: 6, paddingHorizontal: 4 }}
    >
      <Row gap={8}>
        <Txt size={12} w={3} color={c.sub} style={{ width: 34 }}>
          {periodLabel(week)}
        </Txt>
        <Row gap={4} flex={1} style={{ flexWrap: 'wrap' }}>
          {categories.map((category) => {
            const plans = db.plans.filter(
              (p) =>
                p.level === 'week' &&
                p.period === week &&
                p.category === category.id &&
                p.status !== 'dropped',
            );
            if (!plans.length) return null;
            const tint = tintOf(category.tint, c.night);
            const v = plans.reduce((n, p) => n + value(p), 0) / plans.length;
            return (
              <View
                key={category.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                  borderRadius: 7,
                  backgroundColor: tint.paper,
                  maxWidth: '100%',
                }}
              >
                <Txt size={11} w={2} color={tint.ink} lines={1} style={{ flexShrink: 1 }}>
                  {plans[0].title}
                </Txt>
                <Txt size={11} w={3} color={tint.ink}>
                  {percent(v)}
                </Txt>
              </View>
            );
          })}
        </Row>
        {items.length > 0 && (
          <Txt size={11} color={c.sub}>
            {done}/{items.length}
          </Txt>
        )}
        <ChevronRight size={14} color={c.faint} />
      </Row>
    </Press>
  );
}

export function QuarterView({
  period,
  categories,
  value,
}: {
  period: string;
  categories: Category[];
  value: Value;
}) {
  const { c, db, open, split } = useApp();
  return (
    <Col gap={16}>
      <PlansStrip level="quarter" period={period} categories={categories} value={value} />
      <View style={{ flexDirection: split ? 'row' : 'column', gap: 14, alignItems: 'stretch' }}>
        {childPeriods(period).map((month) => (
          <Card key={month} flex={split ? 1 : undefined} gap={12}>
            <Press
              label={`Open month ${periodLabel(month, 'long')}`}
              onPress={() => zoomTo('Month', month)}
            >
              <Row gap={6}>
                <Txt size={17} w={3} style={styles.flex}>
                  {periodLabel(month, 'long')}
                </Txt>
                <ArrowUpRight size={16} color={c.sub} />
              </Row>
            </Press>
            {categories.map((category) => {
              const tint = tintOf(category.tint, c.night);
              const plans = db.plans
                .filter((p) => p.period === month && p.category === category.id)
                .sort(sortPlans);
              return plans.length ? (
                plans.map((plan) => (
                  <Press
                    key={plan.id}
                    label={`Open plan ${plan.title}`}
                    onPress={() => open({ kind: 'plan', id: plan.id })}
                  >
                    <Row gap={8}>
                      <Dot category={category} />
                      <Txt size={14} w={2} lines={2} style={styles.flex}>
                        {plan.title}
                      </Txt>
                      <MiniBar value={value(plan)} color={tint.edge} width={46} />
                      <Txt size={11} w={2} color={c.sub}>
                        {percent(value(plan))}
                      </Txt>
                    </Row>
                  </Press>
                ))
              ) : (
                <Press
                  key={category.id}
                  label={`Add month plan for ${periodLabel(month, 'long')} in ${category.name}`}
                  onPress={() =>
                    open({ kind: 'plan', level: 'month', period: month, category: category.id })
                  }
                >
                  <Row gap={8}>
                    <Dot category={category} />
                    <Txt size={13} color={c.faint} style={styles.flex}>
                      {category.name} · add a plan
                    </Txt>
                    <Plus size={14} color={c.faint} />
                  </Row>
                </Press>
              );
            })}
            <View style={{ height: 1, backgroundColor: c.rule }} />
            {childPeriods(month).map((week) => (
              <WeekLine key={week} week={week} categories={categories} value={value} />
            ))}
          </Card>
        ))}
      </View>
    </Col>
  );
}

export function MonthView({
  period,
  categories,
  value,
}: {
  period: string;
  categories: Category[];
  value: Value;
}) {
  const { c, db, open, today, mobile } = useApp();
  return (
    <Col gap={16}>
      <PlansStrip level="month" period={period} categories={categories} value={value} />
      {childPeriods(period).map((week) => {
        const items = weekItems(db, week).filter((x) =>
          categories.some((k) => k.id === x.plan.category),
        );
        const current = periodOfDay('week', today) === week;
        return (
          <Card key={week} gap={12} style={current ? { borderColor: c.rust } : undefined}>
            <Row gap={8}>
              <Press
                label={`Open week ${periodLabel(week, 'long')}`}
                onPress={() => zoomTo('Week', week)}
                style={styles.flex}
              >
                <Row gap={8}>
                  <Txt size={16} w={3}>
                    {periodLabel(week, 'long')}
                  </Txt>
                  {current && (
                    <Txt size={11} w={3} color={c.rust}>
                      THIS WEEK
                    </Txt>
                  )}
                  <ArrowUpRight size={15} color={c.sub} />
                </Row>
              </Press>
              {items.length > 0 && (
                <Txt size={12} color={c.sub}>
                  {items.filter((x) => x.step.done).length}/{items.length} items
                </Txt>
              )}
            </Row>
            {categories.map((category) => {
              const plans = db.plans
                .filter(
                  (p) => p.level === 'week' && p.period === week && p.category === category.id,
                )
                .sort(sortPlans);
              const tint = tintOf(category.tint, c.night);
              return plans.length ? (
                plans.map((plan) => (
                  <Press
                    key={plan.id}
                    label={`Open plan ${plan.title}`}
                    onPress={() => open({ kind: 'plan', id: plan.id })}
                  >
                    <Row gap={8}>
                      <Dot category={category} />
                      <Txt size={14} w={2} lines={1} style={styles.flex}>
                        {plan.title}
                      </Txt>
                      <MiniBar value={value(plan)} color={tint.edge} width={mobile ? 40 : 90} />
                      <Txt size={11} w={2} color={c.sub} style={{ width: 32, textAlign: 'right' }}>
                        {percent(value(plan))}
                      </Txt>
                    </Row>
                  </Press>
                ))
              ) : (
                <Press
                  key={category.id}
                  label={`Add week plan for ${periodLabel(week, 'long')} in ${category.name}`}
                  onPress={() =>
                    open({ kind: 'plan', level: 'week', period: week, category: category.id })
                  }
                >
                  <Row gap={8}>
                    <Dot category={category} />
                    <Txt size={13} color={c.faint} style={styles.flex}>
                      {category.name} · plan this week
                    </Txt>
                    <Plus size={14} color={c.faint} />
                  </Row>
                </Press>
              );
            })}
            <Row gap={4}>
              {weekDays(week).map((day) => {
                const list = items.filter((x) => x.step.day === day);
                const finished = list.filter((x) => x.step.done).length;
                return (
                  <Press
                    key={day}
                    label={`Open day ${weekday(day)} ${Number(day.slice(8))}`}
                    onPress={() => zoomTo('Day', day)}
                    hover={c.hover}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: 6,
                      borderRadius: 9,
                      backgroundColor: day === today ? c.mint : c.wash,
                    }}
                  >
                    <Txt size={10} w={2} color={c.sub}>
                      {weekday(day, mobile ? 'narrow' : 'short')} {Number(day.slice(8))}
                    </Txt>
                    <Txt size={12} w={3} color={list.length ? c.ink : c.faint}>
                      {list.length ? `${finished}/${list.length}` : '·'}
                    </Txt>
                  </Press>
                );
              })}
            </Row>
          </Card>
        );
      })}
    </Col>
  );
}

// Day picker used for items that are not on a day yet: one tap puts them on a weekday.
function DayChips({ item, week }: { item: WeekItem; week: string }) {
  const { c, change } = useApp();
  return (
    <Row gap={4}>
      {weekDays(week).map((day) => (
        <Press
          key={day}
          label={`Put ${item.step.text} on ${weekday(day)} ${Number(day.slice(8))}`}
          onPress={() =>
            change((s) => ({
              ...s,
              steps: s.steps.map((x) => (x.id === item.step.id ? { ...x, day } : x)),
            }))
          }
          hover={c.hover}
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: c.edge,
            backgroundColor: c.chip,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Txt size={11} w={3} color={c.sub}>
            {weekday(day, 'narrow')}
          </Txt>
        </Press>
      ))}
    </Row>
  );
}

function ItemCard({
  item,
  compact,
  draggable,
}: {
  item: WeekItem;
  compact?: boolean;
  draggable?: boolean;
}) {
  const { c, db, change, open } = useApp();
  const category = db.categories.find((k) => k.id === item.plan.category);
  const tint = tintOf(category?.tint, c.night);
  const blocks = blocksOf(db, item.step.id);
  const toggle = () =>
    change((s) => ({
      ...s,
      steps: s.steps.map((x) => (x.id === item.step.id ? { ...x, done: !x.done } : x)),
    }));
  // Dropped on a day column (or the "not on a day yet" tray) in the Week view.
  const moveTo = (zone: string) => {
    if (!zone.startsWith('day:')) return;
    const day = zone === 'day:none' ? undefined : zone.slice(4);
    if (day === item.step.day) return;
    undoable(
      db,
      change,
      `Moved “${item.step.text}” to ${day ? `${weekday(day)} ${Number(day.slice(8))}` : 'no day'}`,
      'move',
      (s) => ({
        ...s,
        steps: s.steps.map((x) => {
          if (x.id !== item.step.id) return x;
          const { day: _old, ...rest } = x;
          return day ? { ...rest, day } : rest;
        }),
      }),
    );
  };
  const card = (
    <Row
      gap={8}
      style={{
        alignItems: 'flex-start',
        padding: compact ? 8 : 10,
        borderRadius: 10,
        backgroundColor: tint.paper,
        borderLeftWidth: 3,
        borderLeftColor: tint.edge,
      }}
    >
      <Press
        label={`${item.step.done ? 'Undo' : 'Complete'} ${item.step.text}`}
        onPress={toggle}
        style={{
          width: 18,
          height: 18,
          marginTop: 1,
          borderRadius: 6,
          borderWidth: 1.5,
          borderColor: item.step.done ? c.accent : tint.edge,
          backgroundColor: item.step.done ? c.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {item.step.done && <Check size={12} color={c.onSolid} strokeWidth={3} />}
      </Press>
      <Press
        label={`Edit item ${item.step.text}`}
        onPress={() => open({ kind: 'item', id: item.step.id })}
        style={styles.flex}
      >
        <Col gap={3}>
          <Txt
            size={13}
            w={2}
            color={item.step.done ? c.sub : tint.ink}
            style={item.step.done ? { textDecorationLine: 'line-through' } : undefined}
          >
            {item.step.text}
          </Txt>
          {blocks.length > 0 && (
            <Row gap={4}>
              <CalendarClock size={11} color={tint.ink} />
              <Txt size={11} color={tint.ink}>
                {blocks
                  .map(
                    (b) => `${b.day === item.step.day ? '' : `${weekday(b.day)} `}${clock(b.time)}`,
                  )
                  .join(', ')}
              </Txt>
            </Row>
          )}
        </Col>
      </Press>
    </Row>
  );
  return draggable ? (
    <Draggable id={item.step.id} label={item.step.text} onDrop={moveTo}>
      {card}
    </Draggable>
  ) : (
    card
  );
}

export function WeekView({
  period,
  categories,
  value,
}: {
  period: string;
  categories: Category[];
  value: Value;
}) {
  const { c, db, open, today, split } = useApp();
  const drag = useDrag();
  const days = weekDays(period);
  const items = weekItems(db, period).filter((x) =>
    categories.some((k) => k.id === x.plan.category),
  );
  const loose = items.filter((x) => !x.step.day || !days.includes(x.step.day));
  const dragging = !!drag.id && items.some((x) => x.step.id === drag.id);
  const over = (zone: string) => dragging && drag.over === zone;
  return (
    <Col gap={16}>
      <PlansStrip level="week" period={period} categories={categories} value={value} />
      <Row gap={10} style={{ flexWrap: 'wrap' }}>
        <Txt size={13} color={c.sub} style={styles.flex}>
          {items.length
            ? `${items.filter((x) => x.step.done).length} of ${items.length} items done · ${split ? 'drag an item to another day, or ' : ''}tap it to give it a day or a calendar slot`
            : 'Add checklist items to the week plans above, then give each a day.'}
        </Txt>
        <Btn
          small
          tone="line"
          icon={ClipboardCheck}
          title="Weekly review"
          onPress={() => open({ kind: 'review', period })}
        />
      </Row>
      {loose.length > 0 && (
        <View {...dropZone('day:none')}>
          <Card gap={10} style={over('day:none') ? { borderColor: c.accent } : undefined}>
            <Caption>Not on a day yet</Caption>
            {loose.map((item) => (
              <View
                key={item.step.id}
                style={{
                  flexDirection: split ? 'row' : 'column',
                  gap: 8,
                  alignItems: split ? 'center' : 'stretch',
                }}
              >
                <View style={{ flex: 1 }}>
                  <ItemCard item={item} compact draggable={split} />
                </View>
                <DayChips item={item} week={period} />
              </View>
            ))}
          </Card>
        </View>
      )}
      <View style={{ flexDirection: split ? 'row' : 'column', gap: 10, alignItems: 'stretch' }}>
        {days.map((day) => {
          const list = items.filter((x) => x.step.day === day);
          const isToday = day === today;
          return (
            <View key={day} {...dropZone(`day:${day}`)} style={{ flex: split ? 1 : undefined }}>
              <Card
                gap={8}
                flex={split ? 1 : undefined}
                style={{
                  padding: 12,
                  minHeight: split ? 220 : undefined,
                  borderColor: over(`day:${day}`) ? c.accent : isToday ? c.rust : undefined,
                  backgroundColor: over(`day:${day}`) ? c.mint : undefined,
                }}
              >
                <Press
                  label={`Open day ${weekday(day)} ${Number(day.slice(8))}`}
                  onPress={() => zoomTo('Day', day)}
                  hover={c.hover}
                  style={{ borderRadius: 7, alignSelf: 'flex-start', paddingRight: 6 }}
                >
                  <Row gap={6}>
                    <Txt size={13} w={3} color={isToday ? c.rust : c.ink}>
                      {weekday(day)}
                    </Txt>
                    <Txt size={13} color={c.sub}>
                      {Number(day.slice(8))}
                    </Txt>
                    <ChevronRight size={13} color={c.faint} />
                  </Row>
                </Press>
                {list.map((item) => (
                  <ItemCard key={item.step.id} item={item} compact draggable={split} />
                ))}
                {!list.length && (
                  <Txt size={12} color={c.faint}>
                    —
                  </Txt>
                )}
              </Card>
            </View>
          );
        })}
      </View>
      {dragging && !loose.length && (
        <View {...dropZone('day:none')}>
          <Card gap={6} style={over('day:none') ? { borderColor: c.accent } : undefined}>
            <Caption>Not on a day yet</Caption>
            <Txt size={12} color={c.faint}>
              Drop here to take the item off its day.
            </Txt>
          </Card>
        </View>
      )}
    </Col>
  );
}

// One day up close: its roadmap items across categories, the calendar blocks planned for it,
// and this week's items without a day, ready to pull in.
export function DayView({ day, categories }: { day: string; categories: Category[] }) {
  const { c, db, change, split, mobile, setDay, navigate } = useApp();
  const week = periodOfDay('week', day);
  const items = weekItems(db, week).filter((x) => categories.some((k) => k.id === x.plan.category));
  const mine = items.filter((x) => x.step.day === day);
  const loose = items.filter((x) => !x.step.day && !x.step.done);
  const blocks = db.tasks.filter((t) => t.day === day).sort((a, b) => a.time - b.time);
  const label = `${weekday(day)} ${Number(day.slice(8))}`;
  const pullIn = (id: string) =>
    change((s) => ({ ...s, steps: s.steps.map((x) => (x.id === id ? { ...x, day } : x)) }));
  const column = split ? undefined : { alignSelf: 'stretch' as const };
  return (
    <Col gap={16}>
      <Row gap={10} style={{ flexWrap: 'wrap' }}>
        <Txt size={13} color={c.sub} style={styles.flex}>
          {mine.filter((x) => x.step.done).length} of {mine.length} roadmap item
          {mine.length === 1 ? '' : 's'} done · {blocks.length} calendar block
          {blocks.length === 1 ? '' : 's'}
        </Txt>
        <Btn small tone="line" title="Back to the week" onPress={() => zoomTo('Week', week)} />
      </Row>
      <View style={{ flexDirection: split ? 'row' : 'column', gap: 16, alignItems: 'flex-start' }}>
        <Card flex={split ? 1 : undefined} gap={10} style={column}>
          <Caption>Roadmap items</Caption>
          {mine.map((item) => (
            <ItemCard key={item.step.id} item={item} compact />
          ))}
          {!mine.length && (
            <Txt size={13} color={c.faint}>
              Nothing from your roadmap on {label} yet.
            </Txt>
          )}
          {loose.length > 0 && (
            <Col gap={8} style={{ marginTop: 6 }}>
              <Caption>Not on a day yet · pull in</Caption>
              {loose.map((item) => (
                <Row key={item.step.id} gap={8}>
                  <View style={{ flex: 1 }}>
                    <ItemCard item={item} compact />
                  </View>
                  <Btn
                    small
                    tone="soft"
                    icon={Plus}
                    title={label}
                    label={`Put ${item.step.text} on ${label}`}
                    onPress={() => pullIn(item.step.id)}
                  />
                </Row>
              ))}
            </Col>
          )}
        </Card>
        <Card flex={split ? 1 : undefined} gap={10} style={column}>
          <Caption>Calendar</Caption>
          {blocks.map((t) => (
            <Row key={t.id} gap={10}>
              <Txt size={12} w={3} color={c.sub} style={{ width: mobile ? 70 : 132 }}>
                {mobile ? clock(t.time) : `${clock(t.time)} – ${clock(t.time + t.minutes)}`}
              </Txt>
              <Txt
                size={14}
                w={2}
                lines={2}
                color={t.done ? c.sub : c.ink}
                style={[styles.flex, t.done ? { textDecorationLine: 'line-through' } : null]}
              >
                {t.title}
              </Txt>
              {t.item && <CalendarClock size={13} color={c.faint} />}
              {t.done && <Check size={14} color={c.accent} />}
            </Row>
          ))}
          {!blocks.length && (
            <Txt size={13} color={c.faint}>
              No calendar blocks on {label}.
            </Txt>
          )}
          <Btn
            small
            tone="line"
            title="Open in Plan"
            label={`Open ${label} in Plan`}
            onPress={() => {
              setDay(day);
              navigate('Plan');
            }}
          />
        </Card>
      </View>
    </Col>
  );
}

// Today screen: this week's roadmap at a glance, today's items to tick, and the review.
export function RoadmapToday() {
  const { db, c, today, navigate, open } = useApp();
  if (!db.plans.length) return null;
  const week = periodOfDay('week', today);
  const value = progressOf(db, today);
  const items = weekItems(db, week);
  const mine = items.filter((x) => x.step.day === today);
  const loose = items.filter((x) => !x.step.day && !x.step.done).length;
  const plans = db.plans
    .filter((p) => p.level === 'week' && p.period === week && p.status !== 'dropped')
    .sort(sortPlans);
  const reviewDay = localDate(today).getDay() === db.weekly;
  const openWeek = () => {
    zoomTo('Week', week);
    navigate('Roadmap');
  };
  return (
    <Card gap={12}>
      <Row gap={8}>
        <Col flex={1} gap={2}>
          <Caption>Roadmap · this week</Caption>
          <Txt size={17} w={3}>
            {periodLabel(week, 'long')}
          </Txt>
        </Col>
        <IconBtn
          icon={ArrowUpRight}
          label="Open this week in Roadmap"
          box={30}
          size={16}
          bg={c.wash}
          onPress={openWeek}
        />
      </Row>
      {plans.map((plan) => {
        const category = db.categories.find((k) => k.id === plan.category);
        const tint = tintOf(category?.tint, c.night);
        return (
          <Press
            key={plan.id}
            label={`Open plan ${plan.title}`}
            onPress={() => open({ kind: 'plan', id: plan.id })}
          >
            <Row gap={8}>
              <Dot category={category} />
              <Txt size={13} w={2} lines={1} style={styles.flex}>
                {plan.title}
              </Txt>
              <MiniBar value={value(plan)} color={tint.edge} width={56} />
              <Txt size={11} w={2} color={c.sub}>
                {percent(value(plan))}
              </Txt>
              <PaceBadge state={paceOf(plan, value(plan), today).state} />
            </Row>
          </Press>
        );
      })}
      {mine.length > 0 ? (
        <Col gap={6}>
          <Caption>Today</Caption>
          {mine.map((item) => (
            <ItemCard key={item.step.id} item={item} compact />
          ))}
        </Col>
      ) : (
        plans.length > 0 && (
          <Txt size={13} color={c.sub}>
            Nothing from your roadmap on today.
            {loose ? ` ${loose} item${loose === 1 ? ' is' : 's are'} waiting for a day.` : ''}
          </Txt>
        )
      )}
      {!plans.length && (
        <Btn small tone="soft" icon={Plus} title="Plan this week" onPress={openWeek} />
      )}
      {reviewDay && plans.length > 0 && (
        <Btn
          small
          tone="line"
          icon={ClipboardCheck}
          title="Review this week"
          onPress={() => open({ kind: 'review', period: week })}
        />
      )}
    </Card>
  );
}

export const currentWeek = (today: string) => {
  const now = isoWeek(today);
  return periodKey('week', now.year, now.week);
};

// Review tab: the roadmap year in one card, opening the full year review.
export function RoadmapRecapCard() {
  const { db, c, today, open } = useApp();
  if (!db.plans.length) return null;
  const year = Number(today.slice(0, 4));
  const recap = yearRecap(db, year, today);
  const shown = recap.categories.filter((row) => row.progress !== null || row.itemsPlanned > 0);
  return (
    <Card gap={12}>
      <Row gap={8}>
        <Col flex={1} gap={2}>
          <Caption>Roadmap · {year}</Caption>
          <Txt size={26} w={4}>
            {recap.overall === null ? '—' : percent(recap.overall)}
          </Txt>
        </Col>
      </Row>
      <Txt size={13} color={c.sub}>
        {recap.itemsDone} items finished · progress in {recap.activeWeeks} of {recap.elapsed} weeks
      </Txt>
      {shown.map((row) => (
        <Row key={row.category.id} gap={8}>
          <Dot category={row.category} />
          <Txt size={13} w={2} style={styles.flex}>
            {row.category.name}
          </Txt>
          <MiniBar
            value={row.progress ?? 0}
            color={tintOf(row.category.tint, c.night).edge}
            width={70}
          />
          <Txt size={12} color={c.sub} style={{ width: 34, textAlign: 'right' }}>
            {row.progress === null ? '—' : percent(row.progress)}
          </Txt>
        </Row>
      ))}
      <Btn
        small
        tone="line"
        title="Open year review"
        onPress={() => open({ kind: 'recap', period: `${year}` })}
      />
    </Card>
  );
}
