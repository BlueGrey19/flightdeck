// Race (#55): the Race page (track, standings, carried-in hours, phone layout) and "Hours before Flightdeck" in Settings.
// Local mode: I am 'me' (the Admin unless the server runs with ADMIN_USERS=).
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const item = (id, title, project, time) => ({ id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-12-01T00:00:00.000Z', ...(time ? { time } : {}) });
const plain = { body: 0, color: 0, eyes: 'dots', hat: 'none', hatColor: null };
const readJ = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const NOW = new Date().toISOString();
const unit = (id, name, members, body) => ({ id, name, members, createdBy: members[0], createdAt: '2026-12-01T00:00:00.000Z', char: { ...plain, body } });
const YEAR = new Date().getFullYear();
// A race that started long ago, so anything closed since counts. final/endedAt only when ended.
const raceOf = (records, extra) => ({ current: 'r-e2e00001', updatedAt: NOW, list: [{ id: 'r-e2e00001', name: 'Race ' + YEAR, year: YEAR, startedAt: '2026-01-01T00:00:00.000Z', from: '2026-01-01T00:00:00.000Z', endedAt: null, records: records || {}, final: null, ...extra }] });
const wait = async (ok, cond, what) => {
  for (let n = 0; n < 80; n++) { try { if (cond()) return true; } catch (_) { /* not yet */ } await new Promise(r => setTimeout(r, 100)); }
  ok(false, 'timed out: ' + what); return false;
};
const open = async (browser, app, ok, sel, width, url) => {
  const ctx = await browser.newContext({ viewport: { width: width || 1300, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'page error: ' + e.message));
  await page.goto(app.baseURL + (url || ''));
  await page.waitForSelector(sel || '#whoName');
  return page;
};
const settings = async (page, name) => {
  await page.click('[data-nav="project"][data-v="' + name + '"]');
  await page.click('[data-settings]');
  await page.waitForSelector('#psBg.open');
};

test.use({ seed: { projects: ['Plan'], projectColors: {}, items: [item('i-rc-p1', 'Plan task', 'Plan')] } });

test.describe('race', () => {
  test('standings: order, You badge, gold rank, carried-in line, phone layout', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    // Alpha (me): a closed project with 30 h logged + 10 h before Flightdeck = 40 h. Beta (ipl) already has 50 h.
    fs.writeFileSync(path.join(app.dataDir, 'archive.json'), JSON.stringify({
      items: [item('i-rc-a1', 'Done thing', 'Shipped', [{ id: 't-rc-1', day: '2026-01-06', mins: 1080 }, { id: 't-rc-2', day: '2026-01-07', mins: 720 }])],
      projects: [{ name: 'Shipped', color: '', closedAt: NOW, past: { mins: 600, note: 'old tool' } }]
    }));
    fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({
      units: [unit('u-e2e00001', 'Alpha', ['me'], 1), unit('u-e2e00002', 'Beta', ['ipl'], 2)], people: { ipl: 'se' },
      race: raceOf({ 'ipl/Big': { name: 'Big', owner: 'ipl', unit: 'u-e2e00002', closedAt: NOW, past: 0, hours: { ipl: 3000 } } })
    }));
    const page = await open(browser, app, ok, '#whoName', 1300, '/#race');
    await page.waitForSelector('.rc-tr:not(.rc-th)');
    ok(await page.locator('#navRace').isVisible(), 'Race in the nav');
    await page.waitForFunction(() => document.querySelectorAll('.rc-tr.mine .rc-pn').length && document.querySelector('.rc-tr.mine .rc-pn').textContent === '0.4');
    ok(await page.textContent('#raceTitle') === 'Race ' + YEAR, 'title has the year');
    ok(/Updated/.test(await page.textContent('#raceUpd')), 'updated label');
    const names = await page.locator('.rc-tr:not(.rc-th) .rc-name').allTextContents();
    ok(names.join() === 'Beta,Alpha', 'Beta leads: ' + names);
    const row = n => page.locator('.rc-tr:not(.rc-th)').nth(n);
    ok(await row(0).locator('.rc-rank').textContent() === '1' && await row(0).locator('.rc-rank.lead').count() === 1, 'rank 1 is gold');
    ok(await row(1).locator('.rc-rank').textContent() === '2' && await row(1).locator('.rc-rank.lead').count() === 0, 'rank 2 is not');
    ok(await row(1).locator('.rc-you').count() === 1 && await row(0).locator('.rc-you').count() === 0, 'You badge on my unit only');
    ok(/incl\. 10 h carried in/.test(await row(1).textContent()) && !/carried in/.test(await row(0).textContent()), 'carried-in line only where it applies');
    ok(await row(1).locator('.rc-w').nth(1).textContent().then(t => /^40 h/.test(t)), '40 h');
    ok(await row(0).locator('.rc-pn').textContent() === '0.5', 'Beta 0.5 points');
    ok(await page.locator('.rc-lane').count() === 2 && await page.locator('.rc-lane.mine').count() === 1, 'a lane per unit, mine marked');
    const left = async n => Number((await page.locator('.rc-run').nth(n).getAttribute('style')).match(/--p:([\d.]+)/)[1]);
    ok(await left(0) === 90 && await left(1) === 72, 'leader at 90%, Alpha at 40/50 of it: ' + await left(0) + ' ' + await left(1));
    const box = await page.locator('.rc-fly > svg').first().boundingBox();
    ok(Math.round(box.width) === 72, 'plane is 72px wide, not shrunk by the global svg rule');
    ok(await row(0).locator('.rc-sub').isHidden() && await page.locator('.rc-th').isVisible(), 'wide layout: header, no sub line');
    await page.setViewportSize({ width: 400, height: 900 });
    ok(await row(1).locator('.rc-sub').isVisible() && await page.locator('.rc-th').isHidden() && await row(1).locator('.rc-w').first().isHidden(), 'phone layout: sub line, 3 columns');
    ok(/40 h \(incl\. 10 h carried in\)/.test(await row(1).locator('.rc-sub').textContent()), 'phone sub line');
    ok(await page.locator('.rc-lab-c').first().isVisible(), 'phone lane label');
    done();
  });

  test('no unit: the join note shows and nobody has points', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({ units: [unit('u-e2e00002', 'Beta', ['ipl'], 2)], people: { ipl: 'se' }, race: { ...raceOf(), updatedAt: null } }));
    const page = await open(browser, app, ok, '#whoName', 1300, '/#race');
    await page.waitForSelector('.rc-lane');
    ok(await page.locator('#raceNote').isVisible() && /Join a unit to race/.test(await page.textContent('#raceNote')), 'join a unit note');
    ok(/Not updated yet/.test(await page.textContent('#raceUpd')), 'not updated yet');
    ok(await page.locator('.rc-empty').isVisible() && await page.locator('.rc-rank').first().textContent() === '-', 'nobody has points: empty note, no ranks');
    done();
  });

  test('hours before Flightdeck: SE and Admin set them, and they carry into the race when the project closes', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({ units: [unit('u-e2e00001', 'Alpha', ['me'], 1)], people: {}, race: raceOf() }));
    const page = await open(browser, app, ok, '.card[data-id="i-rc-p1"]');
    await settings(page, 'Plan');
    ok(await page.locator('#psPastH').isVisible() && /before you started using Flightdeck/.test(await page.textContent('#psBody')), 'field and hint for the Admin');
    await page.fill('#psPastH', '10');
    await page.fill('#psPastNote', 'old tool');
    await page.click('#psPastSave');
    await wait(ok, () => { const b = readJ(path.join(app.dataDir, 'board.json')); return b.projectPast && b.projectPast.Plan.mins === 600; }, 'past hours saved');
    ok(await page.inputValue('#psPastH') === '10', 'field keeps the value');
    await page.click('#psClose');
    await page.click('#cOk');
    await wait(ok, () => readJ(path.join(app.dataDir, 'archive.json')).projects[0].past.mins === 600, 'past moved to the archive record');
    await page.click('#navRace');
    await page.waitForFunction(() => /1 project/.test((document.querySelector('.rc-tr.mine .rc-sub') || {}).textContent || ''));
    ok(/incl\. 10 h carried in/.test(await page.textContent('.rc-tr.mine')), 'carried in shows after closing');
    ok(await page.textContent('.rc-tr.mine .rc-pn') === '0.1', '0.1 points');
    done();
  });

  const ownedRace = app => {
    // Alpha (me) has 10 h on a closed project, Beta (ipl) 5 h: Alpha wins.
    fs.writeFileSync(path.join(app.dataDir, 'archive.json'), JSON.stringify({
      items: [item('i-rc-a1', 'Done thing', 'Shipped', [{ id: 't-rc-1', day: '2026-01-06', mins: 600 }])],
      projects: [{ name: 'Shipped', color: '', closedAt: NOW }]
    }));
    fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({
      units: [unit('u-e2e00001', 'Alpha', ['me'], 1), unit('u-e2e00002', 'Beta', ['ipl'], 2)], people: { ipl: 'se' },
      race: raceOf({ 'ipl/Big': { name: 'Big', owner: 'ipl', unit: 'u-e2e00002', closedAt: NOW, past: 0, hours: { ipl: 300 } } })
    }));
  };

  test('Admin ends the race: podium, badges and table; starts a new one: the track again; the badge shows on the unit card', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    ownedRace(app);
    const page = await open(browser, app, ok, '#whoName', 1300, '/#race');
    await page.waitForSelector('.rc-lane');
    await page.waitForFunction(() => document.querySelector('.rc-tr.mine .rc-pn') && document.querySelector('.rc-tr.mine .rc-pn').textContent === '0.1');
    ok(await page.locator('[data-race="ask"]').textContent() === 'End race', 'Admin sees End race');
    await page.click('[data-race="ask"]');
    ok(/End Race \d+ now\? Badges go to the top 3\./.test(await page.textContent('.rc-confirm')), 'confirm card');
    await page.click('[data-race="cancel"]');
    ok(await page.locator('.rc-confirm').count() === 0 && await page.locator('.rc-lane').count() === 2, 'cancel keeps the race running');
    ok(await page.locator('.rc-lane .rc-fly > svg').count() === 2 && await page.locator('.rc-lane .rc-fly .rc-pilot svg').count() === 2, 'each lane has a plane with its pilot');
    await page.click('[data-race="ask"]');
    await page.click('.rc-confirm [data-race="end"]');
    await page.waitForSelector('.pd-scene');
    ok(await page.locator('.pd-block.p1 .pd-bn').textContent() === 'Alpha' && await page.locator('.pd-block.p2 .pd-bn').textContent() === 'Beta', 'Alpha on the first block, Beta on the second');
    ok(await page.locator('.pd-block.p3.empty').count() === 1, 'missing 3rd place is an empty block');
    ok(await page.locator('.pd-sky .pd-fb svg').count() === 2 && await page.locator('.pd-fb').first().isHidden(), 'only the two placed units fly by (hidden with reduced motion)');
    ok(/Congratulations, Alpha/.test(await page.textContent('#raceSub')), 'winner named');
    ok(await page.locator('.pd-bdg.p1 svg.bdg').getAttribute('aria-label') === '1st place, Race ' + YEAR, 'gold badge on the winner');
    ok(await page.locator('.rc-tr:not(.rc-th)').nth(0).locator('svg.bdg').getAttribute('aria-label') === '1st place, Race ' + YEAR, 'badge in the table');
    ok(await page.locator('.rc-lane').count() === 0 && await page.locator('[data-race="replay"]').isVisible(), 'no track, replay link');
    ok(await page.evaluate(id => !!localStorage.getItem('triage.race.seen.' + id), 'r-e2e00001'), 'ceremony remembered');
    ok(await page.locator('[data-race="ask"]').textContent() === 'Start new race', 'Admin sees Start new race');
    const units = readJ(path.join(app.dataDir, 'units.json')).units;
    ok(units[0].badges.length === 1 && units[0].badges[0].place === 1 && !units[1].badges || units[1].badges.length === 1 && units[1].badges[0].place === 2, 'badges stored on the units');
    // the unit card
    await page.click('#who');
    await page.waitForSelector('.acct-badge');
    ok(await page.locator('.acct-badge').count() === 1 && /1st/.test(await page.textContent('.acct-badge')), 'Achievements: 1st');
    await page.keyboard.press('Escape');
    // start a new race
    await page.click('[data-race="ask"]');
    ok(/The podium will be cleared/.test(await page.textContent('.rc-confirm')), 'start confirm');
    await page.click('.rc-confirm [data-race="start"]');
    await page.waitForSelector('.rc-lane');
    ok(await page.locator('.pd-scene').count() === 0 && await page.locator('.rc-empty').isVisible(), 'track again, nobody has points');
    ok(await page.textContent('#raceTitle') === 'Race ' + YEAR + ' #2', 'second race of the year');
    ok((await page.locator('.rc-pn').allTextContents()).join() === '0,0', 'zeros');
    ok(await page.locator('.rc-tr:not(.rc-th) svg.bdg').count() === 2, 'earned badges stay beside the unit names');
    done();
  });

  test('state none: the Admin can start the first race', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({ units: [unit('u-e2e00001', 'Alpha', ['me'], 1)], people: {} }));
    const page = await open(browser, app, ok, '#whoName', 1300, '/#race');
    await page.waitForFunction(() => /started yet/.test(document.getElementById('raceBody').textContent));
    ok(/hasn.t started yet/.test(await page.textContent('#raceBody')), 'not started message');
    await page.click('[data-race="start"]');
    await page.waitForSelector('.rc-lane');
    ok(await page.locator('[data-race="ask"]').textContent() === 'End race', 'now running');
    // ended with nobody scoring: the confirm says so, and nobody gets a badge
    await page.click('[data-race="ask"]');
    ok(/now\? Nobody has scored yet, so no badges will be given\./.test(await page.textContent('.rc-confirm')), 'confirm card says no badges');
    await page.click('.rc-confirm [data-race="end"]');
    await page.waitForSelector('.pd-scene');
    ok(/Nobody scored/.test(await page.textContent('#raceSub')), 'nobody scored');
    ok(await page.locator('.pd-bdg').count() === 0 && await page.locator('.pd-block.empty').count() === 3, 'empty podium, no badges');
    ok(!readJ(path.join(app.dataDir, 'units.json')).units[0].badges, 'no badge stored');
    done();
  });

  test.describe('as an SE', () => {
    test.use({ serverEnv: { ADMIN_USERS: '' } });
    test('no End or Start buttons, running or ended; the podium still shows', async ({ browser, app }, testInfo) => {
      const { ok, done } = checks(testInfo);
      ownedRace(app);
      const f = path.join(app.dataDir, 'units.json'), j = readJ(f);
      j.people.me = 'se'; fs.writeFileSync(f, JSON.stringify(j));
      const page = await open(browser, app, ok, '#whoName', 1300, '/#race');
      await page.waitForSelector('.rc-lane');
      ok(await page.locator('[data-race]').count() === 0 && await page.locator('#raceAct').innerHTML() === '', 'no buttons while running');
      const r = await page.request.post(app.baseURL + '/api/race/end', { headers: { 'X-Triage': '1' } });
      ok(r.status() === 403, 'server refuses End: ' + r.status());
      j.race.list[0].endedAt = NOW;
      j.race.list[0].final = j.units.map((u, k) => ({ id: u.id, name: u.name, char: u.char, projects: 1, hours: k ? 5 : 10, carried: 0, points: k ? 0.05 : 0.1, place: k + 1 }));
      j.units.forEach((u, k) => { u.badges = [{ race: 'r-e2e00001', year: YEAR, place: k + 1 }]; });
      fs.writeFileSync(f, JSON.stringify(j));
      await page.reload();
      await page.waitForSelector('.pd-scene');
      ok(await page.locator('[data-race]:not([data-race="replay"])').count() === 0, 'no Start new race for an SE');
      done();
    });
  });

  test.describe('as an Agent', () => {
    test.use({ serverEnv: { ADMIN_USERS: '' } });
    test('the hours field is hidden', async ({ browser, app }, testInfo) => {
      const { ok, done } = checks(testInfo);
      fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({ units: [unit('u-e2e00001', 'Alpha', ['me'], 1)], people: { me: 'agent' } }));
      const page = await open(browser, app, ok, '.card[data-id="i-rc-p1"]');
      await settings(page, 'Plan');
      ok(await page.locator('#psPastH').count() === 0 && !/Hours before/.test(await page.textContent('#psBody')), 'no hours field for an Agent');
      done();
    });
  });
});
