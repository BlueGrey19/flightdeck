const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const it = (id, title, project, group, extra) => Object.assign({ id, title, project, group, prio: 'medium', status: 'open', note: '' }, extra);
test.use({ seed: { projects: ['Alpha', 'Beta'], projectColors: {}, projectStages: { Alpha: 'golive' }, items: [
  it('i-s1', 'Fix invoice sync', 'Alpha', 'Books'),
  it('i-s2', 'Sync contacts to CRM', 'Beta', 'CRM'),
  it('i-s3', 'Scoping meeting', 'Beta', 'Sync jobs'),
  it('i-s4', 'Unrelated thing', 'Beta', '', { note: 'mentions the sync engine' })
] } });

test('sidebar search', async ({ browser, app }, testInfo) => {
  const { ok, done } = checks(testInfo);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  fs.writeFileSync(path.join(app.dataDir, 'archive.json'), JSON.stringify({ projects: [], items: [
    { id: 'i-a1', title: 'Old invoice sync script', project: 'Alpha', group: '', status: 'done', archivedAt: '2026-11-03T10:00:00.000Z' }
  ] }));
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 800 }, colorScheme: 'dark' });
  const page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'page error: ' + e.message));
  const api = (m, u, b) => page.evaluate(([m, u, b]) => fetch(u, { method: m, headers: { 'X-Triage': '1', 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })
    .then(r => r.status), [m, u, b]);
  const focused = () => page.evaluate(() => document.activeElement.id);
  const labels = () => page.locator('#sqList .sq-lab').allTextContents();
  const rows = () => page.locator('#sqList .sq-row');
  const type = async q => { await page.fill('#sq', q); await wait(250); };

  await page.goto(app.baseURL);
  await page.waitForSelector('#board .card');
  ok(await api('POST', '/api/snippets', { id: 'sync-fn', title: 'Invoice sync function', language: 'deluge', code: 'x = 1;', tags: 'books' }) === 200, 'snippet created');
  await page.reload();
  await page.waitForSelector('#board .card');
  await page.waitForFunction(() => document.getElementById('navSnipCount').textContent === '1');

  /* ---------- the new menu ---------- */
  ok(await page.locator('#navGroups, #navGroupsToggle, #navCaret, #navSub').count() === 0, 'Groups list and Board caret are gone');
  ok(await page.locator('#navBoard[aria-current="page"]').count() === 1, 'Board is current');
  ok(await page.locator('#navProjects [data-v="Alpha"]').isVisible() && await page.locator('#navPrios [data-v="high"]').isVisible(), 'Projects and the Board priorities are open by default');
  await page.click('#navProjHead');
  ok(!(await page.locator('#navProjects').isVisible()) && await page.getAttribute('#navProjHead', 'aria-expanded') === 'false', 'Projects folds');
  await page.click('#navBoardHead');
  ok(!(await page.locator('#navPrios').isVisible()) && await page.getAttribute('#navBoardHead', 'aria-expanded') === 'false', 'Board folds');
  await page.reload();
  await page.waitForSelector('#board .card');
  ok(!(await page.locator('#navProjects').isVisible()) && !(await page.locator('#navPrios').isVisible()), 'both stay folded after a reload');
  await page.click('#navProjHead'); await page.click('#navBoardHead');
  await page.click('#navProjects [data-v="Alpha"]');
  ok(await page.locator('#navProjects [data-v="Alpha"][aria-current="page"]').count() === 1 && await page.locator('#navBoard[aria-current="page"]').count() === 0, 'a project is current');
  await page.click('#navPrios [data-v="medium"]');
  ok(await page.locator('#navPrios [data-v="medium"][aria-current="page"]').count() === 1, 'a priority is current');
  await page.click('#navBoard');
  ok(await page.locator('#navBoard[aria-current="page"]').count() === 1, 'Board opens all items');
  const order = await page.$$eval('#nav .nav-item[id], #navSnips', els => els.filter(e => !e.hidden).map(e => e.id).filter(id => /^nav(Timesheet|Race|ProjHead|Board|Archive|Inv|Snips)$/.test(id)));
  ok(order.join() === 'navTimesheet,navRace,navProjHead,navBoard,navArchive,navSnips', 'menu order: ' + order);
  ok(await page.evaluate(() => { const n = document.getElementById('nav'), s = document.getElementById('navSnips'); return !n.contains(s) && s.parentNode.classList.contains('side-foot') && s.nextElementSibling.hasAttribute('data-sync') && s.nextElementSibling.nextElementSibling.id === 'who'; }), 'Snippets, sync status, profile pinned in that order below the menu');
  ok(await page.locator('#side [data-sync]').count() === 1 && await page.locator('main [data-sync]:not(.top-sync), .main [data-sync]:not(.top-sync)').count() === 0, 'one sync status, in the side menu (plus the phone badge)');

  /* ---------- reopening the last screen ---------- */
  await page.click('#navProjects [data-v="Alpha"]');
  await page.reload(); await page.waitForSelector('#board .card');
  ok(await page.locator('#navProjects [data-v="Alpha"][aria-current="page"]').count() === 1, 'a reload reopens the project');
  await page.click('#navPrios [data-v="medium"]');
  await page.reload(); await page.waitForSelector('#board .card');
  ok(await page.locator('#navPrios [data-v="medium"][aria-current="page"]').count() === 1, 'a reload reopens the priority band');
  await page.click('#navTimesheet');
  await page.goto(page.url().split('#')[0]); await page.waitForSelector('#timesheetView:not([hidden])');
  ok(await page.locator('#navTimesheet[aria-current="page"]').count() === 1, 'a reload reopens the Timesheet');
  // The app saves the screen on every redraw: let its background loads finish first, or one overwrites the value set here.
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => localStorage.setItem('tb-last-view', JSON.stringify({ page: 'board', prio: 'all', project: 'Gone' })));
  await page.goto(page.url().split('#')[0]); await page.waitForSelector('#board .card');
  ok(await page.locator('#navBoard[aria-current="page"]').count() === 1, 'a saved project that is gone falls back to Board');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => localStorage.setItem('tb-last-view', JSON.stringify({ page: 'race-is-off', prio: 'all', project: 'all' })));
  await page.reload(); await page.waitForSelector('#board .card');
  ok(await page.locator('#navBoard[aria-current="page"]').count() === 1, 'a saved page that is not available falls back to Board');

  /* ---------- Ctrl+K, sections ---------- */
  await page.keyboard.press('Control+k');
  ok(await focused() === 'sq', 'Ctrl+K focuses the search');
  ok(/Search items, projects, groups, snippets and the archive\./.test(await page.textContent('#sqPop')), 'empty query shows the hint');
  await type('sync');
  ok(JSON.stringify(await labels()) === JSON.stringify(['Items', 'Groups', 'Snippets', 'Archived']), 'sections in order, only with hits: ' + await labels());
  ok(await page.locator('#sqList [aria-label="Items"] .sq-row').count() === 4, 'items match title, note and group');
  ok(/Alpha · Open/.test(await rows().first().textContent()), 'item meta is Project · Status');
  ok(await page.locator('#sqList [aria-label="Archived"]').textContent().then(t => /Old invoice sync script/.test(t) && /Alpha · Archived/.test(t)), 'archived hit with its date');
  ok(await page.getAttribute('#sq', 'aria-activedescendant') === 'sqo0' && await page.locator('#sqo0[aria-selected="true"]').count() === 1, 'first row is highlighted');
  const pb = await page.locator('#sqPop').boundingBox(), sb = await page.locator('#side').boundingBox();
  ok(pb.x >= sb.x + sb.width && pb.width <= 521, 'results open beside the menu');
  await type('zzzz');
  ok(/Nothing matches “zzzz”\./.test(await page.textContent('#sqPop')), 'no hits message');

  /* ---------- keys ---------- */
  await type('sync');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp');
  ok(await page.getAttribute('#sq', 'aria-activedescendant') === 'sqo1', 'arrows move the highlight');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#detailBg.open');
  ok(!(await page.locator('#sqPop').isVisible()) && await page.inputValue('#sq') === '', 'pick closes the list and clears the box');
  ok(/sync/i.test(await page.textContent('#detail')), 'Enter opens the item popup');
  await page.keyboard.press('Escape');
  await page.click('#navArchive');
  await page.keyboard.press('Control+k'); await type('Scoping');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#detailBg.open');
  ok(await page.evaluate(() => document.body.dataset.page) === 'board' && /Scoping meeting/.test(await page.textContent('#detail')), 'an item opens from another page');
  await page.keyboard.press('Escape');

  /* ---------- project, group, snippet, archived ---------- */
  await page.keyboard.press('Control+k'); await type('beta');
  await page.locator('#sqList [aria-label="Projects"] .sq-row').first().click();
  ok(/Project:\s*Beta/.test(await page.textContent('#activeFilters')) && await page.locator('#navProjects [data-v="Beta"][aria-current="page"]').count() === 1, 'picking a project filters the board');
  await page.click('#navBoard');
  await page.keyboard.press('Control+k'); await type('books');
  ok(/1 item\b/.test(await page.locator('#sqList [aria-label="Groups"]').textContent()), 'group meta counts items');
  await page.locator('#sqList [aria-label="Groups"] .sq-row').first().click();
  ok(/Group:\s*Books/.test(await page.textContent('#activeFilters')), 'picking a group filters the board with a chip');
  await page.click('#navBoard');
  await page.keyboard.press('Control+k'); await type('invoice sync fun');
  await page.locator('#sqList [aria-label="Snippets"] .sq-row').first().click();
  ok(await page.evaluate(() => document.body.dataset.page) === 'snippets' && /Invoice sync function/.test(await page.textContent('#snippetsView')), 'picking a snippet opens it');
  await page.keyboard.press('Control+k'); await type('old invoice');
  await page.locator('#sqList [aria-label="Archived"] .sq-row').first().click();
  await page.waitForSelector('#detailBg.open');
  ok(await page.evaluate(() => document.body.dataset.page) === 'archive' && /Old invoice sync script/.test(await page.textContent('#detail')), 'an archived hit opens on the Archive page');
  await page.keyboard.press('Escape');

  /* ---------- Escape, "/" ---------- */
  await page.click('#navBoard');
  await page.keyboard.press('Control+k'); await type('sync');
  await page.keyboard.press('Escape');
  ok(!(await page.locator('#sqPop').isVisible()) && await focused() === 'sq', 'first Escape closes the list');
  await page.keyboard.press('Escape');
  ok(await focused() !== 'sq', 'second Escape leaves the box');
  await page.keyboard.press('/');
  ok(await focused() === 'boardSearch', '"/" still focuses the board search');
  await page.evaluate(() => document.activeElement.blur());

  /* ---------- phone: drawer ---------- */
  await page.setViewportSize({ width: 390, height: 800 });
  await wait(300);
  await page.keyboard.press('Control+k');
  await wait(400);
  ok(await page.evaluate(() => document.getElementById('app').classList.contains('menu-open')) && await focused() === 'sq', 'Ctrl+K opens the drawer and focuses the search');
  await type('sync');
  const ph = await page.locator('#sqPop').boundingBox(), si = await page.locator('#sq').boundingBox();
  ok(ph.y >= si.y + si.height && ph.x + ph.width <= 390 && ph.x >= 0, 'on a phone the results drop below the box inside the drawer');
  ok(!(await page.locator('#sqPop .sq-keys').isVisible()), 'key hints are hidden on a phone');
  await page.locator('#sqList [aria-label="Projects"] .sq-row, #sqList [aria-label="Groups"] .sq-row').first().click();
  await wait(300);
  ok(!(await page.evaluate(() => document.getElementById('app').classList.contains('menu-open'))), 'a pick closes the drawer');
  done();
});
