import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSpark, hashPassword } from './server/spark.mjs';
import { PGlite } from '@electric-sql/pglite';
import { sample, shift, elapsed, logSession, logHabit } from './model.ts';
import { recommend } from './engine.ts';
import { betterSlot, breakdown, focusStats, goalPace, switchClock } from './insights.ts';
import { archive, blank, cloudData, equal, mergeData, readCache, unpack } from './sync.ts';

const today = '2026-12-20';
test('real detour and idle intervals reduce focus; pause and unmeasured time are excluded', () => {
  let active = { start: 0, banked: 0, interruptions: 0 };
  active = switchClock(active, 30000, 'distracted');
  active = switchClock(active, 40000, 'pause');
  active = switchClock(active, 80000, 'focus');
  active = switchClock(active, 95000, 'idle');
  const stats = focusStats([
    { ms: elapsed(active, 100000), focus: breakdown(active, 100000) },
    { ms: 50000 },
  ]);
  assert.deepEqual(stats, {
    net: 45000,
    total: 60000,
    distracted: 10000,
    idle: 5000,
    quality: 75,
    measured: 1,
    unknown: 1,
  });
  assert.equal(focusStats([]).quality, null);
});
test('pace reflects outcomes only, without a projection on sparse data or beyond the due date', () => {
  const s = sample(today);
  const pace = goalPace(s, s.goals[0], today);
  assert.equal(pace.count, 3);
  assert.equal(pace.projectable, true);
  assert.equal(pace.point(shift(pace.goal.date, 1)), null);
  const empty = goalPace(s, s.goals[1], today);
  assert.equal(empty.point(shift(today, 1)), null);
  assert.equal(empty.count, 0);
});
test('wire, cache and portable file have intentionally different privacy boundaries', () => {
  const s = sample(today);
  s.reflections[today] = 'device note';
  s.shared = { [today]: 'opted-in note' };
  s.tasks[0].privateField = 'secret';
  const wire = cloudData(s);
  assert.equal(JSON.stringify(wire).includes('device note'), false);
  assert.equal(JSON.stringify(wire).includes('secret'), false);
  assert.equal(wire.shared[today], 'opted-in note');
  const file = archive.parse({ format: 'SPARK-PORTABLE-1', workspace: s });
  assert.equal('shared' in file.workspace, false);
  assert.equal('reflections' in file.workspace, false);
  assert.equal('active' in file.workspace, false);
  assert.deepEqual(readCache(unpack(1, wire, s.reflections)).db.reflections, s.reflections);
  assert.deepEqual(unpack(0, null).base, blank());
});
test('two offline clients: merge independent rows and day logs, retain deletes, prompt on same record', () => {
  const b = cloudData(sample(today));
  const left = structuredClone(b);
  const right = structuredClone(b);
  left.goals[0].target = 25;
  right.habits[0].name = 'Edited';
  left.tasks.pop();
  left.tasks[0].title = 'Mobile';
  right.tasks[0].title = 'Browser';
  left.log[today][left.habits[0].id].amount = 21;
  right.log[today][right.habits[1].id].amount = 7;
  assert.deepEqual(mergeData(b, left, right).conflicts, ['activity']);
  const { doc } = mergeData(b, left, right, 'account');
  assert.equal(doc.goals[0].target, 25);
  assert.equal(doc.habits[0].name, 'Edited');
  assert.equal(doc.tasks.length, left.tasks.length);
  assert.equal(doc.tasks[0].title, 'Browser');
  assert.equal(doc.log[today][doc.habits[0].id].amount, 21);
  assert.equal(doc.log[today][doc.habits[1].id].amount, 7);
  assert.ok(equal(doc, JSON.parse(JSON.stringify(doc))));
  assert.equal(mergeData(b, left, right, 'device').doc.tasks[0].title, 'Mobile');
});

test('Neon API: owner login, rate limit, compare-and-swap, private exclusions, backups and AI limits', async () => {
  const pg = new PGlite();
  const query = async (text, params = []) => (await pg.query(text, params)).rows;
  const env = {
    SPARK_OWNER_EMAIL: 'owner@example.invalid',
    SPARK_OWNER_PASSWORD_HASH: await hashPassword('correct horse battery'),
    SPARK_SESSION_SECRET: 'x'.repeat(40),
    GROQ_API_KEY: 'test-key-not-real',
    SPARK_AI_DAILY_LIMIT: '2',
  };
  const outbound = [];
  const fakeGroq = async (url, init) => {
    outbound.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization });
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'Start with the recall check.' } }] }),
      {
        status: 200,
      },
    );
  };
  const handle = createSpark({ query, env, fetch: fakeGroq });
  const base = 'http://127.0.0.1:4555/api/spark';
  let cookie = '';
  const call = async (op, body = {}, headers = {}) => {
    const response = await handle(
      new Request(base, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-spark': '1',
          origin: 'http://127.0.0.1:4555',
          ...(cookie ? { cookie } : {}),
          ...headers,
        },
        body: JSON.stringify({ op, ...body }),
      }),
    );
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: response.status, body: await response.json(), setCookie };
  };
  try {
    assert.equal(
      (await createSpark({ query: null, env: {} })(new Request(base, { method: 'POST' }))).status,
      503,
    );
    assert.equal((await call('session')).status, 401);
    assert.equal((await call('session', {}, { origin: 'https://evil.example' })).status, 403);
    assert.equal(
      (await call('login', { email: 'owner@example.invalid', password: 'wrong' })).status,
      401,
    );
    const good = await call('login', {
      email: 'OWNER@example.invalid ',
      password: 'correct horse battery',
    });
    assert.equal(good.status, 200);
    assert.match(good.setCookie, /HttpOnly; SameSite=Strict/);
    assert.equal(good.setCookie.includes('Secure'), false);
    assert.equal(good.body.token, undefined);
    assert.equal(good.body.ai, true);
    assert.deepEqual((await call('pull', { known: -1 })).body, { revision: 0, payload: null });
    const doc = cloudData(sample(today));
    doc.shared[today] = 'Chosen note';
    assert.deepEqual((await call('push', { revision: 0, payload: doc })).body, {
      revision: 1,
      conflict: false,
    });
    assert.deepEqual((await call('push', { revision: 0, payload: blank() })).body, {
      revision: 1,
      conflict: true,
    });
    assert.equal(
      (await call('push', { revision: 1, payload: { ...blank(), reflections: {} } })).status,
      400,
    );
    assert.equal((await call('pull', { known: 1 })).body.payload, null);
    assert.equal((await call('backup', { revision: 1 })).body.ok, true);
    const points = (await call('backups')).body.items;
    assert.deepEqual(
      points.map((p) => p.reason),
      ['manual', 'daily'],
    );
    assert.equal(typeof points[0].saved_at, 'number');
    assert.equal((await call('push', { revision: 1, payload: blank() })).body.revision, 2);
    assert.equal((await call('restore', { id: points[0].id, revision: 1 })).body.conflict, true);
    const restored = (await call('restore', { id: points[0].id, revision: 2 })).body;
    assert.equal(restored.revision, 3);
    assert.equal(restored.payload.goals[0].name, doc.goals[0].name);
    assert.deepEqual(restored.payload.shared, {});
    assert.equal(restored.payload.active, null);
    assert.equal((await call('backups')).body.items[0].reason, 'before restore');
    const leaked = await query(
      `select count(*)::int as n from spark.snapshots where payload ?| array['reflections','shared','active']`,
    );
    assert.equal(leaked[0].n, 0);
    const item = {
      title: 'Test recall · Python',
      reason: 'A fresh question is ready.',
      evidence: 'Observation',
    };
    const answer = await call('coach', {
      intent: 'start',
      items: [item, { title: 'x\u0000y', reason: 'z' }],
      name: 'Rudra',
    });
    assert.equal(answer.body.text, 'Start with the recall check.');
    assert.equal(outbound[0].url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(outbound[0].body.model, 'openai/gpt-oss-20b');
    assert.equal(outbound[0].body.reasoning_effort, 'low');
    assert.equal(JSON.stringify(outbound[0].body).includes('Chosen note'), false);
    assert.equal(JSON.stringify(outbound[0].body).includes('\u0000'), false);
    await call('coach', { items: [item] });
    assert.equal((await call('coach', { items: [item] })).status, 429);
    assert.equal(outbound.length, 2);
    const native = await call('login', {
      email: 'owner@example.invalid',
      password: 'correct horse battery',
      bearer: true,
    });
    assert.match(native.body.token, /^[A-Za-z0-9_-]{43}$/);
    const saved = cookie;
    cookie = '';
    const bearer = {
      authorization: `Bearer ${native.body.token}`,
      origin: 'https://other-device.example',
    };
    assert.equal((await call('session', {}, bearer)).status, 200);
    assert.equal((await call('logout', {}, bearer)).status, 200);
    assert.equal((await call('session', {}, bearer)).status, 401);
    cookie = saved;
    assert.equal((await call('session')).status, 200);
    for (let i = 0; i < 8; i++)
      await call('login', { email: 'owner@example.invalid', password: 'nope' });
    assert.equal(
      (await call('login', { email: 'owner@example.invalid', password: 'correct horse battery' }))
        .status,
      429,
    );
    const other = createSpark({ query, env: { ...env, SPARK_OWNER_EMAIL: 'someone@example.invalid' } });
    const blocked = await other(
      new Request(base, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-spark': '1', 'x-forwarded-for': '10.0.0.9' },
        body: JSON.stringify({
          op: 'login',
          email: 'someone@example.invalid',
          password: 'correct horse battery',
        }),
      }),
    );
    assert.equal(blocked.status, 409);
    await call('logout-all');
    assert.equal((await call('session')).status, 401);
  } finally {
    await pg.close();
  }
});

test('recommendation engine: ranked, explainable, private and grounded in real records', () => {
  const s = sample(today);
  s.reflections[today] = 'secret reflection text';
  s.shared = { [today]: 'shared note text' };
  const before = structuredClone(s);
  const recs = recommend(s, today, today, 1260);
  assert.deepEqual(s, before);
  assert.equal(recs[0].kind, 'check');
  assert.ok(recs.some((r) => r.kind === 'streak' && r.title.includes('3-day Daily walk')));
  assert.ok(recs.some((r) => r.kind === 'pace' && r.title.startsWith('Build a portfolio site')));
  assert.ok(recs.some((r) => r.kind === 'overdue'));
  const serialized = JSON.stringify(recs);
  assert.equal(serialized.includes('secret reflection'), false);
  assert.equal(serialized.includes('shared note'), false);
  for (let i = 1; i < recs.length; i++) assert.ok(recs[i - 1].score >= recs[i].score);
  for (const r of recs) {
    if (r.action.kind === 'check') assert.ok(s.sessions.some((x) => x.id === r.action.id));
    if (r.action.kind === 'mark') assert.ok(s.habits.some((h) => h.id === r.action.id));
    if (r.action.kind === 'task' && r.action.id) assert.ok(s.tasks.some((t) => t.id === r.action.id));
  }
  const drafted = recs.filter((r) => r.action.kind === 'task' && !r.action.id);
  assert.equal(new Set(drafted.map((r) => `${r.action.day}:${r.action.time}`)).size, drafted.length);
  const empty = {
    ...sample(today),
    goals: [],
    habits: [],
    tasks: [],
    sessions: [],
    log: {},
    plans: [],
    steps: [],
  };
  assert.deepEqual(
    recommend(empty, today, today, 600).map((r) => r.id),
    ['start:goal', 'start:habit'],
  );
});

test('recommendation engine: overload, slipping habits, boosters and method experiments need evidence', () => {
  const busy = sample(today);
  busy.tasks.push(
    { ...busy.tasks[2], id: 'late-a', time: 1195, minutes: 185, done: false },
    { ...busy.tasks[2], id: 'late-b', time: 1200, minutes: 60, done: false },
  );
  assert.ok(recommend(busy, today, today, 1190).some((r) => r.kind === 'load'));
  busy.busy[today] = { budget: 60, lead: '', minimums: {}, original: [], proposed: [] };
  assert.equal(
    recommend(busy, today, today, 1190).some((r) => r.kind === 'load'),
    false,
  );

  let s = { ...sample(today), sessions: [], log: {} };
  const walk = s.habits[0];
  for (let i = 1; i <= 28; i++) {
    const date = shift(today, -i);
    const met = i % 2 === 0;
    s = logHabit(s, walk, date, met ? 30 : 5);
    s.sessions.push({
      id: `f${i}`,
      task: `t${i}`,
      title: 'Study',
      goal: 'python',
      date,
      ms: (met ? 70 : 20) * 60000,
      method: 'Other',
      question: '',
      due: shift(date, 1),
      interruptions: 0,
    });
  }
  const boost = recommend(s, today, today, 600).find((r) => r.kind === 'boost');
  assert.equal(boost?.evidence, 'Pattern');
  assert.match(boost.reason, /not proof/);
  const thin = { ...s, log: Object.fromEntries(Object.entries(s.log).slice(0, 8)) };
  assert.equal(
    recommend(thin, today, today, 600).some((r) => r.kind === 'boost'),
    false,
  );

  let slipping = { ...sample(today), log: {} };
  for (let i = 1; i <= 14; i++)
    slipping = logHabit(slipping, walk, shift(today, -i), i > 7 || i === 1 ? 30 : 0);
  assert.ok(
    recommend(slipping, today, today, 600).some(
      (r) => r.kind === 'slip' && r.title.includes('Daily walk'),
    ),
  );

  let trial = { ...sample(today), sessions: [] };
  for (let i = 1; i <= 8; i++) {
    const date = shift(today, -i - 1);
    const problem = i % 2 === 0;
    trial.sessions.push({
      id: `m${i}`,
      task: `x${i}`,
      title: 'Lab',
      goal: 'python',
      date,
      ms: 1800000,
      method: problem ? 'Problem first' : 'Explanation first',
      question: 'Fresh question',
      due: shift(date, 1),
      interruptions: 0,
      checkedOn: shift(date, 1),
      result: problem ? 'Independent' : 'Needed help',
    });
  }
  const method = recommend(trial, today, today, 600).find((r) => r.kind === 'method');
  assert.equal(method?.evidence, 'Experiment');
  assert.match(method.title, /^Problem first/);
});

test('logging a StudyOS session records effort, optional focus rating and a next-day check', () => {
  const s = sample(today);
  const lab = s.tasks.find((t) => t.id === 'lab');
  const rated = logSession(s, {
    day: today,
    task: lab,
    title: '',
    goal: '',
    minutes: 40,
    distracted: 5,
    idle: 0,
    method: 'Problem first',
    question: 'New question',
    done: true,
  });
  const run = rated.sessions.at(-1);
  assert.equal(run.ms, 2400000);
  assert.deepEqual(run.focus, { distracted: 300000, idle: 0, feedback: 'adjusted' });
  assert.equal(run.due, shift(today, 1));
  assert.equal(rated.tasks.find((t) => t.id === 'lab').done, true);
  const other = logSession(s, {
    day: today,
    title: 'Extra reading',
    goal: 'python',
    minutes: 15,
    method: 'Other',
    question: 'ignored',
    done: true,
  });
  assert.equal(other.sessions.at(-1).focus, undefined);
  assert.equal(other.sessions.at(-1).question, '');
  assert.match(other.sessions.at(-1).task, /^log-/);
  assert.deepEqual(other.tasks, s.tasks);
  assert.doesNotThrow(() => cloudData(other));
});

test('coaching moves are proposals with evidence, never a change to a fixed block or busy day', () => {
  const db = sample(today);
  const task = db.tasks.find((t) => t.id === 'design') ?? db.tasks.find((t) => t.goal === 'design');
  assert.ok(task);
  assert.equal(betterSlot(db, task, today, 450), undefined);
  for (let i = 1; i <= 6; i++)
    db.tasks.push({
      ...task,
      id: `recent-${i}`,
      day: shift(today, -i),
      time: i <= 3 ? 600 : 900,
      done: i <= 3,
    });
  const move = betterSlot(db, task, today, 450);
  assert.ok(move && move.time < 720);
  assert.equal(task.time, 870);
  assert.equal(betterSlot(db, { ...task, fixed: true }, today, 450), undefined);
  assert.equal(betterSlot(db, task, today, 900), undefined);
  db.busy[today] = {};
  assert.equal(betterSlot(db, task, today, 450), undefined);
});

test('optional desktop shield: user pairing, site selection, pause and expiry (Chrome API fixture)', async () => {
  const { runInNewContext } = await import('node:vm');
  const event = () => ({
    addListener(fn) {
      this.fn = fn;
    },
  });
  const state = {};
  let rules = [];
  let alarm;
  const chrome = {
    storage: {
      session: {
        get: async () => state,
        set: async (obj) => Object.assign(state, obj),
        remove: async (key) => {
          delete state[key];
        },
      },
    },
    declarativeNetRequest: {
      getSessionRules: async () => rules,
      updateSessionRules: async ({ addRules = [], removeRuleIds = [] }) => {
        rules = rules.filter((rule) => !removeRuleIds.includes(rule.id)).concat(addRules);
      },
    },
    alarms: {
      onAlarm: event(),
      get: async () => alarm,
      clear: async () => {
        alarm = undefined;
      },
      create: async (name, options) => {
        alarm = { name, ...options };
      },
    },
    action: { onClicked: event(), setBadgeText: async () => {} },
    runtime: { onMessage: event() },
    scripting: { executeScript: async () => [{ result: true }] },
    tabs: { onRemoved: event(), onUpdated: event(), sendMessage: async () => {} },
  };
  runInNewContext(readFileSync('focus-guard/guard.js', 'utf8'), { URL, chrome });
  const tab = { id: 7, url: 'https://spark.example.invalid/' };
  const send = (sites) =>
    new Promise((resolve) =>
      chrome.runtime.onMessage.fn(
        { kind: 'SPARK_GUARD_SET', until: Date.now() + 300000, sites },
        { tab, frameId: 0, origin: new URL(tab.url).origin },
        resolve,
      ),
    );
  assert.equal((await send(['Instagram'])).ready, false);
  await chrome.action.onClicked.fn(tab);
  assert.equal((await send(['Instagram', 'YouTube', 'Unknown'])).count, 2);
  assert.ok(
    rules.every((r) => r.action.type === 'block' && r.condition.resourceTypes[0] === 'main_frame'),
  );
  assert.ok(alarm.when > Date.now());
  await send([]);
  assert.equal(rules.length, 0);
  await send(['Instagram']);
  const elapsed = alarm;
  alarm = undefined;
  chrome.alarms.onAlarm.fn(elapsed);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(rules.length, 0);
  await send(['YouTube']);
  chrome.tabs.onRemoved.fn(tab.id);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(rules.length, 0);
});

if (process.env.SPARK_BROWSER_TEST === '1') {
  test('mobile focus music, live interruptions, feedback and coach actions', async () => {
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 875 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
    const see = (text) => page.getByText(text, { exact: true }).first().waitFor();
    try {
      await page.addInitScript(() => {
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          window.testAudio = this;
          return play.call(this);
        };
      });
      await page.goto('http://127.0.0.1:4381/');
      // SPARK's own timer; timing in StudyOS is the default.
      await click('Settings');
      await click('SPARK timer');
      await click('Close');
      await click('Home mode');
      await click('Focus');
      await click('Start focus');
      await click('Start timer');
      await click('Play music');
      await page.waitForFunction(() => window.testAudio?.currentTime > 0);
      await click('Log interruption');
      await click('Back to focus');
      await click('Idle');
      await click('End idle time');
      await click('Pause');
      await page.waitForFunction(() => window.testAudio?.paused);
      await click('Finish');
      await click('Adjust time');
      const idle = page.getByLabel('Idle · mm:ss', { exact: true });
      await idle.fill('12:99');
      assert.equal(await page.getByRole('button', { name: 'Save effort only' }).isDisabled(), true);
      await idle.fill('00:00');
      await click('Save effort only');
      await click('Review');
      await click('Focus details');
      await see('Distracted');
      await click('Coach Build a portfolio site');
      await click('Ask coach');
      await click('Where do I start?');
      await page.getByText(/Start with five minutes/).waitFor();
      await click('Dismiss recommendation');
      await click('Show recommendation');
      await click('Explain pace');
      await page
        .getByText(/The graph caps extreme gaps/)
        .first()
        .waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  test('warm dashboard: search, theme transition, reduced motion, habit widget, clock, recommendations, session log and reload', async () => {
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({
      viewport: { width: 1450, height: 960 },
      reducedMotion: 'no-preference',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(6000);
    const click = async (name) => page.getByRole('button', { name, exact: true }).first().click();
    const scheme = async (value) =>
      page.waitForFunction((next) => document.documentElement.style.colorScheme === next, value);
    try {
      await page.goto('http://127.0.0.1:4381/');
      await scheme('light');
      await page.getByRole('button', { name: 'Search SPARK OS' }).first().waitFor();
      // The full session log on the home card belongs to SPARK-timer mode.
      await click('Settings');
      await click('SPARK timer');
      await click('Close');
      await page.waitForTimeout(150);
      await page.keyboard.press('Control+k');
      await page.getByLabel('Find in workspace', { exact: true }).fill('portfolio card');
      await click('Open Build a portfolio card');
      assert.equal(
        await page.getByLabel('Activity name', { exact: true }).inputValue(),
        'Build a portfolio card',
      );
      await click('Close');
      await click('Today');
      await click('Collapse sidebar');
      await click('Expand sidebar');
      await page.evaluate(() => {
        window.sparkDidAnimate = false;
        document.addEventListener('animationstart', (event) => {
          if (event.pseudoElement?.includes('view-transition')) window.sparkDidAnimate = true;
        });
      });
      await click('Toggle theme');
      await scheme('dark');
      await page.waitForFunction(
        () =>
          window.sparkDidAnimate ||
          document.getAnimations().some((a) => a.animationName?.includes('view-transition')),
      );
      await page.waitForTimeout(550);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await scheme('dark');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await click('Toggle theme');
      await scheme('light');
      assert.equal(
        await page.evaluate(() =>
          document.getAnimations().some((a) => a.animationName?.includes('view-transition')),
        ),
        false,
      );
      await click('Home mode');
      await click('Focus');
      await click('Add 5 min to Daily walk');
      await page.getByText('23/30 min').first().waitFor();
      await click('Next quote');
      await click('Take check: Test recall · Python · Lists');
      await page
        .getByText(/reorder level|first and last name/)
        .first()
        .waitFor();
      await click('Close');
      await click('Dismiss Test recall · Python · Lists');
      await click('Show 1 dismissed');
      await page.getByRole('button', { name: 'Take check: Test recall · Python · Lists' }).waitFor();
      await click('Log a study session');
      await page.getByLabel('Minutes studied', { exact: true }).fill('40');
      await page.getByLabel('Distracted min · optional', { exact: true }).fill('5');
      await click('Log effort only');
      await page.getByText(/Session logged · check on/).waitFor();
      await page.waitForTimeout(400);
      assert.equal(await page.getByText('Focus timer', { exact: true }).count(), 0);
      await click('Settings');
      await click('Dark');
      await scheme('dark');
      await page.getByLabel('Greeting name · this device', { exact: true }).fill('Demo');
      await click('Save routine');
      await page.getByText(/^Good .*, Demo$/).waitFor();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await scheme('dark');
      await page.getByText(/^Good .*, Demo$/).waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
