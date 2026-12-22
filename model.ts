// Calendar days are local, not UTC instants. Durations are integer minutes or milliseconds.
export type Tab = 'Today' | 'Plan' | 'Roadmap' | 'Goals' | 'Track' | 'Review';
export type Mode = 'Auto' | 'Morning' | 'Focus' | 'Evening' | 'Weekly';
export type Method = 'Problem first' | 'Explanation first' | 'Other';
export type Result = 'Independent' | 'Needed help' | 'Not measured';
export type Goal = {
  started?: string;
  id: string;
  name: string;
  area: string;
  positive: string;
  why: string;
  milestone: string;
  target: number;
  metric: 'Checks' | 'Actions';
  date: string;
  chapter?: string; // life chapter this goal belongs to; none means it is always current
};
export type Task = {
  id: string;
  title: string;
  tint?: 'Mint' | 'Iris' | 'Coral' | 'Blue' | 'Gold';
  goal: string;
  day: string;
  time: number;
  minutes: number;
  step: string;
  question: string;
  fixed: boolean;
  done: boolean;
  item?: string; // roadmap checklist item this calendar block works on
};
export type Habit = {
  id: string;
  name: string;
  unit: string;
  target: number;
  minimum: number;
  minutes: number;
  icon: 'Walk' | 'Read' | 'Breathe' | 'Habit';
  chapter?: string; // life chapter; a habit left in a closed chapter is archived with it
  category?: string; // roadmap category that shows this habit's consistency
  src?: string; // the history import that created it
};
// src marks an entry written by a history import; editing the entry removes it, so undoing the
// import never touches a value you changed or logged yourself.
export type Mark = { amount: number; usual: number; minimum: number; unit: string; src?: string };
export type Breakdown = { distracted: number; idle: number; feedback?: 'accurate' | 'adjusted' };
export type Timer = {
  focus?: Breakdown;
  detour?: { kind: 'distracted' | 'idle'; since: number };
  id: string;
  task: Task;
  method: Method;
  question: string;
  start: number | null;
  goalMinutes: number;
  banked: number;
  interruptions: number;
};
export type Session = {
  focus?: Breakdown;
  id: string;
  task: string;
  title: string;
  goal: string;
  date: string;
  ms: number;
  method: Method;
  question: string;
  due: string;
  interruptions: number;
  result?: Result;
  checkedOn?: string;
  item?: string; // roadmap checklist item this session worked on
};
export type HabitLog = Record<string, Record<string, Mark>>;
export type Plan = {
  budget: number;
  lead: string;
  minimums: Record<string, number>;
  original: Task[];
  proposed: Task[];
};
// Roadmap: year → quarter → month → week plans, each in a category. Week plans hold a checklist.
export type Tint = 'Mint' | 'Iris' | 'Coral' | 'Blue' | 'Gold' | 'Rose' | 'Teal' | 'Plum' | 'Olive' | 'Slate';
export const categoryIcons = [
  'Code',
  'Cap',
  'Heart',
  'Brain',
  'Briefcase',
  'Dumbbell',
  'Book',
  'Wallet',
  'Music',
  'Leaf',
  'Users',
  'Star',
] as const;
export type CategoryIcon = (typeof categoryIcons)[number];
export type Category = {
  id: string;
  name: string;
  tint: Tint;
  order: number;
  archived?: boolean;
  icon?: CategoryIcon;
};
// A life chapter such as a semester or a job. Closing one archives the goals and habits that
// were not carried forward; their history stays in place for review.
export type Chapter = { id: string; name: string; start: string; end?: string; closed?: boolean };
export type RoadmapLevel = 'year' | 'quarter' | 'month' | 'week';
// children: roll up from sub-plans (or checklist items for weeks); measure: a number you update;
// goal: the measured progress of a linked SPARK goal.
export type PlanBasis = 'children' | 'measure' | 'goal';
export type RoadmapPlan = {
  id: string;
  level: RoadmapLevel;
  period: string; // '2027' | '2027-Q1' | '2027-01' | '2027-W01'
  parent: string;
  category: string;
  title: string;
  outcome: string;
  notes: string;
  basis: PlanBasis;
  measure?: { unit: string; target: number; value: number };
  goal: string;
  status: 'active' | 'done' | 'dropped';
  order: number;
};
export type PlanStep = {
  id: string;
  plan: string;
  text: string;
  done: boolean;
  day?: string;
  minutes?: number;
  order: number;
};
export type Workspace = {
  version: 4;
  goals: Goal[];
  tasks: Task[];
  habits: Habit[];
  log: HabitLog;
  sessions: Session[];
  active: Timer | null;
  busy: Record<string, Plan>;
  reflections: Record<string, string>;
  shared?: Record<string, string>;
  wake: number;
  bed: number;
  weekly: number;
  dark: boolean;
  categories: Category[];
  plans: RoadmapPlan[];
  steps: PlanStep[];
  chapters: Chapter[];
};
// Goals and habits left in a closed chapter are archived: kept for history, out of daily use.
export const isCurrent = (s: Pick<Workspace, 'chapters'>, item: { chapter?: string }) =>
  !item.chapter || !s.chapters.some((c) => c.id === item.chapter && c.closed);
export const currentGoals = (s: Pick<Workspace, 'chapters' | 'goals'>) =>
  s.goals.filter((g) => isCurrent(s, g));
export const currentHabits = (s: Pick<Workspace, 'chapters' | 'habits'>) =>
  s.habits.filter((h) => isCurrent(s, h));
// Fixed ids so two devices upgrading separately create identical rows instead of duplicates.
export const startingCategories = (): Category[] => [
  { id: 'engineering', name: 'Engineering', tint: 'Iris', order: 0, icon: 'Code' },
  { id: 'academics', name: 'Academics (BCA)', tint: 'Gold', order: 1, icon: 'Cap' },
  { id: 'health', name: 'Health', tint: 'Mint', order: 2, icon: 'Heart' },
];
// Icons the starting categories gain when older data upgrades (only where none is set).
export const startingIcons: Record<string, CategoryIcon> = {
  engineering: 'Code',
  academics: 'Cap',
  health: 'Heart',
};
export const key = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
const pad = (value: number) => String(value).padStart(2, '0');
export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export const localDate = (day: string) => new Date(`${day}T12:00:00`);
export function validDate(day: string) {
  return /^\d{4}-\d\d-\d\d$/.test(day) && dateKey(localDate(day)) === day;
}
export function shift(day: string, delta: number) {
  const date = localDate(day);
  date.setDate(date.getDate() + delta);
  return dateKey(date);
}
export const prettyDay = (
  day: string,
  opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' },
) => localDate(day).toLocaleDateString('en-US', opts);
export const shortDay = (day: string) => prettyDay(day, { month: 'short', day: 'numeric' });
export const week = (day: string) => Array.from({ length: 7 }, (_, i) => shift(day, i - 6));
// ISO weeks run Monday to Sunday; week 1 is the week holding the year's first Thursday.
export function isoWeek(day: string) {
  const date = localDate(day);
  const thursday = shift(day, 3 - ((date.getDay() + 6) % 7));
  const year = Number(thursday.slice(0, 4));
  const first = localDate(`${year}-01-04`);
  const firstThursday = shift(`${year}-01-04`, 3 - ((first.getDay() + 6) % 7));
  const days = Math.round((localDate(thursday).getTime() - localDate(firstThursday).getTime()) / 86_400_000);
  return { year, week: days / 7 + 1 };
}
export function isoWeekStart(year: number, number: number) {
  const fourth = `${year}-01-04`;
  const monday = shift(fourth, -((localDate(fourth).getDay() + 6) % 7));
  return shift(monday, (number - 1) * 7);
}
export const weeksInYear = (year: number) => isoWeek(`${year}-12-28`).week;
export const hourMinute = (n: number) => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
export const clock = (n: number) =>
  `${Math.floor(n / 60) % 12 || 12}:${pad(n % 60)} ${n < 720 ? 'AM' : 'PM'}`;
export const parseTime = (s: string) =>
  /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(s) ? Number(s.split(':')[0]) * 60 + Number(s.slice(-2)) : -1;
// Habits measured in minutes with an hour-scale target (sleep, study) read better in hours.
export const inHours = (unit: string, target: number) => unit === 'min' && target >= 120;
export const habitValue = (amount: number, unit: string, target: number) =>
  inHours(unit, target) ? String(Math.round((amount / 60) * 10) / 10) : String(amount);
export const habitUnit = (unit: string, target: number) => (inHours(unit, target) ? 'h' : unit);
export const duration = (minutes: number) =>
  minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`;
export const elapsed = (timer: Timer, now: number) =>
  timer.banked + (timer.start == null ? 0 : Math.max(0, now - timer.start));
export function mmss(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}
export function focusTime(ms: number) {
  return ms > 0 && ms < 60_000
    ? `${Math.max(1, Math.floor(ms / 1000))} sec`
    : ms >= 60_000 && ms < 3_600_000 && Math.floor(ms / 1000) % 60
      ? `${Math.floor(ms / 60_000)}m ${Math.floor(ms / 1000) % 60}s`
      : duration(Math.floor(ms / 60_000));
}
export function modeFor(
  s: Workspace,
  date: string,
  today: string,
  now: Date,
  pinned: Mode,
): Exclude<Mode, 'Auto'> {
  if (s.active) return 'Focus';
  if (pinned !== 'Auto') return pinned;
  if (date > today) return 'Morning';
  if (date < today) return 'Evening';
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (minutes < s.wake + 120 && minutes < s.bed - 90) return 'Morning';
  if (minutes >= s.bed - 90) return now.getDay() === s.weekly ? 'Weekly' : 'Evening';
  return 'Focus';
}
export function upsert<T extends { id: string }>(items: T[], item: T) {
  return items.some((x) => x.id === item.id)
    ? items.map((x) => (x.id === item.id ? item : x))
    : [...items, item];
}
export function agenda(s: Workspace, day: string) {
  return s.tasks.filter((t) => t.day === day).sort((a, b) => a.time - b.time);
}

// A calendar item is the activity itself, never an independent copy of the plan.
export type Slot = Pick<Task, 'day' | 'time' | 'minutes'>;
export type Frequency = 'Once' | 'Daily' | 'Weekdays' | 'Weekly';
export const locked = (s: Workspace, t: Task) => t.done || t.fixed || s.active?.task.id === t.id;
export function overlapping(list: Task[], slot: Slot, skipId?: string) {
  return list.find(
    (t) =>
      t.id !== skipId &&
      t.day === slot.day &&
      t.time < slot.time + slot.minutes &&
      slot.time < t.time + t.minutes,
  );
}
export function slotError(list: Task[], slot: Slot, skipId?: string) {
  if (
    !validDate(slot.day) ||
    !Number.isInteger(slot.time) ||
    !Number.isInteger(slot.minutes) ||
    slot.time < 0 ||
    slot.minutes < 1 ||
    slot.time + slot.minutes > 1440
  )
    return 'Choose a time that fits within one day.';
  const other = overlapping(list, slot, skipId);
  return other ? `${shortDay(slot.day)} · overlaps ${other.title} at ${clock(other.time)}.` : '';
}
export function occurrences(first: Task, frequency: Frequency, count: number): Task[] {
  const items = [first];
  if (frequency === 'Once' || !validDate(first.day)) return items;
  while (items.length < Math.min(52, count)) {
    let next = shift(items[items.length - 1].day, frequency === 'Weekly' ? 7 : 1);
    while (frequency === 'Weekdays' && [0, 6].includes(localDate(next).getDay())) next = shift(next, 1);
    items.push({ ...first, id: key(), day: next, done: false });
  }
  return items;
}
export function calendarMove(
  item: Task,
  targetDay: string,
  deltaMinutes: number,
  resize: boolean,
): Task {
  const snap = (minutes: number) => Math.round(minutes / 15) * 15;
  if (resize) {
    const end = Math.min(1440, Math.max(item.time + 15, snap(item.time + item.minutes + deltaMinutes)));
    return { ...item, minutes: end - item.time };
  }
  const time = Math.abs(deltaMinutes) < 7.5 ? item.time : snap(item.time + deltaMinutes);
  return { ...item, day: targetDay, time: Math.min(1440 - item.minutes, Math.max(0, time)) };
}

// Suggestions use only the goal fields and schedule. They do not read journal text,
// create completion records, or move a previously accepted commitment.
export function draftSlots(s: Workspace, days: string[], today: string, nowMinutes: number): Task[] {
  const eligible = currentGoals(s)
    .filter((g) => progress(s, g, today) < g.target)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!eligible.length) return [];
  const proposed: Task[] = [];
  const load = new Map<string, number>();
  const available = days.filter((d) => d >= today && !s.busy[d]);
  for (const [index, day] of available.entries()) {
    const leftForHabits = currentHabits(s).reduce((n, h) => {
      if (h.minimum <= 0) return n;
      const done = markFor(s, h, day).amount;
      return n + Math.ceil((h.minutes * Math.max(0, h.minimum - done)) / h.minimum);
    }, 0);
    const start = Math.ceil(Math.max(s.wake, day === today ? nowMinutes + 10 : 0) / 15) * 15;
    const end = s.bed - leftForHabits - 30;
    const already = agenda(s, day);
    let free =
      end -
      start -
      already.reduce(
        (m, t) => m + Math.max(0, Math.min(end, t.time + t.minutes) - Math.max(start, t.time)),
        0,
      );
    if (free < 45) continue;
    const options = eligible.filter(
      (g) => g.date >= day && (!g.started || g.started <= day) && !already.some((t) => t.goal === g.id),
    );
    options.sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0));
    for (const [slot, g] of options.slice(0, 2).entries()) {
      const previous = load.get(g.id) ?? 0;
      if (previous >= 4) continue;
      const minutes = slot === 0 ? 60 : 45;
      if (free < minutes + 15) continue;
      const ideal =
        s.wake + (slot === 0 ? [60, 0, 90, 30, 75][index % 5] : [165, 195, 240, 150, 225][index % 5]);
      const candidates: number[] = [];
      for (let at = start; at + minutes <= end; at += 15) candidates.push(at);
      candidates.sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal));
      const time = candidates.find(
        (at) =>
          ![...already, ...proposed].some(
            (t) => t.day === day && at < t.time + t.minutes + 15 && t.time < at + minutes + 15,
          ),
      );
      if (time === undefined) continue;
      const source = s.tasks.find((t) => t.goal === g.id && !t.done);
      const title = previous % 2 === 0 ? g.milestone || g.name : g.name;
      proposed.push({
        id: key(),
        goal: g.id,
        title,
        day,
        time,
        minutes,
        done: false,
        fixed: false,
        step: g.milestone || source?.step || g.name,
        question: '',
        tint: source?.tint,
      });
      load.set(g.id, previous + 1);
      free -= minutes + 15;
    }
  }
  return proposed;
}
export function nextTask(s: Workspace, day: string) {
  const list = agenda(s, day).filter((t) => !t.done);
  const lead = s.busy[day]?.lead;
  return list.find((t) => t.id === lead) ?? list.find((t) => t.goal) ?? list[0];
}
export function progress(s: Workspace, g: Goal, day: string) {
  return g.metric === 'Actions'
    ? s.tasks.filter((t) => t.goal === g.id && t.done && t.day <= day).length
    : s.sessions.filter(
        (r) => r.goal === g.id && r.result === 'Independent' && r.checkedOn && r.checkedOn <= day,
      ).length;
}
export function pending(s: Workspace, day: string) {
  return s.sessions
    .filter((r) => r.question && r.due <= day && !r.result)
    .sort((a, b) => b.due.localeCompare(a.due));
}
export function markFor(s: Workspace, h: Habit, day: string) {
  const saved = s.log[day]?.[h.id];
  const usual = saved?.usual ?? h.target;
  const minimum = s.busy[day]?.minimums[h.id] ?? 0;
  const amount = saved?.amount ?? 0;
  const target = minimum > 0 ? minimum : usual;
  return {
    amount,
    usual,
    minimum,
    target,
    unit: saved?.unit ?? h.unit,
    met: amount >= target,
    full: amount >= usual,
    logged: !!saved,
  };
}
export function logHabit(s: Workspace, h: Habit, day: string, value: number | null): Workspace {
  const items = { ...s.log[day] };
  if (value == null) delete items[h.id];
  else {
    // A value you log yourself is no longer an imported one.
    const { src: _imported, ...kept } = items[h.id] ?? {
      usual: h.target,
      minimum: h.minimum,
      unit: h.unit,
    };
    items[h.id] = { ...kept, amount: value };
  }
  return { ...s, log: { ...s.log, [day]: items } };
}
export function complete(
  s: Workspace,
  id: string,
  now: number,
  done: boolean,
  question: string,
  focus?: Breakdown,
): Workspace {
  const timer = s.active;
  if (!timer || timer.id !== id || s.sessions.some((r) => r.id === id)) return s;
  const t = timer.task;
  const run: Session = {
    id,
    task: t.id,
    title: t.title,
    goal: t.goal,
    date: t.day,
    ms: elapsed(timer, now),
    focus,
    method: timer.method,
    question: question.trim(),
    due: shift(t.day, 1),
    interruptions: timer.interruptions,
    ...(t.item ? { item: t.item } : {}),
  };
  return {
    ...s,
    sessions: [...s.sessions, run],
    active: null,
    tasks: s.tasks.map((task) => (task.id === t.id ? { ...task, done } : task)),
  };
}
// Record a session timed elsewhere (for example in StudyOS) without running SPARK's timer.
export function logSession(
  s: Workspace,
  input: {
    day: string;
    task?: Task;
    title: string;
    goal: string;
    minutes: number;
    distracted?: number;
    idle?: number;
    method: Method;
    question: string;
    done: boolean;
    item?: string; // the roadmap item this session worked on
  },
): Workspace {
  const id = key();
  const rated = input.distracted !== undefined || input.idle !== undefined;
  const run: Session = {
    id,
    task: input.task?.id ?? `log-${id}`,
    title: input.task?.title ?? input.title.trim(),
    goal: input.task?.goal ?? input.goal,
    date: input.day,
    ms: input.minutes * 60000,
    ...(rated
      ? {
          focus: {
            distracted: (input.distracted ?? 0) * 60000,
            idle: (input.idle ?? 0) * 60000,
            feedback: 'adjusted' as const,
          },
        }
      : {}),
    method: input.method,
    question: input.method === 'Other' ? '' : input.question.trim(),
    due: shift(input.day, 1),
    interruptions: 0,
    ...(input.item ?? input.task?.item ? { item: input.item ?? input.task?.item } : {}),
  };
  return {
    ...s,
    sessions: [...s.sessions, run],
    tasks:
      input.done && input.task
        ? s.tasks.map((t) => (t.id === input.task!.id ? { ...t, done: true } : t))
        : s.tasks,
  };
}
export function score(s: Workspace, id: string, day: string, result: Result): Workspace {
  return {
    ...s,
    sessions: s.sessions.map((r) =>
      r.id === id && day >= r.due && r.question ? { ...r, result, checkedOn: day } : r,
    ),
  };
}
export function compareMethods(s: Workspace, end: string, method: Method) {
  const checks = s.sessions.filter(
    (r) => r.method === method && r.question && r.due >= shift(end, -6) && r.due <= end,
  );
  const usable = checks.filter(
    (r) => r.checkedOn === r.due && (r.result === 'Independent' || r.result === 'Needed help'),
  );
  return {
    valid: usable.length,
    independent: usable.filter((r) => r.result === 'Independent').length,
    other: checks.length - usable.length,
  };
}

// Free minutes already exclude locked commitments, rest and breaks. Shortening a block
// leaves its start unchanged. Defer the entire block if it would not fit meaningfully.
export function busyProposal(
  s: Workspace,
  day: string,
  budget: number,
  lead: string,
  postpone: string[] = [],
) {
  const original = agenda(s, day);
  const minimums: Record<string, number> = {};
  let reserved = 0;
  for (const h of currentHabits(s)) {
    if (h.minimum <= 0) continue;
    const record = s.log[day]?.[h.id];
    const amount = record?.unit === h.unit ? record.amount : 0;
    minimums[h.id] = h.minimum;
    reserved += Math.ceil((h.minutes * Math.max(0, h.minimum - amount)) / h.minimum);
  }
  const flexible = original.filter((t) => !t.done && !t.fixed && t.id !== s.active?.task.id);
  const order = flexible.slice().sort((a, b) => Number(b.id === lead) - Number(a.id === lead));
  let left = budget - reserved;
  const proposed: Task[] = [];
  const occupied = original.filter((t) => !flexible.includes(t));
  if (s.active?.task && !occupied.some((t) => t.id === s.active?.task.id) && s.active.task.day === day)
    occupied.push(s.active.task);
  const later = agenda(s, shift(day, 1));
  let conflict = '';
  for (const task of order) {
    const next = occupied
      .filter((t) => t.time >= task.time)
      .reduce((v, t) => Math.min(v, t.time), 1440);
    const blocked = occupied.some((t) => t.time <= task.time && t.time + t.minutes > task.time);
    const available = Math.min(left, task.minutes, next - task.time);
    if (!postpone.includes(task.id) && !blocked && available >= Math.min(5, task.minutes)) {
      const revised = { ...task, minutes: available };
      proposed.push(revised);
      occupied.push(revised);
      left -= available;
    } else {
      let when = Math.max(task.time, s.wake);
      for (const entry of later.slice().sort((a, b) => a.time - b.time)) {
        if (when < entry.time + entry.minutes && when + task.minutes > entry.time)
          when = entry.time + entry.minutes;
      }
      if (when + task.minutes > s.bed) {
        when = s.wake;
        for (const entry of later.slice().sort((a, b) => a.time - b.time)) {
          if (when < entry.time + entry.minutes && when + task.minutes > entry.time)
            when = entry.time + entry.minutes;
        }
      }
      if (when + task.minutes > s.bed)
        conflict = 'Tomorrow has no suitable slot. Reschedule a task first.';
      const moved = { ...task, day: shift(day, 1), time: when };
      later.push(moved);
      proposed.push(moved);
    }
  }
  if (left < 0 || budget < 1 || budget > 1440 || !Number.isInteger(budget))
    conflict = 'Enter enough free minutes for your protected minimums.';
  const plan: Plan = { budget, lead, minimums, original, proposed };
  return { plan, reserved, left, conflict };
}
export function acceptBusy(
  s: Workspace,
  day: string,
  proposal: ReturnType<typeof busyProposal>,
): Workspace {
  if (proposal.conflict) return s;
  const { plan } = proposal;
  const original = s.busy[day]?.original ?? plan.original;
  return {
    ...s,
    busy: { ...s.busy, [day]: { ...plan, original } },
    tasks: s.tasks.map((t) => plan.proposed.find((u) => u.id === t.id) ?? t),
  };
}

// Entirely fictional, anchored to the first opening on this device. No source data is read.
export function sample(day: string): Workspace {
  const goals: Goal[] = [
    {
      id: 'python',
      name: 'Master Python fundamentals',
      started: shift(day, -12),
      area: 'Academics',
      positive: 'I solve problems independently and explain my reasoning.',
      why: 'I want to feel confident in my next lab.',
      milestone: 'Solve three loop exercises unaided',
      target: 8,
      metric: 'Checks',
      date: shift(day, 28),
      chapter: 'chapter-sample',
    },
    {
      id: 'design',
      name: 'Build a portfolio site',
      started: shift(day, -8),
      area: 'Engineering',
      positive: 'I ship small, useful features.',
      why: 'Show what I can build from scratch.',
      milestone: 'Finish a responsive project page',
      target: 6,
      metric: 'Actions',
      date: shift(day, 42),
    },
  ];
  const habits: Habit[] = [
    {
      id: 'walk',
      name: 'Daily walk',
      icon: 'Walk',
      unit: 'min',
      target: 30,
      minimum: 10,
      minutes: 10,
      category: 'health',
    },
    { id: 'read', name: 'Reading', icon: 'Read', unit: 'pages', target: 20, minimum: 0, minutes: 0 },
    {
      id: 'breath',
      name: 'Mindful pause',
      icon: 'Breathe',
      unit: 'min',
      target: 5,
      minimum: 3,
      minutes: 3,
    },
  ];
  const tasks: Task[] = [
    {
      id: 'notes',
      title: 'Review lecture notes',
      step: 'Summarise one concept from memory.',
      question: '',
      goal: 'python',
      day,
      time: 510,
      minutes: 25,
      done: true,
      fixed: false,
    },
    {
      id: 'book',
      title: 'Return library books',
      step: '',
      question: '',
      goal: '',
      day,
      time: 555,
      minutes: 15,
      done: true,
      fixed: true,
    },
    {
      id: 'lab',
      title: 'Python lab practice',
      step: 'Write a loop that counts scores above a cutoff.',
      question:
        'Given a list of product quantities, count those below the reorder level. What happens at exactly the threshold?',
      goal: 'python',
      day,
      time: 600,
      minutes: 25,
      done: false,
      fixed: false,
    },
    {
      id: 'bio',
      title: 'Build a portfolio card',
      step: 'Sketch the title, image and link.',
      question: '',
      goal: 'design',
      day,
      time: 870,
      minutes: 45,
      done: false,
      fixed: false,
    },
    {
      id: 'food',
      title: 'Pick up groceries',
      step: '',
      question: '',
      goal: '',
      day,
      time: 1080,
      minutes: 25,
      done: false,
      fixed: true,
    },
  ];
  const sessions: Session[] = [
    {
      id: 's0',
      task: 'notes',
      title: tasks[0].title,
      goal: 'python',
      ms: 25 * 60000,
      focus: { distracted: 60000, idle: 30000 },
      date: day,
      method: 'Other',
      question: '',
      due: shift(day, 1),
      interruptions: 0,
    },
  ];
  const log: HabitLog = {};
  for (let i = 1; i <= 7; i++) {
    const date = shift(day, -i);
    const due = shift(date, 1);
    sessions.push({
      id: `s${i}`,
      task: `p${i}`,
      title: i === 1 ? 'Python · Lists' : 'Python practice',
      goal: 'python',
      ms: [0, 45, 30, 55, 35, 0, 25, 35][i] * 60000,
      focus: i === 5 ? undefined : { distracted: 60000 * (i % 4), idle: 30000 },
      date,
      method: i % 2 ? 'Problem first' : 'Explanation first',
      question:
        i === 1
          ? 'From a list of names, return the first and last name. How would your solution handle an empty list?'
          : 'Try a new list exercise without notes.',
      due,
      interruptions: 0,
      ...(i === 1
        ? {}
        : {
            checkedOn: due,
            result: i === 5 ? 'Not measured' : i === 3 || i === 6 ? 'Needed help' : 'Independent',
          }),
    });
    log[date] = Object.fromEntries(
      habits.map((h, j) => [
        h.id,
        { amount: (i + j) % 4 === 0 ? 0 : h.target, usual: h.target, minimum: h.minimum, unit: h.unit },
      ]),
    );
  }
  log[day] = {
    walk: { amount: 18, usual: 30, minimum: 10, unit: 'min' },
    read: { amount: 8, usual: 20, minimum: 0, unit: 'pages' },
    breath: { amount: 5, usual: 5, minimum: 3, unit: 'min' },
  };
  return {
    version: 4,
    goals,
    tasks,
    habits,
    log,
    sessions,
    active: null,
    busy: {},
    reflections: {},
    wake: 480,
    bed: 1380,
    weekly: 0,
    dark: false,
    categories: startingCategories(),
    ...sampleRoadmap(day),
    chapters: [{ id: 'chapter-sample', name: 'Semester 4', start: shift(day, -40) }],
  };
}

// A small engineering cascade around the given day, nested by the Thursday rule.
function sampleRoadmap(day: string): Pick<Workspace, 'plans' | 'steps'> {
  const { year, week: number } = isoWeek(day);
  const thursday = shift(isoWeekStart(year, number), 3);
  const month = Number(thursday.slice(5, 7));
  const quarter = Math.ceil(month / 3);
  const weekKey = (n: number) => `${year}-W${pad(n)}`;
  const plan = (
    fields: Pick<RoadmapPlan, 'id' | 'level' | 'period' | 'parent' | 'category' | 'title'> &
      Partial<RoadmapPlan>,
  ): RoadmapPlan => ({
    outcome: '',
    notes: '',
    basis: 'children',
    goal: '',
    status: 'active',
    order: 0,
    ...fields,
  });
  const plans: RoadmapPlan[] = [
    plan({
      id: 'road-year',
      level: 'year',
      period: `${year}`,
      parent: '',
      category: 'engineering',
      title: 'Become an elite-level engineer',
      outcome: 'Ship production-grade backend and AI projects and clear technical interviews.',
    }),
    plan({
      id: 'road-quarter',
      level: 'quarter',
      period: `${year}-Q${quarter}`,
      parent: 'road-year',
      category: 'engineering',
      title: 'Backend + AI foundations',
    }),
    plan({
      id: 'road-month',
      level: 'month',
      period: `${year}-${pad(month)}`,
      parent: 'road-quarter',
      category: 'engineering',
      title: 'Strong at backend',
      outcome: 'Build and deploy a REST API with authentication and Postgres.',
    }),
    plan({
      id: 'road-week',
      level: 'week',
      period: weekKey(number),
      parent: 'road-month',
      category: 'engineering',
      title: 'REST APIs with Express',
    }),
    plan({
      id: 'road-study',
      level: 'year',
      period: `${year}`,
      parent: '',
      category: 'academics',
      title: '9+ SGPA this year',
      outcome: 'Every subject revised twice before the exams.',
    }),
    plan({
      id: 'road-fit',
      level: 'week',
      period: weekKey(number),
      parent: '',
      category: 'health',
      title: 'Walk 30 minutes, four times',
    }),
  ];
  const steps: PlanStep[] = [];
  const monday = isoWeekStart(year, number);
  const add = (plan: string, items: string[], done: number, days: Array<number | null> = []) =>
    items.forEach((text, order) =>
      steps.push({
        id: `${plan}-${order + 1}`,
        plan,
        text,
        done: order < done,
        order,
        ...(days[order] != null ? { day: shift(monday, days[order]!) } : {}),
      }),
    );
  add(
    'road-week',
    ['CRUD API with Express', 'Postgres with Prisma', 'JWT sign-in', 'Deploy to Vercel', 'API tests'],
    2,
    [0, 1, 2, 3, null],
  );
  add('road-fit', ['Monday walk', 'Wednesday walk', 'Friday walk', 'Sunday long walk'], 2, [0, 2, 4, 6]);
  // Last week, when it belongs to the same month, is finished.
  const previous = number - 1;
  if (previous >= 1 && shift(isoWeekStart(year, previous), 3).slice(5, 7) === pad(month)) {
    plans.push(
      plan({
        id: 'road-week-before',
        level: 'week',
        period: weekKey(previous),
        parent: 'road-month',
        category: 'engineering',
        title: 'Node + Express basics',
        order: 1,
      }),
    );
    add('road-week-before', ['Node modules and npm', 'Express routing', 'Middleware'], 3);
  }
  return { plans, steps };
}
