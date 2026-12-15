// Reorder the Projects list in the side menu: drag handles, saved on my own board, followed by the Timesheet.
const fs = require('fs');
const path = require('path');
const { test, checks } = require('./helpers');

const today = new Date().toISOString().slice(0, 10);
const it = (id, project, n) => ({ id, title: 'Task ' + project, project, group: '', prio: 'medium', status: 'open', note: '', time: [{ id: 't-po-000' + n, day: today, mins: 30 }] });
test.use({ seed: { projects: ['Alpha', 'Beta', 'Gamma'], projectColors: {}, items: [it('i-po1', 'Alpha', 1), it('i-po2', 'Beta', 2), it('i-po3', 'Gamma', 3)] } });

test('reorder projects in the side menu', async ({ browser, app }, testInfo) => {
  const { ok, done } = checks(testInfo);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 800 }, timezoneId: 'UTC' });
  const page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'page error: ' + e.message));
  const names = () => page.locator('#navProjects .nav-name').allTextContents().then(a => a.map(s => s.replace(/ ·.*/, '').trim()));
  const grip = p => page.locator('#navProjects .nav-grip[data-v="' + p + '"]');
  const drag = async (p, dy, steps = 8) => { // mouse down on the handle, move in steps, return to let the caller release
    const b = await grip(p).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= steps; i++) await page.mouse.move(x, y + dy * i / steps);
  };
  await page.goto(app.baseURL);
  await page.waitForSelector('#navProjects [data-v="Alpha"]');
  ok(JSON.stringify(await names()) === '["In-house","Alpha","Beta","Gamma"]', 'starts in the board order: ' + await names());

  await page.click('#navProjHead'); // folded: entering reorder mode opens it
  await page.click('#navReorder');
  ok(await page.getAttribute('#navProjHead', 'aria-expanded') === 'true' && await page.locator('#navReorder').textContent() === 'Done', 'reorder mode unfolds Projects and the button says Done');
  ok(await page.locator('#navProjects .nav-grip').count() === 3 && await page.locator('#navProjects .nav-re').first().locator('.nav-grip').count() === 0, 'every project but In-house has a handle');
  await page.locator('#navProjects .nav-name', { hasText: 'Beta' }).click();
  ok(await page.locator('#navProjects [aria-current="page"]').count() === 0, 'clicking a name does nothing in reorder mode');

  await drag('Alpha', 40); await page.keyboard.press('Escape'); await page.mouse.up();
  ok(JSON.stringify(await names()) === '["In-house","Alpha","Beta","Gamma"]' && await page.locator('#navReorder').textContent() === 'Done', 'Escape mid-drag cancels it and stays in reorder mode');
  await drag('Alpha', -200); await page.mouse.up(); await wait(300);
  ok(JSON.stringify(await names()) === '["In-house","Alpha","Beta","Gamma"]', 'dragging up past In-house changes nothing: ' + await names());

  const h = (await grip('Beta').boundingBox()).y - (await grip('Alpha').boundingBox()).y;
  await drag('Alpha', h * 2); await page.mouse.up(); await wait(300);
  ok(JSON.stringify(await names()) === '["In-house","Beta","Gamma","Alpha"]', 'dragged Alpha to the bottom: ' + await names());

  await grip('Alpha').focus();
  await page.keyboard.press('ArrowUp'); await wait(300);
  ok(JSON.stringify(await names()) === '["In-house","Beta","Alpha","Gamma"]', 'ArrowUp moved Alpha up: ' + await names());
  ok(await page.evaluate(() => document.activeElement.className + '/' + document.activeElement.dataset.v) === 'nav-grip/Alpha', 'focus stays on the same handle');
  ok(await page.locator('#navLive').textContent() === 'Alpha moved to position 2 of 3', 'announced: ' + await page.locator('#navLive').textContent());
  await grip('Gamma').focus(); await page.keyboard.press('ArrowUp'); await wait(300);
  await grip('Beta').focus(); await page.keyboard.press('ArrowDown'); await wait(300);
  ok(JSON.stringify(await names()) === '["In-house","Gamma","Beta","Alpha"]', 'more keyboard moves: ' + await names());

  await page.keyboard.press('Escape');
  ok(await page.locator('#navReorder').textContent() !== 'Done' && await page.locator('#navProjects .nav-grip').count() === 0, 'Escape leaves reorder mode');
  await wait(500);
  const disk = JSON.parse(fs.readFileSync(path.join(app.dataDir, 'board.json'), 'utf8'));
  ok(JSON.stringify(disk.projectOrder) === '["Gamma","Beta","Alpha"]', 'saved in board.json: ' + JSON.stringify(disk.projectOrder));
  ok(JSON.stringify(disk.projects) === '["In-house","Alpha","Beta","Gamma"]', 'board.projects itself is untouched');

  await page.reload();
  await page.waitForSelector('#navProjects [data-v="Alpha"]');
  ok(JSON.stringify(await names()) === '["In-house","Gamma","Beta","Alpha"]', 'the order sticks after a reload');
  await page.click('#navTimesheet');
  await page.waitForSelector('.ts-proj .ts-pname');
  ok(JSON.stringify(await page.locator('.ts-proj .ts-pname').allTextContents()) === '["Gamma","Beta","Alpha"]', 'the Timesheet follows the order: ' + await page.locator('.ts-proj .ts-pname').allTextContents());
  done();
  await ctx.close();
});
