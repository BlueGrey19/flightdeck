// The installable-app bits served by server.js: the versioned service worker and the manifest.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'triage-pwa-'));
Object.assign(process.env, {
  TRIAGE_NO_DOTENV: '1', GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '', DATA_DIR: dataDir
});
const app = require('../../server');

let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  await new Promise(r => server.close(r));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('/sw.js is JavaScript, versioned and never cached', async () => {
  const r = await fetch(base + '/sw.js');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /javascript/);
  assert.equal(r.headers.get('cache-control'), 'no-cache');
  const body = await r.text();
  assert.ok(!body.includes('__SW_VERSION__'), 'token replaced');
  assert.match(body, /var VERSION = '[0-9a-f]{10}';/);
  const again = await (await fetch(base + '/sw.js')).text();
  assert.equal(again, body, 'version is stable between requests');
});

test('index.html is revalidated every time', async () => {
  for (const url of ['/', '/index.html']) {
    const r = await fetch(base + url);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-cache');
  }
});

test('the manifest is valid and its icons exist on disk', async () => {
  const r = await fetch(base + '/manifest.webmanifest');
  assert.equal(r.status, 200);
  const m = JSON.parse(await r.text());
  assert.equal(m.name, "Hoot's Flightdeck");
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, '/');
  assert.ok(m.icons.some(i => i.sizes === '192x192'));
  assert.ok(m.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const icon of m.icons) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', '..', 'public', icon.src)), icon.src + ' exists');
    const res = await fetch(base + icon.src);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
  }
});

test('every file the service worker precaches exists', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'sw.js'), 'utf8');
  const list = /var SHELL_FILES = (\[[^\]]*\])/.exec(sw)[1];
  for (const f of (0, eval)(list)) {
    if (f === '/') continue;
    assert.ok(fs.existsSync(path.join(__dirname, '..', '..', 'public', f)), f + ' exists');
  }
});
