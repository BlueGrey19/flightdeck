// Units: the setup card, the character builder, the account panel, rename, change character,
// the share dialog's unit-member checkboxes and leaving. Local mode: I am 'me'.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const item = (id, title, project) => ({ id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-12-01T00:00:00.000Z' });
const unit = (id, name, members, char) => ({ id, name, members, createdBy: members[0], createdAt: '2026-12-01T00:00:00.000Z', char });
const plain = { body: 0, color: 0, eyes: 'dots', hat: 'none', hatColor: null };
const readJ = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const seedUnits = (app, list) => fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({ units: list }));
const unitsOf = app => readJ(path.join(app.dataDir, 'units.json')).units;
const wait = async (ok, cond, what) => {
  for (let n = 0; n < 80; n++) { try { if (cond()) return true; } catch (_) { /* not yet */ } await new Promise(r => setTimeout(r, 100)); }
  ok(false, 'timed out: ' + what); return false;
};
const open = async (browser, app, ok, sel, width) => {
  const ctx = await browser.newContext({ viewport: { width: width || 1300, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'page error: ' + e.message));
  await page.goto(app.baseURL);
  await page.waitForSelector(sel || '#whoName');
  return page;
};
const pick = (page, g, v) => page.click('#ubBg .ub-o[data-g="' + g + '"][data-v="' + v + '"]');

test.use({ seed: { projects: ['Plan', 'Own'], projectColors: {}, items: [item('i-un-p1', 'Plan task', 'Plan')] } });

test.describe('units', () => {
  test('setup card: Later hides it for good, the account panel still offers Create and Join', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const page = await open(browser, app, ok);
    await page.locator('#unitCard').waitFor();
    ok(await page.locator('#unitCard').isVisible(), 'card shows with no unit');
    await page.click('#ucLater');
    ok(await page.locator('#unitCard').isHidden(), 'card hidden after Later');
    await page.reload();
    await page.waitForSelector('#whoName');
    ok(await page.locator('#unitCard').isHidden(), 'card stays hidden after a reload');
    await page.click('#who');
    ok(await page.locator('#acCreate').isVisible() && await page.locator('#acJoin').isVisible(), 'account panel offers Create and Join');
    ok(await page.locator('#signOut').isHidden(), 'no Sign out in local mode');
    done();
  });

  test('create a unit: Auto hat colour resolves, another unit’s combination is locked', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit('u-e2e00002', 'Rival', ['matt'], { body: 0, color: 0, eyes: 'dots', hat: 'cap', hatColor: 9 })]);
    const page = await open(browser, app, ok);
    await page.click('#ucCreate');
    await page.locator('#ubBg.open').waitFor();
    ok(await page.locator('#ubHcRow').isHidden(), 'no headwear colour row for no hat');
    const cap = page.locator('#ubBg .ub-o[data-g="hat"][data-v="cap"]');
    ok(await cap.isDisabled() && /Rival/.test(await cap.getAttribute('title')), 'cap locked, title names Rival');
    ok(await page.locator('#ubBg .ub-o:disabled').count() === 1, 'only that one option is locked');
    await pick(page, 'hat', 'headphones');
    ok(await page.locator('#ubHc .ub-o').count() === 12 && await page.locator('#ubHc .ub-o.auto').count() === 1, '9 colours + white + black + Auto');
    await pick(page, 'color', 1);
    await page.fill('#ubName', 'Night Owls');
    await page.click('#ubGo');
    await page.waitForFunction(() => !document.getElementById('ubBg').classList.contains('open'));
    const u = unitsOf(app).find(x => x.name === 'Night Owls');
    ok(u && JSON.stringify(u.char) === JSON.stringify({ body: 0, color: 1, eyes: 'dots', hat: 'headphones', hatColor: 5 }), 'saved with Auto resolved to 5: ' + JSON.stringify(u && u.char));
    ok(await page.locator('#unitCard').isHidden(), 'setup card gone');
    done();
  });

  test('a name or character another unit has is refused inline', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit('u-e2e00002', 'Rival', ['matt'], plain)]);
    const page = await open(browser, app, ok);
    await page.click('#ucCreate');
    await page.locator('#ubBg.open').waitFor();
    ok(await page.locator('#ubGo').isDisabled() === false, 'default character is a free one');
    await page.fill('#ubName', 'rival');
    await page.click('#ubGo');
    await page.locator('#ubErr', { hasText: 'already a unit called' }).waitFor();
    ok(await page.locator('#ubBg.open').count() === 1, 'builder stays open');
    done();
  });

  test('account panel, rename, change character, join', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit('u-e2e00001', 'Code Red', ['me', 'matt'], plain), unit('u-e2e00002', 'Rival', ['sam'], { ...plain, body: 2 })]);
    const page = await open(browser, app, ok);
    ok(await page.locator('#unitCard').isHidden(), 'no setup card when in a unit');
    await page.click('#who');
    const panel = page.locator('#acUnit');
    ok(/Code Red/.test(await panel.textContent()) && /@me\b[\s\S]*@matt/.test(await panel.textContent()), 'panel shows the unit and its members');
    ok(await panel.locator('svg.uchar').count() === 1, 'and its character');
    // rename: a taken name is refused, a free one works
    await page.click('#acRename');
    await page.fill('#urName', 'Rival');
    await page.click('#urGo');
    await page.locator('#urErr', { hasText: 'already a unit called' }).waitFor();
    await page.fill('#urName', 'Blue Team');
    await page.click('#urGo');
    await page.locator('#acUnit b', { hasText: 'Blue Team' }).waitFor();
    ok(unitsOf(app)[0].name === 'Blue Team', 'renamed on disk');
    // change character: Rival has body 2 + the rest plain, so that one is locked
    await page.click('#acChange');
    await page.locator('#ubBg.open').waitFor();
    ok(await page.locator('#ubName').isHidden(), 'no name field when changing');
    ok(await page.locator('#ubBg .ub-o[data-g="body"][data-v="2"]').isDisabled(), 'Rival’s body is locked');
    await pick(page, 'body', 3);
    await pick(page, 'hat', 'crown');
    await page.click('#ubGo');
    await page.waitForFunction(() => !document.getElementById('ubBg').classList.contains('open'));
    await wait(ok, () => unitsOf(app)[0].char.body === 3 && unitsOf(app)[0].char.hat === 'crown', 'character saved');
    ok(unitsOf(app)[0].char.hatColor === null, 'no hat colour for a crown');
    done();
  });

  test('join a unit from the list', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit('u-e2e00002', 'Rival', ['sam'], plain)]);
    const page = await open(browser, app, ok);
    await page.click('#ucJoin');
    const row = page.locator('#ujList li', { hasText: 'Rival' });
    await row.waitFor();
    ok(/1 member/.test(await row.textContent()) && /@sam/.test(await row.textContent()), 'member count and names');
    await row.locator('button').click();
    await wait(ok, () => unitsOf(app)[0].members.join() === 'sam,me', 'joined on disk');
    await page.waitForFunction(() => !document.getElementById('ujBg').classList.contains('open'));
    ok(await page.locator('#unitCard').isHidden(), 'setup card gone');
    done();
  });

  test('share dialog: no unit says so; with a unit it shares to the ticked members', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const page = await open(browser, app, ok, '.card[data-id="i-un-p1"]');
    await page.click('[data-nav="project"][data-v="Plan"]');
    await page.click('[data-settings]');
    await page.click('#psShare');
    ok(/Join a unit to share projects\./.test(await page.locator('#shUnitFld').textContent()), 'no-unit message');
    ok(await page.locator('#shGo').isDisabled(), 'Share off with no unit');
    await page.click('#shAcct');
    await page.locator('#acctBg.open').waitFor();
    ok(await page.locator('#shareBg.open').count() === 0, 'share dialog closed');
    await page.click('#acX');
    await page.click('#psDone');

    seedUnits(app, [unit('u-e2e00001', 'Code Red', ['me', 'matt', 'sam'], plain)]);
    await page.reload();
    await page.waitForSelector('.card[data-id="i-un-p1"]');
    await page.click('[data-nav="project"][data-v="Plan"]');
    await page.click('[data-settings]');
    await page.click('#psShare');
    ok(await page.locator('#shUnitFld input:checked').count() === 2 && await page.locator('#shUnitFld input[data-l]').count() === 2, 'matt and sam listed and ticked, not me');
    await page.uncheck('#shUnitFld input[data-l="sam"]');
    await page.click('#shGo');
    await page.waitForFunction(() => !document.getElementById('shareBg').classList.contains('open'));
    const sb = readJ(path.join(app.dataDir, 'shared', 'me', 'triage-shared-plan', 'board.json'));
    ok(sb.members.includes('matt') && !sb.members.includes('sam'), 'shared with matt only: ' + sb.members);
    // Settings (still open underneath) now offers Add people…, listing only who isn't in it yet
    await page.locator('#psShare', { hasText: 'Add people…' }).waitFor();
    await page.click('#psShare');
    ok(await page.locator('#shUnitFld input[data-l]').count() === 1 && await page.locator('#shUnitFld input[data-l="sam"]').count() === 1, 'only sam offered');
    await page.click('#shGo');
    await page.waitForFunction(() => !document.getElementById('shareBg').classList.contains('open'));
    await wait(ok, () => readJ(path.join(app.dataDir, 'shared', 'me', 'triage-shared-plan', 'board.json')).members.includes('sam'), 'sam added');
    done();
  });

  test('a unit with nobody else says so', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit('u-e2e00001', 'Code Red', ['me'], plain)]);
    const page = await open(browser, app, ok, '.card[data-id="i-un-p1"]');
    await page.click('[data-nav="project"][data-v="Plan"]');
    await page.click('[data-settings]');
    await page.click('#psShare');
    ok(/No one else is in Code Red yet/.test(await page.locator('#shUnitFld').textContent()) && await page.locator('#shGo').isDisabled(), 'message and Share off');
    // someone outside the unit can be added: validated, no duplicates, not me; Enter adds
    await page.fill('#shUnitFld .shu-in', 'bad name!'); await page.click('#shUnitFld .shu-btn');
    ok(/doesn’t look like/.test(await page.textContent('#shUnitFld .shu-err')), 'bad format refused');
    await page.fill('#shUnitFld .shu-in', '@Me'); await page.click('#shUnitFld .shu-btn');
    ok(/That’s you/.test(await page.textContent('#shUnitFld .shu-err')), 'not myself');
    await page.fill('#shUnitFld .shu-in', 'outsider'); await page.press('#shUnitFld .shu-in', 'Enter');
    ok(await page.locator('#shUnitFld input[data-l="outsider"]:checked').count() === 1 && await page.locator('#shGo').isEnabled(), 'outsider added ticked, Share on');
    await page.fill('#shUnitFld .shu-in', 'OUTSIDER'); await page.click('#shUnitFld .shu-btn');
    ok(/already in the list/.test(await page.textContent('#shUnitFld .shu-err')), 'no duplicates');
    await page.click('#shGo');
    await page.waitForFunction(() => !document.getElementById('shareBg').classList.contains('open'));
    ok(readJ(path.join(app.dataDir, 'shared', 'me', 'triage-shared-plan', 'board.json')).members.includes('outsider'), 'shared with the outsider');
    done();
  });

  test('leave unit reports what was left and what stays shared', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit('u-e2e00001', 'Code Red', ['me', 'matt'], plain)]);
    const mk = (repo, board, meta) => {
      const dir = path.join(app.dataDir, 'shared', ...repo.split('/'));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'board.json'), JSON.stringify({ projectColors: {}, ...board }));
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
    };
    mk('matt/triage-shared-old', { projects: ['Old'], items: [item('i-un-o1', 'Old task', 'Old')], members: ['matt', 'me'] }, { description: 'Old', owner: 'matt', collaborators: ['me'] });
    mk('me/triage-shared-own', { projects: ['Own'], items: [], members: ['me', 'matt'] }, { description: 'Own', owner: 'me', collaborators: ['matt'] });
    const own = path.join(app.dataDir, 'board.json');
    const b = readJ(own); b.shared = [{ name: 'Old', repo: 'matt/triage-shared-old' }, { name: 'Own', repo: 'me/triage-shared-own' }]; fs.writeFileSync(own, JSON.stringify(b));
    const page = await open(browser, app, ok, '.card[data-id="i-un-o1"]');
    await page.click('#who');
    await page.click('#acLeave');
    ok(/also leaves the shared projects/.test(await page.locator('#cMsg').textContent()) && /stay shared with the others/.test(await page.locator('#cMsg').textContent()), 'confirm explains both');
    await page.click('#cOk');
    const msg = 'Left Code Red. You also left: Old. Still shared with the others: Own.';
    await page.locator('#acUnit .acct-result', { hasText: msg }).waitFor();
    ok(await page.locator('.toast', { hasText: msg }).count() === 1, 'toast says the same');
    ok(!unitsOf(app).some(u => u.members.includes('me')), 'I am out of the unit on disk');
    await page.waitForFunction(() => !document.querySelector('.card[data-id="i-un-o1"]'));
    ok(await page.locator('#acCreate').isVisible(), 'panel offers Create again');
    done();
  });

  test('phone widths: panel, builder, share dialog and card do not overflow', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit('u-e2e00001', 'Code Red', ['me', 'matt'], { ...plain, hat: 'headphones', hatColor: 10 })]);
    for (const w of [390, 320]) {
      const page = await open(browser, app, ok, '.card[data-id="i-un-p1"]', w);
      const fits = async what => ok(await page.evaluate(() => {
        const m = document.querySelector('.modal-bg.open .modal');
        return document.documentElement.scrollWidth <= innerWidth && (!m || m.scrollWidth <= m.clientWidth);
      }), what + ' fits at ' + w);
      await page.evaluate(() => document.getElementById('who').click());
      await fits('account panel');
      await page.click('#acChange');
      await page.locator('#ubBg.open').waitFor();
      await fits('builder');
      await page.click('#ubCancel');
      await page.click('#acX');
      const tall = async what => ok(await page.evaluate(() => [...document.querySelectorAll('.modal-bg.open .modal .btn, .modal-bg.open .modal .swatch-btn')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 36)), what + ' buttons are at least 36px tall at ' + w);
      await page.evaluate(() => document.getElementById('newProj').click());
      await page.check('#npShare');
      await fits('new project dialog'); await tall('new project dialog');
      await page.click('#npCancel');
      await page.evaluate(() => document.querySelector('[data-nav="project"][data-v="Plan"]').click());
      await page.evaluate(() => document.querySelector('[data-settings]').click());
      await fits('settings dialog'); await tall('settings dialog');
      await page.evaluate(() => document.getElementById('psShare').click());
      await fits('share dialog');
      await page.context().close();
    }
    done();
  });
  test('Timesheet: the unit companion walks with Hoot on the wide patch only', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit('u-e2e00001', 'Code Red', ['me'], { ...plain, color: 5, hat: 'cap', hatColor: 9 })]);
    const page = await open(browser, app, ok, '.card[data-id="i-un-p1"]', 1700);
    await page.click('#navTimesheet');
    await page.waitForSelector('#tsHoot .hoot-walker');
    ok(await page.locator('#tsHoot .peek').count() === 1, 'wide patch');
    await page.locator('#tsHoot .buddy-walker svg.uchar').waitFor();
    ok(await page.locator('#tsHoot .buddy-walker svg.uchar').count() === 1, 'wide + unit: companion present');
    await page.setViewportSize({ width: 700, height: 900 });
    await page.waitForFunction(() => !document.querySelector('#tsHoot .peek'));
    ok(await page.locator('#tsHoot .buddy-walker').count() === 0, 'narrow patch: no companion');
    await page.setViewportSize({ width: 1700, height: 900 });
    await page.locator('#tsHoot .buddy-walker svg.uchar').waitFor();
    await page.click('#who'); await page.click('#acLeave'); await page.click('#cOk');
    await page.waitForFunction(() => !document.querySelector('#tsHoot .buddy-walker'));
    ok(true, 'no unit: companion gone');
    done();
  });
});
