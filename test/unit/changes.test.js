// Change indicators: shared boards are stamped with who changed what, /api/seen only moves forward, race events.
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'triage-changes-'));
Object.assign(process.env, { TRIAGE_NO_DOTENV: '1', GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '', DATA_DIR: dataDir });
const app = require('../../server');
const { createFakeGithub } = require('../helpers/fake-github');
const { unit, memUnits } = require('../helpers/units');
const { normalizeBoard } = require('../../lib/model');
const { normalizeUnits } = require('../../lib/units');

let gh, units, server, base;
before(async () => {
  server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
beforeEach(() => {
  gh = createFakeGithub(); gh.install();
  units = memUnits([unit(['me', 'ipl'], { name: 'Alpha' }), unit(['bob', 'cat'], { name: 'Beta' })], { ipl: 'se', bob: 'se', cat: 'agent' });
  app.locals.unitsStoreOverride = units;
});
afterEach(() => {
  gh.uninstall();
  ['storeOverride', 'sharedStoreFactory', 'githubUser', 'unitsStoreOverride'].forEach(k => delete app.locals[k]);
});

async function api(method, url, body) {
  const r = await fetch(base + url, {
    method, headers: { 'X-Triage': '1', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}
function as(login, seed) {
  app.locals.githubUser = { login, token: 'tok-' + login };
  app.locals.storeOverride = gh.store(seed, { owner: login, repo: 'data' });
  app.locals.sharedStoreFactory = repo => {
    const [owner, name] = repo.split('/');
    return gh.store(undefined, { owner, repo: name, shared: true });
  };
}
const file = (repo, f) => JSON.parse(gh.repo(repo).files[f]);
const putFile = (repo, f, data) => { gh.repo(repo).files[f] = JSON.stringify(data); };

/* ---------- stamps on a shared board ---------- */

const SR = 'ipl/triage-shared-theirs', S = '/api/s/' + SR;
const it = (id, extra) => ({ id, title: id, project: 'Theirs', status: 'open', prio: 'medium', group: '', note: '', ...extra });
const ownSeed = () => ({ projects: [], items: [], shared: [{ name: 'Theirs', repo: SR }] });
function sharedAs(login, items = [it('i-a-1'), it('i-b-1')], more) {
  as(login, ownSeed());
  putFile(SR, 'board.json', { projects: ['Theirs'], items, members: ['ipl', 'bob', 'cat'], ...more });
}
const sb = () => file(SR, 'board.json');
const ch = id => (sb().items.find(i => i.id === id) || {}).ch;

test('item add, edit, priority, status and steps stamp item.ch with the acting login', async () => {
  sharedAs('bob');
  assert.equal((await api('POST', S + '/items', { id: 'i-n-1', title: 'New', project: 'Theirs' })).status, 200);
  assert.equal(ch('i-n-1').by, 'bob');
  assert.equal(ch('i-a-1'), undefined);
  for (const body of [{ title: 'Renamed' }, { prio: 'high' }, { status: 'doing' }, { note: 'why' }]) {
    sharedAs('bob');
    assert.equal((await api('PATCH', S + '/items/i-a-1', body)).status, 200);
    assert.equal(ch('i-a-1').by, 'bob', JSON.stringify(body));
    assert.ok(!isNaN(Date.parse(ch('i-a-1').at)));
    sharedAs('bob', [it('i-a-1', { ...body, ch: undefined })]); // reset for the next one
  }
  sharedAs('cat');
  assert.equal((await api('POST', S + '/items/i-a-1/subtasks', { text: 'a step' })).status, 200);
  assert.equal(ch('i-a-1').by, 'cat');
  assert.equal(sb().log, undefined); // nothing left the board
});

test('an edit that changes nothing leaves no stamp; a retried change keeps the first one', async () => {
  sharedAs('bob');
  await api('PATCH', S + '/items/i-a-1', { title: 'i-a-1' });
  assert.equal(ch('i-a-1'), undefined);
  await api('PATCH', S + '/items/i-a-1', { prio: 'low' });
  const first = ch('i-a-1');
  sharedAs('cat', sb().items);
  await api('PATCH', S + '/items/i-a-1', { prio: 'low' });
  assert.deepEqual(ch('i-a-1'), first);
});

test('archive, delete, restore, close, reopen and stage moves are logged or stamped', async () => {
  sharedAs('bob');
  await api('POST', S + '/archive', { ids: ['i-a-1'] });
  assert.deepEqual(sb().log.map(e => e.by), ['bob']);
  sharedAs('cat', sb().items, { log: sb().log });
  await api('POST', S + '/archive/restore', { ids: ['i-a-1'] });
  assert.equal(ch('i-a-1').by, 'cat');
  await api('DELETE', S + '/items/i-b-1');
  assert.deepEqual(sb().log.map(e => e.by), ['bob', 'cat']);
  as('ipl', ownSeed());
  const n = sb().log.length;
  assert.equal((await api('POST', S + '/projects/Theirs/stage', { stage: 'golive' })).status, 200);
  assert.equal(sb().log.length, n + 1);
  assert.equal(sb().log[n].by, 'ipl');
  assert.equal(sb().items.find(i => i.id === 'i-a-1').ch.by, 'cat'); // a stage move doesn't stamp the items
  assert.equal((await api('POST', S + '/projects/Theirs/close')).status, 200);
  assert.equal(sb().log.length, n + 2);
  assert.equal(sb().projects.length, 0);
  assert.equal((await api('POST', S + '/projects/Theirs/reopen')).status, 200);
  assert.equal(sb().log.length, n + 3);
  assert.deepEqual(sb().projects, ['Theirs']);
  assert.ok(sb().log.every(e => e.by === 'bob' || e.by === 'cat' || e.by === 'ipl'));
});

test('colour and hours before Flightdeck do not count; the log keeps the last 50', async () => {
  sharedAs('bob');
  await api('PATCH', S + '/projects/Theirs', { color: 'blue' });
  assert.equal(sb().log, undefined);
  sharedAs('bob', [it('i-a-1')]);
  const many = Array.from({ length: 60 }, (_, i) => ({ at: '2026-01-01T00:00:' + String(i % 60).padStart(2, '0') + '.000Z', by: 'cat' }));
  const b = normalizeBoard({ projects: ['Theirs'], items: [], log: [...many, { at: 'x', by: 'cat' }, { at: '2026-01-01T00:00:00Z', by: 'bad login!' }, null] }, { shared: true });
  assert.equal(b.log.length, 50);
  assert.deepEqual(b.log[49], many[59]);
});

test('time on a shared item never stamps it, and private boards are never stamped', async () => {
  sharedAs('bob');
  const Q = '?shared=' + SR + '&title=T';
  assert.equal((await api('POST', '/api/items/i-a-1/time' + Q, { id: 't-b-1', day: '2026-01-06', mins: 30 })).status, 200);
  assert.equal(ch('i-a-1'), undefined);
  assert.equal(sb().log, undefined);
  as('bob', { projects: ['Mine'], items: [{ id: 'i-m-1', title: 'M', project: 'Mine', status: 'open' }] });
  await api('PATCH', '/api/items/i-m-1', { prio: 'high' });
  await api('POST', '/api/items', { id: 'i-m-2', title: 'N', project: 'Mine' });
  const own = file('bob/data', 'board.json');
  assert.ok(own.items.every(i => !('ch' in i)) && !('log' in own));
  // a request can't forge a stamp
  sharedAs('bob');
  await api('PATCH', S + '/items/i-a-1', { prio: 'low', ch: { at: '2020-01-01T00:00:00.000Z', by: 'matt' } });
  assert.equal(ch('i-a-1').by, 'bob');
});

/* ---------- seen ---------- */

test('seen: only moves forward, validates, normalises, and is for my own board', async () => {
  as('bob', ownSeed());
  const at = '2026-01-05T10:00:00.000Z', seen = () => file('bob/data', 'board.json').seen;
  assert.equal((await api('POST', '/api/seen', { key: SR, at })).status, 200);
  assert.deepEqual(seen(), { [SR]: at });
  await api('POST', '/api/seen', { key: SR, at: '2026-01-01T00:00:00.000Z' }); // older: ignored
  await api('POST', '/api/seen', { key: SR, at }); // same: idempotent
  assert.deepEqual(seen(), { [SR]: at });
  await api('POST', '/api/seen', { key: 'race', at: '2026-02-01T00:00:00Z' });
  assert.deepEqual(seen(), { [SR]: at, race: '2026-02-01T00:00:00.000Z' });
  await api('POST', '/api/seen', { key: SR, at: '2026-03-01T00:00:00.000Z' });
  assert.equal(seen()[SR], '2026-03-01T00:00:00.000Z');
  for (const bad of [{ key: 'nope', at }, { key: SR, at: 'x' }, { key: SR }, { at }, { key: SR, at: '2999-01-01T00:00:00Z' }]) {
    assert.equal((await api('POST', '/api/seen', bad)).status, 400, JSON.stringify(bad));
  }
  const b = normalizeBoard({ seen: { [SR]: at, race: 'x', 'a/b': at, other: at } });
  assert.deepEqual(b.seen, { [SR]: at });
  assert.equal(normalizeBoard({}).seen, undefined);
  assert.equal(normalizeBoard({ seen: { race: at } }, { shared: true }).seen, undefined);
});

/* ---------- race events ---------- */

// An own board whose closed project has `mins` of time (an SE reports it to the race).
const closed = (name, mins) => ({
  seed: { projects: [], items: [] },
  archive: { items: [{ id: 'i-c-1', title: 'C', project: name, status: 'done', time: [{ id: 't-c-1', day: '2026-01-06', mins }], archivedAt: new Date().toISOString() }], projects: [{ name, color: '', closedAt: new Date().toISOString() }] }
});
const report = async (who, mins) => {
  const c = closed(who + 'P', mins);
  as(who, c.seed); putFile(who + '/data', 'archive.json', c.archive);
  assert.equal((await api('POST', '/api/race/report')).status, 200);
};
const kinds = () => (units.race().events || []).map(e => e.kind + (e.unit ? ':' + e.unit : ''));
const race = async () => (await api('GET', '/api/race')).body;

test('race events: start, lead, no lead event when the leader stays, end; GET gives the latest time', async () => {
  as('me', { projects: [], items: [] });
  assert.equal((await race()).eventAt, null);
  await api('POST', '/api/race/start');
  assert.deepEqual(kinds(), ['start']);
  const [A, B] = units.data().map(u => u.id);
  await report('me', 60);
  assert.deepEqual(kinds(), ['start', 'lead:' + A]);
  await report('me', 60);                       // nothing changed
  await report('ipl', 30);                      // Alpha still leads (ipl is in Alpha)
  assert.deepEqual(kinds(), ['start', 'lead:' + A]);
  await report('bob', 600);                     // Beta overtakes
  assert.deepEqual(kinds(), ['start', 'lead:' + A, 'lead:' + B]);
  await report('bob', 700);                     // still Beta
  assert.equal(kinds().length, 3);
  as('me'); await api('POST', '/api/race/end');
  assert.equal(kinds().pop(), 'end');
  const ev = units.race().events;
  assert.equal((await race()).eventAt, ev[ev.length - 1].at);
});

test('race events: only valid ones are kept, the last 20', () => {
  const at = '2026-01-01T00:00:00.000Z';
  const events = Array.from({ length: 30 }, (_, i) => ({ at: '2026-01-01T00:00:' + String(i).padStart(2, '0') + '.000Z', kind: 'start' }));
  const list = [{ id: 'r-12345678', name: 'R', year: 2026, startedAt: at, records: {} }];
  const d = normalizeUnits({ units: [], race: { current: 'r-12345678', list, events: [...events, { at: 'x', kind: 'start' }, { at, kind: 'nope' }, { at, kind: 'lead', unit: 'bad' }] } });
  assert.equal(d.race.events.length, 20);
  assert.equal(d.race.events[19].kind, 'lead');
  assert.equal('unit' in d.race.events[19], false);
});
