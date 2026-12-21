// Only the tab the user pairs via the toolbar can request a timed block.
// No host permissions, browser history, analytics, or remote code.
const catalog = new Map([
  ['Instagram', ['instagram.com']],
  ['YouTube', ['youtube.com', 'youtu.be']],
  ['Reddit', ['reddit.com']],
  ['Facebook', ['facebook.com']],
  ['X', ['x.com', 'twitter.com']],
]);
const dnr = chrome.declarativeNetRequest;
const alarm = 'spark-timer';
let queue = Promise.resolve();
function run(work) {
  const operation = queue.then(work);
  queue = operation.catch(() => clearBlocks().catch(() => {}));
  return operation;
}
async function clearBlocks() {
  const existing = await dnr.getSessionRules();
  await dnr.updateSessionRules({ removeRuleIds: existing.map((rule) => rule.id) });
  await chrome.alarms.clear(alarm);
  await chrome.action.setBadgeText({ text: '' });
}
async function pairInfo() {
  return (await chrome.storage.session.get('pair')).pair;
}
async function unpair() {
  const pair = await pairInfo();
  await chrome.storage.session.remove('pair');
  await clearBlocks();
  if (pair)
    await chrome.tabs
      .sendMessage(pair.tab, { kind: 'SPARK_GUARD_STATUS', ready: false, count: 0 })
      .catch(() => {});
}
// Runs in Chrome's isolated world in the top frame of the explicitly chosen tab.
function attach() {
  if (!document.querySelector('meta[name="spark-os"][content="focus-v1"]')) return false;
  if (!globalThis.sparkBridge) {
    globalThis.sparkBridge = true;
    const report = (status) => {
      if (status?.kind === 'SPARK_GUARD_STATUS') window.postMessage(status, location.origin);
    };
    chrome.runtime.onMessage.addListener(report);
    window.addEventListener('message', (e) => {
      if (e.source !== window || e.origin !== location.origin) return;
      const data = e.data;
      if (!['SPARK_GUARD_QUERY', 'SPARK_GUARD_SET'].includes(data?.kind)) return;
      const sites = Array.isArray(data.sites) ? data.sites.slice(0, 5) : [];
      chrome.runtime
        .sendMessage({ kind: data.kind, sites, until: data.until })
        .then(report)
        .catch(() => {});
    });
  }
  return true;
}
chrome.action.onClicked.addListener((tab) =>
  run(async () => {
    if (await pairInfo()) {
      await unpair();
      return;
    }
    if (!tab.url || !tab.id) return;
    const url = new URL(tab.url);
    if (
      url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))
    )
      return;
    const [injected] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: attach,
    });
    if (!injected?.result) return;
    await chrome.storage.session.set({ pair: { tab: tab.id, origin: url.origin } });
    await chrome.action.setBadgeText({ text: 'OK' });
    await chrome.tabs.sendMessage(tab.id, { kind: 'SPARK_GUARD_STATUS', ready: true, count: 0 });
  }),
);
chrome.runtime.onMessage.addListener((request, sender, reply) => {
  run(async () => {
    const pair = await pairInfo();
    if (!pair || sender.tab?.id !== pair.tab || sender.frameId !== 0 || sender.origin !== pair.origin)
      return { kind: 'SPARK_GUARD_STATUS', ready: false, count: 0 };
    if (request.kind === 'SPARK_GUARD_SET') {
      const sites = [...new Set(request.sites)].filter((name) => catalog.has(name));
      const until = Math.min(Date.now() + 12 * 3600000, Number(request.until));
      await clearBlocks();
      if (Number.isFinite(until) && until > Date.now() && sites.length) {
        // Schedule expiry before adding rules, even if the tab later sleeps.
        await chrome.alarms.create(alarm, { when: until });
        await dnr.updateSessionRules({
          addRules: sites.map((name, i) => ({
            id: i + 1,
            priority: 1,
            action: { type: 'block' },
            condition: { requestDomains: catalog.get(name), resourceTypes: ['main_frame'] },
          })),
        });
        await chrome.action.setBadgeText({ text: String(sites.length) });
      } else await chrome.action.setBadgeText({ text: 'OK' });
    }
    return { kind: 'SPARK_GUARD_STATUS', ready: true, count: (await dnr.getSessionRules()).length };
  }).then(reply, () => reply({ kind: 'SPARK_GUARD_STATUS', ready: false, count: 0 }));
  return true;
});
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === alarm)
    run(async () => {
      if (await chrome.alarms.get(alarm)) return;
      await clearBlocks();
      const pair = await pairInfo();
      if (pair)
        await chrome.tabs
          .sendMessage(pair.tab, { kind: 'SPARK_GUARD_STATUS', ready: true, count: 0 })
          .catch(() => {});
    });
});
function release(tabId) {
  run(async () => {
    if ((await pairInfo())?.tab === tabId) await unpair();
  });
}
chrome.tabs.onRemoved.addListener(release);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.status === 'loading') release(id);
});
