// SPARK recommendation engine: deterministic, explainable and private.
// It uses structured records only. Reflections are never read.
import {
  agenda,
  clock,
  currentGoals,
  currentHabits,
  draftSlots,
  duration,
  localDate,
  markFor,
  pending,
  progress,
  shift,
  shortDay,
  type Habit,
  type Method,
  type RoadmapLevel,
  type Task,
  type Workspace,
} from './model.ts';
import { betterSlot, focusStats, goalPace, netFocus } from './insights.ts';
import {
  childPeriods,
  childPlans,
  contains,
  paceOf,
  periodLabel,
  periodOfDay,
  periodRange,
  progressOf,
  shiftWeek,
  stepsOf,
  weekItems,
} from './roadmap.ts';

export type Evidence = 'Observation' | 'Pattern' | 'Experiment';
export type Action =
  | { kind: 'check'; id: string }
  | {
      kind: 'task';
      id?: string;
      goal?: string;
      title?: string;
      day?: string;
      time?: number;
      minutes?: number;
    }
  | { kind: 'mark'; id: string; day: string }
  | { kind: 'habit'; id?: string }
  | { kind: 'goal'; id?: string }
  | { kind: 'busy' }
  | { kind: 'log' }
  | { kind: 'tab'; tab: 'Plan' | 'Review' | 'Track' | 'Goals' }
  | { kind: 'item'; id: string }
  | { kind: 'review'; period: string }
  | {
      kind: 'roadmap';
      id?: string;
      view?: 'Week' | 'Month' | 'Quarter';
      period?: string;
      level?: RoadmapLevel;
      category?: string;
    };
export type Kind =
  | 'start'
  | 'check'
  | 'streak'
  | 'habit'
  | 'slip'
  | 'pace'
  | 'plan'
  | 'overdue'
  | 'load'
  | 'slot'
  | 'focus'
  | 'method'
  | 'boost'
  | 'week'
  | 'next'
  | 'stage'
  | 'quiet';
export type Recommendation = {
  id: string;
  kind: Kind;
  title: string;
  reason: string;
  evidence: Evidence;
  score: number;
  label: string;
  action: Action;
};

export function habitStreak(s: Workspace, h: Habit, end: string) {
  let count = 0;
  for (let day = end; count < 400; day = shift(day, -1)) {
    const mark = markFor(s, h, day);
    if (!mark.logged || !mark.met) break;
    count++;
  }
  return count;
}
function metDays(s: Workspace, h: Habit, from: string, days: number) {
  let met = 0;
  let logged = 0;
  for (let i = 0; i < days; i++) {
    const mark = markFor(s, h, shift(from, i));
    if (mark.logged) logged++;
    if (mark.logged && mark.met) met++;
  }
  return { met, logged };
}
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const unitFor = (metric: 'Checks' | 'Actions', n: number) =>
  metric === 'Checks' ? plural(n, 'independent check') : plural(n, 'action');

function methodWindow(s: Workspace, end: string, method: Method) {
  const start = shift(end, -27);
  const valid = s.sessions.filter(
    (r) =>
      r.method === method &&
      r.question &&
      r.due >= start &&
      r.due <= end &&
      r.checkedOn === r.due &&
      (r.result === 'Independent' || r.result === 'Needed help'),
  );
  return { valid: valid.length, wins: valid.filter((r) => r.result === 'Independent').length };
}

/**
 * Score bands: 90+ urgent today · 70–89 protect commitments · 50–69 adjust plans ·
 * below 50 patterns and experiments. A recommendation never changes data by itself.
 */
export function recommend(
  s: Workspace,
  day: string,
  today: string,
  nowMinute: number,
): Recommendation[] {
  const list: Recommendation[] = [];
  const add = (item: Recommendation) => list.push(item);
  const live = day === today;
  const clockNow = live ? nowMinute : s.wake;

  if (!currentGoals(s).length)
    add({
      id: 'start:goal',
      kind: 'start',
      title: 'Set your first SPARK goal',
      reason: 'Recommendations become specific once SPARK knows what you are working toward.',
      evidence: 'Observation',
      score: 99,
      label: 'Create goal',
      action: { kind: 'goal' },
    });
  if (!currentHabits(s).length)
    add({
      id: 'start:habit',
      kind: 'start',
      title: 'Add one daily habit',
      reason: 'A small daily habit gives SPARK steady data to find what helps you.',
      evidence: 'Observation',
      score: 66,
      label: 'Add habit',
      action: { kind: 'habit' },
    });

  const checks = pending(s, day);
  if (checks.length) {
    const first = checks[0];
    const late = first.due < day;
    add({
      id: `check:${first.id}`,
      kind: 'check',
      title: `Test recall · ${first.title}`,
      reason: `${checks.length > 1 ? `${checks.length} checks are waiting. ` : ''}Try a fresh question without notes before revising.${late ? ' Late checks are saved but kept out of the method comparison.' : ''}`,
      evidence: 'Observation',
      score: late ? 84 : 96,
      label: 'Take check',
      action: { kind: 'check', id: first.id },
    });
  }

  for (const h of currentHabits(s)) {
    const mark = markFor(s, h, day);
    const streak = habitStreak(s, h, shift(day, -1));
    if (!mark.met && day <= today) {
      const left = Math.max(0, mark.target - mark.amount);
      const lateEvening = live && s.bed - clockNow <= 180 && s.bed > clockNow;
      if (streak >= 3)
        add({
          id: `streak:${h.id}:${day}`,
          kind: 'streak',
          title: `Keep your ${streak}-day ${h.name} streak`,
          reason: `${left} ${mark.unit} to go${mark.minimum ? ` — today counts at the busy-day minimum of ${mark.minimum} ${mark.unit}` : ''}.`,
          evidence: 'Observation',
          score: 82 + Math.min(streak, 14) / 2,
          label: 'Log',
          action: { kind: 'mark', id: h.id, day },
        });
      else if (lateEvening || day < today)
        add({
          id: `habit:${h.id}:${day}`,
          kind: 'habit',
          title: `Fit in ${h.name} before bed`,
          reason: `${mark.logged ? mark.amount : 0}/${mark.target} ${mark.unit} so far.${h.minimum ? ` Even ${h.minimum} ${mark.unit} keeps the habit alive.` : ' A smaller version still counts as practice.'}`,
          evidence: 'Observation',
          score: 72,
          label: 'Log',
          action: { kind: 'mark', id: h.id, day },
        });
      else
        add({
          id: `habit:${h.id}:${day}`,
          kind: 'habit',
          title: `Log ${h.name}`,
          reason: `${mark.logged ? mark.amount : 0}/${mark.target} ${mark.unit} today.`,
          evidence: 'Observation',
          score: 34,
          label: 'Log',
          action: { kind: 'mark', id: h.id, day },
        });
    }
    const recent = metDays(s, h, shift(day, -7), 7);
    const before = metDays(s, h, shift(day, -14), 7);
    if (before.logged >= 4 && before.met - recent.met >= 3 && recent.met <= 4)
      add({
        id: `slip:${h.id}`,
        kind: 'slip',
        title: `${h.name} slipped this week`,
        reason: `Met on ${recent.met}/7 days, down from ${before.met}/7 the week before. ${h.minimum ? 'Use the busy-day minimum on hard days.' : 'Set a small busy-day minimum so hard days still count.'}`,
        evidence: 'Observation',
        score: 61,
        label: h.minimum ? 'Log today' : 'Set minimum',
        action: h.minimum ? { kind: 'mark', id: h.id, day } : { kind: 'habit', id: h.id },
      });
  }

  const week = Array.from({ length: 8 }, (_, i) => shift(day < today ? today : day, i));
  const drafted: Task[] = [];
  for (const g of currentGoals(s)) {
    const done = progress(s, g, day) >= g.target;
    if (done || g.date < day || (g.started && g.started > day)) continue;
    const pace = goalPace(s, g, day);
    const upcoming = s.tasks
      .filter(
        (t) =>
          t.goal === g.id &&
          !t.done &&
          (t.day > today || (t.day === today && t.time + t.minutes > (live ? nowMinute : 0))) &&
          t.day <= shift(day, 7),
      )
      .sort((a, b) => a.day.localeCompare(b.day) || a.time - b.time)[0];
    const draft = upcoming
      ? undefined
      : draftSlots(
          { ...s, goals: [g], tasks: [...s.tasks, ...drafted] },
          week,
          today,
          live ? nowMinute : 0,
        )[0];
    if (draft) drafted.push(draft);
    const plan: Action = upcoming
      ? { kind: 'task', id: upcoming.id }
      : draft
        ? {
            kind: 'task',
            goal: g.id,
            title: draft.title,
            day: draft.day,
            time: draft.time,
            minutes: draft.minutes,
          }
        : { kind: 'task', goal: g.id, title: g.milestone, day, minutes: 25 };
    const where = upcoming
      ? `Next block: ${shortDay(upcoming.day)} at ${clock(upcoming.time)}.`
      : draft
        ? `Nothing is planned this week — ${shortDay(draft.day)} at ${clock(draft.time)} is open.`
        : 'Nothing is planned and no full slot is open this week; try a 25-minute block.';
    if (pace.status === 'Off track' || pace.status === 'Adjust') {
      const expected = Math.floor((g.target * pace.index) / Math.max(1, pace.total));
      add({
        id: `pace:${g.id}`,
        kind: 'pace',
        title: `${g.name} · ${pace.status.toLowerCase()}`,
        reason: `${pace.count}/${g.target} ${g.metric === 'Checks' ? 'independent checks' : 'actions'}; an even pace would be ${expected} by now. ${where}`,
        evidence: 'Observation',
        score: (pace.status === 'Off track' ? 78 : 63) + (pace.daysLeft <= 7 ? 6 : 0),
        label: upcoming ? 'Review block' : 'Plan block',
        action: plan,
      });
    } else if (!upcoming)
      add({
        id: `plan:${g.id}`,
        kind: 'plan',
        title: `Plan the next ${g.name} block`,
        reason: `No block is scheduled in the next 7 days. ${unitFor(g.metric, Math.max(0, g.target - pace.count))} to go. ${where}`,
        evidence: 'Observation',
        score: 52,
        label: 'Plan block',
        action: plan,
      });
  }

  // Roadmap: week plans this week that have fallen behind an even pace through the week.
  if (live) {
    const week = periodOfDay('week', today);
    const value = progressOf(s, today);
    const end = localDate(periodRange(week).end).getTime();
    const daysLeft = Math.round((end - localDate(today).getTime()) / 86_400_000) + 1;
    for (const plan of s.plans) {
      if (plan.level !== 'week' || plan.period !== week || plan.status !== 'active') continue;
      const category = s.categories.find((c) => c.id === plan.category)?.name ?? 'Roadmap';
      const items = stepsOf(s, plan.id);
      const progress = value(plan);
      const pace = paceOf(plan, progress, today);
      if (plan.basis === 'children' && !items.length) {
        if (pace.elapsed > 0)
          add({
            id: `week:${plan.id}:empty`,
            kind: 'week',
            title: `Add items to ${plan.title}`,
            reason: `${category} · this week's plan has no checklist yet, so its progress cannot move. List three to five concrete steps and give each a day.`,
            evidence: 'Observation',
            score: 57,
            label: 'Add items',
            action: { kind: 'roadmap', id: plan.id },
          });
        continue;
      }
      if (pace.state !== 'behind') continue;
      const gap = Math.round((pace.elapsed - progress) * 100);
      const urgency = daysLeft <= 2 ? 8 : 0;
      const left = daysLeft === 1 ? 'today is the last day' : `${plural(daysLeft, 'day')} left`;
      if (plan.basis !== 'children') {
        add({
          id: `week:${plan.id}`,
          kind: 'week',
          title: `Catch up on ${plan.title}`,
          reason: `${category} · ${Math.round(progress * 100)}% done and ${left} in ${periodLabel(week)}; an even pace would be ${Math.round(pace.elapsed * 100)}% by now.`,
          evidence: 'Observation',
          score: Math.min(84, 58 + Math.round(gap / 3) + urgency),
          label: 'Open plan',
          action: { kind: 'roadmap', id: plan.id },
        });
        continue;
      }
      const open = items.filter((x) => !x.done);
      const overdue = open.filter((x) => x.day && x.day < today);
      const todays = open.filter((x) => x.day === today);
      const loose = open.filter((x) => !x.day);
      // Start with what slipped, then today's items, then anything still without a day.
      const next = overdue[0] ?? todays[0] ?? loose[0] ?? open[0];
      const perDay = Math.ceil(open.length / Math.max(1, daysLeft));
      const extras = [
        overdue.length
          ? `${plural(overdue.length, 'item')} from earlier days ${overdue.length === 1 ? 'is' : 'are'} still open.`
          : '',
        loose.length
          ? `${plural(loose.length, 'item')} ${loose.length === 1 ? 'has' : 'have'} no day yet.`
          : '',
      ].filter(Boolean);
      const ahead = next.day !== undefined && next.day >= today;
      add({
        id: `week:${plan.id}`,
        kind: 'week',
        title: `Catch up on ${plan.title}`,
        reason: `${category} · ${items.length - open.length}/${items.length} items done, ${left} — ${perDay === 1 ? 'one a day' : `about ${perDay} a day`} finishes ${periodLabel(week)}. ${extras.join(' ')}${extras.length ? ' ' : ''}Start with: ${next.text}.`,
        evidence: 'Observation',
        score: Math.min(84, 60 + Math.round(gap / 3) + urgency),
        label: ahead ? 'Open week' : 'Plan item',
        action: ahead ? { kind: 'roadmap', view: 'Week', period: week } : { kind: 'item', id: next.id },
      });
    }
  }


  // Roadmap beyond this week: next week unplanned, month or quarter behind, a quiet category.
  if (live && s.plans.length) {
    const value = progressOf(s, today);
    const week = periodOfDay('week', today);
    const next = shiftWeek(week, 1);
    const weekday = (localDate(today).getDay() + 6) % 7;
    const categories = s.categories.filter((c) => !c.archived);
    const names = (list: string[]) =>
      list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
    if (weekday >= 4) {
      // From Friday: categories with work this week or a plan covering next week, but no week plan.
      const missing = categories.filter((c) => {
        const mine = s.plans.filter((p) => p.category === c.id && p.status === 'active');
        const committed = mine.some(
          (p) => (p.level === 'week' && p.period === week) || (p.level !== 'week' && contains(p.period, next)),
        );
        return committed && !mine.some((p) => p.level === 'week' && p.period === next);
      });
      if (missing.length)
        add({
          id: `next:${next}`,
          kind: 'next',
          title: `Plan next week · ${periodLabel(next)}`,
          reason: `${names(missing.map((c) => c.name))} ${missing.length === 1 ? 'has' : 'have'} no plan for ${periodLabel(next, 'long')} yet. The weekly review carries unfinished items over and sets each focus in one pass.`,
          evidence: 'Observation',
          score: weekday === 6 ? 66 : weekday === 5 ? 60 : 54,
          label: 'Weekly review',
          action: { kind: 'review', period: week },
        });
    }
    for (const level of ['month', 'quarter'] as const) {
      const period = periodOfDay(level, today);
      for (const plan of s.plans) {
        if (plan.level !== level || plan.period !== period || plan.status !== 'active') continue;
        const progress = value(plan);
        const pace = paceOf(plan, progress, today);
        // Judge only once a quarter of the period has passed; early weeks say little.
        if (pace.state !== 'behind' || pace.elapsed < 0.25) continue;
        const category = s.categories.find((c) => c.id === plan.category)?.name ?? 'Roadmap';
        const gap = Math.round((pace.elapsed - progress) * 100);
        const unit = level === 'month' ? 'week' : 'month';
        const parts = childPeriods(plan.period);
        const kids = childPlans(s, plan.id).filter((k) => k.status !== 'dropped');
        const open = parts.filter(
          (p) => periodRange(p).end >= today && !kids.some((k) => k.period === p),
        );
        const coverage =
          plan.basis === 'children'
            ? ` ${kids.length} of ${plural(parts.length, unit)} planned${open.length ? `; ${names(open.map((p) => periodLabel(p)))} still open` : ''}.`
            : '';
        add({
          id: `stage:${plan.id}`,
          kind: 'stage',
          title: `${plan.title} is behind`,
          reason: `${category} · ${Math.round(progress * 100)}% done with ${Math.round(pace.elapsed * 100)}% of ${periodLabel(period, 'long')} gone.${coverage} Plan the smallest next step that moves it.`,
          evidence: 'Observation',
          score:
            level === 'month'
              ? Math.min(76, 60 + Math.round(gap / 4))
              : Math.min(72, 56 + Math.round(gap / 5)),
          label: level === 'month' ? 'Open month' : 'Open quarter',
          action: { kind: 'roadmap', view: level === 'month' ? 'Month' : 'Quarter', period },
        });
      }
    }
    // A category with an active plan but nothing finished in the last two full weeks or this week.
    const recent = [shiftWeek(week, -2), shiftWeek(week, -1)];
    const doneIn = (category: string, period: string) =>
      weekItems(s, period).filter((x) => x.plan.category === category && x.step.done).length;
    const depth = { year: 0, quarter: 1, month: 2, week: 3 };
    for (const c of categories) {
      const intent = s.plans
        .filter(
          (p) =>
            p.category === c.id &&
            p.status === 'active' &&
            p.level !== 'week' &&
            periodRange(p.period).start <= periodRange(recent[0]).start &&
            periodRange(p.period).end >= today,
        )
        .sort((a, b) => depth[b.level] - depth[a.level])[0];
      if (!intent || [...recent, week].some((p) => doneIn(c.id, p) > 0)) continue;
      const planned = s.plans.some(
        (p) => p.level === 'week' && p.period === week && p.category === c.id && p.status === 'active',
      );
      add({
        id: `quiet:${c.id}:${week}`,
        kind: 'quiet',
        title: `${c.name} has been quiet for two weeks`,
        reason: `No ${c.name} items were finished in ${periodLabel(recent[0])} or ${periodLabel(recent[1])}, while “${intent.title}” is active. One small step this week restarts it.`,
        evidence: 'Observation',
        score: 47,
        label: planned ? 'Open week' : 'Plan this week',
        action: planned
          ? { kind: 'roadmap', view: 'Week', period: week }
          : { kind: 'roadmap', level: 'week', period: week, category: c.id },
      });
    }
  }

  if (live) {
    const missed = s.tasks
      .filter(
        (t) =>
          !t.done &&
          s.active?.task.id !== t.id &&
          ((t.day < today && t.day >= shift(today, -14)) ||
            (t.day === today && t.time + t.minutes <= nowMinute - 30)),
      )
      .sort((a, b) => b.day.localeCompare(a.day) || b.time - a.time);
    if (missed.length)
      add({
        id: `overdue:${missed.length}:${missed[0].id}`,
        kind: 'overdue',
        title: `Reschedule ${plural(missed.length, 'unfinished activity').replace('activitys', 'activities')}`,
        reason: `Most recent: ${missed[0].title} (${shortDay(missed[0].day)}, ${clock(missed[0].time)}). Move what still matters; remove the rest.`,
        evidence: 'Observation',
        score: 56 + Math.min(missed.length, 6),
        label: 'Reschedule',
        action: { kind: 'task', id: missed[0].id },
      });
    const remaining = agenda(s, today)
      .filter((t) => !t.done && t.time + t.minutes > nowMinute)
      .reduce((n, t) => n + t.time + t.minutes - Math.max(t.time, nowMinute), 0);
    const reserve = currentHabits(s).reduce((n, h) => {
      const left = h.minimum - markFor(s, h, today).amount;
      return n + (h.minimum > 0 && left > 0 ? Math.ceil((h.minutes * left) / h.minimum) : 0);
    }, 0);
    const available = s.bed - Math.max(nowMinute, s.wake) - reserve;
    if (!s.busy[today] && remaining > Math.max(0, available) + 15)
      add({
        id: `load:${today}`,
        kind: 'load',
        title: "Today's plan doesn't fit",
        reason: `${duration(remaining)} still planned, about ${duration(Math.max(0, available))} free before bedtime after protected habits. Busy day mode keeps minimums and defers the rest.`,
        evidence: 'Observation',
        score: 76,
        label: 'Busy day',
        action: { kind: 'busy' },
      });
    const candidates = agenda(s, today)
      .concat(agenda(s, shift(today, 1)))
      .filter((t) => t.goal && !t.done && (t.day > today || t.time > nowMinute));
    for (const t of candidates.slice(0, 3)) {
      const move = betterSlot(s, t, today, nowMinute);
      if (!move) continue;
      add({
        id: `slot:${t.id}:${move.time}`,
        kind: 'slot',
        title: `Try ${t.title} at ${clock(move.time)}`,
        reason: move.reason,
        evidence: 'Pattern',
        score: 50,
        label: 'Review time',
        action: { kind: 'task', id: t.id, time: move.time },
      });
      break;
    }
  }

  const focusRows = s.sessions.filter((r) => r.date <= day && r.date >= shift(day, -6) && r.ms > 0);
  const focus = focusStats(focusRows);
  if (focus.measured >= 3 && focus.quality !== null && focus.quality < 75)
    add({
      id: `focus:${day}`,
      kind: 'focus',
      title: 'Protect your next study block',
      reason: `Distraction and idle time took ${100 - focus.quality}% of rated study time this week (${plural(focus.measured, 'session')}). Turn on Focus mode or the desktop shield before you start.`,
      evidence: 'Observation',
      score: 54,
      label: 'See focus',
      action: { kind: 'tab', tab: 'Review' },
    });

  const first = methodWindow(s, day, 'Problem first');
  const second = methodWindow(s, day, 'Explanation first');
  if (first.valid >= 3 && second.valid >= 3) {
    const a = first.wins / first.valid;
    const b = second.wins / second.valid;
    if (Math.abs(a - b) >= 0.25) {
      const better = a > b ? 'Problem first' : 'Explanation first';
      add({
        id: `method:${better}:${first.valid + second.valid}`,
        kind: 'method',
        title: `${better} is ahead in your experiment`,
        reason: `Independent next-day checks over 4 weeks: problem first ${first.wins}/${first.valid}, explanation first ${second.wins}/${second.valid}. Keep comparing similar topics before deciding.`,
        evidence: 'Experiment',
        score: 44,
        label: 'Compare',
        action: { kind: 'tab', tab: 'Review' },
      });
    }
  }

  const minutesOn = (date: string) =>
    s.sessions.filter((r) => r.date === date).reduce((n, r) => n + netFocus(r.ms, r.focus), 0) / 60000;
  for (const h of currentHabits(s)) {
    const met: number[] = [];
    const missed: number[] = [];
    for (let i = 1; i <= 28; i++) {
      const date = shift(day, -i);
      const mark = markFor(s, h, date);
      if (!mark.logged) continue;
      (mark.met ? met : missed).push(minutesOn(date));
    }
    if (met.length < 5 || missed.length < 5) continue;
    const avg = (values: number[]) => values.reduce((n, x) => n + x, 0) / values.length;
    const on = avg(met);
    const off = avg(missed);
    if (on - off >= 20 && on >= off * 1.3)
      add({
        id: `boost:${h.id}`,
        kind: 'boost',
        title: `${h.name} may boost your study`,
        reason: `On ${met.length} days you met it, you logged ${Math.round(on)} focused minutes on average; on ${missed.length} other logged days, ${Math.round(off)}. A pattern, not proof — test it this week.`,
        evidence: 'Pattern',
        score: 41,
        label: markFor(s, h, day).met ? 'See history' : 'Log habit',
        action: markFor(s, h, day).met
          ? { kind: 'tab', tab: 'Track' }
          : { kind: 'mark', id: h.id, day },
      });
  }

  const perKind = new Map<Kind, number>();
  return list
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .filter((item) => {
      const used = perKind.get(item.kind) ?? 0;
      perKind.set(item.kind, used + 1);
      return (
        used <
        (item.kind === 'habit' ||
        item.kind === 'streak' ||
        item.kind === 'pace' ||
        item.kind === 'week' ||
        item.kind === 'stage' ||
        item.kind === 'start'
          ? 2
          : 1)
      );
    });
}
