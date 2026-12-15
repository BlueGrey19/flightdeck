// Header characters: pilot Hoot (+ Zip on a project) on boards, the In-house trio, and the sign-in lineup.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const item = (id, title, project) => ({ id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-12-01T00:00:00.000Z' });
const shots = process.env.CHAR_SHOTS; // optional folder for screenshots
const widths = [1300, 390], themes = ['light', 'dark'];

test.use({ seed: { projects: ['Plan'], projectColors: { Plan: 'blue' }, items: [item('i-ch-p1', 'Plan task', 'Plan'), item('i-ch-h1', 'Admin', 'In-house')] } });

async function tour(browser, app, ok, tag) {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'page error: ' + e.message));
  await page.goto(app.baseURL);
  await page.waitForSelector('#board .card');
  const who = () => page.$$eval('#boardBlip svg', els => els.map(e => e.dataset.who || e.getAttribute('class')).join(','));
  const shot = async name => {
    if (!shots) return;
    for (const th of themes) for (const w of widths) {
      await page.emulateMedia({ colorScheme: th }); await page.setViewportSize({ width: w, height: 900 });
      await page.evaluate(t => { document.documentElement.dataset.theme = t; }, th);
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(shots, name + '-' + th + '-' + w + '.png') });
    }
    await page.setViewportSize({ width: 1300, height: 900 });
  };
  ok(await who() === 'pilot', 'All items: pilot Hoot alone: ' + await who());
  ok(await page.locator('#boardBlip svg[data-who="pilot"] rect[style*="fill:#fb923c"]').count() === 10, 'classic orange scarf');
  await shot(tag + '-all');
  await page.click('[data-nav="project"][data-v="Plan"]');
  await page.waitForTimeout(150);
  ok(await who() === 'pilot,zip', 'project board: pilot Hoot and Zip: ' + await who());
  ok(await page.locator('#boardBlip svg[data-who="pilot"] rect[style*="fill:var(--pc-blue)"]').count() === 10, 'scarf takes the project colour');
  ok(await page.locator('#boardBlip svg[data-who="zip"] rect[style*="fill:var(--pc-blue)"]').count() > 40, 'Zip body takes the project colour');
  await shot(tag + '-project');
  await page.click('[data-nav="project"][data-v="In-house"]');
  await page.waitForTimeout(150);
  return { page, who, shot };
}

test.describe('header characters', () => {
  test('no unit: In-house shows orange Blip and Hoot', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const { who, shot } = await tour(browser, app, ok, 'nounit');
    ok(await who() === 'blipo,hoot', 'In-house without a unit: ' + await who());
    await shot('nounit-inhouse');
    done();
  });

  test('in a unit: In-house adds the unit character', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({ units: [{ id: 'u-e2e00001', name: 'Code Red', members: ['me'], createdBy: 'me', createdAt: '2026-12-01T00:00:00.000Z', char: { body: 0, color: 0, eyes: 'dots', hat: 'none', hatColor: null } }] }));
    const { page, who, shot } = await tour(browser, app, ok, 'unit');
    ok(await who() === 'blipo,hoot,uchar', 'In-house in a unit: ' + await who());
    await shot('unit-inhouse');
    done();
  });

  test('sign-in lineup has pilot Hoot in the centre', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    const page = await ctx.newPage();
    await page.route('**/api/session', r => r.fulfill({ json: { signedIn: false, mode: 'github' } }));
    await page.goto(app.baseURL);
    await page.waitForSelector('.gate-card .lineup svg');
    const who = await page.$$eval('.lineup svg', els => els.map(e => e.dataset.who).join(','));
    ok(who === 'siren,ember,pilot,mint,drift', 'lineup: ' + who);
    if (shots) for (const th of themes) for (const w of widths) {
      await page.emulateMedia({ colorScheme: th }); await page.setViewportSize({ width: w, height: 800 });
      await page.evaluate(t => { document.documentElement.dataset.theme = t; }, th);
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(shots, 'signin-' + th + '-' + w + '.png') });
    }
    done();
  });
});
