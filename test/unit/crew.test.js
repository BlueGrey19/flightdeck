// public/mascot.js: the crew's mood rules and sprite markup (no browser needed).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Crew = require('../../public/mascot.js');

const it = (...statuses) => statuses.map(status => ({ status }));

test('boardMood: empty board is idle', () => {
  assert.equal(Crew.boardMood([]), 'idle');
});

test('boardMood: everything done cheers', () => {
  assert.equal(Crew.boardMood(it('done')), 'cheer');
  assert.equal(Crew.boardMood(it('done', 'done', 'done')), 'cheer');
});

test('boardMood: any Blocked item worries Blip', () => {
  assert.equal(Crew.boardMood(it('open', 'blocked')), 'worried');
  assert.equal(Crew.boardMood(it('done', 'done', 'done', 'done', 'blocked')), 'worried');
});

test('boardMood: an open Critical item on its own does not worry Blip', () => {
  const items = [{ status: 'open', prio: 'critical' }, { status: 'doing', prio: 'critical' }];
  assert.equal(Crew.boardMood(items), 'idle');
});

test('boardMood: happy only above 75% done', () => {
  assert.equal(Crew.boardMood(it('done', 'done', 'done', 'open')), 'idle'); // exactly 75%
  assert.equal(Crew.boardMood(it('done', 'done', 'done', 'done', 'open')), 'happy'); // 80%
  assert.equal(Crew.boardMood(it('done', 'open', 'open', 'open')), 'idle');
});

test('bandMood: all done cheers, Blocked worries, otherwise the default', () => {
  assert.equal(Crew.bandMood(it('done', 'done'), 'siren'), 'cheer');
  assert.equal(Crew.bandMood(it('open', 'blocked'), 'ember'), 'worried');
  assert.equal(Crew.bandMood(it('open', 'doing'), 'siren'), 'idle');
  assert.equal(Crew.bandMood(it('open'), 'mint'), 'idle');
});

test('bandMood: empty band uses the default, and Drift sleeps', () => {
  assert.equal(Crew.bandMood([], 'siren'), 'idle');
  assert.equal(Crew.bandMood([], 'drift'), 'sleep');
  assert.equal(Crew.bandMood(it('open'), 'drift'), 'sleep');
  assert.equal(Crew.bandMood(it('done'), 'drift'), 'cheer');
  assert.equal(Crew.bandMood(it('blocked'), 'drift'), 'worried');
});

test('BAND maps the four priorities to their crew members', () => {
  assert.deepEqual(Crew.BAND, { critical: 'siren', high: 'ember', medium: 'mint', low: 'drift' });
});

test('svg: marked up for every member and mood', () => {
  for (const who of ['blip', 'blipo', 'siren', 'ember', 'mint', 'drift']) {
    for (const mood of Crew.MOODS) {
      const s = Crew.svg(who, mood, 30, false);
      assert.match(s, /^<svg /);
      assert.match(s, /aria-hidden="true"/);
      assert.match(s, new RegExp('class="sp crew ' + mood + '"'));
      assert.match(s, new RegExp('data-who="' + who + '"'));
      assert.match(s, new RegExp('data-mood="' + mood + '"'));
      assert.match(s, /width="30" height="30"/);
      assert.ok(s.endsWith('</svg>'));
    }
  }
});

test('svg: still adds the still class', () => {
  assert.match(Crew.svg('blip', 'idle', 20, true), /class="sp crew idle still"/);
  assert.doesNotMatch(Crew.svg('blip', 'idle', 20, false), /still/);
});

test('enabled: defaults to on when there is no storage', () => {
  assert.equal(Crew.enabled(), true);
});

test('reactions: overlapping reactions each settle to still on a timer', async () => {
  const saved = Crew.ANIM;
  Crew.ANIM = 60;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const state = key => (Crew.slotHTML(key, 'blip', 'idle', 10).match(/data-sig="([^"]+)"/) || [])[1];
  // Each wake re-reads the slots, like Crew.refresh() does in the browser.
  const seen = {};
  Crew.onWake(() => { seen.ra = state('ra'); seen.rb = state('rb'); });
  state('ra'); state('rb');
  await wait(90); // first appearance has settled
  Crew.react('ra', 'cheer');
  assert.equal(state('ra'), 'cheer');
  await wait(30);
  Crew.react('rb', 'gasp'); // ends ~30ms after ra's reaction
  assert.equal(state('rb'), 'gasp');
  await wait(160);
  // Only the wake timer has looked since, so this proves rb's end was scheduled.
  assert.equal(seen.ra, 'idle:still');
  assert.equal(seen.rb, 'idle:still');
  Crew.ANIM = saved;
});

test('timesheetMood: Hoot', () => {
  const h = (b, l) => ({ board: { halves: b }, log: { halves: l } });
  assert.equal(Crew.timesheetMood(h(10, 10), false), 'happy');
  assert.equal(Crew.timesheetMood(h(10, 10), true), 'worried');
  assert.equal(Crew.timesheetMood(h(0, 0), true), 'worried');
  assert.equal(Crew.timesheetMood(h(1, 10), false), 'fainted');
  assert.equal(Crew.timesheetMood(h(10, 1), false), 'fainted');
  assert.equal(Crew.timesheetMood(h(3, 3), false), 'hurt'); // hurt beats thirsty
  assert.equal(Crew.timesheetMood(h(3, 5), false), 'thirsty');
  assert.equal(Crew.timesheetMood(h(5, 5), false), 'worried'); // both at half
  assert.equal(Crew.timesheetMood(h(5, 6), false), 'idle');
  assert.equal(Crew.timesheetMood(h(7, 9), false), 'idle');
  assert.equal(Crew.timesheetMood(h(8, 8), false), 'happy');
});

test('svg: Hoot draws every mood and has no mouth pixels', () => {
  for (const mood of Crew.MOODS) {
    const s = Crew.svg('hoot', mood, 30, false);
    assert.match(s, /data-who="hoot"/);
    assert.doesNotMatch(s, /NaN|undefined/);
  }
  // The beak row stays as drawn: nothing dark painted over it in idle.
  const idle = Crew.svg('hoot', 'idle', 30, false);
  assert.doesNotMatch(idle, /x="5" y="null"/);
});

test('walkPlan: fainted Hoot does not walk', () => {
  assert.equal(Crew.walkPlan('fainted', 50, 200, 48), null);
});

test('walkPlan: target stays in bounds and at least 20px away', () => {
  for (const mood of ['idle', 'happy', 'thirsty', 'hurt', 'worried']) {
    for (const x of [0, 40, 76, 100, 152]) {
      for (let i = 0; i <= 20; i++) {
        const p = Crew.walkPlan(mood, x, 200, 48, () => i / 20);
        assert.ok(p.to >= 0 && p.to <= 152, mood + ' ' + x + ' -> ' + p.to);
        assert.ok(Math.abs(p.to - x) >= 20, mood + ' ' + x + ' -> ' + p.to);
      }
    }
  }
});

test('walkPlan: speed per mood, rest, hop and the gap to the next walk', () => {
  const at = (mood, v) => Crew.walkPlan(mood, 0, 200, 48, () => v);
  // rand 0.5 on idle: to = 76 -> 76px
  assert.equal(at('idle', 0.5).ms, Math.round(76 / 30 * 1000));
  assert.equal(at('thirsty', 0.5).ms, Math.round(76 / 18 * 1000));
  assert.equal(at('hurt', 0.5).ms, Math.round(76 / 15 * 1000));
  assert.equal(at('hurt', 0.5).rest, 800);
  assert.equal(at('idle', 0.5).rest, 0);
  const w = at('worried', 0.5);
  assert.ok(w.to >= 106 && w.ms === Math.round(w.to / 60 * 1000));
  assert.ok(w.next >= 3000 && w.next <= 5000);
  for (const mood of ['idle', 'happy', 'thirsty', 'hurt']) assert.ok(at(mood, 0.5).next >= 20000 && at(mood, 0.5).next <= 40000);
  assert.equal(at('happy', 0.2).hop, true);
  assert.equal(at('happy', 0.9).hop, false);
  assert.equal(at('idle', 0.2).hop, false);
});

test('svg: hurt Hoot has the cracked heart and no plaster; fainted has the empty heart and no stars', () => {
  const hurt = Crew.svg('hoot', 'hurt', 30, false);
  assert.match(hurt, /class="hbob"/);
  assert.match(hurt, /#1a0f2e/);
  assert.doesNotMatch(hurt, /#fde7d0/);
  const out = Crew.svg('hoot', 'fainted', 30, false);
  assert.match(out, /class="beat"/);
  assert.match(out, /#f43f5e/);
  assert.doesNotMatch(out, /#fde047/);
});

test('patchHTML: nothing with the crew off, scenery and Hoot with it on', () => {
  assert.match(Crew.patchHTML('idle'), /class="patch-scene"[\s\S]*hoot-walker[\s\S]*data-who="hoot"/);
  global.localStorage = { getItem: () => 'off' };
  try { assert.equal(Crew.patchHTML('idle'), ''); } finally { delete global.localStorage; }
});

test('patchWide and layout: the breakpoint, clamping and where the stops are', () => {
  assert.equal(Crew.patchWide(899), false);
  assert.equal(Crew.patchWide(900), true);
  assert.equal(Crew.layout(100).w, 200);
  assert.equal(Crew.layout(900).w, 640);
  assert.equal(Crew.layout(319).wide, false);
  assert.equal(Crew.layout(320).wide, true);
  const L = Crew.layout(640);
  assert.ok(L.tx > L.bx && L.l1 < L.l2 && L.l2 < L.tx && L.bl < L.bx && L.l1 <= 640 - 48);
});

test('weather: per mood', () => {
  const w = ['idle', 'happy', 'worried', 'thirsty', 'hurt', 'fainted'].map(Crew.weather);
  assert.deepEqual(w, ['clear', 'clear', 'dull', 'dull', 'over', 'storm']);
});

test('walkPlan: stops send him to the bench or tree, unless the mood rules it out', () => {
  const tree = { kind: 'tree', to: 500 }, bench = { kind: 'bench', to: 180 };
  const at = (mood, s) => Crew.walkPlan(mood, 0, 640, 48, () => 0.5, s);
  assert.deepEqual([at('idle', tree).to, at('idle', tree).stop, at('happy', tree).hop], [500, 'tree', false]);
  assert.equal(at('thirsty', bench).stop, 'bench');
  assert.equal(at('hurt', bench).stop, 'bench');
  assert.equal(at('hurt', tree).stop, null);
  assert.equal(at('worried', bench).stop, null);
  assert.equal(at('fainted', bench), null);
  assert.equal(at('idle').stop, null);
});

test('patchHTML: wide scene has the tree, hollow face and bench; narrow keeps today scene; storm rains', () => {
  const wide = Crew.patchHTML('idle', 640), narrow = Crew.patchHTML('idle', 200);
  assert.match(wide, /class="peek"/);
  assert.match(wide, /class="nt ff"/);
  assert.doesNotMatch(narrow, /class="peek"|class="nt ff"|class="dy bf"/);
  assert.match(narrow, /data-wx="clear"/);
  assert.doesNotMatch(wide, /class="rain"/);
  const storm = Crew.patchHTML('fainted', 200);
  assert.match(storm, /data-wx="storm"[\s\S]*class="rain"/);
  assert.match(storm, /class="nt lt"/);
  assert.doesNotMatch(Crew.patchHTML('worried', 640), /class="nt ff"/);
  assert.match(Crew.patchHTML('hurt', 640), /data-wx="over"/);
});

test('pilotSvg: classic orange scarf by default, the given colour and a darker tail otherwise', () => {
  const classic = Crew.pilotSvg(null, 42);
  assert.match(classic, /fill:#fb923c/); assert.match(classic, /fill:#ea580c/);
  assert.match(classic, /data-who="pilot"/); assert.match(classic, /width="42" height="42"/); assert.match(classic, /aria-hidden="true"/);
  const blue = Crew.pilotSvg('var(--pc-blue)', 36, true);
  assert.match(blue, /fill:var\(--pc-blue\)/); assert.match(blue, /fill:color-mix\(in srgb,var\(--pc-blue\) 75%,#000\)/);
  assert.doesNotMatch(blue, /#fb923c/); assert.match(blue, /class="sp crew idle still"/);
});

test('zipSvg: body and darker fin take the colour; box is 16x14', () => {
  const z = Crew.zipSvg('var(--pc-rose)', 32);
  assert.match(z, /fill:var\(--pc-rose\)/); assert.match(z, /color-mix/);
  assert.match(z, /data-who="zip"/); assert.match(z, /width="32" height="28" viewBox="0 0 16 14"/);
  assert.match(Crew.zipSvg(null, 32), /fill:var\(--purple\)/);
});

test('svg and slotHTML route pilot and zip with a colour', () => {
  assert.equal(Crew.svg('zip', 'idle', 32, false, 'red'), Crew.zipSvg('red', 32, false));
  assert.match(Crew.slotHTML('t-zip', 'zip', 'idle', 32, false, 'red'), /data-who="zip"[^>]*>.*fill:red/);
});
