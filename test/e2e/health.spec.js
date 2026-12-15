// Hoot's health on the Timesheet: droplets (board time) and hearts (project totals ticked as logged in
// the company system) for the current week, his mood, and the ticks on the project totals.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const NOW = new Date('2026-12-09T09:00:00Z'); // a Wednesday; its week is Mon 7 - Sun 13 Dec 2026
const item = (id, title, project, extra) => Object.assign(
  { id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-12-01T00:00:00.000Z' }, extra || {});

test.describe('health', () => {
  // Board: Mon 6h, Tue 3h, and a Saturday last week. Company system: Mon ticked at 2h (stale: it is 6h now).
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, coTicks: { '2026-12-07': { Alpha: 120 } }, items: [
    item('i-hh-aaa1', 'Alpha task', 'Alpha', { time: [
      { id: 't-hh-0001', day: '2026-12-07', mins: 360, cat: 'Build' },
      { id: 't-hh-0002', day: '2026-12-08', mins: 180, cat: 'Build' },
      { id: 't-hh-0003', day: '2026-12-05', mins: 60, cat: 'Build' }
    ] })
  ] } });

  test('bars, mood and the ticks on project totals', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, colorScheme: 'light', timezoneId: 'UTC' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const disk = () => JSON.parse(fs.readFileSync(path.join(app.dataDir, 'board.json'), 'utf8'));
    const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (fn()) return true; await new Promise(r => setTimeout(r, 100)); } ok(false, 'timed out: ' + what); return false; };
    const open = async () => {
      await page.clock.install({ time: NOW });
      await page.goto(app.baseURL);
      await page.waitForSelector('#board .card');
      await page.clock.pauseAt(new Date(NOW.getTime() + 60000));
      await page.click('#navTimesheet');
      await page.waitForSelector('#tsBody .ts-table');
    };
    await open();

    const label = kind => page.getAttribute('#tsHealth svg[aria-label^="' + kind + '"]', 'aria-label');
    const mood = () => page.getAttribute('#tsHoot svg.sp', 'data-mood');
    const tick = d => page.locator('#tsBody tr.ts-ptot input[data-day="' + d + '"]');
    const heartsAre = async (v, what) => ok(await label('Hearts') === 'Hearts ' + v + ' of 5', what + ': ' + await label('Hearts'));

    ok(await label('Droplets') === 'Droplets 4 of 5', 'droplets: ' + await label('Droplets'));
    ok(await page.$eval('#tsHealth .ts-bar-ico svg', el => getComputedStyle(el).stroke) === 'none', 'pixel bars have no outline (global svg stroke would blur them into blobs)');
    await heartsAre('2.5', 'hearts from the stale Monday tick (2h stored): 10h short over Mon–Tue drains half the bar');
    ok(await page.locator('#tsHealth .ts-bar-num').count() === 0 && !/\d+h of \d+h|Week starts/.test(await page.textContent('#tsHealth')), 'bars have no numbers');
    ok(await mood() === 'idle', 'mid-week shortfall is not fatal: ' + await mood());
    ok((await page.locator('#tsHealth .ts-bar-ico.shake').count()) === 0, 'no bar is near empty, nothing shakes');
    await page.setViewportSize({ width: 1700, height: 900 });
    // Hoot's home: wide header = a flexible patch with the tree, narrow = today's 200px scene without it
    const patchW = () => page.$eval('#tsHoot', el => el.offsetWidth); // layout width: on a phone the patch is drawn scaled down
    ok(await page.locator('#tsHoot .peek').count() === 1 && await patchW() > 320 && await page.getAttribute('#tsHoot .patch-scene', 'data-wx') === 'clear', 'wide: tree scene, clear sky: ' + await patchW());
    await page.setViewportSize({ width: 700, height: 900 });
    for (let i = 0; i < 30 && await patchW() !== 200; i++) await new Promise(r => setTimeout(r, 100)); // the ResizeObserver redraws it
    ok(await page.locator('#tsHoot .peek').count() === 0 && await patchW() === 200, 'narrow: no tree, 200px: ' + await patchW());
    await page.setViewportSize({ width: 1300, height: 900 });
    ok((await page.locator('#tsHealth svg[shape-rendering="crispEdges"]').count()) === 2, 'two pixel bars');
    ok(await page.evaluate(() => { const h = document.querySelector('#timesheetView .hero'); return h.querySelector('h1').getBoundingClientRect().right < h.querySelector('#tsHealth').getBoundingClientRect().left; }), 'wide: bars sit right of the title');
    ok(await page.evaluate(() => { const k = document.querySelector('#timesheetView .kicker').getBoundingClientRect(), t = document.querySelector('#timesheetView h1').getBoundingClientRect(); return t.top - k.bottom < 16; }), 'title sits right under the kicker');

    // weekdays only unless the week has weekend time
    ok((await page.locator('#tsBody thead .ts-day').allTextContents()).join('|') === 'Mon7|Tue8|Wed9|Thu10|Fri11', 'Mon-Fri columns: ' + (await page.locator('#tsBody thead .ts-day').allTextContents()).join('|'));
    ok(await page.locator('#tsBody tr.ts-proj td').getAttribute('colspan') === '6', 'project row spans the 5 days and the total');

    // a checkbox on every project total with time, labelled; none where there is no time
    ok(await page.locator('#tsBody tr.ts-ptot input[type=checkbox]').count() === 2, 'two checkboxes (Mon, Tue)');
    ok(await tick('2026-12-07').getAttribute('aria-label') === 'Alpha Monday logged in company system', 'Mon labelled: ' + await tick('2026-12-07').getAttribute('aria-label'));
    ok(await tick('2026-12-08').getAttribute('aria-label') === 'Alpha Tuesday logged in company system', 'Tue labelled');
    ok(await tick('2026-12-07').isChecked() && !(await tick('2026-12-08').isChecked()), 'Mon is ticked, Tue is not');
    const staleLab = page.locator('#tsBody tr.ts-ptot label.ts-tick.stale');
    ok(await staleLab.count() === 1 && await staleLab.getAttribute('title') === 'Logged 2h, now 6h — tick again to update', 'stale tick: ' + await staleLab.getAttribute('title'));
    ok(await tick('2026-12-07').evaluate(el => getComputedStyle(el).appearance) === 'none', 'checkbox is custom-styled');

    // clicking the stale tick re-ticks with the current total (it does not untick)
    await tick('2026-12-07').click();
    await until(() => disk().coTicks['2026-12-07'] && disk().coTicks['2026-12-07'].Alpha === 360, 'Mon re-ticked at 6h');
    ok(await tick('2026-12-07').isChecked() && await page.locator('#tsBody label.ts-tick.stale').count() === 0, 'no longer stale');
    await heartsAre('3.5', 'hearts after the re-tick');

    // ticking Tuesday stores its total
    await tick('2026-12-08').click();
    await until(() => (disk().coTicks['2026-12-08'] || {}).Alpha === 180, 'Tue ticked at 3h');
    await heartsAre('4', 'hearts with Tue');
    ok(await mood() === 'happy', 'both bars at 4 icons: Hoot is happy: ' + await mood());

    // more time on Tuesday: the tick goes stale until ticked again
    const add = await page.evaluate(() => fetch('/api/items/i-hh-aaa1/time', { method: 'POST', headers: { 'X-Triage': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 't-hh-0004', day: '2026-12-08', mins: 25, cat: 'Build' }) }).then(r => r.status));
    ok(add === 200, 'time added Tuesday');
    await page.reload();
    await page.waitForSelector('#tsBody .ts-table');
    await heartsAre('4', 'hearts persist across a reload');
    ok(await tick('2026-12-08').isChecked() && await tick('2026-12-08').locator('xpath=..').getAttribute('title') === 'Logged 3h, now 3h 30m — tick again to update', 'Tue is stale (25m rounds to 30m)');
    await tick('2026-12-08').click();
    await until(() => disk().coTicks['2026-12-08'].Alpha === 210, 'Tue re-ticked at 3h 30m');
    ok(await page.locator('#tsBody label.ts-tick.stale').count() === 0, 'Tue no longer stale');

    // unticking deletes; hearts sum every tick, including projects not in the table
    await tick('2026-12-07').click();
    await until(() => !disk().coTicks['2026-12-07'], 'Mon unticked');
    await heartsAre('3', 'hearts after unticking Mon');
    const ghost = await page.evaluate(() => fetch('/api/co-ticks/2026-12-07', { method: 'PUT', headers: { 'X-Triage': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: 'Ghost', mins: 240 }) }).then(r => r.status));
    ok(ghost === 200, 'tick for a project with no rows');
    await page.reload();
    await page.waitForSelector('#tsBody .ts-table');
    await heartsAre('4', 'hearts count ticks that have no visible row');

    // weekend columns appear for a week with weekend time; the bars stay on this week
    await page.click('#tsPrev');
    ok((await page.locator('#tsBody thead .ts-day').allTextContents()).join('|') === 'Mon30|Tue1|Wed2|Thu3|Fri4|Sat5', 'Saturday shown: ' + (await page.locator('#tsBody thead .ts-day').allTextContents()).join('|'));
    await heartsAre('4', 'bars stay on this week');
    await page.click('#tsThis');

    // Hoot's patch: scenery with his sprite in the walker
    ok(await page.locator('#tsHoot svg.patch-scene:not(.patch-fx)').count() === 1 && await page.locator('#tsHoot .hoot-walker svg.sp[data-who="hoot"]').count() === 1, 'patch scenery with Hoot inside');
    // and he does walk: the first walk starts within ~3s of the page loading
    await page.reload();
    await page.clock.resume(); // the clock is paused for the rest of this test; his timers need it running
    await page.waitForFunction(() => { const w = document.querySelector('#tsHoot .hoot-walker'); return w && w.classList.contains('walking') && getComputedStyle(w).transform.split(',')[4] > 0; }, null, { timeout: 8000 });
    // reduced motion: he stays at his spot, no transition (first walk would start within ~3s)
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await page.clock.resume();
    await page.waitForSelector('#tsHoot .hoot-walker');
    await page.waitForTimeout(3300);
    const still = await page.$eval('#tsHoot .hoot-walker', el => { const c = getComputedStyle(el); return c.transitionDuration + '|' + c.transform; });
    ok(/^0s\|(none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(still), 'reduced motion: Hoot does not walk: ' + still);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // crew off: no Hoot, no bars; the company-log ticks on the project totals stay
    await page.evaluate(() => localStorage.setItem('triage.crew', 'off'));
    await page.reload();
    await page.waitForSelector('.ts-tick-in');
    ok(await page.locator('#tsHoot svg').count() === 0 && await page.locator('#tsHealth svg').count() === 0, 'no bars without the crew');
    ok(await page.locator('.ts-tick-in').count() > 0, 'project-total ticks stay without the crew');
    ok(await page.locator('.ts-nudge').count() === 0, 'no description line under the bars');
    await page.evaluate(() => localStorage.setItem('triage.crew', 'on'));
    await page.reload();
    await page.waitForSelector('#tsHealth svg');

    // phone: one slim header row, Hoot and the bars side by side (the title is in the top bar)
    await page.setViewportSize({ width: 390, height: 800 });
    ok(await page.evaluate(() => { const h = document.querySelector('#timesheetView .hero'); return h.getBoundingClientRect().height < 80 && h.querySelector('#tsHoot').getBoundingClientRect().right <= h.querySelector('#tsHealth').getBoundingClientRect().left + 1; }), 'phone: Hoot and the bars in one slim row');
    ok(errors.length === 0, 'no page errors: ' + errors.join('; '));
    await ctx.close();
    done();
  });
});
