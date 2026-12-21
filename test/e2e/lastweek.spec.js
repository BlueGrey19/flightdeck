// Monday reminder: last week's board time that isn't ticked in the company system. A window on the first open of
// the week, and a banner on the Timesheet. The clock is faked: Wed 9 Dec 2026, so last week is Mon 30 Nov - Fri 4 Dec.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const NOW = new Date('2026-12-09T09:00:00Z');
const KEY = 'tb-lastweek-seen';
const item = (id, title, project, time) => ({ id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-11-01T00:00:00.000Z', time });
const t = (n, day, mins) => ({ id: 't-lw-000' + n, day, mins, cat: 'Build' });

// Mon: Acme 1h, Kestrel 30m. Tue: Acme 45m, Northwind 1h 30m (archived item). Wed: Acme 2h ticked at 1h (stale), Kestrel 30m.
// Saturday time is ignored. Missing in all: 6h 15m.
const SEED = { projects: ['Acme', 'Kestrel', 'Northwind'], projectColors: {}, coTicks: { '2026-12-02': { Acme: 60 } }, items: [
  item('i-lw-aaa1', 'Acme build', 'Acme', [t(1, '2026-11-30', 60), t(2, '2026-12-01', 45), t(3, '2026-12-02', 120), t(4, '2026-12-05', 60)]),
  item('i-lw-kkk2', 'Kestrel fixes', 'Kestrel', [t(5, '2026-11-30', 30), t(6, '2026-12-02', 30)])
] };
const ARCHIVE = { projects: [], items: [Object.assign(item('i-lw-nnn3', 'Northwind rollout', 'Northwind', [t(7, '2026-12-01', 90)]), { status: 'done', archivedAt: '2026-12-03T00:00:00.000Z' })] };

async function openApp(browser, app, ctxOpts, archive = ARCHIVE) {
  fs.writeFileSync(path.join(app.dataDir, 'archive.json'), JSON.stringify(archive));
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1300, height: 900 }, colorScheme: 'light', timezoneId: 'UTC' }, ctxOpts));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time: NOW });
  await page.goto(app.baseURL);
  await page.waitForSelector('#board .card');
  return { page, errors };
}
const seen = page => page.waitForFunction(k => localStorage.getItem(k) === '2026-12-07', KEY);

test.describe('last week, not everything ticked', () => {
  test.use({ seed: SEED });

  test('window on first open, once a week, then the banner until it is all ticked', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const { page, errors } = await openApp(browser, app);
    const win = page.locator('#lwBg.open');
    await win.waitFor();
    const rows = await page.$$eval('#lwList .lw-row', rs => rs.map(r => ({ day: r.querySelector('.lw-day').textContent, chips: [...r.querySelectorAll('.lw-chip')].map(c => c.textContent), chg: [...r.querySelectorAll('.lw-chg')].map(c => c.textContent), mins: r.querySelector('b').textContent })));
    ok(JSON.stringify(rows) === JSON.stringify([
      { day: 'Mon 30 Nov', chips: ['Acme', 'Kestrel'], chg: [], mins: '1h 30m' },
      { day: 'Tue 1 Dec', chips: ['Acme', 'Northwind'], chg: [], mins: '2h 15m' },
      { day: 'Wed 2 Dec', chips: ['Acme', 'Kestrel'], chg: ['Acme changed since you ticked it'], mins: '2h 30m' }
    ]), 'days, chips (archive counted, Saturday not), stale note: ' + JSON.stringify(rows));
    ok(await page.textContent('#lwList .lw-foot') === 'Not logged with the company6h 15m', 'footer total: ' + await page.textContent('#lwList .lw-foot'));
    ok(/last week|Last week/.test(await page.textContent('#lwTitle')) && await page.locator('#lwHoot svg').count() === 1, 'title and Hoot');
    ok(await page.textContent('#lwSub') !== '', 'subline: ' + await page.textContent('#lwSub'));
    await page.keyboard.press('Escape');
    ok(await page.locator('#lwBg.open').count() === 0, 'Esc closes');

    await page.goto(app.baseURL); // same week: not again
    await page.waitForSelector('#board .card');
    await seen(page);
    await page.waitForTimeout(500);
    ok(await page.locator('#lwBg.open').count() === 0, 'no window the second time this week');

    await page.click('#navTimesheet');
    const banner = page.locator('.lw-banner');
    await banner.waitFor();
    ok(/Last week: 6h 15m isn.t logged with the company yet\./.test(await banner.textContent()), 'banner: ' + await banner.textContent());
    ok(await page.locator('.lw-banner svg').count() === 1 && await page.locator('#lwShow').count() === 1, 'small Hoot and Show last week');
    await page.click('#lwShow');
    ok(/Mon 30 Nov/.test(await page.textContent('#tsRange')), 'shows last week: ' + await page.textContent('#tsRange'));
    ok(await page.locator('#lwShow').count() === 0 && await banner.count() === 1, 'no button when last week is shown');
    await page.locator('#tsBody tr.ts-ptot input[data-day="2026-12-02"][data-project="Acme"]').waitFor();

    for (const [d, p] of [['2026-11-30', 'Acme'], ['2026-11-30', 'Kestrel'], ['2026-12-01', 'Acme'], ['2026-12-01', 'Northwind'], ['2026-12-02', 'Acme'], ['2026-12-02', 'Kestrel']]) {
      const box = page.locator('#tsBody tr.ts-ptot input[data-day="' + d + '"][data-project="' + p + '"]');
      await box.click();
      await page.waitForFunction(([d, p]) => { const i = document.querySelector('#tsBody tr.ts-ptot input[data-day="' + d + '"][data-project="' + p + '"]'); return i && i.checked && !i.closest('.stale'); }, [d, p]);
    }
    await page.locator('.lw-banner').waitFor({ state: 'detached' });
    ok(true, 'banner gone once everything is ticked');
    ok(errors.length === 0, 'no page errors: ' + errors.join('; '));
    done();
  });

  test('Open last week lands on last week in the Timesheet', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const { page } = await openApp(browser, app);
    await page.locator('#lwBg.open').waitFor();
    await page.click('#lwOpen');
    ok(await page.locator('#lwBg.open').count() === 0, 'window closed');
    ok(await page.evaluate(() => location.hash) === '#timesheet' && /Mon 30 Nov – Sun 6 Dec/.test(await page.textContent('#tsRange')), 'Timesheet on last week: ' + await page.textContent('#tsRange'));
    done();
  });

  test('no window from the saved copy; it waits for the server', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const { page, errors } = await openApp(browser, app);
    await page.locator('#lwBg.open').waitFor();
    await page.click('#lwLater');
    await page.evaluate(k => localStorage.removeItem(k), KEY);
    // Server unreachable: the board opens from the saved copy, and the Timesheet still loads the archive.
    const down = route => route.abort();
    await page.route('**/api/session', down);
    await page.route('**/api/board', down);
    await page.reload();
    await page.waitForSelector('#board .card');
    const arch = page.waitForResponse(r => r.url().endsWith('/api/archive'));
    await page.click('#navTimesheet');
    await arch;
    await page.waitForTimeout(500);
    ok(await page.locator('#lwBg.open').count() === 0, 'no window from the saved copy');
    ok(await page.evaluate(k => localStorage.getItem(k), KEY) === null, 'the week is not marked as checked');
    await page.unroute('**/api/session');
    await page.unroute('**/api/board');
    await page.locator('#lwBg.open').waitFor({ timeout: 15000 });
    ok(true, 'window once the board comes from the server');
    ok(errors.length === 0, 'no page errors: ' + errors.join('; '));
    done();
  });

  test('Later and the backdrop close it; it waits for another open window', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const { page } = await openApp(browser, app);
    await page.locator('#lwBg.open').waitFor();
    await page.click('#lwLater');
    ok(await page.locator('#lwBg.open').count() === 0, 'Later closes');
    await page.evaluate(k => localStorage.removeItem(k), KEY);
    await page.goto(app.baseURL);
    await page.waitForSelector('#board .card');
    await page.locator('#lwBg.open').waitFor();
    await page.mouse.click(5, 5);
    ok(await page.locator('#lwBg.open').count() === 0, 'backdrop click closes');
    await page.evaluate(k => localStorage.removeItem(k), KEY);
    await page.goto(app.baseURL);
    await page.waitForSelector('#board .card');
    await page.locator('#lwBg.open').waitFor();
    done();
  });
});

test.describe('last week, all ticked', () => {
  test.use({ seed: { projects: ['Acme'], projectColors: {}, coTicks: { '2026-11-30': { Acme: 60 } }, items: [item('i-lw-aaa1', 'Acme build', 'Acme', [t(1, '2026-11-30', 60)])] } });

  test('no window and no banner', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const { page } = await openApp(browser, app, {}, { projects: [], items: [] });
    await seen(page); // the check has run, after the archive was in
    await page.click('#navTimesheet');
    await page.waitForSelector('#tsBody .ts-table, #tsBody .bubble, #tsBody .empty');
    ok(await page.locator('#lwBg.open').count() === 0, 'no window');
    ok(await page.locator('.lw-banner').count() === 0, 'no banner');
    done();
  });
});
