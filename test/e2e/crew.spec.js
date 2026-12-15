const { test, checks } = require('./helpers');

const item = (id, title, prio, status) => ({ id, title, prio, status: status || 'open', project: '', group: '', note: '', createdAt: '2026-01-01T00:00:00.000Z' });
test.use({
  seed: {
    projects: [], projectColors: {},
    items: [
      item('i-crew-c1', 'Crit one', 'critical'), item('i-crew-h1', 'High one', 'high'), item('i-crew-h2', 'High two', 'high'),
      item('i-crew-m1', 'Med one', 'medium'), item('i-crew-l1', 'Low one', 'low')
    ]
  }
});

test('crew', async ({ browser, app }, testInfo) => {
  const { ok, done } = checks(testInfo);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // Shorten the animation time as soon as mascot.js defines Crew.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Crew', {
      configurable: true, get() { return undefined; },
      set(v) { v.ANIM = 4000; Object.defineProperty(window, 'Crew', { value: v, writable: true, configurable: true }); }
    });
  });
  const st = () => page.waitForFunction(() => document.querySelector('#side [data-sync]').dataset.state === 'ok', null, { timeout: 15000 });
  const sp = slot => page.locator('[data-crew-slot="' + slot + '"] svg.sp');
  const mood = slot => sp(slot).getAttribute('data-mood');
  const isStill = async slot => (await sp(slot).getAttribute('class')).split(' ').includes('still');
  const stillNow = slot => page.waitForFunction(s => { const e = document.querySelector('[data-crew-slot="' + s + '"] svg.sp'); return e && e.classList.contains('still'); }, slot, { timeout: 10000 });
  const settleAll = async () => { for (const s of ['pilot', 'critical', 'high', 'medium', 'low']) await stillNow(s); };

  await page.goto(app.baseURL);
  await page.waitForSelector('#board .card');

  // 1. Blip and the four band members are there, and the first appearance animates once
  ok(await sp('pilot').count() === 1 && await sp('zip').count() === 0, 'pilot Hoot alone in the All items header');
  ok(await page.locator('#board .band-head svg.sp').count() === 4, 'four band sprites');
  ok(await page.locator('#board .band-head svg.sp').evaluateAll(els => els.map(e => e.dataset.who).join()) === 'siren,ember,mint,drift', 'band members in order');
  ok(await mood('low') === 'sleep', 'Drift asleep');
  await settleAll();
  ok(await isStill('pilot'), 'everything holds still after the animation time');

  // 2. Done: the band member cheers, then settle
  await page.locator('.card[data-id="i-crew-h1"] [data-act="done"]').click();
  ok(await mood('high') === 'cheer' && !(await isStill('high')), 'Ember cheers, animating');
  await st();
  await stillNow('high');
  ok(await mood('high') === 'idle', 'Ember settles to idle, still');

  // 3. Blocked: the band member gasps, then settles to worried
  await page.locator('.card[data-id="i-crew-m1"] [data-act="status"]').click();
  await page.click('#pop [data-s="blocked"]');
  ok(await mood('medium') === 'gasp' && !(await isStill('medium')), 'Mint gasps');
  await stillNow('medium');
  ok(await mood('medium') === 'worried', 'Mint settles to worried (its band has a Blocked item)');

  // 4. Undo is not a reaction: no gasp or cheer
  // Undo straight after a change, while its message (and Ctrl+Z) is still live:
  // Doing -> undo -> back to Blocked must not make Mint gasp.
  await settleAll();
  await page.locator('.card[data-id="i-crew-m1"] [data-act="status"]').click();
  await page.click('#pop [data-s="doing"]');
  await page.keyboard.press('Control+z');
  await st(); await wait(200);
  ok(await page.evaluate(() => document.querySelector('.card[data-id="i-crew-m1"]').className.includes('s-blocked')), 'undo put the item back to Blocked');
  ok(await mood('medium') === 'worried', 'undo: Mint follows the board rule (worried), no gasp');
  // Back to Open (a plain change, not a reaction), so the steps below start from a calm board.
  await page.locator('.card[data-id="i-crew-m1"] [data-act="status"]').click();
  await page.click('#pop [data-s="open"]');
  await st();
  await settleAll();

  // 4b. One priority on screen: its crew member leads the header, none in the band
  await page.click('.nav-item[data-nav="prio"][data-v="critical"]');
  await wait(150);
  ok(await page.locator('#boardBlip svg.sp').getAttribute('data-who') === 'siren', 'Critical view: Siren in the header');
  ok(await page.locator('#board .band-head svg.sp').count() === 0, 'Critical view: no sprite in the band head');
  await page.click('.nav-item[data-nav="prio"][data-v="low"]');
  await wait(150);
  ok(await page.locator('#boardBlip svg.sp').getAttribute('data-who') === 'drift', 'Low view: Drift in the header');
  await page.click('#navBoard'); await wait(150);
  ok(await page.locator('#boardBlip svg.sp').getAttribute('data-who') === 'pilot' && await page.locator('#board .band-head svg.sp').count() === 4, 'all priorities: pilot Hoot back, four band members');
  await settleAll();

  // 5. Add item
  await page.click('#addBtn'); await wait(150);
  await page.fill('#mTitleIn', 'Brand new');
  await page.click('#mSave'); await st();

  // 6. Snippets: orange Blip, copy cheers
  await page.evaluate(() => fetch('/api/snippets', { method: 'POST', headers: { 'X-Triage': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Snip', language: 'deluge', code: 'x = 1;' }) }));
  await page.reload(); await page.waitForSelector('#board .card');
  await page.click('#navSnips'); await page.waitForSelector('#snips .sitem');
  ok(await mood('blipo') === 'idle', 'orange Blip idle on the snippets page');
  ok(await sp('blipo').getAttribute('data-who') === 'blipo', 'it is the orange one');
  await stillNow('blipo');
  await page.click('[data-act="copy"]');
  await page.waitForFunction(() => { const e = document.querySelector('[data-crew-slot="blipo"] svg.sp'); return e && e.dataset.mood === 'cheer'; });
  ok(!(await isStill('blipo')), 'copy: orange Blip cheers, animating');
  await stillNow('blipo');
  ok(await mood('blipo') === 'idle', 'then idle again');
  await page.fill('#snipSearch', 'zzzznothing');
  await page.waitForSelector('#snips .bubble');
  ok(await mood('blipo') === 'worried' && /Nothing matches that search/.test(await page.locator('#snips .bubble').textContent()), 'no match: worried, text kept');
  await page.fill('#snipSearch', '');

  // 7. Show crew off: nothing drawn anywhere, remembered over a reload
  await page.click('#navBoard');
  ok(await page.locator('.side-foot #crewSw').count() === 0, 'the switch is no longer in the side menu footer');
  await page.click('#who');
  ok(await page.locator('#acPrefs #crewSw').getAttribute('aria-pressed') === 'true', 'switch starts on, in the profile Preferences');
  ok(await page.locator('.side-foot #themeSw').count() === 0 && await page.locator('#acPrefs #themeSw').isVisible(), 'the theme switch lives in the profile Preferences');
  await page.click('#themeSw [data-theme-pref="light"]');
  ok(await page.evaluate(() => document.documentElement.dataset.theme + localStorage.getItem('tb-theme')) === 'lightlight', 'Light from Preferences applies and is remembered');
  await page.click('#themeSw [data-theme-pref="dark"]');
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark' && await page.locator('#themeSw [data-theme-pref="dark"]').getAttribute('aria-pressed') === 'true', 'Dark from Preferences applies');
  ok(await page.locator('#acRepo').count() === 0, 'the data repo name is not shown in the profile');
  await page.click('#acX');
  ok(!(await page.locator('#acctBg').evaluate(e => e.classList.contains('open'))), 'the × at the top closes the profile');
  await page.click('#who');
  await page.click('#crewSw');
  await page.click('#acX');
  ok(await page.locator('.sp').count() === 0 && await page.locator('#crewSw').getAttribute('aria-pressed') === 'false', 'off: no sprites');
  await page.reload(); await page.waitForSelector('#board .card');
  await page.click('#who');
  ok(await page.locator('.sp').count() === 0 && await page.locator('#crewSw').getAttribute('aria-pressed') === 'false', 'off survives a reload');
  await page.click('#acX');
  await page.click('#navSnips'); await page.waitForSelector('#snips .sitem');
  ok(await page.locator('.sp').count() === 0, 'no sprites on the snippets page either');
  await page.click('#navBoard');
  await page.click('#who');
  await page.click('#crewSw');
  await page.click('#acX');
  ok(await page.locator('#board .band-head svg.sp').count() === 4, 'on again: sprites are back');

  ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  await ctx.close();
  done();
});
