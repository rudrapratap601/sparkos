import { z } from 'zod';
import { validDate, type Workspace } from './model.ts';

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
  })
  .refine((h) => h.minimum <= h.target);
const mark = z.object({ amount: count, usual: count.min(1), minimum: count, unit: text });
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
  })
  .refine((s) => !s.focus || s.focus.idle + s.focus.distracted <= s.ms);
const plan = z.object({
  budget: count,
  lead: text,
  minimums: z.record(id, count),
  original: z.array(task),
  proposed: z.array(task),
});
const portable = z
  .object({
    version: z.literal(1),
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
      value.tasks.every((t) => !t.goal || goals.has(t.goal))
    );
  });
export const archive = z.object({ format: z.literal('SPARK-PORTABLE-1'), workspace: portable });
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
export function blank(): Wire {
  return {
    version: 1,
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
  };
}
export function unpack(
  revision: number,
  raw: unknown,
  privateNotes: Record<string, string> = {},
): Replica {
  if (!Number.isSafeInteger(revision) || revision < 0) throw Error('Invalid revision');
  const base = revision === 0 && raw === null ? blank() : cloud.parse(raw);
  return { db: { ...base, reflections: privateNotes }, base, revision };
}
export function readCache(raw: unknown): Replica {
  return z
    .object({
      revision: milliseconds,
      base: cloud,
      db: cloud.safeExtend({ reflections: z.record(day, z.string()) }),
    })
    .parse(raw);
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
    version: 1,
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
  };
  if (doc.active && doc.sessions.some((s) => s.id === doc.active?.id)) doc.active = null;
  // An import may remove a goal while another device adds an action for it.
  if (doc.tasks.some((t) => t.goal && !doc.goals.some((g) => g.id === t.goal))) {
    conflicts.push('goals with dependent activities');
    const chosen = prefer === 'account' ? remote : local;
    doc.goals = chosen.goals;
    doc.tasks = chosen.tasks;
  }
  return { doc: cloud.parse(doc), conflicts };
}
