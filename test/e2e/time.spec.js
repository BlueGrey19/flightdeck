// Time tracking in the browser: the timer, the Stop window, welcome back, switching, entries in the popup,
// offline, and the Timesheet page. Time is controlled with page.clock (the server's clock is real).
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const NOW = new Date('2026-11-25T09:00:00Z'); // a Wednesday; its week is Mon 23 - Sun 29 Nov 2026
const MIN = 60000;

const item = (id, title, project, extra) => Object.assign(
  { id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-11-01T00:00:00.000Z' }, extra || {});

const CTX = { viewport: { width: 1300, height: 900 }, colorScheme: 'light', timezoneId: 'UTC', permissions: ['clipboard-read', 'clipboard-write'] };

function helpers(page, app) {
  const disk = () => JSON.parse(fs.readFileSync(path.join(app.dataDir, 'board.json'), 'utf8'));
  const saved = () => page.waitForFunction(() => document.querySelector('#side [data-sync]').dataset.state === 'ok', null, { timeout: 15000 });
  const card = t => page.locator('.card[aria-label="' + t + '"]');
  const entries = id => (disk().items.find(i => i.id === id) || {}).time || [];
  const bar = page.locator('#timerBar');
  // By default the clock stops once the page is up and only moves when a test moves it, so
  // elapsed times are exact. (The timesheet test lets it run.)
  const open = async (still = true) => {
    await page.clock.install({ time: NOW });
    await page.goto(app.baseURL);
    await page.waitForSelector('#board .card');
    if (still) await page.clock.pauseAt(new Date(NOW.getTime() + MIN));
  };
  return { disk, saved, card, entries, bar, open };
}

/* ---------------------------------------------------------------- the timer and the popup */

test.describe('timer', () => {
  test.use({ seed: { projects: ['Alpha', 'Beta'], projectColors: {}, items: [item('i-tt-aaa1', 'Alpha task', 'Alpha'), item('i-tt-bbb2', 'Beta task', 'Beta')] } });

  test('start, switch, stop, and the popup', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { disk, saved, card, entries, bar, open } = helpers(page, app);
    await open();
    const txt = async loc => ((await loc.textContent()) || '').replace(/\s+/g, ' ').trim();

    // 1. start on a card: header chip, live counter on the card, saved to disk
    ok(await card('Alpha task').locator('.ttl').count() === 0, 'no total chip before any time');
    await card('Alpha task').locator('[data-act="timer-start"]').click();
    ok(await bar.isVisible(), 'header chip shows');
    ok(/Alpha task/.test(await txt(bar)) && /0:00/.test(await txt(bar)), 'chip: ' + await txt(bar));
    ok(await card('Alpha task').locator('.trun .t-live').count() === 1, 'running card has the live counter + stop');
    ok(await card('Alpha task').locator('[data-act="timer-start"]').count() === 0, 'running card has no start button');
    await saved();
    ok(disk().timer && disk().timer.item === 'i-tt-aaa1' && /^t-/.test(disk().timer.id), 'timer saved on the board');
    await page.clock.runFor(42 * 1000);
    ok(/0:42/.test(await txt(bar.locator('.t-live'))), 'header counts: ' + await txt(bar.locator('.t-live')));
    ok((await txt(card('Alpha task').locator('.t-live'))) === '0:42', 'card counts too');

    // the chip is on every page; clicking the title opens the item
    for (const nav of ['#navSnips', '#navArchive', '#navTimesheet']) {
      await page.click(nav);
      ok(await bar.isVisible(), 'chip visible after ' + nav);
    }
    await bar.locator('.tb-title').click();
    await page.waitForSelector('#detailBg.open');
    ok((await txt(page.locator('#detail h2'))) === 'Alpha task' && await page.locator('#boardView').isVisible(), 'title opens the item on the board');
    ok(await page.locator('#detail .te-run.on').count() === 1, 'popup shows it running');
    await page.keyboard.press('Escape');

    // 2. switch to the other item: the first gets an entry, only one timer runs
    await page.clock.runFor(24 * MIN + 18 * 1000); // 25:00 in total
    await card('Beta task').locator('[data-act="timer-start"]').click();
    await page.click('#stLog'); // switching asks first
    ok(/Stopped “Alpha task” \(25m\) · started “Beta task”/.test(await txt(page.locator('.toast'))), 'toast: ' + await txt(page.locator('.toast')));
    ok(await page.locator('.trun').count() === 1 && /Beta task/.test(await txt(bar)), 'one timer, on Beta');
    ok((await txt(card('Alpha task').locator('.ttl'))) === '25m', 'Alpha shows 25m');
    await saved();
    ok(entries('i-tt-aaa1').length === 1 && entries('i-tt-aaa1')[0].mins === 25 && entries('i-tt-aaa1')[0].day === '2026-11-25', 'entry on Alpha saved');
    ok(disk().timer.item === 'i-tt-bbb2', 'timer now on Beta');

    // 3. stop from the header: 3m10s is logged as 4m
    await page.clock.runFor(3 * MIN + 10 * 1000);
    await bar.locator('.tb-stop').click();
    await page.click('#stLog');
    ok(await bar.isHidden(), 'chip hides when stopped');
    await saved();
    ok(entries('i-tt-bbb2').length === 1 && entries('i-tt-bbb2')[0].mins === 4 && disk().timer === undefined, 'stopped: 4m saved, no timer');
    ok(!!entries('i-tt-bbb2')[0].start, 'timer entries keep their start time');

    // 4. popup: total, add (1h30), bad input, edit, delete + undo
    await card('Alpha task').click();
    await page.waitForSelector('#detail #timeSec');
    ok(/25m total/.test(await txt(page.locator('#timeSec .d-labelrow'))), 'popup total: ' + await txt(page.locator('#timeSec .d-labelrow')));
    ok((await txt(page.locator('#timeSec .te-day'))) === 'Wed 25 Nov', 'entry day label');
    await page.fill('#timeSec [data-f="add-dur"]', 'abc');
    await page.keyboard.press('Enter');
    ok(/Couldn’t read that time/.test(await txt(page.locator('#timeSec .te-err[data-where="add"]'))), 'unparseable shows an error');
    await page.fill('#timeSec [data-f="add-dur"]', '1h30');
    ok((await txt(page.locator('#timeSec .te-err[data-where="add"]'))) === '', 'error clears when typing');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /1h 30m/.test(document.querySelector('#timeSec .te-list').textContent));
    ok(/1h 55m total/.test(await txt(page.locator('#timeSec .d-labelrow'))), 'total updated: ' + await txt(page.locator('#timeSec .d-labelrow')));
    ok((await page.inputValue('#timeSec [data-f="add-dur"]')) === '', 'add box cleared');
    await saved();
    const added = entries('i-tt-aaa1').filter(e => e.mins === 90);
    ok(added.length === 1 && added[0].day === '2026-11-25' && /^t-/.test(added[0].id), 'manual entry saved');
    ok((await txt(card('Alpha task').locator('.ttl'))) === '1h 55m', 'card total chip');

    const row90 = () => page.locator('#timeSec .te', { hasText: '1h 30m' });
    await row90().locator('.te-main').click();
    await page.fill('#timeSec [data-f="ed-dur"]', '2h');
    const dayBtn = page.locator('#timeSec [data-f="ed-day"]');
    ok(await page.locator('#timeSec input[type="date"]').count() === 0 && (await txt(dayBtn)) === 'Today', 'styled date button, no native date input: ' + await txt(dayBtn));
    await dayBtn.click();
    ok(await page.locator('.dp:not([hidden])').count() === 1 && /November 2026/.test(await txt(page.locator('.dp-month'))) && await page.locator('.dp-day.sel[data-d="2026-11-25"].today').count() === 1, 'calendar opens on the entry\'s month, today ringed and selected');
    await page.keyboard.press('ArrowLeft');
    ok(await page.evaluate(() => document.activeElement.dataset.d) === '2026-11-24', 'arrow keys move the day');
    await page.keyboard.press('Escape');
    ok(await page.locator('.dp:not([hidden])').count() === 0 && await page.locator('#timeSec .te.editing').count() === 1 && await page.evaluate(() => document.activeElement === document.querySelector('#timeSec [data-f="ed-day"]')), 'Escape closes only the calendar and returns focus to the button');
    await dayBtn.click();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    ok((await txt(dayBtn)) === 'Yesterday', 'Enter picks: ' + await txt(dayBtn));
    await dayBtn.click(); await page.click('.dp [data-dp="prev"]'); await page.click('.dp-day[data-d="2026-10-31"]');
    ok((await txt(dayBtn)) === 'Sat 31 Oct', 'previous month works: ' + await txt(dayBtn));
    await dayBtn.click(); await page.click('.dp [data-dp="yesterday"]');
    ok((await txt(dayBtn)) === 'Yesterday', 'the Yesterday shortcut');
    await page.fill('#timeSec [data-f="ed-note"]', 'Spec review');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /Spec review/.test(document.querySelector('#timeSec .te-list').textContent));
    await saved();
    const edited = entries('i-tt-aaa1').filter(e => e.id === added[0].id)[0];
    ok(edited.mins === 120 && edited.day === '2026-11-24' && edited.note === 'Spec review', 'edit saved: ' + JSON.stringify(edited));
    ok((await txt(page.locator('#timeSec .te-day').first())) === 'Wed 25 Nov' && (await txt(page.locator('#timeSec .te-dur').first())) === '25m', 'newest day first');
    await page.locator('#timeSec .te', { hasText: 'Spec review' }).locator('.te-main').click();
    await page.keyboard.press('Escape');
    ok(await page.locator('#detailBg.open').count() === 1 && await page.locator('#timeSec .te-edit').count() === 0, 'Esc cancels the edit, popup stays');

    await page.locator('#timeSec .te', { hasText: 'Spec review' }).locator('.te-rm').click();
    await saved();
    ok(!entries('i-tt-aaa1').some(e => e.id === added[0].id), 'delete saved');
    ok(await page.locator('.toast-btn').isVisible(), 'delete offers Undo');
    await page.locator('.toast-btn').click();
    await saved();
    const back = entries('i-tt-aaa1').filter(e => e.id === added[0].id)[0];
    ok(back && back.mins === 120 && back.note === 'Spec review' && back.day === '2026-11-24', 'undo puts the same entry back');
    ok(await page.locator('#timeSec .te', { hasText: 'Spec review' }).count() === 1, 'and shows it');

    // T starts / stops the timer on the open item
    await page.keyboard.press('t');
    ok(await bar.isVisible() && /Alpha task/.test(await txt(bar)), 'T starts the timer on the open item');
    await page.keyboard.press('t');
    await page.click('#stLog');
    ok(await bar.isHidden(), 'T stops it');
    await saved();

    // a time typed in the add row survives the popup being rebuilt by a save
    await page.fill('#timeSec [data-f="add-dur"]', '15');
    await page.fill('#timeSec [data-f="add-note"]', 'half typed');
    await page.locator('.d-status [data-ds="doing"]').click();
    await saved();
    ok((await page.inputValue('#timeSec [data-f="add-dur"]')) === '15' && (await page.inputValue('#timeSec [data-f="add-note"]')) === 'half typed', 'typing is kept across a rebuild');

    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });
});

/* ---------------------------------------------------------------- long timers */

test.describe('stop window, long timers', () => {
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [item('i-tt-aaa1', 'Alpha task', 'Alpha'), item('i-tt-bbb2', 'Beta task', 'Alpha')] } });

  test('asks first, fixes the start, keeps running, discards', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { disk, saved, card, entries, bar, open } = helpers(page, app);
    await open();
    const dlg = page.locator('#stopBg');

    // the Stop window shows the measured time; fix the start, then log
    await card('Alpha task').locator('[data-act="timer-start"]').click();
    await saved();
    const day1 = disk().timer.start.slice(0, 10);
    await page.clock.fastForward('11:00:00');
    await page.click('#backKeep'); // a long jump with the timer running: Welcome back asks (checked below)
    await bar.locator('.tb-stop').click();
    ok(await dlg.isVisible(), 'window opens for 11 hours');
    ok((await page.textContent('#stLog')) === 'Log 11h' && (await page.textContent('#stDur')) === '11h', 'shows the measured time: ' + await page.textContent('#stLog'));
    ok(await bar.isVisible() && !disk().items[0].time, 'nothing saved yet, timer still running');
    await page.fill('#stIn0', 'lots');
    await page.keyboard.press('Tab');
    ok(/Type a time like/.test(await page.textContent('#stErr')) && await dlg.isVisible(), 'bad time is refused');
    ok(/^\d\d:\d\d$/.test(await page.inputValue('#stIn0')), 'the box goes back to the last good time: ' + await page.inputValue('#stIn0'));
    await page.fill('#stIn0', '12:01');
    await page.keyboard.press('Tab');
    ok((await page.textContent('#stLog')) === 'Log 8h', 'typing a new Started changes the time to log: ' + await page.textContent('#stLog'));
    await page.click('#stLog');
    ok(await dlg.isHidden() && await bar.isHidden(), 'window closes, timer stopped');
    await saved();
    ok(entries('i-tt-aaa1').length === 1 && entries('i-tt-aaa1')[0].mins === 480 && entries('i-tt-aaa1')[0].day === day1, 'edited 8h saved on the start day');
    ok(entries('i-tt-aaa1')[0].start === day1 + 'T12:01:00.000Z', 'and the corrected start is the entry start: ' + entries('i-tt-aaa1')[0].start);

    // Esc keeps it running
    await card('Alpha task').locator('[data-act="timer-start"]').click();
    await saved();
    await page.clock.fastForward('12:00:00');
    await page.click('#backKeep'); // a long jump with the timer running: Welcome back asks (checked below)
    await bar.locator('.tb-stop').click();
    await page.keyboard.press('Escape');
    ok(await dlg.isHidden() && await bar.isVisible(), 'Esc leaves the timer running');
    await bar.locator('.tb-stop').click();
    await page.click('#stKeep');
    ok(await bar.isVisible(), 'Keep running leaves it running');

    // starting another item: asked first, then it starts
    await card('Beta task').locator('[data-act="timer-start"]').click();
    ok(await dlg.isVisible(), 'switching away from a timer asks first');
    await page.click('#stLog'); // keep the measured time (12h)
    await page.waitForFunction(() => /Beta task/.test(document.querySelector('#timerBar').textContent));
    await saved();
    ok(entries('i-tt-aaa1').some(e => e.mins === 720) && disk().timer.item === 'i-tt-bbb2', '12h logged, Beta now running');

    // discard
    await page.clock.fastForward('13:00:00');
    await page.click('#backKeep'); // a long jump with the timer running: Welcome back asks (checked below)
    await bar.locator('.tb-stop').click();
    await page.click('#stDiscard');
    ok(await bar.isHidden(), 'discarded');
    await saved();
    ok(disk().timer === undefined && !entries('i-tt-bbb2').length, 'discard logs nothing');

    // archiving the item that is being timed logs the timer first
    await card('Alpha task').locator('[data-act="timer-start"]').click();
    await saved();
    await page.clock.runFor(7 * MIN);
    await card('Alpha task').locator('[data-act="more"]').click();
    await page.click('#pop [data-a="archive"]');
    await page.click('#stLog');
    await saved();
    ok(disk().timer === undefined && !disk().items.some(i => i.id === 'i-tt-aaa1'), 'timer cleared, item archived');
    const arch = JSON.parse(fs.readFileSync(path.join(app.dataDir, 'archive.json'), 'utf8'));
    const archived = arch.items.find(i => i.id === 'i-tt-aaa1');
    ok(archived && archived.time.some(e => e.mins === 7) && archived.time.length === 3, 'the archived item kept its entries, incl. the 7m just logged');

    // deleting the item that is being timed asks too: Keep running backs out, Discard deletes
    const delBeta = async () => {
      await card('Beta task').locator('[data-act="more"]').click();
      await page.click('#pop [data-a="del"]');
      await page.click('#cOk');
    };
    await card('Beta task').locator('[data-act="timer-start"]').click();
    await saved();
    await page.clock.runFor(5 * MIN);
    await delBeta();
    ok(await dlg.isVisible(), 'delete opens the Stop window');
    await page.click('#stKeep');
    ok(await bar.isVisible() && await card('Beta task').count() === 1, 'Keep running: item and timer stay');
    await delBeta();
    await page.click('#stDiscard');
    await saved();
    ok(disk().timer === undefined && !disk().items.some(i => i.id === 'i-tt-bbb2') && await bar.isHidden(), 'Discard: timer gone, item deleted');

    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });
});

/* ---------------------------------------------------------------- the Stop window */

test.describe('stop window', () => {
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [item('i-tt-aaa1', 'Alpha task', 'Alpha'), item('i-tt-bbb2', 'Beta task', 'Alpha')] } });

  test('nudges, limits, corrected start, midnight, Enter', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { disk, saved, card, entries, bar, open } = helpers(page, app);
    await open(); // paused at 09:01 on Wed 25 Nov (UTC); the timer starts then
    const dlg = page.locator('#stopBg');
    const val = id => page.inputValue(id);
    const nudge = n => page.click('#stopBg [data-n="' + n + '"]');
    const activeBox = () => page.evaluate(() => document.querySelector('#stopBg .st-box.active').dataset.i);

    await card('Alpha task').locator('[data-act="timer-start"]').click();
    await saved();
    await page.clock.runFor(60 * MIN); // now 10:01
    await bar.locator('.tb-stop').click();
    ok(await dlg.isVisible() && (await dlg.locator('[role="dialog"]').getAttribute('aria-modal')) === 'true', 'every stop opens the window');
    ok((await page.textContent('#stopSub')) === 'Alpha task · Wed 25 Nov', 'subtitle: ' + await page.textContent('#stopSub'));
    ok(await val('#stIn0') === '09:01' && await val('#stIn1') === '10:01', 'Started and Stopped prefilled: ' + await val('#stIn0') + ' / ' + await val('#stIn1'));
    ok(await activeBox() === '1' && (await page.textContent('#stLog')) === 'Log 1h', 'Stopped is active; ' + await page.textContent('#stLog'));
    ok(await page.evaluate(() => document.querySelector('#stIn0').type === 'text' && document.querySelector('#stIn1').type === 'text'), 'plain text inputs, no native pickers');
    ok(await page.locator('#stopBg [data-n="5"]').isDisabled() && await page.locator('#stopBg [data-n="15"]').isDisabled(), 'can\'t nudge Stopped past now');

    // nudges move only the active box
    await nudge(-15);
    ok(await val('#stIn1') === '09:46' && await val('#stIn0') === '09:01', 'minus 15 moves Stopped only: ' + await val('#stIn1'));
    ok((await page.textContent('#stLog')) === 'Log 45m', 'duration follows: ' + await page.textContent('#stLog'));
    await nudge(15);
    ok(await val('#stIn1') === '10:01', 'plus 15 moves it back');
    await page.click('#stIn0');
    ok(await activeBox() === '0', 'clicking Started makes it active');
    await nudge(15);
    ok(await val('#stIn0') === '09:16' && await val('#stIn1') === '10:01', 'nudge now moves Started only: ' + await val('#stIn0'));
    await page.click('#stIn1');
    ok(await activeBox() === '1', 'and back to Stopped');
    for (const n of ['-15', '-15', '-5', '-5']) await nudge(n); // down to 09:21, five minutes after Started
    ok(await page.locator('#stopBg [data-n="-5"]').isDisabled() && await page.locator('#stopBg [data-n="-15"]').isDisabled(), 'minus is disabled at the one-minute floor');
    await page.fill('#stIn1', '10:30');
    await page.keyboard.press('Tab');
    ok(/later than now/.test(await page.textContent('#stErr')) && await val('#stIn1') === '09:21', 'a typed time after now is refused: ' + await page.textContent('#stErr'));
    await page.fill('#stIn1', '09:10');
    await page.keyboard.press('Tab');
    ok(/at least a minute/.test(await page.textContent('#stErr')), 'Stopped before Started is refused: ' + await page.textContent('#stErr'));
    await page.fill('#stIn1', '10:01');
    await page.keyboard.press('Tab');
    ok(await page.textContent('#stErr') === '' && await val('#stIn1') === '10:01', 'a good typed time is accepted');

    // the corrected start is the entry's start and day
    await page.click('#stLog');
    ok(await dlg.isHidden() && await bar.isHidden(), 'logging closes the window');
    await saved();
    const e1 = entries('i-tt-aaa1');
    ok(e1.length === 1 && e1[0].mins === 45 && e1[0].start === '2026-11-25T09:16:00.000Z' && e1[0].day === '2026-11-25', 'entry: 45m from the corrected start: ' + JSON.stringify(e1[0]));

    // a timer that crossed midnight: the day shows, a typed Started late the day before works
    await card('Beta task').locator('[data-act="timer-start"]').click(); // 10:01
    await saved();
    await page.clock.fastForward('15:30:00'); // 01:31 on Thu 26
    await page.click('#backKeep');
    await bar.locator('.tb-stop').click();
    ok((await page.textContent('#stDay1')) === 'Thu 26 Nov' && (await page.textContent('#stDay0')) === '', 'the next day is shown next to Stopped');
    ok((await page.textContent('#stLog')) === 'Log 15h 30m', 'across midnight: ' + await page.textContent('#stLog'));
    await nudge(-15);
    ok(await val('#stIn1') === '01:16' && (await page.textContent('#stDay1')) === 'Thu 26 Nov', 'nudges work across midnight');
    await page.fill('#stIn0', '23:30');
    await page.keyboard.press('Enter'); // Enter logs
    await page.waitForSelector('#stopBg:not(.open)', { state: 'attached' });
    await saved();
    const e2 = entries('i-tt-bbb2');
    ok(e2.length === 1 && e2[0].mins === 106 && e2[0].day === '2026-11-25' && e2[0].start === '2026-11-25T23:30:00.000Z', 'Enter logged 23:30 to 01:16 on the start day: ' + JSON.stringify(e2[0]));

    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });

  test('Tab stays inside, focus comes back', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const { card, bar, open } = helpers(page, app);
    await open();
    await card('Alpha task').locator('[data-act="timer-start"]').click();
    await bar.locator('.tb-stop').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('#stopBg.open', { timeout: 3000 }).catch(() => {});
    ok(await page.locator('#stopBg.open').count() === 1, 'opened from the keyboard');
    let inside = true;
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); inside = inside && await page.evaluate(() => !!document.activeElement.closest('#stopBg')); }
    ok(inside, 'twelve Tabs never leave the window');
    await page.keyboard.press('Escape');
    ok(await page.locator('#stopBg.open').count() === 0 && await bar.isVisible(), 'Escape keeps it running');
    ok(await page.evaluate(() => document.activeElement.className) === 'tb-stop', 'focus returns to the Stop button');
    await ctx.close();
    done();
  });
});

test.describe('stop window category and description', () => {
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [
    item('i-tt-aaa1', 'Alpha task', 'Alpha', { time: [{ id: 't-old-0001', day: '2026-11-20', mins: 10, cat: 'Build' }] }),
    item('i-tt-bbb2', 'Beta task', 'Alpha')] } });

  test('saved on the entry, Enter logs, switching saves them on the old timer', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    // Its seed has unticked time last week; mark this week's reminder as seen so the popup stays out of the way.
    const mon = new Date(NOW); mon.setUTCDate(mon.getUTCDate() - (mon.getUTCDay() + 6) % 7); // the clock is faked to NOW, in UTC
    await page.addInitScript(wk => localStorage.setItem('tb-lastweek-seen', wk), mon.toISOString().slice(0, 10));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { saved, card, entries, bar, open } = helpers(page, app);
    await open();
    const pick = name => page.locator('.pop button', { hasText: name }).click();

    await card('Alpha task').locator('[data-act="timer-start"]').click();
    await saved();
    await page.clock.runFor(30 * MIN);
    await bar.locator('.tb-stop').click();
    ok((await page.textContent('#stCatBtn')).trim() === 'Build' && (await page.textContent('#stCatHint')) === 'Same as last time on this item', 'starts on the last category: ' + await page.textContent('#stCatBtn'));
    ok(await page.inputValue('#stDesc') === '' && await page.getAttribute('#stDesc', 'maxlength') === '200', 'empty description, 200 max');
    await page.click('#stCatBtn');
    await pick('Research');
    ok((await page.textContent('#stCatHint')) === 'Changed from Build' && await page.locator('#stopBg.open').count() === 1, 'hint changes, window stays open');
    await page.fill('#stDesc', 'Read the spec');
    await page.keyboard.press('Enter'); // Enter in Description logs
    await page.waitForSelector('#stopBg:not(.open)', { state: 'attached' });
    await saved();
    const e1 = entries('i-tt-aaa1')[1];
    ok(e1 && e1.cat === 'Research' && e1.note === 'Read the spec', 'entry has both: ' + JSON.stringify(e1));

    // opens fresh next time, back on the item's last category
    await card('Alpha task').locator('[data-act="timer-start"]').click();
    await saved();
    await page.clock.runFor(5 * MIN);
    await bar.locator('.tb-stop').click();
    ok((await page.textContent('#stCatBtn')).trim() === 'Research' && await page.inputValue('#stDesc') === '', 'reset on open, default is now Research');
    await page.click('#stCatBtn');
    await page.keyboard.press('Escape'); // closes the list first
    ok(await page.locator('#stopBg.open').count() === 1 && await page.getAttribute('#stCatBtn', 'aria-expanded') === 'false', 'Escape closes the open list, not the window');
    await page.click('#stKeep');

    // switching: the old timer's entry gets the chosen category and description
    await card('Beta task').locator('[data-act="timer-start"]').click();
    await page.click('#stCatBtn');
    await pick('Brainstorms');
    await page.fill('#stDesc', 'Ideas');
    await page.click('#stLog');
    await saved();
    const e2 = entries('i-tt-aaa1')[2];
    ok(e2 && e2.cat === 'Brainstorms' && e2.note === 'Ideas', 'switch saved cat and note: ' + JSON.stringify(e2));

    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });
});

/* ---------------------------------------------------------------- welcome back */

test.describe('welcome back', () => {
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [item('i-tt-aaa1', 'Alpha task', 'Alpha')],
    timer: { item: 'i-tt-aaa1', start: new Date(NOW.getTime() - 2 * 3600000).toISOString(), id: 't-wb-0001' } } });

  test('after 30+ minutes away, once; "I stopped" opens the Stop window', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    // the next load sees this as the last time the app was visible
    await page.addInitScript(() => {
      const v = sessionStorage.getItem('wb-seen');
      if (v) { localStorage.setItem('tb-seen', v); sessionStorage.removeItem('wb-seen'); }
    });
    await page.clock.install({ time: NOW });
    const seenAt = async minsAgo => { await page.evaluate(v => sessionStorage.setItem('wb-seen', v), String(NOW.getTime() - minsAgo * MIN)); await page.reload(); await page.waitForSelector('#board .card'); };
    await page.goto(app.baseURL);
    await page.waitForSelector('#board .card');
    await page.waitForTimeout(500);
    ok(await page.locator('#backBg.open').count() === 0, 'no window when nothing was stored');

    await seenAt(10);
    await page.waitForTimeout(800);
    ok(await page.locator('#backBg.open').count() === 0, 'away only 10 minutes: no window');
    await seenAt(180); // gone before the timer even started (e.g. it was started on a phone)
    await page.waitForTimeout(800);
    ok(await page.locator('#backBg.open').count() === 0, 'timer started after the last visit: no window');

    await seenAt(40);
    await page.waitForSelector('#backBg.open');
    const msg = ((await page.textContent('#backMsg')) || '').replace(/\s+/g, ' ');
    ok(/Your timer on Alpha task has been running for 2h( 1m)?\./.test(msg) && (await page.textContent('#backTitle')) === 'Welcome back! Still working on it?', 'text: ' + msg);
    ok(await page.evaluate(() => document.activeElement.id) === 'backStopped', 'I stopped has focus');
    await page.click('#backKeep');
    ok(await page.locator('#backBg.open').count() === 0 && await page.locator('#timerBar').isVisible(), 'Yes, keep going: closes, timer keeps running');
    ok(Number(await page.evaluate(() => localStorage.getItem('tb-seen'))) >= NOW.getTime() - 1000, 'last seen moved on, so it does not ask again');

    await seenAt(40);
    await page.waitForSelector('#backBg.open');
    await page.click('#backStopped');
    ok(await page.locator('#backBg.open').count() === 0 && await page.locator('#stopBg.open').count() === 1, 'I stopped: swaps to the Stop window');
    ok(/^\d\d:\d\d$/.test(await page.inputValue('#stIn1')) && (await page.evaluate(() => document.querySelector('#stopBg .st-box.active').dataset.i)) === '1', 'Stopped is active, filled with now');
    ok(/^Log 2h( 1m)?$/.test(await page.textContent('#stLog')), 'ready to nudge back: ' + await page.textContent('#stLog'));
    await ctx.close();
    done();
  });
});

/* ---------------------------------------------------------------- the entry list */

test.describe('entry list', () => {
  const t = (id, day, mins, extra) => Object.assign({ id, day, mins, cat: 'Build' }, extra || {});
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [item('i-tt-aaa1', 'Alpha task', 'Alpha', { time: [
    t('t-el-0001', '2026-11-25', 75, { note: 'A very long note that goes on and on so it has to be cut with an ellipsis in the popup list' }),
    t('t-el-0002', '2026-11-24', 30, { cat: 'Testing & Troubleshooting' })
  ] })] } });

  test('a pencil on every entry opens the edit row', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const { card, open } = helpers(page, app);
    await open();
    await card('Alpha task').click();
    await page.waitForSelector('#timeSec .te');
    const row = page.locator('#timeSec .te', { hasText: '1h 15m' });
    const pencil = row.locator('.te-ed');
    ok(/^Edit time entry: /.test(await pencil.getAttribute('aria-label')), 'pencil label: ' + await pencil.getAttribute('aria-label'));
    ok((await row.locator('.te-note').getAttribute('title')).startsWith('A very long note'), 'full note in the tooltip');
    ok(await row.locator('.te-note').evaluate(n => n.scrollWidth > n.clientWidth), 'the long note is cut with an ellipsis');
    const box = await pencil.boundingBox();
    ok(box.width >= 32 && box.height >= 32, 'pencil hit area ' + box.width + 'x' + box.height);
    await pencil.click();
    ok(await page.locator('#timeSec .te.editing [data-f="ed-dur"]').isVisible() && (await page.inputValue('#timeSec [data-f="ed-dur"]')) === '1h 15m', 'the pencil opens the edit row');
    await page.click('#timeSec [data-dact="time-cancel"]');
    await page.locator('#timeSec .te', { hasText: '30m' }).locator('.te-main').click();
    ok(await page.locator('#timeSec .te.editing').count() === 1, 'clicking the entry still opens it');
    await ctx.close();
    done();
  });
});

/* ---------------------------------------------------------------- offline */

test.describe('offline', () => {
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [item('i-tt-aaa1', 'Alpha task', 'Alpha'), item('i-tt-bbb2', 'Beta task', 'Alpha')] } });

  test('start and stop while offline, saved when back', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { disk, saved, card, entries, bar, open } = helpers(page, app);
    await open();
    const state = s => page.waitForFunction(s => document.querySelector('#side [data-sync]').dataset.state === s, s, { timeout: 15000 });

    await ctx.setOffline(true);
    await card('Beta task').locator('[data-act="timer-start"]').click();
    await state('offline');
    ok(await bar.isVisible() && /Beta task/.test(await bar.textContent()), 'timer shows while offline');
    await page.clock.runFor(5 * MIN);
    await bar.locator('.tb-stop').click();
    await page.click('#stLog');
    await page.waitForFunction(() => /Offline · 2 changes waiting/.test(document.querySelector('#side [data-sync]').textContent));
    ok(await bar.isHidden(), 'stopped while offline');
    ok(((await card('Beta task').locator('.ttl').textContent()) || '').trim() === '5m', 'card shows the logged time while offline');
    ok(disk().timer === undefined && !entries('i-tt-bbb2').length, 'nothing on disk yet');
    await ctx.setOffline(false);
    await state('ok');
    await page.waitForTimeout(300);
    ok(entries('i-tt-bbb2').length === 1 && entries('i-tt-bbb2')[0].mins === 5, 'entry saved once back online');
    ok(disk().timer === undefined, 'no timer left behind');

    // a timer started offline survives while offline, and a manual entry queues too
    await ctx.setOffline(true);
    await card('Alpha task').locator('[data-act="timer-start"]').click();
    await card('Alpha task').click();
    await page.fill('#timeSec [data-f="add-dur"]', '20m');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /20m/.test(document.querySelector('#timeSec .te-list').textContent));
    await ctx.setOffline(false);
    await state('ok');
    await page.waitForTimeout(300);
    ok(disk().timer && disk().timer.item === 'i-tt-aaa1', 'timer started offline is running on the board');
    ok(entries('i-tt-aaa1').length === 1 && entries('i-tt-aaa1')[0].mins === 20, 'manual entry added offline saved');
    await saved();

    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });
});

/* ---------------------------------------------------------------- timesheet */

const tsItems = [
  item('i-ts-a001', 'Build report', 'Alpha', { time: [
    { id: 't-ts-0001', day: '2026-11-23', mins: 20 },
    { id: 't-ts-0002', day: '2026-11-23', mins: 10 },
    { id: 't-ts-0003', day: '2026-11-25', mins: 60 },
    { id: 't-ts-0004', day: '2026-11-29', mins: 95, note: 'Weekend\tpush' },
    { id: 't-ts-0005', day: '2026-11-22', mins: 50 }, // the week before
    { id: 't-ts-0006', day: '2026-11-30', mins: 10 }  // the week after
  ] }),
  item('i-ts-b002', 'Fix login', 'Beta', { time: [
    { id: 't-ts-0007', day: '2026-11-24', mins: 45 },
    { id: 't-ts-0008', day: '2026-11-26', mins: 1, note: 'Call, then "fix"' }
  ] }),
  item('i-ts-c003', 'Misc admin', '', { time: [{ id: 't-ts-0009', day: '2026-11-27', mins: 30 }] })
];
const archivedItem = item('i-ts-z999', 'Old migration', 'Alpha', {
  status: 'done', archivedAt: '2026-11-10T00:00:00.000Z', time: [{ id: 't-ts-0010', day: '2026-11-24', mins: 40 }]
});

test.describe('timesheet', () => {
  test.use({ seed: { projects: ['Alpha', 'Beta'], projectColors: {}, items: tsItems } });

  test('totals, rounding, copy and CSV', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    fs.writeFileSync(path.join(app.dataDir, 'archive.json'), JSON.stringify({ items: [archivedItem], projects: [] }));
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { open } = helpers(page, app);
    await open(false);
    await page.click('#navTimesheet');
    await page.waitForSelector('#tsBody .ts-table');
    const txt = async loc => ((await loc.textContent()) || '').replace(/\s+/g, ' ').trim();
    const rowCells = async loc => (await loc.locator('th, td').allTextContents()).map(s => s.replace('Logged', '').replace(/\s+/g, ' ').trim()); // the company-log tick's label
    const rowOf = title => page.locator('#tsBody tr', { has: page.locator('th', { hasText: title }) });

    ok((await txt(page.locator('#tsRange'))) === 'Mon 23 Nov – Sun 29 Nov 2026', 'week range: ' + await txt(page.locator('#tsRange')));
    ok(await page.locator('#tsThis').isDisabled(), 'This week is disabled on this week');
    ok((await page.evaluate(() => location.hash)) === '#timesheet', 'page is in the address');
    ok((await page.getAttribute('#tsHoot svg.sp', 'data-who')) === 'hoot' && (await page.getAttribute('#tsHoot svg.sp', 'data-mood')) === 'worried', 'Hoot leads the Timesheet (mid-week with nothing ticked: both bars at half, worried, not fainted; see health.spec.js)');

    // 1. exact minutes added per item, day and category, then rounded once
    // Build report: Mon 20+10 = 30; Wed 60; Sun 95 -> 105; total 195 = 3h 15m (Sat is hidden: no time on it)
    const build = await rowCells(rowOf('Build report'));
    ok(build.slice(1).join('|') === '30m|–|1h|–|–|1h 45m|3h 15m', 'Build report row: ' + build.join('|'));
    const fix = await rowCells(rowOf('Fix login'));
    ok(fix.slice(1).join('|') === '–|45m|–|15m|–|–|1h', 'Fix login row (1 minute counts as 15): ' + fix.join('|'));
    const misc = await rowCells(rowOf('Misc admin'));
    ok(misc.slice(1).join('|') === '–|–|–|–|30m|–|30m', 'no-project item row: ' + misc.join('|'));
    // archived item's entries count, and it is marked
    const old = rowOf('Old migration');
    ok((await rowCells(old)).slice(1).join('|') === '–|45m|–|–|–|–|45m' && /Archived/.test(await txt(old)), 'archived item: ' + (await rowCells(old)).join('|'));
    // each project: heading row, its items, then its total row
    const alpha = await rowCells(page.locator('#tsBody tr.ts-ptot', { hasText: 'Alpha' }));
    ok(alpha.slice(1).join('|') === '30m|45m|1h|||1h 45m|4h', 'Alpha subtotal: ' + alpha.join('|'));
    ok((await rowCells(page.locator('#tsBody tr.ts-ptot', { hasText: 'Beta' }))).slice(-1)[0] === '1h', 'Beta subtotal');
    ok(await page.locator('#tsBody tr.ts-proj', { hasText: '(no project)' }).count() === 1, 'no-project group');
    const order = await page.$$eval('#tsBody tbody tr', trs => trs.map(t => t.className.split(' ')[0]).join(','));
    ok(/^ts-proj,(ts-item,)+ts-ptot(,ts-proj,(ts-item,)+ts-ptot)*$/.test(order), 'totals close each group: ' + order);
    // footer
    const foot = await rowCells(page.locator('#tsBody tfoot tr'));
    ok(foot.slice(1).join('|') === '30m|1h 30m|1h|15m|30m|1h 45m|5h 30m', 'day totals and week total: ' + foot.join('|'));
    ok(await page.locator('#tsBody .ts-day.today').count() === 1 && (await txt(page.locator('#tsBody .ts-day.today'))) === 'Wed25', 'today is marked');

    // 2. exact times
    await page.click('#tsExact');
    ok((await page.getAttribute('#tsExact', 'aria-checked')) === 'true', 'toggle on');
    ok((await rowCells(rowOf('Build report'))).slice(1).join('|') === '30m|–|1h|–|–|1h 35m|3h 5m', 'exact Build report: ' + (await rowCells(rowOf('Build report'))).join('|'));
    ok((await rowCells(page.locator('#tsBody tfoot tr'))).slice(-1)[0] === '5h 1m', 'exact week total: ' + (await rowCells(page.locator('#tsBody tfoot tr'))).slice(-1)[0]);
    await page.reload();
    await page.waitForSelector('#tsBody .ts-table');
    ok((await page.getAttribute('#tsExact', 'aria-checked')) === 'true', 'exact choice is remembered');
    await page.click('#tsExact');

    // 3. a cell lists its entries
    await rowOf('Build report').locator('.ts-cell').first().click();
    const pop = await txt(page.locator('#pop'));
    ok(/Build report · Mon 23 Nov/.test(pop) && /20m/.test(pop) && /10m/.test(pop), 'cell popover: ' + pop);
    await page.keyboard.press('Escape');
    ok(await page.locator('#pop').isHidden(), 'Esc closes it');
    await rowOf('Build report').locator('.ts-open').click();
    await page.waitForSelector('#detailBg.open');
    ok((await txt(page.locator('#detail h2'))) === 'Build report', 'item name opens the item');
    await page.keyboard.press('Escape');

    // 4. project filter
    await page.click('#tsProjBtn');
    await page.click('#pop [data-v="Beta"]');
    ok(await page.locator('#tsBody tr.ts-item').count() === 1 && /Fix login/.test(await txt(page.locator('#tsBody tr.ts-item'))), 'filter shows only Beta');
    await page.click('#tsProjBtn');
    await page.click('#pop [data-v="all"]');
    ok(await page.locator('#tsBody tr.ts-item').count() === 4, 'all projects again');

    // 5. Copy: one line per entry, exact hours, rounded hours on each item/day/category's last line, tab separated
    await page.click('#tsCopy');
    const clip = async () => (await page.evaluate(() => navigator.clipboard.readText())).split('\r\n').join('\n'); // Windows adds CRs
    const tsv = await clip();
    const wantTsv = [
      '2026-11-23\tAlpha\tBuild report\tOther\t0.33\t\t',
      '2026-11-23\tAlpha\tBuild report\tOther\t0.17\t\t0.50',
      '2026-11-24\tAlpha\tOld migration\tOther\t0.67\t\t0.75',
      '2026-11-24\tBeta\tFix login\tOther\t0.75\t\t0.75',
      '2026-11-25\tAlpha\tBuild report\tOther\t1.00\t\t1.00',
      '2026-11-26\tBeta\tFix login\tOther\t0.02\tCall, then "fix"\t0.25',
      '2026-11-27\t\tMisc admin\tOther\t0.50\t\t0.50',
      '2026-11-29\tAlpha\tBuild report\tOther\t1.58\tWeekend push\t1.75'
    ].join('\n');
    ok(tsv === wantTsv, 'copied TSV:\n' + JSON.stringify(tsv));
    ok(/Copied 8 entries/.test(await txt(page.locator('.toast'))), 'toast says how many');
    ok((await page.getAttribute('#tsHoot svg.sp', 'data-mood')) === 'cheer', 'copying makes Hoot cheer');
    await page.click('#tsExact');
    await page.click('#tsCopy');
    const exact = (await clip()).split('\n');
    ok(exact[0] === '2026-11-23\tAlpha\tBuild report\tOther\t0.33\t\t' && exact[5].split('\t')[4] === '0.02', 'exact copy uses the real minutes: ' + exact[0] + ' / ' + exact[5]);
    await page.click('#tsExact');

    // 6. CSV download: catch the file the button makes instead of downloading it. A real download in Edge leaves a
    // stuck blank page that makes closing the context fail with TargetClosedError (#39).
    await page.evaluate(() => {
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { window.__dl = { name: this.download, url: this.href }; HTMLAnchorElement.prototype.click = click; };
    });
    await page.click('#tsCsv');
    const dl = await page.evaluate(async () => ({ name: window.__dl.name, text: await (await fetch(window.__dl.url)).text() }));
    ok(dl.name === 'timesheet-2026-11-23.csv', 'file name: ' + dl.name);
    const csv = dl.text;
    const wantCsv = [
      'Date,Project,Item,Category,Hours,Minutes,Note,Rounded hours,Rounded minutes',
      '2026-11-23,Alpha,Build report,Other,0.33,20,,,',
      '2026-11-23,Alpha,Build report,Other,0.17,10,,0.50,30',
      '2026-11-24,Alpha,Old migration,Other,0.67,40,,0.75,45',
      '2026-11-24,Beta,Fix login,Other,0.75,45,,0.75,45',
      '2026-11-25,Alpha,Build report,Other,1.00,60,,1.00,60',
      '2026-11-26,Beta,Fix login,Other,0.02,1,"Call, then ""fix""",0.25,15',
      '2026-11-27,,Misc admin,Other,0.50,30,,0.50,30',
      '2026-11-29,Alpha,Build report,Other,1.58,95,Weekend\tpush,1.75,105'
    ].join('\r\n') + '\r\n';
    ok(csv === wantCsv, 'CSV:\n' + JSON.stringify(csv));

    // 7. other weeks
    await page.click('#tsPrev');
    ok((await txt(page.locator('#tsRange'))) === 'Mon 16 Nov – Sun 22 Nov 2026', 'previous week');
    ok((await rowCells(page.locator('#tsBody tfoot tr'))).slice(-1)[0] === '1h' && await page.locator('#tsThis').isEnabled(), 'previous week: 50m counts as 1h');
    await page.click('#tsNext'); await page.click('#tsNext');
    ok((await txt(page.locator('#tsRange'))) === 'Mon 30 Nov – Sun 6 Dec 2026', 'next week crosses the month: ' + await txt(page.locator('#tsRange')));
    ok((await rowCells(page.locator('#tsBody tfoot tr'))).slice(-1)[0] === '15m', 'next week: 10m counts as 15m');
    await page.click('#tsNext');
    ok(await page.locator('#tsBody .ts-table').count() === 0 && /Nothing logged this week/.test(await txt(page.locator('#tsBody'))) && (await page.getAttribute('#tsBody svg.sp', 'data-who')) === 'hoot', 'empty week: a sleeping Hoot and a friendly message');
    await page.clock.runFor(7000); // let the cheer from copying finish
    ok((await page.getAttribute('#tsHoot svg.sp', 'data-mood')) === 'worried', 'empty week: Hoot mood follows the current week, not the one shown');
    ok(await page.locator('#tsCopy').isDisabled() && await page.locator('#tsCsv').isDisabled(), 'nothing to copy or download');
    await page.click('#tsThis');
    ok(await page.locator('#tsBody .ts-table').count() === 1, 'This week brings it back');

    // 8. dark theme and a phone: the day strip and list replace the table, and the page doesn't scroll sideways
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(200);
    const dims = await page.evaluate(() => ({ table: getComputedStyle(document.querySelector('.ts-scroll')).display, strip: !!document.querySelector('.tsp-day'), pageW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
    ok(dims.table === 'none' && dims.strip, 'phone: the table gives way to the day strip');
    ok(dims.pageW <= dims.innerW, 'the page itself does not scroll sideways (' + dims.pageW + ' vs ' + dims.innerW + ')');

    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });
});

/* ---------------------------------------------------------------- the timer pill, sticky header, Timesheet on a phone */

const LONG = 'Fix the login bug that only happens on the customer portal after a password reset and a browser restart';
const manyItems = [];
for (let n = 0; n < 24; n++) {
  manyItems.push(item('i-pp-' + String(n).padStart(3, '0'), n === 3 ? LONG : 'Task number ' + n, n % 2 ? 'Beta' : 'Alpha', { time: [
    { id: 't-pp-a' + n, day: '2026-11-24', mins: 20 + n, cat: 'Build' },
    { id: 't-pp-b' + n, day: '2026-11-25', mins: 40, cat: 'Research', note: 'Looked at the logs' }
  ] }));
}

test.describe('pill and phone timesheet', () => {
  test.use({ seed: { projects: ['Alpha', 'Beta'], projectColors: {}, items: manyItems,
    timer: { item: 'i-pp-001', start: new Date(NOW.getTime() - 30 * MIN).toISOString(), id: 't-pp-run' } } });

  test('floating timer, pinned header, day strip and list', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext({ ...CTX, viewport: { width: 1300, height: 700 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { open } = helpers(page, app);
    await open();
    ok((await page.getAttribute('#sq', 'placeholder')) === 'Search', 'search placeholder');

    // the timer is a pill at the bottom, over the page and not the side menu
    const pill = () => page.locator('#timerBar').boundingBox();
    let b = await pill();
    ok(b.y + b.height > 700 - 40 && b.y + b.height <= 700 && b.x >= 252, 'pill at the bottom of the page area: ' + JSON.stringify(b));
    ok(/Task number 1/.test(await page.locator('#timerBar').textContent()) && await page.locator('#timerBar .t-live').count() === 1, 'pill shows the item and the clock');

    // Timesheet: the header stays while the rows scroll
    await page.click('#navTimesheet');
    await page.waitForSelector('#tsBody .ts-table');
    await page.mouse.move(700, 300);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(300);
    const hb = await page.locator('.ts-stick .hero').boundingBox();
    ok(await page.evaluate(() => window.scrollY) > 200 && hb.y >= 0 && hb.y < 30 && hb.height > 40, 'header pinned at the top after scrolling: ' + JSON.stringify(hb));
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(200);
    const last = await page.locator('#tsBody tfoot tr').boundingBox();
    b = await pill();
    ok(last.y + last.height <= b.y, 'the last row is not hidden behind the pill');

    // Stop opens the Stop window above the pill
    await page.click('#timerBar .tb-stop');
    ok(await page.locator('#stopBg.open').count() === 1 && await page.locator('#stLog').isVisible(), 'Stop opens the Stop window');
    await page.keyboard.press('Escape');

    // phone
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForTimeout(300);
    ok(await page.locator('.tsp-day').count() === 8 && await page.locator('.ts-scroll').isHidden(), 'day strip with Week; the table is hidden');
    b = await pill();
    ok(b.x >= 0 && b.x + b.width <= 390 && b.y + b.height <= 800 && b.y > 700, 'pill centred at the bottom on a phone: ' + JSON.stringify(b));
    ok(await page.locator('.tsp-day[aria-pressed="true"] span').textContent() === 'Wed', 'opens on today');
    const tf = (await page.locator('#tsBody tfoot td').allTextContents()).map(s => s.trim()); // Mon..Fri, Total
    const chip = i => page.locator('.tsp-day').nth(i).locator('b').textContent();
    ok((await chip(7)) === tf[tf.length - 1].replace(' ', '') && (await chip(1)) === tf[1].replace(' ', ''), 'chips match the table: ' + tf.join('|'));
    const rowSum = async () => (await page.locator('.tsp-grp .tsp-gh b').allTextContents()).join('|');
    await page.click('.tsp-day:has-text("Tue")');
    ok(await page.locator('.tsp-day[aria-pressed="true"] span').textContent() === 'Tue', 'Tue selected');
    ok(await page.locator('.tsp-row').count() === 24 && (await page.locator('.tsp-row b').first().textContent()) !== '', 'Tue lists the 24 items');
    const row = page.locator('.tsp-row', { hasText: 'Fix the login bug' });
    const th = await row.locator('.tsp-t').evaluate(e => ({ full: e.textContent, over: e.scrollHeight > e.clientHeight + 1, h: e.clientHeight }));
    ok(th.full === LONG && !th.over && th.h > 40, 'long title shown in full, wrapped');
    await row.click();
    ok(await row.locator('xpath=following-sibling::*[1]').isVisible() && /Tue 24.*Build/.test(await row.locator('xpath=following-sibling::*[1]').textContent()), 'tapping a row shows its entries');
    ok(await rowSum() !== '', 'group totals shown: ' + await rowSum());
    await page.click('.tsp-day:has-text("Sat")');
    ok(/Nothing logged on Saturday\./.test(await page.locator('.tsp-none').textContent()), 'empty day message');

    // the ... menu holds Exact times
    ok(await page.locator('#tsExact').isHidden() && await page.locator('#tsMore').isVisible(), 'Exact times is tucked away');
    await page.click('#tsMore');
    ok(await page.locator('#pop button', { hasText: 'Exact times' }).isVisible(), 'the ... menu has Exact times');
    await page.click('#pop button:has-text("Exact times")');
    ok((await page.getAttribute('#tsExact', 'aria-checked')) === 'true', 'it switches Exact times on');
    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });
});
