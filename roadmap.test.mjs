import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { createSpark, hashPassword } from './server/spark.mjs';
import { isoWeek, isoWeekStart, sample, startingCategories, weeksInYear } from './model.ts';
import {
  breakDown,
  categoryProgress,
  childPeriods,
  contains,
  defaultYear,
  mergeCategory,
  movePlan,
  paceOf,
  parsePeriod,
  periodLabel,
  periodRange,
  progressOf,
  removePlan,
  restoreRemoved,
  roadmapProblems,
  yearWeeks,
} from './roadmap.ts';
import { blank, cloudData, mergeData, readArchive, unpack, upgrade } from './sync.ts';

const plan = (fields) => ({
  outcome: '',
  notes: '',
  basis: 'children',
  goal: '',
  status: 'active',
  order: 0,
  parent: '',
  category: 'engineering',
  title: fields.id,
  ...fields,
});
function cascade() {
  const db = { ...sample('2027-01-12'), plans: [], steps: [] };
  db.plans = [
    plan({ id: 'y', level: 'year', period: '2027', title: 'Become an elite-level engineer' }),
    plan({
      id: 'q1',
      level: 'quarter',
      period: '2027-Q1',
      parent: 'y',
      title: 'Complete backend + AI',
    }),
    plan({
      id: 'jan',
      level: 'month',
      period: '2027-01',
      parent: 'q1',
      title: 'Strong at backend',
    }),
    plan({ id: 'w1', level: 'week', period: '2027-W01', parent: 'jan', title: 'Node basics' }),
    plan({ id: 'w2', level: 'week', period: '2027-W02', parent: 'jan', title: 'REST APIs' }),
  ];
  db.steps = ['a', 'b', 'c', 'd'].map((id, order) => ({
    id,
    plan: 'w1',
    text: `Item ${id}`,
    done: order < 3,
    order,
  }));
  return db;
}

test('ISO weeks: Monday starts, the first-Thursday rule, and 52/53-week years', () => {
  assert.equal(weeksInYear(2026), 53);
  assert.equal(weeksInYear(2027), 52);
  assert.equal(isoWeekStart(2027, 1), '2027-01-04');
  assert.deepEqual(isoWeek('2027-01-01'), { year: 2026, week: 53 });
  assert.deepEqual(isoWeek('2028-01-02'), { year: 2027, week: 52 });
  assert.deepEqual(childPeriods('2027-01'), ['2027-W01', '2027-W02', '2027-W03', '2027-W04']);
  assert.equal(childPeriods('2027-Q1').length, 3);
  assert.equal(yearWeeks(2027).filter((w) => w.quarter === 1).length, 12);
  assert.equal(contains('2027-Q2', '2027-W13'), true, 'W13 holds Thursday 1 April');
  assert.equal(contains('2027-Q1', '2027-W13'), false);
  assert.equal(contains('2027', '2026-W53'), false);
  assert.equal(parsePeriod('2027-W53'), null);
  assert.equal(periodLabel('2027-W13', 'long'), 'W13 · Mar 29 – Apr 4');
  assert.deepEqual(periodRange('2027-02'), { start: '2027-02-01', end: '2027-02-28' });
  assert.deepEqual(periodRange('2028-02'), { start: '2028-02-01', end: '2028-02-29' });
});

test('progress rolls up honestly and pace compares it with elapsed time', () => {
  const db = cascade();
  let value = progressOf(db, '2027-01-12');
  const byId = (id) => db.plans.find((p) => p.id === id);
  assert.equal(value(byId('w1')), 0.75);
  assert.equal(value(byId('w2')), 0, 'a week without items is not progress');
  assert.equal(value(byId('jan')), 0.375);
  assert.equal(value(byId('y')), 0.375);
  db.plans = db.plans.map((p) => (p.id === 'w2' ? { ...p, status: 'dropped' } : p));
  value = progressOf(db, '2027-01-12');
  assert.equal(value(byId('jan')), 0.75, 'dropped plans leave the average');
  db.plans = db.plans.map((p) =>
    p.id === 'q1'
      ? { ...p, basis: 'measure', measure: { unit: 'projects', target: 4, value: 1 } }
      : p,
  );
  value = progressOf(db, '2027-01-12');
  assert.equal(value(byId('q1')), 0.25);
  assert.equal(categoryProgress(db, 'engineering', 2027, value), 0.25);
  assert.equal(categoryProgress(db, 'health', 2027, value), null);
  const week = byId('w1');
  assert.equal(paceOf(week, 0.75, '2027-01-03').state, 'upcoming');
  assert.equal(
    paceOf(week, 0, '2027-01-04').state,
    'on track',
    'nothing is due on the first morning',
  );
  assert.equal(paceOf(week, 0, '2027-01-08').state, 'behind');
  assert.equal(paceOf(week, 0.9, '2027-01-05').state, 'ahead');
  assert.equal(paceOf(week, 0.2, '2027-01-11').state, 'ended');
  assert.equal(paceOf({ ...week, status: 'done' }, 0, '2027-01-08').state, 'done');
});

test('break down, move, delete with undo, and merging categories keep the tree valid', () => {
  let db = cascade();
  let n = 0;
  const made = breakDown(
    db,
    db.plans[0],
    { '2027-Q2': 'System design', '2027-Q3': '  ' },
    () => `new-${++n}`,
  );
  assert.deepEqual(
    made.map((p) => [p.period, p.parent, p.category, p.title]),
    [['2027-Q2', 'y', 'engineering', 'System design']],
  );
  db = { ...db, plans: [...db.plans, ...made] };
  db = {
    ...db,
    plans: [...db.plans, plan({ id: 'feb', level: 'month', period: '2027-02', parent: 'q1' })],
  };
  const moved = movePlan(db, 'w2', '2027-W06');
  assert.equal(
    moved.plans.find((p) => p.id === 'w2').parent,
    'feb',
    'a moved week joins its new month',
  );
  assert.equal(movePlan(db, 'jan', '2027-03'), db, 'plans with sub-plans stay put');
  const { db: without, removed } = removePlan(db, 'jan');
  assert.deepEqual(removed.plans.map((p) => p.id).sort(), ['jan', 'w1', 'w2']);
  assert.equal(removed.steps.length, 4);
  assert.equal(without.steps.length, 0);
  assert.deepEqual(roadmapProblems(without), []);
  const back = restoreRemoved(without, removed);
  assert.equal(back.plans.length, db.plans.length);
  assert.equal(back.steps.length, 4);
  assert.deepEqual(roadmapProblems(back), []);
  const merged = mergeCategory(back, 'engineering', 'academics');
  assert.equal(
    merged.categories.some((c) => c.id === 'engineering'),
    false,
  );
  assert.ok(merged.plans.every((p) => p.category === 'academics'));
  assert.deepEqual(roadmapProblems(merged), []);
  const broken = {
    ...db,
    steps: [...db.steps, { id: 'x', plan: 'jan', text: 'x', done: false, order: 9 }],
  };
  assert.ok(roadmapProblems(broken).some((p) => p.startsWith('item')));
  assert.equal(defaultYear({ plans: [] }, '2026-12-22'), 2027);
  assert.equal(defaultYear(sample('2026-12-22'), '2026-12-22'), 2026);
});

test('version 1 data upgrades with shared category ids; roadmap edits merge across devices', () => {
  const v1 = { ...cloudData(sample('2026-12-20')) };
  delete v1.categories;
  delete v1.plans;
  delete v1.steps;
  delete v1.chapters;
  v1.goals = v1.goals.map(({ chapter, ...goal }) => goal);
  v1.habits = v1.habits.map(({ category, ...habit }) => habit);
  v1.version = 1;
  const upgraded = unpack(4, v1).db;
  assert.equal(upgraded.version, 4);
  assert.deepEqual(upgraded.categories, startingCategories());
  assert.deepEqual(upgraded.plans, []);
  assert.deepEqual(upgraded.chapters, []);
  assert.equal(upgrade(upgrade(v1)).version, 4);
  assert.equal(upgrade({ ...upgraded, version: 2 }).version, 4);
  assert.equal(
    readArchive({
      format: 'SPARK-PORTABLE-1',
      workspace: { ...v1, shared: undefined, active: undefined },
    }).workspace.version,
    4,
  );
  const base = cloudData(cascade());
  const phone = structuredClone(base);
  const desk = structuredClone(base);
  phone.steps.push({ id: 'phone-item', plan: 'w2', text: 'Phone item', done: false, order: 0 });
  desk.plans.push(
    plan({ id: 'feb', level: 'month', period: '2027-02', parent: 'q1', title: 'APIs + DB' }),
  );
  const clean = mergeData(base, phone, desk);
  assert.deepEqual(clean.conflicts, []);
  assert.ok(clean.doc.steps.some((s) => s.id === 'phone-item'));
  assert.ok(clean.doc.plans.some((p) => p.id === 'feb'));
  const removed = structuredClone(base);
  removed.plans = removed.plans.filter((p) => !['jan', 'w1', 'w2'].includes(p.id));
  removed.steps = [];
  const clash = mergeData(base, phone, removed, 'account');
  assert.deepEqual(clash.conflicts, ['roadmap plans with dependent items']);
  assert.equal(
    clash.doc.plans.some((p) => p.id === 'jan'),
    false,
  );
  assert.deepEqual(roadmapProblems(clash.doc), []);
  assert.deepEqual(
    blank().categories.map((c) => c.id),
    ['engineering', 'academics', 'health'],
  );
});

test('the API refuses an older save once the workspace holds newer data', async () => {
  const pg = new PGlite();
  const query = async (text, params = []) => (await pg.query(text, params)).rows;
  const env = {
    SPARK_OWNER_EMAIL: 'owner@example.invalid',
    SPARK_OWNER_PASSWORD_HASH: await hashPassword('correct horse battery'),
    SPARK_SESSION_SECRET: 'y'.repeat(40),
  };
  const handle = createSpark({ query, env });
  let cookie = '';
  const call = async (op, body = {}) => {
    const response = await handle(
      new Request('http://127.0.0.1:4556/api/spark', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-spark': '1',
          origin: 'http://127.0.0.1:4556',
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify({ op, ...body }),
      }),
    );
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: response.status, body: await response.json() };
  };
  try {
    assert.equal(
      (await call('login', { email: env.SPARK_OWNER_EMAIL, password: 'correct horse battery' }))
        .status,
      200,
    );
    const v4 = cloudData(sample('2026-12-20'));
    const v3 = { ...structuredClone(v4), version: 3 };
    delete v3.chapters;
    const v2 = { ...structuredClone(v3), version: 2 };
    const v1 = structuredClone(v3);
    delete v1.categories;
    delete v1.plans;
    delete v1.steps;
    v1.version = 1;
    assert.deepEqual((await call('push', { revision: 0, payload: v1 })).body, {
      revision: 1,
      conflict: false,
    });
    assert.deepEqual((await call('push', { revision: 1, payload: v2 })).body, {
      revision: 2,
      conflict: false,
    });
    assert.deepEqual((await call('push', { revision: 2, payload: v3 })).body, {
      revision: 3,
      conflict: false,
    });
    assert.deepEqual((await call('push', { revision: 3, payload: v4 })).body, {
      revision: 4,
      conflict: false,
    });
    for (const older of [v3, v2, v1])
      assert.deepEqual((await call('push', { revision: 4, payload: older })).body, {
        revision: 4,
        conflict: true,
      });
    const extra = { ...v4, surprise: true };
    assert.equal((await call('push', { revision: 4, payload: extra })).status, 400);
    const missing = { ...v4 };
    delete missing.chapters;
    assert.equal((await call('push', { revision: 4, payload: missing })).status, 400);
    const pulled = await call('pull', { known: -1 });
    assert.equal(pulled.body.payload.version, 4);
    assert.equal(pulled.body.payload.plans.length, v4.plans.length);
    assert.deepEqual(pulled.body.payload.chapters, v4.chapters);
  } finally {
    await pg.close();
  }
});

test('week items: days, scheduling into the calendar, blocks ticking items, and the weekly review', async () => {
  const { closeWeek, dayItems, linkItems, scheduleItem, shiftWeek, weekDays, weekItems } =
    await import('./roadmap.ts');
  assert.deepEqual(weekDays('2027-W01'), [
    '2027-01-04',
    '2027-01-05',
    '2027-01-06',
    '2027-01-07',
    '2027-01-08',
    '2027-01-09',
    '2027-01-10',
  ]);
  assert.equal(shiftWeek('2026-W53', 1), '2027-W01');
  assert.equal(shiftWeek('2027-W01', -1), '2026-W53');
  let db = cascade();
  db.plans = db.plans.map((p) => (p.id === 'jan' ? { ...p, goal: db.goals[1].id } : p));
  db.steps = db.steps.map((s) => (s.id === 'd' ? { ...s, day: '2027-01-06' } : s));
  assert.deepEqual(
    weekItems(db, '2027-W01').map((x) => x.step.id),
    ['a', 'b', 'c', 'd'],
  );
  assert.deepEqual(
    dayItems(db, '2027-01-06').map((x) => x.step.id),
    ['d'],
  );
  let n = 0;
  const made = scheduleItem(
    db,
    'd',
    { day: '2027-01-06', time: 600, minutes: 45 },
    () => `block-${++n}`,
  );
  assert.equal(made.error, '');
  const block = made.db.tasks.find((t) => t.item === 'd');
  assert.equal(block.goal, db.goals[1].id, 'blocks count towards the goal linked higher up');
  assert.equal(block.tint, 'Iris');
  assert.equal(block.step, 'Node basics');
  assert.match(
    scheduleItem(made.db, 'c', { day: '2027-01-06', time: 620, minutes: 30 }, () => 'x').error,
    /./,
    'overlapping blocks are refused',
  );
  db = made.db;
  const ticked = linkItems(db, {
    ...db,
    tasks: db.tasks.map((t) => (t.item === 'd' ? { ...t, done: true } : t)),
  });
  assert.equal(ticked.steps.find((s) => s.id === 'd').done, true);
  const reopened = linkItems(ticked, {
    ...ticked,
    tasks: ticked.tasks.map((t) => (t.item === 'd' ? { ...t, done: false } : t)),
  });
  assert.equal(reopened.steps.find((s) => s.id === 'd').done, false);
  const added = { ...db, tasks: [...db.tasks, { ...block, id: 'block-new', done: false }] };
  assert.equal(linkItems(db, added), added, 'a new block does not change its item');
  const closed = closeWeek(
    db,
    '2027-W01',
    { d: 'carry', a: 'done' },
    { engineering: 'APIs and databases', health: 'Walk four times' },
    () => `next-${++n}`,
  );
  const next = closed.plans.filter((p) => p.period === '2027-W02');
  assert.deepEqual(
    next.map((p) => [p.category, p.parent]).sort(),
    [
      ['engineering', 'jan'],
      ['health', ''],
    ],
    'next week gains one plan per category, under the right month',
  );
  assert.ok(next.some((p) => p.title === 'Walk four times'));
  const carried = closed.steps.find((s) => s.id === 'd');
  assert.equal(closed.plans.find((p) => p.id === carried.plan).period, '2027-W02');
  assert.equal(carried.day, undefined);
  assert.deepEqual(roadmapProblems(closed), []);
  const dropped = closeWeek(db, '2027-W01', { d: 'drop' }, {}, () => `drop-${++n}`);
  assert.equal(
    dropped.steps.some((s) => s.id === 'd'),
    false,
  );
  assert.equal(
    dropped.tasks.find((t) => t.id === block.id).item,
    undefined,
    'the calendar block stays, unlinked',
  );
});

test('week-behind recommendations: honest catch-up maths, the right next item, quiet when on pace', async () => {
  const { recommend } = await import('./engine.ts');
  const saturday = '2027-01-09';
  const s = sample(saturday);
  const before = structuredClone(s);
  const recs = recommend(s, saturday, saturday, 600);
  assert.deepEqual(s, before, 'recommendations never change data');
  const engineering = recs.find((r) => r.id === 'week:road-week');
  assert.equal(engineering.kind, 'week');
  assert.equal(engineering.evidence, 'Observation');
  assert.equal(engineering.title, 'Catch up on REST APIs with Express');
  assert.equal(
    engineering.reason,
    'Engineering · 2/5 items done, 2 days left — about 2 a day finishes W1. 2 items from earlier days are still open. 1 item has no day yet. Start with: JWT sign-in.',
  );
  assert.equal(engineering.label, 'Plan item');
  assert.deepEqual(engineering.action, { kind: 'item', id: 'road-week-3' });
  assert.equal(engineering.score, 78);
  const health = recs.find((r) => r.id === 'week:road-fit');
  assert.match(health.reason, /^Health · 2\/4 items done, 2 days left — one a day finishes W1\./);
  assert.deepEqual(
    health.action,
    { kind: 'item', id: 'road-fit-3' },
    'Friday walk slipped, so it comes first',
  );
  for (let i = 1; i < recs.length; i++) assert.ok(recs[i - 1].score >= recs[i].score);

  const monday = '2027-01-04';
  assert.equal(
    recommend(sample(monday), monday, monday, 600).some((r) => r.kind === 'week'),
    false,
    'nothing is behind on the first morning of a week',
  );
  assert.equal(
    recommend(s, '2027-01-08', saturday, 600).some((r) => r.kind === 'week'),
    false,
    'week pace is only judged for today',
  );

  const tuesday = '2027-01-05';
  const extra = sample(tuesday);
  extra.plans.push(
    {
      id: 'study-week',
      level: 'week',
      period: '2027-W01',
      parent: '',
      category: 'academics',
      title: 'Revise Data Mining',
      outcome: '',
      notes: '',
      basis: 'children',
      goal: '',
      status: 'active',
      order: 0,
    },
    {
      id: 'count-week',
      level: 'week',
      period: '2027-W01',
      parent: '',
      category: 'academics',
      title: 'Solve 20 SQL problems',
      outcome: '',
      notes: '',
      basis: 'measure',
      measure: { unit: 'problems', target: 20, value: 0 },
      goal: '',
      status: 'active',
      order: 1,
    },
  );
  const more = recommend(extra, tuesday, tuesday, 600);
  const empty = more.find((r) => r.id === 'week:study-week:empty');
  assert.equal(empty?.label, 'Add items');
  assert.deepEqual(empty?.action, { kind: 'roadmap', id: 'study-week' });
  const counted = more.find((r) => r.id === 'week:count-week');
  assert.equal(
    counted?.reason,
    'Academics (BCA) · 0% done and 6 days left in W1; an even pace would be 14% by now.',
  );
  assert.deepEqual(counted?.action, { kind: 'roadmap', id: 'count-week' });
  assert.equal(recommend(s, saturday, saturday, 600).filter((r) => r.kind === 'week').length, 2);
  assert.ok(more.filter((r) => r.kind === 'week').length <= 2, 'at most two week nudges at once');
});

test('roadmap recommendations beyond this week: next week, month behind, quiet category', async () => {
  const { recommend } = await import('./engine.ts');
  const friday = '2027-01-08';
  const s = sample(friday);
  const next = recommend(s, friday, friday, 600).find((r) => r.kind === 'next');
  assert.equal(next.title, 'Plan next week · W2');
  assert.equal(
    next.reason,
    'Engineering, Academics (BCA) and Health have no plan for W2 · Jan 11–17 yet. The weekly review carries unfinished items over and sets each focus in one pass.',
  );
  assert.deepEqual(next.action, { kind: 'review', period: '2027-W01' });
  assert.equal(next.score, 54);
  assert.equal(
    recommend(sample('2027-01-07'), '2027-01-07', '2027-01-07', 600).some((r) => r.kind === 'next'),
    false,
    'not before Friday',
  );
  const planned = structuredClone(s);
  for (const category of ['engineering', 'academics', 'health'])
    planned.plans.push({
      id: `next-${category}`,
      level: 'week',
      period: '2027-W02',
      parent: '',
      category,
      title: 'Next',
      outcome: '',
      notes: '',
      basis: 'children',
      goal: '',
      status: 'active',
      order: 9,
    });
  planned.plans = planned.plans.map((p) =>
    p.id === 'next-engineering' ? { ...p, parent: 'road-month' } : p,
  );
  assert.equal(
    recommend(planned, friday, friday, 600).some((r) => r.kind === 'next'),
    false,
  );

  const thursday = '2027-01-21';
  const month = sample(thursday);
  month.plans = month.plans.map((p) =>
    p.id === 'road-week-before' ? { ...p, status: 'dropped' } : p,
  );
  const recs = recommend(month, thursday, thursday, 600);
  const stage = recs.find((r) => r.kind === 'stage');
  assert.equal(stage.title, 'Strong at backend is behind');
  assert.equal(
    stage.reason,
    'Engineering · 40% done with 65% of January 2027 gone. 1 of 4 weeks planned; W4 still open. Plan the smallest next step that moves it.',
  );
  assert.deepEqual(stage.action, { kind: 'roadmap', view: 'Month', period: '2027-01' });
  assert.equal(stage.score, 66);
  assert.equal(
    recs.filter((r) => r.kind === 'stage').length,
    1,
    'the quarter is too young to judge',
  );
  const quiet = recs.find((r) => r.kind === 'quiet');
  assert.equal(quiet.title, 'Academics (BCA) has been quiet for two weeks');
  assert.equal(
    quiet.reason,
    'No Academics (BCA) items were finished in W1 or W2, while “9+ SGPA this year” is active. One small step this week restarts it.',
  );
  assert.deepEqual(quiet.action, {
    kind: 'roadmap',
    level: 'week',
    period: '2027-W03',
    category: 'academics',
  });
  const early = '2027-01-06';
  assert.equal(
    recommend(sample(early), early, early, 600).some((r) => r.kind === 'quiet'),
    false,
    'a plan younger than two weeks is not quiet yet',
  );
});

test('templates: repeat a week with weekdays kept, copy a month week by week, skip duplicates', async () => {
  const { copyMonth, copyWeek } = await import('./roadmap.ts');
  const db = cascade();
  db.plans.push(
    plan({ id: 'feb', level: 'month', period: '2027-02', parent: 'q1', title: 'APIs + DB' }),
  );
  db.steps = db.steps.map((s) => (s.id === 'b' ? { ...s, day: '2027-01-06', minutes: 45 } : s));
  let n = 0;
  const id = () => `copy-${++n}`;
  const repeated = copyWeek(db, 'w1', ['2027-W02', '2027-W03', '2027-W01'], id);
  assert.deepEqual(
    repeated.created.map((p) => [p.period, p.parent, p.title]),
    [
      ['2027-W02', 'jan', 'Node basics'],
      ['2027-W03', 'jan', 'Node basics'],
    ],
    'the source week itself is skipped',
  );
  const copy = repeated.db.steps.filter((s) => s.plan === repeated.created[0].id);
  assert.equal(copy.length, 4);
  assert.ok(
    copy.every((s) => !s.done),
    'copied items start open',
  );
  assert.equal(
    copy.find((s) => s.text === 'Item b').day,
    '2027-01-13',
    'Wednesday stays Wednesday',
  );
  assert.equal(copy.find((s) => s.text === 'Item b').minutes, 45);
  assert.deepEqual(roadmapProblems(repeated.db), []);
  assert.equal(
    copyWeek(repeated.db, 'w1', ['2027-W02'], id).created.length,
    0,
    'a week already holding the same plan is skipped',
  );
  const month = copyMonth(db, 'jan', '2027-02', id);
  assert.deepEqual(
    month.created.map((p) => [p.level, p.period]),
    [
      ['month', '2027-02'],
      ['week', '2027-W05'],
      ['week', '2027-W06'],
    ],
    'January weeks 1 and 2 become February weeks 1 and 2',
  );
  assert.equal(month.created[0].parent, 'q1');
  assert.ok(month.created.slice(1).every((p) => p.parent === month.created[0].id));
  assert.deepEqual(roadmapProblems(month.db), []);
  assert.equal(copyMonth(month.db, 'jan', '2027-02', id).created.length, 0);
});

test('year review: per-category progress, weekly streaks and what needs attention', async () => {
  const { yearRecap } = await import('./roadmap.ts');
  const today = '2027-01-21';
  const recap = yearRecap(sample(today), 2027, today);
  assert.equal(recap.elapsed, 3);
  assert.equal(recap.total, 52);
  const [engineering, academics, health] = recap.categories;
  assert.equal(engineering.category.id, 'engineering');
  assert.equal(engineering.progress, 0.7);
  assert.equal(engineering.pace, 'ahead');
  assert.deepEqual(engineering.quarters, [0.7, null, null, null]);
  assert.deepEqual(engineering.weeks, [0, 3, 2]);
  assert.equal(engineering.itemsDone, 5);
  assert.equal(engineering.itemsPlanned, 8);
  assert.equal(engineering.activeWeeks, 2);
  assert.equal(engineering.streak, 2);
  assert.equal(engineering.best, 2);
  assert.equal(engineering.lastActive, '2027-W03');
  assert.deepEqual(engineering.plans, { done: 0, active: 5, dropped: 0 });
  assert.equal(academics.progress, 0);
  assert.equal(academics.itemsDone, 0);
  assert.equal(academics.lastActive, null);
  assert.equal(health.progress, 0.5);
  assert.equal(health.streak, 1);
  assert.equal(Math.round(recap.overall * 100), 40);
  assert.equal(recap.itemsDone, 7);
  assert.equal(recap.activeWeeks, 2);
  assert.equal(recap.strongest.id, 'engineering');
  assert.equal(recap.attention.id, 'academics');
  assert.equal(recap.quietFor, 3);
  const future = yearRecap(sample(today), 2028, today);
  assert.equal(future.elapsed, 0);
  assert.equal(future.itemsDone, 0);
  assert.equal(yearRecap(sample(today), 2026, today).elapsed, 53);
});

test('AI suggestions: off without a key, only plan fields are sent, replies are cleaned, shared daily limit', async () => {
  const pg = new PGlite();
  const query = async (text, params = []) => (await pg.query(text, params)).rows;
  const base = {
    SPARK_OWNER_EMAIL: 'owner@example.invalid',
    SPARK_OWNER_PASSWORD_HASH: await hashPassword('correct horse battery'),
    SPARK_SESSION_SECRET: 'z'.repeat(40),
  };
  const sent = [];
  let reply =
    '{"items": ["1. Backend foundations", "APIs and databases", "- AI basics", "Ship it", "extra"]}';
  const fakeGroq = async (url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }));
  };
  const make = (env) => {
    const handle = createSpark({ query, env, fetch: fakeGroq });
    let cookie = '';
    return async (op, body = {}) => {
      const response = await handle(
        new Request('http://127.0.0.1:4557/api/spark', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-spark': '1',
            origin: 'http://127.0.0.1:4557',
            ...(cookie ? { cookie } : {}),
          },
          body: JSON.stringify({ op, ...body }),
        }),
      );
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      return { status: response.status, body: await response.json() };
    };
  };
  try {
    const plain = make(base);
    await plain('login', { email: base.SPARK_OWNER_EMAIL, password: 'correct horse battery' });
    const periods = ['Q1 · Jan–Mar', 'Q2 · Apr–Jun', 'Q3 · Jul–Sep', 'Q4 · Oct–Dec'];
    assert.equal((await plain('suggest', { title: 'Elite engineer', periods })).status, 404);
    const call = make({ ...base, GROQ_API_KEY: 'test-key', SPARK_AI_DAILY_LIMIT: '3' });
    await call('login', { email: base.SPARK_OWNER_EMAIL, password: 'correct horse battery' });
    assert.equal((await call('suggest', { title: '', periods })).status, 400);
    assert.equal((await call('suggest', { title: 'Elite engineer', periods: [] })).status, 400);
    const quarters = await call('suggest', {
      kind: 'periods',
      title: 'Become an elite-level engineer',
      outcome: 'Ship backend and AI projects',
      parent: '',
      periods,
      notes: 'private notes must not travel',
    });
    assert.equal(quarters.status, 200);
    assert.deepEqual(quarters.body.items, [
      'Backend foundations',
      'APIs and databases',
      'AI basics',
      'Ship it',
    ]);
    const asked = sent[0].messages.map((m) => m.content).join('\n');
    assert.match(asked, /Become an elite-level engineer/);
    assert.match(asked, /Q1 · Jan–Mar \| Q2 · Apr–Jun/);
    assert.equal(asked.includes('private notes'), false);
    reply = 'Here you go:\n1. Express routing\n2. Middleware\n- Error handling';
    const items = await call('suggest', { kind: 'items', title: 'Node basics', outcome: '' });
    assert.deepEqual(items.body.items, [
      'Here you go:',
      'Express routing',
      'Middleware',
      'Error handling',
    ]);
    assert.equal((await call('suggest', { kind: 'items', title: 'Node basics' })).status, 200);
    assert.equal(
      (await call('suggest', { kind: 'items', title: 'Node basics' })).status,
      429,
      'the daily AI limit is shared',
    );
  } finally {
    await pg.close();
  }
});
