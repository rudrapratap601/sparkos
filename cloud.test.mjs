// End-to-end sync test: the real SPARK API handler (server/spark.mjs) runs in this process
// against an in-memory PostgreSQL (PGlite). No Neon, Vercel or Groq credentials are used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { PGlite } from '@electric-sql/pglite';
import { serve } from './preview.mjs';
import { createSpark, hashPassword } from './server/spark.mjs';

const host = 'http://127.0.0.1:4491';
// Floating bars hide while scrolling down; scroll up a little to reach them, as a person would.
async function click(page, name) {
  const target = page.getByRole('button', { name, exact: true }).first();
  if (!(await target.count())) {
    await page.evaluate(() =>
      document.querySelector('[data-testid="main-scroll"]')?.scrollBy({ top: -480 }),
    );
  }
  await target.click();
}
const button = (page, name) => page.getByRole('button', { name, exact: true }).first();
const fill = (page, name, value) => page.getByLabel(name, { exact: true }).first().fill(value);
const see = (page, text) => page.getByText(text, { exact: true }).first().waitFor();
const refresh = (page) => page.evaluate(() => window.dispatchEvent(new Event('online')));
async function eventually(check) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return;
    await sleep(100);
  }
  assert.fail('Timed out: ' + check.toString());
}

test('Neon + Vercel API: owner login, two devices, offline edits, conflict, private notes, restore, AI wording, roadmap AI suggestions, sign-out', async () => {
  const pg = new PGlite();
  const query = async (text, params) => (await pg.query(text, params)).rows;
  const groq = [];
  const env = {
    SPARK_OWNER_EMAIL: 'owner@example.invalid',
    SPARK_OWNER_PASSWORD_HASH: await hashPassword('local test passphrase'),
    SPARK_SESSION_SECRET: 'y'.repeat(40),
    GROQ_API_KEY: 'fake-test-key',
  };
  const api = createSpark({
    query,
    env,
    fetch: async (url, init) => {
      groq.push(init.body);
      // Roadmap suggestions ask for one item per period; the coach replies in plain words.
      const content = init.body.includes('Periods in order')
        ? JSON.stringify({ items: ['Learn the basics', 'Build an API', 'Ship it', 'Polish'] })
        : 'Start with one SPARK block, then rest.';
      return new Response(JSON.stringify({ choices: [{ message: { content } }] }));
    },
  });
  const server = serve({ folder: 'dist', port: 4491, api });
  await once(server, 'listening');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  const pages = [];
  const sent = [];
  const payload = async () =>
    (await query('select payload from spark.workspace where id = 1'))[0]?.payload;
  async function device(width) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    pages.push(page);
    page.setDefaultTimeout(7000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (request.url().endsWith('/api/spark')) sent.push(request.postData() ?? '');
      else if (!request.url().startsWith(host)) errors.push('Unexpected request ' + request.url());
    });
    await page.goto(host);
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
    await see(page, 'Welcome back');
    await fill(page, 'Email address', 'owner@example.invalid');
    await fill(page, 'Password', 'local test passphrase');
    await click(page, 'Sign in');
    await see(page, 'Begin with your first SPARK goal');
    return { page, offline: (value) => context.setOffline(value) };
  }
  async function rename(page, before, after) {
    await click(page, 'Goals');
    await click(page, 'Edit goal ' + before);
    await fill(page, 'S · Specific goal', after);
    await click(page, 'Save goal');
    await see(page, after);
  }
  try {
    const probe = await (await fetch(host + '/api/spark', { method: 'POST', body: '{}' })).json();
    assert.equal(probe.error, 'Missing SPARK client header.');
    const { page: a } = await device(1370);
    await click(a, 'Settings');
    await click(a, 'Sign out');
    await click(a, 'Confirm sign out');
    await see(a, 'Welcome back');
    await fill(a, 'Email address', 'owner@example.invalid');
    await fill(a, 'Password', 'wrong passphrase');
    await click(a, 'Sign in');
    await see(a, 'Email or password is incorrect.');
    await fill(a, 'Password', 'local test passphrase');
    await click(a, 'Sign in');
    await see(a, 'Begin with your first SPARK goal');
    const { page: b, offline } = await device(390);
    await click(a, 'Create goal');
    await fill(a, 'S · Specific goal', 'Practice tests');
    await fill(a, 'Life area', 'Study');
    await fill(a, 'P · Positive & present', 'I solve fresh questions.');
    await fill(a, 'R · Reasoning', 'Coursework');
    await fill(a, 'K · Kinetic milestone', 'Solve one problem');
    await click(a, 'Save goal');
    await eventually(async () => (await payload())?.goals.length === 1);
    await refresh(b);
    await click(b, 'Goals');
    await see(b, 'Practice tests');
    // Roadmap plans sync in the workspace (format version 4) like everything else.
    await click(a, 'Roadmap');
    const year = Number(await a.getByText(/^20\d\d$/).first().innerText());
    await click(a, `Start the ${year} Engineering plan`);
    await fill(a, 'Title', 'Roadmap sync check');
    await click(a, 'Add plan');
    await eventually(async () => (await payload())?.plans?.some((p) => p.title === 'Roadmap sync check'));
    assert.equal((await payload()).version, 4);
    await refresh(b);
    await click(b, 'Roadmap');
    await b.getByRole('button', { name: 'Open plan Roadmap sync check', exact: true }).first().waitFor();
    await click(a, 'Review');
    await click(a, 'Write a reflection');
    await a.locator('textarea').first().fill('local fixture never sent');
    await click(a, 'Save reflection');
    await rename(a, 'Practice tests', 'Recall');
    await eventually(async () => (await payload()).goals[0].name === 'Recall');
    assert.equal(
      sent.some((body) => body.includes('local fixture never sent')),
      false,
    );
    assert.deepEqual((await payload()).shared, {});
    await click(a, 'Review');
    await click(a, 'View reflection');
    await a.locator('textarea').first().fill('shared fixture');
    await click(a, 'Sync this reflection');
    assert.deepEqual((await payload()).shared, {});
    await click(a, 'Confirm sync for this note');
    await eventually(async () => Object.values((await payload()).shared)[0] === 'shared fixture');
    await refresh(b);
    await click(b, 'Review');
    await see(b, 'One note selected for sync.');
    await click(b, 'View reflection');
    assert.equal(await b.locator('textarea').first().inputValue(), 'shared fixture');
    await click(b, 'Close');
    await click(a, 'View reflection');
    await click(a, 'Stop syncing this note');
    await click(a, 'Confirm keep only here');
    await eventually(async () => Object.keys((await payload()).shared).length === 0);
    await refresh(b);
    await see(b, 'What helped today? Keep a private note for yourself.');
    await click(a, 'Settings');
    await click(a, 'Create restore point');
    await button(a, 'Restore').waitFor();
    await click(a, 'Close');
    await offline(true);
    await b.reload({ waitUntil: 'domcontentloaded' });
    await rename(b, 'Recall', 'Phone version');
    await sleep(1500);
    await b.reload({ waitUntil: 'domcontentloaded' });
    await click(b, 'Goals');
    await see(b, 'Phone version');
    await rename(a, 'Recall', 'Desktop version');
    await eventually(async () => (await payload()).goals[0].name === 'Desktop version');
    await offline(false);
    await refresh(b);
    await click(b, 'Review sync status');
    await click(b, 'Keep this device');
    await eventually(async () => (await payload()).goals[0].name === 'Phone version');
    await click(b, 'Close');
    await refresh(a);
    await see(a, 'Phone version');
    await click(a, 'Settings');
    await click(a, 'View restore points');
    await click(a, 'Restore');
    await click(a, 'Confirm restore');
    await see(a, 'Recall');
    await click(a, 'Review');
    await click(a, 'View reflection');
    assert.equal(await a.locator('textarea').first().inputValue(), 'shared fixture');
    await click(a, 'Close');
    await click(a, 'Today');
    await click(a, 'Where do I start?');
    await click(a, 'Allow on this device');
    await click(a, 'Where do I start?');
    await see(a, 'Start with one SPARK block, then rest.');
    assert.equal(groq.length, 1);
    for (const secret of ['local fixture never sent', 'shared fixture', 'owner@example.invalid'])
      assert.equal(groq[0].includes(secret), false);
    // Roadmap AI suggestions only fill the break-down form; the plans save when you add them.
    await click(a, 'Roadmap');
    await click(a, 'Outline view');
    await click(a, 'Break down Roadmap sync check');
    await click(a, 'Suggest with AI');
    const q1 = a.getByLabel('Q1 · Jan–Mar', { exact: true }).first();
    await eventually(async () => (await q1.inputValue()) === 'Learn the basics');
    assert.equal(await a.getByLabel('Q4 · Oct–Dec', { exact: true }).first().inputValue(), 'Polish');
    assert.equal(groq.length, 2);
    assert.match(groq[1], /Roadmap sync check/);
    const notSent = ['local fixture never sent', 'shared fixture', 'owner@example.invalid', 'Recall'];
    for (const secret of notSent) assert.equal(groq[1].includes(secret), false);
    const quarters = async () => (await payload()).plans.filter((p) => p.level === 'quarter');
    assert.equal((await quarters()).length, 0);
    await click(a, 'Add quarter plans');
    await eventually(async () => (await quarters()).length === 4);
    const yearPlan = (await payload()).plans.find((p) => p.title === 'Roadmap sync check');
    assert.deepEqual(
      (await quarters()).map((p) => [p.title, p.parent === yearPlan.id]).sort(),
      [['Build an API', true], ['Learn the basics', true], ['Polish', true], ['Ship it', true]],
    );
    await click(a, 'Settings');
    await click(a, 'Sign out');
    await click(a, 'Confirm sign out');
    await see(a, 'Welcome back');
    await refresh(b);
    await click(b, 'Settings');
    await click(b, 'Sign out on all devices');
    await see(b, 'Welcome back');
    assert.equal((await query('select count(*)::int as n from spark.sessions'))[0].n, 0);
    assert.deepEqual((await payload()).shared, {});
    assert.deepEqual(errors, []);
  } catch (error) {
    for (const page of pages) console.log((await page.locator('body').innerText()).slice(-700));
    console.log(errors);
    throw error;
  } finally {
    server.close();
    await browser.close();
    await pg.close();
  }
});
