// The smart week draft: study windows, existing blocks, busy days, pace and roadmap items.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, shift } from './model.ts';
import { goalRequest, goalSuggestions, readTime, roadmapRequests, smartDraft } from './planner.ts';

const day = '2027-03-10'; // a Wednesday
const week = Array.from({ length: 7 }, (_, i) => shift('2027-03-07', i)); // Sun 7 – Sat 13
const at = (h, m = 0) => h * 60 + m;

test('drafts only inside your windows, around existing blocks, never on past or busy days', () => {
  const db = sample(day);
  db.busy = {
    '2027-03-12': db.busy['2027-03-12'] ?? {
      budget: 0,
      lead: '',
      minimums: {},
      original: [],
      proposed: [],
    },
  };
  const windows = Object.fromEntries(week.map((d) => [d, [[at(19), at(22)]]]));
  windows['2027-03-13'] = [];
  const goals = goalSuggestions(db, week, day);
  assert.ok(goals.length >= 1);
  const requests = goals.map((g) => goalRequest(g.goal, 3, 60));
  // 19:30 now: today's blocks start at least ten minutes from now, at 19:40 or later.
  const { tasks } = smartDraft(db, week, day, at(19, 30), requests, {
    windows,
    perDay: 2,
    gap: 10,
  });
  assert.ok(tasks.length > 0);
  for (const t of tasks) {
    assert.ok(t.day >= day, 'never in the past');
    assert.notEqual(t.day, '2027-03-12', 'never on a busy day');
    assert.notEqual(t.day, '2027-03-13', 'never on a day switched off');
    assert.ok(t.time >= at(19) && t.time + t.minutes <= at(22), `${t.time} inside 19:00–22:00`);
    if (t.day === day) assert.ok(t.time >= at(19, 40));
    const clash = [...db.tasks, ...tasks].some(
      (o) =>
        o !== t && o.day === t.day && o.time < t.time + t.minutes && t.time < o.time + o.minutes,
    );
    assert.equal(clash, false, 'no overlaps');
  }
  const perDay = {};
  for (const t of tasks) perDay[t.day] = (perDay[t.day] ?? 0) + 1;
  assert.ok(Object.values(perDay).every((n) => n <= 2));
  assert.ok(Object.keys(perDay).length >= 2, 'spread over more than one day');
});

test('roadmap items keep their day; what does not fit is reported', () => {
  const db = sample(day);
  const items = roadmapRequests(db, week, day, 45);
  assert.ok(items.length >= 1);
  const pinned = items.find((r) => r.day);
  const windows = Object.fromEntries(week.map((d) => [d, [[at(18), at(19)]]]));
  const { tasks, unplaced } = smartDraft(
    db,
    week,
    day,
    at(8),
    [...items, goalRequest(db.goals[0], 10, 60)],
    { windows, perDay: 1, gap: 10 },
  );
  if (pinned) {
    const placed = tasks.find((t) => t.item === pinned.key);
    if (placed) assert.equal(placed.day, pinned.day);
  }
  assert.ok(tasks.every((t) => t.time >= at(18) && t.time + t.minutes <= at(19)));
  assert.ok(unplaced.length > 0, 'one hour a day cannot hold everything');
  assert.ok(unplaced.reduce((n, u) => n + u.count, 0) > 0);
});

test('pace suggestions count what is already planned this week', () => {
  const base = sample(day);
  // Due in six days: all 6 remaining actions belong to this week; one block is already planned.
  const db = {
    ...base,
    goals: base.goals.map((g) => (g.id === 'design' ? { ...g, date: shift(day, 6) } : g)),
  };
  const before = goalSuggestions(db, week, day);
  const design = before.find((g) => g.goal.id === 'design');
  assert.equal(design.left, 6);
  assert.equal(design.weeks, 1);
  assert.equal(design.planned, 1);
  assert.equal(design.suggested, 5);
  const busier = {
    ...db,
    tasks: [
      ...db.tasks,
      { ...db.tasks[3], id: 'extra', day: shift(day, 1), done: false, goal: 'design' },
    ],
  };
  const after = goalSuggestions(busier, week, day).find((g) => g.goal.id === 'design');
  assert.equal(after.planned, design.planned + 1);
  assert.equal(after.suggested, Math.max(0, design.suggested - 1));
});

test('whole windows: each free window becomes one block of exactly its length', () => {
  const db = { ...sample(day), plans: [], steps: [] };
  const thursday = '2027-03-11';
  db.tasks = [
    ...db.tasks,
    // Already planned and fixed: this window is taken, so nothing is drafted into it.
    {
      ...db.tasks[0],
      id: 'dsa-fixed',
      day: thursday,
      time: at(19),
      minutes: 60,
      fixed: true,
      done: false,
    },
  ];
  const windows = {
    [thursday]: [
      [at(8, 35), at(9, 20)],
      [at(10, 45), at(12, 30)],
      [at(15, 45), at(17, 15)],
      [at(19), at(20)],
      [at(20, 45), at(22, 30)],
    ],
  };
  const requests = db.goals.map((g) => goalRequest(g, 3, 60));
  const { tasks } = smartDraft(db, [thursday], day, at(9), requests, {
    windows,
    perDay: 6,
    gap: 0,
    fill: true,
  });
  assert.deepEqual(
    tasks.map((t) => [t.time, t.minutes]),
    [
      [at(8, 35), 45],
      [at(10, 45), 105],
      [at(15, 45), 90],
      [at(20, 45), 105],
    ],
  );
  assert.deepEqual(
    [...new Set(tasks.map((t) => t.goal))].sort(),
    db.goals.map((g) => g.id).sort(),
    'blocks alternate between goals',
  );
});

test('forgiving time entry', () => {
  const cases = {
    '19:00': at(19),
    '9:20': at(9, 20),
    '0920': at(9, 20),
    920: at(9, 20),
    '9.20': at(9, 20),
    21: at(21),
    '9pm': at(21),
    '9:20 pm': at(21, 20),
    '12am': 0,
    '12:30pm': at(12, 30),
    '24:00': 1440,
  };
  for (const [input, minutes] of Object.entries(cases))
    assert.equal(readTime(input), minutes, input);
  for (const bad of ['', '19:60', '25:00', '13pm', 'abc', '9:5'])
    assert.equal(readTime(bad), -1, bad);
});
