// Zoho Sprints IDs: an Admin sees and saves the project and item fields; anyone else doesn't see them. Local mode: I am 'me'.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const item = (id, title, project) => ({ id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-12-01T00:00:00.000Z' });
const readJ = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const plain = { body: 0, color: 0, eyes: 'dots', hat: 'none', hatColor: null };
const seedUnits = (app, people) => fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({
  units: [{ id: 'u-e2e00001', name: 'Code Red', members: ['me', 'matt'], createdBy: 'me', createdAt: '2026-12-01T00:00:00.000Z', char: plain }], people
}));
const open = async (browser, app, ok) => {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'page error: ' + e.message));
  await page.goto(app.baseURL);
  await page.waitForSelector('.card[data-id="i-sp-1"]');
  return page;
};
const wait = async (ok, cond, what) => {
  for (let n = 0; n < 80; n++) { try { if (cond()) return true; } catch (_) { /* not yet */ } await new Promise(r => setTimeout(r, 100)); }
  ok(false, 'timed out: ' + what); return false;
};
const editItem = async page => {
  await page.click('.card[data-id="i-sp-1"]');
  await page.click('#detail [data-dact="edit"]');
  await page.waitForSelector('#modalBg.open');
};

test.use({ seed: { projects: ['Acme'], projectColors: {}, items: [item('i-sp-1', 'Acme task', 'Acme')] } });

test('Admin sees and saves the project and item Sprints IDs', async ({ browser, app }, testInfo) => {
  const { ok, done } = checks(testInfo);
  seedUnits(app, {});
  const page = await open(browser, app, ok);
  const disk = () => readJ(path.join(app.dataDir, 'board.json'));
  await page.click('[data-nav="project"][data-v="Acme"]');
  await page.click('[data-settings]');
  await page.fill('#psSprintsIn', '12ab');
  await page.press('#psSprintsIn', 'Enter');
  ok(/6 to 25 digits/.test(await page.textContent('#psSprintsErr')), 'bad ID is refused');
  await page.fill('#psSprintsIn', '1234567890');
  await page.press('#psSprintsIn', 'Enter');
  await wait(ok, () => disk().projectSprints && disk().projectSprints.Acme === '1234567890', 'project ID saved');
  await page.locator('#psSprintsEdit').waitFor();
  ok(await page.locator('#psSprintsIn').isDisabled(), 'saved ID is read-only until the pencil is used');
  await page.click('#psSprintsEdit');
  await page.fill('#psSprintsIn', '1234567891');
  await page.press('#psSprintsIn', 'Escape');
  await page.locator('#psSprintsEdit').waitFor();
  ok(await page.inputValue('#psSprintsIn') === '1234567890', 'Escape cancels');
  await page.click('#psDone');
  await editItem(page);
  await page.fill('#mSprints', '5550001');
  await page.click('#mSave');
  await wait(ok, () => disk().items[0].sprintsId === '5550001', 'item ID saved');
  done();
});

test.describe('SE', () => {
test.use({ serverEnv: { ADMIN_USERS: '' } });

test('an SE sees neither field', async ({ browser, app }, testInfo) => {
  const { ok, done } = checks(testInfo);
  seedUnits(app, { me: 'se' });
  const page = await open(browser, app, ok);
  await page.click('[data-nav="project"][data-v="Acme"]');
  await page.click('[data-settings]');
  ok(await page.locator('#psSprintsIn').count() === 0, 'no project field');
  await page.click('#psDone');
  await editItem(page);
  ok(await page.locator('#mSprintsFld').isHidden(), 'no item field');
  done();
});
});
