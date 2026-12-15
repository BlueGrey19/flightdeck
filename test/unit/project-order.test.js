// My own project order: the model's clean-up, PUT /api/project-order, and renaming a project keeping its place.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'triage-order-'));
Object.assign(process.env, { TRIAGE_NO_DOTENV: '1', GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '', DATA_DIR: dataDir });
const app = require('../../server');
const { normalizeBoard } = require('../../lib/model');

let server, base;
before(async () => { server = app.listen(0); await new Promise(r => server.once('listening', r)); base = 'http://127.0.0.1:' + server.address().port; });
after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
const api = async (method, url, body) => {
  const r = await fetch(base + url, { method, headers: { 'X-Triage': '1', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const disk = () => JSON.parse(fs.readFileSync(path.join(dataDir, 'board.json'), 'utf8'));

test('normalizeBoard: projectOrder is cleaned, missing is empty, shared boards have none', () => {
  assert.deepEqual(normalizeBoard({}).projectOrder, []);
  assert.deepEqual(normalizeBoard({ projectOrder: 'x' }).projectOrder, []);
  assert.deepEqual(normalizeBoard({ projectOrder: [' B ', 'b', '', 5, null, 'A\nB', 'C'] }).projectOrder, ['B', 'A B', 'C']);
  assert.equal(normalizeBoard({ projectOrder: ['A'] }, { shared: true }).projectOrder, undefined);
  assert.equal(normalizeBoard({ projectOrder: new Array(900).fill(0).map((_, i) => 'p' + i) }).projectOrder.length, 500);
  assert.equal(normalizeBoard({ projectOrder: ['x'.repeat(200)] }).projectOrder[0].length, 80);
});

test('PUT /api/project-order saves a cleaned list, rejects a non-list, and is not on shared routes', async () => {
  assert.equal((await api('PUT', '/api/project-order', { order: 'Alpha' })).status, 400);
  assert.equal((await api('PUT', '/api/project-order', {})).status, 400);
  const r = await api('PUT', '/api/project-order', { order: ['Beta', 'alpha', 'Alpha', '', 'Gamma'] });
  assert.equal(r.status, 200);
  assert.deepEqual(disk().projectOrder, ['Beta', 'alpha', 'Gamma']);
  assert.equal((await api('PUT', '/api/s/ipl/triage-shared-x/project-order', { order: ['A'] })).status, 400);
});

test('renaming a project keeps its place in the order', async () => {
  await api('POST', '/api/projects', { name: 'Old' });
  await api('PUT', '/api/project-order', { order: ['Zed', 'Old', 'Yak'] });
  const r = await api('PATCH', '/api/projects/Old', { name: 'New' });
  assert.equal(r.status, 200);
  assert.deepEqual(disk().projectOrder, ['Zed', 'New', 'Yak']);
});
