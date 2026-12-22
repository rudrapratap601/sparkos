// Habit history import, chapters and journey, and the new roadmap edits (move, duplicate, undo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { logHabit, sample, shift } from './model.ts';
import {
  applyImport,
  defaultChoice,
  fitsColumn,
  importsIn,
  parseCsv,
  planImport,
  readHistory,
  undoImport,
} from './history.ts';
import {
  chapterSummary,
  closeChapter,
  currentGoals,
  currentHabits,
  direction,
  milestones,
  monthlyTrends,
  niceSteps,
  removeChapter,
  reopenChapter,
} from './journey.ts';
import {
  applyUndo,
  checklistProgress,
  duplicatePlan,
  itemFocus,
  moveTree,
  progressOf,
  roadmapProblems,
  undoFor,
} from './roadmap.ts';
import { cloudData, mergeData, upgrade } from './sync.ts';
import { recommend } from './engine.ts';

const CSV = [
  'Date,Walk (minutes),Naam jaap (repetitions),Study (hours),Sleep (hours)',
  '2026-12-01,30,2121,3.5,7.5',
  '2026-12-02,NO,2000,3.45,7.75',
  '2026-12-03,UNKNOWN,"2,500",NO,8',
  '2026-12-04,45,2200,25,7.25',
  '2026-12-04,10,10,1,1',
  'not-a-date,1,1,1,1',
  '2026-12-05,600,2100,2,7',
].join('\r\n');

test('CSV: quotes, commas inside quotes, CRLF and a byte-order mark', () => {
  assert.deepEqual(parseCsv('\uFEFFa,"b,c","d ""e"""\r\n1,2,3\n'), [
    ['a', 'b,c', 'd "e"'],
    ['1', '2', '3'],
  ]);
});

test('history preview: NO is zero, UNKNOWN is empty, h.mm values are held, odd rows reported', () => {
  const db = { ...sample('2026-12-20'), habits: [], log: {} };
  const history = readHistory(CSV, db, '2026-12-20');
  assert.equal(history.rows, 5);
  assert.equal(history.first, '2026-12-01');
  assert.equal(history.last, '2026-12-05');
  assert.equal(history.problems.length, 2, history.problems.join('\n'));
  const [walk, naam, study, sleep] = history.columns;
  assert.equal(walk.unit, 'min');
  assert.deepEqual(
    walk.cells.map((cell) => [cell.kind, cell.amount]),
    [
      ['value', 30],
      ['zero', 0],
      ['missing', undefined],
      ['value', 45],
      ['unusual', 600],
    ],
  );
  assert.equal(naam.unit, 'repetitions');
  assert.equal(naam.cells[2].kind, 'invalid', '"2,500" is not a plain number');
  assert.ok(study.hours);
  assert.deepEqual(
    study.cells.map((cell) => cell.kind),
    ['value', 'ambiguous', 'zero', 'invalid', 'value'],
  );
  assert.equal(study.cells[0].amount, 210);
  assert.equal(study.cells[1].amount, 207, '3.45 hours');
  assert.equal(study.cells[1].clock, 225, '3 h 45 min');
  assert.equal(sleep.cells[1].kind, 'value', '7.75 can only be decimal hours');
  assert.equal(sleep.cells[3].kind, 'ambiguous', '7.25 could be 7 h 15 min or 7 h 25 min');
  assert.throws(() => readHistory('Name,Walk\nx,1', db, '2026-12-20'), /date/);
});

test('history import: new habits, kept days, held values, no doubles on re-import, undo keeps edits', () => {
  const base = sample('2026-12-20');
  const db = {
    ...base,
    habits: [{ id: 'walk', name: 'Walk', unit: 'min', target: 30, minimum: 10, minutes: 10 }],
    log: { '2026-12-01': { walk: { amount: 5, usual: 30, minimum: 10, unit: 'min' } } },
  };
  const history = readHistory(CSV, db, '2026-12-20');
  assert.equal(history.columns[0].match, 'walk', 'same name and a minute unit');
  assert.equal(
    fitsColumn(history.columns[1], db.habits[0]),
    false,
    'minutes never take repetitions',
  );
  const choices = history.columns.map(defaultChoice);
  choices[2] = { ...choices[2], ambiguous: 'clock' };
  const plan = planImport(db, history, choices, 'import-a');
  assert.equal(plan.habits.length, 3, 'Naam jaap, Study and Sleep are new');
  assert.equal(plan.kept, 1, 'the walk already logged on 1 Dec stays');
  const after = applyImport(db, plan);
  assert.equal(after.log['2026-12-01'].walk.amount, 5);
  assert.equal(after.log['2026-12-02'].walk.amount, 0, 'NO is a zero entry');
  assert.equal(after.log['2026-12-03'].walk, undefined, 'UNKNOWN stays empty');
  assert.equal(after.log['2026-12-05'].walk, undefined, 'the unusual 600 is held');
  assert.equal(after.log['2026-12-02']['import-a-3'].amount, 225, '3.45 read as 3 h 45 min');
  assert.equal(after.log['2026-12-04']['import-a-4'], undefined, 'ambiguous sleep is held');
  assert.equal(after.log['2026-12-02'].walk.src, 'import-a');
  const again = planImport(
    after,
    history,
    choices.map((c, i) => ({ ...c, into: i === 0 ? 'walk' : `import-a-${i + 1}` })),
    'import-b',
  );
  assert.equal(again.entries.length, 0, 'a second import adds nothing that is already there');
  const edited = logHabit(
    after,
    after.habits.find((h) => h.id === 'import-a-2'),
    '2026-12-01',
    3000,
  );
  assert.equal(
    edited.log['2026-12-01']['import-a-2'].src,
    undefined,
    'your own value loses the import mark',
  );
  const listed = importsIn(edited);
  assert.equal(listed[0].id, 'import-a');
  const undone = undoImport(edited, 'import-a');
  assert.equal(undone.log['2026-12-01']['import-a-2'].amount, 3000, 'edited values stay');
  assert.equal(undone.log['2026-12-02']?.walk, undefined);
  assert.equal(undone.log['2026-12-01'].walk.amount, 5);
  assert.deepEqual(
    undone.habits.map((h) => [h.id, h.src]),
    [
      ['walk', undefined],
      ['import-a-2', undefined],
    ],
    'Naam jaap stays as an ordinary habit because it has your entry; the others go',
  );
});

test('chapters: closing archives what is not carried forward, history and summaries stay', () => {
  const day = '2026-12-20';
  let db = sample(day);
  db = {
    ...db,
    goals: db.goals.map((g) => ({ ...g, chapter: 'sem4' })),
    habits: db.habits.map((h) => ({ ...h, chapter: 'sem4' })),
    chapters: [{ id: 'sem4', name: 'Semester 4', start: shift(day, -30) }],
  };
  const before = chapterSummary(db, db.chapters[0], day);
  assert.equal(before.goals.length, 2);
  const closed = closeChapter(db, 'sem4', {
    carry: ['walk'],
    into: { id: 'sem5', name: 'Semester 5', start: day },
    today: day,
  });
  const sem4 = closed.chapters.find((c) => c.id === 'sem4');
  assert.equal(sem4.closed, true);
  assert.equal(sem4.end, day);
  assert.deepEqual(
    currentHabits(closed).map((h) => h.id),
    ['walk'],
  );
  assert.equal(closed.habits.find((h) => h.id === 'walk').chapter, 'sem5');
  assert.deepEqual(currentGoals(closed), [], 'semester goals are archived');
  assert.deepEqual(closed.log, db.log, 'history is untouched');
  const after = chapterSummary(closed, sem4, day);
  assert.deepEqual(
    after.goals.map((g) => g.done),
    before.goals.map((g) => g.done),
  );
  const titles = (s) =>
    recommend(s, day, day, 600)
      .map((r) => r.title)
      .join(' | ');
  assert.match(titles(db), /portfolio/, 'an open chapter goal gets recommendations');
  assert.doesNotMatch(titles(closed), /portfolio/, 'an archived goal does not');
  const reopened = reopenChapter(closed, 'sem4');
  assert.equal(currentGoals(reopened).length, 2);
  const removed = removeChapter(closed, 'sem4');
  assert.equal(
    removed.goals.every((g) => !g.chapter),
    true,
    'goals simply leave the chapter',
  );
});

test('trends and milestones: monthly rows, no trend without earlier data, streak dates', () => {
  const day = '2026-12-20';
  const db = { ...sample(day), log: {} };
  for (let i = 0; i < 40; i++) {
    const date = shift('2026-11-01', i);
    if (date > day) break;
    db.log[date] = { walk: { amount: 30, usual: 30, minimum: 10, unit: 'min' } };
  }
  const rows = monthlyTrends(db, day, 12);
  assert.equal(rows.length, 12);
  assert.equal(rows.at(-1).month, '2026-12');
  assert.equal(rows.at(-2).habits.walk.met, 30);
  assert.equal(
    direction(rows.map((r) => r.habits.walk?.met ?? 0)),
    null,
    'nothing before November',
  );
  assert.equal(direction([10, 10, 10, 20, 20, 20]), 'up');
  assert.equal(direction([20, 20, 20, 10, 10, 10]), 'down');
  assert.deepEqual(niceSteps(1624, 10), { below: 1000, above: 2000 });
  const list = milestones(db, day);
  const thirty = list.find((m) => m.id === 'streak:walk:30');
  assert.equal(thirty.reached, true);
  assert.equal(thirty.when, '2026-11-30');
  assert.equal(list.find((m) => m.id === 'streak:walk:100').reached, false);
});

test('roadmap edits: move with sub-plans, duplicate, undo by id, weighted checklists, frozen goals', () => {
  const day = '2027-01-12';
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
  let db = {
    ...sample(day),
    plans: [
      plan({ id: 'y', level: 'year', period: '2027' }),
      plan({ id: 'q1', level: 'quarter', period: '2027-Q1', parent: 'y' }),
      plan({ id: 'jan', level: 'month', period: '2027-01', parent: 'q1' }),
      plan({ id: 'w1', level: 'week', period: '2027-W01', parent: 'jan' }),
      plan({ id: 'w4', level: 'week', period: '2027-W04', parent: 'jan' }),
    ],
    steps: [
      { id: 's1', plan: 'w1', text: 'Monday item', done: true, order: 0, day: '2027-01-04' },
      { id: 's2', plan: 'w4', text: 'Plain item', done: false, order: 0 },
    ],
  };
  // January (W1–W4) to February (W5–W8): each week keeps its position, days keep their weekday.
  const moved = moveTree(db, 'jan', '2027-02');
  assert.deepEqual(roadmapProblems(moved), []);
  const where = (id) => moved.plans.find((p) => p.id === id).period;
  assert.deepEqual([where('jan'), where('w1'), where('w4')], ['2027-02', '2027-W05', '2027-W08']);
  assert.equal(moved.steps.find((s) => s.id === 's1').day, '2027-02-01', 'still a Monday');
  // To March (W9–W13): fine; to a four-week month a fifth week would land in its last week.
  assert.equal(moveTree(db, 'q1', '2027-Q2').plans.find((p) => p.id === 'jan').period, '2027-04');
  const undo = undoFor(db, moved);
  const later = {
    ...moved,
    steps: [...moved.steps, { id: 'new', plan: 'w4', text: 'Added later', done: false, order: 1 }],
  };
  const back = applyUndo(later, undo);
  assert.equal(back.plans.find((p) => p.id === 'jan').period, '2027-01');
  assert.equal(back.steps.find((s) => s.id === 's1').day, '2027-01-04');
  assert.ok(
    back.steps.some((s) => s.id === 'new'),
    'an edit made after the move survives its undo',
  );
  let n = 0;
  const copy = duplicatePlan(db, 'jan', () => `copy-${n++}`);
  assert.deepEqual(roadmapProblems(copy.db), []);
  assert.equal(copy.copy.title, 'jan (copy)');
  assert.equal(copy.db.plans.length, 8);
  assert.ok(copy.db.steps.filter((s) => s.id.startsWith('copy-')).every((s) => !s.done));
  const removed = applyUndo(copy.db, undoFor(db, copy.db));
  assert.equal(removed.plans.length, 5);
  assert.equal(
    checklistProgress([
      { id: 'a', plan: 'w', text: 'a', done: true, order: 0, minutes: 90 },
      { id: 'b', plan: 'w', text: 'b', done: false, order: 1, minutes: 30 },
    ]),
    0.75,
  );
  assert.equal(
    checklistProgress([
      { id: 'a', plan: 'w', text: 'a', done: true, order: 0 },
      { id: 'b', plan: 'w', text: 'b', done: false, order: 1 },
    ]),
    0.5,
  );
  // A plan following a goal keeps the progress it had when its period ended.
  db = {
    ...db,
    goals: [{ ...db.goals[1], id: 'g', metric: 'Actions', target: 4 }],
    tasks: [
      { ...db.tasks[0], id: 't1', goal: 'g', day: '2027-01-05', done: true },
      { ...db.tasks[0], id: 't2', goal: 'g', day: '2027-02-10', done: true },
    ],
    plans: [plan({ id: 'goaljan', level: 'month', period: '2027-01', basis: 'goal', goal: 'g' })],
    steps: [],
  };
  assert.equal(progressOf(db, '2027-03-01')(db.plans[0]), 0.25, 'only January counts');
  const focus = itemFocus({
    tasks: [{ ...db.tasks[0], id: 'block', item: 'i1' }],
    sessions: [
      { ...sample(day).sessions[0], id: 'x', task: 'block', ms: 30 * 60000, focus: undefined },
      {
        ...sample(day).sessions[0],
        id: 'y',
        task: 'other',
        item: 'i1',
        ms: 15 * 60000,
        focus: undefined,
      },
    ],
  });
  assert.deepEqual(focus.get('i1'), { minutes: 45, sessions: 2 });
});

test('version 4: older data gains chapters and starting icons; chapters merge across devices', () => {
  const v3 = { ...cloudData(sample('2026-12-20')), version: 3 };
  delete v3.chapters;
  v3.categories = v3.categories.map(({ icon, ...rest }) => rest);
  const upgraded = upgrade(v3);
  assert.equal(upgraded.version, 4);
  assert.deepEqual(upgraded.chapters, []);
  assert.deepEqual(
    upgraded.categories.map((c) => c.icon),
    ['Code', 'Cap', 'Heart'],
  );
  const base = cloudData(sample('2026-12-20'));
  const phone = structuredClone(base);
  const desk = structuredClone(base);
  phone.chapters.push({ id: 'intern', name: 'Internship', start: '2026-12-20' });
  desk.chapters = desk.chapters.map((c) => ({ ...c, name: 'Semester 4 (BCA)' }));
  const { doc, conflicts } = mergeData(base, phone, desk);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(doc.chapters.map((c) => c.name).sort(), ['Internship', 'Semester 4 (BCA)']);
});
