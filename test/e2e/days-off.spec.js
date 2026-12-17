// Days off: marking a day from the Timesheet header, the built-in public holidays, and the Days off window from the profile.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const NOW = new Date('2026-12-17T09:00:00Z'); // a Thursday; its week is Mon 14 - Sun 20 Dec 2026, and Wed 16 is a public holiday
const item = (id, title, project, extra) => Object.assign(
  { id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-12-01T00:00:00.000Z' }, extra || {});

test.describe('days off', () => {
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [
    item('i-do-aaa1', 'Alpha task', 'Alpha', { time: [{ id: 't-do-0001', day: '2026-12-15', mins: 120, cat: 'Build' }] })
  ] } });

  test('mark a day, see the holiday, add a range and clear it', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, colorScheme: 'light', timezoneId: 'UTC' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const disk = () => JSON.parse(fs.readFileSync(path.join(app.dataDir, 'board.json'), 'utf8'));
    const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (fn()) return true; await new Promise(r => setTimeout(r, 100)); } ok(false, 'timed out: ' + what); return false; };
    await page.clock.install({ time: NOW });
    await page.goto(app.baseURL);
    await page.waitForSelector('#board .card');
    await page.click('#navTimesheet');
    await page.waitForSelector('#tsBody .ts-table');
    const head = d => page.locator('#tsBody th.ts-day:has(.ts-dh[data-day="' + d + '"])');

    ok(await head('2026-12-16').locator('.ts-tag').textContent() === 'Day of Reconciliation', 'the built-in holiday is tagged');
    ok(await page.locator('#tsBody .ts-dh').count() === 5, 'Mon-Fri headers are buttons, the weekend is not');

    await page.click('.ts-dh[data-day="2026-12-16"]');
    ok(/no 6h target/.test(await page.textContent('#pop')) && await page.locator('#pop [role="menuitemradio"]').count() === 0, 'a built-in holiday only explains itself');
    await page.keyboard.press('Escape');
    ok(await page.locator('#pop').isHidden() && await page.evaluate(() => document.activeElement.dataset.day) === '2026-12-16', 'Escape closes it and focus returns to the header');

    await page.click('.ts-dh[data-day="2026-12-15"]');
    await page.click('#pop button[data-k="leave"]');
    ok(await head('2026-12-15').locator('.ts-tag').textContent() === 'Leave', 'Tuesday is tagged Leave');
    ok(await page.locator('#tsBody td.ts-off-leave').count() > 0, 'its column is hatched');
    await until(() => (disk().daysOff || {})['2026-12-15'] === 'leave', 'leave saved');

    await page.click('#who');
    ok(/1 leave, 0 sick this year/.test(await page.textContent('#acDaysOff')), 'profile button: ' + await page.textContent('#acDaysOff'));
    await page.click('#acDaysOff');
    ok(await page.locator('#doBg.open').count() === 1, 'the Days off window opens');
    ok((await page.locator('#doStats .do-stat').allTextContents()).join('|') === '1Leave days|0Sick days|10Public holidays on weekdays', 'stats: ' + (await page.locator('#doStats .do-stat').allTextContents()).join('|'));
    ok(/Tue 15 Dec 2026/.test(await page.textContent('#doTaken')), 'Tuesday is under Taken');

    await page.click('#doFromWrap button');
    await page.click('.dp .dp-day[data-d="2026-12-21"]');
    await page.click('#doToWrap button');
    await page.click('.dp .dp-day[data-d="2026-12-20"]');
    await page.click('#doAdd');
    ok(/before the start/.test(await page.textContent('#doErr')), 'To before From is an error');
    await page.click('#doToWrap button');
    await page.click('.dp .dp-day[data-d="2026-12-23"]');
    await page.click('#doAdd');
    await until(() => Object.keys(disk().daysOff || {}).length === 4, 'range saved');
    ok((await page.locator('#doStats .do-stat b').first().textContent()) === '4', 'leave days now 4');
    ok(/Mon 21 – Wed 23 Dec 2026 · 3 days/.test(await page.textContent('#doUp')), 'the range is one row: ' + await page.textContent('#doUp'));
    ok(/Day of Reconciliation|Christmas Day/.test(await page.textContent('#doUp')), 'built-in holidays are listed without a ×');

    await page.click('#doUp .do-x');
    await until(() => Object.keys(disk().daysOff || {}).length === 1, 'range cleared');
    ok((await page.locator('#doStats .do-stat b').first().textContent()) === '1', 'leave days back to 1');
    await page.keyboard.press('Escape');
    ok(await page.locator('#doBg.open').count() === 0, 'Escape closes the window');

    ok(errors.length === 0, 'no page errors: ' + errors.join('; '));
    await ctx.close();
    done();
  });
});
