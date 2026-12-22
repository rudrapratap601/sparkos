// Roadmap logic: periods (year → quarter → month → ISO week), nesting, progress roll-up and pace.
// Pure functions only, shared by the Roadmap tab, the sync format and the tests.
import {
  isoWeek,
  isoWeekStart,
  localDate,
  progress as goalProgress,
  shift,
  slotError,
  weeksInYear,
  type Category,
  type PlanStep,
  type RoadmapLevel,
  type RoadmapPlan,
  type Task,
  type Tint,
  type Workspace,
} from './model.ts';

export const levels: RoadmapLevel[] = ['year', 'quarter', 'month', 'week'];
export const below: Record<RoadmapLevel, RoadmapLevel | null> = {
  year: 'quarter',
  quarter: 'month',
  month: 'week',
  week: null,
};
export const above: Record<RoadmapLevel, RoadmapLevel | null> = {
  year: null,
  quarter: 'year',
  month: 'quarter',
  week: 'month',
};
export const levelNames: Record<RoadmapLevel, string> = {
  year: 'Year',
  quarter: 'Quarter',
  month: 'Month',
  week: 'Week',
};

const pad = (n: number) => String(n).padStart(2, '0');
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const SHORT_MONTHS = MONTHS.map((name) => name.slice(0, 3));

export type Period = { level: RoadmapLevel; year: number; index: number };

export function parsePeriod(period: string): Period | null {
  let match = /^(\d{4})$/.exec(period);
  if (match) return { level: 'year', year: Number(match[1]), index: 0 };
  match = /^(\d{4})-Q([1-4])$/.exec(period);
  if (match) return { level: 'quarter', year: Number(match[1]), index: Number(match[2]) };
  match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
  if (match) return { level: 'month', year: Number(match[1]), index: Number(match[2]) };
  match = /^(\d{4})-W(\d{2})$/.exec(period);
  if (match) {
    const [year, week] = [Number(match[1]), Number(match[2])];
    if (week >= 1 && week <= weeksInYear(year)) return { level: 'week', year, index: week };
  }
  return null;
}

export function periodKey(level: RoadmapLevel, year: number, index = 0) {
  if (level === 'year') return `${year}`;
  if (level === 'quarter') return `${year}-Q${index}`;
  if (level === 'month') return `${year}-${pad(index)}`;
  return `${year}-W${pad(index)}`;
}

// A week belongs to the month (and so the quarter) that holds its Thursday.
export const weekMonth = (year: number, week: number) =>
  Number(shift(isoWeekStart(year, week), 3).slice(5, 7));

export type WeekInfo = {
  week: number;
  key: string;
  start: string;
  end: string;
  month: number;
  quarter: number;
};
export function yearWeeks(year: number): WeekInfo[] {
  return Array.from({ length: weeksInYear(year) }, (_, i) => {
    const start = isoWeekStart(year, i + 1);
    const month = Number(shift(start, 3).slice(5, 7));
    return {
      week: i + 1,
      key: periodKey('week', year, i + 1),
      start,
      end: shift(start, 6),
      month,
      quarter: Math.ceil(month / 3),
    };
  });
}

// Calendar dates for years, quarters and months; Monday to Sunday for weeks.
export function periodRange(period: string) {
  const p = parsePeriod(period);
  if (!p) throw new Error(`Invalid period ${period}`);
  if (p.level === 'week') {
    const start = isoWeekStart(p.year, p.index);
    return { start, end: shift(start, 6) };
  }
  const [first, last] =
    p.level === 'year'
      ? [1, 12]
      : p.level === 'quarter'
        ? [p.index * 3 - 2, p.index * 3]
        : [p.index, p.index];
  const after = last === 12 ? `${p.year + 1}-01-01` : `${p.year}-${pad(last + 1)}-01`;
  return { start: `${p.year}-${pad(first)}-01`, end: shift(after, -1) };
}

export function contains(outer: string, inner: string) {
  const a = parsePeriod(outer);
  const b = parsePeriod(inner);
  if (!a || !b || a.year !== b.year || levels.indexOf(a.level) >= levels.indexOf(b.level))
    return false;
  if (a.level === 'year') return true;
  const month = b.level === 'week' ? weekMonth(b.year, b.index) : b.level === 'month' ? b.index : 0;
  if (a.level === 'quarter')
    return (b.level === 'quarter' ? b.index : Math.ceil(month / 3)) === a.index;
  return month === a.index;
}

export function childPeriods(period: string): string[] {
  const p = parsePeriod(period);
  if (!p) return [];
  if (p.level === 'year') return [1, 2, 3, 4].map((q) => periodKey('quarter', p.year, q));
  if (p.level === 'quarter')
    return [0, 1, 2].map((i) => periodKey('month', p.year, p.index * 3 - 2 + i));
  if (p.level === 'month')
    return yearWeeks(p.year)
      .filter((w) => w.month === p.index)
      .map((w) => w.key);
  return [];
}

export function periodOfDay(level: RoadmapLevel, day: string) {
  if (level === 'week') {
    const { year, week } = isoWeek(day);
    return periodKey('week', year, week);
  }
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  if (level === 'year') return `${year}`;
  return level === 'quarter'
    ? periodKey('quarter', year, Math.ceil(month / 3))
    : periodKey('month', year, month);
}

function span(start: string, end: string) {
  const [sm, sd, em, ed] = [start.slice(5, 7), start.slice(8), end.slice(5, 7), end.slice(8)].map(
    Number,
  );
  return sm === em
    ? `${SHORT_MONTHS[sm - 1]} ${sd}–${ed}`
    : `${SHORT_MONTHS[sm - 1]} ${sd} – ${SHORT_MONTHS[em - 1]} ${ed}`;
}

export function periodLabel(period: string, form: 'short' | 'long' = 'short') {
  const p = parsePeriod(period);
  if (!p) return period;
  if (p.level === 'year') return `${p.year}`;
  if (p.level === 'quarter')
    return form === 'short'
      ? `Q${p.index}`
      : `Q${p.index} · ${SHORT_MONTHS[p.index * 3 - 3]}–${SHORT_MONTHS[p.index * 3 - 1]}`;
  if (p.level === 'month')
    return form === 'short' ? SHORT_MONTHS[p.index - 1] : `${MONTHS[p.index - 1]} ${p.year}`;
  const { start, end } = periodRange(period);
  return form === 'short' ? `W${p.index}` : `W${p.index} · ${span(start, end)}`;
}

export const sortPlans = (a: RoadmapPlan, b: RoadmapPlan) =>
  levels.indexOf(a.level) - levels.indexOf(b.level) ||
  a.period.localeCompare(b.period) ||
  a.order - b.order ||
  a.title.localeCompare(b.title);

export function childPlans(db: Pick<Workspace, 'plans'>, id: string) {
  return db.plans.filter((p) => p.parent === id).sort(sortPlans);
}
export function stepsOf(db: Pick<Workspace, 'steps'>, id: string) {
  return db.steps.filter((s) => s.plan === id).sort((a, b) => a.order - b.order);
}

const clamp = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

// A week checklist's progress. Items weigh by their minutes; an item without minutes weighs the
// average of those that have them, so a plain checklist still counts every item equally.
export function checklistProgress(list: PlanStep[]) {
  if (!list.length) return 0;
  const timed = list.filter((s) => s.minutes);
  const usual = timed.length ? timed.reduce((n, s) => n + s.minutes!, 0) / timed.length : 1;
  const weight = (s: PlanStep) => s.minutes ?? usual;
  const total = list.reduce((n, s) => n + weight(s), 0);
  return total ? list.filter((s) => s.done).reduce((n, s) => n + weight(s), 0) / total : 0;
}

// Progress from 0 to 1. Done counts fully; week plans use their checklist; higher levels average
// their active sub-plans, so an unplanned or unstarted sub-plan honestly pulls the parent down.
// A plan that follows a SPARK goal stops counting goal progress when its period ends, so a past
// period keeps the result it had.
export function progressOf(db: Workspace, today: string) {
  const kids = new Map<string, RoadmapPlan[]>();
  for (const plan of db.plans) {
    if (!plan.parent || plan.status === 'dropped') continue;
    kids.set(plan.parent, [...(kids.get(plan.parent) ?? []), plan]);
  }
  const items = new Map<string, PlanStep[]>();
  for (const step of db.steps) items.set(step.plan, [...(items.get(step.plan) ?? []), step]);
  const memo = new Map<string, number>();
  const value = (plan: RoadmapPlan, path: Set<string>): number => {
    const known = memo.get(plan.id);
    if (known !== undefined) return known;
    let result = 0;
    if (plan.status === 'done') result = 1;
    else if (plan.basis === 'measure' && plan.measure)
      result = clamp(plan.measure.value / plan.measure.target);
    else if (plan.basis === 'goal' && db.goals.some((g) => g.id === plan.goal)) {
      const goal = db.goals.find((g) => g.id === plan.goal)!;
      const end = periodRange(plan.period).end;
      result = clamp(goalProgress(db, goal, end < today ? end : today) / goal.target);
    } else if (plan.level === 'week') {
      result = checklistProgress(items.get(plan.id) ?? []);
    } else if (!path.has(plan.id)) {
      const list = kids.get(plan.id) ?? [];
      const next = new Set(path).add(plan.id);
      result = list.length ? list.reduce((sum, k) => sum + value(k, next), 0) / list.length : 0;
    }
    memo.set(plan.id, result);
    return result;
  };
  return (plan: RoadmapPlan) => value(plan, new Set());
}

export type PaceState = 'upcoming' | 'on track' | 'behind' | 'ahead' | 'ended' | 'done' | 'dropped';
const daysBetween = (a: string, b: string) =>
  Math.round((localDate(b).getTime() - localDate(a).getTime()) / 86_400_000);

// Compares progress with the share of the period already behind you (full days before today).
export function paceOf(plan: RoadmapPlan, value: number, today: string) {
  if (plan.status === 'done') return { state: 'done' as PaceState, elapsed: 1 };
  if (plan.status === 'dropped') return { state: 'dropped' as PaceState, elapsed: 0 };
  const { start, end } = periodRange(plan.period);
  if (today < start) return { state: 'upcoming' as PaceState, elapsed: 0 };
  if (today > end) return { state: 'ended' as PaceState, elapsed: 1 };
  const elapsed = daysBetween(start, today) / (daysBetween(start, end) + 1);
  const gap = value - elapsed;
  const state: PaceState = gap < -0.1 ? 'behind' : gap > 0.1 ? 'ahead' : 'on track';
  return { state, elapsed };
}

// Year progress per category: its year plans, or its top-level plans when no year plan exists.
export function categoryProgress(
  db: Workspace,
  category: string,
  year: number,
  value: (plan: RoadmapPlan) => number,
) {
  const inYear = db.plans.filter(
    (p) =>
      p.category === category && p.status !== 'dropped' && parsePeriod(p.period)?.year === year,
  );
  const yearly = inYear.filter((p) => p.level === 'year');
  const tops = yearly.length ? yearly : inYear.filter((p) => !p.parent);
  return tops.length ? tops.reduce((sum, p) => sum + value(p), 0) / tops.length : null;
}

export function parentOptions(
  db: Workspace,
  level: RoadmapLevel,
  period: string,
  category: string,
) {
  const up = above[level];
  if (!up) return [];
  return db.plans
    .filter(
      (p) =>
        p.level === up &&
        p.category === category &&
        p.status !== 'dropped' &&
        contains(p.period, period),
    )
    .sort(sortPlans);
}

export function descendants(db: Pick<Workspace, 'plans'>, id: string) {
  const found: RoadmapPlan[] = [];
  const queue = [id];
  while (queue.length) {
    const current = queue.shift()!;
    for (const plan of db.plans)
      if (plan.parent === current && !found.includes(plan)) {
        found.push(plan);
        queue.push(plan.id);
      }
  }
  return found;
}

export type Removed = { plans: RoadmapPlan[]; steps: PlanStep[] };
export function removePlan(db: Workspace, id: string): { db: Workspace; removed: Removed } {
  const doomed = new Set([id, ...descendants(db, id).map((p) => p.id)]);
  return {
    db: {
      ...db,
      plans: db.plans.filter((p) => !doomed.has(p.id)),
      steps: db.steps.filter((s) => !doomed.has(s.plan)),
    },
    removed: {
      plans: db.plans.filter((p) => doomed.has(p.id)),
      steps: db.steps.filter((s) => doomed.has(s.plan)),
    },
  };
}
// Undo a removal. Rows come back only where their category and parent still exist.
export function restoreRemoved(db: Workspace, removed: Removed): Workspace {
  const plans = [...db.plans];
  for (const plan of [...removed.plans].sort(sortPlans)) {
    const parentOk = !plan.parent || plans.some((p) => p.id === plan.parent);
    const categoryOk = db.categories.some((c) => c.id === plan.category);
    if (parentOk && categoryOk && !plans.some((p) => p.id === plan.id)) plans.push(plan);
  }
  const steps = [
    ...db.steps,
    ...removed.steps.filter(
      (s) => plans.some((p) => p.id === s.plan) && !db.steps.some((x) => x.id === s.id),
    ),
  ];
  return { ...db, plans, steps };
}

export function nextOrder(db: Pick<Workspace, 'plans'>, period: string, category: string) {
  const same = db.plans.filter((p) => p.period === period && p.category === category);
  return same.length ? Math.max(...same.map((p) => p.order)) + 1 : 0;
}

export function blankPlan(
  fields: Pick<RoadmapPlan, 'id' | 'level' | 'period' | 'parent' | 'category'> &
    Partial<RoadmapPlan>,
): RoadmapPlan {
  return {
    title: '',
    outcome: '',
    notes: '',
    basis: 'children',
    goal: '',
    status: 'active',
    order: 0,
    ...fields,
  };
}

// Creates the named sub-plans of a plan in one step, e.g. 2027 → Q1..Q4.
export function breakDown(
  db: Workspace,
  parent: RoadmapPlan,
  titles: Record<string, string>,
  makeId: () => string,
): RoadmapPlan[] {
  const level = below[parent.level];
  if (!level) return [];
  return childPeriods(parent.period)
    .filter((period) => titles[period]?.trim())
    .map((period) =>
      blankPlan({
        id: makeId(),
        level,
        period,
        parent: parent.id,
        category: parent.category,
        title: titles[period].trim(),
        order: nextOrder(db, period, parent.category),
      }),
    );
}

// Moves a plan without sub-plans to another period of its level, re-attaching it if needed.
export function movePlan(db: Workspace, id: string, period: string): Workspace {
  const plan = db.plans.find((p) => p.id === id);
  if (!plan || parsePeriod(period)?.level !== plan.level || childPlans(db, id).length) return db;
  const parent = db.plans.find((p) => p.id === plan.parent);
  const keep = parent && contains(parent.period, period);
  const fallback = parentOptions(db, plan.level, period, plan.category)[0];
  const moved = { ...plan, period, parent: keep ? plan.parent : (fallback?.id ?? '') };
  return { ...db, plans: db.plans.map((p) => (p.id === id ? moved : p)) };
}

// Moves a plan and everything under it to another period of its level. Each sub-plan keeps its
// position (the second month stays the second month; a fifth week lands in the last week of a
// shorter month) and dated checklist items keep their weekday.
export function moveTree(db: Workspace, id: string, period: string): Workspace {
  const root = db.plans.find((p) => p.id === id);
  if (!root || parsePeriod(period)?.level !== root.level || root.period === period) return db;
  const moves = new Map<string, string>();
  const detached = new Set<string>();
  const place = (plan: RoadmapPlan, target: string) => {
    moves.set(plan.id, target);
    const before = childPeriods(plan.period);
    const after = childPeriods(target);
    for (const kid of db.plans.filter((k) => k.parent === plan.id)) {
      const index = before.indexOf(kid.period);
      if (index < 0 || !after.length) detached.add(kid.id);
      else place(kid, after[Math.min(index, after.length - 1)]);
    }
  };
  place(root, period);
  const parent = db.plans.find((p) => p.id === root.parent);
  const keep = parent && contains(parent.period, period);
  const fallback = parentOptions(db, root.level, period, root.category).find(
    (p) => !moves.has(p.id),
  );
  const periods = new Map(db.plans.map((p) => [p.id, p.period]));
  return {
    ...db,
    plans: db.plans.map((p) => {
      if (detached.has(p.id)) return { ...p, parent: '' };
      const next = moves.get(p.id);
      if (!next) return p;
      if (p.id === id)
        return { ...p, period: next, parent: keep ? p.parent : (fallback?.id ?? '') };
      return { ...p, period: next };
    }),
    steps: db.steps.map((s) => {
      const next = moves.get(s.plan);
      if (!next || !s.day) return s;
      const from = periodRange(periods.get(s.plan)!).start;
      return { ...s, day: shift(periodRange(next).start, daysBetween(from, s.day)) };
    }),
  };
}

// Copies a plan and its active sub-plans into the same period as "… (copy)", items unticked.
export function duplicatePlan(
  db: Workspace,
  id: string,
  makeId: () => string,
): { db: Workspace; copy?: RoadmapPlan } {
  const root = db.plans.find((p) => p.id === id);
  if (!root) return { db };
  const tree = [root, ...descendants(db, id).filter((p) => p.status !== 'dropped')];
  const ids = new Map(tree.map((p) => [p.id, makeId()]));
  const plans = tree
    .filter((p) => p.id === id || ids.has(p.parent))
    .map((p): RoadmapPlan => ({
      ...p,
      id: ids.get(p.id)!,
      parent: p.id === id ? p.parent : ids.get(p.parent)!,
      title: p.id === id ? `${p.title} (copy)`.slice(0, 160) : p.title,
      status: 'active',
      order: p.id === id ? nextOrder(db, p.period, p.category) : p.order,
      ...(p.measure ? { measure: { ...p.measure, value: 0 } } : {}),
    }));
  const kept = new Set(plans.map((p) => p.id));
  const steps = db.steps
    .filter((s) => ids.has(s.plan) && kept.has(ids.get(s.plan)!))
    .map((s) => ({ ...s, id: makeId(), plan: ids.get(s.plan)!, done: false }));
  return {
    db: { ...db, plans: [...db.plans, ...plans], steps: [...db.steps, ...steps] },
    copy: plans[0],
  };
}

// Undo for any roadmap edit, recorded as the difference it made and applied by id, so edits made
// since (on this or another device) stay.
export type RoadmapUndo = {
  created: { plans: string[]; steps: string[] };
  before: { plans: RoadmapPlan[]; steps: PlanStep[] };
};
const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  return [...keys].every((k) => same(x[k], y[k]));
};
export function undoFor(before: Workspace, after: Workspace): RoadmapUndo {
  const diff = <T extends { id: string }>(old: T[], now: T[]) => {
    const was = new Map(old.map((x) => [x.id, x]));
    const is = new Map(now.map((x) => [x.id, x]));
    return {
      created: now.filter((x) => !was.has(x.id)).map((x) => x.id),
      before: old.filter((x) => !is.has(x.id) || !same(is.get(x.id), x)),
    };
  };
  const plans = diff(before.plans, after.plans);
  const steps = diff(before.steps, after.steps);
  return {
    created: { plans: plans.created, steps: steps.created },
    before: { plans: plans.before, steps: steps.before },
  };
}
export function applyUndo(db: Workspace, undo: RoadmapUndo): Workspace {
  const gone = new Set(undo.created.plans);
  const goneSteps = new Set(undo.created.steps);
  const oldPlans = new Map(undo.before.plans.map((p) => [p.id, p]));
  const oldSteps = new Map(undo.before.steps.map((s) => [s.id, s]));
  const plans = db.plans.filter((p) => !gone.has(p.id)).map((p) => oldPlans.get(p.id) ?? p);
  for (const p of undo.before.plans) if (!plans.some((x) => x.id === p.id)) plans.push(p);
  const categories = new Set(db.categories.map((c) => c.id));
  const kept = plans.filter((p) => categories.has(p.category));
  const ids = new Set(kept.map((p) => p.id));
  // A parent removed elsewhere in the meantime leaves its restored sub-plan at the top level.
  const fixed = kept.map((p) => (p.parent && !ids.has(p.parent) ? { ...p, parent: '' } : p));
  const steps = db.steps.filter((s) => !goneSteps.has(s.id)).map((s) => oldSteps.get(s.id) ?? s);
  for (const s of undo.before.steps) if (!steps.some((x) => x.id === s.id)) steps.push(s);
  return { ...db, plans: fixed, steps: steps.filter((s) => ids.has(s.plan)) };
}

// Focus time logged against checklist items: a session names its item, or ran on a calendar
// block made from that item.
export function itemFocus(db: Pick<Workspace, 'sessions' | 'tasks'>) {
  const fromTask = new Map(db.tasks.filter((t) => t.item).map((t) => [t.id, t.item!]));
  const minutes = new Map<string, { minutes: number; sessions: number }>();
  for (const s of db.sessions) {
    const item = s.item ?? fromTask.get(s.task);
    if (!item) continue;
    const net = Math.max(0, s.ms - (s.focus?.distracted ?? 0) - (s.focus?.idle ?? 0));
    const entry = minutes.get(item) ?? { minutes: 0, sessions: 0 };
    entry.minutes += Math.round(net / 60000);
    entry.sessions++;
    minutes.set(item, entry);
  }
  return minutes;
}

// Moves every plan from one category into another (used to merge or delete a category).
export function mergeCategory(db: Workspace, from: string, into: string): Workspace {
  if (from === into || !db.categories.some((c) => c.id === into)) return db;
  return {
    ...db,
    plans: db.plans.map((p) => (p.category === from ? { ...p, category: into } : p)),
    categories: db.categories.filter((c) => c.id !== from),
  };
}

// In December, an empty current year opens on next year: that is the year being planned.
export function defaultYear(db: Pick<Workspace, 'plans'>, today: string) {
  const year = Number(today.slice(0, 4));
  const planned = db.plans.some((p) => parsePeriod(p.period)?.year === year);
  return today.slice(5, 7) === '12' && !planned ? year + 1 : year;
}

// Structural rules every saved or synced roadmap must satisfy.
export function roadmapProblems(db: Pick<Workspace, 'categories' | 'plans' | 'steps' | 'goals'>) {
  const problems: string[] = [];
  const distinct = (name: string, list: Array<{ id: string }>) => {
    if (new Set(list.map((x) => x.id)).size !== list.length) problems.push(`duplicate ${name}`);
  };
  distinct('category', db.categories);
  distinct('plan', db.plans);
  distinct('item', db.steps);
  const plans = new Map(db.plans.map((p) => [p.id, p]));
  for (const plan of db.plans) {
    if (parsePeriod(plan.period)?.level !== plan.level) problems.push(`period of ${plan.id}`);
    if (!db.categories.some((c) => c.id === plan.category)) problems.push(`category of ${plan.id}`);
    if (plan.goal && !db.goals.some((g) => g.id === plan.goal)) problems.push(`goal of ${plan.id}`);
    if (plan.basis === 'measure' && !plan.measure) problems.push(`measure of ${plan.id}`);
    if (plan.parent) {
      const parent = plans.get(plan.parent);
      if (
        !parent ||
        parent.level !== above[plan.level] ||
        parent.category !== plan.category ||
        !contains(parent.period, plan.period)
      )
        problems.push(`parent of ${plan.id}`);
    }
  }
  for (const step of db.steps)
    if (plans.get(step.plan)?.level !== 'week') problems.push(`item ${step.id}`);
  return problems;
}

// Category colours: soft background, text, and the stronger edge used for bars and fills.
export const tints: Record<
  Tint,
  { light: [string, string, string]; dark: [string, string, string] }
> = {
  Iris: { light: ['#eee9f3', '#614779', '#9474ad'], dark: ['#3c3045', '#e0c8ed', '#be97d8'] },
  Gold: { light: ['#fbefd7', '#784b1b', '#c38b3e'], dark: ['#493720', '#ffe2ae', '#daa657'] },
  Mint: { light: ['#e2ede4', '#345440', '#618d70'], dark: ['#2a4033', '#c6e3cc', '#8dbe9c'] },
  Coral: { light: ['#fae5d8', '#823e23', '#c46e41'], dark: ['#503124', '#ffd3ae', '#eb9c6c'] },
  Blue: { light: ['#e7edf5', '#375372', '#6c89ac'], dark: ['#283847', '#c8e0f7', '#93b9e0'] },
  Rose: { light: ['#f9e6ec', '#7d3149', '#c0647f'], dark: ['#4a2733', '#ffcfdd', '#e48fa8'] },
  Teal: { light: ['#dff0ee', '#1f5852', '#4b9087'], dark: ['#1f3d3a', '#bfe9e3', '#7cc5bb'] },
  Plum: { light: ['#f1e5f0', '#69305f', '#a05a95'], dark: ['#422a3f', '#f2cbec', '#cf8ec4'] },
  Olive: { light: ['#eef0dc', '#4f5520', '#868e45'], dark: ['#363a22', '#e2e8b6', '#b5bd6f'] },
  Slate: { light: ['#e8eaed', '#3f4752', '#76808d'], dark: ['#2c3138', '#d7dee8', '#9eabbb'] },
};
export const tintNames = Object.keys(tints) as Tint[];
export function tintOf(tint: Tint | undefined, night: boolean) {
  const [paper, ink, edge] = (tints[tint ?? 'Slate'] ?? tints.Slate)[night ? 'dark' : 'light'];
  return { paper, ink, edge };
}

// ─── Daily execution: week items on days, calendar blocks and the weekly review ─────────────

export function shiftWeek(period: string, delta: number) {
  const p = parsePeriod(period);
  if (!p || p.level !== 'week') return period;
  return periodOfDay('week', shift(isoWeekStart(p.year, p.index), delta * 7));
}
// Moves any period forwards or backwards by whole periods of its own level.
export function shiftPeriod(period: string, delta: number) {
  const p = parsePeriod(period);
  if (!p) return period;
  if (p.level === 'year') return `${p.year + delta}`;
  if (p.level === 'week') return shiftWeek(period, delta);
  const size = p.level === 'quarter' ? 4 : 12;
  const index = p.year * size + p.index - 1 + delta;
  return periodKey(p.level, Math.floor(index / size), (((index % size) + size) % size) + 1);
}
export function weekDays(period: string) {
  const { start } = periodRange(period);
  return Array.from({ length: 7 }, (_, i) => shift(start, i));
}

export type WeekItem = { step: PlanStep; plan: RoadmapPlan };
// Checklist items of every active week plan in a week, in plan then item order.
export function weekItems(db: Workspace, period: string): WeekItem[] {
  const plans = db.plans
    .filter((p) => p.level === 'week' && p.period === period && p.status !== 'dropped')
    .sort(sortPlans);
  return plans.flatMap((plan) => stepsOf(db, plan.id).map((step) => ({ step, plan })));
}
export function dayItems(db: Workspace, day: string) {
  return weekItems(db, periodOfDay('week', day)).filter((x) => x.step.day === day);
}
export const blocksOf = (db: Pick<Workspace, 'tasks'>, item: string) =>
  db.tasks
    .filter((t) => t.item === item)
    .sort((a, b) => a.day.localeCompare(b.day) || a.time - b.time);

// Calendar blocks only know five tints; nearby category colours share one.
export function taskTint(tint: Tint | undefined): Task['tint'] {
  if (tint === 'Rose') return 'Coral';
  if (tint === 'Teal') return 'Mint';
  if (tint === 'Plum') return 'Iris';
  if (tint === 'Olive') return 'Gold';
  if (tint === 'Slate' || !tint) return 'Blue';
  return tint;
}
// The nearest plan in the chain that names a SPARK goal, so blocks count towards it.
export function linkedGoal(db: Workspace, plan: RoadmapPlan | undefined) {
  const seen = new Set<string>();
  for (let p = plan; p && !seen.has(p.id); p = db.plans.find((x) => x.id === p!.parent)) {
    seen.add(p.id);
    if (p.goal && db.goals.some((g) => g.id === p!.goal)) return p.goal;
  }
  return '';
}

// Puts an item on the calendar as a timed block linked to it. Overlaps are refused.
export function scheduleItem(
  db: Workspace,
  id: string,
  slot: { day: string; time: number; minutes: number },
  makeId: () => string,
): { db: Workspace; error: string } {
  const step = db.steps.find((s) => s.id === id);
  const plan = db.plans.find((p) => p.id === step?.plan);
  if (!step || !plan) return { db, error: 'That item no longer exists.' };
  const error = slotError(db.tasks, slot);
  if (error) return { db, error };
  const category = db.categories.find((c) => c.id === plan.category);
  const task: Task = {
    id: makeId(),
    title: step.text.slice(0, 160),
    step: plan.title.slice(0, 160),
    question: '',
    goal: linkedGoal(db, plan),
    day: slot.day,
    time: slot.time,
    minutes: slot.minutes,
    fixed: false,
    done: false,
    tint: taskTint(category?.tint),
    item: step.id,
  };
  return {
    db: {
      ...db,
      tasks: [...db.tasks, task],
      steps: db.steps.map((s) =>
        s.id === id ? { ...s, day: slot.day, minutes: slot.minutes } : s,
      ),
    },
    error: '',
  };
}

// A finished calendar block ticks its item once every block for it is done; reopening a block
// reopens the item. Ticking an item never touches the calendar.
export function linkItems(prev: Workspace, next: Workspace): Workspace {
  const flipped = new Set<string>();
  for (const task of next.tasks) {
    if (!task.item) continue;
    const before = prev.tasks.find((t) => t.id === task.id);
    if (before && before.done !== task.done) flipped.add(task.item);
  }
  if (!flipped.size) return next;
  return {
    ...next,
    steps: next.steps.map((step) => {
      if (!flipped.has(step.id)) return step;
      const blocks = next.tasks.filter((t) => t.item === step.id);
      const done = blocks.length > 0 && blocks.every((t) => t.done);
      return done === step.done ? step : { ...step, done };
    }),
  };
}

export type ReviewChoice = 'done' | 'carry' | 'drop';
// Sunday review: settle each open item, then start next week's plans (one per category with a
// title or carried items). Carried items keep their text but lose their day.
export function closeWeek(
  db: Workspace,
  period: string,
  choices: Record<string, ReviewChoice>,
  titles: Record<string, string>,
  makeId: () => string,
): Workspace {
  const next = shiftWeek(period, 1);
  const items = weekItems(db, period).filter((x) => !x.step.done);
  let plans = [...db.plans];
  let steps = [...db.steps];
  const targets = new Map<string, string>();
  const targetFor = (category: string, fallback: RoadmapPlan | undefined) => {
    const known = targets.get(category);
    if (known) return known;
    let plan = plans.find(
      (p) =>
        p.level === 'week' &&
        p.period === next &&
        p.category === category &&
        p.status !== 'dropped',
    );
    if (!plan) {
      const title = titles[category]?.trim() || fallback?.title || 'Next week';
      plan = blankPlan({
        id: makeId(),
        level: 'week',
        period: next,
        parent: parentOptions({ ...db, plans }, 'week', next, category)[0]?.id ?? '',
        category,
        title: title.slice(0, 160),
        order: nextOrder({ plans }, next, category),
      });
      plans = [...plans, plan];
    }
    targets.set(category, plan.id);
    return plan.id;
  };
  for (const { step, plan } of items) {
    const choice = choices[step.id] ?? 'carry';
    if (choice === 'done') steps = steps.map((s) => (s.id === step.id ? { ...s, done: true } : s));
    else if (choice === 'drop') steps = steps.filter((s) => s.id !== step.id);
    else {
      const target = targetFor(plan.category, plan);
      const order = steps.filter((s) => s.plan === target).length;
      steps = steps.map((s) =>
        s.id === step.id ? { ...s, plan: target, day: undefined, order } : s,
      );
    }
  }
  for (const [category, title] of Object.entries(titles))
    if (title.trim() && db.categories.some((c) => c.id === category))
      targetFor(category, undefined);
  const dropped = new Set(items.filter((x) => choices[x.step.id] === 'drop').map((x) => x.step.id));
  const tasks = db.tasks.map((t) =>
    t.item && dropped.has(t.item) ? { ...t, item: undefined } : t,
  );
  return { ...db, plans, steps, tasks };
}

// ─── Templates: reuse a week or a month as the starting point for later ones ─────────────────

// Copies a week plan (title, outcome, notes, progress basis and checklist) into other weeks.
// Items start open and keep their weekday; weeks already holding the same title are skipped.
export function copyWeek(
  db: Workspace,
  id: string,
  targets: string[],
  makeId: () => string,
  parent?: string,
): { db: Workspace; created: RoadmapPlan[] } {
  const source = db.plans.find((p) => p.id === id && p.level === 'week');
  if (!source) return { db, created: [] };
  const items = stepsOf(db, id);
  const from = periodRange(source.period).start;
  let next = db;
  const created: RoadmapPlan[] = [];
  for (const target of [...new Set(targets)]) {
    if (parsePeriod(target)?.level !== 'week' || target === source.period) continue;
    const taken = next.plans.some(
      (p) =>
        p.period === target &&
        p.category === source.category &&
        p.status !== 'dropped' &&
        p.title === source.title,
    );
    if (taken) continue;
    const start = periodRange(target).start;
    const plan: RoadmapPlan = {
      ...blankPlan({
        id: makeId(),
        level: 'week',
        period: target,
        parent: parent ?? parentOptions(next, 'week', target, source.category)[0]?.id ?? '',
        category: source.category,
        title: source.title,
        outcome: source.outcome,
        notes: source.notes,
        basis: source.basis,
        goal: source.goal,
        order: nextOrder(next, target, source.category),
      }),
      ...(source.measure ? { measure: { ...source.measure, value: 0 } } : {}),
    };
    const steps: PlanStep[] = items.map((item, order) => ({
      id: makeId(),
      plan: plan.id,
      text: item.text,
      done: false,
      order,
      ...(item.minutes ? { minutes: item.minutes } : {}),
      ...(item.day ? { day: shift(start, daysBetween(from, item.day)) } : {}),
    }));
    next = { ...next, plans: [...next.plans, plan], steps: [...next.steps, ...steps] };
    created.push(plan);
  }
  return { db: next, created };
}

// Copies a month plan and its week plans into another month. The n-th week of the source month
// becomes the n-th week of the target month; a fifth week has nowhere to go in a four-week month.
export function copyMonth(
  db: Workspace,
  id: string,
  target: string,
  makeId: () => string,
): { db: Workspace; created: RoadmapPlan[] } {
  const source = db.plans.find((p) => p.id === id && p.level === 'month');
  if (!source || parsePeriod(target)?.level !== 'month' || target === source.period)
    return { db, created: [] };
  const taken = db.plans.some(
    (p) =>
      p.period === target &&
      p.category === source.category &&
      p.status !== 'dropped' &&
      p.title === source.title,
  );
  if (taken) return { db, created: [] };
  const plan: RoadmapPlan = {
    ...blankPlan({
      id: makeId(),
      level: 'month',
      period: target,
      parent: parentOptions(db, 'month', target, source.category)[0]?.id ?? '',
      category: source.category,
      title: source.title,
      outcome: source.outcome,
      notes: source.notes,
      basis: source.basis,
      goal: source.goal,
      order: nextOrder(db, target, source.category),
    }),
    ...(source.measure ? { measure: { ...source.measure, value: 0 } } : {}),
  };
  let next: Workspace = { ...db, plans: [...db.plans, plan] };
  const created = [plan];
  const from = childPeriods(source.period);
  const to = childPeriods(target);
  for (const week of childPlans(db, id).filter((k) => k.status !== 'dropped')) {
    const destination = to[from.indexOf(week.period)];
    if (!destination) continue;
    const copied = copyWeek(next, week.id, [destination], makeId, plan.id);
    next = copied.db;
    created.push(...copied.created);
  }
  return { db: next, created };
}

// ─── Year review: how each category is going, week by week ───────────────────────────────────

export type CategoryRecap = {
  category: Category;
  progress: number | null;
  pace: PaceState | null;
  quarters: Array<number | null>;
  weeks: number[]; // items finished in each week of the year so far
  itemsDone: number;
  itemsPlanned: number;
  activeWeeks: number;
  streak: number;
  best: number;
  lastActive: string | null;
  plans: { done: number; active: number; dropped: number };
};

export function yearRecap(db: Workspace, year: number, today: string) {
  const value = progressOf(db, today);
  const weeks = yearWeeks(year);
  const now = isoWeek(today);
  // Weeks that have started: all of a past year, none of a future one.
  const elapsed =
    now.year > year ? weeks.length : now.year < year ? 0 : Math.min(weeks.length, now.week);
  const categories = db.categories
    .filter((c) => !c.archived)
    .sort((a, b) => a.order - b.order)
    .map((category): CategoryRecap => {
      const mine = db.plans.filter(
        (p) => p.category === category.id && parsePeriod(p.period)?.year === year,
      );
      const done = weeks
        .slice(0, elapsed)
        .map(
          (w) =>
            weekItems(db, w.key).filter((x) => x.plan.category === category.id && x.step.done)
              .length,
        );
      const planned = weeks
        .slice(0, elapsed)
        .reduce(
          (n, w) => n + weekItems(db, w.key).filter((x) => x.plan.category === category.id).length,
          0,
        );
      // A streak runs back from this week, or from last week while this one has not started yet.
      let i = elapsed - 1;
      if (i >= 0 && done[i] === 0 && now.year === year) i--;
      let streak = 0;
      while (i >= 0 && done[i] > 0) {
        streak++;
        i--;
      }
      let best = 0;
      let run = 0;
      for (const count of done) {
        run = count > 0 ? run + 1 : 0;
        best = Math.max(best, run);
      }
      const last = done
        .map((count, index) => (count > 0 ? index : -1))
        .filter((x) => x >= 0)
        .pop();
      const progress = categoryProgress(db, category.id, year, value);
      const yearly = mine.filter((p) => p.level === 'year' && p.status !== 'dropped');
      const pace =
        progress === null
          ? null
          : yearly.length === 1
            ? paceOf(yearly[0], progress, today).state
            : paceOf(
                blankPlan({
                  id: 'year',
                  level: 'year',
                  period: `${year}`,
                  parent: '',
                  category: category.id,
                }),
                progress,
                today,
              ).state;
      const quarters = [1, 2, 3, 4].map((q) => {
        const list = mine.filter(
          (p) =>
            p.level === 'quarter' &&
            p.period === periodKey('quarter', year, q) &&
            p.status !== 'dropped',
        );
        return list.length ? list.reduce((n, p) => n + value(p), 0) / list.length : null;
      });
      return {
        category,
        progress,
        pace,
        quarters,
        weeks: done,
        itemsDone: done.reduce((n, x) => n + x, 0),
        itemsPlanned: planned,
        activeWeeks: done.filter((x) => x > 0).length,
        streak,
        best,
        lastActive: last === undefined ? null : weeks[last].key,
        plans: {
          done: mine.filter((p) => p.status === 'done').length,
          active: mine.filter((p) => p.status === 'active').length,
          dropped: mine.filter((p) => p.status === 'dropped').length,
        },
      };
    });
  const used = categories.filter((c) => c.progress !== null || c.itemsPlanned > 0);
  const scored = used.filter((c) => c.progress !== null);
  const overall = scored.length
    ? scored.reduce((n, c) => n + (c.progress ?? 0), 0) / scored.length
    : null;
  const strongest = [...scored].sort((a, b) => (b.progress ?? 0) - (a.progress ?? 0))[0];
  // Needs attention: behind pace first, then the longest stretch without a finished item.
  const quietFor = (c: CategoryRecap) =>
    c.lastActive ? elapsed - 1 - weeks.findIndex((w) => w.key === c.lastActive) : elapsed;
  const attention =
    scored.find((c) => c.pace === 'behind' && c !== strongest) ??
    [...used]
      .filter((c) => c !== strongest && quietFor(c) >= 2)
      .sort((a, b) => quietFor(b) - quietFor(a))[0];
  const activeWeeks = weeks
    .slice(0, elapsed)
    .filter((_, index) => categories.some((c) => c.weeks[index] > 0)).length;
  return {
    year,
    elapsed,
    total: weeks.length,
    overall,
    itemsDone: categories.reduce((n, c) => n + c.itemsDone, 0),
    activeWeeks,
    categories,
    strongest: strongest ? strongest.category : null,
    attention: attention ? attention.category : null,
    quietFor: attention ? quietFor(attention) : 0,
  };
}
