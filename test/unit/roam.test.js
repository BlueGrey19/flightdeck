// public/roam.js: the roaming character's planning helpers (no browser needed).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Roam = require('../../public/roam.js');

test('arc: starts and ends on the two spots, rises in between, higher for longer hops', () => {
  const a = { x: 0, y: 300 }, b = { x: 200, y: 300 };
  assert.deepEqual(Roam.arc(a, b, 0), a);
  assert.deepEqual(Roam.arc(a, b, 1), b);
  const mid = Roam.arc(a, b, 0.5);
  assert.equal(mid.x, 100);
  assert.ok(mid.y < 300, 'above the line at the middle');
  const far = Roam.arc(a, { x: 600, y: 300 }, 0.5);
  assert.ok(300 - far.y > 300 - mid.y, 'a longer hop goes higher');
  assert.ok(300 - Roam.arc(a, { x: 5000, y: 300 }, 0.5).y <= 140, 'never more than 140px up');
});

test('hopMs: longer hops take longer, within limits', () => {
  const a = { x: 0, y: 0 };
  assert.ok(Roam.hopMs(a, { x: 10, y: 0 }) >= 380);
  assert.ok(Roam.hopMs(a, { x: 400, y: 0 }) > Roam.hopMs(a, { x: 100, y: 0 }));
  assert.equal(Roam.hopMs(a, { x: 5000, y: 0 }), 1100);
});

test('pickSpot: never where it stands; none to go to is null', () => {
  const from = { x: 100, y: 100 };
  assert.equal(Roam.pickSpot([], from), null);
  assert.equal(Roam.pickSpot([{ x: 110, y: 100 }], from), null, 'within 40px is where it already is');
  const s = { x: 400, y: 100 };
  assert.equal(Roam.pickSpot([{ x: 120, y: 100 }, s], from, () => 0.5), s);
});

test('pickSpot: nearer spots are likelier', () => {
  const from = { x: 0, y: 0 }, near = { x: 100, y: 0 }, far = { x: 2000, y: 0 };
  let n = 0;
  for (let i = 0; i < 200; i++) if (Roam.pickSpot([far, near], from, () => i / 200) === near) n++;
  assert.ok(n > 120, 'near picked ' + n + ' times out of 200');
});

test('seekSpots: a step to the pointer’s side, on the ledge nearest below it', () => {
  const ledges = [
    { x0: 16, x1: 1000, y: 100 }, // well above the pointer
    { x0: 16, x1: 1000, y: 460 }, // just below it
    { x0: 16, x1: 1000, y: 880 } // the bottom of the window
  ];
  const c = Roam.seekSpots(ledges, { x: 500, y: 420 }, -1);
  assert.equal(c[0].i, 1);
  assert.equal(c[0].x, 500 - Roam.SIZE, 'stands to the left, not on the pointer');
  assert.equal(c[0].y, 460);
  assert.equal(Roam.seekSpots(ledges, { x: 500, y: 420 }, 1)[0].x, 500 + Roam.SIZE, 'or to the right');
});

test('seekSpots: stays on the ledge when the pointer is past its end', () => {
  const c = Roam.seekSpots([{ x0: 200, x1: 400, y: 300 }], { x: 900, y: 280 }, 1);
  assert.equal(c[0].x, 400);
});

test('seekSpots: a ledge below the pointer beats one the same distance above it', () => {
  const c = Roam.seekSpots([{ x0: 0, x1: 1000, y: 400 - 40 + 16 }, { x0: 0, x1: 1000, y: 400 + 40 + 16 }], { x: 500, y: 400 }, 1);
  assert.equal(c[0].i, 1);
});

test('the module loads in Node without a page and does nothing until set', () => {
  assert.equal(Roam.on(), false);
  assert.equal(typeof Roam.set, 'function');
});
