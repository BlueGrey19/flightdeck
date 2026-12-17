/**
 * Data model shared by both storage backends (local disk and GitHub repo):
 * board shape, item + snippet validation, and the snippet file format.
 */

const { CATS: TIME_CATS, lastCat } = require('../public/timeutil');
const { cleanDocs } = require('./docs');

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/* ---------- board ---------- */

const PRIOS = ['critical', 'high', 'medium', 'low'];
const STATUSES = ['open', 'doing', 'testing', 'blocked', 'done'];
// Preset accent colours a project can use. Stored by name (not hex) so the
// front end can pick a shade that reads well in both light and dark mode.
// No entry = the default purple.
const PROJECT_COLORS = ['blue', 'cyan', 'teal', 'green', 'lime', 'amber', 'orange', 'rose', 'pink', 'slate'];

// Every project moves through the same stages. The activities are the groups
// suggested for items in that stage.
const STAGES = [
  { k: 'discovery', name: 'Discovery', acts: ['Scoping', 'Scoping Meeting', 'Solution Presentation'] },
  { k: 'implementation', name: 'Implementation', acts: ['Development', 'Configuration'] },
  { k: 'golive', name: 'Go Live', acts: ['Training', 'Customer Testing', 'Defect Resolution'] },
  { k: 'acceptance', name: 'Acceptance', acts: ['Final Review', 'Project Closure'] },
  { k: 'hypercare', name: 'Hypercare', acts: ['User Onboarding', 'Support Takeover'] }
];
const STAGE_KEYS = STAGES.map(s => s.k);
// Projects with no stage entry (all the older ones) sit here; new projects start in Discovery.
const DEFAULT_STAGE = 'implementation';

// The built-in project for in-house work (admin, research, webinars...): always on
// the board, listed first, can't be closed or removed, and has no stages.
const IN_HOUSE = 'In-house';
// In-house items are grouped by category instead of priority (item.cat); 'admin' is the default.
const INHOUSE_CATS = ['admin', 'meetings', 'training', 'internal'];

// A project's current stage; no entry means the default one.
function projectStage(board, name) {
  const k = board.projectStages && board.projectStages[name];
  return STAGE_KEYS.includes(k) ? k : DEFAULT_STAGE;
}

// An item's stage: its own, or else its project's current one ('' without a project).
function effectiveStage(board, item) {
  if (!item.project || item.project === IN_HOUSE) return '';
  return STAGE_KEYS.includes(item.stage) ? item.stage : projectStage(board, item.project);
}

// board.timer = { item: <item id>, start: <ISO>, id: <entry id it becomes when stopped> }
function cleanTimer(t) {
  if (!t || typeof t !== 'object' || typeof t.item !== 'string' || !t.item) return null;
  if (typeof t.id !== 'string' || !TIME_ID_RE.test(t.id)) return null;
  const start = cleanIso(t.start);
  if (!start) return null;
  const out = { item: t.item, start, id: t.id };
  if (typeof t.shared === 'string' && SHARED_REPO_RE.test(t.shared)) out.shared = t.shared; // timer on a shared item
  return out;
}

// A shared project's repo: <creator>/triage-shared-<slug>.
const SHARED_REPO_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/triage-shared-[a-z0-9][a-z0-9-]{0,59}$/;

// A GitHub login (also used for the people a shared project is shared with).
const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const MAX_LOG = 50; // changes remembered per shared board

function isSharedMember(board, repo) {
  const r = String(repo).toLowerCase();
  return !!board && Array.isArray(board.shared) && board.shared.some(s => s.repo.toLowerCase() === r);
}

function cleanIso(v) {
  if (typeof v !== 'string') return '';
  const ms = Date.parse(v);
  return isNaN(ms) ? '' : new Date(ms).toISOString();
}

function emptyBoard() {
  return { projects: [], projectColors: {}, items: [], updatedAt: null };
}

// Time spent on a project before Flightdeck: { mins (whole, 1..6000000), note (one line, may be '') } or null.
const MAX_PAST_MINS = 100000 * 60;
// A Zoho Sprints ID: 6 to 25 digits, or '' when it isn't one.
function cleanSprintsId(v) {
  const t = typeof v === 'string' ? v.trim() : '';
  return /^\d{6,25}$/.test(t) ? t : '';
}

function cleanPast(v) {
  if (!v || typeof v !== 'object' || !Number.isInteger(v.mins) || v.mins < 1 || v.mins > MAX_PAST_MINS) return null;
  return { mins: v.mins, note: oneLine(v.note, 200) };
}

// '' (or anything unknown) means "use the default colour".
function cleanProjectColor(v) {
  return PROJECT_COLORS.includes(v) ? v : '';
}

// Defensive defaults so an older / hand-edited board still loads.
// opts.shared: the board of a shared project: no In-house and none of the own-board-only fields.
function normalizeBoard(b, opts) {
  const shared = !!(opts && opts.shared);
  if (!b || typeof b !== 'object') b = emptyBoard();
  if (!Array.isArray(b.projects)) b.projects = [];
  if (!Array.isArray(b.items)) b.items = [];
  b.projects = shared ? b.projects.filter(p => p !== IN_HOUSE) : [IN_HOUSE].concat(b.projects.filter(p => p !== IN_HOUSE));
  // Keep only valid colours for projects that still exist.
  const colors = b.projectColors && typeof b.projectColors === 'object' ? b.projectColors : {};
  b.projectColors = {};
  b.projects.forEach(p => {
    const c = cleanProjectColor(colors[p]);
    if (c) b.projectColors[p] = c;
  });
  // Same for stages; 'implementation' is the default, so only the others are kept.
  const stages = b.projectStages && typeof b.projectStages === 'object' ? b.projectStages : {};
  b.projectStages = {};
  b.projects.forEach(p => {
    if (p !== IN_HOUSE && STAGE_KEYS.includes(stages[p])) b.projectStages[p] = stages[p];
  });
  delete b.companyLog;
  // Hours before Flightdeck: { project: { mins, note } }.
  const past = b.projectPast && typeof b.projectPast === 'object' && !Array.isArray(b.projectPast) ? b.projectPast : {};
  delete b.projectPast;
  b.projects.forEach(p => {
    const c = p !== IN_HOUSE && cleanPast(past[p]);
    if (c) (b.projectPast || (b.projectPast = {}))[p] = c;
  });
  // Zoho Sprints project IDs (admin only): { project: digits }.
  const sprints = b.projectSprints && typeof b.projectSprints === 'object' && !Array.isArray(b.projectSprints) ? b.projectSprints : {};
  delete b.projectSprints;
  b.projects.forEach(p => {
    const v = cleanSprintsId(sprints[p]);
    if (v) (b.projectSprints || (b.projectSprints = {}))[p] = v;
  });
  // Documents (uploaded files and links): { project: [doc] }.
  const docs = b.projectDocs && typeof b.projectDocs === 'object' && !Array.isArray(b.projectDocs) ? b.projectDocs : {};
  delete b.projectDocs;
  b.projects.forEach(p => {
    const c = p !== IN_HOUSE ? cleanDocs(docs[p]) : [];
    if (c.length) (b.projectDocs || (b.projectDocs = {}))[p] = c;
  });
  b.projectOrder = cleanOrder(b.projectOrder);
  if (shared) {
    ['projectOrder', 'projectSprints', 'coTicks', 'daysOff', 'timer', 'shared', 'sharedTime', 'seen'].forEach(k => delete b[k]);
    // Who changed the board and when, for the "new changes" dots (stamped by the server): [{ at, by }], newest last.
    const log = (Array.isArray(b.log) ? b.log : []).map(e => {
      const at = e && cleanIso(e.at);
      return at && typeof e.by === 'string' && LOGIN_RE.test(e.by) ? { at, by: e.by } : null;
    }).filter(Boolean).slice(-MAX_LOG);
    if (log.length) b.log = log; else delete b.log;
    // Who the project is shared with (logins): [creator, invitee].
    const logins = list => {
      const seen = new Set();
      return (Array.isArray(list) ? list : []).filter(m => {
        const k = typeof m === 'string' && LOGIN_RE.test(m) && m.toLowerCase();
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    };
    b.members = logins(b.members);
    // Unit members left out when sharing, or who left: /api/units/sync doesn't invite them back.
    b.noAuto = logins(b.noAuto);
    if (!b.noAuto.length) delete b.noAuto;
    // The owner stopped sharing: the people who were invited are not asked back (see /api/units/sync).
    if (b.paused === true) b.paused = true; else delete b.paused;
    return b;
  }
  // Company-system ticks on project day totals: { 'YYYY-MM-DD': { project: minutes } }. companyLog is gone.
  const ticks = b.coTicks && typeof b.coTicks === 'object' && !Array.isArray(b.coTicks) ? b.coTicks : {};
  b.coTicks = {};
  Object.keys(ticks).sort().forEach(d => {
    const day = ticks[d];
    if (!validDay(d) || !day || typeof day !== 'object' || Array.isArray(day)) return;
    const clean = {};
    Object.keys(day).forEach(p => { const n = p.trim(); if (n && n.length <= 200 && validMins(day[p])) clean[n] = day[p]; });
    if (Object.keys(clean).length) b.coTicks[d] = clean;
  });
  // My own leave, sick days and one-off public holidays (weekdays only): { 'YYYY-MM-DD': 'leave'|'sick'|'holiday' }.
  const off = b.daysOff && typeof b.daysOff === 'object' && !Array.isArray(b.daysOff) ? b.daysOff : {};
  delete b.daysOff;
  Object.keys(off).sort().forEach(d => {
    const w = validDay(d) && new Date(d + 'T12:00:00Z').getUTCDay();
    if (w >= 1 && w <= 5 && DAY_OFF_KINDS.includes(off[d])) (b.daysOff || (b.daysOff = {}))[d] = off[d];
  });
  // Shared projects this board belongs to: [{ name, repo }].
  const seenRepo = new Set(), seenName = new Set();
  b.shared = (Array.isArray(b.shared) ? b.shared : []).reduce((out, s) => {
    const name = s && typeof s.name === 'string' ? s.name.trim() : '';
    if (!name || name.length > 200 || name === IN_HOUSE || typeof s.repo !== 'string' || !SHARED_REPO_RE.test(s.repo)) return out;
    const r = s.repo.toLowerCase(), n = name.toLowerCase();
    if (seenRepo.has(r) || seenName.has(n)) return out;
    seenRepo.add(r); seenName.add(n);
    out.push({ name, repo: s.repo });
    return out;
  }, []);
  // When I last opened each shared project, and the Race page: { '<owner>/<repo>' or 'race': ISO }.
  const sn = b.seen && typeof b.seen === 'object' && !Array.isArray(b.seen) ? b.seen : {};
  delete b.seen;
  Object.keys(sn).slice(0, 100).forEach(k => {
    const at = (k === 'race' || SHARED_REPO_RE.test(k)) && cleanIso(sn[k]);
    if (at) (b.seen || (b.seen = {}))[k] = at;
  });
  // My private time on shared items: { itemId: [entry] }.
  const st = b.sharedTime && typeof b.sharedTime === 'object' && !Array.isArray(b.sharedTime) ? b.sharedTime : {};
  b.sharedTime = {};
  Object.keys(st).forEach(id => {
    if (!ITEM_ID_RE.test(id) || !Array.isArray(st[id])) return;
    const seen = new Set();
    const list = [];
    st[id].forEach(raw => {
      const e = raw && typeof raw === 'object' ? sanitizeTimeEntry(raw, null) : null;
      if (!e || seen.has(e.id) || list.length >= MAX_TIME_ENTRIES) return;
      seen.add(e.id);
      list.push(e);
    });
    if (list.length) b.sharedTime[id] = list;
  });
  // The running timer: kept only when it's well-formed and its item is on the board
  // (or, for a shared item, its repo is one of mine).
  const timer = cleanTimer(b.timer);
  if (timer && (timer.shared ? isSharedMember(b, timer.shared) : b.items.some(i => i && i.id === timer.item))) b.timer = timer;
  else delete b.timer;
  return b;
}

function newId() {
  return 'i-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
}

// The browser makes the id for a new item, so it can show (and keep changing)
// the item before it's saved. Anything that doesn't look like ours is replaced.
const ITEM_ID_RE = /^i-[a-z0-9]{1,16}-[a-z0-9]{1,16}$/;

function cleanStr(v, max) {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, max || 200);
}

function oneLine(v, max) {
  return cleanStr(typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ') : v, max);
}

// A person's own project order: names (shared ones too), trimmed, no empties or case-insensitive repeats.
const MAX_ORDER = 500;
function cleanOrder(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, MAX_ORDER).map(n => oneLine(n, 80)).filter(n => {
    const k = n.toLowerCase();
    if (!n || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Checklist steps on an item. Ids are made in the browser, like item ids.
const SUBTASK_ID_RE = /^s-[a-z0-9]{1,16}-[a-z0-9]{1,16}$/;
const MAX_SUBTASKS = 50;

// Time entries on an item (item.time). Ids are made in the browser, like step ids.
const TIME_ID_RE = /^t-[a-z0-9]{1,16}-[a-z0-9]{1,16}$/;
const MAX_TIME_ENTRIES = 500;
const MAX_ENTRY_MINS = 1440;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_OFF_KINDS = ['leave', 'sick', 'holiday'];

function validDay(v) {
  const m = typeof v === 'string' && DAY_RE.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function validMins(v) {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_ENTRY_MINS;
}

// Snippets linked to an item (item.snippets = [snippet id, ...]).
const MAX_SNIPPET_LINKS = 20;

function sanitizeSubtask(raw, existing) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const st = existing ? { ...existing } : {
    id: typeof raw.id === 'string' && SUBTASK_ID_RE.test(raw.id) ? raw.id
      : 's-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    text: '',
    done: false
  };
  if ('text' in raw) st.text = oneLine(raw.text, 200);
  if ('done' in raw) st.done = !!raw.done;
  st.done = !!st.done;
  return st;
}

// A time entry { id, day, mins, note?, start? }. Returns null when day or mins
// (the ones sent) are invalid. With `existing`, only the fields sent change, and
// id and start never do.
function sanitizeTimeEntry(raw, existing) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const e = existing ? { ...existing } : {
    id: typeof raw.id === 'string' && TIME_ID_RE.test(raw.id) ? raw.id
      : 't-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
  };
  if (!existing || 'day' in raw) {
    if (!validDay(raw.day)) return null;
    e.day = raw.day;
  }
  if (!existing || 'mins' in raw) {
    if (!validMins(raw.mins)) return null;
    e.mins = raw.mins;
  }
  // An unknown category is ignored (an edit keeps the old one; a new entry gets its item's default).
  if ('cat' in raw && TIME_CATS.includes(raw.cat)) e.cat = raw.cat;
  if ('note' in raw) {
    const note = oneLine(raw.note, 200);
    if (note) e.note = note; else delete e.note;
  }
  if (!existing) {
    const start = cleanIso(raw.start);
    if (start) e.start = start;
  }
  // Same field order whether new or edited.
  const out = { id: e.id, day: e.day, mins: e.mins };
  if (e.cat) out.cat = e.cat;
  if (e.note) out.note = e.note;
  if (e.start) out.start = e.start;
  return out;
}

// Coerce whatever the client sent into a valid item we're willing to store.
function sanitizeItem(raw, existing) {
  const it = existing ? { ...existing } : {
    id: typeof raw.id === 'string' && ITEM_ID_RE.test(raw.id) ? raw.id : newId(),
    createdAt: new Date().toISOString()
  };
  if ('title' in raw)   it.title   = oneLine(raw.title, 200);
  if ('project' in raw) it.project = oneLine(raw.project, 80);
  if ('group' in raw)   it.group   = oneLine(raw.group, 80);
  if ('note' in raw)    it.note    = cleanStr(raw.note, 800);
  if ('prio' in raw)    it.prio    = PRIOS.includes(raw.prio) ? raw.prio : (it.prio || 'medium');
  const wasDone = !!existing && existing.status === 'done';
  if ('status' in raw)  it.status  = STATUSES.includes(raw.status) ? raw.status : (it.status || 'open');
  if ('stage' in raw) {
    if (STAGE_KEYS.includes(raw.stage)) it.stage = raw.stage;
    else delete it.stage;
  }
  if ('sprintsId' in raw) {
    const sid = cleanSprintsId(raw.sprintsId);
    if (sid) it.sprintsId = sid; else delete it.sprintsId;
  }
  if (!it.prio)   it.prio = 'medium';
  if (!it.status) it.status = 'open';
  // In-house items are ongoing: they never move to done or any other status.
  if (it.project === IN_HOUSE) it.status = 'open';
  if (it.group == null)   it.group = '';
  if (it.note == null)    it.note = '';
  if (it.project == null) it.project = '';
  if (!it.project || it.project === IN_HOUSE) delete it.stage;
  if (it.project === IN_HOUSE) {
    if ('cat' in raw && INHOUSE_CATS.includes(raw.cat)) it.cat = raw.cat;
    else if (!INHOUSE_CATS.includes(it.cat)) it.cat = 'admin';
  } else delete it.cat;
  // When it was finished: set on the way into done, dropped on the way out.
  if (it.status === 'done') { if (!wasDone) it.doneAt = new Date().toISOString(); }
  else delete it.doneAt;
  // it.ag (Agent item, see server.js) is never taken from the body either: an existing item keeps its own through the copy above.
  // Time entries (it.time) are never taken from the body: an existing item keeps
  // its own, and they only change through the time routes.
  // Steps can come with a new item (e.g. a pasted list); after that they only
  // change through the step routes.
  if (!existing && Array.isArray(raw.subtasks)) {
    const seen = {};
    const steps = [];
    raw.subtasks.forEach(s => {
      if (steps.length >= MAX_SUBTASKS) return;
      const st = sanitizeSubtask(s, null);
      if (!st.text || seen[st.id]) return;
      seen[st.id] = true;
      steps.push(st);
    });
    if (steps.length) it.subtasks = steps;
  }
  // Same for linked snippets: set on create, then only via the link routes.
  if (!existing && Array.isArray(raw.snippets)) {
    const ids = [];
    raw.snippets.forEach(id => {
      if (typeof id === 'string' && SNIPPET_ID_RE.test(id) && !ids.includes(id) && ids.length < MAX_SNIPPET_LINKS) ids.push(id);
    });
    if (ids.length) it.snippets = ids;
  }
  return it;
}

/* ---------- archive ---------- */

// archive.json: items taken off the board, plus the projects that were closed.
function normalizeArchive(a) {
  if (!a || typeof a !== 'object') a = {};
  const items = [];
  const seen = {};
  (Array.isArray(a.items) ? a.items : []).forEach(it => {
    if (!it || typeof it !== 'object' || typeof it.id !== 'string' || seen[it.id]) return;
    seen[it.id] = true;
    items.push(it);
  });
  const projects = [];
  (Array.isArray(a.projects) ? a.projects : []).forEach(p => {
    const name = p && typeof p === 'object' ? oneLine(p.name, 80) : '';
    if (!name || projects.some(x => x.name === name)) return;
    const rec = { name, color: cleanProjectColor(p.color), closedAt: typeof p.closedAt === 'string' ? p.closedAt : '' };
    if (STAGE_KEYS.includes(p.stage)) rec.stage = p.stage;
    const past = cleanPast(p.past);
    if (past) rec.past = past;
    const docs = cleanDocs(p.docs);
    if (docs.length) rec.docs = docs;
    projects.push(rec);
  });
  return { items, projects, updatedAt: typeof a.updatedAt === 'string' ? a.updatedAt : null };
}

/* ---------- snippets ---------- */

const LANGS = ['deluge', 'javascript', 'json', 'sql', 'python', 'html', 'css', 'bash', 'plaintext'];
const SNIPPET_ID_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

function slugify(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'snippet';
}

function normalizeTags(raw) {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  const out = [];
  list.forEach(t => {
    const tag = oneLine(String(t), 30).toLowerCase().replace(/,/g, '');
    if (tag && !out.includes(tag) && out.length < 20) out.push(tag);
  });
  return out;
}

// Project names a snippet is linked to. Commas would break the header line.
function normalizeProjects(raw) {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  const out = [];
  list.forEach(p => {
    const name = oneLine(typeof p === 'string' ? p : '', 80).replace(/,/g, '').trim();
    if (name && !out.some(x => x.toLowerCase() === name.toLowerCase()) && out.length < 20) out.push(name);
  });
  return out;
}

function sanitizeSnippet(raw, existing) {
  const now = new Date().toISOString();
  const s = existing ? { ...existing } : { id: null, created: now };
  if ('title' in raw)       s.title = oneLine(raw.title, 120);
  if ('language' in raw)    s.language = LANGS.includes(raw.language) ? raw.language : (s.language || 'deluge');
  // Where the snippet is used, e.g. "Workflow function" or "Webhook". Free text.
  if ('type' in raw)        s.type = oneLine(raw.type, 40);
  if ('tags' in raw)        s.tags = normalizeTags(raw.tags);
  if ('projects' in raw)    s.projects = normalizeProjects(raw.projects);
  if ('description' in raw) s.description = cleanStr(raw.description, 4000);
  if ('code' in raw)        s.code = typeof raw.code === 'string' ? raw.code.replace(/\r\n/g, '\n').replace(/\s+$/, '').slice(0, 200000) : '';
  if (!s.language) s.language = 'deluge';
  if (!Array.isArray(s.tags)) s.tags = [];
  if (!Array.isArray(s.projects)) s.projects = [];
  if (s.type == null) s.type = '';
  if (s.description == null) s.description = '';
  if (s.code == null) s.code = '';
  // A new snippet may bring its own id, made in the browser like item ids.
  if (!s.id && typeof raw.id === 'string' && SNIPPET_ID_RE.test(raw.id)) s.id = raw.id;
  if (!s.id) s.id = slugify(s.title) + '-' + Math.random().toString(36).slice(2, 6);
  s.updated = now;
  return s;
}

/*
 * Snippets are stored one per file as readable markdown, so they look right
 * when browsed on github.com and can be hand-edited:
 *
 *   ---
 *   title: Books API - create invoice
 *   language: deluge
 *   type: Workflow function      (optional: where the snippet is used)
 *   tags: books, api
 *   projects: Alpha, Beta       (optional: projects it is linked to)
 *   created: 2026-01-01T00:00:00.000Z
 *   updated: 2026-01-01T00:00:00.000Z
 *   ---
 *
 *   Optional description.
 *
 *   ```deluge
 *   ...code...
 *   ```
 */
function longestBacktickRun(s) {
  let max = 0;
  (s.match(/`+/g) || []).forEach(r => { if (r.length > max) max = r.length; });
  return max;
}

function serializeSnippet(s) {
  const fence = '`'.repeat(Math.max(3, longestBacktickRun(s.code) + 1));
  let out = '---\n';
  out += 'title: ' + s.title + '\n';
  out += 'language: ' + s.language + '\n';
  if (s.type) out += 'type: ' + s.type + '\n';
  out += 'tags: ' + s.tags.join(', ') + '\n';
  if (s.projects && s.projects.length) out += 'projects: ' + s.projects.join(', ') + '\n';
  out += 'created: ' + (s.created || '') + '\n';
  out += 'updated: ' + (s.updated || '') + '\n';
  out += '---\n\n';
  if (s.description) out += s.description + '\n\n';
  out += fence + s.language + '\n' + s.code + '\n' + fence + '\n';
  return out;
}

function parseSnippet(id, text) {
  text = String(text || '').replace(/\r\n/g, '\n');
  const meta = {};
  let body = text;
  if (text.startsWith('---\n')) {
    const end = text.indexOf('\n---', 4);
    if (end > 0) {
      text.slice(4, end).split('\n').forEach(line => {
        const m = line.match(/^([A-Za-z]+):\s?(.*)$/);
        if (m) meta[m[1].toLowerCase()] = m[2].trim();
      });
      body = text.slice(end + 4).replace(/^[^\n]*\n/, '');
    }
  }

  // The code is the LAST fenced block; everything before it is the description.
  const lines = body.split('\n');
  let close = -1, open = -1, lang = '';
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/^`{3,}\s*$/.test(lines[i])) { close = i; break; }
    if (lines[i].trim()) break;
  }
  if (close > 0) {
    const fence = lines[close].trim();
    for (let j = close - 1; j >= 0; j--) {
      if (lines[j].startsWith(fence) && lines[j][fence.length] !== '`') {
        open = j; lang = lines[j].slice(fence.length).trim(); break;
      }
    }
  }
  let code, description;
  if (open >= 0) {
    code = lines.slice(open + 1, close).join('\n');
    description = lines.slice(0, open).join('\n').trim();
  } else {
    code = body.trim();
    description = '';
  }
  const alias = { js: 'javascript', sh: 'bash', shell: 'bash', py: 'python', text: 'plaintext', txt: 'plaintext' };
  lang = alias[lang.toLowerCase()] || lang.toLowerCase();
  const language = LANGS.includes(meta.language) ? meta.language : (LANGS.includes(lang) ? lang : 'plaintext');
  return {
    id,
    title: meta.title || id,
    language,
    type: oneLine(meta.type || '', 40),
    tags: normalizeTags(meta.tags || ''),
    projects: normalizeProjects(meta.projects || ''),
    description,
    code,
    created: meta.created || '',
    updated: meta.updated || ''
  };
}

module.exports = {
  SHARED_REPO_RE, LOGIN_RE, MAX_LOG, isSharedMember, HttpError, IN_HOUSE, INHOUSE_CATS, PRIOS, STATUSES, PROJECT_COLORS, STAGES, STAGE_KEYS, DEFAULT_STAGE, projectStage, effectiveStage, LANGS, SNIPPET_ID_RE, ITEM_ID_RE,
  SUBTASK_ID_RE, MAX_SUBTASKS, MAX_SNIPPET_LINKS, sanitizeSubtask,
  TIME_CATS, lastCat, TIME_ID_RE, MAX_TIME_ENTRIES, MAX_ENTRY_MINS, DAY_OFF_KINDS, validDay, cleanIso, sanitizeTimeEntry,
  emptyBoard, normalizeBoard, normalizeArchive, cleanPast, cleanSprintsId, cleanProjectColor, cleanStr, oneLine, cleanOrder, sanitizeItem,
  sanitizeSnippet, serializeSnippet, parseSnippet
};
