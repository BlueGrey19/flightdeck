// Roam: the account panel's Roam switch sends my unit's character out of Hoot's patch to wander the app.
// Local mode: I am 'me'. Roam.PACE is shortened so its rests and waits take a fraction of the time.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');
const { SIZE } = require('../../public/roam.js'); // the sprite's box, px

const item = (id, title, project) => ({ id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-12-01T00:00:00.000Z' });
const unit = (id, name, members, char) => ({ id, name, members, createdBy: members[0], createdAt: '2026-12-01T00:00:00.000Z', char });
const plain = { body: 2, color: 1, eyes: 'big', hat: 'crown', hatColor: null };
const seedUnits = (app, list) => fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({ units: list }));
const inUnit = app => seedUnits(app, [unit('u-e2e00001', 'Code Red', ['me'], plain)]);

const open = async (browser, app, ok, o = {}) => {
  const ctx = await browser.newContext({ viewport: { width: o.width || 1700, height: 900 }, reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'page error: ' + e.message));
  await page.addInitScript(() => { // shorten the rests as soon as roam.js defines Roam
    Object.defineProperty(window, 'Roam', {
      configurable: true, get() { return undefined; },
      set(v) { v.PACE = 0.05; Object.defineProperty(window, 'Roam', { value: v, writable: true, configurable: true }); }
    });
  });
  if (o.roam) await page.addInitScript(() => localStorage.setItem('tb-roam:local', 'on'));
  await page.goto(app.baseURL);
  await page.waitForSelector('.card[data-id="i-ro-1"]');
  return page;
};
const where = page => page.evaluate(() => { const r = document.querySelector('.roamer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom }; });
const act = page => page.locator('.roamer').getAttribute('data-act');
const actIs = (page, list, timeout) => page.waitForFunction(l => l.includes((document.querySelector('.roamer') || {}).dataset?.act), list, { timeout: timeout || 15000 });

test.use({ seed: { projects: ['Plan'], projectColors: {}, items: [item('i-ro-1', 'First task', 'Plan'), item('i-ro-2', 'Second task', 'Plan'), item('i-ro-3', 'Third task', '')] } });

test.describe('roam', () => {
  test('the switch sends the character out of Hoot’s patch, and it stays out after a reload', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    inUnit(app);
    const page = await open(browser, app, ok);
    ok(await page.locator('.roamer').count() === 0, 'off by default');
    await page.click('#navTimesheet');
    await page.locator('#tsHoot .buddy-walker svg.uchar').waitFor();
    ok(true, 'at home on the Timesheet patch');

    await page.click('#who');
    const sw = page.locator('#roamSw');
    ok(await page.locator('#acPrefs .crew-sw').evaluateAll(els => els.map(e => e.id).join()) === 'crewSw,roamSw', 'in Preferences, under Show crew');
    ok(await sw.isVisible() && await sw.getAttribute('aria-pressed') === 'false', 'switch off');
    await sw.click();
    ok(await sw.getAttribute('aria-pressed') === 'true', 'switch on');
    ok(await page.evaluate(() => localStorage.getItem('tb-roam:local')) === 'on', 'saved for me in this browser');
    await page.locator('.roamer svg.uchar').waitFor();
    await page.waitForFunction(() => !document.querySelector('#tsHoot .buddy-walker'));
    ok(true, 'out of the patch and roaming');
    await page.click('#acX');

    // it gets about: walks in, rests, then explores, strolls or goes to hide
    await actIs(page, ['explore', 'stroll', 'hide']);
    ok(true, 'moves on by itself');

    await page.reload(); // back on the Timesheet
    await page.waitForSelector('#tsHoot .hoot-walker');
    await page.locator('.roamer svg.uchar').waitFor();
    ok(await page.locator('#tsHoot .buddy-walker').count() === 0, 'still roaming after a reload');

    await page.click('#who');
    ok(await page.locator('#roamSw').getAttribute('aria-pressed') === 'true', 'the switch shows it on after the reload');
    await page.click('#roamSw');
    await page.waitForFunction(() => !document.querySelector('.roamer'));
    await page.locator('#tsHoot .buddy-walker svg.uchar').waitFor();
    ok(true, 'off: back by Hoot');
    done();
  });

  test('never in the way: it ignores the pointer and fades under it', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    inUnit(app);
    const page = await open(browser, app, ok, { roam: true });
    await page.locator('.roamer svg.uchar').waitFor();
    await page.evaluate(() => { Roam.PACE = 100; }); // its first rest lasts, so it holds still for the checks
    await actIs(page, ['rest']);
    ok(await page.locator('.roamer').evaluate(e => getComputedStyle(e).pointerEvents) === 'none', 'pointer-events: none');
    ok(await page.locator('.roamer').getAttribute('aria-hidden') === 'true', 'hidden from screen readers');
    const p = await where(page);
    ok(await page.evaluate(q => !document.elementFromPoint(q.x, q.y - 12).closest('.roamer'), p), 'what is under it gets the click');
    await page.mouse.move(p.x, p.y - 12);
    await page.waitForFunction(() => document.querySelector('.roamer').classList.contains('under'));
    ok(true, 'fades while the pointer is over it');
    // a dialog: it waits underneath
    ok(await page.locator('.roamer').evaluate(e => +getComputedStyle(e).zIndex) < await page.locator('#acctBg').evaluate(e => +getComputedStyle(e).zIndex), 'below dialogs');
    done();
  });

  test('hide and seek: ducks behind something, peeks, then comes to find you with a heart', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    inUnit(app);
    const page = await open(browser, app, ok, { roam: true });
    await page.locator('.roamer svg.uchar').waitFor();
    await actIs(page, ['rest']);
    // the pointer just above the band's top edge: the nearest place to stand by it is on the band
    const band = await page.locator('#board .band').first().boundingBox();
    const you = { x: Math.round(band.x + band.width / 2), y: Math.round(band.y - 12) };
    await page.mouse.move(you.x, you.y);
    await page.evaluate(() => Roam.play('hide'));
    await actIs(page, ['peek'], 60000); // its hiding place can be a long scurry away
    ok((await page.locator('.roamer').evaluate(e => e.style.clipPath)).startsWith('inset('), 'peeking: partly hidden behind the edge');
    await actIs(page, ['found'], 60000);
    ok(await page.locator('.roamer .roam-heart').count() === 1, 'a heart when it finds you');
    const p = await where(page);
    ok(Math.abs(p.y - band.y) <= 2 && Math.abs(p.x - you.x) <= Math.round(SIZE * 1.5), 'on the band beside the pointer: ' + JSON.stringify(p) + ' pointer ' + JSON.stringify(you));
    ok(Math.abs(p.x - you.x) >= SIZE / 2, 'but not under it');
    done();
  });

  test('tap it for a heart; caught peeking, it startles instead', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    inUnit(app);
    const page = await open(browser, app, ok, { roam: true });
    await page.locator('.roamer svg.uchar').waitFor();
    await page.evaluate(() => { Roam.PACE = 100; }); // holds still for the tap
    await actIs(page, ['rest']);
    const p = await where(page);
    await page.mouse.click(p.x, p.y - 12);
    await actIs(page, ['pet'], 3000);
    ok(await page.locator('.roamer .roam-heart').count() === 1, 'a heart when petted');
    ok(!(await page.locator('.roamer').getAttribute('class')).includes('under'), 'does not fade while it reacts');
    await actIs(page, ['rest']);
    ok(true, 'then rests again');

    await page.evaluate(() => { Roam.PACE = 1; Roam.play('hide'); });
    await actIs(page, ['peek'], 60000);
    const eyes = await page.locator('.roamer').evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 4 }; });
    await page.mouse.click(eyes.x, eyes.y);
    await actIs(page, ['caught'], 3000);
    ok(await page.locator('.roamer .bd-al').count() === 1, 'startled: the "!" pose');
    ok(await page.locator('.roamer .roam-heart').count() === 0, 'no heart when caught');
    await actIs(page, ['rest']);
    ok(await page.locator('.roamer').evaluate(e => e.style.clipPath) === '', 'popped up out of hiding');
    done();
  });

  test('naps when you are away, wakes when you are back', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    inUnit(app);
    const page = await open(browser, app, ok, { roam: true });
    await page.locator('.roamer svg.uchar').waitFor();
    await page.evaluate(() => { Roam.NAP = 300; }); // no input for 0.3s counts as away
    await actIs(page, ['nap']);
    ok(await page.locator('.roamer .roam-z').count() === 1, 'a z while it sleeps');
    await page.mouse.move(400, 300);
    await actIs(page, ['wake'], 3000);
    ok(await page.locator('.roamer .roam-z').count() === 0, 'the z goes when it wakes');
    done();
  });

  test('visits Hoot on the Timesheet and they swap a heart', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    inUnit(app);
    const page = await open(browser, app, ok, { roam: true });
    await page.click('#navTimesheet');
    await page.locator('#tsHoot .hoot-walker').waitFor();
    await page.locator('.roamer svg.uchar').waitFor();
    for (let i = 0; i < 8; i++) { // he may be up his tree just now
      await page.evaluate(() => Roam.play('visit'));
      if (await act(page) === 'visit') break;
      await page.waitForTimeout(1500);
    }
    await actIs(page, ['greet'], 30000);
    const r = await where(page);
    const h = await page.locator('#tsHoot .hoot-walker').boundingBox();
    ok(Math.abs(r.y - (h.y + h.height)) <= 2, 'standing on the patch floor with him: ' + JSON.stringify(r) + ' hoot ' + JSON.stringify(h));
    ok(Math.abs(r.x - (h.x + h.width / 2)) <= h.width, 'beside him');
    ok(await page.locator('.roamer .roam-heart').count() === 1, 'its heart');
    await page.locator('.roam-hoot-heart .roam-heart').waitFor({ timeout: 3000 });
    ok(true, 'and his back');
    done();
  });

  test('only for unit members, only with the crew showing', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    // no unit: no switch, and a saved "on" does nothing
    const page = await open(browser, app, ok, { roam: true });
    await page.click('#who');
    await page.locator('#acUnit .acct-unit').first().waitFor();
    ok(await page.locator('#crewSw').isVisible() && await page.locator('#roamSw').evaluate(e => e.hidden), 'Show crew, but no Roam switch without a unit');
    ok(await page.locator('.roamer').count() === 0, 'nobody roams');
    await page.click('#acX');
    await page.context().close();

    inUnit(app);
    const p2 = await open(browser, app, ok, { roam: true });
    await p2.locator('.roamer svg.uchar').waitFor();
    await p2.click('#who');
    await p2.click('#crewSw');
    await p2.waitForFunction(() => !document.querySelector('.roamer'));
    ok(await p2.locator('#roamSw').getAttribute('aria-pressed') === 'true', 'crew off: nobody roams, Roam keeps its setting');
    await p2.click('#crewSw');
    await p2.locator('.roamer svg.uchar').waitFor();
    ok(true, 'crew back on: out again');
    await p2.click('#acLeave'); await p2.click('#cOk');
    await p2.waitForFunction(() => !document.querySelector('.roamer'));
    await p2.waitForFunction(() => document.getElementById('roamSw').hidden);
    ok(true, 'leaving the unit takes it home and hides the switch');
    done();
  });

  test('reduced motion: it sits still at the bottom of the window', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    inUnit(app);
    const page = await open(browser, app, ok, { roam: true, reduced: true });
    await page.locator('.roamer svg.uchar').waitFor();
    ok(await act(page) === 'still', 'still');
    const a = await where(page);
    await page.waitForTimeout(1500);
    const b = await where(page);
    ok(a.x === b.x && a.y === b.y && Math.abs(a.y - 900) < 4, 'has not moved, at the bottom: ' + JSON.stringify(b));
    await page.evaluate(() => Roam.play('hide'));
    ok(await act(page) === 'still', 'no hide and seek');
    done();
  });
});
