const { test, checks } = require('./helpers');

test.use({ seed: require('./fixtures/stages-board.json') });

test('phone layout: project page, ⋯ and + menus, empty band, sync badge, Archive filters', async ({ browser, app }, testInfo) => {
  const { ok, done } = checks(testInfo);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, colorScheme: 'dark' });
  const page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'page error: ' + e.message));
  await page.goto(app.baseURL);
  await page.waitForSelector('#board .card');
  await page.click('#menuBtn'); await page.click('#navProjects [data-v="Acme"]');
  ok(/Acme/.test(await page.textContent('#topTitle')) && await page.locator('#topTitle .top-dot').count() === 1, 'top bar shows the project dot and name');
  ok(!(await page.locator('#boardTitle').isVisible()) && !(await page.locator('.fchip-proj').isVisible()), 'big title and project chip are hidden');
  ok(await page.locator('.stage-card').isVisible() && !(await page.locator('.stage-track').isVisible()), 'stage card shown, track hidden');
  ok(/Stage \d of \d/.test(await page.textContent('.stage-info')), 'card says which stage');
  await page.click('.stage-info');
  ok(await page.locator('.stage-track').isVisible(), 'tapping the card shows the stage track');
  ok(!(await page.locator('[data-settings]').isVisible()) && !(await page.locator('#addBtn').isVisible()), 'header Settings and Add item are hidden');
  await page.click('#topMore');
  ok(await page.locator('#pop [data-m="docs"]').isVisible() && await page.locator('#pop [data-m="settings"]').isVisible() && await page.locator('#pop [data-m="compact"]').isVisible(), '⋯ menu has Documents, Settings, Compact view');
  await page.click('#pop [data-m="compact"]');
  ok(await page.locator('#board.compact').count() === 1, 'Compact view switch turns compact on');
  await page.click('#topMore'); await page.click('#pop [data-m="settings"]');
  ok(await page.locator('#modalBg.open, .modal-bg.open').count() >= 1, 'Settings opens from the ⋯ menu');
  await page.keyboard.press('Escape');
  await page.click('#fab');
  ok(await page.locator('#pop [data-m="add"]').isVisible() && await page.locator('#pop [data-m="qa"]').isVisible(), '+ menu has Add item and Quick add');
  await page.click('#pop [data-m="add"]'); await page.waitForSelector('#mTitleIn');
  await page.keyboard.press('Escape');

  const bands = await page.evaluate(() => [...document.querySelectorAll('.band.band-empty')].map(b => b.getBoundingClientRect().height));
  ok(bands.length === 0 || Math.max(...bands) < 70, 'empty bands are one line');
  ok(!(await page.locator('.top-sync').isVisible()), 'sync badge hidden when synced');
  await ctx.setOffline(true);
  await page.click('#fab'); await page.click('#pop [data-m="add"]');
  await page.fill('#mTitleIn', 'Phone offline'); await page.click('#mSave');
  await page.waitForSelector('.top-sync:not([data-state="ok"])', { state: 'visible', timeout: 15000 });
  ok(/Offline|Not saved|Saving/.test(await page.textContent('.top-sync')), 'badge shows when not synced: ' + await page.textContent('.top-sync'));
  await ctx.setOffline(false);

  await page.click('#menuBtn'); await page.click('#navArchive');
  ok(await page.locator('#archFilters').isVisible() && !(await page.locator('#archProj + .sel-btn, .arch-sel').first().isVisible()), 'Archive shows one Filters button');
  await page.click('#archFilters');
  ok(await page.locator('.arch-sel').first().isVisible(), 'Filters opens the pickers');
  done();
});
