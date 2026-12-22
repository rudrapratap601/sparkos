import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  acceptBusy,
  agenda,
  busyProposal,
  calendarMove,
  draftSlots,
  slotError,
  occurrences,
  locked,
  compareMethods,
  complete,
  elapsed,
  logHabit,
  markFor,
  modeFor,
  pending,
  progress,
  sample,
  score,
  shift,
  validDate,
} from './model.ts';

const day = '2026-12-20';
const tomorrow = shift(day, 1);

test('local calendar days handle year ends, leap days and invalid dates', () => {
  assert.equal(shift('2026-12-31', 1), '2027-01-01');
  assert.equal(shift('2028-02-28', 1), '2028-02-29');
  assert.equal(validDate('2026-02-30'), false);
});

test('manual modes, weekly evening, and seasonal wake-up changes', () => {
  const s = sample(day);
  const at = (time, pin = 'Auto') => modeFor(s, day, day, new Date(`${day}T${time}:00`), pin);
  assert.equal(at('09:00'), 'Morning');
  assert.equal(at('11:00'), 'Focus');
  assert.equal(at('22:00'), 'Weekly');
  s.weekly = 3;
  s.wake = 6 * 60;
  assert.equal(at('09:00'), 'Focus');
  assert.equal(at('22:00'), 'Evening');
  assert.equal(at('10:00', 'Weekly'), 'Weekly');
});

test('completing a responsibility cannot inflate either goal', () => {
  const s = sample(day);
  const before = s.goals.map((g) => progress(s, g, day));
  s.tasks.find((t) => t.id === 'food').done = true;
  assert.deepEqual(
    s.goals.map((g) => progress(s, g, day)),
    before,
  );
});

test('a zero habit entry is different from no entry', () => {
  const s = sample(day);
  const habit = s.habits[0];
  const empty = logHabit(s, habit, day, null);
  const zero = logHabit(empty, habit, day, 0);
  assert.equal(markFor(empty, habit, day).logged, false);
  assert.equal(markFor(zero, habit, day).logged, true);
  assert.equal(markFor(zero, habit, day).met, false);
});

test('busy-day proposal is reversible until accepted, reserves only remaining minutes, and keeps commitments', () => {
  const s = sample(day);
  const less = logHabit(s, s.habits[0], day, 4);
  assert.equal(markFor(less, s.habits[0], day).amount, 4);
  assert.equal(markFor(less, s.habits[2], day).amount, 5);
  const before = structuredClone(less);
  const proposed = busyProposal(less, day, 31, 'lab');
  assert.deepEqual(less, before);
  assert.equal(proposed.reserved, 6);
  assert.equal(proposed.conflict, '');
  const accepted = acceptBusy(less, day, proposed);
  assert.equal(accepted.tasks.find((t) => t.id === 'lab').minutes, 25);
  assert.equal(accepted.tasks.find((t) => t.id === 'bio').day, tomorrow);
  assert.deepEqual(
    accepted.tasks.filter((t) => t.fixed),
    s.tasks.filter((t) => t.fixed),
  );
  const done = logHabit(accepted, s.habits[0], day, 10);
  assert.equal(markFor(done, s.habits[0], day).met, true);
  assert.equal(markFor(done, s.habits[0], day).full, false);
  assert.equal(markFor(done, s.habits[0], tomorrow).target, 30);
});

test('a protected conflict blocks acceptance instead of erasing minimums', () => {
  const s = sample(day);
  const plan = busyProposal(s, tomorrow, 5, '');
  assert.equal(plan.reserved, 13);
  assert.ok(plan.conflict);
  assert.equal(acceptBusy(s, tomorrow, plan), s);
});

test('a deferred task does not overlap a fixed slot tomorrow', () => {
  const s = sample(day);
  s.tasks.push({ ...s.tasks.find((t) => t.id === 'bio'), id: 'booking', fixed: true, day: tomorrow });
  const revised = acceptBusy(s, day, busyProposal(s, day, 25, 'lab'));
  assert.equal(revised.tasks.find((t) => t.id === 'bio').day, tomorrow);
  const slots = agenda(revised, tomorrow);
  assert.equal(slots.length, 2);
  assert.ok(slots[1].time >= slots[0].time + slots[0].minutes);
});

test('pausing survives a restart and a repeated finish records once', () => {
  const s = sample(day);
  const task = s.tasks.find((t) => t.id === 'lab');
  s.active = {
    id: 'test',
    task,
    method: 'Problem first',
    question: 'Try a similar problem',
    start: 1000,
    banked: 9000,
    interruptions: 0,
    goalMinutes: 5,
  };
  assert.equal(elapsed(s.active, 11000), 19000);
  s.active = { ...s.active, start: null, banked: 19000 };
  const restored = JSON.parse(JSON.stringify(s));
  const finished = complete(restored, 'test', 211000, false, 'A fresh question');
  const twice = complete(finished, 'test', 212000, true, 'Another question');
  assert.equal(twice.sessions.length, s.sessions.length + 1);
  assert.equal(twice.sessions.at(-1).ms, 19000);
  assert.equal(twice.tasks.find((t) => t.id === 'lab').done, false);
  assert.equal(pending(twice, tomorrow)[0].id, 'test');
  assert.equal(
    pending(twice, day).some((r) => r.id === 'test'),
    false,
  );
});

test('a skipped or late check is never scored incorrect; editing a result does not duplicate it', () => {
  const s = sample(day);
  s.sessions = [s.sessions.find((r) => r.id === 's1')];
  const before = score(s, 's1', shift(day, -1), 'Independent');
  assert.equal(before.sessions[0].result, undefined);
  const skipped = score(s, 's1', day, 'Not measured');
  assert.deepEqual(compareMethods(skipped, day, 'Problem first'), {
    valid: 0,
    independent: 0,
    other: 1,
  });
  const assessed = score(skipped, 's1', day, 'Needed help');
  assert.deepEqual(compareMethods(assessed, day, 'Problem first'), {
    valid: 1,
    independent: 0,
    other: 0,
  });
  const corrected = score(assessed, 's1', day, 'Independent');
  assert.equal(progress(corrected, s.goals[0], day), 1);
  assert.equal(corrected.sessions.length, 1);
  const late = score(s, 's1', tomorrow, 'Independent');
  assert.equal(compareMethods(late, tomorrow, 'Problem first').valid, 0);
});

// These optional end-to-end tests require the local preview and an installed Chrome.
// The floating bars hide while the page scrolls down and leave the accessibility tree.
// Like a person, scroll up a little to bring them back before pressing a bar button.
async function press(page, name) {
  const target = page.getByRole('button', { name, exact: true }).first();
  if (!(await target.count())) {
    await page.evaluate(() =>
      document.querySelector('[data-testid="main-scroll"]')?.scrollBy({ top: -480 }),
    );
  }
  await target.click();
}
if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  for (const [width, height] of [
    [1440, 950],
    [390, 844],
  ]) {
    test(
      `browser at ${width}px: edits, focus, offline reopen, next-day review and note privacy`,
      { timeout: 60000 },
      async () => {
        const browser = await chromium.launch({ channel: 'chrome', headless: true });
        const base = 'http://127.0.0.1:4381';
        try {
          const context = await browser.newContext({ viewport: { width, height } });
          const page = await context.newPage();
          page.setDefaultTimeout(5000);
          const errors = [];
          const away = [];
          page.on('pageerror', (err) => errors.push(err.message));
          page.on('request', (req) => {
            if (req.url().startsWith('http') && new URL(req.url()).origin !== base)
              away.push(req.url());
          });
          const click = (name) => press(page, name);
          const field = (label) => page.getByLabel(label, { exact: true }).first();
          const see = (text) =>
            page.getByText(text, { exact: true }).first().waitFor({ state: 'visible' });
          const offline = async () => {
            await page.waitForTimeout(250);
            await context.setOffline(true);
            await page.reload({ waitUntil: 'domcontentloaded' });
          };
          await page.goto(base);
          await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
          // This flow covers SPARK's own timer; timing in StudyOS is the default.
          await click('Settings');
          await click('SPARK timer');
          await click('Close');
          await click('Home mode');
          await click('Focus');
          await see('Start focus');
          await click('Plan');
          await click('Busy day');
          await field('Free minutes available').fill('25');
          await click('Accept busy day');
          await see('Busy day · minimums protected');
          await click('Track');
          await click('Log Daily walk');
          await field('Daily walk · total min').fill('23');
          await click('Save log');
          await click('Review');
          await click('Write a reflection');
          await page.locator('textarea').first().fill('Example note for the offline test');
          await click('Save reflection');
          await click('Today');
          await click('Start focus');
          await click('Start timer');
          await click('Log interruption');
          await click('Pause');
          await see('Resume');
          await offline();
          await see('Resume');
          await click('Finish');
          await click('Save effort only');
          await click('Review');
          await click('View reflection');
          assert.equal(
            await page.locator('textarea').first().inputValue(),
            'Example note for the offline test',
          );
          await click('Close');
          await click('Next day');
          await click('Take check');
          await page
            .getByText(/reorder level/)
            .first()
            .waitFor({ state: 'visible' });
          await click('Independent');
          await click('Save result');
          await click('Goals');
          await see('4 / 8 independent checks');
          await click('Back to today');
          await click('Track');
          await page
            .getByText(/23 \/ 10 min/)
            .first()
            .waitFor({ state: 'visible' });
          await click('Plan');
          await click('Add scheduled activity');
          await click('Responsibility');
          await field('Activity name').fill('Appointment test');
          await click('Save activity');
          await see('Appointment test');
          await click('Settings');
          await field('Wake · 24h').fill('06:45');
          await click('Save routine');
          await offline();
          await click('Plan');
          await see('Appointment test');
          await page
            .getByText(/6:45 AM/)
            .first()
            .waitFor({ state: 'visible' });
          assert.deepEqual(errors, []);
          assert.deepEqual(away, []);
        } finally {
          await browser.close();
        }
      },
    );
  }
}

test('calendar snaps to quarters, keeps lengths, and limits resizes to the same day', () => {
  const s = sample(day);
  const lab = s.tasks.find((t) => t.id === 'lab');
  const moved = calendarMove(lab, tomorrow, 30, false);
  assert.equal(moved.day, tomorrow);
  assert.equal(moved.time, 630);
  assert.equal(moved.minutes, 25);
  const longer = calendarMove(moved, day, 30, true);
  assert.equal(longer.day, tomorrow);
  assert.equal(longer.minutes, 60);
  assert.equal(calendarMove(lab, day, -1800, true).minutes, 15);
  assert.equal(calendarMove(lab, day, 1700, true).minutes, 1440 - lab.time);
  assert.equal(
    locked(
      s,
      s.tasks.find((t) => t.id === 'food'),
    ),
    true,
  );
  assert.equal(
    locked(
      s,
      s.tasks.find((t) => t.id === 'notes'),
    ),
    true,
  );
  assert.equal(locked(s, lab), false);
});

test('time conflicts include completed blocks, hidden categories and overnight boundaries', () => {
  const s = sample(day);
  const err = (time, minutes) => slotError(s.tasks, { day, time, minutes }, 'lab');
  assert.match(err(520, 10), /lecture/);
  assert.match(err(1075, 15), /groceries/);
  assert.ok(err(1425, 30));
  assert.equal(err(1050, 30), '');
  assert.equal(err(1410, 30), '');
});

test('week draft is temporary, stays in routine and skips busy or past days', () => {
  const s = sample(day);
  s.busy[tomorrow] = { minimums: {}, original: [], proposed: [], budget: 20, lead: '' };
  const original = structuredClone(s);
  const items = draftSlots(s, [shift(day, -1), day, tomorrow, shift(day, 2), shift(day, 3)], day, 720);
  assert.deepEqual(s, original);
  assert.ok(items.length >= 2);
  for (const item of items) {
    assert.ok(item.day > tomorrow);
    assert.ok(item.time >= s.wake && item.time + item.minutes <= s.bed);
    assert.equal(slotError([...items, ...s.tasks], item, item.id), '');
    assert.equal(item.done, false);
    assert.ok(s.goals.some((g) => g.id === item.goal));
  }
});

test('repeats have independent identities and cross weekends or year boundaries', () => {
  const t = { ...sample(day).tasks[2], day: '2026-12-25' };
  const weekdays = occurrences(t, 'Weekdays', 3);
  assert.deepEqual(
    weekdays.map((u) => u.day),
    ['2026-12-25', '2026-12-28', '2026-12-29'],
  );
  assert.equal(new Set(weekdays.map((u) => u.id)).size, 3);
  assert.equal(occurrences(t, 'Weekly', 2)[1].day, '2027-01-01');
  assert.equal(occurrences(t, 'Daily', 3).length, 3);
  assert.equal(occurrences(t, 'Once', 9).length, 1);
});

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  const base = 'http://127.0.0.1:4381/';
  const button = (page, name) => press(page, name);
  const field = (page, label) => page.getByLabel(label, { exact: true }).first();
  async function workspace(browser, touch = false) {
    const context = await browser.newContext({
      viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 920 },
      hasTouch: touch,
      timezoneId: 'Asia/Kolkata',
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5500);
    await page.clock.setFixedTime(new Date('2026-12-20T09:04:00+05:30'));
    await page.goto(base + '#plan');
    await page.getByTestId('move-lab').waitFor();
    await page.waitForTimeout(450);
    return page;
  }
  const launch = () =>
    chromium.launch({ channel: 'chrome', headless: true, downloadsPath: '.work/downloads' });
  for (const touch of [false, true]) {
    test(
      `calendar ${touch ? 'touch' : 'mouse'}: move, resize, undo, reject conflicts, reload`,
      { timeout: 30000 },
      async () => {
        const browser = await launch();
        try {
          const page = await workspace(browser, touch);
          const touchInput = touch ? await page.context().newCDPSession(page) : null;
          const box = (id) => page.getByTestId(id).boundingBox();
          const step = (await box('create-2026-12-20')).width + 1;
          const drag = async (id, dx, dy) => {
            const target = await box(id);
            const x = target.x + target.width / 2;
            const y = target.y + target.height / 2;
            if (touch) {
              const send = (type, touchPoints) =>
                touchInput.send('Input.dispatchTouchEvent', { type, touchPoints });
              await send('touchStart', [{ x, y }]);
              for (let i = 1; i <= 6; i++)
                await send('touchMove', [{ x: x + (i * dx) / 6, y: y + (i * dy) / 6 }]);
              await send('touchEnd', []);
            } else {
              await page.mouse.move(x, y);
              await page.mouse.down();
              await page.mouse.move(x + dx, y + dy, { steps: 10 });
              await page.mouse.up();
            }
            await page.waitForTimeout(100);
          };
          const when = () => page.getByTestId('move-lab').getAttribute('aria-label');
          await drag('move-lab', 0, -60);
          assert.match(await when(), /Dec 20 · 10:00 AM/);
          await drag('move-lab', step, 40);
          assert.match(await when(), /Dec 21 · 10:30 AM/);
          await drag('resize-lab', 0, 40);
          assert.match(await when(), /11:30 AM/);
          await button(page, 'Undo calendar change');
          assert.match(await when(), /10:55 AM/);
          await button(page, 'Redo calendar change');
          await page.waitForTimeout(200);
          await page.reload();
          assert.match(await when(), /11:30 AM/);
          await button(page, touch ? 'Draft plan' : 'Draft week');
          await page.getByRole('button', { name: /^Draft \d+ blocks?$/ }).first().click();
          await button(page, 'Accept all');
          assert.ok((await page.locator('[data-testid^="move-"]').count()) > 5);
          await button(page, 'Month view');
          await button(page, 'Agenda view');
          await page.getByText('Schedule', { exact: true }).waitFor();
        } finally {
          await browser.close();
        }
      },
    );
  }
  test(
    'browser workspace transfer: preview, explicit replace, local notes and reload',
    { timeout: 35000 },
    async () => {
      const browser = await launch();
      try {
        const source = await workspace(browser);
        const target = await workspace(browser);
        async function reflection(page, text) {
          await button(page, 'Review');
          await button(page, 'Write a reflection');
          await page.locator('textarea').first().fill(text);
          await button(page, 'Save reflection');
        }
        await reflection(source, 'Source only - private example');
        await reflection(target, 'Target only - private example');
        await button(source, 'Plan');
        await button(source, 'Add scheduled activity');
        await field(source, 'Activity name').fill('Portable planning exercise');
        await field(source, 'Time · 24h').fill('11:00');
        await button(source, 'Save activity');
        await button(source, 'Settings');
        const request = source.waitForEvent('download');
        await button(source, 'Export workspace');
        const download = await request;
        const stream = await download.createReadStream();
        const pieces = [];
        for await (const data of stream) pieces.push(data);
        const content = Buffer.concat(pieces);
        await download.delete();
        assert.ok(content.toString().includes('Portable planning exercise'));
        assert.ok(!content.toString().includes('Source only'));
        assert.equal('reflections' in JSON.parse(content.toString()).workspace, false);
        const pickFile = async (buffer) => {
          const chooser = target.waitForEvent('filechooser');
          await button(target, 'Import workspace');
          await (
            await chooser
          ).setFiles({ name: 'workspace.json', mimeType: 'application/json', buffer });
        };
        await button(target, 'Settings');
        await pickFile(Buffer.from('{}'));
        await target.getByText(/Not a valid SPARK workspace/).waitFor();
        await pickFile(content);
        await button(target, 'Restore this workspace');
        await button(target, 'Confirm replacement');
        await target.waitForTimeout(300);
        await target.reload();
        await target.getByText('Portable planning exercise', { exact: true }).first().waitFor();
        await button(target, 'Review');
        await button(target, 'View reflection');
        assert.equal(
          await target.locator('textarea').first().inputValue(),
          'Target only - private example',
        );
      } finally {
        await browser.close();
      }
    },
  );
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  const { periodKey, periodLabel } = await import('./roadmap.ts');
  for (const [width, height] of [
    [1440, 950],
    [390, 844],
  ]) {
    test(
      `roadmap at ${width}px: plan a year top-down, tick a week item, undo a delete, add a category`,
      { timeout: 60000 },
      async () => {
        const browser = await chromium.launch({ channel: 'chrome', headless: true });
        try {
          const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
          page.setDefaultTimeout(6000);
          const errors = [];
          page.on('pageerror', (error) => errors.push(error.message));
          const click = (name) => press(page, name);
          const field = (label) => page.getByLabel(label, { exact: true }).first();
          await page.goto('http://127.0.0.1:4381/');
          await click('Roadmap');
          await click('Next year');
          const year = Number(await page.getByText(/^20\d\d$/).first().innerText());
          await click(`Start the ${year} Engineering plan`);
          await field('Title').fill('Become an elite-level engineer');
          await click('Add plan');
          await click('Outline view');
          await click('Break down Become an elite-level engineer');
          await field(periodLabel(`${year}-Q1`, 'long')).fill('Complete backend + AI');
          await click('Add quarter plans');
          await click('Break down Complete backend + AI');
          await field(periodLabel(`${year}-01`, 'long')).fill('Strong at backend');
          await click('Add month plans');
          await click('Break down Strong at backend');
          await field(periodLabel(periodKey('week', year, 1), 'long')).fill('Node basics');
          await click('Add week plans');
          await click('Open plan Node basics');
          await field('New checklist item').fill('Express routing');
          await click('Add item');
          await field('New checklist item').fill('Middleware');
          await click('Add item');
          await click('Save plan');
          await click('Expand Node basics');
          await click('Complete Express routing');
          // One of two items done: the week, month, quarter, year and category all read 50%.
          await page
            .getByRole('button', { name: 'Show Engineering', exact: true })
            .filter({ hasText: '50%' })
            .waitFor();
          await page.reload();
          await click('Roadmap');
          await click('Next year');
          await click('Outline view');
          await click('Open plan Strong at backend');
          await click('Delete plan');
          await click('Confirm delete with 1 sub-plan');
          await page.getByText('Deleted “Strong at backend” and 1 sub-plan').waitFor();
          await click('Undo delete');
          await page.getByRole('button', { name: 'Open plan Strong at backend', exact: true }).first().waitFor();
          await click('Categories');
          await field('New category').fill('Mind');
          await click('Add category');
          await click('Close');
          await page.getByRole('button', { name: 'Show Mind', exact: true }).waitFor();
          assert.deepEqual(errors, []);
        } finally {
          await browser.close();
        }
      },
    );
  }
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  test('roadmap week: schedule an item, finish its calendar block, then close the week', { timeout: 60000 }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 } })).newPage();
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const click = (name) => press(page, name);
      const field = (label) => page.getByLabel(label, { exact: true }).first();
      const today = new Date().toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
      await page.goto('http://127.0.0.1:4381/');
      await click('Roadmap');
      await click('Week view');
      await click('Edit item API tests');
      await click(`Day ${today}`);
      await field('Start · 24h').fill('21:00');
      await field('Minutes').fill('30');
      await click('Add to calendar');
      await page.getByText(/Added to your calendar/).first().waitFor();
      // The block is an ordinary activity on Today; finishing it ticks the roadmap item.
      await click('Today');
      await click('Complete API tests');
      await click('Done · log 30 min');
      await click('Roadmap');
      await page.getByRole('button', { name: 'Undo API tests', exact: true }).first().waitFor();
      await click('Weekly review');
      await field('Engineering next week').fill('Deploy and test');
      await click('Close the week');
      await page.getByText(/closed · W\d+ is ready/).first().waitFor();
      await click('Next week');
      await page.getByRole('button', { name: 'Open plan Deploy and test', exact: true }).first().waitFor();
      await page.getByRole('button', { name: 'Edit item JWT sign-in', exact: true }).first().waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  test(
    'roadmap recommendation: a week behind pace offers its next item',
    { timeout: 40000 },
    async () => {
      const browser = await chromium.launch({ channel: 'chrome', headless: true });
      try {
        const page = await (
          await browser.newContext({ viewport: { width: 1440, height: 950 } })
        ).newPage();
        page.setDefaultTimeout(6000);
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        // Saturday of 2027-W01: the sample week is 2/5 done with two days left.
        await page.clock.setFixedTime(new Date('2027-01-09T10:00:00'));
        await page.goto('http://127.0.0.1:4381/');
        await press(page, 'Review');
        await press(page, 'Plan item: Catch up on REST APIs with Express');
        assert.equal(
          await page.getByLabel('Item', { exact: true }).first().inputValue(),
          'JWT sign-in',
        );
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    },
  );
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  test(
    'roadmap templates and year review: repeat a week, skip copies that exist, review the year',
    { timeout: 60000 },
    async () => {
      const browser = await chromium.launch({ channel: 'chrome', headless: true });
      try {
        const page = await (
          await browser.newContext({ viewport: { width: 1440, height: 950 } })
        ).newPage();
        page.setDefaultTimeout(6000);
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        const click = (name) => press(page, name);
        const button = (name) => page.getByRole('button', { name, exact: true }).first();
        const words = (text) => page.getByText(text, { exact: true }).first().waitFor();
        // Wednesday of 2027-W10: W09 finished 3 items, W10 has 2 of 5 Engineering and 2 of 4 Health.
        await page.clock.setFixedTime(new Date('2027-03-10T10:00:00'));
        await page.goto('http://127.0.0.1:4381/');
        await click('Roadmap');
        await click('Week view');
        await click('Open plan REST APIs with Express');
        await click('Repeat for the next 4 weeks');
        await words('Copied to W11, W12, W13, W14');
        // The copy keeps the checklist and its weekdays, with every item unticked.
        await click('Next week');
        await button('Open plan REST APIs with Express').waitFor();
        await button('Complete CRUD API with Express').waitFor();
        assert.equal(await button('Undo CRUD API with Express').count(), 0);
        // Copying again finds the week already planned instead of duplicating it.
        await click('Previous week');
        await click('Open plan REST APIs with Express');
        await click('Copy to next week');
        await words('W11 already has this plan.');
        await click('Close');
        await click('Year view');
        await click('Year review');
        await words('2027 · week 10 of 52');
        await page.getByText(/^5 of 8 items finished · progress in 2 of 10 weeks/).first().waitFor();
        await click('Close');
        await click('Review');
        await words('7 items finished · progress in 2 of 10 weeks');
        await click('Open year review');
        await words('2027 · week 10 of 52');
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    },
  );
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  const start = async (browser, day = '2027-03-10T10:00:00') => {
    const page = await (
      await browser.newContext({ viewport: { width: 1440, height: 950 } })
    ).newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.clock.setFixedTime(new Date(day));
    await page.goto('http://127.0.0.1:4381/');
    return {
      page,
      errors,
      click: (name) => press(page, name),
      button: (name) => page.getByRole('button', { name, exact: true }).first(),
      words: (text) => page.getByText(text, { exact: true }).first().waitFor(),
    };
  };

  test(
    'habit history: paste a CSV, decide on h.mm values, import, then undo the import',
    { timeout: 60000 },
    async () => {
      const browser = await chromium.launch({ channel: 'chrome', headless: true });
      try {
        const { page, errors, click, button, words } = await start(browser);
        await click('Track');
        await click('Import habit history from a CSV');
        await click('Paste CSV text');
        await page
          .getByLabel('CSV text', { exact: true })
          .fill(
            'Date,Naam jaap (repetitions),Study (hours)\n2027-03-01,2121,3.45\n2027-03-02,NO,2\n2027-03-03,UNKNOWN,4.5\n',
          );
        await click('Preview pasted text');
        await words('3 days · Mar 1, 2027 – Mar 3, 2027');
        await page.getByText(/^1 values like 3\.45 could mean 3h 27m/).first().waitFor();
        await button('Import 4 values').waitFor();
        await click('Hours.minutes');
        await click('Import 5 values');
        await words('Imported 5 values. They are in Track and Journey now.');
        await click('Close');
        await button('Log Naam jaap').waitFor();
        await button('Log Study').waitFor();
        await click('Import habit history from a CSV');
        await click('Undo this import');
        await click('Confirm undo import');
        await click('Close');
        assert.equal(await button('Log Naam jaap').count(), 0, 'the imported habits are gone');
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    },
  );

  test(
    'chapters: close a semester, its goal leaves the Goals tab, then reopen it',
    { timeout: 60000 },
    async () => {
      const browser = await chromium.launch({ channel: 'chrome', headless: true });
      try {
        const { page, errors, click, button, words } = await start(browser);
        await click('Goals');
        await button('Add action for Master Python fundamentals').waitFor();
        await click('Review');
        await click('Open journey');
        await click('Close chapter Semester 4');
        assert.equal(
          await page.getByLabel('Next chapter', { exact: true }).first().inputValue(),
          'Semester 5',
        );
        await click('Close chapter');
        await click('Goals');
        await words('1 goal archived with closed chapters · see Journey');
        assert.equal(await button('Add action for Master Python fundamentals').count(), 0);
        await button('Add action for Build a portfolio site').waitFor();
        await click('Show archived goals');
        await words('Semester 5');
        await click('Reopen chapter');
        await click('Close');
        await button('Add action for Master Python fundamentals').waitFor();
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    },
  );

  test(
    'roadmap editing: day view, drag an item, rename in the outline, duplicate and move with undo',
    { timeout: 90000 },
    async () => {
      const browser = await chromium.launch({ channel: 'chrome', headless: true });
      try {
        const { page, errors, click, button, words } = await start(browser);
        await click('Roadmap');
        await click('Week view');
        // Day view: this day's items and calendar, and items without a day to pull in.
        await click('Open day Wed 10');
        await words('1 of 2 roadmap items done · 5 calendar blocks');
        await click('Put API tests on Wed 10');
        await words('1 of 3 roadmap items done · 5 calendar blocks');
        await click('Back to the week');
        // Drag JWT sign-in from Wednesday to Friday with the mouse.
        const card = await button('Edit item JWT sign-in').boundingBox();
        const friday = await button('Open day Fri 12').boundingBox();
        await page.mouse.move(card.x + 20, card.y + card.height / 2);
        await page.mouse.down();
        await page.mouse.move(card.x + 34, card.y + card.height / 2 + 4, { steps: 3 });
        await page.mouse.move(friday.x + 20, friday.y + 60, { steps: 12 });
        await page.mouse.up();
        await words('Moved “JWT sign-in” to Fri 12');
        assert.equal(await page.getByText('Checklist item', { exact: true }).count(), 0);
        await click('Open day Fri 12');
        await button('Edit item JWT sign-in').waitFor();
        await click('Back to the week');
        await click('Undo move');
        await click('Open day Wed 10');
        await button('Edit item JWT sign-in').waitFor();
        // Outline: rename a plan in place.
        await click('Outline view');
        await click('Rename Strong at backend');
        await page.getByLabel('New title for Strong at backend', { exact: true }).fill('Backend mastery');
        await page.keyboard.press('Enter');
        await button('Open plan Backend mastery').waitFor();
        // Duplicate with its weeks, then undo.
        await click('Open plan Backend mastery');
        await click('Duplicate Backend mastery');
        await button('Open plan Backend mastery (copy)').waitFor();
        await click('Undo duplicate');
        await page.waitForTimeout(300);
        assert.equal(await button('Open plan Backend mastery (copy)').count(), 0);
        // Move the month with its weeks to April, then undo.
        await click('Open plan Backend mastery');
        await click('April 2027');
        await words('Saving moves its 2 sub-plans along, each to the same place in April 2027.');
        await click('Save plan');
        await words('Moved “Backend mastery” to April 2027 with 2 sub-plans');
        await click('Undo move');
        await click('Month view');
        await button('Open plan Backend mastery').waitFor();
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    },
  );
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  test('roadmap timeline: drag a week and a month (with its weeks), then undo', { timeout: 60000 }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 } })).newPage();
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.clock.setFixedTime(new Date('2027-03-10T10:00:00'));
      await page.goto('http://127.0.0.1:4381/');
      const button = (name) => page.getByRole('button', { name, exact: true }).first();
      const drag = async (from, to) => {
        const a = await from.boundingBox();
        const b = await to.boundingBox();
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
        await page.mouse.down();
        await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2, { steps: 3 });
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
        await page.mouse.up();
      };
      await press(page, 'Roadmap');
      await drag(
        page.getByRole('button', { name: /^W10 · Mar 8–14 · REST APIs with Express/ }).first(),
        button('Add week plan for W12 · Mar 22–28 in Engineering'),
      );
      await page.getByText('Moved “REST APIs with Express” to W12 · Mar 22–28', { exact: true }).first().waitFor();
      await page.getByRole('button', { name: /^W12 · Mar 22–28 · REST APIs with Express/ }).first().waitFor();
      await press(page, 'Undo move');
      await page.getByRole('button', { name: /^W10 · Mar 8–14 · REST APIs with Express/ }).first().waitFor();
      await drag(button('Open plan Strong at backend'), button('Add month plan for May 2027 in Engineering'));
      await page.getByText('Moved “Strong at backend” to May 2027 with 2 sub-plans', { exact: true }).first().waitFor();
      await press(page, 'Undo move');
      await page.getByRole('button', { name: /^W10 · Mar 8–14 · REST APIs with Express/ }).first().waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  test('StudyOS timing: ticking goal work asks how long it took and logs it', { timeout: 60000 }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 } })).newPage();
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.clock.setFixedTime(new Date('2027-03-10T11:00:00'));
      await page.goto('http://127.0.0.1:4381/');
      const click = (name) => press(page, name);
      const button = (name) => page.getByRole('button', { name, exact: true }).first();
      const words = (text) => page.getByText(text, { exact: true }).first().waitFor();
      // No timer here: the hero opens StudyOS, and finishing work asks for the time.
      await button('Open StudyOS').waitFor();
      assert.equal(await button('Focus on Python lab practice').count(), 0);
      await click('Complete Python lab practice');
      await words('How long did you work on it?');
      await click('25 min · planned');
      await click('45 min');
      await click('Done · log 45 min');
      await words('Done · 45 min logged');
      await button('Reopen Python lab practice').waitFor();
      // Log time but keep the activity open.
      await click('Log time for Build a portfolio card');
      await page.getByLabel('Minutes worked', { exact: true }).first().fill('70');
      await click('Log time, keep it open');
      await words('1h 10m logged · still open');
      await button('Complete Build a portfolio card').waitFor();
      // Responsibilities still tick straight away.
      await click('Complete Pick up groceries');
      await button('Reopen Pick up groceries').waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  test('draft week: study windows decide where blocks go; Today opens on today', { timeout: 60000 }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 } })).newPage();
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.clock.setFixedTime(new Date('2027-03-10T11:00:00'));
      await page.goto('http://127.0.0.1:4381/');
      const click = (name) => press(page, name);
      const field = (name) => page.getByLabel(name, { exact: true }).first();
      await click('Plan');
      await click('Week view');
      // Looking at another day in Plan no longer moves the Today tab.
      await click('Next range');
      await click('Today');
      await page.waitForTimeout(400);
      assert.equal(await page.getByText('Preview day · changes save to this date', { exact: true }).count(), 0);
      assert.equal(await page.getByText('Back to today', { exact: true }).count(), 0);
      await click('Plan');
      await click('Calendar today');
      await click('Draft week');
      // Study only on Thursday evening this week.
      for (const day of ['Wed 10', 'Fri 12', 'Sat 13']) await click(`No study on ${day}`);
      await field('Thu 11 window 1 start').fill('19:00');
      await field('Thu 11 window 1 end').fill('22:00');
      await click('1h');
      await click('3');
      await page.getByRole('button', { name: /^Draft \d+ blocks?$/ }).first().click();
      await page.getByText(/blocks drafted/).first().waitFor();
      const drafted = await page.locator('[data-testid^="move-"]').evaluateAll((nodes) =>
        nodes.map((n) => n.getAttribute('aria-label') ?? ''),
      );
      const thursday = drafted.filter((label) => /Mar 11/.test(label));
      assert.ok(thursday.length >= 1 && thursday.length <= 3, drafted.join('\n'));
      for (const label of thursday) assert.match(label, /(7|8|9):\d\d PM/);
      await click('Accept all');
      await page.getByText(/activities added|Block added/).first().waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}

if (process.env.SPARK_BROWSER_TEST === '1') {
  const { chromium } = await import('playwright-core');
  test('draft week: whole windows turn your study blocks into blocks of their own length', { timeout: 60000 }, async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 } })).newPage();
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.clock.setFixedTime(new Date('2027-03-10T11:00:00'));
      await page.goto('http://127.0.0.1:4381/');
      const click = (name) => press(page, name);
      const field = (name) => page.getByLabel(name, { exact: true }).first();
      await click('Plan');
      await click('Draft week');
      for (const day of ['Wed 10', 'Fri 12', 'Sat 13']) await click(`No study on ${day}`);
      await field('Thu 11 window 1 start').fill('835');
      await field('Thu 11 window 1 end').fill('9:20');
      await click('Add a window on Thu 11');
      await field('Thu 11 window 2 start').fill('10:45');
      await field('Thu 11 window 2 end').fill('12:30');
      // An extra window left empty is ignored instead of blocking the draft.
      await click('Add a window on Thu 11');
      await field('Thu 11 window 3 start').fill('');
      await field('Thu 11 window 3 end').fill('');
      await click('Whole window');
      await click('6');
      await page.getByRole('button', { name: /^Draft \d+ blocks?$/ }).first().click();
      await page.getByText(/blocks drafted/).first().waitFor();
      const labels = await page.locator('[data-testid^="move-"]').evaluateAll((nodes) =>
        nodes.map((n) => n.getAttribute('aria-label') ?? '').filter((l) => /Mar 11/.test(l)),
      );
      assert.equal(labels.length, 2, labels.join('\n'));
      assert.ok(labels.some((l) => /8:35 AM/.test(l)), labels.join('\n'));
      assert.ok(labels.some((l) => /10:45 AM/.test(l)), labels.join('\n'));
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
