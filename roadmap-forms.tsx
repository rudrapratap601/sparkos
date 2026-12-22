// Roadmap dialogs: the plan editor, break-down into sub-plans, and category management.
import React, { useState } from 'react';
import { TextInput, View, useWindowDimensions } from 'react-native';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react-native';
import {
  isoWeek,
  isoWeekStart,
  key,
  shift,
  type PlanStep,
  type RoadmapLevel,
  type RoadmapPlan,
} from './model';
import {
  above,
  below,
  blankPlan,
  breakDown,
  childPeriods,
  childPlans,
  defaultYear,
  descendants,
  levelNames,
  mergeCategory,
  nextOrder,
  paceOf,
  parentOptions,
  parsePeriod,
  periodKey,
  periodLabel,
  periodOfDay,
  progressOf,
  removePlan,
  roadmapProblems,
  stepsOf,
  tintNames,
  tintOf,
  SHORT_MONTHS,
} from './roadmap';
import { lastRemoval, shownYear } from './roadmap-store';
import { Dot, MiniBar, PaceBadge } from './roadmap-view';
import {
  Btn,
  Caption,
  Choices,
  Col,
  Field,
  IconBtn,
  Line,
  Press,
  Row,
  Txt,
  styles,
  useApp,
  type Dialog,
} from './ui';

function Pair({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  return (
    <View style={{ flexDirection: width < 365 ? 'column' : 'row', gap: 14 }}>
      {React.Children.map(children, (child) => (
        <Col flex={width < 365 ? undefined : 1}>{child}</Col>
      ))}
    </View>
  );
}
function Hint({ children }: { children: React.ReactNode }) {
  const { c } = useApp();
  return (
    <Txt color={c.sub} size={13}>
      {children}
    </Txt>
  );
}
function Warning({ text }: { text: string }) {
  const { c } = useApp();
  return text ? (
    <Txt w={2} color={c.red} size={13}>
      {text}
    </Txt>
  ) : null;
}
const whole = (value: string, min: number) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= 9999999;

function defaultPeriod(level: RoadmapLevel, year: number, today: string) {
  if (level === 'week') {
    const now = isoWeek(today);
    return now.year === year ? periodKey('week', now.year, now.week) : periodKey('week', year, 1);
  }
  return Number(today.slice(0, 4)) === year ? periodOfDay(level, today) : periodKey(level, year, 1);
}
const stepWeek = (period: string, delta: number) => {
  const p = parsePeriod(period)!;
  return periodOfDay('week', shift(isoWeekStart(p.year, p.index), delta * 7));
};

function Chip({
  label,
  selected,
  onPress,
  children,
  disabled,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  const { c } = useApp();
  return (
    <Press
      label={label}
      onPress={onPress}
      disabled={disabled}
      style={{
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: selected ? c.accent : c.edge,
        backgroundColor: selected ? c.mint : c.chip,
      }}
    >
      <Row gap={6}>{children}</Row>
    </Press>
  );
}

function PeriodPicker({
  level,
  period,
  onChange,
}: {
  level: RoadmapLevel;
  period: string;
  onChange: (next: string) => void;
}) {
  const { c, today } = useApp();
  const p = parsePeriod(period)!;
  const year = p.year;
  const yearStep = (delta: number) => {
    const next = year + delta;
    if (level === 'week') onChange(periodKey('week', next, Math.min(p.index, 52)));
    else onChange(periodKey(level, next, p.index || 0));
  };
  if (level === 'week')
    return (
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <IconBtn
          icon={ChevronLeft}
          label="Previous week"
          onPress={() => onChange(stepWeek(period, -1))}
        />
        <Txt w={3} size={15} style={{ minWidth: 150, textAlign: 'center' }}>
          {periodLabel(period, 'long')}, {year}
        </Txt>
        <IconBtn
          icon={ChevronRight}
          label="Next week"
          onPress={() => onChange(stepWeek(period, 1))}
        />
        <Btn
          small
          tone="text"
          title="This week"
          onPress={() => onChange(periodOfDay('week', today))}
        />
      </Row>
    );
  return (
    <Col gap={8}>
      <Row gap={6}>
        <IconBtn icon={ChevronLeft} label="Previous year" onPress={() => yearStep(-1)} box={32} />
        <Txt w={3} size={15}>
          {year}
        </Txt>
        <IconBtn icon={ChevronRight} label="Next year" onPress={() => yearStep(1)} box={32} />
      </Row>
      {level !== 'year' && (
        <Row gap={6} style={{ flexWrap: 'wrap' }}>
          {(level === 'quarter' ? [1, 2, 3, 4] : Array.from({ length: 12 }, (_, i) => i + 1)).map(
            (index) => {
              const next = periodKey(level, year, index);
              return (
                <Chip
                  key={next}
                  label={periodLabel(next, 'long')}
                  selected={next === period}
                  onPress={() => onChange(next)}
                >
                  <Txt size={13} w={2} color={next === period ? c.accent : c.sub}>
                    {level === 'quarter' ? `Q${index}` : SHORT_MONTHS[index - 1]}
                  </Txt>
                </Chip>
              );
            },
          )}
        </Row>
      )}
    </Col>
  );
}

const basisOptions = (level: RoadmapLevel) =>
  [level === 'week' ? 'Checklist' : 'Sub-plans', 'My number', 'SPARK goal'] as const;

export function PlanForm({ id, level, period, category, parent }: Dialog) {
  const { db, c, today, change, close, notify, open } = useApp();
  const existing = db.plans.find((p) => p.id === id);
  const categories = [...db.categories]
    .filter((x) => !x.archived || x.id === existing?.category)
    .sort((a, b) => a.order - b.order);
  const startYear = shownYear.get() ?? defaultYear(db, today);
  const [data, set] = useState<RoadmapPlan>(
    () =>
      existing ??
      blankPlan({
        id: key(),
        level: level ?? 'year',
        period: period ?? defaultPeriod(level ?? 'year', startYear, today),
        parent: parent ?? '',
        category: category ?? categories[0]?.id ?? '',
      }),
  );
  const [items, setItems] = useState<PlanStep[]>(() => (existing ? stepsOf(db, existing.id) : []));
  const [draft, setDraft] = useState('');
  const [unit, setUnit] = useState(data.measure?.unit ?? '');
  const [target, setTarget] = useState(data.measure ? String(data.measure.target) : '');
  const [done, setDone] = useState(String(data.measure?.value ?? 0));
  const [error, warn] = useState('');
  const [confirming, confirm] = useState(false);
  const kids = existing ? childPlans(db, existing.id) : [];
  const choices = parentOptions(db, data.level, data.period, data.category).filter(
    (p) => p.id !== data.id,
  );
  const parentId = choices.some((p) => p.id === data.parent) ? data.parent : (choices[0]?.id ?? '');
  const value = progressOf(db, today);
  const options = basisOptions(data.level);
  const basisLabel =
    data.basis === 'children' ? options[0] : data.basis === 'measure' ? 'My number' : 'SPARK goal';
  const patch = (fields: Partial<RoadmapPlan>) => set((v) => ({ ...v, ...fields }));
  const addItem = () => {
    const words = draft.trim();
    if (!words) return;
    setItems((list) => [
      ...list,
      { id: key(), plan: data.id, text: words.slice(0, 300), done: false, order: list.length },
    ]);
    setDraft('');
  };

  const build = (): RoadmapPlan | null => {
    const title = data.title.trim();
    if (!title) return (warn('Give the plan a title.'), null);
    if (!categories.some((x) => x.id === data.category)) return (warn('Choose a category.'), null);
    if (parsePeriod(data.period)?.level !== data.level)
      return (warn('Choose a valid period.'), null);
    let measure: RoadmapPlan['measure'];
    if (data.basis === 'measure') {
      if (!whole(target, 1) || !whole(done, 0))
        return (warn('Set a whole-number target above 0 and the amount done so far.'), null);
      measure = { unit: unit.trim().slice(0, 40), target: Number(target), value: Number(done) };
    }
    if (data.basis === 'goal' && !db.goals.some((g) => g.id === data.goal))
      return (warn('Choose the SPARK goal this plan follows.'), null);
    return {
      ...data,
      title: title.slice(0, 160),
      outcome: data.outcome.trim(),
      notes: data.notes.trim(),
      parent: parentId,
      measure,
      goal: data.basis === 'goal' ? data.goal : '',
      order: existing ? data.order : nextOrder(db, data.period, data.category),
    };
  };
  const save = () => {
    const plan = build();
    if (!plan) return;
    const apply = (s: typeof db) => {
      let plans = existing ? s.plans.map((p) => (p.id === plan.id ? plan : p)) : [...s.plans, plan];
      if (existing && existing.category !== plan.category) {
        const under = new Set(descendants(s, plan.id).map((p) => p.id));
        plans = plans.map((p) => (under.has(p.id) ? { ...p, category: plan.category } : p));
      }
      const steps =
        plan.level === 'week'
          ? [
              ...s.steps.filter((x) => x.plan !== plan.id),
              ...items.map((x, order) => ({ ...x, plan: plan.id, order })),
            ]
          : s.steps;
      return { ...s, plans, steps };
    };
    const problems = roadmapProblems(apply(db));
    if (problems.length)
      return warn('This change would break the plan tree. Check the period and parent.');
    change(apply);
    close();
    notify(existing ? 'Plan saved' : `${levelNames[plan.level]} plan added`);
  };
  const remove = () => {
    if (!existing) return;
    if (!confirming) return confirm(true);
    const { removed } = removePlan(db, existing.id);
    change((s) => removePlan(s, existing.id).db);
    const others = removed.plans.length - 1;
    lastRemoval.set({
      label: `Deleted “${existing.title}”${others ? ` and ${others} sub-plan${others === 1 ? '' : 's'}` : ''}`,
      removed,
      at: Date.now(),
    });
    close();
  };
  // Week plans: carry unfinished items into next week's plan in the same category.
  const carry = () => {
    if (!existing || existing.level !== 'week') return;
    const nextPeriod = stepWeek(existing.period, 1);
    const open_ = items.filter((x) => !x.done);
    if (!open_.length) return warn('Every item is done; nothing to carry over.');
    change((s) => {
      let target = s.plans.find(
        (p) =>
          p.level === 'week' &&
          p.period === nextPeriod &&
          p.category === existing.category &&
          p.status !== 'dropped',
      );
      let plans = s.plans;
      if (!target) {
        target = blankPlan({
          id: key(),
          level: 'week',
          period: nextPeriod,
          parent: parentOptions(s, 'week', nextPeriod, existing.category)[0]?.id ?? '',
          category: existing.category,
          title: existing.title,
          outcome: existing.outcome,
          order: nextOrder(s, nextPeriod, existing.category),
        });
        plans = [...plans, target];
      }
      const moving = new Set(open_.map((x) => x.id));
      const start = s.steps.filter((x) => x.plan === target!.id).length;
      let n = 0;
      return {
        ...s,
        plans,
        steps: s.steps.map((x) =>
          moving.has(x.id) ? { ...x, plan: target!.id, order: start + n++ } : x,
        ),
      };
    });
    close();
    notify(
      `${open_.length} item${open_.length === 1 ? '' : 's'} moved to ${periodLabel(nextPeriod)}`,
    );
  };

  const pace = existing ? paceOf(existing, value(existing), today) : null;
  const under = existing ? descendants(db, existing.id).length : 0;
  return (
    <>
      {existing && pace && (
        <Row gap={10}>
          <MiniBar
            value={value(existing)}
            color={tintOf(categories.find((x) => x.id === existing.category)?.tint, c.night).edge}
            width={120}
          />
          <Txt w={3} size={13}>
            {Math.round(value(existing) * 100)}%
          </Txt>
          <PaceBadge state={pace.state} />
        </Row>
      )}
      {!existing && !level && (
        <Col gap={8}>
          <Caption>Level</Caption>
          <Choices
            options={['Year', 'Quarter', 'Month', 'Week'] as const}
            value={levelNames[data.level] as 'Year' | 'Quarter' | 'Month' | 'Week'}
            onPick={(name) => {
              const next = name.toLowerCase() as RoadmapLevel;
              patch({
                level: next,
                period: defaultPeriod(next, startYear, today),
                basis: 'children',
              });
            }}
          />
        </Col>
      )}
      <Col gap={8}>
        <Caption>{levelNames[data.level]}</Caption>
        {kids.length ? (
          <Hint>
            {periodLabel(data.period, 'long')} · move or delete its sub-plans before changing the
            period.
          </Hint>
        ) : (
          <PeriodPicker
            level={data.level}
            period={data.period}
            onChange={(next) => patch({ period: next })}
          />
        )}
      </Col>
      <Col gap={8}>
        <Caption>Category</Caption>
        <Row gap={7} style={{ flexWrap: 'wrap' }}>
          {categories.map((x) => (
            <Chip
              key={x.id}
              label={`Category ${x.name}`}
              selected={x.id === data.category}
              onPress={() => patch({ category: x.id })}
            >
              <Dot category={x} />
              <Txt size={13} w={2} color={x.id === data.category ? c.accent : c.ink}>
                {x.name}
              </Txt>
            </Chip>
          ))}
        </Row>
      </Col>
      {above[data.level] && (
        <Hint>
          {choices.length
            ? `Part of: ${choices.find((p) => p.id === parentId)?.title} (${periodLabel(choices.find((p) => p.id === parentId)!.period, 'long')})`
            : `No ${levelNames[above[data.level]!].toLowerCase()} plan in this category covers this period, so it sits at the top of the roadmap.`}
        </Hint>
      )}
      {choices.length > 1 && (
        <Row gap={7} style={{ flexWrap: 'wrap' }}>
          {choices.map((p) => (
            <Chip
              key={p.id}
              label={`Part of ${p.title}`}
              selected={p.id === parentId}
              onPress={() => patch({ parent: p.id })}
            >
              <Txt size={12} w={2}>
                {p.title}
              </Txt>
            </Chip>
          ))}
        </Row>
      )}
      <Field
        label="Title"
        placeholder={
          data.level === 'year'
            ? 'Become an elite-level engineer'
            : data.level === 'quarter'
              ? 'Complete backend + AI'
              : data.level === 'month'
                ? 'Strong at backend'
                : 'REST APIs with Express'
        }
        value={data.title}
        onChangeText={(title) => patch({ title })}
      />
      <Field
        label="Done when…"
        placeholder="I can build and deploy a REST API with authentication"
        value={data.outcome}
        onChangeText={(outcome) => patch({ outcome })}
        multiline
      />
      {data.level === 'week' && (
        <Col gap={8}>
          <Caption>Checklist</Caption>
          {items.map((item) => (
            <Row key={item.id} gap={8}>
              <Press
                label={`${item.done ? 'Undo' : 'Complete'} ${item.text}`}
                onPress={() =>
                  setItems((list) =>
                    list.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)),
                  )
                }
                style={[
                  styles.center,
                  {
                    width: 22,
                    height: 22,
                    borderRadius: 7,
                    borderWidth: 1.5,
                    borderColor: item.done ? c.accent : c.faint,
                    backgroundColor: item.done ? c.accent : 'transparent',
                  },
                ]}
              >
                {item.done && <Check size={13} color={c.onSolid} strokeWidth={3} />}
              </Press>
              <Txt
                size={14}
                style={[
                  styles.flex,
                  item.done ? { textDecorationLine: 'line-through', color: c.sub } : null,
                ]}
              >
                {item.text}
              </Txt>
              <IconBtn
                icon={Trash2}
                label={`Remove ${item.text}`}
                size={15}
                box={30}
                onPress={() => setItems((list) => list.filter((x) => x.id !== item.id))}
              />
            </Row>
          ))}
          <Row gap={8}>
            <TextInput
              accessibilityLabel="New checklist item"
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={addItem}
              placeholder="Build a CRUD API with Express"
              placeholderTextColor={c.faint}
              maxLength={300}
              style={{
                flex: 1,
                color: c.ink,
                backgroundColor: c.base,
                borderWidth: 1,
                borderColor: c.rule,
                borderRadius: 11,
                paddingHorizontal: 13,
                paddingVertical: 10,
                fontSize: 15,
                fontFamily: 'DMRegular',
              }}
            />
            <Btn small tone="soft" icon={Plus} title="Add item" onPress={addItem} />
          </Row>
        </Col>
      )}
      <Col gap={8}>
        <Caption>Progress comes from</Caption>
        <Choices
          options={options}
          value={basisLabel as (typeof options)[number]}
          onPick={(choice) =>
            patch({
              basis:
                choice === 'My number' ? 'measure' : choice === 'SPARK goal' ? 'goal' : 'children',
            })
          }
        />
        {data.basis === 'measure' && (
          <Pair>
            <Field
              label="Unit"
              placeholder="projects"
              value={unit}
              onChangeText={setUnit}
              maxLength={40}
            />
            <Field
              label="Target"
              value={target}
              onChangeText={setTarget}
              keyboardType="number-pad"
            />
            <Field
              label="Done so far"
              value={done}
              onChangeText={setDone}
              keyboardType="number-pad"
            />
          </Pair>
        )}
        {data.basis === 'goal' &&
          (db.goals.length ? (
            <Row gap={7} style={{ flexWrap: 'wrap' }}>
              {db.goals.map((g) => (
                <Chip
                  key={g.id}
                  label={`Follow goal ${g.name}`}
                  selected={data.goal === g.id}
                  onPress={() => patch({ goal: g.id })}
                >
                  <Txt size={13} w={2}>
                    {g.name}
                  </Txt>
                </Chip>
              ))}
            </Row>
          ) : (
            <Hint>Create a SPARK goal on the Goals tab first.</Hint>
          ))}
      </Col>
      <Col gap={8}>
        <Caption>Status</Caption>
        <Choices
          options={['Active', 'Done', 'Dropped'] as const}
          value={data.status === 'active' ? 'Active' : data.status === 'done' ? 'Done' : 'Dropped'}
          onPick={(choice) => patch({ status: choice.toLowerCase() as RoadmapPlan['status'] })}
        />
      </Col>
      <Field
        label="Notes and resources"
        placeholder="Course links, books, project ideas"
        value={data.notes}
        onChangeText={(notes) => patch({ notes })}
        multiline
      />
      {existing && below[existing.level] && (
        <Col gap={8}>
          <Line />
          <Caption>{`${levelNames[below[existing.level]!]} plans`}</Caption>
          {kids.map((kid) => (
            <Press
              key={kid.id}
              label={`Open plan ${kid.title}`}
              onPress={() => open({ kind: 'plan', id: kid.id })}
            >
              <Row gap={8} style={{ minHeight: 30 }}>
                <Txt size={12} w={3} color={c.sub} style={{ width: 44 }}>
                  {periodLabel(kid.period)}
                </Txt>
                <Txt size={14} w={2} lines={1} style={styles.flex}>
                  {kid.title}
                </Txt>
                <Txt size={12} color={c.sub}>
                  {Math.round(value(kid) * 100)}%
                </Txt>
              </Row>
            </Press>
          ))}
          {!kids.length && (
            <Hint>No {levelNames[below[existing.level]!].toLowerCase()} plans yet.</Hint>
          )}
          <Btn
            tone="line"
            icon={Plus}
            title={`Break down into ${levelNames[below[existing.level]!].toLowerCase()}s`}
            onPress={() => open({ kind: 'breakdown', id: existing.id })}
          />
        </Col>
      )}
      <Warning text={error} />
      <Btn title={existing ? 'Save plan' : 'Add plan'} onPress={save} />
      {existing?.level === 'week' && (
        <Btn tone="line" title="Carry unfinished items to next week" onPress={carry} />
      )}
      {existing && (
        <Btn
          tone={confirming ? 'danger' : 'text'}
          icon={Trash2}
          title={
            confirming
              ? `Confirm delete${under ? ` with ${under} sub-plan${under === 1 ? '' : 's'}` : ''}`
              : 'Delete plan'
          }
          onPress={remove}
        />
      )}
    </>
  );
}

export function BreakDownForm({ id }: Dialog) {
  const { db, c, change, close, notify } = useApp();
  const parent = db.plans.find((p) => p.id === id);
  const [titles, setTitles] = useState<Record<string, string>>({});
  if (!parent || !below[parent.level]) return <Hint>This plan cannot be broken down further.</Hint>;
  const level = below[parent.level]!;
  const kids = childPlans(db, parent.id);
  const periods = childPeriods(parent.period);
  const save = () => {
    const made = breakDown(db, parent, titles, key);
    if (!made.length) return close();
    change((s) => ({ ...s, plans: [...s.plans, ...made] }));
    close();
    notify(
      `${made.length} ${levelNames[level].toLowerCase()} plan${made.length === 1 ? '' : 's'} added`,
    );
  };
  return (
    <>
      <Hint>
        Break “{parent.title}” into {levelNames[level].toLowerCase()}s. Name the ones you want now;
        leave the rest empty and add them later.
      </Hint>
      {periods.map((period) => {
        const have = kids.filter((k) => k.period === period);
        return have.length ? (
          <Row key={period} gap={10} style={{ minHeight: 40 }}>
            <Txt size={13} w={3} color={c.sub} style={{ width: 120 }}>
              {periodLabel(period, 'long')}
            </Txt>
            <Txt size={14} w={2} style={styles.flex}>
              {have.map((k) => k.title).join(' · ')}
            </Txt>
            <Check size={16} color={c.accent} />
          </Row>
        ) : (
          <Field
            key={period}
            label={periodLabel(period, 'long')}
            placeholder={
              level === 'week'
                ? 'This week’s focus'
                : `What should ${periodLabel(period, 'long')} achieve?`
            }
            value={titles[period] ?? ''}
            onChangeText={(text) => setTitles((all) => ({ ...all, [period]: text }))}
          />
        );
      })}
      <Btn title={`Add ${levelNames[level].toLowerCase()} plans`} onPress={save} />
    </>
  );
}

export function CategoriesForm() {
  const { db, c, change, notify } = useApp();
  const list = [...db.categories].sort((a, b) => a.order - b.order);
  const [name, setName] = useState('');
  const [palette, showPalette] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, warn] = useState('');
  const count = (id: string) => db.plans.filter((p) => p.category === id).length;
  const update = (id: string, fields: Partial<(typeof list)[number]>) =>
    change((s) => ({
      ...s,
      categories: s.categories.map((x) => (x.id === id ? { ...x, ...fields } : x)),
    }));
  const reorder = (id: string, delta: number) => {
    const ids = list.map((x) => x.id);
    const from = ids.indexOf(id);
    const to = from + delta;
    if (to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    change((s) => ({
      ...s,
      categories: s.categories.map((x) => ({ ...x, order: ids.indexOf(x.id) })),
    }));
  };
  const add = () => {
    const words = name.trim().slice(0, 60);
    if (!words) return warn('Name the category.');
    if (list.some((x) => x.name.toLowerCase() === words.toLowerCase()))
      return warn('That category already exists.');
    const used = new Set(list.map((x) => x.tint));
    const tint = tintNames.find((t) => !used.has(t)) ?? tintNames[list.length % tintNames.length];
    change((s) => ({
      ...s,
      categories: [...s.categories, { id: key(), name: words, tint, order: s.categories.length }],
    }));
    setName('');
    warn('');
    notify('Category added');
  };
  const remove = (id: string, into?: string) => {
    if (into) change((s) => mergeCategory(s, id, into));
    else change((s) => ({ ...s, categories: s.categories.filter((x) => x.id !== id) }));
    setDeleting(null);
    notify(into ? 'Plans moved and category removed' : 'Category removed');
  };
  return (
    <>
      <Hint>
        Each category is a lane on the roadmap. Archive one to hide it while keeping its history, or
        delete it — its plans can move to another category first.
      </Hint>
      {list.map((x, i) => {
        const tint = tintOf(x.tint, c.night);
        const plans = count(x.id);
        return (
          <Col key={x.id} gap={8} style={{ opacity: x.archived ? 0.6 : 1 }}>
            <Row gap={8}>
              <Press
                label={`Colour of ${x.name}`}
                onPress={() => showPalette((v) => (v === x.id ? null : x.id))}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  backgroundColor: tint.paper,
                  borderWidth: 2,
                  borderColor: tint.edge,
                }}
              >
                <View />
              </Press>
              <NameField name={x.name} onCommit={(next) => update(x.id, { name: next })} />
              <Txt size={12} color={c.sub} style={{ width: 58 }}>
                {plans} plan{plans === 1 ? '' : 's'}
              </Txt>
              <IconBtn
                icon={ArrowUp}
                label={`Move ${x.name} up`}
                size={15}
                box={30}
                disabled={i === 0}
                onPress={() => reorder(x.id, -1)}
              />
              <IconBtn
                icon={ArrowDown}
                label={`Move ${x.name} down`}
                size={15}
                box={30}
                disabled={i === list.length - 1}
                onPress={() => reorder(x.id, 1)}
              />
              <IconBtn
                icon={x.archived ? ArchiveRestore : Archive}
                label={`${x.archived ? 'Restore' : 'Archive'} ${x.name}`}
                size={15}
                box={30}
                onPress={() => update(x.id, { archived: x.archived ? undefined : true })}
              />
              <IconBtn
                icon={Trash2}
                label={`Delete ${x.name}`}
                size={15}
                box={30}
                disabled={list.length === 1}
                onPress={() => (plans ? setDeleting(x.id) : remove(x.id))}
              />
            </Row>
            {palette === x.id && (
              <Row gap={6} style={{ flexWrap: 'wrap', marginLeft: 38 }}>
                {tintNames.map((t) => {
                  const swatch = tintOf(t, c.night);
                  return (
                    <Press
                      key={t}
                      label={`${t} colour`}
                      onPress={() => {
                        update(x.id, { tint: t });
                        showPalette(null);
                      }}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                        backgroundColor: swatch.edge,
                        borderWidth: t === x.tint ? 3 : 0,
                        borderColor: c.ink,
                      }}
                    >
                      <View />
                    </Press>
                  );
                })}
              </Row>
            )}
            {deleting === x.id && (
              <Col
                gap={8}
                style={{ marginLeft: 38, padding: 12, borderRadius: 12, backgroundColor: c.rose }}
              >
                <Txt size={13} w={2} color={c.red}>
                  Move its {plans} plan{plans === 1 ? '' : 's'} to:
                </Txt>
                <Row gap={7} style={{ flexWrap: 'wrap' }}>
                  {list
                    .filter((y) => y.id !== x.id)
                    .map((y) => (
                      <Chip
                        key={y.id}
                        label={`Move plans to ${y.name}`}
                        selected={false}
                        onPress={() => remove(x.id, y.id)}
                      >
                        <Dot category={y} />
                        <Txt size={13} w={2}>
                          {y.name}
                        </Txt>
                      </Chip>
                    ))}
                </Row>
                <Btn small tone="text" title="Keep category" onPress={() => setDeleting(null)} />
              </Col>
            )}
          </Col>
        );
      })}
      <Line />
      <Field
        label="New category"
        placeholder="Mind (Naam Jaap)"
        value={name}
        onChangeText={setName}
        maxLength={60}
      />
      <Warning text={error} />
      <Btn title="Add category" icon={Plus} onPress={add} />
    </>
  );
}

function NameField({ name, onCommit }: { name: string; onCommit: (next: string) => void }) {
  const { c } = useApp();
  const [value, setValue] = useState(name);
  const commit = () => {
    const next = value.trim().slice(0, 60);
    if (next && next !== name) onCommit(next);
    else setValue(name);
  };
  return (
    <TextInput
      accessibilityLabel={`Rename ${name}`}
      value={value}
      onChangeText={setValue}
      onBlur={commit}
      onSubmitEditing={commit}
      maxLength={60}
      style={{
        flex: 1,
        minWidth: 0,
        color: c.ink,
        backgroundColor: c.base,
        borderWidth: 1,
        borderColor: c.rule,
        borderRadius: 10,
        paddingHorizontal: 11,
        paddingVertical: 8,
        fontSize: 14,
        fontFamily: 'DMMedium',
      }}
    />
  );
}
