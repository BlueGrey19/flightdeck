// In-house items as year-long buckets (ongoing, no progress, a new-year reset) and the
// Timesheet Category on time entries (picked in the popup, remembered per item, folded history).
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const item = (id, title, project, extra) => Object.assign(
  { id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-01-05T00:00:00.000Z' }, extra || {});
const CTX = { viewport: { width: 1300, height: 900 }, colorScheme: 'light', timezoneId: 'UTC' };

function setup(page, app) {
  const disk = () => JSON.parse(fs.readFileSync(path.join(app.dataDir, 'board.json'), 'utf8'));
  const arc = () => JSON.parse(fs.readFileSync(path.join(app.dataDir, 'archive.json'), 'utf8'));
  const saved = () => page.waitForFunction(() => document.querySelector('#side [data-sync]').dataset.state === 'ok', null, { timeout: 15000 });
  const card = t => page.locator('.card[aria-label="' + t + '"]');
  const txt = async loc => ((await loc.textContent()) || '').replace(/\s+/g, ' ').trim();
  const open = async now => {
    await page.clock.install({ time: now });
    await page.goto(app.baseURL);
    await page.waitForSelector('#board .card');
    await page.clock.pauseAt(new Date(now.getTime() + 60000));
  };
  return { disk, arc, saved, card, txt, open };
}

test.describe('in-house and categories', () => {
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [
    item('i-ih-adm1', 'Admin', 'In-house', { time: [
      { id: 't-ih-0001', day: '2026-11-25', mins: 30 },                       // this week (before categories: counts as Other)
      { id: 't-ih-0002', day: '2026-11-10', mins: 60, cat: 'Internal Meetings' },
      { id: 't-ih-0003', day: '2026-10-02', mins: 45, cat: 'Internal Meetings' }
    ] }),
    item('i-ih-cli1', 'Client task', 'Alpha', { status: 'done' }),
    item('i-ih-cli2', 'Client task 2', 'Alpha')
  ] } });

  test('ongoing cards, no progress, categories and folded history', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { disk, saved, card, txt, open } = setup(page, app);
    await open(new Date('2026-11-25T09:00:00Z')); // Wednesday; the week starts Mon 23 Nov

    // In-house is kept off the other views: 1 of 2 client items, no Admin card
    ok((await txt(page.locator('.progtxt'))).startsWith('1 of 2 done'), 'progress ignores In-house: ' + await txt(page.locator('.progtxt')));
    ok(await card('Admin').count() === 0, 'In-house items are not on All items');
    await page.click('[data-nav="project"][data-v="In-house"]');
    // ongoing card: no done tick or status menu, this week's time only
    ok(await card('Admin').locator('[data-act="done"]').count() === 0 && await card('Admin').locator('.check.ongoing').count() === 1, 'no done tick');
    ok((await txt(card('Admin').locator('.pill'))) === 'Ongoing' && await card('Admin').locator('[data-act="status"]').count() === 0, 'Ongoing instead of a status');
    ok((await txt(card('Admin').locator('.ttl'))) === '30m', 'card shows this week’s time: ' + await txt(card('Admin').locator('.ttl')));
    ok(await page.locator('.hero-foot').isHidden(), 'no progress or status filters on the In-house view');
    ok(await page.locator('[data-newyear]').count() === 0, 'no new-year button while all time is this year');

    // popup: status is Ongoing, add row first, older entries folded by month
    await card('Admin').click();
    await page.waitForSelector('#detail #timeSec');
    ok(await page.locator('#detail .d-status').count() === 0 && /Ongoing/.test(await txt(page.locator('#detail .d-body'))), 'popup says Ongoing');
    const order = await page.$$eval('#timeSec > *', els => els.map(e => e.className.split(' ')[0]));
    ok(order.indexOf('te-add') < order.indexOf('te-list') && order.indexOf('te-list') < order.indexOf('te-older'), 'add row, then this week, then Earlier: ' + order.join(','));
    ok(await page.locator('#timeSec > .te-list .te').count() === 1, 'only this week’s entry is listed');
    ok((await txt(page.locator('#timeSec .te-older > summary'))) === 'Earlier: 2 entries, 1h 45m', 'Earlier summary: ' + await txt(page.locator('#timeSec .te-older > summary')));
    ok(!(await page.locator('#timeSec .te-older').evaluate(d => d.open)), 'Earlier starts folded');
    await page.click('#timeSec .te-older > summary');
    ok((await page.locator('#timeSec .te-month').allTextContents()).map(s => s.replace(/\s+/g, ' ').trim()).join('|') === 'November 2026 1h|October 2026 45m', 'grouped by month');
    ok((await txt(page.locator('#timeSec > .te-list .te-cat'))) === 'Other', 'an entry from before categories shows as Other');

    // the add row defaults to the item's last category; a pick is kept for the next entry
    ok((await page.inputValue('#timeSec [data-f="add-cat"]')) === 'Internal Meetings', 'default: last used category');
    await page.fill('#timeSec [data-f="add-dur"]', '45m');
    await page.click('#timeSec [data-f="add-cat"] + .sel-btn'); await page.click('#pop [data-v="Research"]');
    await page.keyboard.press('Enter');
    await saved();
    const added = disk().items.find(i => i.id === 'i-ih-adm1').time.slice(-1)[0];
    ok(added.mins === 45 && added.cat === 'Research', 'saved with its category: ' + JSON.stringify(added));
    ok((await page.inputValue('#timeSec [data-f="add-cat"]')) === 'Research', 'next entry defaults to the one just used');
    ok(await page.locator('#timeSec .te-older').evaluate(d => d.open), 'Earlier stays open after a save');

    // edit the category of an entry
    await page.locator('#timeSec > .te-list .te-main', { hasText: 'Other' }).click();
    ok(await page.locator('#timeSec select.te-cat-in:visible').count() === 0, 'category pickers are the styled dropdown, not native selects');
    await page.click('#timeSec [data-f="ed-cat"] + .sel-btn'); await page.click('#pop [data-v="Brainstorms"]');
    await page.click('#timeSec [data-dact="time-save"]');
    await saved();
    ok(disk().items.find(i => i.id === 'i-ih-adm1').time.find(e => e.id === 't-ih-0001').cat === 'Brainstorms', 'category edited');

    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });

  test('a new year moves last year’s In-house time to the Archive', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { disk, arc, card, txt, open } = setup(page, app);
    await open(new Date('2027-01-06T09:00:00Z'));
    await page.click('[data-nav="project"][data-v="In-house"]');
    ok((await txt(page.locator('[data-newyear]'))) === 'Start 2027', 'button offered in the new year');
    await page.click('[data-newyear]');
    await page.waitForSelector('#confirmBg.open');
    await page.click('#cOk');
    await page.waitForSelector('[data-newyear]', { state: 'detached' });
    ok(!disk().items.find(i => i.id === 'i-ih-adm1').time, 'Admin starts 2027 with no time');
    ok(await card('Admin').count() === 1, 'Admin stays on the board');
    const copy = arc().items.find(i => i.title === 'Admin (2026)');
    ok(copy && copy.time.length === 3 && copy.status === 'done', 'last year in the Archive as Admin (2026)');
    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });
});

test.describe('in-house categories', () => {
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [
    item('i-ihc-adm1', 'Admin', 'In-house', { prio: 'low', time: [
      { id: 't-ihc-0001', day: '2026-11-25', mins: 30 },   // this week
      { id: 't-ihc-0002', day: '2026-11-10', mins: 60 },   // this month
      { id: 't-ihc-0003', day: '2026-10-02', mins: 45 }    // this year
    ] }),
    item('i-ihc-syn1', 'Team sync', 'In-house', { cat: 'meetings', time: [{ id: 't-ihc-0004', day: '2026-11-24', mins: 15 }] }),
    item('i-ihc-web1', 'Webinar', 'In-house', { cat: 'training' }),
    item('i-ihc-cli1', 'Sync invoices', 'Alpha')
  ] } });

  test('category bands, moving, summary, kept off other views, found by search', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const { disk, saved, card, txt, open } = setup(page, app);
    await open(new Date('2026-11-25T09:00:00Z')); // Wednesday; the week starts Mon 23 Nov
    const cat = id => disk().items.find(i => i.id === id).cat;

    // All items: no In-house cards, counts or sidebar numbers; a search finds them in an extra band
    ok(await card('Team sync').count() === 0 && await card('Sync invoices').count() === 1, 'In-house items are not on All items');
    ok((await txt(page.locator('#navBoardCount'))) === '1', 'sidebar count ignores In-house: ' + await txt(page.locator('#navBoardCount')));
    ok(await page.locator('[data-ihhits]').count() === 0, 'no In-house band without a search');
    await page.fill('#boardSearch', 'sync');
    const hits = page.locator('[data-ihhits]');
    ok(await hits.count() === 1 && (await txt(hits.locator('.band-name'))) === 'In-house', 'search shows an In-house band');
    ok(await hits.locator('.card').count() === 1 && await hits.locator('[data-act="band-add"], .crew-slot').count() === 0, 'one hit; no + button or crew');
    ok(await page.locator('#board > .band').last().getAttribute('data-ihhits') === '1', 'it is the last band');
    await card('Sync invoices').dragTo(hits.locator('.band-body')); // not a drop target
    await card('Team sync').dragTo(page.locator('.band-body').first());
    await page.waitForTimeout(300);
    ok(disk().items.find(i => i.id === 'i-ihc-syn1').prio === 'medium', 'an In-house card dropped on a priority band is left alone');

    // clicking the hit opens it on the In-house view
    await hits.locator('.card').click();
    await page.waitForSelector('#detail #timeSec');
    ok((await txt(page.locator('#boardTitle'))) === 'In-house', 'now on the In-house view');
    ok((await page.inputValue('#boardSearch')) === '', 'search cleared');
    ok((await txt(page.locator('#detail h2'))) === 'Team sync' && /Meetings/.test(await txt(page.locator('#detail .d-prio'))), 'detail open with its category');
    await page.click('#detail [data-dact="close"]');

    // the In-house view: category bands, the crew, the totals
    const names = (await page.locator('.band .band-name').allTextContents()).join('|');
    ok(names === 'Other (Admin)|Meetings|Training|Internal', 'category bands: ' + names);
    ok(await page.locator('.band .crew-slot').count() === 0, 'no crew on the bands');
    const who = await page.$$eval('#boardBlip svg', els => els.map(e => e.dataset.who).join(','));
    ok(who === 'blipo,hoot', 'orange Blip and Hoot in the header (no unit): ' + who);
    ok((await txt(page.locator('#ihSum'))) === 'This week 45m · This month 1h 45m · This year 2h 30m', 'time summary: ' + await txt(page.locator('#ihSum')));
    ok(await card('Admin').locator('xpath=ancestor::section[@data-band]').getAttribute('data-band') === 'admin', 'no category means Other (Admin)');
    ok(await card('Team sync').locator('xpath=ancestor::section[@data-band]').getAttribute('data-band') === 'meetings', 'Team sync is under Meetings');
    ok(await page.locator('#activeFilters').isHidden() || !/Priority/.test(await txt(page.locator('#activeFilters'))), 'no priority filter here');

    // drag to another category
    await card('Admin').dragTo(page.locator('.band[data-band="internal"] .band-body'));
    await saved();
    ok(cat('i-ihc-adm1') === 'internal' && disk().items.find(i => i.id === 'i-ihc-adm1').prio === 'low', 'drag set the category only');
    ok(/moved to Internal/.test(await txt(page.locator('.toast'))), 'toast: ' + await txt(page.locator('.toast')));
    // the card menu offers categories
    await card('Webinar').locator('[data-act="more"]').click();
    ok((await txt(page.locator('.pop .pop-label'))) === 'Category', 'the card menu has a Category list');
    await page.click('.pop [data-p="admin"]');
    await saved();
    ok(cat('i-ihc-web1') === 'admin', 'menu set the category');

    // the band + and the add modal use the category
    await page.click('.band[data-band="meetings"] [data-act="band-add"]');
    ok(await page.locator('#mPrioFld').isHidden() && await page.locator('#mCatFld').isVisible(), 'Category instead of Priority');
    ok((await page.inputValue('#mCat')) === 'meetings', 'starts in the band’s category');
    await page.fill('#mTitleIn', 'Standup');
    await page.click('#mSave');
    await saved();
    ok(disk().items.find(i => i.title === 'Standup').cat === 'meetings', 'new item saved with its category');

    // priority views and the Alpha view stay clean
    await page.click('[data-nav="prio"][data-v="medium"]');
    ok(await card('Team sync').count() === 0 && await card('Standup').count() === 0, 'priority view has no In-house items');
    ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
    await ctx.close();
    done();
  });
});

test.describe('In-house starter suggestion', () => {
  test.use({ seed: { projects: ['Alpha'], projectColors: {}, items: [] } });
  test('the x hides the button for good, the hint stays', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext(CTX);
    const page = await ctx.newPage();
    await page.goto(app.baseURL);
    await page.click('[data-nav="project"][data-v="In-house"]');
    ok(await page.locator('[data-starter]').isVisible() && await page.locator('[data-starter-hide]').getAttribute('aria-label') === 'Hide this suggestion', 'button and x shown');
    await page.click('[data-starter-hide]');
    ok(await page.locator('[data-starter]').count() === 0 && await page.locator('[data-starter-hide]').count() === 0, 'x hides the button');
    ok(await page.locator('.stage-hint').isVisible(), 'hint stays');
    await page.reload();
    await page.click('[data-nav="project"][data-v="In-house"]');
    ok(await page.locator('.stage-hint').isVisible() && await page.locator('[data-starter]').count() === 0, 'still hidden after reload');
    await ctx.close();
    done();
  });
});
