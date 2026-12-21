// Agent items on a shared project (Mine / Agents / Both, "Add for agents") and renaming a project in its Settings.
// Local mode: I am 'me', the Admin unless the server runs with ADMIN_USERS= (empty), then my role comes from units.json.
// AG_SHOTS=<folder> also writes screenshots (light and dark, 1300px and 390px).
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const item = (id, title, project, extra) => ({ id, title, project, group: '', note: '', prio: 'medium', status: 'open', createdAt: '2026-12-01T00:00:00.000Z', ...extra });
const readJ = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const plain = { body: 0, color: 0, eyes: 'dots', hat: 'none', hatColor: null };
const crew = [{ id: 'u-e2e00001', name: 'Code Red', members: ['me', 'sam'], createdBy: 'me', createdAt: '2026-12-01T00:00:00.000Z', char: plain },
  { id: 'u-e2e00002', name: 'Blue Crew', members: ['matt'], createdBy: 'matt', createdAt: '2026-12-01T00:00:00.000Z', char: { body: 3, color: 4, eyes: 'happy', hat: 'crown', hatColor: null } }];
const SR = path.join('shared', 'sam', 'triage-shared-acme');
const sharedBoard = path.join(SR, 'board.json');
const setup = (app, people) => {
  fs.writeFileSync(path.join(app.dataDir, 'units.json'), JSON.stringify({ units: crew, people }));
  fs.mkdirSync(path.join(app.dataDir, SR), { recursive: true });
  fs.writeFileSync(path.join(app.dataDir, sharedBoard), JSON.stringify({ projectColors: {}, projects: ['Acme'], members: ['sam', 'me', 'matt'], items: [
    item('i-ag-s1', 'Fix invoice sync', 'Acme', { prio: 'high', status: 'doing' }),
    item('i-ag-s2', 'Configure payment gateway', 'Acme'),
    item('i-ag-s3', 'Books tax settings', 'Acme', { prio: 'low', status: 'testing' }),
    item('i-ag-a1', 'Customer cannot log in', 'Acme', { prio: 'critical', ag: 'matt' }),
    item('i-ag-a2', 'Check stock report with client', 'Acme', { prio: 'high', ag: 'sam' })] }));
  fs.writeFileSync(path.join(app.dataDir, SR, 'archive.json'), JSON.stringify({ projects: [], items: [
    item('i-ag-z1', 'Old SE task', 'Acme', { status: 'done', archivedAt: '2026-12-02T00:00:00.000Z' }),
    item('i-ag-z2', 'Old agent task', 'Acme', { status: 'done', ag: 'matt', archivedAt: '2026-12-03T00:00:00.000Z' })] }));
  fs.writeFileSync(path.join(app.dataDir, SR, 'meta.json'), JSON.stringify({ description: 'Acme', owner: 'sam', collaborators: ['me', 'matt'] }));
  const own = path.join(app.dataDir, 'board.json'), b = readJ(own);
  b.shared = [{ name: 'Acme', repo: 'sam/triage-shared-acme' }]; fs.writeFileSync(own, JSON.stringify(b));
  app.shared = true; // open() waits for the shared board
};
const open = async (browser, ok, app, width, scheme) => {
  const ctx = await browser.newContext({ viewport: { width: width || 1300, height: 900 }, colorScheme: scheme || 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'page error: ' + e.message));
  await page.goto(app.baseURL);
  await page.waitForSelector('#whoName');
  await page.waitForSelector('.card');
  // The first cards are my own board's; the shared project arrives a moment later (slower under load).
  if (app.shared) await page.waitForSelector('#navProjects [data-v="Acme"]', { state: 'attached' });
  return page;
};
const titles = page => page.locator('#board .card .ct').allTextContents().then(l => l.map(t => t.trim()).sort());
const goto = (page, name) => page.evaluate(n => document.querySelector('[data-nav="project"][data-v="' + n + '"]').click(), name); // works with the phone menu closed
const acme = page => goto(page, 'Acme');
const shot = async (page, name, width, scheme) => {
  if (!process.env.AG_SHOTS) return;
  fs.mkdirSync(process.env.AG_SHOTS, { recursive: true });
  await page.waitForTimeout(500); // animations
  await page.screenshot({ path: path.join(process.env.AG_SHOTS, name + '-' + width + '-' + scheme + '.png') });
};
const qaProj = (page, v) => page.evaluate(v => { const s = document.getElementById('qaProj'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const SE_PEOPLE = { matt: 'agent', sam: 'se' };
const MINE = ['Books tax settings', 'Configure payment gateway', 'Fix invoice sync'];
const AGENTS = ['Check stock report with client', 'Customer cannot log in'];

test.use({ seed: { projects: ['In-house', 'Plan'], projectColors: {}, items: [item('i-ag-p1', 'Plan task', 'Plan')] } });

test.describe('agent items: SE / Admin', () => {
  test('Mine, Agents, Both with chips; remembered; counts follow; Add for agents', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    setup(app, SE_PEOPLE);
    const page = await open(browser, ok, app);
    ok(await page.locator('#agSw').isVisible(), 'toggle shows on All items (shared items in view)');
    ok(await page.locator('#agSw [aria-pressed="true"]').textContent() === 'Mine 3', 'Mine by default, with its count');
    ok(!(await titles(page)).includes('Customer cannot log in'), 'All items: Mine hides Agent items');
    await acme(page);
    ok(JSON.stringify(await titles(page)) === JSON.stringify(MINE), 'project: Mine shows my items only');
    ok(await page.textContent('#totN') === '3', 'progress counts match what is shown');
    ok(await page.evaluate(() => document.getElementById('agSw').getBoundingClientRect().right >= document.querySelector('.title-row').getBoundingClientRect().right - 4), 'toggle sits at the right end of the title row');
    await shot(page, 'se-mine', 1300, 'light');
    await page.click('#agSw [data-ag="agents"]');
    ok(JSON.stringify(await titles(page)) === JSON.stringify(AGENTS) && await page.textContent('#totN') === '2', 'Agents: only Agent items');
    ok(await page.locator('.agchip').count() === 0, 'no chips outside Both');
    await page.click('#agSw [data-ag="both"]');
    ok((await titles(page)).length === 5 && await page.textContent('#totN') === '5', 'Both: everything');
    const chips = await page.locator('.card .agchip').allTextContents();
    ok(chips.length === 2 && chips.some(c => c.trim() === '@matt') && chips.some(c => c.trim() === 'From SE'), 'Both: a chip on each Agent item: ' + chips);
    ok(await page.locator('.card:has-text("Customer cannot log in") .agchip svg').count() === 1, 'the Agent’s unit character is on the chip');
    await shot(page, 'se-both', 1300, 'light');
    await page.reload();
    await page.waitForSelector('.card');
    ok(await page.locator('#agSw [data-ag="both"]').getAttribute('aria-pressed') === 'true', 'choice remembered after a reload');
    await page.click('#agSw [data-ag="mine"]');
    await page.click('[data-nav="project"][data-v="Plan"]');
    ok(await page.locator('#agSw').isHidden(), 'no toggle on a private project');
    await acme(page);
    done();
  });

  test('Add for agents: the tick box shows for shared projects only; the item is an Agent item', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    setup(app, SE_PEOPLE);
    const page = await open(browser, ok, app);
    await acme(page);
    await page.click('#addBtn');
    ok(await page.locator('#mAgFld').isVisible(), 'tick box on a shared project');
    await page.fill('#mTitleIn', 'Call the client');
    await page.check('#mAg');
    await page.click('#mSave');
    const sb = () => readJ(path.join(app.dataDir, sharedBoard)).items.find(i => i.title === 'Call the client');
    for (let n = 0; n < 50 && !sb(); n++) await new Promise(r => setTimeout(r, 100));
    ok(sb() && sb().ag === 'me', 'saved with the flag');
    ok(!(await titles(page)).includes('Call the client'), 'Mine does not list it');
    await page.click('#agSw [data-ag="agents"]');
    ok((await titles(page)).includes('Call the client'), 'Agents lists it');
    await page.click('#addBtn');
    await page.fill('#mTitleIn', 'Plain one');
    await page.click('#mSave');
    for (let n = 0; n < 50 && !readJ(path.join(app.dataDir, sharedBoard)).items.some(i => i.title === 'Plain one'); n++) await new Promise(r => setTimeout(r, 100));
    ok(readJ(path.join(app.dataDir, sharedBoard)).items.find(i => i.title === 'Plain one').ag === undefined, 'unticked: not an Agent item');
    await page.click('[data-nav="project"][data-v="Plan"]');
    await page.click('#addBtn');
    ok(await page.locator('#mAgFld').isHidden(), 'no tick box on a private project');
    done();
  });

  test('Quick add: the tick box shows for shared projects only; ticked items are Agent items', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    setup(app, SE_PEOPLE);
    const page = await open(browser, ok, app);
    await page.click('#qaBtn');
    ok(await page.locator('#qaAgFld').isHidden(), 'no tick box with no project');
    await qaProj(page, 'Plan');
    ok(await page.locator('#qaAgFld').isHidden(), 'no tick box on a private project');
    await qaProj(page, 'Acme');
    ok(await page.locator('#qaAgFld').isVisible(), 'tick box on a shared project');
    await shot(page, 'qa-tick', 1300, 'light');
    await page.fill('#qaText', '- Quick one\n- Quick two');
    await page.check('#qaAg');
    await qaProj(page, 'Plan');
    await qaProj(page, 'Acme');
    ok(!(await page.locator('#qaAg').isChecked()), 'tick resets when hidden');
    await page.check('#qaAg');
    await page.click('#qaAdd');
    const sb = t => readJ(path.join(app.dataDir, sharedBoard)).items.find(i => i.title === t);
    for (let n = 0; n < 50 && !sb('Quick two'); n++) await new Promise(r => setTimeout(r, 100));
    ok(sb('Quick one').ag === 'me' && sb('Quick two').ag === 'me', 'saved with the flag');
    ok(!(await titles(page)).includes('Quick one'), 'Mine does not list them');
    await page.click('#agSw [data-ag="agents"]');
    ok((await titles(page)).includes('Quick one'), 'Agents lists them');
    await page.click('#qaBtn');
    await qaProj(page, 'Acme');
    await page.fill('#qaText', '- Plain quick');
    await page.click('#qaAdd');
    for (let n = 0; n < 50 && !sb('Plain quick'); n++) await new Promise(r => setTimeout(r, 100));
    ok(sb('Plain quick').ag === undefined, 'unticked: not an Agent item');
    done();
  });

  test('Archive follows Mine / Agents / Both with the same setting as the board', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    setup(app, SE_PEOPLE);
    const page = await open(browser, ok, app);
    const rows = () => page.locator('#archList .arch-title').allTextContents().then(l => l.map(t => t.trim()).sort());
    await page.evaluate(() => document.getElementById('navArchive').click());
    await page.waitForSelector('#archAgSw:not([hidden])');
    ok(JSON.stringify(await rows()) === '["Old SE task"]', 'Mine: my archived items only');
    ok(await page.locator('#archAgSw [aria-pressed="true"]').textContent() === 'Mine 1', 'switch counts match');
    await page.click('#archAgSw [data-ag="agents"]');
    ok(JSON.stringify(await rows()) === '["Old agent task"]', 'Agents: only archived Agent items');
    await page.click('#archAgSw [data-ag="both"]');
    ok((await rows()).length === 2 && await page.locator('#archList .agchip').count() === 1, 'Both: all, chip on the Agent item');
    await shot(page, 'archive-both', 1300, 'light');
    await page.evaluate(() => document.getElementById('navBoard').click());
    ok(await page.locator('#agSw [data-ag="both"]').getAttribute('aria-pressed') === 'true', 'the board switch follows (same setting)');
    done();
  });

  test('screenshots', async ({ browser, app }) => {
    test.skip(!process.env.AG_SHOTS, 'AG_SHOTS not set');
    setup(app, SE_PEOPLE);
    const { ok } = checks({ annotations: [], title: 'shots' });
    for (const scheme of ['light', 'dark']) {
      for (const width of [1300, 390]) {
        const page = await open(browser, ok, app, width, scheme);
        await acme(page);
        await page.click('#agSw [data-ag="mine"]'); await shot(page, 'se-mine', width, scheme);
        await page.click('#agSw [data-ag="both"]'); await shot(page, 'se-both', width, scheme);
        await page.click('#qaBtn'); await qaProj(page, 'Acme'); await page.fill('#qaText', '- Fix invoice sync\n- Check stock report');
        await shot(page, 'qa-tick', width, scheme); await page.reload(); await page.waitForSelector('.card');
        await page.evaluate(() => document.getElementById('navArchive').click());
        await page.waitForSelector('#archAgSw:not([hidden])');
        await page.click('#archAgSw [data-ag="both"]'); await shot(page, 'archive-both', width, scheme);
        await goto(page, 'Plan');
        await page.evaluate(() => document.querySelector('[data-settings]').click());
        await page.waitForSelector('#psBg.open');
        await shot(page, 'settings', width, scheme);
        await page.context().close();
      }
    }
  });
});

test.describe('agent items: Agent', () => {
  test.use({ serverEnv: { ADMIN_USERS: '' } });

  test('an Agent sees only Agent items, no toggle, no tick box; what they add is an Agent item', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    setup(app, { me: 'agent', sam: 'se' });
    const page = await open(browser, ok, app);
    ok(await page.locator('#agSw').isHidden(), 'no toggle');
    await acme(page);
    ok(JSON.stringify(await titles(page)) === JSON.stringify(AGENTS), 'only Agent items (anyone’s)');
    ok(await page.textContent('#totN') === '2' && await page.locator('.agchip').count() === 0, 'counts match, no chips');
    ok(await page.locator('#navProjects [data-v="Acme"] .nav-count').textContent() === '2', 'sidebar count matches');
    await page.click('#qaBtn');
    await qaProj(page, 'Acme');
    ok(await page.locator('#qaAgFld').isHidden(), 'no tick box in Quick add');
    await page.click('#qaCancel');
    await page.evaluate(() => document.getElementById('navArchive').click());
    await page.waitForSelector('#archList .arch-title');
    ok(JSON.stringify(await page.locator('#archList .arch-title').allTextContents()) === '["Old agent task"]' && await page.locator('#archAgSw').isHidden(), 'Archive: only archived Agent items, no switch');
    await page.evaluate(() => document.getElementById('navBoard').click());
    await acme(page);
    await page.click('#addBtn');
    ok(await page.locator('#mAgFld').isHidden(), 'no tick box');
    await page.fill('#mTitleIn', 'Agent adds this');
    await page.click('#mSave');
    const sb = () => readJ(path.join(app.dataDir, sharedBoard)).items.find(i => i.title === 'Agent adds this');
    for (let n = 0; n < 50 && !sb(); n++) await new Promise(r => setTimeout(r, 100));
    ok(sb() && sb().ag === 'me', 'forced to be an Agent item');
    ok((await titles(page)).includes('Agent adds this'), 'and still on screen');
    await shot(page, 'agent', 1300, 'light');
    done();
  });

  test('screenshots', async ({ browser, app }) => {
    test.skip(!process.env.AG_SHOTS, 'AG_SHOTS not set');
    setup(app, { me: 'agent', sam: 'se' });
    const { ok } = checks({ annotations: [], title: 'shots' });
    for (const scheme of ['light', 'dark']) {
      for (const width of [1300, 390]) {
        const page = await open(browser, ok, app, width, scheme);
        await acme(page);
        await shot(page, 'agent', width, scheme);
        await page.context().close();
      }
    }
  });
});

test.describe('rename project', () => {
  test('Settings: a Name field above Colour renames everywhere and keeps me on the project', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    const own = () => readJ(path.join(app.dataDir, 'board.json'));
    const page = await open(browser, ok, app);
    await page.click('[data-nav="project"][data-v="Plan"]');
    await page.click('[data-settings]');
    await page.waitForSelector('#psBg.open');
    ok(await page.evaluate(() => document.querySelector('#psBody h3').textContent === 'Name' && !!document.getElementById('psNameIn')), 'Name is the first section');
    ok(await page.inputValue('#psNameIn') === 'Plan', 'it holds the current name');
    await page.context().setOffline(true);
    await page.waitForFunction(() => document.getElementById('psNameIn').disabled && document.getElementById('psNameSave').disabled && !document.getElementById('psNameOff').hidden);
    ok(true, 'offline: the Name field and Rename are locked, with a note');
    await page.context().setOffline(false);
    await page.waitForFunction(() => !document.getElementById('psNameIn').disabled && document.getElementById('psNameOff').hidden);
    ok(true, 'back online: unlocked');
    await page.fill('#psNameIn', 'in-house');
    await page.click('#psNameSave');
    ok(/already exists/.test(await page.textContent('#psNameErr')), 'a name that exists is refused: ' + await page.textContent('#psNameErr'));
    await page.fill('#psNameIn', '  ');
    await page.click('#psNameSave');
    ok(/Type a project name/.test(await page.textContent('#psNameErr')), 'empty is refused');
    await page.fill('#psNameIn', 'Plan B');
    await page.press('#psNameIn', 'Enter');
    await page.waitForFunction(() => document.getElementById('psTitle').textContent === 'Project settings: Plan B');
    const b = own();
    ok(b.projects.includes('Plan B') && !b.projects.includes('Plan') && b.items[0].project === 'Plan B', 'saved: the project and its items');
    ok(await page.textContent('#boardTitle') === 'Plan B', 'the open view is the renamed project');
    ok(await page.locator('#navProjects [data-v="Plan B"][aria-current="page"]').count() === 1 && await page.locator('#navProjects [data-v="Plan"]').count() === 0, 'sidebar follows');
    ok(await page.locator('.card .ct', { hasText: 'Plan task' }).count() === 1, 'its items are still shown');
    done();
  });

  test('a shared project: SE renames it on the shared board, the repo stays; an Agent has no Name field', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    setup(app, SE_PEOPLE);
    const page = await open(browser, ok, app);
    await acme(page);
    await page.click('[data-settings]');
    await page.fill('#psNameIn', 'Acme 2');
    await page.click('#psNameSave');
    await page.waitForFunction(() => document.getElementById('boardTitle').textContent === 'Acme 2');
    ok(JSON.stringify(readJ(path.join(app.dataDir, sharedBoard)).projects) === '["Acme 2"]', 'saved on the shared board');
    ok(readJ(path.join(app.dataDir, 'board.json')).shared[0].repo === 'sam/triage-shared-acme', 'same repo');
    ok(await page.locator('#navProjects [data-v="Acme 2"] .sbadge').count() === 1, 'still shared in the sidebar');
    ok(await page.locator('.card').count() === 3, 'items still there (Mine)');
    done();
  });
});

test.describe('rename project: Agent', () => {
  test.use({ serverEnv: { ADMIN_USERS: '' } });
  test('an Agent can rename a private project but not a shared one', async ({ browser, app }, testInfo) => {
    const { ok, done } = checks(testInfo);
    setup(app, { me: 'agent', sam: 'se' });
    const page = await open(browser, ok, app);
    await acme(page);
    await page.click('[data-settings]');
    ok(await page.locator('#psNameIn').count() === 0, 'no Name field on a shared project');
    await page.click('#psDone');
    await page.click('[data-nav="project"][data-v="Plan"]');
    await page.click('[data-settings]');
    ok(await page.locator('#psNameIn').count() === 1, 'Name field on a private one');
    done();
  });
});
