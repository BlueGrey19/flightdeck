// Days off: built-in South African public holidays, own leave/sick days, Hoot's target, the board field and PUT /api/days-off.
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'triage-off-'));
Object.assign(process.env, { TRIAGE_NO_DOTENV: '1', GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '', DATA_DIR: dataDir });
const app = require('../../server');
const { createFakeGithub } = require('../helpers/fake-github');
const { normalizeBoard } = require('../../lib/model');
const TU = require('../../public/timeutil');

test('holidays 2026: the fixed days, Good Friday and Family Day, and Women\'s Day observed on Monday', () => {
  assert.deepEqual(TU.holidays(2026), {
    '2026-01-01': "New Year's Day", '2026-03-21': 'Human Rights Day', '2026-04-03': 'Good Friday', '2026-04-06': 'Family Day',
    '2026-04-27': 'Freedom Day', '2026-05-01': "Workers' Day", '2026-06-16': 'Youth Day', '2026-08-09': "National Women's Day",
    '2026-08-10': "National Women's Day (observed)", '2026-09-24': 'Heritage Day', '2026-12-16': 'Day of Reconciliation',
    '2026-12-25': 'Christmas Day', '2026-12-26': 'Day of Goodwill'
  });
  assert.equal(TU.holidayName('2026-08-10'), "National Women's Day (observed)");
  assert.equal(TU.holidayName('2026-03-23'), ''); // Human Rights Day is on a Saturday: no substitute
  assert.equal(TU.holidayName('2026-12-17'), '');
});

test('Easter and the movable holidays', () => {
  assert.equal(TU.holidayName('2025-04-18'), 'Good Friday');
  assert.equal(TU.holidayName('2025-04-21'), 'Family Day'); // Easter 20 Apr 2025
  assert.equal(TU.holidayName('2026-04-03'), 'Good Friday'); // Easter 5 Apr
  assert.equal(TU.holidayName('2027-03-26'), 'Good Friday'); // Easter 28 Mar
  assert.equal(TU.holidayName('2027-03-29'), 'Family Day');
});

test('a holiday on a Sunday moves to Monday, or the next free day', () => {
  assert.equal(TU.holidayName('2027-03-22'), 'Human Rights Day (observed)'); // 21 Mar 2027 is a Sunday
  assert.equal(TU.holidayName('2022-12-26'), 'Day of Goodwill'); // Christmas on a Sunday
  assert.equal(TU.holidayName('2022-12-27'), 'Christmas Day (observed)');
});

test('dayOff: built-in wins, weekends are never days off', () => {
  const m = { '2026-12-16': 'leave', '2026-12-17': 'sick', '2026-12-18': 'holiday', '2026-12-19': 'leave', '2026-12-14': 'bogus' };
  assert.deepEqual(TU.dayOff('2026-12-16', m), { kind: 'public', name: 'Day of Reconciliation' });
  assert.equal(TU.dayOff('2026-12-17', m).kind, 'sick');
  assert.equal(TU.dayOff('2026-12-18', m).kind, 'holiday');
  assert.equal(TU.dayOff('2026-12-19', m), null);
  assert.equal(TU.dayOff('2026-12-26', m), null);
  assert.equal(TU.dayOff('2026-12-14', m), null);
  assert.equal(TU.dayOff('2026-12-15', undefined), null);
});

test('weekHealth: a day off has no target and no drain; time on it still counts', () => {
  // Fri 18 Dec 2026: Mon 14, Tue 15, Wed 16 (public holiday), Thu 17
  const full = { '2026-12-14': 360, '2026-12-15': 360, '2026-12-17': 360 };
  const h = TU.weekHealth('2026-12-18', full, full);
  assert.equal(h.target, 3 * 360);
  assert.equal(h.board.halves, 10);
  assert.equal(h.log.halves, 10);
  const w = TU.weekHealth('2026-12-18', { '2026-12-16': 120 }, {}, { '2026-12-14': 'leave' }); // Mon leave, Wed holiday
  assert.equal(w.target, 2 * 360);
  assert.equal(w.board.num, 120);
  assert.equal(w.board.halves, 10 - Math.ceil(720 * 10 / 1440));
  const sick = TU.weekHealth('2026-12-18', {}, {}, { '2026-12-15': 'sick' });
  assert.equal(sick.target, 2 * 360);
});

test('weekHealth: every day so far off keeps the bars full', () => {
  const off = { '2026-12-21': 'leave', '2026-12-22': 'leave', '2026-12-23': 'sick', '2026-12-24': 'holiday' };
  const h = TU.weekHealth('2026-12-25', {}, {}, off);
  assert.equal(h.target, 0);
  assert.equal(h.board.halves, 10);
  assert.equal(h.log.halves, 10);
});

test('normalizeBoard: daysOff keeps weekdays with a valid kind, sorted; gone when empty; stripped on shared boards', () => {
  const b = normalizeBoard({ items: [], daysOff: {
    '2026-12-17': 'sick', '2026-12-14': 'leave', '2026-12-19': 'leave', '2026-12-18': 'party', '2026-13-01': 'leave', soon: 'leave', '2026-12-15': 'holiday'
  } });
  assert.deepEqual(b.daysOff, { '2026-12-14': 'leave', '2026-12-15': 'holiday', '2026-12-17': 'sick' });
  assert.deepEqual(Object.keys(b.daysOff), ['2026-12-14', '2026-12-15', '2026-12-17']);
  assert.ok(!('daysOff' in normalizeBoard({ items: [], daysOff: { '2026-12-19': 'leave' } })));
  assert.ok(!('daysOff' in normalizeBoard({ items: [], daysOff: [1] })));
  assert.ok(!('daysOff' in normalizeBoard({ items: [], daysOff: { '2026-12-14': 'leave' } }, { shared: true })));
});

/* ---------- PUT /api/days-off ---------- */
let server, base, gh;
before(async () => {
  server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  await new Promise(r => server.close(r));
  fs.rmSync(dataDir, { recursive: true, force: true });
});
beforeEach(() => { gh = createFakeGithub(); gh.install(); });
afterEach(() => { gh.uninstall(); delete app.locals.storeOverride; });
async function api(method, url, body) {
  const r = await fetch(base + url, { method, headers: { 'X-Triage': '1', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
}
const B = () => JSON.parse(gh.files['board.json']);

test('days-off: set, skip weekends and built-in holidays, change kind, clear', async () => {
  app.locals.storeOverride = gh.store({ projects: ['P'], items: [] });
  await app.locals.storeOverride.mutateBoard(() => {}, 'seed');
  let n = gh.log.length;
  // Mon 14 - Sun 20 Dec 2026: Wed 16 is a public holiday
  const week = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  assert.deepEqual((await api('PUT', '/api/days-off', { days: week, kind: 'leave' })).body, { ok: true });
  assert.deepEqual(gh.log.slice(n), ['board.json | Days off: 4 days leave']);
  assert.deepEqual(B().daysOff, { '2026-12-14': 'leave', '2026-12-15': 'leave', '2026-12-17': 'leave', '2026-12-18': 'leave' });
  assert.equal((await api('PUT', '/api/days-off', { days: ['2026-12-15'], kind: 'sick' })).status, 200);
  assert.equal(B().daysOff['2026-12-15'], 'sick');
  n = gh.log.length;
  assert.equal((await api('PUT', '/api/days-off', { days: ['2026-12-14', '2026-12-15'], kind: '' })).status, 200);
  assert.deepEqual(gh.log.slice(n), ['board.json | Days off: cleared 2 days']);
  assert.deepEqual(B().daysOff, { '2026-12-17': 'leave', '2026-12-18': 'leave' });
  assert.equal((await api('PUT', '/api/days-off', { days: ['2026-12-17', '2026-12-18', '2026-12-19'], kind: '' })).status, 200);
  assert.ok(!('daysOff' in B()), 'empty map is dropped');
});

test('days-off: bad input is rejected without a commit', async () => {
  app.locals.storeOverride = gh.store({ projects: ['P'], items: [] });
  await app.locals.storeOverride.mutateBoard(() => {}, 'seed');
  const n = gh.log.length;
  const many = Array.from({ length: 401 }, (_, i) => '2027-01-04');
  for (const body of [{ days: [], kind: 'leave' }, { days: '2026-12-14', kind: 'leave' }, { days: ['2026-12-14'], kind: 'party' }, { days: ['2026-12-14'] },
    { days: ['2026-13-14'], kind: 'leave' }, { days: ['soon'], kind: 'leave' }, { days: [5], kind: 'leave' }, { days: many, kind: 'leave' }, {}]) {
    assert.equal((await api('PUT', '/api/days-off', body)).status, 400, JSON.stringify(body).slice(0, 60));
  }
  assert.equal(gh.log.length, n);
});
