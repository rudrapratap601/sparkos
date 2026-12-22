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
  v1.version = 1;
  const upgraded = unpack(4, v1).db;
  assert.equal(upgraded.version, 3);
  assert.deepEqual(upgraded.categories, startingCategories());
  assert.deepEqual(upgraded.plans, []);
  assert.equal(upgrade(upgrade(v1)).version, 3);
  assert.equal(upgrade({ ...upgraded, version: 2 }).version, 3);
  assert.equal(
    readArchive({
      format: 'SPARK-PORTABLE-1',
      workspace: { ...v1, shared: undefined, active: undefined },
    }).workspace.version,
    3,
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
    const v3 = cloudData(sample('2026-12-20'));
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
    assert.deepEqual((await call('push', { revision: 3, payload: v2 })).body, {
      revision: 3,
      conflict: true,
    });
    assert.deepEqual((await call('push', { revision: 3, payload: v1 })).body, {
      revision: 3,
      conflict: true,
    });
    const extra = { ...v3, surprise: true };
    assert.equal((await call('push', { revision: 3, payload: extra })).status, 400);
    const pulled = await call('pull', { known: -1 });
    assert.equal(pulled.body.payload.version, 3);
    assert.equal(pulled.body.payload.plans.length, v3.plans.length);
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
