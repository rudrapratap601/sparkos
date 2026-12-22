import { z } from 'zod';
import {
  categoryIcons,
  startingCategories,
  startingIcons,
  validDate,
  type Workspace,
} from './model.ts';
import { parsePeriod, roadmapProblems } from './roadmap.ts';

// Deliberately allowlist every portable field. Never serialize a workspace and then
// try to redact it: a new private field must stay device-only until explicitly added.
const id = z
  .string()
  .regex(/^[A-Za-z0-9-]{1,120}$/)
  .refine((v) => v !== 'constructor' && v !== 'prototype');
const text = z.string().max(1600);
const day = z.string().refine(validDate);
const count = z.number().int().nonnegative().max(9999999);
const minute = z.number().int().min(0).max(1439);
const task = z
  .object({
    id,
    title: text,
    step: text,
    question: text,
    goal: z.union([id, z.literal('')]),
    day,
    time: minute,
    minutes: count.min(1).max(1440),
    fixed: z.boolean(),
    done: z.boolean(),
    tint: z.enum(['Mint', 'Iris', 'Coral', 'Blue', 'Gold']).optional(),
    item: id.optional(),
  })
  .refine((t) => t.time + t.minutes <= 1440);
const goal = z.object({
  started: day.optional(),
  id,
  name: text,
  area: text,
  positive: text,
  why: text,
  milestone: text,
  target: count.min(1),
  metric: z.enum(['Checks', 'Actions']),
  date: day,
  chapter: id.optional(),
});
const habit = z
  .object({
    id,
    name: text,
    unit: text,
    target: count.min(1),
    minimum: count,
    minutes: count,
    icon: z.enum(['Walk', 'Read', 'Breathe', 'Habit']),
    chapter: id.optional(),
    category: id.optional(),
    src: id.optional(),
  })
  .refine((h) => h.minimum <= h.target);
const mark = z.object({
  amount: count,
  usual: count.min(1),
  minimum: count,
  unit: text,
  src: id.optional(),
});
const milliseconds = z.number().int().nonnegative();
const details = z.object({
  distracted: milliseconds,
  idle: milliseconds,
  feedback: z.enum(['accurate', 'adjusted']).optional(),
});
const session = z
  .object({
    focus: details.optional(),
    id,
    task: id,
    title: text,
    goal: z.union([id, z.literal('')]),
    date: day,
    ms: z.number().nonnegative(),
    method: z.enum(['Other', 'Problem first', 'Explanation first']),
    question: text,
    due: day,
    interruptions: count,
    checkedOn: day.optional(),
    result: z.enum(['Independent', 'Needed help', 'Not measured']).optional(),
    item: id.optional(),
  })
  .refine((s) => !s.focus || s.focus.idle + s.focus.distracted <= s.ms);
const category = z.object({
  id,
  name: z.string().trim().min(1).max(60),
  tint: z.enum(['Mint', 'Iris', 'Coral', 'Blue', 'Gold', 'Rose', 'Teal', 'Plum', 'Olive', 'Slate']),
  order: count,
  archived: z.boolean().optional(),
  icon: z.enum(categoryIcons).optional(),
});
const chapter = z
  .object({
    id,
    name: z.string().trim().min(1).max(60),
    start: day,
    end: day.optional(),
    closed: z.boolean().optional(),
  })
  .refine((c) => !c.end || c.end >= c.start);
const roadmapPlan = z
  .object({
    id,
    level: z.enum(['year', 'quarter', 'month', 'week']),
    period: z.string().max(8),
    parent: z.union([id, z.literal('')]),
    category: id,
    title: text,
    outcome: text,
    notes: z.string().max(4000),
    basis: z.enum(['children', 'measure', 'goal']),
    measure: z.object({ unit: z.string().max(40), target: count.min(1), value: count }).optional(),
    goal: z.union([id, z.literal('')]),
    status: z.enum(['active', 'done', 'dropped']),
    order: count,
  })
  .refine((p) => parsePeriod(p.period)?.level === p.level);
const planStep = z.object({
  id,
  plan: id,
  text: z.string().trim().min(1).max(300),
  done: z.boolean(),
  day: day.optional(),
  minutes: count.min(1).max(1440).optional(),
  order: count,
});
const plan = z.object({
  budget: count,
  lead: text,
  minimums: z.record(id, count),
  original: z.array(task),
  proposed: z.array(task),
});
const portable = z
  .object({
    version: z.literal(4),
    wake: minute,
    bed: minute,
    weekly: count.max(6),
    dark: z.boolean(),
    goals: z.array(goal),
    tasks: z.array(task),
    habits: z.array(habit),
    sessions: z.array(session),
    busy: z.record(day, plan),
    log: z.record(day, z.record(id, mark)),
    categories: z.array(category),
    plans: z.array(roadmapPlan),
    steps: z.array(planStep),
    chapters: z.array(chapter),
  })
  .refine((value) => {
    const goals = new Set(value.goals.map((g) => g.id));
    const distinct = (items: Array<{ id: string }>) =>
      new Set(items.map((t) => t.id)).size === items.length;
    return (
      value.wake < value.bed &&
      distinct(value.goals) &&
      distinct(value.tasks) &&
      distinct(value.habits) &&
      distinct(value.sessions) &&
      distinct(value.chapters) &&
      value.tasks.every((t) => !t.goal || goals.has(t.goal)) &&
      !roadmapProblems(value).length
    );
  });
export const archive = z.object({ format: z.literal('SPARK-PORTABLE-1'), workspace: portable });
// Exports from before the roadmap still import: their workspace is upgraded first.
export function readArchive(raw: unknown) {
  const file = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return archive.parse({ ...file, workspace: upgrade(file.workspace) });
}
export type Portable = z.infer<typeof portable>;

const timer = z.object({
  id,
  task,
  question: text,
  method: z.enum(['Other', 'Problem first', 'Explanation first']),
  start: milliseconds.nullable(),
  goalMinutes: count.min(1).max(720),
  banked: milliseconds,
  interruptions: count,
  focus: details.optional(),
  detour: z.object({ kind: z.enum(['idle', 'distracted']), since: milliseconds }).optional(),
});
const cloud = portable.safeExtend({ active: timer.nullable(), shared: z.record(day, text) });
export type Wire = z.infer<typeof cloud>;
export type Replica = { db: Workspace; base: Wire; revision: number };
export type Snapshot = {
  id: number;
  revision: number;
  saved_at: string;
  reason: string;
  goals: number;
  activities: number;
};
export function cloudData(db: Workspace): Wire {
  // Neither the private note map nor any future fields enter this explicit wire format.
  return cloud.parse({ ...portable.parse(db), active: db.active, shared: db.shared ?? {} });
}
// Each version only adds fields. Version 2 added the roadmap (version 1 data gains empty
// roadmap lists and the starting categories); version 3 links calendar blocks to roadmap items;
// version 4 adds life chapters, category icons, habit links and imported history markers.
// Older app copies reject newer versions, so they cannot silently strip fields when syncing.
export function upgrade(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  let value = raw as Record<string, unknown>;
  if (value.version === 1)
    value = { ...value, version: 2, categories: startingCategories(), plans: [], steps: [] };
  if (value.version === 2) value = { ...value, version: 3 };
  if (value.version === 3) {
    const categories = Array.isArray(value.categories) ? value.categories : [];
    value = {
      ...value,
      version: 4,
      chapters: [],
      // Every device upgrades the same way, so the added icons never conflict.
      categories: categories.map((c: Record<string, unknown>) =>
        c && typeof c === 'object' && !c.icon && startingIcons[String(c.id)]
          ? { ...c, icon: startingIcons[String(c.id)] }
          : c,
      ),
    };
  }
  return value;
}
export function blank(): Wire {
  return {
    version: 4,
    wake: 480,
    bed: 1380,
    weekly: 0,
    dark: false,
    goals: [],
    tasks: [],
    habits: [],
    sessions: [],
    active: null,
    busy: {},
    log: {},
    shared: {},
    categories: startingCategories(),
    plans: [],
    steps: [],
    chapters: [],
  };
}
export function unpack(
  revision: number,
  raw: unknown,
  privateNotes: Record<string, string> = {},
): Replica {
  if (!Number.isSafeInteger(revision) || revision < 0) throw Error('Invalid revision');
  const base = revision === 0 && raw === null ? blank() : cloud.parse(upgrade(raw));
  return { db: { ...base, reflections: privateNotes }, base, revision };
}
export function readCache(raw: unknown): Replica {
  const cached =
    raw && typeof raw === 'object'
      ? {
          ...(raw as Record<string, unknown>),
          base: upgrade((raw as Record<string, unknown>).base),
          db: upgrade((raw as Record<string, unknown>).db),
        }
      : raw;
  return z
    .object({
      revision: milliseconds,
      base: cloud,
      db: cloud.safeExtend({ reflections: z.record(day, z.string()) }),
    })
    .parse(cached);
}
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => equal(v, b[i]));
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const k of keys) if (!equal(left[k], right[k])) return false;
  return true;
}
export type Prefer = 'device' | 'account';
// Three-way merge against the last confirmed revision, not the device clock.
// Unrelated edits merge automatically. Edits of the very same record require a choice.
export function mergeData(base: Wire, local: Wire, remote: Wire, prefer?: Prefer) {
  const conflicts: string[] = [];
  function choose<T>(label: string, b: T, l: T, r: T): T {
    if (equal(l, b)) return r;
    if (equal(r, b) || equal(l, r)) return l;
    conflicts.push(label);
    return prefer === 'account' ? r : l;
  }
  function mergeList<T extends { id: string }>(name: string, b: T[], l: T[], r: T[]) {
    const byId = (arr: T[]) => new Map(arr.map((t) => [t.id, t]));
    const [old, mine, theirs] = [b, l, r].map(byId);
    const result: T[] = [];
    for (const key of new Set([...mine.keys(), ...theirs.keys()])) {
      const item = choose(name, old.get(key), mine.get(key), theirs.get(key));
      if (item) result.push(item);
    }
    return result;
  }
  function mergeMap<T>(name: string, b: Record<string, T>, l: Record<string, T>, r: Record<string, T>) {
    const result: Record<string, T> = {};
    for (const key of new Set([...Object.keys(l), ...Object.keys(r)])) {
      const item = choose(`${name} ${key}`, b[key], l[key], r[key]);
      if (item !== undefined) result[key] = item;
    }
    return result;
  }
  const log: Wire['log'] = {};
  for (const date of new Set([...Object.keys(local.log), ...Object.keys(remote.log)])) {
    const values = mergeMap(
      `habit log ${date}`,
      base.log[date] ?? {},
      local.log[date] ?? {},
      remote.log[date] ?? {},
    );
    if (Object.keys(values).length) log[date] = values;
  }
  const [wake, bed] = choose(
    'routine',
    [base.wake, base.bed],
    [local.wake, local.bed],
    [remote.wake, remote.bed],
  );
  const doc: Wire = {
    version: 4,
    wake,
    bed,
    log,
    weekly: choose('review day', base.weekly, local.weekly, remote.weekly),
    dark: choose('appearance', base.dark, local.dark, remote.dark),
    active: choose('active timer', base.active, local.active, remote.active),
    goals: mergeList('goal', base.goals, local.goals, remote.goals),
    tasks: mergeList('activity', base.tasks, local.tasks, remote.tasks),
    habits: mergeList('habit', base.habits, local.habits, remote.habits),
    sessions: mergeList('session', base.sessions, local.sessions, remote.sessions),
    shared: mergeMap('shared note', base.shared, local.shared, remote.shared),
    busy: mergeMap('busy plan', base.busy, local.busy, remote.busy),
    categories: mergeList('category', base.categories, local.categories, remote.categories),
    plans: mergeList('roadmap plan', base.plans, local.plans, remote.plans),
    steps: mergeList('roadmap item', base.steps, local.steps, remote.steps),
    chapters: mergeList('chapter', base.chapters, local.chapters, remote.chapters),
  };
  if (doc.active && doc.sessions.some((s) => s.id === doc.active?.id)) doc.active = null;
  // An import may remove a goal while another device adds an action for it.
  if (doc.tasks.some((t) => t.goal && !doc.goals.some((g) => g.id === t.goal))) {
    conflicts.push('goals with dependent activities');
    const chosen = prefer === 'account' ? remote : local;
    doc.goals = chosen.goals;
    doc.tasks = chosen.tasks;
  }
  // A goal removed on one device only unlinks plans that measured it.
  doc.plans = doc.plans.map((p) =>
    p.goal && !doc.goals.some((g) => g.id === p.goal)
      ? { ...p, goal: '', basis: p.basis === 'goal' ? 'children' : p.basis }
      : p,
  );
  // One device removed a plan or category while the other added beneath it: choose a side.
  if (roadmapProblems(doc).length) {
    conflicts.push('roadmap plans with dependent items');
    const chosen = prefer === 'account' ? remote : local;
    doc.categories = chosen.categories;
    doc.plans = chosen.plans.map((p) =>
      p.goal && !doc.goals.some((g) => g.id === p.goal) ? { ...p, goal: '', basis: 'children' as const } : p,
    );
    doc.steps = chosen.steps;
  }
  return { doc: cloud.parse(doc), conflicts };
}
