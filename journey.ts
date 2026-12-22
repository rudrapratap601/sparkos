// Journey: life chapters (a semester, a job), long-term trends and milestones, all computed from
// the records you keep. Closing a chapter archives the goals and habits you did not carry
// forward; their history stays exactly as it was.
import {
  markFor,
  progress as goalProgress,
  shift,
  type Chapter,
  type Goal,
  type Habit,
  type Workspace,
} from './model.ts';
import { netFocus } from './insights.ts';
import { childPeriods, weekItems } from './roadmap.ts';

type Member = { chapter?: string };

export { currentGoals, currentHabits, isCurrent } from './model.ts';
export const openChapters = (db: Pick<Workspace, 'chapters'>) =>
  db.chapters.filter((c) => !c.closed).sort((a, b) => b.start.localeCompare(a.start));
export const closedChapters = (db: Pick<Workspace, 'chapters'>) =>
  db.chapters
    .filter((c) => c.closed)
    .sort((a, b) => (b.end ?? b.start).localeCompare(a.end ?? a.start));

function withChapter<T extends Member>(item: T, chapter: string | undefined): T {
  const { chapter: _previous, ...rest } = item;
  return (chapter ? { ...rest, chapter } : rest) as T;
}

// Saves a chapter and which goals and habits belong to it.
export function saveChapter(
  db: Workspace,
  chapter: Chapter,
  members: { goals: string[]; habits: string[] },
): Workspace {
  const exists = db.chapters.some((c) => c.id === chapter.id);
  const assign = <T extends Member & { id: string }>(list: T[], ids: string[]) =>
    list.map((item) =>
      ids.includes(item.id)
        ? withChapter(item, chapter.id)
        : item.chapter === chapter.id
          ? withChapter(item, undefined)
          : item,
    );
  return {
    ...db,
    chapters: exists
      ? db.chapters.map((c) => (c.id === chapter.id ? chapter : c))
      : [...db.chapters, chapter],
    goals: assign(db.goals, members.goals),
    habits: assign(db.habits, members.habits),
  };
}

// Closes a chapter on `today` (or its own earlier end date). The goals and habits in `carry`
// move to `into`: an open chapter's id, a new chapter, or none.
export function closeChapter(
  db: Workspace,
  id: string,
  options: { carry: string[]; into: string | Chapter | null; today: string },
): Workspace {
  const chapter = db.chapters.find((c) => c.id === id);
  if (!chapter || chapter.closed) return db;
  const fresh = options.into && typeof options.into === 'object' ? options.into : null;
  const target = fresh ? fresh.id : (options.into as string | null) || undefined;
  let end = chapter.end && chapter.end <= options.today ? chapter.end : options.today;
  if (end < chapter.start) end = chapter.start;
  const move = <T extends Member & { id: string }>(list: T[]) =>
    list.map((item) =>
      item.chapter === id && options.carry.includes(item.id) ? withChapter(item, target) : item,
    );
  return {
    ...db,
    chapters: [
      ...db.chapters.map((c) => (c.id === id ? { ...c, closed: true, end } : c)),
      ...(fresh ? [fresh] : []),
    ],
    goals: move(db.goals),
    habits: move(db.habits),
  };
}

export const reopenChapter = (db: Workspace, id: string): Workspace => ({
  ...db,
  chapters: db.chapters.map((c) => (c.id === id ? { ...c, closed: false } : c)),
});

// Deleting a chapter keeps its goals and habits, which simply stop belonging to a chapter.
export const removeChapter = (db: Workspace, id: string): Workspace => ({
  ...db,
  chapters: db.chapters.filter((c) => c.id !== id),
  goals: db.goals.map((g) => (g.chapter === id ? withChapter(g, undefined) : g)),
  habits: db.habits.map((h) => (h.chapter === id ? withChapter(h, undefined) : h)),
});

const earlier = (a: string, b: string) => (a < b ? a : b);

export function consistency(db: Workspace, habit: Habit, from: string, to: string) {
  let days = 0;
  let logged = 0;
  let met = 0;
  let total = 0;
  for (let day = from; day <= to; day = shift(day, 1)) {
    days++;
    const mark = markFor(db, habit, day);
    if (!mark.logged) continue;
    logged++;
    total += mark.amount;
    if (mark.met) met++;
  }
  return { habit, days, logged, met, total, average: logged ? total / logged : 0 };
}

const focusMinutes = (db: Workspace, keep: (date: string, goal: string) => boolean) =>
  Math.round(
    db.sessions
      .filter((s) => keep(s.date, s.goal))
      .reduce((n, s) => n + netFocus(s.ms, s.focus), 0) / 60000,
  );

// What a chapter held, measured over its own dates, so closing it never rewrites the result.
export function chapterSummary(db: Workspace, chapter: Chapter, today: string) {
  const from = chapter.start;
  const to = earlier(chapter.end ?? today, today);
  const goals = db.goals.filter((g) => g.chapter === chapter.id);
  const habits = db.habits.filter((h) => h.chapter === chapter.id);
  const mine = new Set(goals.map((g) => g.id));
  const inside = (day: string) => day >= from && day <= to;
  return {
    from,
    to,
    days: to >= from ? daysBetween(from, to) + 1 : 0,
    goals: goals.map((goal) => ({
      goal,
      done: goalProgress(db, goal, to),
      target: goal.target,
    })),
    habits: to >= from ? habits.map((h) => consistency(db, h, from, to)) : [],
    focus: focusMinutes(db, (date) => inside(date)),
    goalFocus: focusMinutes(db, (date, goal) => inside(date) && mine.has(goal)),
    tasksDone: db.tasks.filter((t) => t.done && inside(t.day)).length,
  };
}

export const daysBetween = (from: string, to: string) =>
  Math.round(
    (new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000,
  );

const pad = (n: number) => String(n).padStart(2, '0');
export type MonthTrend = {
  month: string; // YYYY-MM
  from: string;
  to: string;
  focus: number; // minutes of net focus
  tasksDone: number;
  items: number; // roadmap checklist items finished in that month's weeks
  habits: Record<string, { met: number; logged: number; days: number; total: number }>;
};

// One row per month, oldest first, ending with the month that holds `today`.
export function monthlyTrends(db: Workspace, today: string, count = 12): MonthTrend[] {
  const [year, month] = today.split('-').map(Number);
  const tracked = db.habits.filter((h) =>
    Object.values(db.log).some((marks) => marks[h.id] !== undefined),
  );
  const rows: MonthTrend[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const first = new Date(year, month - 1 - i, 1);
    const key = `${first.getFullYear()}-${pad(first.getMonth() + 1)}`;
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const from = `${key}-01`;
    const to = earlier(`${key}-${pad(last)}`, today);
    const items = childPeriods(key).reduce(
      (n, week) => n + weekItems(db, week).filter((x) => x.step.done).length,
      0,
    );
    rows.push({
      month: key,
      from,
      to,
      focus: focusMinutes(db, (date) => date >= from && date <= to),
      tasksDone: db.tasks.filter((t) => t.done && t.day >= from && t.day <= to).length,
      items,
      habits: Object.fromEntries(
        tracked.map((h) => {
          const row = consistency(db, h, from, to);
          return [h.id, { met: row.met, logged: row.logged, days: row.days, total: row.total }];
        }),
      ),
    });
  }
  return rows;
}

// Compares the last three months with the three before: up, down or steady.
export function direction(values: number[]): 'up' | 'down' | 'steady' | null {
  if (values.length < 6) return null;
  const recent = values.slice(-3).reduce((a, b) => a + b, 0) / 3;
  const before = values.slice(-6, -3).reduce((a, b) => a + b, 0) / 3;
  // Nothing to compare with yet: a habit or timer that only started recently has no trend.
  if (!before) return null;
  const change = (recent - before) / before;
  return change > 0.1 ? 'up' : change < -0.1 ? 'down' : 'steady';
}

export type Milestone = {
  id: string;
  title: string;
  detail: string;
  reached: boolean;
  when?: string; // the day it was first reached, when known
  progress: number; // toward this milestone, 0–1
};

const NICE = [1, 2, 5];
// The round numbers just below and above a total: 1, 2, 5, 10, 20, 50, …
export function niceSteps(value: number, floor = 10) {
  let below = 0;
  let above = floor;
  for (let scale = 1; scale <= 1e9; scale *= 10)
    for (const n of NICE) {
      const step = n * scale;
      if (step < floor) continue;
      if (step <= value) below = step;
      else if (step > value) return { below, above: step };
    }
  return { below, above };
}
const STREAKS = [7, 30, 100, 365];

export function milestones(db: Workspace, today: string): Milestone[] {
  const list: Milestone[] = [];
  const days = Object.keys(db.log).sort();
  for (const habit of db.habits) {
    const logged = days.filter((day) => db.log[day][habit.id] && day <= today);
    if (!logged.length) continue;
    let run = 0;
    let best = 0;
    let metCount = 0;
    let total = 0;
    const streakDates = new Map<number, string>();
    let previous = '';
    for (const day of logged) {
      const mark = markFor(db, habit, day);
      total += mark.amount;
      if (mark.met) metCount++;
      run = mark.met ? (previous && shift(previous, 1) === day ? run + 1 : 1) : 0;
      previous = mark.met ? day : '';
      best = Math.max(best, run);
      for (const goal of STREAKS)
        if (run === goal && !streakDates.has(goal)) streakDates.set(goal, day);
    }
    for (const goal of STREAKS) {
      const when = streakDates.get(goal);
      if (when)
        list.push({
          id: `streak:${habit.id}:${goal}`,
          title: `${goal}-day ${habit.name} streak`,
          detail: `Target met ${goal} days in a row.`,
          reached: true,
          when,
          progress: 1,
        });
    }
    const nextStreak = STREAKS.find((goal) => !streakDates.has(goal));
    if (nextStreak)
      list.push({
        id: `streak:${habit.id}:${nextStreak}`,
        title: `${nextStreak}-day ${habit.name} streak`,
        detail: `Best so far ${best} day${best === 1 ? '' : 's'}.`,
        reached: false,
        progress: best / nextStreak,
      });
    const time = habit.unit === 'min';
    const amount = time ? total / 60 : total;
    const unit = time ? 'hours' : habit.unit;
    const steps = niceSteps(amount, time ? 10 : 100);
    if (steps.below)
      list.push({
        id: `total:${habit.id}:${steps.below}`,
        title: `${steps.below.toLocaleString('en-IN')} ${unit} of ${habit.name}`,
        detail: `${Math.round(amount).toLocaleString('en-IN')} ${unit} logged in all.`,
        reached: true,
        progress: 1,
      });
    list.push({
      id: `total:${habit.id}:${steps.above}`,
      title: `${steps.above.toLocaleString('en-IN')} ${unit} of ${habit.name}`,
      detail: `${Math.round(amount).toLocaleString('en-IN')} so far.`,
      reached: false,
      progress: amount / steps.above,
    });
    const metSteps = niceSteps(metCount, 10);
    if (metSteps.below)
      list.push({
        id: `met:${habit.id}:${metSteps.below}`,
        title: `${habit.name} target met on ${metSteps.below} days`,
        detail: `${metCount} days in all.`,
        reached: true,
        progress: 1,
      });
  }
  const focusHours = focusMinutes(db, (date) => date <= today) / 60;
  const focus = niceSteps(focusHours, 10);
  if (focus.below)
    list.push({
      id: `focus:${focus.below}`,
      title: `${focus.below} hours of focus`,
      detail: `${Math.round(focusHours)} hours of timed or logged study.`,
      reached: true,
      progress: 1,
    });
  list.push({
    id: `focus:${focus.above}`,
    title: `${focus.above} hours of focus`,
    detail: `${Math.round(focusHours * 10) / 10} hours so far.`,
    reached: false,
    progress: focusHours / focus.above,
  });
  const finished = db.steps.filter((s) => s.done).length;
  const items = niceSteps(finished, 10);
  if (items.below)
    list.push({
      id: `items:${items.below}`,
      title: `${items.below} roadmap items finished`,
      detail: `${finished} in all.`,
      reached: true,
      progress: 1,
    });
  if (db.plans.length)
    list.push({
      id: `items:${items.above}`,
      title: `${items.above} roadmap items finished`,
      detail: `${finished} so far.`,
      reached: false,
      progress: finished / items.above,
    });
  const goalsDone = db.goals.filter((g) => goalProgress(db, g, today) >= g.target);
  if (goalsDone.length)
    list.push({
      id: `goals:${goalsDone.length}`,
      title: `${goalsDone.length} SPARK goal${goalsDone.length === 1 ? '' : 's'} completed`,
      detail: goalsDone.map((g: Goal) => g.name).join(' · '),
      reached: true,
      progress: 1,
    });
  return list;
}

// The reached milestones newest first, then the three closest to being reached.
export function milestoneView(list: Milestone[]) {
  const reached = list
    .filter((m) => m.reached)
    .sort((a, b) => (b.when ?? '').localeCompare(a.when ?? ''));
  const next = list
    .filter((m) => !m.reached)
    .sort((a, b) => b.progress - a.progress)
    .slice(0, 3);
  return { reached, next };
}
