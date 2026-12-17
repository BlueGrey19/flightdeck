/**
 * Flightdeck — server.
 *
 * Serves the UI and a small REST API for the triage board and the snippet
 * library. Storage depends on configuration:
 *
 *   Local mode (default)   no login; data lives in data/board.json and
 *                          data/snippets/*.md on this machine.
 *   GitHub mode            "Sign in with GitHub" via a GitHub App; each user's
 *                          data lives in their own private repo
 *                          (board.json + snippets/*.md), versioned by git.
 *
 * GitHub mode switches on when GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET are
 * set (in .env or the environment). See README.md for setup.
 */

const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const express = require('express');

// TRIAGE_NO_DOTENV=1 skips .env (the automated tests set it).
if (process.env.TRIAGE_NO_DOTENV !== '1') require('./lib/env').loadEnv(path.join(__dirname, '.env'));

const {
  HttpError, SNIPPET_ID_RE, ITEM_ID_RE, SUBTASK_ID_RE, MAX_SUBTASKS, MAX_SNIPPET_LINKS, sanitizeSubtask,
  IN_HOUSE, lastCat, TIME_ID_RE, MAX_TIME_ENTRIES, MAX_ENTRY_MINS, DAY_OFF_KINDS, validDay, cleanIso, sanitizeTimeEntry, normalizeBoard, cleanPast, cleanSprintsId, SHARED_REPO_RE, LOGIN_RE, isSharedMember, MAX_LOG, cleanProjectColor, STAGES, STAGE_KEYS, DEFAULT_STAGE, projectStage, effectiveStage, oneLine, cleanOrder, sanitizeItem, sanitizeSnippet
} = require('./lib/model');
const { fmtMins, isWeekday, holidayName, itemRounded } = require('./public/timeutil');
const { GitHubError, request, authorizeUrl, exchangeCode, refreshToken } = require('./lib/github');
const { parseCookies, serializeCookie, createSealer } = require('./lib/session');
const { createLocalStore } = require('./lib/store-local');
const { createGithubStore } = require('./lib/store-github');
const { githubOps, localOps } = require('./lib/sharing');
const units = require('./lib/units');
const docs = require('./lib/docs');

/* ---------- config ---------- */

const PORT = Number(process.env.PORT) || 4317;
const BASE_URL = (process.env.BASE_URL || 'http://localhost:' + PORT).replace(/\/+$/, '');
const CLIENT_ID = process.env.GITHUB_CLIENT_ID || '';
const CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || '';
const APP_SLUG = process.env.GITHUB_APP_SLUG || '';
const DATA_REPO = process.env.DATA_REPO || 'triage-data';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const ALLOWED_USERS = (process.env.ALLOWED_USERS || '')
  .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

const MODE = CLIENT_ID && CLIENT_SECRET ? 'github' : 'local';
const SECURE_COOKIES = BASE_URL.startsWith('https://');
const REDIRECT_URI = BASE_URL + '/auth/callback';
const SESSION_COOKIE = 'tb_session';
const STATE_COOKIE = 'tb_oauth_state';

if (MODE === 'github' && SESSION_SECRET.length < 32) {
  console.error('\n  SESSION_SECRET must be set (32+ random characters) when GitHub login is enabled.');
  console.error('  Generate one with:  node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"\n');
  process.exit(1);
}

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const SEED = (() => {
  try { return normalizeBoard(JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'seed.json'), 'utf8'))); }
  catch (_) { return normalizeBoard(null); }
})();

const localStore = MODE === 'local' ? createLocalStore({ dataDir: DATA_DIR, seed: SEED }) : null;
const sealer = MODE === 'github' ? createSealer(SESSION_SECRET) : null;
// Where units live (see lib/units.js); null = units are off (GitHub mode without the App env vars).
const defaultUnits = MODE === 'local' ? units.createLocalUnitsStore(DATA_DIR) : units.unitsFromEnv(process.env);

/* ---------- app ---------- */

const app = express();
const unitsStore = () => (app.locals.unitsStoreOverride !== undefined ? app.locals.unitsStoreOverride : defaultUnits); // override: tests only
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// The service worker carries a version (a hash of everything in public/, taken
// once at startup) so a deploy gives browsers a new worker and a fresh cache.
const PUBLIC_DIR = path.join(__dirname, 'public');
const SW_VERSION = (() => {
  const hash = crypto.createHash('sha1');
  (function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : 1))
      .forEach(e => {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) return walk(f);
        hash.update(path.relative(PUBLIC_DIR, f).split(path.sep).join('/'));
        hash.update(fs.readFileSync(f));
      });
  })(PUBLIC_DIR);
  return hash.digest('hex').slice(0, 10);
})();
const SW_SOURCE = fs.readFileSync(path.join(PUBLIC_DIR, 'sw.js'), 'utf8').split('__SW_VERSION__').join(SW_VERSION);
app.get('/sw.js', (req, res) => {
  res.set({ 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.send(SW_SOURCE);
});
// index.html is revalidated every time so a deploy is noticed.
app.use(express.static(PUBLIC_DIR, {
  setHeaders: (res, file) => { if (/\.html$/.test(file)) res.set('Cache-Control', 'no-cache'); }
}));

// Wrap async handlers so rejections reach the error handler (Express 4).
const h = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* ---------- sessions (GitHub mode) ---------- */

function setSession(res, s) {
  res.append('Set-Cookie', serializeCookie(SESSION_COOKIE, sealer.seal(s), {
    maxAge: 60 * 60 * 24 * 30, secure: SECURE_COOKIES
  }));
}
function clearSession(res) {
  res.append('Set-Cookie', serializeCookie(SESSION_COOKIE, '', { maxAge: 0, secure: SECURE_COOKIES }));
}

// Refresh tokens are single-use. If the page fires several requests right as
// the access token expires, share one refresh between them.
const refreshing = new Map();
function refreshOnce(rt) {
  if (!refreshing.has(rt)) {
    const p = refreshToken({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, refreshToken: rt });
    refreshing.set(rt, p);
    p.catch(() => {}).finally(() => setTimeout(() => refreshing.delete(rt), 60000));
  }
  return refreshing.get(rt);
}

async function getSession(req, res) {
  if (req.session !== undefined) return req.session;
  let s = sealer.unseal(parseCookies(req.headers.cookie)[SESSION_COOKIE]);
  if (s && s.e && s.e < Date.now() + 60000) {
    try {
      if (!s.r) throw new Error('no refresh token');
      const t = await refreshOnce(s.r);
      s = { ...s, t: t.accessToken, r: t.refreshToken || s.r, e: t.expiresAt };
      setSession(res, s);
    } catch (e) {
      // GitHub unreachable: keep the session and let the caller try again,
      // rather than signing the user out over a network blip.
      if (e && e.network) throw e;
      s = null;
      clearSession(res);
    }
  }
  req.session = s;
  return s;
}

/* ---------- auth routes ---------- */

app.get('/auth/login', (req, res) => {
  if (MODE !== 'github') return res.redirect('/');
  const state = crypto.randomBytes(16).toString('hex');
  res.append('Set-Cookie', serializeCookie(STATE_COOKIE, state, { maxAge: 600, secure: SECURE_COOKIES }));
  res.redirect(authorizeUrl({ clientId: CLIENT_ID, redirectUri: REDIRECT_URI, state }));
});

app.get('/auth/callback', h(async (req, res) => {
  if (MODE !== 'github') return res.redirect('/');
  const { code, state, error } = req.query;
  const expected = parseCookies(req.headers.cookie)[STATE_COOKIE];
  res.append('Set-Cookie', serializeCookie(STATE_COOKIE, '', { maxAge: 0, secure: SECURE_COOKIES }));
  if (error) return res.redirect('/');
  if (!code || !state || state !== expected) {
    return res.status(400).send(authErrorPage('The login link expired or was tampered with.'));
  }
  try {
    const t = await exchangeCode({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, code: String(code), redirectUri: REDIRECT_URI });
    const user = await request(t.accessToken, 'GET', '/user');
    if (ALLOWED_USERS.length && !ALLOWED_USERS.includes(String(user.login).toLowerCase())) {
      return res.status(403).send(authErrorPage('This board is private. @' + user.login + ' is not on the allowed list.'));
    }
    setSession(res, { login: user.login, a: user.avatar_url, t: t.accessToken, r: t.refreshToken, e: t.expiresAt });
    res.redirect('/');
  } catch (e) {
    console.error('Login failed:', e.message);
    res.status(400).send(authErrorPage('GitHub did not accept the login (' + e.message + ').'));
  }
}));

app.post('/auth/logout', (req, res) => {
  if (MODE === 'github') clearSession(res);
  res.redirect('/');
});

function authErrorPage(msg) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return '<!doctype html><meta charset="utf-8"><title>Login failed</title>' +
    '<body style="background:#0d0b14;color:#eae6f5;font-family:system-ui;padding:40px">' +
    '<h1>Login failed</h1><p>' + esc(msg) + '</p><p><a style="color:#b388ff" href="/">Back to the board</a></p></body>';
}

/* ---------- API plumbing ---------- */

// /api/s/<owner>/<repo>/<route> runs the normal route against a shared project's repo.
// Only these (method, route) pairs make sense there; time, timer, snippets etc. stay private.
const SHARED_OK = [
  ['GET', /^\/(board|archive)$/],
  ['POST', /^\/(items|items\/batch|archive|archive\/restore)$/],
  ['PATCH', /^\/items\/[^/]+$/], ['DELETE', /^\/items\/[^/]+$/],
  ['POST', /^\/items\/[^/]+\/subtasks$/],
  ['PATCH', /^\/items\/[^/]+\/subtasks\/[^/]+$/], ['DELETE', /^\/items\/[^/]+\/subtasks\/[^/]+$/],
  ['PATCH', /^\/projects\/[^/]+$/],
  ['POST', /^\/projects\/[^/]+\/(stage|close|reopen|past|docs|links)$/],
  ['DELETE', /^\/projects\/[^/]+\/docs\/[^/]+$/], ['GET', /^\/projects\/[^/]+\/docs\/[^/]+\/file$/]
];
app.use((req, res, next) => {
  const m = /^\/api\/s\/([^/]+)\/([^/]+)(\/.*)$/.exec(req.path);
  if (!m) return next();
  const repo = m[1] + '/' + m[2];
  if (!SHARED_REPO_RE.test(repo)) return res.status(400).json({ error: 'Bad shared project.', code: 'shared' });
  if (!SHARED_OK.some(([method, re]) => method === req.method && re.test(m[3]))) {
    return res.status(400).json({ error: "That isn't available on a shared project." });
  }
  req.sharedRepo = repo;
  const q = req.url.indexOf('?');
  req.url = '/api' + m[3] + (q < 0 ? '' : req.url.slice(q));
  next();
});

// Mutating API calls must carry a custom header. Browsers won't send one
// cross-site without a CORS preflight (which we never approve), so this
// blocks CSRF on top of the SameSite=Lax cookie.
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && req.get('X-Triage') !== '1') {
    return res.status(403).json({ error: 'Missing X-Triage header.' });
  }
  next();
});

app.get('/api/session', h(async (req, res) => {
  if (MODE === 'local') return res.json({ mode: 'local', signedIn: true, ready: true, storage: 'this computer', login: LOCAL_ME, ...await unitFields(LOCAL_ME) });
  const s = await getSession(req, res);
  if (!s) return res.json({ mode: 'github', signedIn: false });

  const out = {
    mode: 'github', signedIn: true, login: s.login,
    user: { login: s.login, avatar: s.a },
    repo: s.login + '/' + DATA_REPO,
    ready: false,
    newRepoUrl: 'https://github.com/new?name=' + encodeURIComponent(DATA_REPO) + '&visibility=private',
    installUrl: APP_SLUG ? 'https://github.com/apps/' + encodeURIComponent(APP_SLUG) + '/installations/new' : null
  };
  try {
    const r = await request(s.t, 'GET', '/repos/' + encodeURIComponent(s.login) + '/' + encodeURIComponent(DATA_REPO));
    out.ready = true;
    out.repoPrivate = !!r.private;
  } catch (e) {
    if (e.status === 401) { clearSession(res); return res.json({ mode: 'github', signedIn: false }); }
    if (e.status !== 404 && e.status !== 403) throw e;
  }
  out.invites = await pendingInvites(s);
  Object.assign(out, await unitFields(s.login));
  res.json(out);
}));

// Attach the right storage backend for this request.
const localShared = new Map(); // repo -> local store, for local mode
async function ownStore(req, res) {
  if (app.locals.storeOverride) return app.locals.storeOverride; // tests only
  if (MODE === 'local') return localStore;
  const s = await getSession(req, res);
  if (!s) throw new HttpError(401, 'Sign in with GitHub to continue.', 'auth');
  return createGithubStore({ token: s.t, owner: s.login, repo: DATA_REPO, seed: SEED });
}
// The store of a shared project's repo (the caller has checked it's on the user's board).
async function sharedStore(req, res, repo) {
  if (typeof app.locals.sharedStoreFactory === 'function') return app.locals.sharedStoreFactory(repo); // tests only
  const [owner, name] = repo.split('/');
  if (MODE === 'local') {
    if (!localShared.has(repo.toLowerCase())) {
      localShared.set(repo.toLowerCase(), createLocalStore({ dataDir: path.join(DATA_DIR, 'shared', owner, name), shared: true }));
    }
    return localShared.get(repo.toLowerCase());
  }
  const s = await getSession(req, res);
  return createGithubStore({ token: s.t, owner, repo: name, shared: true, by: s.login });
}
const withStore = h(async (req, res, next) => {
  req.store = await ownStore(req, res);
  if (!req.sharedRepo) return next();
  // Trust boundary: only repos listed on the user's own board.
  if (!isSharedMember(await req.store.getBoard(), req.sharedRepo)) {
    throw new HttpError(404, "That shared project isn't on your board.", 'shared');
  }
  req.ownStore = req.store;
  req.store = stampChanges(await sharedStore(req, res, req.sharedRepo), (await sharing(req, res)).me);
  next();
});

// A shared board's writes leave a trace for the "new changes" dots: item.ch = { at, by } on an item that was
// added or changed, and one board.log entry ({ at, by }) when an item left the board or a project's stage,
// existence or documents changed. Stamped here (never taken from a request), by the signed-in user. Time and stage-only
// differences on items don't count (stage moves are logged on the project).
function stampChanges(store, by) {
  const sig = ({ ch, time, stage, ...rest }) => JSON.stringify(rest); // eslint-disable-line no-unused-vars
  return { ...store, mutateBoard: (fn, message) => store.mutateBoard(b => {
    const was = new Map(b.items.map(i => [i.id, sig(i)])), stages = JSON.stringify(b.projectStages), projs = b.projects.join('\n'), files = JSON.stringify(b.projectDocs);
    const result = fn(b), at = new Date().toISOString();
    b.items.forEach(i => { if (was.get(i.id) !== sig(i)) i.ch = { at, by }; });
    const left = [...was.keys()].some(id => !b.items.some(i => i.id === id));
    if (left || JSON.stringify(b.projectDocs) !== files || JSON.stringify(b.projectStages) !== stages || b.projects.join('\n') !== projs) b.log = (b.log || []).concat({ at, by }).slice(-MAX_LOG);
    return result;
  }, message) };
}
app.use('/api', withStore);

/* ---------- board API ---------- */

app.get('/api/board', h(async (req, res) => {
  res.json(await req.store.getBoard());
}));

// I opened a shared project (key = its repo) or the Race page (key = 'race') at `at`. Only ever moves forward.
app.post('/api/seen', h(async (req, res) => {
  const key = req.body && req.body.key, at = cleanIso(req.body && req.body.at);
  if (!(key === 'race' || SHARED_REPO_RE.test(key)) || !at || Date.parse(at) > Date.now() + 3600000) throw new HttpError(400, 'Bad seen mark.');
  await req.store.mutateBoard(b => {
    const s = b.seen || (b.seen = {});
    if (!s[key] || at > s[key]) s[key] = at;
  }, 'Mark seen');
  res.json({ ok: true });
}));

app.post('/api/projects', h(async (req, res) => {
  const name = oneLine(req.body && req.body.name, 80);
  if (!name) throw new HttpError(400, 'Project name required.');
  // Already there (e.g. this is a retry of an add that went through): leave it.
  // The browser stops people adding a duplicate on purpose.
  const board = await req.store.mutateBoard(b => {
    if (b.projects.some(p => p.toLowerCase() === name.toLowerCase())) return b;
    b.projects.push(name);
    b.projectStages[name] = 'discovery';
    const color = cleanProjectColor(req.body && req.body.color);
    if (color) b.projectColors[name] = color;
    return b;
  }, 'Add project: ' + name);
  res.json(board);
}));

// My own order of the Projects list in the side menu (own board only: not in SHARED_OK).
app.put('/api/project-order', h(async (req, res) => {
  const order = req.body && req.body.order;
  if (!Array.isArray(order)) throw new HttpError(400, 'Order must be a list of project names.');
  res.json(await req.store.mutateBoard(b => { b.projectOrder = cleanOrder(order); return b; }, 'Reorder projects'));
}));

// Set a project's accent colour. '' (or any unknown value) resets it to the default.
app.patch('/api/projects/:name', h(async (req, res) => {
  const name = req.params.name;
  if (req.body && 'name' in req.body) return res.json(await renameProject(req, res, name, oneLine(req.body.name, 80)));
  const color = cleanProjectColor(req.body && req.body.color);
  const board = await req.store.mutateBoard(b => {
    if (!b.projects.includes(name)) throw new HttpError(404, 'That project no longer exists.');
    if (color) b.projectColors[name] = color;
    else delete b.projectColors[name];
    return b;
  }, 'Update project colour: ' + name + ' (' + (color || 'default') + ')');
  res.json(board);
}));

// Rename a project everywhere its name is a key or value: the board, the archive, my snippet links and the current race.
// On a shared board only that repo changes (the repo name stays); SE/Admin only (anyone with units off).
// shortcut: the archive, snippets and race are separate files saved after the board, so a failure part way leaves them
// on the old name (race heals itself on the next report); upgrade by making the retry finish the rest.
async function renameProject(req, res, from, to) {
  if (from === IN_HOUSE) throw new HttpError(400, IN_HOUSE + ' is built in and can’t be renamed.');
  if (!to) throw new HttpError(400, 'Project name required.');
  if (req.sharedRepo) await seCheck(req, res, 'rename a shared project');
  const lc = to.toLowerCase(), same = p => p !== from && p.toLowerCase() === lc;
  const taken = () => new HttpError(409, 'That project already exists.');
  if (lc === IN_HOUSE.toLowerCase() || (await req.store.getArchive()).projects.some(p => same(p.name))) throw taken();
  const board = await req.store.mutateBoard(b => {
    if (!b.projects.includes(from)) throw new HttpError(404, 'That project no longer exists.');
    if (b.projects.some(same) || (b.shared || []).some(s => same(s.name))) throw taken();
    const mv = o => { if (o && from in o) { o[to] = o[from]; delete o[from]; } };
    b.projects = b.projects.map(p => p === from ? to : p);
    if (b.projectOrder) b.projectOrder = b.projectOrder.map(p => p === from ? to : p);
    b.items.forEach(i => { if (i.project === from) i.project = to; });
    [b.projectColors, b.projectStages, b.projectPast, b.projectDocs, b.projectSprints].forEach(mv);
    Object.values(b.coTicks || {}).forEach(mv);
    return b;
  }, 'Rename project: ' + from + ' to ' + to);
  const msg = 'Rename project: ' + from + ' to ' + to;
  await req.store.mutateArchive(a => {
    a.items.forEach(i => { if (i.project === from) i.project = to; });
    a.projects.forEach(p => { if (p.name === from) p.name = to; });
  }, msg);
  const mine = req.ownStore || req.store; // snippets are private: always the signed-in user's own
  for (const sn of await mine.listSnippets()) {
    if (!sn.projects.includes(from)) continue;
    const f = await mine.getSnippet(sn.id);
    if (!f) continue;
    f.snippet.projects = f.snippet.projects.map(p => p === from ? to : p);
    await mine.putSnippet(f.snippet, f.version, msg);
  }
  if (unitsStore()) {
    const { me } = await sharing(req, res), key = req.sharedRepo || me + '/' + from;
    await unitsDo(() => unitsStore().mutate(d => {
      const r = curRace(d), rec = r && !r.endedAt && r.records[key];
      if (!rec || rec.name !== from) return;
      rec.name = to;
      if (!req.sharedRepo) { r.records[me + '/' + to] = rec; delete r.records[key]; }
      d.race.updatedAt = new Date().toISOString();
    }, msg)).catch(() => {}); // the next race report puts it right
  }
  return board;
}

// The In-house project stays: it can't be removed, closed or moved through stages.
function notInHouse(name) {
  if (name === IN_HOUSE) throw new HttpError(400, IN_HOUSE + ' is built in and can’t be removed, closed or staged.');
}

app.delete('/api/projects/:name', h(async (req, res) => {
  const name = req.params.name;
  notInHouse(name);
  // Items keep their project label even if the project is removed from the
  // list, so nothing is silently lost.
  let gone = [];
  const board = await req.store.mutateBoard(b => {
    b.projects = b.projects.filter(p => p !== name);
    delete b.projectColors[name];
    delete b.projectStages[name];
    dropSprints(b, name);
    dropPast(b, name);
    gone = ((b.projectDocs || {})[name] || []).filter(d => d.kind === 'file');
    dropDocs(b, name);
    return b;
  }, 'Remove project: ' + name);
  await Promise.all(gone.map(d => req.store.deleteFile(docs.docPath(d), 'Remove project: ' + name).catch(() => {}))); // a stray file is harmless
  res.json(board);
}));

function dropSprints(b, name) {
  if (!b.projectSprints) return;
  delete b.projectSprints[name];
  if (!Object.keys(b.projectSprints).length) delete b.projectSprints;
}

// Take a project's hours-before-Flightdeck off a board (and the empty map).
function dropPast(b, name) {
  if (!b.projectPast) return;
  delete b.projectPast[name];
  if (!Object.keys(b.projectPast).length) delete b.projectPast;
}

function dropDocs(b, name) {
  if (!b.projectDocs) return;
  delete b.projectDocs[name];
  if (!Object.keys(b.projectDocs).length) delete b.projectDocs;
}

// Hours spent before Flightdeck: { hours, note }. 0 hours removes it. SE and Admin only, on any project.
app.post('/api/projects/:name/past', h(async (req, res) => {
  const name = req.params.name, body = req.body || {};
  notInHouse(name);
  await seCheck(req, res, 'record hours before Flightdeck');
  const hours = body.hours;
  if (typeof hours !== 'number' || !(hours >= 0 && hours <= 100000)) throw new HttpError(400, 'Hours must be a number from 0 to 100000.');
  const mins = Math.round(hours * 60);
  const board = await req.store.mutateBoard(b => {
    if (!b.projects.includes(name)) throw new HttpError(404, 'That project no longer exists.');
    if (mins) (b.projectPast || (b.projectPast = {}))[name] = cleanPast({ mins, note: body.note });
    else dropPast(b, name);
    return b;
  }, 'Hours before Flightdeck: ' + name);
  res.json(board);
}));

// The Zoho Sprints project ID: { sprints } ('' clears). Admin only, own projects only.
app.post('/api/projects/:name/sprints', h(async (req, res) => {
  const name = req.params.name, v = req.body && req.body.sprints;
  notInHouse(name);
  if (req.sharedRepo) throw new HttpError(400, 'Sprints IDs aren’t used on shared projects.');
  needAdmin((await sharing(req, res)).me, 'set a Sprints ID');
  if (typeof v !== 'string' || (v.trim() && !cleanSprintsId(v))) throw new HttpError(400, 'The Sprints ID must be 6 to 25 digits.');
  const board = await req.store.mutateBoard(b => {
    if (!b.projects.includes(name)) throw new HttpError(404, 'That project no longer exists.');
    if (cleanSprintsId(v)) (b.projectSprints || (b.projectSprints = {}))[name] = cleanSprintsId(v);
    else dropSprints(b, name);
    return b;
  }, 'Sprints ID: ' + name);
  res.json(board);
}));

/* ---------- project documents ---------- */

// Every project but In-house can hold documents (usually the SOW): an uploaded file (any type, up to 25 MB) or an
// http(s) link. They live on the board the project lives on (board.projectDocs); a file's bytes sit next to it
// (docs/<id>/<name>). Anyone on the project can add; SEs and Admins can remove (an Agent on their own private
// projects too, which are all theirs).

// Add a document's metadata to the project's list (the caller has already stored the file, if any).
function addDoc(req, name, doc) {
  return req.store.mutateBoard(b => {
    if (!b.projects.includes(name)) throw new HttpError(404, 'That project no longer exists.');
    const list = (b.projectDocs || (b.projectDocs = {}))[name] || (b.projectDocs[name] = []);
    if (list.length >= docs.MAX_DOCS) throw new HttpError(400, 'This project already has ' + docs.MAX_DOCS + ' documents. Remove one first.');
    list.push(doc);
  }, 'Add document: ' + doc.name + ' (' + name + ')');
}

// Upload: the file's bytes are the body (Content-Type is ignored; X-File-Name and X-File-Type carry the name and type).
app.post('/api/projects/:name/docs', express.raw({ type: () => true, limit: '30mb' }), h(async (req, res) => {
  const name = req.params.name, buf = req.body;
  notInHouse(name);
  if (!Buffer.isBuffer(buf) || !buf.length) throw new HttpError(400, 'Choose a file that isn’t empty.');
  let given = req.get('X-File-Name') || '';
  try { given = decodeURIComponent(given); } catch (_) { /* keep it as sent */ }
  const fname = docs.cleanFileName(given);
  if (buf.length > docs.MAX_DOC_BYTES) {
    throw new HttpError(413, fname + ' is ' + (Math.round(buf.length / 104857.6) / 10) + ' MB. The limit is 25 MB.', 'too-big');
  }
  const doc = { id: docs.newDocId(), name: fname, kind: 'file', size: buf.length, type: docs.cleanType(req.get('X-File-Type'), fname), by: (await sharing(req, res)).me, at: new Date().toISOString() };
  const board = await req.store.getBoard();
  if (!board.projects.includes(name)) throw new HttpError(404, 'That project no longer exists.');
  // The file first, then the list: a failure in between leaves a stray file, never a listed file that isn't there.
  await req.store.putFile(docs.docPath(doc), buf, 'Add document: ' + fname + ' (' + name + ')');
  try { await addDoc(req, name, doc); }
  catch (e) { await req.store.deleteFile(docs.docPath(doc), 'Undo upload: ' + fname).catch(() => {}); throw e; }
  res.json({ doc });
}));

app.post('/api/projects/:name/links', h(async (req, res) => {
  const name = req.params.name, body = req.body || {};
  notInHouse(name);
  const url = docs.cleanUrl(body.url), title = docs.oneLine(body.name, 120);
  if (!title) throw new HttpError(400, 'Give the link a name.');
  if (!url) throw new HttpError(400, 'Links must start with http:// or https://.');
  const doc = { id: docs.newDocId(), name: title, kind: 'link', url, by: (await sharing(req, res)).me, at: new Date().toISOString() };
  await addDoc(req, name, doc);
  res.json({ doc });
}));

app.delete('/api/projects/:name/docs/:id', h(async (req, res) => {
  const name = req.params.name, id = req.params.id;
  notInHouse(name);
  if (!docs.DOC_ID_RE.test(id)) throw new HttpError(400, 'Bad document id.');
  if (req.sharedRepo) await seCheck(req, res, 'remove documents from a shared project');
  let gone = null;
  await req.store.mutateBoard(b => {
    if (!b.projects.includes(name)) throw new HttpError(404, 'That project no longer exists.');
    const list = (b.projectDocs || {})[name] || [];
    gone = list.find(d => d.id === id) || null; // already gone counts as done
    if (!gone) return;
    if (list.length > 1) b.projectDocs[name] = list.filter(d => d.id !== id); else dropDocs(b, name);
  }, 'Remove document (' + name + ')');
  if (gone && gone.kind === 'file') await req.store.deleteFile(docs.docPath(gone), 'Remove document: ' + gone.name).catch(() => {}); // a stray file is harmless
  res.json({ ok: true });
}));

// The file itself. Only PDFs and the common image types are shown inline, and only when the stored type and the
// file's first bytes agree; anything else (HTML, SVG...) is always a download with a generic type, so an upload
// can never run as a page on this site.
app.get('/api/projects/:name/docs/:id/file', h(async (req, res) => {
  const name = req.params.name, id = req.params.id;
  if (!docs.DOC_ID_RE.test(id)) throw new HttpError(400, 'Bad document id.');
  const board = await req.store.getBoard();
  const doc = ((board.projectDocs || {})[name] || []).find(d => d.id === id && d.kind === 'file');
  const buf = doc && await req.store.getFile(docs.docPath(doc));
  if (!buf) throw new HttpError(404, 'That document isn’t there any more.');
  const real = docs.sniffType(buf), inline = !req.query.download && !!real && real === doc.type && docs.INLINE_TYPES.includes(real);
  const ascii = doc.name.replace(/[^\x20-\x7e]|["\\%]/g, '_');
  res.set({
    'Content-Type': inline ? real : 'application/octet-stream',
    'Content-Disposition': (inline ? 'inline' : 'attachment') + '; filename="' + ascii + '"; filename*=UTF-8\'\'' + encodeURIComponent(doc.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()),
    'X-Content-Type-Options': 'nosniff',
    // A PDF needs the browser's viewer, which a sandboxed page can't start; the rest are sandboxed.
    'Content-Security-Policy': inline && real === 'application/pdf' ? "default-src 'none'; style-src 'unsafe-inline'; object-src 'self'" : "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'Cache-Control': 'private, no-cache'
  });
  res.send(buf);
}));

// Trust boundary: on a shared board an item may only name one of that board's projects
// (so nothing creates In-house or a new project there by the back door).
function sharedProjectOnly(req, b, project) {
  if (req.sharedRepo && !b.projects.includes(project)) throw new HttpError(400, 'That project isn’t on this shared board.');
}

// Agent items on a shared board: item.ag = the creator's login, stamped once when the item is created (never looked up
// later, so a role change moves nothing). An Agent's items always are; an SE's or Admin's when they ask (forAgents).
// Old items have no ag and count as the SE's. UI separation only: Agents can still read the shared repo.
async function agentStamp(req, res, ask) {
  if (!req.sharedRepo || !unitsStore()) return '';
  const { me } = await sharing(req, res), role = roleOf(await unitsDo(() => unitsStore().read()), me);
  return role === 'agent' || (ask === true && role) ? me : '';
}

// The Zoho Sprints item ID: Admins only, and not on shared projects.
async function sprintsGuard(req, res, bodies) {
  if (!bodies.some(x => x && typeof x === 'object' && 'sprintsId' in x)) return;
  needAdmin((await sharing(req, res)).me, 'set a Sprints ID');
  if (req.sharedRepo) throw new HttpError(400, 'Sprints IDs aren’t used on shared projects.');
}

app.post('/api/items', h(async (req, res) => {
  const body = req.body || {};
  await sprintsGuard(req, res, [body]);
  if (!oneLine(body.title, 200)) throw new HttpError(400, 'Title required.');
  const item = sanitizeItem(body, null);
  const ag = await agentStamp(req, res, body.forAgents);
  // Adding the same id twice (a retried add) keeps the one already saved.
  const saved = await req.store.mutateBoard(b => {
    sharedProjectOnly(req, b, item.project);
    const existing = b.items.find(i => i.id === item.id);
    if (existing) return existing;
    // New items start in their project's current stage.
    if (item.project && item.project !== IN_HOUSE && !item.stage) item.stage = projectStage(b, item.project);
    if (ag) item.ag = ag;
    b.items.push(item);
    return item;
  }, 'Add item: ' + item.title);
  res.json(saved);
}));

// Quick add: many items (with steps) in one commit. Ids come from the browser,
// so a retried batch skips the items already saved.
app.post('/api/items/batch', h(async (req, res) => {
  const list = req.body && req.body.items;
  if (!Array.isArray(list) || !list.length || list.length > 100) throw new HttpError(400, 'Add between 1 and 100 items.');
  await sprintsGuard(req, res, list);
  const items = list.map(raw => {
    const it = sanitizeItem(raw && typeof raw === 'object' ? raw : {}, null);
    if (!it.title || !raw || raw.id !== it.id) throw new HttpError(400, 'Every item needs a title and an id.');
    return it;
  });
  const ag = await agentStamp(req, res, req.body.forAgents);
  const added = await req.store.mutateBoard(b => {
    const fresh = [];
    items.forEach(it => sharedProjectOnly(req, b, it.project));
    items.forEach(it => {
      if (b.items.some(x => x.id === it.id)) return;
      if (it.project && it.project !== IN_HOUSE && !it.stage) it.stage = projectStage(b, it.project);
      if (ag) it.ag = ag;
      b.items.push(it);
      fresh.push(it);
    });
    return fresh;
  }, fresh => {
    if (fresh.length === 1) return 'Add item: ' + fresh[0].title;
    const msg = 'Add ' + fresh.length + ' items: ' + fresh.map(i => i.title).join(', ');
    return msg.length > 72 ? msg.slice(0, 71).trimEnd() + '…' : msg;
  });
  res.json({ ok: true, added: added.length });
}));

app.patch('/api/items/:id', h(async (req, res) => {
  await sprintsGuard(req, res, [req.body]);
  const item = await req.store.mutateBoard(b => {
    const idx = b.items.findIndex(i => i.id === req.params.id);
    if (idx < 0) throw new HttpError(404, 'Item not found.');
    b.items[idx] = sanitizeItem(req.body || {}, b.items[idx]);
    if (req.body && 'project' in req.body) sharedProjectOnly(req, b, b.items[idx].project);
    return b.items[idx];
  }, it => (req.query.undo === '1' ? 'Undo change: ' : 'Update item: ') + it.title);
  res.json(item);
}));

/* ---------- checklist steps ---------- */

function stepId(req) {
  const sid = String(req.params.sid || '');
  if (!SUBTASK_ID_RE.test(sid)) throw new HttpError(400, 'Bad step id.');
  return sid;
}

// A retried add (same step id) returns the item unchanged.
app.post('/api/items/:id/subtasks', h(async (req, res) => {
  const body = req.body || {};
  const step = sanitizeSubtask(body, null);
  if (!step.text) throw new HttpError(400, 'Step text required.');
  let title = '';
  const item = await req.store.mutateBoard(b => {
    const it = b.items.find(i => i.id === req.params.id);
    if (!it) throw new HttpError(404, 'Item not found.');
    title = it.title;
    if (!Array.isArray(it.subtasks)) it.subtasks = [];
    if (it.subtasks.some(s => s.id === step.id)) return it;
    if (it.subtasks.length >= MAX_SUBTASKS) throw new HttpError(400, 'This item already has ' + MAX_SUBTASKS + ' steps.');
    it.subtasks.push(step);
    return it;
  }, () => 'Add step: ' + step.text + ' (' + title + ')');
  res.json(item);
}));

app.patch('/api/items/:id/subtasks/:sid', h(async (req, res) => {
  const sid = stepId(req);
  const body = req.body || {};
  let verb = 'Edit step: ', label = '', title = '';
  const item = await req.store.mutateBoard(b => {
    const it = b.items.find(i => i.id === req.params.id);
    if (!it) throw new HttpError(404, 'Item not found.');
    const idx = (it.subtasks || []).findIndex(s => s.id === sid);
    if (idx < 0) throw new HttpError(404, 'Step not found.');
    const next = sanitizeSubtask({ text: body.text, done: body.done }, it.subtasks[idx]);
    // Only apply the fields that were sent.
    const cur = it.subtasks[idx];
    if (!('text' in body)) next.text = cur.text;
    if (!('done' in body)) next.done = cur.done;
    if (!next.text) throw new HttpError(400, 'Step text required.');
    if (next.done !== cur.done) verb = next.done ? 'Tick step: ' : 'Untick step: ';
    it.subtasks[idx] = next;
    label = next.text;
    title = it.title;
    return it;
  }, () => verb + label + ' (' + title + ')');
  res.json(item);
}));

// Already gone (item or step) counts as done, so a retried delete doesn't fail.
app.delete('/api/items/:id/subtasks/:sid', h(async (req, res) => {
  const sid = stepId(req);
  let label = '', title = '';
  await req.store.mutateBoard(b => {
    const it = b.items.find(i => i.id === req.params.id);
    if (!it || !Array.isArray(it.subtasks)) return;
    const step = it.subtasks.find(s => s.id === sid);
    if (!step) return;
    label = step.text;
    title = it.title;
    it.subtasks = it.subtasks.filter(s => s.id !== sid);
    if (!it.subtasks.length) delete it.subtasks;
  }, () => 'Remove step: ' + label + ' (' + title + ')');
  res.json({ ok: true });
}));

/* ---------- time tracking ---------- */

// Time entries live on the item (item.time). The one running timer lives on the
// board (board.timer). Ids come from the browser, so every route below can be
// retried: an entry that already exists is left alone.

function timeEntryId(v) {
  const id = String(v || '');
  if (!TIME_ID_RE.test(id)) throw new HttpError(400, 'Bad time entry id.');
  return id;
}

const BAD_TIME = 'Enter a time between 1 minute and 24 hours, and a valid date.';

function hasEntry(b, id) {
  return b.items.some(i => Array.isArray(i.time) && i.time.some(e => e.id === id)) ||
    Object.keys(b.sharedTime || {}).some(k => b.sharedTime[k].some(e => e.id === id));
}

// Time on a shared item is my own private data: it lives in my board's sharedTime[itemId],
// never in the shared repo. The browser says so with `shared` (owner/repo) and sends the
// item's title (the server doesn't read the shared repo) for the commit message only.
function sharedFlag(b, v) {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || !SHARED_REPO_RE.test(v)) throw new HttpError(400, 'Bad shared project.', 'shared');
  if (!isSharedMember(b, v)) throw new HttpError(404, "That shared project isn't on your board.", 'shared');
  return v;
}
// The thing that holds an item's time: the own item, or a stand-in for a shared one (see putTime).
function timeItem(b, id, repo, title) {
  if (!repo) {
    const it = b.items.find(i => i.id === id);
    if (!it) throw new HttpError(404, 'Item not found.');
    return it;
  }
  if (!ITEM_ID_RE.test(String(id))) throw new HttpError(400, 'Bad item id.');
  return { id, title: oneLine(title, 200) || 'shared item', time: (b.sharedTime || {})[id] };
}
// Write a shared stand-in's entries back; an empty list removes the key.
// sharedTime is never pruned when a shared item is deleted: archived copies and undo reuse the same id.
function putTime(b, it, repo) {
  if (!repo) return;
  if (!b.sharedTime) b.sharedTime = {};
  if (it.time && it.time.length) b.sharedTime[it.id] = it.time; else delete b.sharedTime[it.id];
}

// Add an entry unless one with that id is already there.
function addTimeEntry(it, entry) {
  if (!Array.isArray(it.time)) it.time = [];
  if (it.time.some(e => e.id === entry.id)) return;
  if (it.time.length >= MAX_TIME_ENTRIES) throw new HttpError(400, 'This item already has ' + MAX_TIME_ENTRIES + ' time entries.');
  if (!entry.cat) entry.cat = lastCat(it); // no category sent (e.g. a stopped timer): the item's last one
  it.time.push(entry);
}

// Turn the running timer into an entry on its item and clear it. mins/day are what
// the browser measured; without them they are measured here, up to `until`.
// `start` (optional) is a corrected start from the Stop window; it is ignored unless it is a real time that isn't in the future.
function logTimer(b, mins, day, note, until, title, start, cat) {
  const t = b.timer;
  delete b.timer;
  const it = t.shared ? timeItem(b, t.item, t.shared, title) : b.items.find(i => i.id === t.item);
  if (!it) return null;
  if (!mins || !day) {
    const ms = Math.max(0, Date.parse(until) - Date.parse(t.start));
    mins = Math.min(MAX_ENTRY_MINS, Math.max(1, Math.ceil(ms / 60000)));
    day = t.start.slice(0, 10);
  }
  const fixed = cleanIso(start);
  const entry = sanitizeTimeEntry({ id: t.id, day, mins, note, cat, start: fixed && Date.parse(fixed) <= Date.now() + 60000 ? fixed : t.start }, null);
  if (!entry) throw new HttpError(400, BAD_TIME);
  addTimeEntry(it, entry);
  putTime(b, it, t.shared);
  return { title: it.title, mins: entry.mins };
}

// Start a timer (one at a time). With `stop` ({ mins, day, start }), a timer already
// running is logged on its own item first, in the same commit.
app.post('/api/timer/start', h(async (req, res) => {
  const body = req.body || {};
  const id = timeEntryId(body.id);
  const start = cleanIso(body.start);
  if (typeof body.item !== 'string' || !body.item || !start) throw new HttpError(400, 'An item and a start time are required.');
  const stop = body.stop && typeof body.stop === 'object' ? body.stop : {};
  await req.store.mutateBoard(b => {
    const repo = sharedFlag(b, body.shared);
    const it = timeItem(b, body.item, repo, body.title);
    // Already running, or already stopped and logged (a retry): nothing to do.
    if ((b.timer && b.timer.id === id) || hasEntry(b, id)) return { title: it.title, stopped: null };
    const stopped = b.timer
      ? logTimer(b, Number.isInteger(stop.mins) ? stop.mins : 0, typeof stop.day === 'string' ? stop.day : '', stop.note, start, stop.title, stop.start, stop.cat)
      : null;
    b.timer = { item: it.id, start, id };
    if (repo) b.timer.shared = repo;
    return { title: it.title, stopped };
  }, r => 'Start timer: ' + r.title + (r.stopped ? ' (stopped ' + fmtMins(r.stopped.mins) + ' on ' + r.stopped.title + ')' : ''));
  res.json({ ok: true });
}));

// Stop the timer and log it. A retry (timer gone, entry already there) succeeds.
app.post('/api/timer/stop', h(async (req, res) => {
  const body = req.body || {};
  const id = timeEntryId(body.id);
  const check = sanitizeTimeEntry({ id, day: body.day, mins: body.mins, note: body.note, cat: body.cat }, null);
  if (!check) throw new HttpError(400, BAD_TIME);
  await req.store.mutateBoard(b => {
    if (b.timer && b.timer.id === id) return logTimer(b, check.mins, check.day, check.note, '', body.title, body.start, check.cat);
    if (hasEntry(b, id)) return null;
    throw new HttpError(404, 'That timer is no longer running.');
  }, r => r ? 'Log ' + fmtMins(r.mins) + ': ' + r.title : 'Stop timer');
  res.json({ ok: true });
}));

// Throw the running timer away without logging it. Already gone counts as done.
app.post('/api/timer/cancel', h(async (req, res) => {
  const id = timeEntryId(req.body && req.body.id);
  await req.store.mutateBoard(b => {
    if (!b.timer || b.timer.id !== id) return null;
    const it = b.timer.shared ? timeItem(b, b.timer.item, b.timer.shared, (req.body || {}).title) : b.items.find(i => i.id === b.timer.item);
    delete b.timer;
    return it ? it.title : '';
  }, title => 'Discard timer' + (title ? ': ' + title : ''));
  res.json({ ok: true });
}));

// A manual entry. A retried add (same entry id) returns the item unchanged.
app.post('/api/items/:id/time', h(async (req, res) => {
  const body = req.body || {};
  timeEntryId(body.id);
  const entry = sanitizeTimeEntry(body, null);
  if (!entry) throw new HttpError(400, BAD_TIME);
  const item = await req.store.mutateBoard(b => {
    const repo = sharedFlag(b, req.query.shared);
    const it = timeItem(b, req.params.id, repo, req.query.title);
    addTimeEntry(it, entry);
    putTime(b, it, repo);
    return it;
  }, it => 'Log ' + fmtMins(entry.mins) + ': ' + it.title);
  res.json(item);
}));

app.patch('/api/items/:id/time/:tid', h(async (req, res) => {
  const tid = timeEntryId(req.params.tid);
  const body = req.body || {};
  const item = await req.store.mutateBoard(b => {
    const repo = sharedFlag(b, req.query.shared);
    const it = timeItem(b, req.params.id, repo, req.query.title);
    const idx = (it.time || []).findIndex(e => e.id === tid);
    if (idx < 0) throw new HttpError(404, 'Time entry not found.');
    // Only the fields that were sent change.
    const patch = {};
    ['day', 'mins', 'note', 'cat'].forEach(k => { if (k in body) patch[k] = body[k]; });
    const next = sanitizeTimeEntry(patch, it.time[idx]);
    if (!next) throw new HttpError(400, BAD_TIME);
    it.time[idx] = next;
    putTime(b, it, repo);
    return it;
  }, it => 'Edit time: ' + it.title);
  res.json(item);
}));

// Already gone (item or entry) counts as done, so a retried delete doesn't fail.
app.delete('/api/items/:id/time/:tid', h(async (req, res) => {
  const tid = timeEntryId(req.params.tid);
  let title = '';
  await req.store.mutateBoard(b => {
    const repo = sharedFlag(b, req.query.shared);
    const it = repo ? timeItem(b, req.params.id, repo, req.query.title) : b.items.find(i => i.id === req.params.id);
    if (!it || !Array.isArray(it.time) || !it.time.some(e => e.id === tid)) return;
    title = it.title;
    it.time = it.time.filter(e => e.id !== tid);
    if (!it.time.length) delete it.time;
    putTime(b, it, repo);
  }, () => 'Remove time: ' + title);
  res.json({ ok: true });
}));

// A project's day total ticked as logged in the company system (Timesheet hearts). mins 0/empty unticks.
app.put('/api/co-ticks/:day', h(async (req, res) => {
  const day = req.params.day;
  const body = req.body || {};
  const project = typeof body.project === 'string' ? body.project.trim() : '';
  const mins = body.mins == null || body.mins === '' ? 0 : body.mins;
  if (!validDay(day) || !project || project.length > 200 || !Number.isInteger(mins) || mins < 0 || mins > MAX_ENTRY_MINS) throw new HttpError(400, 'Give a valid date, a project, and a time up to 24 hours.');
  await req.store.mutateBoard(b => {
    if (!b.coTicks || typeof b.coTicks !== 'object') b.coTicks = {};
    const d = b.coTicks[day] || {};
    if (mins) d[project] = mins; else delete d[project];
    if (Object.keys(d).length) b.coTicks[day] = d; else delete b.coTicks[day];
  }, () => 'Company system ' + day + ' ' + project + ': ' + (mins ? fmtMins(mins) : 'unticked'));
  res.json({ ok: true });
}));

// My own leave, sick days and one-off public holidays (Timesheet: no 6h target). kind '' clears the listed days.
// Weekends and built-in public holidays are skipped when setting.
app.put('/api/days-off', h(async (req, res) => {
  const body = req.body || {}, kind = body.kind;
  const days = Array.isArray(body.days) ? body.days : [];
  if (!days.length || days.length > 400 || !days.every(d => typeof d === 'string' && validDay(d)) || (kind !== '' && !DAY_OFF_KINDS.includes(kind))) {
    throw new HttpError(400, 'Give 1 to 400 valid dates and a kind (leave, sick, holiday, or empty to clear).');
  }
  const n = new Set(days.filter(d => !kind || (isWeekday(d) && !holidayName(d)))).size;
  await req.store.mutateBoard(b => {
    const off = b.daysOff && typeof b.daysOff === 'object' ? b.daysOff : (b.daysOff = {});
    days.forEach(d => {
      if (!kind) delete off[d];
      else if (isWeekday(d) && !holidayName(d)) off[d] = kind;
    });
    if (!Object.keys(off).length) delete b.daysOff;
  }, () => 'Days off: ' + (kind ? n + ' day' + (n === 1 ? '' : 's') + ' ' + kind : 'cleared ' + n + ' day' + (n === 1 ? '' : 's')));
  res.json({ ok: true });
}));

/* ---------- In-house: a new year ---------- */

// The archived copy of an In-house item's old year gets an id made from the item's,
// so a retry finds the copy it already wrote instead of making a second one.
function yearCopyId(id, yr) {
  const [, a, b] = id.split('-');
  return 'i-' + a.slice(0, 11) + 'y' + yr + '-' + b;
}

// Start a year on the In-house items: each item's time from before 1 January moves
// to the Archive as a done copy, "<title> (<last year>)", so old Timesheet weeks
// still show it, and the item carries on with an empty log. Archive copy first,
// like the other moves.
app.post('/api/inhouse/new-year', h(async (req, res) => {
  const year = req.body && req.body.year;
  if (!Number.isInteger(year) || year < 2000 || year > 9999) throw new HttpError(400, 'Send the year to start.');
  const cut = year + '-01-01', now = new Date().toISOString();
  const board = await req.store.getBoard();
  const copies = [];
  board.items.forEach(it => {
    const old = it.project === IN_HOUSE ? (it.time || []).filter(e => e.day < cut) : [];
    if (!old.length) return;
    copies.push({ ...it, id: yearCopyId(it.id, year - 1), title: oneLine(it.title + ' (' + (year - 1) + ')', 200),
      status: 'done', doneAt: now, time: old, archivedAt: now });
  });
  if (!copies.length) return res.json({ ok: true, moved: 0 });
  const message = 'Start ' + year + ': archive ' + (year - 1) + ' time on ' + copies.length + ' In-house item' + (copies.length === 1 ? '' : 's');
  await req.store.mutateArchive(a => {
    copies.forEach(c => { if (!a.items.some(x => x.id === c.id)) a.items.push(c); });
  }, message);
  await req.store.mutateBoard(b => {
    b.items.forEach(it => {
      if (it.project !== IN_HOUSE || !it.time) return;
      it.time = it.time.filter(e => e.day >= cut);
      if (!it.time.length) delete it.time;
    });
  }, message);
  res.json({ ok: true, moved: copies.length });
}));

/* ---------- linked snippets ---------- */

function linkSnippetId(v) {
  const sid = String(v || '');
  if (!SNIPPET_ID_RE.test(sid)) throw new HttpError(400, 'Bad snippet id.');
  return sid;
}

// Already linked (a retry) returns the item unchanged.
app.post('/api/items/:id/snippets', h(async (req, res) => {
  const sid = linkSnippetId(req.body && req.body.snippetId);
  const found = await req.store.getSnippet(sid);
  let title = '';
  // Check the item first so an unknown item is reported as such.
  const board = await req.store.getBoard();
  if (!board.items.some(i => i.id === req.params.id)) throw new HttpError(404, 'Item not found.');
  if (!found) throw new HttpError(404, 'Snippet not found.');
  const item = await req.store.mutateBoard(b => {
    const it = b.items.find(i => i.id === req.params.id);
    if (!it) throw new HttpError(404, 'Item not found.');
    title = it.title;
    if (!Array.isArray(it.snippets)) it.snippets = [];
    if (it.snippets.includes(sid)) return it;
    if (it.snippets.length >= MAX_SNIPPET_LINKS) throw new HttpError(400, 'This item already has ' + MAX_SNIPPET_LINKS + ' linked snippets.');
    it.snippets.push(sid);
    return it;
  }, () => 'Link snippet: ' + found.snippet.title + ' → ' + title);
  res.json(item);
}));

// Already gone (item or link) counts as done. The snippet itself may be gone too.
app.delete('/api/items/:id/snippets/:sid', h(async (req, res) => {
  const sid = linkSnippetId(req.params.sid);
  let title = '';
  const board = await req.store.getBoard();
  const has = board.items.find(i => i.id === req.params.id);
  if (has && Array.isArray(has.snippets) && has.snippets.includes(sid)) {
    const found = await req.store.getSnippet(sid);
    const label = found ? found.snippet.title : sid;
    await req.store.mutateBoard(b => {
      const it = b.items.find(i => i.id === req.params.id);
      if (!it || !Array.isArray(it.snippets) || !it.snippets.includes(sid)) return;
      title = it.title;
      it.snippets = it.snippets.filter(x => x !== sid);
      if (!it.snippets.length) delete it.snippets;
    }, () => 'Unlink snippet: ' + label + ' → ' + title);
  }
  res.json({ ok: true });
}));

// Already gone counts as done, so a retried delete doesn't fail.
app.delete('/api/items/:id', h(async (req, res) => {
  await req.store.mutateBoard(b => {
    b.items = b.items.filter(i => i.id !== req.params.id);
    if (b.timer && b.timer.item === req.params.id) delete b.timer; // no timer on an item that's gone
  }, 'Delete item');
  res.json({ ok: true });
}));

/* ---------- archive ---------- */

// Moving items between board.json and archive.json is two writes. The archive
// copy is always written first, so a failure in between leaves a duplicate that
// a retry cleans up, never a lost item.

function itemIds(req) {
  const ids = req.body && req.body.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000 ||
      !ids.every(i => typeof i === 'string' && ITEM_ID_RE.test(i))) {
    throw new HttpError(400, 'Send between 1 and 1000 item ids.');
  }
  return Array.from(new Set(ids));
}

const moveMessage = (verb, items) =>
  items.length === 1 ? verb + ' item: ' + items[0].title : verb + ' ' + items.length + ' items';

// boardExtra: optional change to make in the same board write as the removal.
async function archiveItems(store, items, message, closing, boardExtra) {
  const now = new Date().toISOString();
  await store.mutateArchive(a => {
    items.forEach(it => {
      if (!a.items.some(x => x.id === it.id)) a.items.push({ ...it, archivedAt: now });
    });
    if (closing) {
      const rec = { name: closing.name, color: closing.color, closedAt: now };
      if (closing.stage) rec.stage = closing.stage;
      if (closing.past) rec.past = closing.past;
      if (closing.docs) rec.docs = closing.docs;
      const i = a.projects.findIndex(p => p.name === closing.name);
      if (i < 0) a.projects.push(rec); else a.projects[i] = rec;
    }
  }, message);
  const gone = new Set(items.map(i => i.id));
  await store.mutateBoard(b => {
    b.items = b.items.filter(i => !gone.has(i.id));
    if (b.timer && gone.has(b.timer.item)) delete b.timer; // nor on items that left the board
    if (closing) {
      b.projects = b.projects.filter(p => p !== closing.name);
      delete b.projectColors[closing.name];
      delete b.projectStages[closing.name];
      dropSprints(b, closing.name);
      dropPast(b, closing.name);
      dropDocs(b, closing.name); // the files stay where they are, for a reopen
    }
    if (boardExtra) boardExtra(b);
  }, message);
}

// reopen: a project to put back on the board even when it has no items.
async function restoreItems(store, archive, items, message, reopen) {
  const recOf = name => archive.projects.find(p => p.name === name);
  const colorOf = name => {
    const rec = recOf(name);
    return rec ? cleanProjectColor(rec.color) : '';
  };
  const board = await store.mutateBoard(b => {
    items.forEach(src => {
      if (b.items.some(i => i.id === src.id)) return;
      const it = { ...src };
      delete it.archivedAt;
      b.items.push(it);
    });
    const names = items.map(i => i.project);
    if (reopen) names.push(reopen);
    names.forEach(name => {
      if (!name || b.projects.includes(name)) return;
      b.projects.push(name);
      const c = colorOf(name);
      if (c) b.projectColors[name] = c;
      const rec = recOf(name);
      if (rec && rec.stage && rec.stage !== DEFAULT_STAGE) b.projectStages[name] = rec.stage;
      if (rec && rec.past) (b.projectPast || (b.projectPast = {}))[name] = rec.past;
      if (rec && rec.docs) (b.projectDocs || (b.projectDocs = {}))[name] = rec.docs;
    });
    return b;
  }, message);
  const gone = new Set(items.map(i => i.id));
  await store.mutateArchive(a => {
    a.items = a.items.filter(i => !gone.has(i.id));
    a.projects = a.projects.filter(p => !board.projects.includes(p.name));
  }, message);
}

app.get('/api/archive', h(async (req, res) => {
  res.json(await req.store.getArchive());
}));

app.post('/api/archive', h(async (req, res) => {
  const want = new Set(itemIds(req));
  const board = await req.store.getBoard();
  const items = board.items.filter(i => want.has(i.id));
  // Not on the board any more: a retry that finds them already moved.
  if (items.length) await archiveItems(req.store, items, moveMessage('Archive', items));
  res.json({ ok: true });
}));

app.post('/api/archive/restore', h(async (req, res) => {
  const want = new Set(itemIds(req));
  const archive = await req.store.getArchive();
  const items = archive.items.filter(i => want.has(i.id));
  if (items.length) await restoreItems(req.store, archive, items, moveMessage('Restore', items));
  res.json({ ok: true });
}));

app.post('/api/projects/:name/close', h(async (req, res) => {
  const name = req.params.name;
  notInHouse(name);
  if (req.sharedRepo) await seCheck(req, res, 'close a shared project');
  const board = await req.store.getBoard();
  if (!board.projects.includes(name)) {
    // Already closed (a retry): nothing to do.
    const archive = await req.store.getArchive();
    if (archive.projects.some(p => p.name === name)) return res.json({ ok: true });
    throw new HttpError(404, 'That project no longer exists.');
  }
  const items = board.items.filter(i => i.project === name);
  await archiveItems(req.store, items, 'Close project: ' + name, { name, color: board.projectColors[name] || '', stage: projectStage(board, name), past: (board.projectPast || {})[name], docs: (board.projectDocs || {})[name] });
  res.json({ ok: true });
}));

// Move a project to another stage. Forward also archives the project's done
// items from earlier stages; either way, items without a stage of their own are
// stamped with the old one so they don't jump along with the project.
app.post('/api/projects/:name/stage', h(async (req, res) => {
  const name = req.params.name;
  const stage = req.body && req.body.stage;
  if (!STAGE_KEYS.includes(stage)) throw new HttpError(400, 'Unknown stage.');
  notInHouse(name);
  if (req.sharedRepo) await seCheck(req, res, 'change the stage of a shared project');
  const board = await req.store.getBoard();
  if (!board.projects.includes(name)) throw new HttpError(404, 'That project no longer exists.');
  const from = STAGE_KEYS.indexOf(projectStage(board, name));
  const to = STAGE_KEYS.indexOf(stage);
  if (to === from) return res.json({ ok: true });
  const label = STAGES[to].name;
  const change = b => {
    const old = projectStage(b, name);
    b.items.forEach(i => { if (i.project === name && !i.stage) i.stage = old; });
    if (stage === DEFAULT_STAGE) delete b.projectStages[name];
    else b.projectStages[name] = stage;
  };
  if (to < from) {
    await req.store.mutateBoard(change, 'Move ' + name + ' back to ' + label);
  } else {
    const items = board.items.filter(i => i.project === name && i.status === 'done' &&
      STAGE_KEYS.indexOf(effectiveStage(board, i)) < to)
      .map(i => ({ ...i, stage: effectiveStage(board, i) }));
    await archiveItems(req.store, items, 'Move ' + name + ' to ' + label, null, change);
  }
  res.json({ ok: true });
}));

app.post('/api/projects/:name/reopen', h(async (req, res) => {
  const name = req.params.name;
  const archive = await req.store.getArchive();
  const closed = archive.projects.some(p => p.name === name);
  const items = archive.items.filter(i => i.project === name);
  if (!closed && !items.length) {
    // Already reopened (a retry) or never closed.
    const board = await req.store.getBoard();
    if (board.projects.includes(name)) return res.json({ ok: true });
    throw new HttpError(404, 'That project is not in the archive.');
  }
  await restoreItems(req.store, archive, items, 'Reopen project: ' + name, name);
  res.json({ ok: true });
}));

/* ---------- shared projects: share, invitations, join, leave ---------- */

// Local mode has one user; this is their login (and the owner of the repos they create).
const LOCAL_ME = 'me';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Who I am and how to reach GitHub (or the local stand-in) for the sharing calls.
async function sharing(req, res) {
  const o = app.locals.githubUser; // tests only: { login, token } uses the GitHub calls even in local mode
  if (o || MODE === 'github') {
    const s = o ? { login: o.login, t: o.token } : await getSession(req, res);
    if (!s) throw new HttpError(401, 'Sign in with GitHub to continue.', 'auth');
    return { me: s.login, ops: githubOps(s.t) };
  }
  return { me: LOCAL_ME, ops: localOps(DATA_DIR, LOCAL_ME) };
}

// One step of a multi-step route: a GitHub failure says which step it was (anything else passes through).
async function step(what, fn) {
  try { return await fn(); }
  catch (e) {
    if (!(e instanceof GitHubError) || e.status === 401) throw e;
    throw new HttpError(e.network ? 503 : 502, what + ': ' + e.message, e.network ? 'network' : undefined);
  }
}

const sameLogin = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const sharedSlug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '') || 'project';

// My pending invitations to shared projects (repos named triage-shared-*).
async function inviteList(ops) {
  return (await ops.listMyInvitations())
    .filter(i => typeof i.repo === 'string' && SHARED_REPO_RE.test(i.repo))
    .map(i => ({
      id: i.id, repo: i.repo, from: i.from,
      project: oneLine(i.description, 80) || i.repo.split('/')[1].slice('triage-shared-'.length).replace(/-/g, ' ')
    }));
}

// The count for the sidebar, from GitHub at most once a minute per user; any failure counts as none.
const inviteCache = new Map(); // login -> { at, n }
async function pendingInvites(s) {
  const c = inviteCache.get(s.login);
  if (c && Date.now() - c.at < 60000) return c.n;
  let n = 0;
  try { n = (await inviteList(githubOps(s.t))).length; } catch (_) { /* best effort */ }
  inviteCache.set(s.login, { at: Date.now(), n });
  return n;
}

// Time on shared items lives in my board's sharedTime: add entries not already there.
function mergeTime(b, id, entries) {
  const cur = b.sharedTime[id] || (b.sharedTime[id] = []);
  entries.forEach(e => { if (!cur.some(x => x.id === e.id)) cur.push(e); });
}
const withoutTime = it => { const c = { ...it }; delete c.time; return c; };

app.get('/api/shared/invites', h(async (req, res) => {
  const { ops } = await sharing(req, res);
  res.json(await step("Couldn't load your invitations", () => inviteList(ops)));
}));

// Share a project (mine, or a new name) with one other person. Every step can be retried.
// Order: the shared repo first, my own board last, so a failure never loses anything.
app.post('/api/shared', h(async (req, res) => {
  const { me, ops } = await sharing(req, res);
  const body = req.body || {};
  const project = oneLine(body.project, 80);
  const given = Array.isArray(body.invite) ? body.invite : [body.invite]; // a single string still works
  const invites = [];
  given.slice(0, 50).forEach(v => {
    const l = typeof v === 'string' ? v.trim() : '';
    if (!LOGIN_RE.test(l)) throw new HttpError(400, 'Enter a valid GitHub username.');
    if (sameLogin(l, me)) throw new HttpError(400, "You can't share a project with yourself.");
    if (!invites.some(x => sameLogin(x, l))) invites.push(l);
  });
  if (!invites.length) throw new HttpError(400, 'Enter a valid GitHub username.');
  if (!project) throw new HttpError(400, 'Project name required.');
  if (project.toLowerCase() === IN_HOUSE.toLowerCase()) throw new HttpError(400, IN_HOUSE + ' is built in and can’t be shared.');
  let skip = []; // unit members left unticked
  if (unitsStore()) {
    await seCheck(req, res, 'share projects');
    const unit = await myUnit(me);
    if (!unit) throw new HttpError(400, 'Join a unit to share projects.', 'no-unit');
    // People outside the unit are fine; only unit members who were left unticked go on the skip list.
    skip = unit.members.filter(m => !sameLogin(m, me) && !invites.some(l => sameLogin(l, m)));
  }
  const own = req.store;
  const board = await own.getBoard(), archive = await own.getArchive();
  const lc = project.toLowerCase();
  const entry = board.shared.find(s => s.name.toLowerCase() === lc);
  const name = entry ? entry.name : (board.projects.find(p => p.toLowerCase() === lc) || project);
  // An earlier try that stopped before it cleaned my archive: carry on instead of refusing.
  if (entry && !archive.items.some(i => i.project === name)) {
    // Mine and already shared: invite the new people (and un-pause it). Someone else's: refused.
    if (!sameLogin(entry.repo.split('/')[0], me)) throw new HttpError(400, name + ' is already shared.');
    await addMembers(req, res, ops, entry.repo, invites, 'Share project: ' + name, skip);
    return res.json({ shared: { name, repo: entry.repo } });
  }
  const items = board.items.filter(i => i.project === name);
  const archived = archive.items.filter(i => i.project === name);
  const record = archive.projects.find(p => p.name === name);

  // a. the repo: reuse the one holding this project (a retry), else a free name
  const slug = sharedSlug(name);
  const made = await step("Couldn't create the shared repo", async () => {
    for (let n = 1; n < 20; n++) {
      const rn = 'triage-shared-' + slug + (n > 1 ? '-' + n : '');
      let info = null;
      try { info = await ops.getRepo(me, rn); } catch (e) { if (e.status !== 404) throw e; }
      if (!info) { await ops.createRepo(rn, name); return { rn, fresh: true }; }
      const b = await (await sharedStore(req, res, me + '/' + rn)).getBoard();
      if (b.projects.includes(name) || (!b.projects.length && info.description === name)) return { rn, fresh: false };
    }
    throw new HttpError(409, 'There are too many shared repos with a similar name.');
  });
  const { rn } = made, repo = me + '/' + rn;
  if (!SHARED_REPO_RE.test(repo)) throw new HttpError(400, 'That project name can’t be shared.');
  // b. GitHub can answer 404 for a moment after creating a repo
  if (made.fresh) {
    await step("The new repo isn't ready yet", async () => {
      for (let i = 0; ; i++) {
        try { return await ops.getRepo(me, rn); } catch (e) { if (e.status !== 404 || i >= 5) throw e; await sleep(1000); }
      }
    });
  }
  const shared = await sharedStore(req, res, repo);
  const message = 'Share project: ' + name;
  // c. the documents' files first (copied, so a failure leaves the originals), then the shared board
  // (items merged by id, never wiped); no time goes there
  const sharedDocs = (board.projectDocs || {})[name] || [];
  await step("Couldn't copy the documents", async () => {
    for (const d of sharedDocs) {
      const buf = d.kind === 'file' && await own.getFile(docs.docPath(d));
      if (buf) await shared.putFile(docs.docPath(d), buf, message);
    }
  });
  await step("Couldn't write the shared board", () => shared.mutateBoard(b => {
    if (!b.projects.includes(name)) b.projects.push(name);
    if (board.projectColors[name]) b.projectColors[name] = board.projectColors[name];
    if (projectStage(board, name) !== DEFAULT_STAGE) b.projectStages[name] = projectStage(board, name);
    if (board.projectPast && board.projectPast[name]) (b.projectPast || (b.projectPast = {}))[name] = board.projectPast[name];
    sharedDocs.forEach(d => {
      const cur = (b.projectDocs || (b.projectDocs = {}))[name] || (b.projectDocs[name] = []);
      if (!cur.some(x => x.id === d.id)) cur.push(d);
    });
    items.forEach(it => { if (!b.items.some(x => x.id === it.id)) b.items.push(withoutTime(it)); });
    [me, ...invites].forEach(m => { if (!b.members.some(x => sameLogin(x, m))) b.members.push(m); });
    setNoAuto(b, invites, skip);
    delete b.paused;
  }, message));
  // d. the shared archive
  await step("Couldn't write the shared archive", () => shared.mutateArchive(a => {
    archived.forEach(it => { if (!a.items.some(x => x.id === it.id)) a.items.push(withoutTime(it)); });
    if (record && !a.projects.some(p => p.name === name)) a.projects.push(record);
  }, message));
  // e. the invitation
  for (const invite of invites) await step("Couldn't invite " + invite, () => ops.addCollaborator(me, rn, invite));
  // f. my board: the project leaves, its time moves to sharedTime, the timer keeps pointing at its item
  const gone = new Set(items.map(i => i.id)), goneArch = new Set(archived.map(i => i.id));
  await step("Couldn't update your board", () => own.mutateBoard(b => {
    b.items.forEach(it => { if (gone.has(it.id) && it.time) mergeTime(b, it.id, it.time); });
    archived.forEach(it => { if (it.time) mergeTime(b, it.id, it.time); });
    if (b.timer && gone.has(b.timer.item) && !b.timer.shared) b.timer.shared = repo;
    b.items = b.items.filter(i => !gone.has(i.id));
    b.projects = b.projects.filter(p => p !== name);
    delete b.projectColors[name];
    delete b.projectStages[name];
    dropPast(b, name);
    dropDocs(b, name);
    if (!isSharedMember(b, repo)) b.shared.push({ name, repo });
  }, message));
  await Promise.all(sharedDocs.filter(d => d.kind === 'file').map(d => own.deleteFile(docs.docPath(d), message).catch(() => {}))); // the copies are safe in the shared repo
  // g. my archive, only after the time is safe in my board
  await step("Couldn't clean up your archive", () => own.mutateArchive(a => {
    a.items = a.items.filter(i => !goneArch.has(i.id));
    a.projects = a.projects.filter(p => p.name !== name);
  }, message));
  res.json({ shared: { name, repo } });
}));

// Answer GitHub refusing to let the app accept for the user: send them to accept it there.
const refused = e => e instanceof GitHubError && (e.status === 403 || e.status === 404);
const acceptManual = (res, repo) => res.status(409).json({
  error: 'GitHub needs you to accept this invitation yourself.',
  code: 'accept-manual', url: 'https://github.com/' + repo + '/invitations', repo
});

// Join with { id } (accepts the invitation) or, after accepting on github.com, with { repo }.
app.post('/api/shared/join', h(async (req, res) => {
  const { me, ops } = await sharing(req, res);
  const body = req.body || {};
  let repo;
  if (body.id !== undefined) {
    if (!/^\d{1,15}$/.test(String(body.id))) throw new HttpError(400, 'Bad invitation.');
    const inv = (await step("Couldn't load your invitations", () => inviteList(ops))).find(i => String(i.id) === String(body.id));
    if (!inv) throw new HttpError(404, 'That invitation is gone.');
    repo = inv.repo;
    try { await ops.acceptInvitation(inv.id); }
    catch (e) { if (refused(e)) return acceptManual(res, repo); await step("Couldn't accept the invitation", () => { throw e; }); }
  } else {
    repo = body.repo;
    if (typeof repo !== 'string' || !SHARED_REPO_RE.test(repo)) throw new HttpError(400, 'Bad shared project.', 'shared');
    try { await ops.getRepo(...repo.split('/')); }
    catch (e) { if (refused(e)) return acceptManual(res, repo); await step("Couldn't reach the shared project", () => { throw e; }); }
  }
  inviteCache.delete(me);
  const sb = await step("Couldn't read the shared project", async () => (await sharedStore(req, res, repo)).getBoard());
  const name = sb.projects[0];
  if (!name) throw new HttpError(409, "Couldn't read the shared project yet. Try again in a moment.");
  await req.store.mutateBoard(b => {
    if (isSharedMember(b, repo)) return;
    const lc = name.toLowerCase();
    if (b.projects.some(p => p.toLowerCase() === lc) || b.shared.some(s => s.name.toLowerCase() === lc)) {
      throw new HttpError(409, 'You already have a project called ' + name + '. Rename it first.', 'name');
    }
    b.shared.push({ name, repo });
  }, 'Join shared project: ' + name);
  res.json({ shared: { name, repo } });
}));

// Already gone counts as done.
app.post('/api/shared/decline', h(async (req, res) => {
  const { me, ops } = await sharing(req, res);
  const id = req.body && req.body.id;
  if (!/^\d{1,15}$/.test(String(id))) throw new HttpError(400, 'Bad invitation.');
  await step("Couldn't decline the invitation", async () => {
    const inv = (await inviteList(ops)).find(i => String(i.id) === String(id));
    if (inv) await ops.declineInvitation(inv.id);
  });
  inviteCache.delete(me);
  res.json({ ok: true });
}));

// The creator stops sharing; anyone else leaves. See the order notes below.
app.post('/api/shared/leave', h(async (req, res) => {
  const { me, ops } = await sharing(req, res);
  const body = req.body || {};
  const repo = typeof body.repo === 'string' ? body.repo : '';
  if (!SHARED_REPO_RE.test(repo)) throw new HttpError(400, 'Bad shared project.', 'shared');
  res.json(await leaveShared(req, res, me, ops, repo, body.titles));
}));

// Returns the JSON answer: { ok, stopped } for the owner, { ok, note? } for anyone else.
async function leaveShared(req, res, me, ops, repo, rawTitles) {
  const own = req.store;
  const ob = await own.getBoard();
  if (!isSharedMember(ob, repo)) throw new HttpError(404, "That shared project isn't on your board.", 'shared');
  const entry = ob.shared.find(s => sameLogin(s.repo, repo));
  const [owner, name] = repo.split('/');
  const store = await sharedStore(req, res, repo);

  if (sameLogin(owner, me)) {
    // Stop sharing: the other people lose access, the repo and my entry stay.
    await step("Couldn't stop sharing", async () => {
      for (const m of (await store.getBoard()).members) if (!sameLogin(m, me)) await ops.removeCollaborator(owner, name, m);
      for (const i of await ops.listRepoInvitations(owner, name)) await ops.deleteRepoInvitation(owner, name, i.id);
      await store.mutateBoard(b => { b.members = [me]; b.paused = true; }, 'Stop sharing');
    });
    return { ok: true, stopped: true };
  }

  const now = new Date().toISOString();
  const message = 'Leave shared project: ' + entry.name;
  // 1. a timer running on this repo is stopped and logged
  const sharedTime = await own.mutateBoard(b => {
    if (b.timer && b.timer.shared && sameLogin(b.timer.shared, repo)) logTimer(b, 0, '', '', now, '');
    return b.sharedTime;
  }, message);
  // 2. which items my time is on (access may already be gone: then use the titles the browser sent)
  let sb = null, sa = null;
  try { [sb, sa] = await Promise.all([store.getBoard(), store.getArchive()]); }
  catch (e) { if (!refused(e)) throw e; }
  const known = {};
  [...(sb ? sb.items : []), ...(sa ? sa.items : [])].forEach(i => { known[i.id] = i; });
  const titles = rawTitles && typeof rawTitles === 'object' && !Array.isArray(rawTitles) ? rawTitles : {};
  const copies = [];
  Object.keys(sharedTime).forEach(id => {
    const t = titles[id] && typeof titles[id] === 'object' ? titles[id] : null;
    if (!known[id] && !t) return; // not an item of this shared project
    const base = known[id] ? withoutTime(known[id]) : {
      id, title: oneLine(t.title, 200) || 'Shared item', project: oneLine(t.project, 80) || entry.name, status: 'open'
    };
    delete base.subtasks; delete base.snippets; // steps and snippet links aren't mine to keep
    copies.push({ ...base, time: sharedTime[id], archivedAt: now });
  });
  // 3. archived copies in my own archive (a retry doesn't add them twice)
  await own.mutateArchive(a => {
    copies.forEach(c => { if (!a.items.some(x => x.id === c.id)) a.items.push(c); });
  }, message);
  // 4. my board: that time and the shared entry go
  await own.mutateBoard(b => {
    copies.forEach(c => {
      const done = new Set(c.time.map(e => e.id));
      const left = (b.sharedTime[c.id] || []).filter(e => !done.has(e.id));
      if (left.length) b.sharedTime[c.id] = left; else delete b.sharedTime[c.id];
    });
    b.shared = b.shared.filter(s => !sameLogin(s.repo, repo));
  }, message);
  // 5. out of the shared project. Best effort from here: my side is already done.
  try { await store.mutateBoard(b => { b.members = b.members.filter(m => !sameLogin(m, me)); setNoAuto(b, [], [me]); }, 'Leave'); } catch (_) { /* may be gone already */ }
  let note;
  try { await ops.removeCollaborator(owner, name, me); }
  catch (e) {
    if (!(e instanceof GitHubError)) throw e;
    note = "You've left, but GitHub kept you on the repo's collaborator list. You can remove yourself at https://github.com/" + repo + ".";
  }
  return note ? { ok: true, note } : { ok: true };
}

/* ---------- units ---------- */

// Only the unit store's own failures (GitHub or disk) are turned into an answer here.
async function unitsDo(fn) {
  try { return await fn(); }
  catch (e) {
    if (!(e instanceof GitHubError)) throw e;
    throw new HttpError(e.network ? 503 : 502, 'Couldn’t reach the unit list: ' + e.message, e.network ? 'network' : undefined);
  }
}
// Roles. Admin = ADMIN_USERS (local mode: 'me' unless the variable is set, even to nothing). SE or Agent is picked once.
const adminList = () => { const v = process.env.ADMIN_USERS; return (v === undefined ? (MODE === 'local' ? 'me' : '') : v).split(',').map(x => x.trim().toLowerCase()).filter(Boolean); };
const isAdmin = login => adminList().includes(String(login).toLowerCase());
const roleOf = (data, login) => isAdmin(login) ? 'admin' : data.people[String(login).toLowerCase()] || null;
// Only SE and Admin pass. With units off there are no roles, so nothing is checked.
function needSE(data, me, what) {
  const r = roleOf(data, me);
  if (!r) throw new HttpError(400, 'Choose your role (SE or Agent) first.', 'no-role');
  if (r === 'agent') throw new HttpError(403, 'Only SEs and Admins can ' + what + '.', 'role');
}
async function seCheck(req, res, what) {
  if (!unitsStore()) return;
  const { me } = await sharing(req, res);
  needSE(await unitsDo(() => unitsStore().read()), me, what);
}
const unitView = u => ({ id: u.id, name: u.name, char: u.char, members: u.members, ...(u.badges ? { badges: u.badges } : {}) });
const inUnit = (u, login) => u.members.some(m => sameLogin(m, login));

async function myUnit(me) {
  return (await unitsDo(() => unitsStore().read())).units.find(u => inUnit(u, me)) || null;
}

// For /api/session: best effort, a failure reads as "no unit".
async function unitFields(me) {
  if (!unitsStore()) return { units: false, unit: null, role: null };
  try {
    const d = await unitsDo(() => unitsStore().read()), u = d.units.find(x => inUnit(x, me));
    return { units: true, unit: u ? unitView(u) : null, role: roleOf(d, me) };
  } catch (_) { return { units: true, unit: null, role: isAdmin(me) ? 'admin' : null }; }
}

// Signed-in user + the unit store (503 when units are off).
async function unitsCtx(req, res) {
  const store = unitsStore();
  if (!store) throw new HttpError(503, 'Units aren’t set up on this server yet.', 'units-off');
  return { ...await sharing(req, res), store };
}

// Invite the logins who aren't members of my shared repo yet and add them (the project is un-paused).
// Invite first, record after: a failed try is simply repeated. Returns who was new.
// Explicitly chosen logins come off noAuto; skip goes on it.
function setNoAuto(b, chosen, skip) {
  const list = (b.noAuto || []).filter(l => !chosen.some(c => sameLogin(c, l)));
  skip.forEach(l => { if (!list.some(x => sameLogin(x, l))) list.push(l); });
  if (list.length) b.noAuto = list; else delete b.noAuto;
}

async function addMembers(req, res, ops, repo, logins, message, skip = []) {
  const [owner, name] = repo.split('/');
  const store = await sharedStore(req, res, repo);
  const board = await step("Couldn't read the shared project", () => store.getBoard());
  const fresh = logins.filter(l => !board.members.some(m => sameLogin(m, l)));
  for (const l of fresh) await step("Couldn't invite " + l, () => ops.addCollaborator(owner, name, l));
  await step("Couldn't write the shared board", () => store.mutateBoard(b => {
    fresh.forEach(l => { if (!b.members.some(m => sameLogin(m, l))) b.members.push(l); });
    setNoAuto(b, logins, skip);
    delete b.paused;
  }, message));
  return fresh;
}

const taken = (list, self, pick, test) => list.find(u => u.id !== self && test(pick(u)));
// The refusals every create / rename / character change shares.
function nameFree(data, name, self) {
  if (taken(data.units, self, u => u.name.toLowerCase(), n => n === name.toLowerCase())) throw new HttpError(409, 'There’s already a unit called ' + name + '.', 'name');
}
function charFree(data, char, self) {
  const o = taken(data.units, self, u => units.charKey(u.char), k => k === units.charKey(char));
  if (o) throw new HttpError(409, 'That character belongs to ' + o.name + '. Change one part to make it yours.', 'char');
}
const bodyName = body => units.cleanName(body.name) || (() => { throw new HttpError(400, 'Give the unit a name (1 to 40 characters, one line).'); })();
const bodyChar = body => units.cleanChar(body.char) || (() => { throw new HttpError(400, 'Pick a valid character.'); })();
const noUnit = () => new HttpError(404, 'You’re not in a unit.', 'no-unit');

app.get('/api/units', h(async (req, res) => {
  if (!unitsStore()) return res.json({ enabled: false, units: [], mine: null, people: {}, admins: [] });
  const { me, store } = await unitsCtx(req, res);
  const d = await unitsDo(() => store.read()), list = d.units;
  res.json({ enabled: true, units: list.map(unitView), mine: (list.find(u => inUnit(u, me)) || {}).id || null, people: d.people, admins: adminList() });
}));

// Set my own role (once), or, as an Admin, anyone's.
app.post('/api/units/role', h(async (req, res) => {
  const { me, store } = await unitsCtx(req, res);
  const body = req.body || {}, role = body.role;
  if (!units.ROLES.includes(role)) throw new HttpError(400, 'Pick SE or Agent.');
  const other = body.login !== undefined;
  if (other && !isAdmin(me)) throw new HttpError(403, 'Only Admins can change someone else’s role.', 'role');
  const who = other ? body.login : me;
  if (typeof who !== 'string' || !LOGIN_RE.test(who)) throw new HttpError(400, 'Enter a valid GitHub username.');
  if (isAdmin(who)) throw new HttpError(400, 'Admins can’t take another role.', 'role');
  const key = who.toLowerCase();
  await unitsDo(() => store.mutate(d => {
    if (!other && d.people[key]) throw new HttpError(409, 'You already chose your role. An Admin can change it.', 'role-set');
    d.people[key] = role;
  }, 'Set role: ' + key + ' ' + role));
  res.json({ ok: true, login: key, role });
}));

app.post('/api/units', h(async (req, res) => {
  const { me, store } = await unitsCtx(req, res);
  const body = req.body || {}, name = bodyName(body), char = bodyChar(body);
  const unit = await unitsDo(() => store.mutate(d => {
    needSE(d, me, 'create a unit');
    const mine = d.units.find(u => inUnit(u, me));
    if (mine) throw new HttpError(409, 'You’re already in ' + mine.name + '. Leave it first.', 'in-unit');
    nameFree(d, name); charFree(d, char);
    const u = { id: units.newId(), name, char, members: [me], createdBy: me, createdAt: new Date().toISOString() };
    d.units.push(u);
    return u;
  }, 'Create unit: ' + name));
  res.json({ unit: unitView(unit) });
}));

app.post('/api/units/join', h(async (req, res) => {
  const { me, store } = await unitsCtx(req, res);
  const id = req.body && req.body.id;
  const unit = await unitsDo(() => store.mutate(d => {
    if (!roleOf(d, me)) throw new HttpError(400, 'Choose your role (SE or Agent) first.', 'no-role');
    const mine = d.units.find(u => inUnit(u, me));
    if (mine) throw new HttpError(409, 'You’re already in ' + mine.name + '. Leave it first.', 'in-unit');
    const u = d.units.find(x => x.id === id);
    if (!u) throw new HttpError(404, 'That unit is gone.', 'gone');
    u.members.push(me);
    return u;
  }, 'Join unit (' + me + ')'));
  res.json({ unit: unitView(unit) });
}));

app.post('/api/units/rename', h(async (req, res) => {
  const { me, store } = await unitsCtx(req, res);
  const name = bodyName(req.body || {});
  const unit = await unitsDo(() => store.mutate(d => {
    needSE(d, me, 'rename the unit');
    const u = d.units.find(x => inUnit(x, me));
    if (!u) throw noUnit();
    nameFree(d, name, u.id);
    u.name = name;
    return u;
  }, 'Rename unit: ' + name));
  res.json({ unit: unitView(unit) });
}));

app.post('/api/units/character', h(async (req, res) => {
  const { me, store } = await unitsCtx(req, res);
  const char = bodyChar(req.body || {});
  const unit = await unitsDo(() => store.mutate(d => {
    needSE(d, me, 'change the unit’s character');
    const u = d.units.find(x => inUnit(x, me));
    if (!u) throw noUnit();
    charFree(d, char, u.id);
    u.char = char;
    return u;
  }, 'Change character (' + me + ')'));
  res.json({ unit: unitView(unit) });
}));

// Leave my unit, and the shared projects of its members that I had joined. Projects I own stay shared.
app.post('/api/units/leave', h(async (req, res) => {
  const { me, ops, store } = await unitsCtx(req, res);
  const unit = await unitsDo(() => store.mutate(d => {
    const u = d.units.find(x => inUnit(x, me));
    if (!u) throw noUnit();
    const snapshot = { ...u, members: [...u.members] };
    u.members = u.members.filter(m => !sameLogin(m, me));
    d.units = d.units.filter(x => x.members.length);
    return snapshot;
  }, 'Leave unit (' + me + ')'));
  const board = await req.store.getBoard();
  const out = { ok: true, left: [], kept: [], failed: [] };
  for (const s of board.shared) {
    const owner = s.repo.split('/')[0];
    if (sameLogin(owner, me)) {
      try {
        const b = await (await sharedStore(req, res, s.repo)).getBoard();
        if (b.paused || !b.members.some(m => !sameLogin(m, me))) continue; // not shared with anyone right now
      } catch (_) { /* unreadable: say it stays */ }
      out.kept.push(s.name);
    } else if (inUnit(unit, owner)) {
      try { await leaveShared(req, res, me, ops, s.repo, {}); out.left.push(s.name); }
      catch (e) { out.failed.push({ name: s.name, error: e.message }); }
    }
  }
  res.json(out);
}));

// Called by the browser on load: invite people who joined my unit since to my shared projects.
const unitSyncAt = new Map(); // login -> last run
app.post('/api/units/sync', h(async (req, res) => {
  const { me, ops } = await unitsCtx(req, res);
  const gap = app.locals.unitsSyncMs !== undefined ? app.locals.unitsSyncMs : 10 * 60 * 1000;
  const invited = [];
  if (Date.now() - (unitSyncAt.get(me) || 0) < gap) return res.json({ invited });
  unitSyncAt.set(me, Date.now());
  const unit = await myUnit(me);
  if (!unit) return res.json({ invited });
  const others = unit.members.filter(m => !sameLogin(m, me));
  for (const s of (await req.store.getBoard()).shared) {
    if (!sameLogin(s.repo.split('/')[0], me) || !others.length) continue;
    try {
      const b = await (await sharedStore(req, res, s.repo)).getBoard();
      const want = others.filter(l => !(b.noAuto || []).some(n => sameLogin(n, l)));
      if (b.paused || !want.some(l => !b.members.some(m => sameLogin(m, l)))) continue;
      (await addMembers(req, res, ops, s.repo, want, 'Add unit members: ' + s.name)).forEach(login => invited.push({ project: s.name, login }));
    } catch (_) { /* best effort: the next load tries again */ }
  }
  res.json({ invited });
}));

/* ---------- race ---------- */

// Admin starts and ends races. A race counts projects closed from its "from" (the previous race's end, or its own start
// for the first race) up to its end. Ended: the final standings are frozen on the race and the top 3 get badges.
const curRace = d => d.race && d.race.list.find(r => r.id === d.race.current) || null;
const needAdmin = (me, what) => { if (!isAdmin(me)) throw new HttpError(403, 'Only Admins can ' + what + '.', 'role'); };
const h1 = m => Math.round(m / 6) / 10;
const raceEvent = (race, kind, unit) => { race.events = (race.events || []).concat({ at: new Date().toISOString(), kind, ...(unit ? { unit } : {}) }).slice(-units.MAX_EVENTS); };
// The unit(s) with the most points (above 0) in a race, as a comparable string ('' = nobody yet).
const leaders = (d, r) => {
  const t = raceTotals(d, r).filter(u => u.points > 0), top = Math.max(0, ...t.map(u => u.points));
  return t.filter(u => u.points === top).map(u => u.id).sort().join(',');
};
// Unit totals of a race's records (never per person).
function raceTotals(d, race) {
  const recs = Object.values(race.records);
  return d.units.map(u => {
    const mine = recs.filter(r => r.unit === u.id);
    const carried = mine.reduce((n, r) => n + r.past, 0);
    const mins = mine.reduce((n, r) => n + r.past + Object.values(r.hours).reduce((a, b) => a + b, 0), 0);
    return { id: u.id, name: u.name, char: u.char, projects: mine.length, hours: h1(mins), carried: h1(carried), points: Math.round(mins / 60) / 100 };
  });
}

app.post('/api/race/start', h(async (req, res) => {
  const { me, store } = await unitsCtx(req, res);
  needAdmin(me, 'start a race');
  await unitsDo(() => store.mutate(d => {
    const prev = curRace(d);
    if (prev && !prev.endedAt) throw new HttpError(409, 'A race is already running.', 'running');
    const now = new Date().toISOString(), year = new Date(now).getFullYear();
    const same = d.race ? d.race.list.filter(r => r.year === year).length : 0;
    const race = d.race || (d.race = { current: null, updatedAt: null, list: [] });
    const r = { id: units.newRaceId(), name: 'Race ' + year + (same ? ' #' + (same + 1) : ''), year, startedAt: now, from: prev ? prev.endedAt : now, endedAt: null, records: {}, final: null };
    race.list.push(r); race.current = r.id; race.updatedAt = now;
    raceEvent(race, 'start');
  }, 'Start race'));
  res.json({ ok: true });
}));

app.post('/api/race/end', h(async (req, res) => {
  const { me, store } = await unitsCtx(req, res);
  needAdmin(me, 'end the race');
  await unitsDo(() => store.mutate(d => {
    const r = curRace(d);
    if (!r) throw new HttpError(409, 'There’s no race to end.', 'no-race');
    if (r.endedAt) return; // already ended: nothing to do
    const now = new Date().toISOString();
    const list = raceTotals(d, r).sort((a, b) => b.points - a.points);
    list.forEach(u => {
      const place = 1 + list.filter(o => o.points > u.points).length;
      if (u.points > 0 && place <= 3) {
        u.place = place;
        const unit = d.units.find(x => x.id === u.id);
        (unit.badges || (unit.badges = [])).push({ race: r.id, year: r.year, place });
      }
    });
    r.final = list; r.endedAt = now; d.race.updatedAt = now;
    raceEvent(d.race, 'end');
  }, 'End race'));
  res.json({ ok: true });
}));

// Called by the browser on load: put my minutes on the running race's closed projects into the race data.
// shortcut: time I had on a shared project I later LEFT (it became archived copies) isn't reported; upgrade by also reading my own archive's copies.
app.post('/api/race/report', h(async (req, res) => {
  if (!unitsStore()) return res.json({ ok: true, enabled: false });
  const { me, store } = await unitsCtx(req, res);
  const d0 = await unitsDo(() => store.read()), cur = curRace(d0);
  if (!cur || cur.endedAt) return res.json({ ok: true }); // no race running: nothing counts
  const from = Date.parse(cur.from);
  const closedNow = p => !!p.closedAt && Date.parse(p.closedAt) >= from;
  // Rounded like the Timesheet and the company system: per item, day and category.
  const sum = items => items.reduce((n, i) => n + itemRounded(i.time), 0);
  const role = roleOf(d0, me);
  const board = await req.store.getBoard();
  const found = {}; // key -> what I know about the project
  if (role === 'se' || role === 'admin') {
    const a = await req.store.getArchive();
    a.projects.filter(closedNow).forEach(p => {
      found[me + '/' + p.name] = { name: p.name, owner: me, closedAt: p.closedAt, past: p.past ? p.past.mins : 0, mins: sum(a.items.filter(i => i.project === p.name)) };
    });
  }
  const read = []; // shared repos I could read: closed or not, I know the truth about them
  for (const s of board.shared) {
    let a;
    try { a = await (await sharedStore(req, res, s.repo)).getArchive(); } catch (_) { continue; } // unreachable now: leave its record alone
    read.push(s.repo);
    a.projects.filter(closedNow).forEach(p => {
      const mine = a.items.filter(i => i.project === p.name).map(i => ({ time: board.sharedTime[i.id] }));
      found[s.repo] = { name: p.name, owner: s.repo.split('/')[0], closedAt: p.closedAt, past: p.past ? p.past.mins : 0, mins: sum(mine) };
    });
  }
  await unitsDo(() => store.mutate(d => {
    const r = curRace(d);
    if (!r || r.id !== cur.id || r.endedAt) return; // it ended meanwhile
    const yr = r.records, before = JSON.stringify(yr), leadBefore = leaders(d, r);
    Object.keys(found).forEach(key => {
      const f = found[key];
      const rec = yr[key] || (yr[key] = { name: f.name, owner: f.owner, unit: null, closedAt: f.closedAt, past: 0, hours: {} });
      if (!rec.unit) { const u = d.units.find(x => inUnit(x, f.owner)); rec.unit = u ? u.id : null; } // fixed once it has one
      rec.name = f.name; rec.closedAt = f.closedAt; rec.past = f.past;
      if (f.mins || rec.hours[me] !== undefined) rec.hours[me] = f.mins;
    });
    Object.keys(yr).forEach(key => {
      const shared = SHARED_REPO_RE.test(key);
      if (!(key in found) && (shared ? read.includes(key) : key.startsWith(me + '/'))) delete yr[key];
    });
    if (JSON.stringify(yr) !== before) d.race.updatedAt = new Date().toISOString();
    const lead = leaders(d, r);
    if (lead && lead !== leadBefore) raceEvent(d.race, 'lead', lead.split(',')[0]);
  }, 'Race report (' + me + ')'));
  res.json({ ok: true });
}));

// Unit totals only, never per person. Ended: the frozen final standings, with places.
app.get('/api/race', h(async (req, res) => {
  if (!unitsStore()) return res.json({ enabled: false, state: 'none', race: null, updatedAt: null, mine: null, admin: false, units: [] });
  const { me, store } = await unitsCtx(req, res);
  const d = await unitsDo(() => store.read());
  const r = curRace(d);
  const list = !r ? raceTotals(d, { records: {} }) : r.endedAt ? r.final : raceTotals(d, r);
  res.json({
    enabled: true, state: !r ? 'none' : r.endedAt ? 'ended' : 'running',
    race: r ? { id: r.id, name: r.name, year: r.year, startedAt: r.startedAt, endedAt: r.endedAt } : null,
    updatedAt: d.race ? d.race.updatedAt : null, eventAt: d.race && d.race.events ? d.race.events[d.race.events.length - 1].at : null, mine: (d.units.find(u => inUnit(u, me)) || {}).id || null, admin: isAdmin(me),
    units: list.map(u => ({ ...u, badges: (d.units.find(x => x.id === u.id) || {}).badges || [] }))
  });
}));

/* ---------- snippets API ---------- */

function snippetId(req) {
  const id = String(req.params.id || '');
  if (!SNIPPET_ID_RE.test(id)) throw new HttpError(400, 'Bad snippet id.');
  return id;
}

app.get('/api/snippets', h(async (req, res) => {
  const list = await req.store.listSnippets();
  list.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  res.json(list);
}));

app.post('/api/snippets', h(async (req, res) => {
  const body = req.body || {};
  if (!oneLine(body.title, 120)) throw new HttpError(400, 'Title required.');
  const s = sanitizeSnippet(body, null);
  // A retried add whose first attempt went through: keep what's saved.
  const existing = await req.store.getSnippet(s.id);
  if (existing) return res.json(existing.snippet);
  await req.store.putSnippet(s, null, 'Add snippet: ' + s.title);
  res.json(s);
}));

app.patch('/api/snippets/:id', h(async (req, res) => {
  const id = snippetId(req);
  const found = await req.store.getSnippet(id);
  if (!found) throw new HttpError(404, 'Snippet not found.');
  const s = sanitizeSnippet(req.body || {}, found.snippet);
  s.id = id;
  if (!s.title) throw new HttpError(400, 'Title required.');
  await req.store.putSnippet(s, found.version, 'Update snippet: ' + s.title);
  res.json(s);
}));

app.delete('/api/snippets/:id', h(async (req, res) => {
  const id = snippetId(req);
  // Already gone counts as done, so a retried delete doesn't fail.
  await req.store.deleteSnippet(id, 'Delete snippet: ' + id);
  res.json({ ok: true });
}));

/* ---------- errors ---------- */

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  if (err instanceof GitHubError) {
    // Already logged (one line) where the retries ran out.
    if (err.network) return res.status(503).json({ error: err.message, code: 'network' });
    if (err.status === 401) {
      if (MODE === 'github') clearSession(res);
      return res.status(401).json({ error: 'Your GitHub session expired. Sign in again.', code: 'auth' });
    }
    if (req.sharedRepo && (err.status === 403 || err.status === 404)) {
      return res.status(403).json({ error: "You can't reach the shared project right now (it may have been unshared).", code: 'shared' });
    }
    if (err.status === 403 || err.status === 404) {
      return res.status(409).json({
        error: 'Can\'t write to your ' + DATA_REPO + ' repo. Check it exists and the app is installed on it.',
        code: 'setup'
      });
    }
    if (err.status === 409) return res.status(409).json({ error: err.message });
    console.error('GitHub error:', err.status, err.message);
    return res.status(502).json({ error: 'GitHub error: ' + err.message });
  }
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'That’s too big. Uploads are limited to 25 MB.', code: 'too-big' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

/* ---------- boot ---------- */

// Only listen when run directly, so tests can require the app.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log('');
    console.log('  Flightdeck is running.');
    console.log('  Open     ->  ' + BASE_URL);
    if (MODE === 'local') {
      console.log('  Storage  ->  local files in ' + DATA_DIR);
      console.log('               (set GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET to store in GitHub instead)');
    } else {
      console.log('  Storage  ->  GitHub: each user\'s private "' + DATA_REPO + '" repo');
      console.log('  Callback ->  ' + REDIRECT_URI + '   (must match your GitHub App settings)');
    }
    console.log('');
    console.log('  Press Ctrl+C here to stop the server.');
    console.log('');
  });
}

module.exports = app;
