// public/timeutil.js: duration parsing and formatting, rounding, weeks. Pure functions.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const TU = require('../../public/timeutil');

test('parseDuration: the accepted formats', () => {
  const cases = {
    '90': 90, '5': 5, '1h30': 90, '1h 30m': 90, '1h30m': 90, '1 h 30 m': 90, '1.5h': 90, '1,5h': 90, '1:30': 90, '0:45': 45,
    '45m': 45, '45 min': 45, '45 minutes': 45, '2h': 120, '2 hours': 120, '2hr': 120, '0.25h': 15, '  1H30  ': 90,
    '24h': 1440, '1440': 1440, '23:59': 1439, '1h05': 65
  };
  for (const [input, mins] of Object.entries(cases)) assert.equal(TU.parseDuration(input), mins, JSON.stringify(input));
});

test('parseDuration: anything else is null', () => {
  for (const bad of ['', '   ', 'abc', '0', '0m', '0h', '-5', '1h75', '1:75', '25h', '1441', '1.5', 'h', '1h30x', '1h 90m', '1..5h', '12:', ':30', '1h-30', null, undefined, 90, {}]) {
    assert.equal(TU.parseDuration(bad), null, JSON.stringify(bad));
  }
});

test('fmtMins', () => {
  assert.equal(TU.fmtMins(135), '2h 15m');
  assert.equal(TU.fmtMins(45), '45m');
  assert.equal(TU.fmtMins(120), '2h');
  assert.equal(TU.fmtMins(60), '1h');
  assert.equal(TU.fmtMins(1), '1m');
  assert.equal(TU.fmtMins(0), '0m');
  assert.equal(TU.fmtMins(1440), '24h');
  assert.equal(TU.fmtMins(1600), '26h 40m');
});

test('roundUp15', () => {
  assert.deepEqual([1, 14, 15, 16, 29, 30, 31, 45, 46, 60, 61, 1440].map(TU.roundUp15), [15, 15, 15, 30, 30, 30, 45, 45, 60, 60, 75, 1440]);
});

test('roundQ: up to a quarter hour, but 1-2 minutes past a quarter fall back', () => {
  assert.deepEqual([0, -5, 1, 14, 15, 16, 17, 31, 32, 33, 35, 46, 47, 62, 63].map(TU.roundQ), [0, 0, 15, 15, 15, 15, 15, 30, 30, 45, 45, 45, 45, 60, 75]);
});

test('itemRounded: rounds per day and category, then adds the days', () => {
  assert.equal(TU.itemRounded(undefined), 0);
  assert.equal(TU.itemRounded([{ day: '2026-01-05', mins: 20 }, { day: '2026-01-05', mins: 10 }, { day: '2026-01-06', mins: 16 }]), 45); // 30 + 15
  assert.equal(TU.itemRounded([{ day: '2026-01-05', mins: 20, cat: 'Build' }, { day: '2026-01-05', mins: 10, cat: 'Research' }]), 45); // 30 + 15
});

test('dayRound: exact minutes are added per category, then each sum is rounded once', () => {
  assert.equal(TU.dayRound([]), 0);
  assert.equal(TU.dayRound([{ mins: 20, cat: 'Build' }, { mins: 20, cat: 'Build' }]), 45);
  assert.equal(TU.dayRound([{ mins: 20, cat: 'Build' }, { mins: 20, cat: 'Testing & Troubleshooting' }]), 60);
  assert.equal(TU.dayRound([{ mins: 20 }, { mins: 20, cat: 'Other' }, { mins: 5, cat: 'Nonsense' }]), 45);
});

test('localDay and weekStart (Monday to Sunday, local time)', () => {
  // 2026-11-23 is a Monday
  assert.equal(TU.localDay(new Date(2026, 10, 24, 23, 59)), '2026-11-24');
  assert.equal(TU.localDay(new Date(2026, 0, 5, 0, 0)), '2026-01-05');
  assert.equal(TU.weekStart(new Date(2026, 10, 23, 0, 0)), '2026-11-23');   // Monday itself
  assert.equal(TU.weekStart(new Date(2026, 10, 25, 12, 0)), '2026-11-23');  // Wednesday
  assert.equal(TU.weekStart(new Date(2026, 10, 29, 23, 59)), '2026-11-23'); // Sunday night is still that week
  assert.equal(TU.weekStart(new Date(2026, 10, 30, 0, 0)), '2026-11-30');   // Monday morning starts the next
  // month boundary: Wed 1 Apr 2026 belongs to the week of Mon 30 Mar
  assert.equal(TU.weekStart(new Date(2026, 3, 1)), '2026-03-30');
  // year boundary: Fri 1 Jan 2027 belongs to the week of Mon 28 Dec 2026
  assert.equal(TU.weekStart(new Date(2027, 0, 1)), '2026-12-28');
  assert.equal(TU.weekStart(new Date(2024, 2, 3)), '2024-02-26');           // leap year: Sun 3 Mar 2024
  assert.equal(TU.weekStart('2026-11-29'), '2026-11-23');                   // a day string works too
});

test('addDays crosses months and years', () => {
  assert.equal(TU.addDays('2026-11-23', 6), '2026-11-29');
  assert.equal(TU.addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(TU.addDays('2026-12-28', 7), '2027-01-04');
  assert.equal(TU.addDays('2026-03-02', -7), '2026-02-23');
});

test('dayLabel and fmtClock', () => {
  assert.equal(TU.dayLabel('2026-11-24'), 'Tue 24 Nov');
  assert.equal(TU.dayLabel('2026-01-01'), 'Thu 1 Jan');
  assert.equal(TU.dowShort('2026-11-29'), 'Sun');
  assert.equal(TU.fmtClock(0), '0:00');
  assert.equal(TU.fmtClock(42), '0:42');
  assert.equal(TU.fmtClock(754), '12:34');
  assert.equal(TU.fmtClock(3725), '1:02:05');
});

/* ---------- weekHealth: Hoot's bars ---------- */
// 2026-12-07 is a Monday.
const D = n => TU.addDays('2026-12-07', n); // 0 Mon ... 6 Sun
const H = (today, b, l) => TU.weekHealth(today, b || {}, l || {});

test('weekHealth: Monday has no target, so both bars are full', () => {
  const h = H(D(0));
  assert.deepEqual([h.target, h.board.halves, h.log.halves], [0, 10, 10]);
});

test('weekHealth: today counts but is never a target', () => {
  const h = H(D(1), { [D(0)]: 360, [D(1)]: 600 }, { [D(0)]: 360 });
  assert.equal(h.target, 360);
  assert.equal(h.board.num, 720); // Mon 6h + Tue capped at 6h
  assert.equal(h.board.halves, 10);
  assert.equal(h.log.halves, 10);
});

test('weekHealth: each day is capped at 6h, so a big Friday cannot fill Tuesday', () => {
  const h = H(D(4), { [D(0)]: 360, [D(1)]: 0, [D(2)]: 360, [D(3)]: 360, [D(4)]: 1000 }, { [D(0)]: 360, [D(1)]: 360, [D(2)]: 360, [D(3)]: 360 });
  assert.equal(h.target, 4 * 360);
  assert.equal(h.board.num, 360 * 4); // Mon, Wed, Thu and Fri(capped)
  assert.equal(h.board.halves, 7); // Tuesday missed costs 1¼ icons; Friday's extra can't refill it
  const g = H(D(3), { [D(0)]: 360, [D(2)]: 1000 });  // Tue empty, Wed huge
  assert.equal(g.board.num, 720);
  assert.equal(g.board.halves, 7);
});

test('weekHealth: shortfall drains the bars, any shortfall shows', () => {
  const h = H(D(1), { [D(0)]: 359 }, { [D(0)]: 180 });
  assert.equal(h.board.halves, 9);
  assert.equal(h.log.halves, 8); // 3h short = 1¼ halves, rounded up
  assert.equal(H(D(1), { [D(0)]: 35 }).board.halves, 7);
  assert.equal(H(D(1)).log.halves, 7, 'Tuesday with nothing logged Monday: 1½ icons gone, not all');
});

test('weekHealth: only a whole week with nothing logged empties the bars', () => {
  assert.equal(H(D(4)).log.halves, 0, 'Friday: Mon–Thu missed, empty');
  assert.equal(H(D(3)).log.halves, 2, 'Thursday: Mon–Wed missed, 1 icon left');
  assert.equal(H(D(5)).log.halves, 0, 'weekend: all five days missed');
});

test('weekHealth: weekend time is ignored: not counted, not a target', () => {
  const full = { [D(0)]: 360, [D(1)]: 360, [D(2)]: 360, [D(3)]: 360, [D(4)]: 360 };
  const h = H(D(6), Object.assign({ [D(5)]: 500, [D(6)]: 500 }, full), Object.assign({ [D(5)]: 500 }, full));
  assert.equal(h.target, 5 * 360);
  assert.equal(h.board.num, 5 * 360);
  assert.equal(h.log.num, 5 * 360);
  const miss = H(D(5), { [D(5)]: 360 }, { [D(5)]: 360 }); // Saturday only
  assert.equal(miss.board.num, 0);
  assert.equal(miss.board.halves, 0);
});

/* ---------- missingLog: last week's time that isn't ticked in the company system ---------- */
const M = '2026-12-07'; // a Monday
const T = (day, mins) => ({ day, mins });
const mk = (project, ...time) => ({ project, time });

test('missingLog: unticked time is missing, per day and project, rounded once per item, day and category', () => {
  const r = TU.missingLog(M, [
    mk('Acme', T('2026-12-07', 20), T('2026-12-07', 10), T('2026-12-09', 60)), // Mon 20+10 = 30 (one item, one category), Wed 60
    mk('Northwind', T('2026-12-07', 90)), mk('', T('2026-12-09', 5))
  ], {});
  assert.deepEqual(r.days, [
    { day: '2026-12-07', projects: ['Acme', 'Northwind'], mins: 30 + 90, changed: [] },
    { day: '2026-12-09', projects: ['(no project)', 'Acme'], mins: 15 + 60, changed: [] }
  ]);
  assert.equal(r.total, 120 + 75);
});

test('missingLog: a matching tick clears that project and day; a stale tick is missing again and flagged', () => {
  const items = [mk('Acme', T('2026-12-07', 60), T('2026-12-08', 60)), mk('Kestrel', T('2026-12-07', 30))];
  const r = TU.missingLog(M, items, { '2026-12-07': { Acme: 60, Kestrel: 15 }, '2026-12-08': { Acme: 60 } });
  assert.deepEqual(r.days, [{ day: '2026-12-07', projects: ['Kestrel'], mins: 30, changed: ['Kestrel'] }]);
  assert.equal(r.total, 30);
});

test('missingLog: a tick equal to the old per-entry rounded total counts as done', () => {
  const items = [mk('Acme', T('2026-12-07', 20), T('2026-12-07', 10))]; // new 30, old 30 + 15 = 45
  assert.deepEqual(TU.missingLog(M, items, { '2026-12-07': { Acme: 45 } }), { days: [], total: 0 });
  assert.deepEqual(TU.missingLog(M, items, { '2026-12-07': { Acme: 30 } }), { days: [], total: 0 });
  assert.equal(TU.missingLog(M, items, { '2026-12-07': { Acme: 60 } }).days[0].changed[0], 'Acme');
});

test('missingLog: fully ticked, or no time, is nothing', () => {
  assert.deepEqual(TU.missingLog(M, [mk('Acme', T('2026-12-10', 45))], { '2026-12-10': { Acme: 45 } }), { days: [], total: 0 });
  assert.deepEqual(TU.missingLog(M, [], {}), { days: [], total: 0 });
  assert.deepEqual(TU.missingLog(M, [{ project: 'Acme' }], null), { days: [], total: 0 });
});

test('missingLog: weekend time and other weeks are ignored; a stale tick on an empty day is not missing', () => {
  const r = TU.missingLog(M, [mk('Acme', T('2026-12-12', 60), T('2026-12-13', 60), T('2026-12-06', 60), T('2026-12-14', 60), T('2026-12-11', 30))], { '2026-12-09': { Acme: 60 } });
  assert.deepEqual(r.days, [{ day: '2026-12-11', projects: ['Acme'], mins: 30, changed: [] }]);
  assert.equal(r.total, 30);
});
