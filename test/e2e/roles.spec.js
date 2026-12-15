// Roles (SE / Agent / Admin), the "+" New project dialog and the per-project Settings dialog. Local mode: I am 'me'.
// 'me' is the Admin unless the server runs with ADMIN_USERS= (empty), then I pick SE or Agent.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const item = (id, title, project) => ({ id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-12-01T00:00:00.000Z' });
const plain = { body: 0, color: 0, eyes: 'dots', hat: 'none', hatColor: null };
const readJ = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const seedUnits = (app, units, people) => fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({ units, people: people || {} }));
const peopleOf = app => readJ(path.join(app.dataDir, 'units.json')).people;
const unit = members => ({ id: 'u-e2e00001', name: 'Code Red', members, createdBy: members[0], createdAt: '2026-12-01T00:00:00.000Z', char: plain });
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
const settings = async (page, name) => {
  await page.click('[data-nav="project"][data-v="' + name + '"]');
  await page.click('[data-settings]');
  await page.waitForSelector('#psBg.open');
};
const mkShared = app => {
  const dir = path.join(app.dataDir, 'shared', 'matt', 'triage-shared-old');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'board.json'), JSON.stringify({ projectColors: {}, projects: ['Old'], items: [{ ...item('i-ro-o1', 'Old task', 'Old'), ag: 'matt' }], members: ['matt', 'me'] }));
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ description: 'Old', owner: 'matt', collaborators: ['me'] }));
  const own = path.join(app.dataDir, 'board.json');
  const b = readJ(own); b.shared = [{ name: 'Old', repo: 'matt/triage-shared-old' }]; fs.writeFileSync(own, JSON.stringify(b));
};

test.use({ seed: { projects: ['Plan', 'Own'], projectColors: {}, items: [item('i-ro-p1', 'Plan task', 'Plan')] } });

test.describe('roles: setup card', () => {
  test.use({ serverEnv: { ADMIN_USERS: '' } });

  test('first question is the role; Agent is offered Join only, SE Create too', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const page = await open(browser, app, ok);
    await page.locator('#unitCard').waitFor();
    ok(/What’s your role\?/.test(await page.locator('#ucRole').textContent()) && await page.locator('#ucUnit').isHidden(), 'role step first');
    ok(!/IPL/.test(await page.locator('#unitCard').textContent()), 'no IPL in the copy');
    await page.click('#ucAgent');
    await wait(ok, () => peopleOf(app).me === 'agent', 'role saved as agent');
    await page.locator('#ucUnit').waitFor();
    ok(await page.locator('#ucCreate').isHidden() && await page.locator('#ucJoin').isVisible(), 'Agent: Join and Later, no Create');
    await page.click('#who');
    ok(/Agent/.test(await page.locator('.role-badge').first().textContent()), 'account shows the role badge');
    ok(await page.locator('#acCreate').count() === 0 && await page.locator('#acJoin').count() === 1, 'account: Join only');
    done();
  });

  test('SE sees Create, Join and Later', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const page = await open(browser, app, ok);
    await page.click('#ucSe');
    await wait(ok, () => peopleOf(app).me === 'se', 'role saved as se');
    await page.locator('#ucUnit').waitFor();
    ok(await page.locator('#ucCreate').isVisible(), 'Create offered');
    done();
  });

  test('already in a unit without a role: only the role question', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit(['me', 'matt'])]);
    const page = await open(browser, app, ok);
    await page.locator('#ucRole').waitFor();
    ok(await page.locator('#ucUnit').isHidden(), 'no unit step');
    await page.click('#ucAgent');
    await page.locator('#unitCard').waitFor({ state: 'hidden' });
    ok(await page.locator('#unitCard').isHidden(), 'card gone once the role is chosen');
    done();
  });
});

test.describe('roles: new project and settings', () => {
  test('+ New project: name and colour only when alone; with a unit, share on create', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const page = await open(browser, app, ok, '.card[data-id="i-ro-p1"]');
    ok(await page.locator('#manageProj').count() === 0 && await page.getAttribute('#newProj', 'aria-label') === 'New project', 'Manage is gone, + is there');
    await page.click('#newProj');
    ok(await page.locator('#npShareRow').isHidden(), 'no share option without a unit');
    await page.fill('#npName', 'Alpha');
    await page.click('#npColor');
    await page.click('.pop [data-color="teal"]');
    await page.click('#npGo');
    await wait(ok, () => readJ(path.join(app.dataDir, 'board.json')).projects.includes('Alpha') && readJ(path.join(app.dataDir, 'board.json')).projectColors.Alpha === 'teal', 'Alpha saved with its colour');
    await page.locator('[data-nav="project"][data-v="Alpha"]').waitFor();

    seedUnits(app, [unit(['me', 'matt', 'sam'])]);
    await page.reload();
    await page.waitForSelector('.card[data-id="i-ro-p1"]');
    await page.click('#newProj');
    ok(await page.locator('#npShareRow').isVisible() && await page.locator('#npUnitFld').isHidden(), 'share option, members hidden until ticked');
    await page.fill('#npName', 'Beta');
    await page.check('#npShare');
    ok(await page.locator('#npUnitFld input:checked').count() === 2, 'matt and sam ticked');
    await page.uncheck('#npUnitFld input[data-l="sam"]');
    await page.click('#npGo');
    await page.waitForFunction(() => !document.getElementById('npBg').classList.contains('open'));
    const sb = path.join(app.dataDir, 'shared', 'me', 'triage-shared-beta', 'board.json');
    await wait(ok, () => fs.existsSync(sb), 'shared repo created');
    const b = readJ(sb);
    ok(b.projects.includes('Beta') && b.members.includes('matt') && !b.members.includes('sam'), 'shared with matt only: ' + b.members);
    await page.waitForSelector('#navProjects [data-v="Beta"] .sbadge');
    done();
  });

  test('Settings: colour, close and remove; In-house has none', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const page = await open(browser, app, ok, '.card[data-id="i-ro-p1"]');
    const own = () => readJ(path.join(app.dataDir, 'board.json'));
    ok(await page.locator('[data-settings]').count() === 0, 'no Settings on All items');
    await settings(page, 'Plan');
    ok(await page.textContent('#psTitle') === 'Project settings: Plan', 'title');
    await page.click('#psBg [data-color-for="Plan"]');
    await page.click('.pop [data-color="rose"]');
    await wait(ok, () => own().projectColors.Plan === 'rose', 'colour saved');
    ok(await page.locator('#psShare').count() === 1 && await page.locator('#psClose').count() === 1 && await page.locator('#psRemove').count() === 1, 'share, close and remove on a private project');
    await page.click('#psClose');
    ok(await page.textContent('#cTitle') === 'Close Plan?', 'close confirm');
    await page.click('#cOk');
    await wait(ok, () => !own().projects.includes('Plan'), 'Plan closed');
    ok(await page.locator('#psBg.open').count() === 0, 'settings closed');
    await settings(page, 'Own');
    await page.click('#psRemove');
    ok(await page.textContent('#cTitle') === 'Remove this project?', 'remove confirm');
    await page.click('#cOk');
    await wait(ok, () => !own().projects.includes('Own'), 'Own removed');
    await page.click('[data-nav="inhouse"], [data-v="In-house"]');
    ok(await page.locator('[data-settings]').count() === 0, 'In-house has no Settings');
    done();
  });
});

test.describe('roles: Agent', () => {
  test.use({ serverEnv: { ADMIN_USERS: '' } });

  test('shared project: stages read-only, no close; own project: full control; no sharing section', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit(['me', 'matt'])], { me: 'agent' });
    mkShared(app);
    const page = await open(browser, app, ok, '.card[data-id="i-ro-o1"]');
    await page.click('[data-nav="project"][data-v="Old"]');
    await page.locator('#stageBar .stage-seg').first().waitFor();
    ok(await page.locator('#stageBar .stage-seg.ro').count() > 0 && await page.locator('#stageBar button.stage-seg').count() === 0 && await page.locator('#stageBar [data-stage-next]').count() === 0, 'read-only stage bar, no Move to');
    ok(await page.locator('#stageBar .stage-seg.cur[aria-current="step"]').count() === 1, 'current stage still shown');
    await page.click('[data-settings]');
    ok(await page.locator('#psClose').count() === 0 && await page.locator('#psRemove').count() === 0 && await page.locator('#psLeave').textContent() === 'Leave', 'shared: only Leave');
    await page.click('#psDone');
    await page.click('[data-nav="project"][data-v="Plan"]');
    ok(await page.locator('#stageBar button.stage-seg').count() > 0 && await page.locator('#stageBar [data-stage-next]').count() === 1, 'private project: stage bar works');
    await page.click('[data-settings]');
    ok(await page.locator('#psShare').count() === 0 && /SEs share projects/.test(await page.textContent('#psBody')), 'private: a note instead of sharing');
    ok(await page.locator('#psClose').count() === 1 && await page.locator('#psRemove').count() === 1, 'private: close and remove');
    await page.click('#psDone');
    await page.click('#newProj');
    ok(await page.locator('#npShareRow').isHidden(), 'no share on create');
    await page.click('#npCancel');
    await page.click('#who');
    ok(await page.locator('#acRename').count() === 0 && await page.locator('#acChange').count() === 0, 'no Rename / Change character');
    done();
  });
});

test.describe('roles: Admin', () => {
  test('People: everyone with their unit and an SE / Agent toggle; admins are not editable', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    seedUnits(app, [unit(['me', 'matt', 'sam'])], { matt: 'agent', sam: 'se' });
    const page = await open(browser, app, ok);
    await page.click('#who');
    await page.click('#acPeopleOpen');
    await page.locator('#acPeople').waitFor();
    ok(await page.locator('.role-badge', { hasText: 'Admin' }).count() >= 1, 'I am shown as Admin');
    const row = l => page.locator('#acPeople li', { hasText: '@' + l });
    ok(/Code Red/.test(await row('matt').textContent()), 'unit named');
    ok(await row('me').locator('button').count() === 0, 'Admin row has no toggle');
    ok(await row('matt').locator('[data-r="agent"]').getAttribute('aria-pressed') === 'true', 'matt is an Agent');
    await row('matt').locator('[data-r="se"]').click();
    await wait(ok, () => peopleOf(app).matt === 'se', 'role saved on disk');
    await row('matt').locator('[data-r="se"][aria-pressed="true"]').waitFor();
    await page.fill('#pplQ', 'code red');
    ok(await page.locator('#acPeople li:visible').count() === 3, 'search matches the unit name');
    await page.fill('#pplQ', 'sam');
    ok(await page.locator('#acPeople li:visible').count() === 1, 'search matches a username');
    done();
  });
});
