const { test, checks } = require('./helpers');

const item = (id, title, prio) => ({ id, title, prio, status: 'open', project: '', group: '', note: '', createdAt: '2026-01-01T00:00:00.000Z' });
test.use({
  seed: {
    projects: [], projectColors: {},
    items: [item('i-pwa-1', 'PWA one', 'critical'), item('i-pwa-2', 'PWA two', 'high')]
  }
});

test('pwa', async ({ browser, app }, testInfo) => {
  const { ok, done } = checks(testInfo);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const state = s => page.waitForFunction(s => document.querySelector('#side [data-sync]').dataset.state === s, s, { timeout: 20000 });
  const serverItem = async id => ((await (await fetch(app.baseURL + '/api/board')).json()).items || []).find(i => i.id === id);

  // 1. Manifest and install metadata
  await page.goto(app.baseURL);
  await page.waitForSelector('#board .card');
  ok(await page.locator('link[rel="manifest"]').getAttribute('href') === '/manifest.webmanifest', 'manifest linked');
  ok(await page.locator('link[rel="apple-touch-icon"]').count() === 1, 'apple-touch-icon linked');
  ok(await page.locator('meta[name="theme-color"]').count() === 2, 'light and dark theme-color');
  ok(await page.evaluate(() => fetch('/manifest.webmanifest').then(r => r.json()).then(m => m.display)) === 'standalone', 'manifest is JSON, standalone');

  // 2. The service worker registers and takes control of the page
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!await page.evaluate(() => !!navigator.serviceWorker.controller)) await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  await page.waitForSelector('#board .card');
  ok(true, 'service worker controls the page');
  const caches = await page.evaluate(() => window.caches.keys());
  ok(caches.some(k => /^tb-shell-[0-9a-f]+$/.test(k)), 'shell cache created: ' + caches.join());
  ok(await page.evaluate(() => caches.keys().then(ks => caches.open(ks.find(k => k.indexOf('tb-shell-') === 0))).then(c => c.keys()).then(rs => rs.length)) >= 10, 'shell files precached');
  ok(await page.locator('#updateBar').count() === 0, 'no update bar on first install');

  // 3. Offline: reload opens the app shell and the board from cache
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.card[data-id="i-pwa-1"]', { timeout: 15000 });
  ok(await page.locator('.card[data-id="i-pwa-2"]').count() === 1, 'offline reload: app shell and board render from cache');
  await state('offline');
  ok(/offline/i.test(await page.locator('#side [data-sync]').textContent()), 'sync label says offline');

  // 4. A change made offline waits, then syncs when back online
  await page.locator('.card[data-id="i-pwa-1"] [data-act="done"]').click();
  await page.waitForFunction(() => /1 change/.test(document.querySelector('#side [data-sync]').textContent), null, { timeout: 5000 });
  ok(['pending', 'offline'].includes(await page.locator('#side [data-sync]').getAttribute('data-state')), 'change is waiting while offline');
  ok((await serverItem('i-pwa-1')).status === 'open', 'server not changed yet');
  await ctx.setOffline(false);
  await state('ok');
  ok((await serverItem('i-pwa-1')).status === 'done', 'change synced to the server');

  // 4b. Nothing threw along the way
  ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));

  // 5. Slow server: /api/session hangs, the board still opens from the saved copy
  let hold = true;
  await page.route('**/api/session', route => {
    if (!hold) return route.continue();
    setTimeout(() => route.abort().catch(() => {}), 10000);
  });
  const t0 = Date.now();
  await page.reload();
  await page.waitForSelector('.card[data-id="i-pwa-2"]', { timeout: 12000 });
  const took = Date.now() - t0;
  ok(took < 11000, 'slow /api/session: board from cache after ' + took + 'ms');
  hold = false;
  await state('ok'); // the retry reaches the server and the app goes live
  ok(true, 'goes live once the server answers');

  await page.unroute('**/api/session').catch(() => {});
  await ctx.close();
  done();
});
