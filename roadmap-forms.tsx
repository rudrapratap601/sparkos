// Roadmap dialogs: the plan editor, break-down into sub-plans, and category management.
import React, { useState } from 'react';
import { TextInput, View, useWindowDimensions } from 'react-native';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react-native';
import {
  categoryIcons,
  clock,
  currentHabits,
  hourMinute,
  isCurrent,
  isoWeek,
  isoWeekStart,
  key,
  localDate,
  parseTime,
  shift,
  type PlanStep,
  type RoadmapLevel,
  type RoadmapPlan,
} from './model';
import {
  above,
  below,
  blankPlan,
  blocksOf,
  breakDown,
  closeWeek,
  childPeriods,
  childPlans,
  copyMonth,
  copyWeek,
  defaultYear,
  descendants,
  duplicatePlan,
  itemFocus,
  levelNames,
  mergeCategory,
  moveTree,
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
  scheduleItem,
  shiftPeriod,
  shiftWeek,
  stepsOf,
  tintNames,
  tintOf,
  weekDays,
  weekItems,
  yearRecap,
  SHORT_MONTHS,
  type ReviewChoice,
} from './roadmap';
import { shownYear, undoable } from './roadmap-store';
import { useLink } from './cloud';
import { CATEGORY_ICONS, Dot, MiniBar, PaceBadge, percent } from './roadmap-parts';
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
// An id source that replays the same ids each time it is restarted, so an edit computed once for
// its undo record and again on the live workspace creates identical rows.
function repeatable() {
  const ids: string[] = [];
  return () => {
    let n = 0;
    return () => ((ids[n] ??= key()), ids[n++]);
  };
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

type Link = NonNullable<ReturnType<typeof useLink>>;
// Optional AI help through your own server. Hidden unless the server has a Groq key; asks once
// per device. Suggestions only fill the form; nothing is saved until you press the save button.
function AiSuggest({ label, run }: { label: string; run: (link: Link) => Promise<void> }) {
  const link = useLink();
  const { c } = useApp();
  const [state, setState] = useState<{ busy?: boolean; error?: string; consent?: boolean }>({});
  if (!link?.ai) return null;
  const go = async () => {
    if (!link.aiConsent) return setState({ consent: true });
    setState({ busy: true });
    try {
      await run(link);
      setState({});
    } catch (error) {
      setState({
        error: error instanceof Error ? error.message : 'AI suggestions are unavailable.',
      });
    }
  };
  return (
    <Col gap={6}>
      <Btn
        small
        tone="soft"
        icon={Sparkles}
        title={state.busy ? 'Asking…' : label}
        disabled={state.busy}
        onPress={go}
      />
      {state.consent && (
        <Col gap={6}>
          <Hint>
            Send this plan's title and outcome, the title of the plan above it and the period names
            to Groq for suggestions? Nothing else from your workspace is sent.
          </Hint>
          <Row gap={8}>
            <Btn
              small
              title="Allow on this device"
              onPress={() => {
                link.allowAi(true);
                setState({});
              }}
            />
            <Btn small tone="text" title="Not now" onPress={() => setState({})} />
          </Row>
        </Col>
      )}
      {!!state.error && (
        <Txt size={12} color={c.red}>
          {state.error}
        </Txt>
      )}
    </Col>
  );
}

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
  // Applies the form to a workspace: the plan itself, its category for sub-plans, its checklist.
  // A new period moves the plan with its sub-plans and the weekdays of its items.
  const persist = (plan: RoadmapPlan) => (s: typeof db) => {
    const moving = !!existing && existing.period !== plan.period;
    const fields = moving ? { ...plan, period: existing.period } : plan;
    let plans = existing ? s.plans.map((p) => (p.id === plan.id ? fields : p)) : [...s.plans, plan];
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
    const next = { ...s, plans, steps };
    return moving ? moveTree(next, plan.id, plan.period) : next;
  };
  const save = () => {
    const plan = build();
    if (!plan) return;
    const apply = persist(plan);
    const problems = roadmapProblems(apply(db));
    if (problems.length)
      return warn('This change would break the plan tree. Check the period and parent.');
    if (existing && existing.period !== plan.period) {
      const moved = descendants(db, existing.id).length;
      undoable(
        db,
        change,
        `Moved “${plan.title}” to ${periodLabel(plan.period, 'long')}${moved ? ` with ${moved} sub-plan${moved === 1 ? '' : 's'}` : ''}`,
        'move',
        apply,
      );
    } else change(apply);
    close();
    notify(existing ? 'Plan saved' : `${levelNames[plan.level]} plan added`);
  };
  const duplicate = () => {
    if (!existing) return;
    const ids = repeatable();
    const copies = descendants(db, existing.id).filter((p) => p.status !== 'dropped').length;
    undoable(
      db,
      change,
      `Duplicated “${existing.title}”${copies ? ` with ${copies} sub-plan${copies === 1 ? '' : 's'}` : ''}`,
      'duplicate',
      (s) => duplicatePlan(s, existing.id, ids()).db,
    );
    close();
    notify('Copy added in the same period');
  };
  // Templates: save the edits, then reuse this week or month as the start of later ones.
  const reuse = (count: number) => {
    const plan = build();
    if (!plan || !existing) return;
    const apply = persist(plan);
    if (roadmapProblems(apply(db)).length)
      return warn('This change would break the plan tree. Check the period and parent.');
    const targets = Array.from({ length: count }, (_, i) => shiftPeriod(plan.period, i + 1));
    const run = (s: typeof db, makeId: () => string) =>
      plan.level === 'week'
        ? copyWeek(apply(s), plan.id, targets, makeId)
        : copyMonth(apply(s), plan.id, targets[0], makeId);
    // Try once to report the result, then apply the same ids to the live workspace.
    const ids: string[] = [];
    const trial = run(db, () => {
      const id = key();
      ids.push(id);
      return id;
    });
    if (!trial.created.length)
      return warn(
        `${targets.map((t) => periodLabel(t)).join(', ')} already ${targets.length === 1 ? 'has' : 'have'} this plan.`,
      );
    const made = trial.created
      .filter((p) => p.level === plan.level)
      .map((p) => periodLabel(p.period));
    undoable(db, change, `Copied “${plan.title}” to ${made.join(', ')}`, 'copy', (s) => {
      let n = 0;
      return run(s, () => ids[n++] ?? key()).db;
    });
    close();
    notify(`Copied to ${made.join(', ')}`);
  };
  const remove = () => {
    if (!existing) return;
    if (!confirming) return confirm(true);
    const others = descendants(db, existing.id).length;
    undoable(
      db,
      change,
      `Deleted “${existing.title}”${others ? ` and ${others} sub-plan${others === 1 ? '' : 's'}` : ''}`,
      'delete',
      (s) => removePlan(s, existing.id).db,
    );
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
        <PeriodPicker
          level={data.level}
          period={data.period}
          onChange={(next) => patch({ period: next })}
        />
        {kids.length > 0 && existing && data.period !== existing.period && (
          <Hint>
            Saving moves its {under} sub-plan{under === 1 ? '' : 's'} along, each to the same place
            in {periodLabel(data.period, 'long')}.
          </Hint>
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
          <AiSuggest
            label="Suggest items with AI"
            run={async (link) => {
              if (!data.title.trim()) throw new Error('Give the week plan a title first.');
              const names = await link.suggest({
                kind: 'items',
                title: data.title.trim(),
                outcome: data.outcome.trim(),
                parent: choices.find((p) => p.id === parentId)?.title,
              });
              setItems((list) => [
                ...list,
                ...names
                  .filter((name) => !list.some((x) => x.text.toLowerCase() === name.toLowerCase()))
                  .map((text, i) => ({
                    id: key(),
                    plan: data.id,
                    text: text.slice(0, 300),
                    done: false,
                    order: list.length + i,
                  })),
              ]);
            }}
          />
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
              {db.goals
                .filter((g) => isCurrent(db, g) || g.id === data.goal)
                .map((g) => (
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
      {(existing?.level === 'week' || existing?.level === 'month') && (
        <Col gap={8}>
          <Caption>Use as a template</Caption>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Btn
              small
              tone="line"
              title={existing.level === 'week' ? 'Copy to next week' : 'Copy to next month'}
              onPress={() => reuse(1)}
            />
            {existing.level === 'week' && (
              <Btn small tone="line" title="Repeat for the next 4 weeks" onPress={() => reuse(4)} />
            )}
          </Row>
          <Hint>
            {existing.level === 'week'
              ? 'Copies the title, outcome and checklist. Items start unticked and keep their weekday.'
              : 'Copies this month and its week plans into next month, week by week.'}
          </Hint>
        </Col>
      )}
      {existing && (
        <Btn
          tone="line"
          icon={Copy}
          title="Duplicate plan"
          label={`Duplicate ${existing.title}`}
          onPress={duplicate}
        />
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
  const unplanned = periods.filter((period) => !kids.some((k) => k.period === period));
  const save = () => {
    const made = breakDown(db, parent, titles, key);
    if (!made.length) return close();
    const label = `${made.length} ${levelNames[level].toLowerCase()} plan${made.length === 1 ? '' : 's'} added`;
    undoable(db, change, `${label} to “${parent.title}”`, 'break down', (s) => ({
      ...s,
      plans: [...s.plans, ...made],
    }));
    close();
    notify(label);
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
      {unplanned.length > 0 && (
        <AiSuggest
          label="Suggest with AI"
          run={async (link) => {
            // Only empty fields are filled, so skip the call when there is nothing left to fill.
            if (unplanned.every((period) => titles[period]?.trim()))
              throw new Error('Every field has a title. Clear one to get a suggestion for it.');
            const names = await link.suggest({
              kind: 'periods',
              title: parent.title,
              outcome: parent.outcome,
              parent: db.plans.find((p) => p.id === parent.parent)?.title,
              periods: unplanned.map((period) => periodLabel(period, 'long')),
            });
            setTitles((all) => {
              const next = { ...all };
              unplanned.forEach((period, i) => {
                if (!next[period]?.trim() && names[i]) next[period] = names[i].slice(0, 160);
              });
              return next;
            });
          }}
        />
      )}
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
    // Habits shown beside a removed category follow its plans, or are simply unlinked.
    const relink = (s: typeof db) => ({
      ...s,
      habits: s.habits.map((h) => {
        if (h.category !== id) return h;
        const { category: _old, ...rest } = h;
        return into ? { ...rest, category: into } : rest;
      }),
    });
    if (into) change((s) => relink(mergeCategory(s, id, into)));
    else change((s) => relink({ ...s, categories: s.categories.filter((x) => x.id !== id) }));
    setDeleting(null);
    notify(into ? 'Plans moved and category removed' : 'Category removed');
  };
  const linkHabit = (habit: string, category: string) =>
    change((s) => ({
      ...s,
      habits: s.habits.map((h) => {
        if (h.id !== habit) return h;
        const { category: old, ...rest } = h;
        return old === category ? rest : { ...rest, category };
      }),
    }));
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
                label={`Colour, icon and habits of ${x.name}`}
                onPress={() => showPalette((v) => (v === x.id ? null : x.id))}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  backgroundColor: tint.paper,
                  borderWidth: 2,
                  borderColor: tint.edge,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {x.icon ? <Dot category={x} size={8} /> : <View />}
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
              <Col gap={10} style={{ marginLeft: 38 }}>
                <Row gap={6} style={{ flexWrap: 'wrap' }}>
                  {tintNames.map((t) => {
                    const swatch = tintOf(t, c.night);
                    return (
                      <Press
                        key={t}
                        label={`${t} colour`}
                        onPress={() => update(x.id, { tint: t })}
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
                <Row gap={4} style={{ flexWrap: 'wrap' }}>
                  <Chip
                    label={`No icon for ${x.name}`}
                    selected={!x.icon}
                    onPress={() => update(x.id, { icon: undefined })}
                  >
                    <Txt size={12} w={2} color={!x.icon ? c.accent : c.sub}>
                      Dot
                    </Txt>
                  </Chip>
                  {categoryIcons.map((icon) => {
                    const Icon = CATEGORY_ICONS[icon];
                    return (
                      <Press
                        key={icon}
                        label={`${icon} icon for ${x.name}`}
                        onPress={() => update(x.id, { icon })}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 9,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: x.icon === icon ? tint.paper : 'transparent',
                          borderWidth: x.icon === icon ? 1.5 : 0,
                          borderColor: tint.edge,
                        }}
                      >
                        <Icon size={16} color={x.icon === icon ? tint.edge : c.sub} />
                      </Press>
                    );
                  })}
                </Row>
                {currentHabits(db).length > 0 && (
                  <Col gap={6}>
                    <Txt size={12} color={c.sub}>
                      Habits shown beside {x.name} as 7-day consistency (they never change plan
                      progress):
                    </Txt>
                    <Row gap={6} style={{ flexWrap: 'wrap' }}>
                      {currentHabits(db).map((h) => (
                        <Chip
                          key={h.id}
                          label={`${h.category === x.id ? 'Unlink' : 'Link'} ${h.name} and ${x.name}`}
                          selected={h.category === x.id}
                          onPress={() => linkHabit(h.id, x.id)}
                        >
                          <Txt size={12} w={2} color={h.category === x.id ? c.accent : c.sub}>
                            {h.name}
                          </Txt>
                        </Chip>
                      ))}
                    </Row>
                  </Col>
                )}
              </Col>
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

const dayName = (day: string) =>
  localDate(day).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });

// One checklist item: its text, its day, and timed blocks on the calendar.
export function ItemForm({ id }: Dialog) {
  const { db, c, change, close, notify, open } = useApp();
  const step = db.steps.find((s) => s.id === id);
  const plan = db.plans.find((p) => p.id === step?.plan);
  const [words, setWords] = useState(step?.text ?? '');
  const [day, setDay] = useState<string | undefined>(step?.day);
  const [done, setDone] = useState(!!step?.done);
  const [time, setTime] = useState(() =>
    hourMinute(Math.min(db.bed - 60, Math.max(db.wake + 60, 1080))),
  );
  const [minutes, setMinutes] = useState(String(step?.minutes ?? 45));
  const [error, warn] = useState('');
  const [confirming, confirm] = useState(false);
  if (!step || !plan) return <Hint>This item no longer exists.</Hint>;
  const category = db.categories.find((k) => k.id === plan.category);
  const days = weekDays(plan.period);
  const blocks = blocksOf(db, step.id);
  const focus = itemFocus(db).get(step.id);
  const edit = (s: typeof db) => ({
    ...s,
    steps: s.steps.map((x) =>
      x.id === step.id ? { ...x, text: words.trim().slice(0, 300) || x.text, day, done } : x,
    ),
  });
  const save = () => {
    if (!words.trim()) return warn('Write the item.');
    change(edit);
    close();
    notify('Item saved');
  };
  const schedule = () => {
    if (!words.trim()) return warn('Write the item.');
    if (!day) return warn('Choose a day first.');
    const start = parseTime(time);
    if (start < 0) return warn('Use a 24-hour start time such as 18:30.');
    const length = Number(minutes);
    if (!Number.isInteger(length) || length < 5 || length > 600)
      return warn('Choose between 5 and 600 minutes.');
    const block = key();
    const trial = scheduleItem(
      edit(db),
      step.id,
      { day, time: start, minutes: length },
      () => block,
    );
    if (trial.error) return warn(trial.error);
    change((s) => {
      const result = scheduleItem(
        edit(s),
        step.id,
        { day, time: start, minutes: length },
        () => block,
      );
      return result.error ? s : result.db;
    });
    close();
    notify(`Added to your calendar · ${dayName(day)}, ${clock(start)}`);
  };
  const remove = () => {
    if (!confirming) return confirm(true);
    change((s) => ({
      ...s,
      steps: s.steps.filter((x) => x.id !== step.id),
      tasks: s.tasks.map((t) => (t.item === step.id ? { ...t, item: undefined } : t)),
    }));
    close();
    notify('Item deleted · its calendar blocks stay');
  };
  return (
    <>
      <Row gap={8}>
        <Dot category={category} />
        <Hint>
          {category?.name} · {plan.title} · {periodLabel(plan.period, 'long')}
        </Hint>
      </Row>
      <Field label="Item" value={words} onChangeText={setWords} maxLength={300} />
      <Col gap={8}>
        <Caption>Day</Caption>
        <Row gap={6} style={{ flexWrap: 'wrap' }}>
          <Chip label="No day" selected={!day} onPress={() => setDay(undefined)}>
            <Txt size={13} w={2} color={!day ? c.accent : c.sub}>
              No day
            </Txt>
          </Chip>
          {days.map((d) => (
            <Chip
              key={d}
              label={`Day ${dayName(d)}`}
              selected={day === d}
              onPress={() => setDay(d)}
            >
              <Txt size={13} w={2} color={day === d ? c.accent : c.sub}>
                {dayName(d)}
              </Txt>
            </Chip>
          ))}
        </Row>
      </Col>
      <Choices
        options={['Open', 'Done'] as const}
        value={done ? 'Done' : 'Open'}
        onPick={(choice) => setDone(choice === 'Done')}
      />
      <Btn title="Save item" onPress={save} />
      <Line />
      <Caption>Calendar</Caption>
      {blocks.map((b) => (
        <Row key={b.id} gap={8}>
          <Txt size={13} w={2} style={styles.flex}>
            {dayName(b.day)} · {clock(b.time)} – {clock(b.time + b.minutes)}
          </Txt>
          {b.done ? (
            <Check size={16} color={c.accent} />
          ) : (
            <Btn
              small
              tone="text"
              title="Remove"
              label={`Remove block on ${dayName(b.day)}`}
              onPress={() => change((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== b.id) }))}
            />
          )}
        </Row>
      ))}
      <Pair>
        <Field label="Start · 24h" value={time} onChangeText={setTime} placeholder="18:30" />
        <Field
          label="Minutes"
          value={minutes}
          onChangeText={setMinutes}
          keyboardType="number-pad"
        />
      </Pair>
      <Hint>
        Adds a timed block on the chosen day in Plan and Today. When every block for this item is
        finished, the item ticks itself.
      </Hint>
      <Btn tone="soft" icon={CalendarPlus} title="Add to calendar" onPress={schedule} />
      <Line />
      <Caption>Study time</Caption>
      <Hint>
        {focus
          ? `${focus.minutes} min of focus across ${focus.sessions} session${focus.sessions === 1 ? '' : 's'}.`
          : 'No focus sessions on this item yet.'}{' '}
        Studied in StudyOS or elsewhere? Log it here; it counts toward this item without ticking it.
      </Hint>
      <Btn
        tone="line"
        icon={Timer}
        title="Log a study session"
        label={`Log a study session for ${step.text}`}
        onPress={() => open({ kind: 'log', item: step.id })}
      />
      <Warning text={error} />
      <Btn
        tone={confirming ? 'danger' : 'text'}
        icon={Trash2}
        title={confirming ? 'Confirm delete item' : 'Delete item'}
        onPress={remove}
      />
    </>
  );
}

const choiceLabels: Record<ReviewChoice, 'Carry over' | 'Done' | 'Drop'> = {
  carry: 'Carry over',
  done: 'Done',
  drop: 'Drop',
};

// Sunday review: settle this week's open items and set up next week, in one pass.
export function WeekReviewForm({ period }: Dialog) {
  const { db, c, today, change, close, notify } = useApp();
  const week = period ?? periodOfDay('week', today);
  const next = shiftWeek(week, 1);
  const all = weekItems(db, week);
  const unfinished = all.filter((x) => !x.step.done);
  const [choices, setChoices] = useState<Record<string, ReviewChoice>>({});
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const value = progressOf(db, today);
  const categories = [...db.categories]
    .filter((k) => !k.archived)
    .sort((a, b) => a.order - b.order);
  const plans = db.plans.filter(
    (p) => p.level === 'week' && p.period === week && p.status !== 'dropped',
  );
  const save = () => {
    // The roadmap part can be undone from the Roadmap tab; the journal line stays written.
    const ids = repeatable();
    undoable(
      db,
      () => {},
      `${periodLabel(week)} closed`,
      'close week',
      (s) => closeWeek(s, week, choices, titles, ids()),
    );
    change((s) => {
      let result = closeWeek(s, week, choices, titles, ids());
      const line = note.trim();
      if (line)
        result = {
          ...result,
          reflections: {
            ...result.reflections,
            [today]: [s.reflections[today], `Weekly review (${periodLabel(week)}): ${line}`]
              .filter(Boolean)
              .join('\n\n')
              .slice(0, 10000),
          },
        };
      return result;
    });
    close();
    notify(`${periodLabel(week)} closed · ${periodLabel(next)} is ready`);
  };
  return (
    <>
      <Txt size={15} w={3}>
        {periodLabel(week, 'long')} · {all.length - unfinished.length} of {all.length} items done
      </Txt>
      {plans.map((plan) => {
        const category = db.categories.find((k) => k.id === plan.category);
        return (
          <Row key={plan.id} gap={8}>
            <Dot category={category} />
            <Txt size={13} w={2} style={styles.flex}>
              {plan.title}
            </Txt>
            <MiniBar value={value(plan)} color={tintOf(category?.tint, c.night).edge} width={70} />
            <Txt size={12} color={c.sub}>
              {Math.round(value(plan) * 100)}%
            </Txt>
          </Row>
        );
      })}
      {unfinished.length > 0 && (
        <Col gap={10}>
          <Line />
          <Caption>Unfinished items</Caption>
          <Hint>Carry them into next week, mark them done, or let them go.</Hint>
          {unfinished.map((x) => (
            <Col key={x.step.id} gap={6}>
              <Row gap={8}>
                <Dot category={db.categories.find((k) => k.id === x.plan.category)} />
                <Txt size={14} style={styles.flex}>
                  {x.step.text}
                </Txt>
              </Row>
              <Choices
                options={['Carry over', 'Done', 'Drop'] as const}
                value={choiceLabels[choices[x.step.id] ?? 'carry']}
                onPick={(choice) =>
                  setChoices((all) => ({
                    ...all,
                    [x.step.id]: choice === 'Done' ? 'done' : choice === 'Drop' ? 'drop' : 'carry',
                  }))
                }
              />
            </Col>
          ))}
        </Col>
      )}
      <Line />
      <Caption>{`Next week · ${periodLabel(next, 'long')}`}</Caption>
      {categories.map((category) => {
        const planned = db.plans.find(
          (p) =>
            p.level === 'week' &&
            p.period === next &&
            p.category === category.id &&
            p.status !== 'dropped',
        );
        if (planned)
          return (
            <Row key={category.id} gap={8}>
              <Dot category={category} />
              <Txt size={13} style={styles.flex}>
                {category.name}: {planned.title}
              </Txt>
              <Check size={15} color={c.accent} />
            </Row>
          );
        const month = parentOptions(db, 'week', next, category.id)[0];
        return (
          <Field
            key={category.id}
            label={`${category.name} next week`}
            placeholder={month ? `Towards: ${month.title}` : 'Next week’s focus (optional)'}
            value={titles[category.id] ?? ''}
            onChangeText={(text) => setTitles((all) => ({ ...all, [category.id]: text }))}
          />
        );
      })}
      <Field
        label="One line for your journal (private)"
        placeholder="What worked this week? What will you change?"
        value={note}
        onChangeText={setNote}
        multiline
      />
      <Btn title="Close the week" onPress={save} />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { c } = useApp();
  return (
    <Col gap={2} style={{ minWidth: 110, flexGrow: 1 }}>
      <Txt size={22} w={4}>
        {value}
      </Txt>
      <Txt size={12} color={c.sub}>
        {label}
      </Txt>
    </Col>
  );
}

// Year review: progress, quarters, week-by-week activity and streaks for every category.
export function RecapForm({ period }: Dialog) {
  const { db, c, today } = useApp();
  const year = Number(period ?? today.slice(0, 4));
  const recap = yearRecap(db, year, today);
  const headline =
    recap.elapsed === 0
      ? `${year} has not started yet`
      : recap.elapsed === recap.total && Number(today.slice(0, 4)) > year
        ? `${year} · the full year`
        : `${year} · week ${recap.elapsed} of ${recap.total}`;
  return (
    <>
      <Txt size={15} w={3}>
        {headline}
      </Txt>
      <Row gap={12} style={{ flexWrap: 'wrap' }}>
        <Stat
          label="overall progress"
          value={recap.overall === null ? '—' : percent(recap.overall)}
        />
        <Stat label="items finished" value={String(recap.itemsDone)} />
        <Stat label={`weeks with progress of ${recap.elapsed}`} value={String(recap.activeWeeks)} />
      </Row>
      {recap.strongest && (
        <Hint>
          Strongest: {recap.strongest.name}
          {recap.attention
            ? ` · Needs attention: ${recap.attention.name}${
                recap.quietFor >= 2
                  ? `, nothing finished for ${recap.quietFor} weeks`
                  : ', behind pace'
              }`
            : ''}
        </Hint>
      )}
      {recap.categories.map((row) => {
        const tint = tintOf(row.category.tint, c.night);
        return (
          <Col
            key={row.category.id}
            gap={10}
            style={{ padding: 14, borderRadius: 14, backgroundColor: tint.paper }}
          >
            <Row gap={8}>
              <Dot category={row.category} />
              <Txt size={15} w={3} color={tint.ink} style={styles.flex}>
                {row.category.name}
              </Txt>
              {row.progress !== null && (
                <Txt size={14} w={3} color={tint.ink}>
                  {percent(row.progress)}
                </Txt>
              )}
              {row.pace && <PaceBadge state={row.pace} />}
            </Row>
            <Row gap={8}>
              {row.quarters.map((q, i) => (
                <Col key={i} flex={1} gap={4}>
                  <Txt size={11} w={2} color={tint.ink}>
                    Q{i + 1} {q === null ? '—' : percent(q)}
                  </Txt>
                  <MiniBar value={q ?? 0} color={tint.edge} width={56} />
                </Col>
              ))}
            </Row>
            <Row gap={2} style={{ flexWrap: 'wrap' }}>
              {Array.from({ length: recap.total }, (_, i) => {
                const count = row.weeks[i];
                return (
                  <View
                    key={i}
                    accessibilityLabel={`W${i + 1}: ${count === undefined ? 'not started' : `${count} finished`}`}
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 2,
                      backgroundColor: count ? tint.edge : 'transparent',
                      borderWidth: count ? 0 : 1,
                      borderColor: count === undefined ? c.rule : tint.edge,
                      opacity: count === undefined ? 0.5 : 1,
                    }}
                  />
                );
              })}
            </Row>
            <Txt size={12} color={tint.ink}>
              {row.itemsDone} of {row.itemsPlanned} items finished · progress in {row.activeWeeks}{' '}
              of {recap.elapsed} weeks · streak {row.streak} wk (best {row.best}) · plans{' '}
              {row.plans.done} done, {row.plans.active} active
              {row.plans.dropped ? `, ${row.plans.dropped} dropped` : ''}
            </Txt>
          </Col>
        );
      })}
      <Hint>
        Each square is one week of {year}: filled when at least one item in that category was
        finished. Progress in a week counts the items of that week's plans, including ones carried
        in.
      </Hint>
    </>
  );
}
