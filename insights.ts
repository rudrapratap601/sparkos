import {
  currentHabits,
  markFor,
  type Task,
  elapsed,
  localDate,
  shift,
  type Breakdown,
  type Timer,
  type Workspace,
  type Goal,
  type Session,
} from './model.ts';

export function breakdown(timer: Timer, now: number): Breakdown {
  const result = { ...(timer.focus ?? { idle: 0, distracted: 0 }) };
  const detour = timer.detour;
  if (detour) result[detour.kind] += Math.max(0, elapsed(timer, now) - detour.since);
  return result;
}
export function switchClock(
  timer: Timer,
  now: number,
  next: 'pause' | 'idle' | 'distracted' | 'focus',
): Timer {
  const banked = elapsed(timer, now);
  const focus = breakdown(timer, now);
  const interrupted = next === 'idle' || next === 'distracted';
  return {
    ...timer,
    banked,
    focus,
    start: next === 'pause' ? null : now,
    interruptions: timer.interruptions + (next === 'distracted' ? 1 : 0),
    detour: interrupted ? { kind: next, since: banked } : undefined,
  };
}
export function netFocus(total: number, stats?: Breakdown) {
  return Math.max(0, total - (stats?.distracted ?? 0) - (stats?.idle ?? 0));
}
export function focusStats(rows: Pick<Session, 'ms' | 'focus'>[]) {
  const tracked = rows.filter((r) => r.ms > 0 && r.focus);
  const total = tracked.reduce((n, r) => n + r.ms, 0);
  const distracted = tracked.reduce((n, r) => n + (r.focus?.distracted ?? 0), 0);
  const idle = tracked.reduce((n, r) => n + (r.focus?.idle ?? 0), 0);
  const net = Math.max(0, total - idle - distracted);
  const quality = total > 0 ? Math.round((100 * net) / total) : null;
  return {
    total,
    net,
    distracted,
    idle,
    quality,
    measured: tracked.length,
    unknown: rows.length - tracked.length,
  };
}
export const difference = (day: string, from: string) =>
  Math.round((localDate(day).getTime() - localDate(from).getTime()) / 86400000);

// Pace is the gap from a straight-line target in percentage points. No time-spent proxy.
export function goalPace(s: Workspace, g: Goal, today: string) {
  const events = (
    g.metric === 'Checks'
      ? s.sessions
          .filter((t) => t.goal === g.id && t.result === 'Independent' && t.checkedOn)
          .map((t) => t.checkedOn!)
      : s.tasks.filter((t) => t.goal === g.id && t.done).map((t) => t.day)
  )
    .filter((d) => d <= today)
    .sort();
  const start = g.started ?? events[0];
  const daysLeft = difference(g.date, today);
  const usable = !!start && start <= today && start <= g.date;
  const total = usable ? difference(g.date, start) + 1 : 0;
  const count = events.length;
  const index = usable ? Math.min(total, difference(today, start) + 1) : 0;
  const deficit = usable ? Math.max(0, Math.floor((g.target * index) / total) - count) : 0;
  const expected = (d: string) =>
    Math.min(1, Math.max(0, (difference(d, start) + 1) / Math.max(1, total)));
  const gap = (d: string, n: number) => 100 * (Math.min(1, n / g.target) - expected(d));
  const status =
    count >= g.target
      ? 'Achieved'
      : daysLeft < 0
        ? 'Off track'
        : !usable
          ? 'Set start'
          : count === 0 && index < 3
            ? 'New'
            : gap(today, count) >= 0
              ? 'On track'
              : gap(today, count) >= -15
                ? 'Adjust'
                : 'Off track';
  const lastWeek = events.filter((d) => d > shift(today, -7)).length;
  const projectable =
    usable && index >= 7 && new Set(events).size >= 2 && daysLeft > 0 && count < g.target;
  const point = (d: string): number | null => {
    if (!usable || d < start || d > g.date) return null;
    if (d > today) return projectable ? gap(d, count + (lastWeek * difference(d, today)) / 7) : null;
    return gap(d, events.filter((date) => date <= d).length);
  };
  return { goal: g, start, count, total, index, daysLeft, deficit, status, point, projectable };
}

export function betterSlot(db: Workspace, task: Task, today: string, nowMinute: number) {
  if (
    task.fixed ||
    task.done ||
    !task.goal ||
    task.day < today ||
    db.busy[task.day] ||
    db.active?.task.id === task.id
  )
    return;
  const cutoff = shift(today, -28);
  const history = db.tasks.filter((t) => t.goal === task.goal && t.day >= cutoff && t.day < today);
  const early = history.filter((t) => t.time < 720);
  const late = history.filter((t) => t.time >= 720);
  const [from, to] = task.time < 720 ? [early, late] : [late, early];
  if (from.length < 3 || to.length < 3) return;
  const a = from.filter((t) => t.done).length;
  const b = to.filter((t) => t.done).length;
  if (b / to.length - a / from.length < 0.25) return;
  const reserved = currentHabits(db).reduce((minutes, h) => {
    const left = h.minimum - markFor(db, h, task.day).amount;
    return minutes + (left > 0 ? Math.ceil((h.minutes * left) / h.minimum) : 0);
  }, 0);
  const start =
    Math.ceil(Math.max(db.wake, task.day === today ? nowMinute + 10 : 0, to === early ? 0 : 720) / 15) *
    15;
  const end = Math.min(db.bed - reserved - 30, to === early ? 720 : 1440);
  const booked = db.tasks.filter((t) => t.day === task.day && t.id !== task.id);
  const ideal = to.reduce((sum, t) => sum + t.time, 0) / to.length;
  const slots: number[] = [];
  for (let time = start; time + task.minutes <= end; time += 15) {
    if (!booked.some((t) => time < t.time + t.minutes + 15 && t.time < time + task.minutes + 15))
      slots.push(time);
  }
  if (!slots.length) return;
  const time = slots.sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
  const reason = `In 28 days you finished ${b}/${to.length} ${to === early ? 'before noon' : 'after noon'}, versus ${a}/${from.length} in the other window. Try it once; this isn’t proof of a better time.`;
  return { time, reason };
}

export function focusStreak(s: Workspace, today: string) {
  const dates = new Set(
    s.sessions
      .filter((item) => item.date <= today && netFocus(item.ms, item.focus) > 0)
      .map((item) => item.date),
  );
  const end = dates.has(today) ? today : shift(today, -1);
  let count = 0;
  while (dates.has(shift(end, -count))) count++;
  return count;
}
