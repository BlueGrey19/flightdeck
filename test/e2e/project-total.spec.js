// A project's header shows all my time on it (archived items too), rounded like the Timesheet.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const item = (id, title, project, time) => ({ id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-01-05T00:00:00.000Z', time });

test.describe('project total', () => {
  test.use({ seed: { projects: ['Alpha', 'Beta'], projectColors: {}, items: [
    // same day: 20 + 10 = 30m; another day: 46 -> 45m
    item('i-pt-a1', 'Build it', 'Alpha', [{ id: 't-pt-0001', day: '2026-11-02', mins: 20 }, { id: 't-pt-0002', day: '2026-11-02', mins: 10 }, { id: 't-pt-0003', day: '2026-11-03', mins: 46 }]),
    item('i-pt-b1', 'Other project', 'Beta', [{ id: 't-pt-0004', day: '2026-11-02', mins: 60 }])
  ] } });

  test('Your time adds up the project, archived items included, and In-house keeps its week/month/year', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    // an archived Alpha item with 1h 2m -> 1h
    fs.writeFileSync(path.join(app.dataDir, 'archive.json'), JSON.stringify({ items: [
      Object.assign(item('i-pt-a2', 'Old task', 'Alpha', [{ id: 't-pt-0005', day: '2026-10-01', mins: 62 }]), { status: 'done', archivedAt: '2026-10-02T00:00:00.000Z' })
    ], projects: [] }));
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, timezoneId: 'UTC' });
    const page = await ctx.newPage();
    const txt = async loc => ((await loc.textContent()) || '').replace(/\s+/g, ' ').trim();
    await page.goto(app.baseURL);
    await page.waitForSelector('#board .card');
    ok(await page.locator('#ihSum').isHidden(), 'no total on All items');
    await page.click('#navProjects [data-v="Alpha"]');
    await page.waitForFunction(() => /Your time 2h 15m/.test(document.querySelector('#ihSum').textContent.replace(/\s+/g, ' ')), null, { timeout: 10000 }).catch(() => {});
    ok((await txt(page.locator('#ihSum'))) === 'Your time 2h 15m', 'Alpha: 30m + 45m + archived 1h: ' + await txt(page.locator('#ihSum')));
    await page.click('#navProjects [data-v="Beta"]');
    ok((await txt(page.locator('#ihSum'))) === 'Your time 1h', 'Beta: ' + await txt(page.locator('#ihSum')));
    await page.click('#navProjects [data-v="In-house"]');
    ok(/^This week .* This year/.test(await txt(page.locator('#ihSum'))), 'In-house keeps its summary: ' + await txt(page.locator('#ihSum')));
    await ctx.close();
    done();
  });
});
