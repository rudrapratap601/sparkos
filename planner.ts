// Smart week draft: fills only the study windows you set for each day, around everything already
// on your calendar, with blocks for your goals (sized by their pace) and this week's roadmap items.
import {
  currentGoals,
  key,
  localDate,
  progress,
  type Goal,
  type Task,
  type Workspace,
} from './model.ts';
import { blocksOf, linkedGoal, periodOfDay, weekItems } from './roadmap.ts';

export type Window = [number, number]; // minutes after midnight, start before end
export type DraftRequest = {
  kind: 'goal' | 'item';
  key: string; // the goal or item id
  title: string;
  goal: string;
  item?: string;
  day?: string; // an item already planned for a day stays on that day
  minutes: number;
  count: number;
  step: string;
};
export type DraftOptions = {
  windows: Record<string, Window[]>; // by date, YYYY-MM-DD
  perDay: number; // most new blocks on one day
  gap: number; // minutes kept free between blocks
  fill?: boolean; // each block takes a whole free stretch of a window, whatever its length
};
// The shortest block worth placing when blocks fill whole windows.
export const SHORTEST = 20;

const daysBetween = (from: string, to: string) =>
  Math.round((localDate(to).getTime() - localDate(from).getTime()) / 86400000);
// Five-minute steps keep starts such as 8:35 that you type for a window.
const snap = (minute: number) => Math.ceil(minute / 5) * 5;

// Blocks each unfinished goal needs this week to stay on pace, less the ones already planned.
export function goalSuggestions(db: Workspace, days: string[], today: string) {
  const first = days.find((d) => d >= today) ?? days[0];
  return currentGoals(db)
    .filter((g) => g.date >= first && (!g.started || g.started <= days[days.length - 1]))
    .map((goal: Goal) => {
      const left = Math.max(0, goal.target - progress(db, goal, today));
      const weeks = Math.max(1, Math.ceil((daysBetween(today, goal.date) + 1) / 7));
      const planned = db.tasks.filter(
        (t) => t.goal === goal.id && !t.done && days.includes(t.day) && t.day >= today,
      ).length;
      const pace = Math.min(7, Math.ceil(left / weeks));
      return { goal, left, weeks, planned, suggested: Math.max(0, pace - planned) };
    })
    .filter((row) => row.left > 0);
}

// This week's open roadmap items that have no calendar block yet.
export function roadmapRequests(db: Workspace, days: string[], today: string, minutes: number) {
  const weeks = [...new Set(days.map((d) => periodOfDay('week', d)))];
  const usable = days.filter((d) => d >= today);
  return weeks.flatMap((week) =>
    weekItems(db, week)
      .filter((x) => !x.step.done && !blocksOf(db, x.step.id).length)
      .map((x): DraftRequest => ({
        kind: 'item',
        key: x.step.id,
        title: x.step.text,
        goal: linkedGoal(db, x.plan),
        item: x.step.id,
        day: x.step.day && usable.includes(x.step.day) ? x.step.day : undefined,
        minutes: x.step.minutes ?? minutes,
        count: 1,
        step: x.plan.title,
      })),
  );
}

export function goalRequest(goal: Goal, count: number, minutes: number): DraftRequest {
  return {
    kind: 'goal',
    key: goal.id,
    title: goal.milestone || goal.name,
    goal: goal.id,
    minutes,
    count,
    step: goal.milestone || goal.name,
  };
}

// Places the requested blocks. Each day takes about an even share of what is left, never more
// than `perDay`; blocks start at the earliest free quarter hour inside that day's windows.
export function smartDraft(
  db: Workspace,
  days: string[],
  today: string,
  nowMinutes: number,
  requests: DraftRequest[],
  options: DraftOptions,
): { tasks: Task[]; unplaced: Array<{ title: string; count: number }> } {
  const left = requests.map((r) => ({ ...r, remaining: r.count, placed: 0 }));
  const usable = days.filter((d) => d >= today && !db.busy[d] && options.windows[d]?.length);
  const tasks: Task[] = [];
  const goalTint = (goal: string) => db.tasks.find((t) => t.goal === goal && t.tint)?.tint;
  usable.forEach((day, index) => {
    // Busy stretches: everything already on this day, plus the blocks placed so far.
    const taken = db.tasks
      .filter((t) => t.day === day)
      .map((t) => [t.time - options.gap, t.time + t.minutes + options.gap] as Window);
    const earliest = day === today ? snap(nowMinutes + 10) : 0;
    // Free stretches: the day's windows minus what is already taken, in time order.
    const free = () => {
      const stretches: Window[] = [];
      const busy = [...taken].sort((a, b) => a[0] - b[0]);
      for (const [from, to] of [...options.windows[day]].sort((a, b) => a[0] - b[0])) {
        let start = snap(Math.max(from, earliest));
        for (const [a, b] of busy) {
          if (b <= start || a >= to) continue;
          if (a > start) stretches.push([start, Math.min(a, to)]);
          start = Math.max(start, snap(b));
        }
        if (start < to) stretches.push([start, to]);
      }
      return stretches;
    };
    const fit = (minutes: number) => {
      for (const [a, b] of free()) {
        if (options.fill && b - a >= SHORTEST) return { at: a, minutes: b - a };
        if (!options.fill && b - a >= minutes) return { at: a, minutes };
      }
      return null;
    };
    const total = left.reduce((n, r) => n + (r.day && r.day !== day ? 0 : r.remaining), 0);
    const quota = Math.min(options.perDay, Math.ceil(total / Math.max(1, usable.length - index)));
    const used = new Set<string>();
    const skip = new Set<string>();
    let placed = 0;
    while (placed < quota) {
      // Items pinned to this day first; then whatever has the most left, a different goal each
      // time. Something too long for what is free today is skipped, so shorter ones still fit.
      const pool = left.filter(
        (r) => r.remaining > 0 && !skip.has(r.key) && (!r.day || r.day === day),
      );
      const choice =
        pool.find((r) => r.day === day) ??
        pool.sort(
          (a, b) =>
            Number(used.has(a.key)) - Number(used.has(b.key)) ||
            b.remaining - a.remaining ||
            Number(a.kind === 'item') - Number(b.kind === 'item'),
        )[0];
      if (!choice) break;
      const slot = fit(choice.minutes);
      if (!slot) {
        skip.add(choice.key);
        continue;
      }
      const goal = db.goals.find((g) => g.id === choice.goal);
      const tint = goalTint(choice.goal);
      tasks.push({
        id: key(),
        title: choice.kind === 'goal' && choice.placed % 2 === 1 && goal ? goal.name : choice.title,
        goal: choice.goal,
        day,
        time: slot.at,
        minutes: slot.minutes,
        done: false,
        fixed: false,
        step: choice.step,
        question: '',
        ...(choice.item ? { item: choice.item } : {}),
        ...(tint ? { tint } : {}),
      });
      taken.push([slot.at - options.gap, slot.at + slot.minutes + options.gap]);
      choice.remaining--;
      choice.placed++;
      used.add(choice.key);
      placed++;
    }
  });
  return {
    tasks,
    unplaced: left
      .filter((r) => r.remaining > 0)
      .map((r) => ({
        title:
          r.kind === 'goal' ? (db.goals.find((g) => g.id === r.key)?.name ?? r.title) : r.title,
        count: r.remaining,
      })),
  };
}

// Forgiving time entry: 19:00, 9:20, 0920, 920, 9.20, 21, 9pm, 9:20 pm. Minutes after midnight,
// or -1 when it is not a time.
export function readTime(text: string) {
  const raw = text.trim().toLowerCase().replace(/\s+/g, '');
  const match = raw.match(/^(\d{1,2})(?:[:.]?(\d{2}))?(am|pm)?$/);
  if (!match) return -1;
  let hours = Number(match[1]);
  const minutes = match[2] ? Number(match[2]) : 0;
  if (minutes > 59) return -1;
  if (match[3]) {
    if (hours < 1 || hours > 12) return -1;
    hours = (hours % 12) + (match[3] === 'pm' ? 12 : 0);
  }
  if (hours > 24 || (hours === 24 && minutes > 0)) return -1;
  return hours * 60 + minutes;
}
