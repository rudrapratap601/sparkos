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
  assert.equal(upgraded.version, 2);
  assert.deepEqual(upgraded.categories, startingCategories());
  assert.deepEqual(upgraded.plans, []);
  assert.equal(upgrade(upgrade(v1)).version, 2);
  assert.equal(
    readArchive({
      format: 'SPARK-PORTABLE-1',
      workspace: { ...v1, shared: undefined, active: undefined },
    }).workspace.version,
    2,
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

test('the API refuses a version 1 save once the workspace holds version 2 data', async () => {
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
    const v2 = cloudData(sample('2026-12-20'));
    const v1 = structuredClone(v2);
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
    assert.deepEqual((await call('push', { revision: 2, payload: v1 })).body, {
      revision: 2,
      conflict: true,
    });
    const extra = { ...v2, surprise: true };
    assert.equal((await call('push', { revision: 2, payload: extra })).status, 400);
    const pulled = await call('pull', { known: -1 });
    assert.equal(pulled.body.payload.version, 2);
    assert.equal(pulled.body.payload.plans.length, v2.plans.length);
  } finally {
    await pg.close();
  }
});
