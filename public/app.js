/* Flightdeck — frontend.
 * Talks to the server's /api endpoints. The server owns the data (local
 * files, or the signed-in user's private GitHub repo); this file just renders
 * it and sends changes back.
 */
(function () {
  'use strict';

  var PRIOS = [
    { k: 'critical', name: 'Critical' },
    { k: 'high',     name: 'High' },
    { k: 'medium',   name: 'Medium' },
    { k: 'low',      name: 'Low' }
  ];
  var PLAB = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
  var PCOLOR = { critical: 'var(--crit)', high: 'var(--high)', medium: 'var(--med)', low: 'var(--low)' };
  // In-house items sit in these categories instead of priority bands (same keys as lib/model.js).
  var CATS = [
    { k: 'admin', name: 'Other (Admin)' }, { k: 'meetings', name: 'Meetings' },
    { k: 'training', name: 'Training' }, { k: 'internal', name: 'Internal' }
  ];
  var CLAB = { admin: 'Other (Admin)', meetings: 'Meetings', training: 'Training', internal: 'Internal' };
  var CCOLOR = { admin: 'var(--low)', meetings: 'var(--high)', training: 'var(--med)', internal: 'var(--purple)' };
  function catOf(it) { return CLAB[it.cat] ? it.cat : 'admin'; }
  // Project accent colours. Names match the server's PROJECT_COLORS; the actual
  // shades live in styles.css (--pc-*) so each theme can use a readable one.
  var PROJ_COLORS = [
    { k: '', name: 'Default (purple)' },
    { k: 'blue', name: 'Blue' }, { k: 'cyan', name: 'Cyan' }, { k: 'teal', name: 'Teal' },
    { k: 'green', name: 'Green' }, { k: 'lime', name: 'Lime' }, { k: 'amber', name: 'Amber' },
    { k: 'orange', name: 'Orange' }, { k: 'rose', name: 'Rose' }, { k: 'pink', name: 'Pink' },
    { k: 'slate', name: 'Slate' }
  ];
  // Same stages, in order, as the server. Activities are the suggested groups.
  var STAGES = [
    { k: 'discovery', name: 'Discovery', acts: ['Scoping', 'Scoping Meeting', 'Solution Presentation'] },
    { k: 'implementation', name: 'Implementation', acts: ['Development', 'Configuration'] },
    { k: 'golive', name: 'Go Live', acts: ['Training', 'Customer Testing', 'Defect Resolution'] },
    { k: 'acceptance', name: 'Acceptance', acts: ['Final Review', 'Project Closure'] },
    { k: 'hypercare', name: 'Hypercare', acts: ['User Onboarding', 'Support Takeover'] }
  ];
  var DEFAULT_STAGE = 'implementation'; // no stage entry = this one (new projects start in Discovery)
  var STATUSES = ['open', 'doing', 'testing', 'blocked', 'done'];
  var SLAB = { open: 'Open', doing: 'Doing', testing: 'Testing', blocked: 'Blocked', done: 'Done' };
  var SCOLOR = { open: 'var(--st-open)', doing: 'var(--st-doing)', testing: 'var(--st-testing)', blocked: 'var(--st-blocked)', done: 'var(--st-done)' };
  var SRANK = { doing: 0, testing: 1, blocked: 2, open: 3, done: 4 };

  var ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    more:  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>',
    note:  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    plus:  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    chev:  '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
    back:  '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>',
    copy:  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    steps: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><polyline points="8 12 11 15 16 9"/></svg>',
    link:  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
    archive: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/></svg>',
    wrench: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
    code:  '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    cal:   '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    play:  '<svg class="solid" viewBox="0 0 24 24" aria-hidden="true"><polygon points="8 5 19 12 8 19 8 5"/></svg>',
    stop:  '<svg class="solid" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    chevl: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>',
    chevr: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>',
    dots:  '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    down:  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
    active:  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>',
    doing:   '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 4 19 12 7 20 7 4"/></svg>',
    testing: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7 15h10"/></svg>',
    blocked: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>',
    done:    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 11.1V12a10 10 0 1 1-5.9-9.1"/><polyline points="22 4 12 14 9 11"/></svg>',
    clip:  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
    upload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    eye:   '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    ext:   '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    getfile: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    warn:  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    people: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>'
  };

  // Local view of server state.
  var board = { projects: [], items: [] };
  var boardLoaded = false;
  // prio / project come from the sidebar; view comes from the status tiles.
  // group: one entry from an item's comma-separated groups; q: board search text.
  var filters = { prio: 'all', project: 'all', group: 'all', view: 'all', q: '' };
  var openDone = {};      // band key -> true when its Done section is expanded
  var editingId = null;   // when set, the add-modal is in "edit" mode
  var detailId = null;    // item shown in the expanded-card modal
  var page = 'board';
  // Archived items and closed projects: null until the Archive page is first opened.
  var archive = null;
  var archLoaded = false;
  var archFilter = { q: '', project: 'all', group: 'all', stage: 'all' };
  var detailArchId = null; // archived item shown (read-only) in the popup
  var TU = window.TimeUtil;  // parse / format / week helpers (timeutil.js)

  var appEl = document.getElementById('app');
  var boardEl = document.getElementById('board');

  /* ---------- small persisted preferences ---------- */
  function pref(key, fallback) { try { return localStorage.getItem(key) || fallback; } catch (_) { return fallback; } }
  function setPref(key, v) { try { localStorage.setItem(key, v); } catch (_) {} }
  var layout = pref('tb-layout', 'cards');

  /* ---------- tiny API client ---------- */
  // A sleeping free-tier host can hold the first request for ~50s. Treat a slow
  // read as the server being unreachable, so the saved copy shows meanwhile.
  var GET_TIMEOUT = 8000, SEND_TIMEOUT = 20000;
  function fetchWithTimeout(url, opts, ms) {
    if (typeof AbortController === 'undefined') return fetch(url, opts);
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, ms);
    opts.signal = ctl.signal;
    return fetch(url, opts).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
  }
  function api(method, url, body) {
    var headers = { 'X-Triage': '1' };
    if (body) headers['Content-Type'] = 'application/json';
    var opts = {
      method: method,
      headers: headers,
      credentials: 'same-origin',
      body: body ? JSON.stringify(body) : undefined
    };
    return (method === 'GET' ? fetchWithTimeout(url, opts, GET_TIMEOUT) : fetch(url, opts)).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          // Session expired or repo went missing: drop back to the gate screen.
          if (data.code === 'auth' || data.code === 'setup') setTimeout(boot, 0);
          var e = new Error(data.error || ('Request failed (' + r.status + ')'));
          e.code = data.code; // 'shared' = no access to a shared project (not a sign-in problem)
          e.status = r.status; e.data = data; // the sharing dialogs read these (404, accept-manual url)
          // GitHub (or a proxy in front of us) unreachable: worth showing the saved copy.
          e.offline = r.status === 502 || r.status === 503 || r.status === 504;
          throw e;
        }
        return data;
      });
    }, function () {
      var e = new Error('Can’t reach the server.'); e.offline = true; e.code = 'network'; throw e;
    });
  }

  /* ---------- saved copy for offline use ----------
   * The last board and snippets loaded, kept in this browser so the app can
   * still open (with any unsaved changes on top) when GitHub or the server
   * can't be reached. Cleared on sign out. */
  var who = '';                 // 'local' or the GitHub login, set in enterApp
  function cacheKey(k) { return 'tb-cache:' + who + ':' + k; }
  function readCache(k) { try { return JSON.parse(localStorage.getItem(cacheKey(k)) || 'null'); } catch (_) { return null; } }
  function writeCache(k, v) { try { localStorage.setItem(cacheKey(k), JSON.stringify(v)); } catch (_) {} }
  function clearCaches() {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf('tb-cache:') === 0 || k === 'tb-last-session') localStorage.removeItem(k);
      });
    } catch (_) {}
  }
  var showingCopy = false;      // on screen is the saved copy, not the latest from the server
  var boardWeek = null;         // the week the board was last read from the server

  /* ==========================================================
   * Sync queue
   *
   * Every change shows on screen straight away and is queued in the browser
   * (localStorage, so it survives a refresh), then sent to the server in
   * order. If the server or GitHub can't be reached, the change stays queued
   * and is retried, waiting longer each time. Each change is a small
   * instruction ("set this item's status to Testing"), and the server applies
   * it to the latest board, so edits from another device aren't overwritten.
   * The server treats a repeated change as already done, so sending one twice
   * is harmless.
   * ========================================================== */
  var QKEY = 'tb-queue';        // per user, set in enterApp
  var queue = [];               // [{ id, t, m, u, b, k, label, tries }]
  var syncMode = 'local';       // 'local' | 'github'
  var syncState = 'ok';         // 'ok' | 'saving' | 'pending' | 'offline'
  var flushing = false, retryT = null, retryDelay = 0, syncPaused = false;
  var saves = 0; // counts saved changes, so a shared board read that started before a save can be ignored
  var sharedSaved = false; // a shared project change was saved: loadBoard reads the shared boards before merging
  var failing = false;          // saves are currently failing (label shows it; toasts once)
  var snipsTouched = false;     // a snippet change was sent: reload the library after
  var archTouched = false;      // an archive change was sent: reload the archive after

  function rid() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6); }
  function readQueue() {
    try { var q = JSON.parse(localStorage.getItem(QKEY) || '[]'); queue = Array.isArray(q) ? q : []; }
    catch (_) { /* storage blocked: keep what's in memory */ }
  }
  function writeQueue() { try { localStorage.setItem(QKEY, JSON.stringify(queue)); } catch (_) {} }
  function isSnipOp(op) { return op.t.indexOf('snip.') === 0; }
  function isArchOp(op) { return op.t.indexOf('arch.') === 0 || op.t === 'proj.close' || op.t === 'proj.reopen' || op.t === 'proj.stage'; }

  // Apply a change to what's on screen. Used when the change is made, and
  // again after every reload for changes that haven't been saved yet.
  function applyOp(op, scope) {
    var b = op.b || {};
    switch (op.t) {
      case 'item.add':
        if (!itemById(b.id)) {
          var added = Object.assign({ status: 'open', createdAt: new Date().toISOString() }, b);
          if (added.status === 'done') added.doneAt = added.createdAt;
          if (projRepo(added.project)) added._src = projRepo(added.project);
          if (added._src && (myRole === 'agent' || added.forAgents)) added.ag = myLogin;
          delete added.forAgents;
          if (!added.stage || !added.project) delete added.stage;
          board.items.push(added);
        }
        break;
      case 'item.batch':
        (b.items || []).forEach(function (n) {
          if (itemById(n.id)) return;
          var bi = Object.assign({ status: 'open', createdAt: new Date().toISOString() }, n);
          if (staged(bi.project)) bi.stage = projStage(bi.project); else delete bi.stage;
          if (projRepo(bi.project)) bi._src = projRepo(bi.project);
          if (bi._src && (myRole === 'agent' || b.forAgents)) bi.ag = myLogin;
          board.items.push(bi);
        });
        break;
      case 'item.patch':
        var it = itemById(op.k);
        if (it) {
          var wasDone = it.status === 'done';
          Object.assign(it, b);
          if (!it.stage || !it.project) delete it.stage;
          // Same as the server: doneAt is set on the way into done, dropped on the way out.
          if (b.status === 'done' && !wasDone) it.doneAt = new Date().toISOString();
          else if (b.status && b.status !== 'done') delete it.doneAt;
        }
        break;
      case 'item.del':
        board.items = board.items.filter(function (i) { return i.id !== op.k; });
        if (board.timer && board.timer.item === op.k) delete board.timer;
        break;
      case 'sub.add':
        var sit = itemById(op.k);
        if (sit) {
          if (!sit.subtasks) sit.subtasks = [];
          if (!sit.subtasks.some(function (x) { return x.id === b.id; })) sit.subtasks.push({ id: b.id, text: b.text, done: false });
        }
        break;
      case 'sub.patch':
        var pit = itemById(op.k);
        var pst = pit && (pit.subtasks || []).filter(function (x) { return x.id === op.sk; })[0];
        if (pst) Object.assign(pst, b);
        break;
      case 'sub.del':
        var dit = itemById(op.k);
        if (dit && dit.subtasks) {
          dit.subtasks = dit.subtasks.filter(function (x) { return x.id !== op.sk; });
          if (!dit.subtasks.length) delete dit.subtasks;
        }
        break;
      case 'link.add':
        var lit = itemById(op.k);
        if (lit) {
          if (!lit.snippets) lit.snippets = [];
          if (lit.snippets.indexOf(op.sid) < 0) lit.snippets.push(op.sid);
        }
        break;
      case 'link.del':
        var uit = itemById(op.k);
        if (uit && uit.snippets) {
          uit.snippets = uit.snippets.filter(function (x) { return x !== op.sid; });
          if (!uit.snippets.length) delete uit.snippets;
        }
        break;
      case 'timer.start':
        // Same as the server: already running (or already logged) means nothing to do.
        // (a shared item may not have loaded yet when this is re-applied: the timer still shows)
        if ((!itemById(b.item) && !b.shared) || (board.timer && board.timer.id === b.id) || timeEntryExists(b.id)) break;
        if (board.timer && b.stop) addTimeLocal(itemById(board.timer.item), { id: board.timer.id, day: b.stop.day, mins: b.stop.mins, cat: b.stop.cat, note: b.stop.note, start: b.stop.start || board.timer.start });
        board.timer = { item: b.item, start: b.start, id: b.id };
        if (b.shared) board.timer.shared = b.shared;
        break;
      case 'timer.stop':
        if (board.timer && board.timer.id === b.id) {
          addTimeLocal(itemById(board.timer.item), { id: b.id, day: b.day, mins: b.mins, cat: b.cat, start: b.start || board.timer.start, note: b.note });
          delete board.timer;
        }
        break;
      case 'timer.cancel':
        if (board.timer && board.timer.id === b.id) delete board.timer;
        break;
      case 'time.add':
        addTimeLocal(itemById(op.k), b);
        break;
      case 'time.patch':
        var tpe = timeEntryOf(itemById(op.k), op.tk);
        if (tpe) {
          if ('mins' in b) tpe.mins = b.mins;
          if ('day' in b) tpe.day = b.day;
          if ('note' in b) { if (b.note) tpe.note = b.note; else delete tpe.note; }
          if ('cat' in b && TU.CATS.indexOf(b.cat) >= 0) tpe.cat = b.cat;
        }
        break;
      case 'time.del':
        var tdi = itemById(op.k);
        if (tdi && tdi.time) {
          tdi.time = tdi.time.filter(function (x) { return x.id !== op.tk; });
          if (!tdi.time.length) delete tdi.time;
        }
        break;
      case 'co.tick': // a project's total for one day (op.k) ticked as logged in the company system
        board.coTicks = Object.assign({}, board.coTicks);
        var cod = Object.assign({}, board.coTicks[op.k]);
        if (b.mins) cod[b.project] = b.mins; else delete cod[b.project];
        if (Object.keys(cod).length) board.coTicks[op.k] = cod; else delete board.coTicks[op.k];
        break;
      case 'off.set': // my days off: b.days get kind b.kind ('' clears); weekends and public holidays are skipped when setting
        board.daysOff = Object.assign({}, board.daysOff);
        b.days.forEach(function (d) {
          if (!b.kind) delete board.daysOff[d];
          else if (TU.isWeekday(d) && !TU.holidayName(d)) board.daysOff[d] = b.kind;
        });
        if (!Object.keys(board.daysOff).length) delete board.daysOff;
        break;
      case 'seen.set': // I opened a shared project or the Race page (only ever moves forward, like the server)
        [board, ownBoard].forEach(function (x) { // ownBoard too, so the mark survives a rebuild of board
          if (x && b.at > ((x.seen || {})[op.k] || '')) { x.seen = Object.assign({}, x.seen); x.seen[op.k] = b.at; }
        });
        break;
      case 'proj.add':
        if (!board.projects.some(function (p) { return p.toLowerCase() === b.name.toLowerCase(); })) {
          board.projects.push(b.name);
          board.projectStages = Object.assign({}, board.projectStages);
          board.projectStages[b.name] = 'discovery';
          board.projectColors = Object.assign({}, board.projectColors);
          if (b.color) board.projectColors[b.name] = b.color;
        }
        break;
      case 'proj.color':
        if (board.projects.indexOf(op.k) >= 0) {
          board.projectColors = Object.assign({}, board.projectColors);
          if (b.color) board.projectColors[op.k] = b.color; else delete board.projectColors[op.k];
        }
        break;
      case 'order.set':
        board.projectOrder = b.order;
        break;
      case 'proj.del':
        board.projects = board.projects.filter(function (p) { return p !== op.k; });
        if (board.projectColors) delete board.projectColors[op.k];
        if (board.projectStages) delete board.projectStages[op.k];
        if (board.projectSprints) delete board.projectSprints[op.k];
        break;
      case 'arch.add':
        moveToArchive(op.snap, b.ids, null, scope);
        break;
      case 'proj.close':
        moveToArchive(op.snap, null, op.k, scope);
        break;
      case 'proj.stage':
        moveStage(op, scope);
        break;
      case 'arch.restore':
        moveToBoard(op.snap, b.ids, null, scope);
        break;
      case 'proj.reopen':
        moveToBoard(op.snap, null, op.k, scope);
        break;
      case 'snip.add':
        if (!snipById(b.id)) snippets.unshift(localSnippet(b, null));
        break;
      case 'snip.patch':
        // Most recently updated first, as the server sorts them.
        var s = snipById(op.k);
        if (s) { localSnippet(b, s); snippets = [s].concat(snippets.filter(function (x) { return x !== s; })); }
        break;
      case 'snip.del':
        snippets = snippets.filter(function (x) { return x.id !== op.k; });
        break;
    }
  }
  // Archive changes carry a copy of the items they move (op.snap), so they can be
  // shown on the Archive page even when it was loaded after the change was made.
  // scope: 'board' or 'archive' to touch only that side (used when re-applying
  // queued changes to a freshly loaded copy); otherwise both.
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  // Time entries (item.time). Idempotent: an entry id already there is left alone.
  function addTimeLocal(it, e) {
    if (!it) return;
    if (!it.time) it.time = [];
    if (it.time.some(function (x) { return x.id === e.id; })) return;
    var n = { id: e.id, day: e.day, mins: e.mins, cat: TU.CATS.indexOf(e.cat) >= 0 ? e.cat : TU.lastCat(it) };
    if (e.note) n.note = e.note;
    if (e.start) n.start = e.start;
    it.time.push(n);
  }
  function timeEntryOf(it, tid) {
    return it && (it.time || []).filter(function (x) { return x.id === tid; })[0] || null;
  }
  function timeEntryExists(id) {
    return board.items.some(function (i) { return !!timeEntryOf(i, id); });
  }
  function archItemById(id) {
    var list = archive ? archive.items : [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function moveToArchive(snap, ids, closing, scope) {
    snap = snap || { items: [], colors: {} };
    var gone = {};
    (ids || []).forEach(function (id) { gone[id] = true; });
    snap.items.forEach(function (it) { gone[it.id] = true; });
    if (closing) board.items.forEach(function (it) { if (it.project === closing) gone[it.id] = true; });
    if (scope !== 'archive') {
      board.items = board.items.filter(function (it) { return !gone[it.id]; });
      if (board.timer && gone[board.timer.item]) delete board.timer;
      if (closing) {
        board.projects = board.projects.filter(function (p) { return p !== closing; });
        if (board.projectColors) delete board.projectColors[closing];
        if (board.projectStages) delete board.projectStages[closing];
        if (board.projectSprints) delete board.projectSprints[closing];
      }
    }
    if (archive && scope !== 'board') {
      snap.items.forEach(function (it) { if (!archItemById(it.id)) archive.items.push(clone(it)); });
      if (closing && !archive.projects.some(function (p) { return p.name === closing; })) {
        var crec = { name: closing, color: (snap.colors && snap.colors[closing]) || '', closedAt: new Date().toISOString() };
        if (snap.stages && snap.stages[closing]) crec.stage = snap.stages[closing];
        archive.projects.push(crec);
      }
    }
  }
  function moveToBoard(snap, ids, reopen, scope) {
    snap = snap || { items: [], colors: {} };
    var names = snap.items.map(function (it) { return it.project; });
    if (reopen) names.push(reopen);
    if (scope !== 'archive') {
      snap.items.forEach(function (src) {
        if (itemById(src.id)) return;
        var it = clone(src); delete it.archivedAt;
        board.items.push(it);
      });
      names.forEach(function (name) {
        if (!name || board.projects.indexOf(name) >= 0) return;
        board.projects.push(name);
        var c = snap.colors && snap.colors[name];
        if (c) { board.projectColors = Object.assign({}, board.projectColors); board.projectColors[name] = c; }
        var sg = snap.stages && snap.stages[name];
        if (sg && sg !== DEFAULT_STAGE) { board.projectStages = Object.assign({}, board.projectStages); board.projectStages[name] = sg; }
      });
    }
    if (archive && scope !== 'board') {
      var gone = {};
      snap.items.forEach(function (it) { gone[it.id] = true; });
      archive.items = archive.items.filter(function (it) { return !gone[it.id] && !(reopen && it.project === reopen); });
      archive.projects = archive.projects.filter(function (p) { return names.indexOf(p.name) < 0; });
    }
  }
  // Moving a project to another stage: items without a stage of their own keep the
  // old one, done items from earlier stages (op.snap.items) go to the archive.
  function moveStage(op, scope) {
    var name = op.k, snap = op.snap || { items: [], colors: {} };
    if (scope !== 'archive' && board.projects.indexOf(name) >= 0) {
      board.items.forEach(function (it) { if (it.project === name && !it.stage) it.stage = snap.from; });
      board.projectStages = Object.assign({}, board.projectStages);
      if (op.b.stage === DEFAULT_STAGE) delete board.projectStages[name]; else board.projectStages[name] = op.b.stage;
    }
    moveToArchive(snap, null, null, scope);
  }
  function applyPending(kind) {
    queue.forEach(function (op) {
      if (kind === 'arch') { if (isArchOp(op)) applyOp(op, 'archive'); }
      else if ((kind === 'snip') === isSnipOp(op)) applyOp(op, kind === 'board' ? 'board' : undefined);
    });
  }

  // Where an op is saved. Returns the shared repo it belongs to, or '' for my own board.
  // Time, timer, snippet-link and company-log ops are private and always stay on my own board.
  function opRepo(op) {
    var b = op.b || {}, it;
    if (/^(time|timer|snip|co|link|seen|order|off)\./.test(op.t) || op.t === 'proj.add') return '';
    if (op.t === 'item.add') return projRepo(b.project);
    if (op.t.indexOf('proj.') === 0) return projRepo(op.k);
    it = itemById(op.k);
    return it && it._src || '';
  }
  function projRepo(name) { var s = sharedOf(name); return s ? s.repo : ''; }
  // One op per store: batch ops are split by where each item lives.
  function splitOp(op) {
    var t = op.t, groups = {}, order = [];
    if (t === 'item.batch' || t === 'arch.add' || t === 'arch.restore') {
      (t === 'item.batch' ? op.b.items : op.snap.items).forEach(function (it) {
        var r = (t === 'item.batch' ? projRepo(it.project) : it._src) || '';
        if (!groups[r]) { groups[r] = []; order.push(r); }
        groups[r].push(it);
      });
      if (order.length > 1) {
        return order.map(function (r) {
          var o = Object.assign({}, op), part = groups[r];
          if (t === 'item.batch') o.b = { items: part };
          else { o.b = Object.assign({}, op.b, { ids: part.map(function (i) { return i.id; }) }); o.snap = Object.assign({}, op.snap, { items: part }); }
          o.k = part[0].id;
          return routeOp(o, r);
        });
      }
      return [routeOp(op, order[0] || '')];
    }
    sharedTimeOp(op);
    return [routeOp(op, opRepo(op))];
  }
  // Time and timer ops stay on my own board's URL. On a shared item they also say which shared
  // project it is in (the server then uses sharedTime) and the title, for the commit message only.
  function sharedTimeOp(op) {
    var t = board.timer, it = null, repo = '', title = '', q;
    if (op.t.indexOf('time.') === 0) it = itemById(op.k);
    else if (op.t === 'timer.start') it = itemById(op.b.item);
    else if ((op.t === 'timer.stop' || op.t === 'timer.cancel') && t && t.shared) { repo = t.shared; title = op.label; }
    if (it && it._src) { repo = it._src; title = it.title; }
    if (!repo) return;
    title = String(title || '').slice(0, 200);
    if (op.t === 'timer.start') {
      op.b.shared = repo; op.b.title = title;
      if (op.b.stop && t && t.shared) op.b.stop.title = (itemById(t.item) || {}).title || '';
    } else if (op.t.indexOf('timer.') === 0) op.b.title = title;
    else { q = '?shared=' + encodeURIComponent(repo) + '&title=' + encodeURIComponent(title); op.u += q; }
  }
  function routeOp(op, repo) {
    if (repo) {
      op.u = '/api/s/' + repo + op.u.slice(4);
      (board.shared || []).forEach(function (s) { if (s.repo === repo) op.sname = s.name; });
    }
    return op;
  }

  // Make a change: show it now, save it in the background.
  function change(op) {
    var ops = splitOp(op); // before applying: a delete removes the item that says where it lives
    applyOp(op);
    if (isSnipOp(op)) afterSnipsChange();
    else {
      render(); if (psBg.classList.contains('open')) renderSettings();
      if (isArchOp(op) && archive) renderArchive();
    }
    readQueue(); // pick up anything another tab queued
    ops.forEach(function (o) { o.id = rid(); o.tries = 0; queue.push(o); });
    writeQueue();
    flush();
  }

  function dropMessage(op, err, code) {
    if (code === 'shared') return 'You no longer have access to ' + (op.sname || 'that shared project') + ', so that change wasn’t saved.';
    var what = op.label ? '“' + op.label + '”' : 'that change';
    if (op.t === 'item.patch' && /not found/i.test(err)) return what + ' was deleted somewhere else, so your change wasn’t saved.';
    if (op.t.indexOf('link.') === 0 && /not found/i.test(err)) return what + ' wasn’t linked because its item or snippet was deleted somewhere else.';
    if (op.t.indexOf('sub.') === 0 && /not found/i.test(err)) return what + ' wasn’t saved because its item or step was deleted somewhere else.';
    if (op.t.indexOf('time.') === 0 && /not found/i.test(err)) return what + ' wasn’t saved because its item or time entry was deleted somewhere else.';
    if (op.t === 'timer.start' && /not found/i.test(err)) return 'The timer on ' + what + ' wasn’t started because the item was deleted somewhere else.';
    if (op.t === 'timer.stop' && /no longer running/i.test(err)) return 'The timer on ' + what + ' had already stopped somewhere else, so its time wasn’t logged here.';
    if (op.t === 'snip.patch' && /not found/i.test(err)) return what + ' was deleted somewhere else, so your change wasn’t saved.';
    if (op.t === 'proj.close' && /no longer exists/i.test(err)) return 'Project ' + what + ' was removed somewhere else, so it wasn’t closed.';
    if (op.t === 'proj.reopen' && /not in the archive/i.test(err)) return 'Project ' + what + ' is no longer in the archive, so it wasn’t reopened.';
    if (op.t === 'proj.stage' && /no longer exists/i.test(err)) return 'Project ' + what + ' was removed somewhere else, so it wasn’t moved to another stage.';
    if (op.t === 'proj.color' && /no longer exists/i.test(err)) return 'Project ' + what + ' was removed somewhere else, so its colour wasn’t saved.';
    return 'Couldn’t save ' + what + ': ' + err;
  }

  // Send one change. Resolves when it's done with (saved, or can never be
  // saved and was dropped); rejects with .kind when it should be retried.
  function sendOp(op) {
    function fail(kind, msg) { var e = new Error(msg); e.kind = kind; return e; }
    return fetchWithTimeout(op.u, {
      method: op.m,
      headers: { 'X-Triage': '1', 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: op.b ? JSON.stringify(op.b) : undefined
    }, SEND_TIMEOUT).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.ok) return null;
        var msg = data.error || ('Request failed (' + r.status + ')');
        if (data.code === 'shared') return dropMessage(op, msg, 'shared'); // lost access: drop it, stay signed in
        // Signed out or repo gone: keep the change, it's sent after signing back in.
        if (data.code === 'auth' || data.code === 'setup') throw fail('auth', msg);
        if (r.status === 502 || r.status === 503 || r.status === 504) throw fail('retry', msg);
        if (r.status >= 500) {
          // A server bug won't fix itself; give up after a few tries so one bad
          // change can't hold up everything behind it.
          if (++op.tries < 4) throw fail('retry', msg);
          return dropMessage(op, msg);
        }
        return dropMessage(op, msg); // 4xx: this change can't be applied
      });
    }, function () { throw fail('offline', 'Can’t reach the server.'); });
  }

  function drain() {
    readQueue();
    var op = queue[0];
    if (!op) return Promise.resolve();
    return sendOp(op).then(function (dropped) {
      if (isSnipOp(op)) snipsTouched = true;
      if (isArchOp(op)) archTouched = true;
      if (op.t === 'proj.close') raceStale = true;
      saves++;
      if (/^\/api\/s\//.test(op.u)) sharedSaved = true;
      readQueue();
      queue = queue.filter(function (x) { return x.id !== op.id; });
      writeQueue();
      if (dropped) toast(dropped);
      setSync(queue.length ? 'saving' : 'ok');
      return drain();
    }, function (e) {
      // Keep the retry count for server errors.
      readQueue();
      queue.forEach(function (x) { if (x.id === op.id) x.tries = op.tries; });
      writeQueue();
      throw e;
    });
  }

  function flush() {
    if (flushing || syncPaused) return;
    readQueue();
    if (!queue.length) {
      // Nothing to send, but the screen is the saved copy: try loading the latest.
      if (showingCopy) { clearTimeout(retryT); retryT = null; loadBoard(); }
      else setSync('ok');
      return;
    }
    clearTimeout(retryT); retryT = null;
    flushing = true;
    // While retrying, keep showing "Not synced" (with the new count) instead of flickering.
    setSync(failing ? syncState : 'saving');
    // Only one tab sends at a time (where the browser supports it).
    var run = navigator.locks ? navigator.locks.request('tb-sync', drain) : drain();
    run.then(function () {
      flushing = false; retryDelay = 0;
      setSync('ok');
      if (failing) toast('All changes saved', true);
      failing = false;
      // Catch up with the saved version (and anything changed on another device).
      loadBoard();
      if (snipsTouched) { snipsTouched = false; loadSnippets(); }
      if (archTouched) { archTouched = false; if (archive) loadArchive(); }
      if (raceStale) { raceStale = false; raceReport(true).then(function () { if (page === 'race') loadRace(); }); }
    }, function (e) {
      flushing = false;
      if (e.kind === 'auth') { syncPaused = true; setSync('pending'); boot(); return; }
      setSync(e.kind === 'offline' && navigator.onLine === false ? 'offline' : 'pending');
      if (!failing) toastIfFree((syncMode === 'github' ? 'Couldn’t save to GitHub' : 'Couldn’t save') + '. Your changes are kept and will be retried.');
      failing = true;
      retryDelay = Math.min(Math.max(2000, retryDelay * 2), 60000);
      retryT = setTimeout(flush, retryDelay);
    });
  }

  function setSync(state) {
    syncState = state;
    var n = queue.length, gh = syncMode === 'github';
    var waiting = n + ' change' + (n === 1 ? '' : 's');
    var text = {
      ok: gh ? 'Synced to GitHub' : 'Saved locally',
      saving: 'Saving…',
      pending: n
        ? (gh ? 'Not synced' : 'Not saved') + ' · ' + waiting + ' · retrying'
        : (gh ? 'Can’t reach GitHub' : 'Can’t reach the server') + ' · retrying',
      offline: n ? 'Offline · ' + waiting + ' waiting' : 'Offline · showing saved copy'
    }[state];
    var short = { ok: '', saving: 'Saving…', pending: n ? 'Not saved · ' + n + ' waiting' : 'Not saved · retry', offline: n ? 'Offline · ' + n + ' waiting' : 'Offline' }[state];
    var tip = state === 'pending' || state === 'offline'
      ? 'Your changes are kept in this browser and will be saved automatically. Click to try again now.'
      : (gh ? 'Every change is saved as a commit in your GitHub repo.' : 'Changes are saved to this computer.');
    document.querySelectorAll('[data-sync]').forEach(function (el) {
      el.dataset.state = state;
      el.querySelector('.sync-txt').textContent = el.hasAttribute('data-short') ? short : text; // the phone top bar badge says it briefly
      el.title = tip;
      el.setAttribute('aria-label', text + '. ' + tip);
    });
    nameOnline();
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest('[data-sync]')) return;
    if (syncState === 'pending' || syncState === 'offline') { retryDelay = 0; flush(); }
  });
  window.addEventListener('online', function () { retryDelay = 0; flush(); nameOnline(); });
  window.addEventListener('offline', function () { if (queue.length && !flushing) setSync('offline'); nameOnline(); });
  // Another tab queued or saved something: keep the count in the label right.
  window.addEventListener('storage', function (e) {
    if (e.key !== QKEY) return;
    readQueue();
    if (!flushing) setSync(queue.length ? syncState === 'ok' ? 'saving' : syncState : 'ok');
  });
  window.addEventListener('beforeunload', function (e) {
    if (!queue.length) return;
    e.preventDefault(); e.returnValue = ''; // changes are kept either way; this is a heads-up
  });

  /* ---------- shared projects (read path) ----------
   * ownBoard is the raw board from the server; shared[repo] = { board, archive, lost }
   * holds each shared repo's data. `board` is rebuilt from them by mergeShared. */
  var ownBoard = null, ownArchive = null, shared = {};
  function sharedOf(name) {
    var l = board.shared || [];
    for (var i = 0; i < l.length; i++) if (l[i].name === name) return l[i];
    return null;
  }
  var myLogin = '';             // my GitHub login ('me' in local mode), from /api/session
  function sharedMine(s) { return s.repo.split('/')[0].toLowerCase() === myLogin; }
  function sharedOthers(s) { // members other than me (owner view)
    var d = shared[s.repo], m = d && d.board && d.board.members;
    return m ? m.filter(function (x) { return String(x).toLowerCase() !== myLogin; }) : null;
  }
  function sharedTip(s) {
    if (!sharedMine(s)) return 'Shared with @' + s.repo.split('/')[0];
    var o = sharedOthers(s);
    return !o ? 'Shared' : o.length ? 'Shared with ' + o.map(function (x) { return '@' + x; }).join(', ') : 'Not shared with anyone';
  }
  /* ---------- change dots ----------
   * Shared boards carry who changed what (item.ch = { at, by }, board.log = [{ at, by }], stamped by the server).
   * A project shows a dot when someone else changed it after I last opened it (board.seen[repo], kept on my own board);
   * opening it marks it seen, and for that visit the items changed since the visit before get a small dot (chgPrev). */
  var chgPrev = {};             // repo -> what "seen" was when I opened the project (this visit)
  function seenOf(key) { return (board.seen && board.seen[key]) || ''; }
  // The menu dot pulses 3 times when a NEW change arrives (key = project repo or 'race', at = the change's time),
  // not on every re-render: a re-rendered dot carries on from where the pulse was (negative animation-delay).
  var pulses = {};
  var PULSE_MS = 5400;
  function pulseOf(key, at) {
    var p = pulses[key];
    if (!p || p.at !== at) p = pulses[key] = { at: at, t: Date.now() };
    var el = Date.now() - p.t;
    return el < PULSE_MS ? { cls: ' pulse', style: 'animation-delay:-' + (el / 1000).toFixed(2) + 's' } : { cls: '', style: '' };
  }
  function chgDot(label, key, at) {
    var p = pulseOf(key, at);
    return '<span class="chg" role="img" aria-label="' + esc(label) + '"><span class="dot' + p.cls + '"' + (p.style ? ' style="' + p.style + '"' : '') + ' aria-hidden="true"></span>' +
      '<span class="sr-only">' + esc(label) + '</span></span>';
  }
  function chgByOther(by) { return String(by).toLowerCase() !== myLogin; }
  // The newest change time on a shared board (anyone's), and whether someone else made a change after `since`.
  function repoChanges(repo, since) {
    var sb = shared[repo] && shared[repo].board, newest = '', othersAt = '';
    if (!sb) return { newest: '', othersAt: '' };
    (sb.items || []).map(function (i) { return i.ch; }).concat(sb.log || []).forEach(function (c) {
      if (!c || !c.at) return;
      if (c.at > newest) newest = c.at;
      if (c.at > since && c.at > othersAt && chgByOther(c.by)) othersAt = c.at;
    });
    return { newest: newest, othersAt: othersAt };
  }
  function projectDot(name) {
    var s = sharedOf(name);
    if (!s || (page === 'board' && filters.project === name)) return '';
    var at = repoChanges(s.repo, seenOf(s.repo)).othersAt;
    return at ? chgDot('New changes', s.repo, at) : '';
  }
  function markSeen(key, at) {
    if (at && at > seenOf(key)) change({ t: 'seen.set', m: 'POST', u: '/api/seen', b: { key: key, at: at }, k: key });
  }
  // Opening a project (not when it's already the one on screen).
  function visitProject(name) {
    var s = sharedOf(name);
    if (!s || (page === 'board' && filters.project === name)) return;
    chgPrev[s.repo] = seenOf(s.repo);
    markSeen(s.repo, repoChanges(s.repo, '').newest);
  }
  // A small dot by the title of an item someone else changed since my previous visit to its project.
  function itemDot(it) {
    var c = it._src && it.ch, prev = chgPrev[it._src];
    if (!c || prev === undefined || page !== 'board' || filters.project !== it.project || !chgByOther(c.by) || !(c.at > prev)) return '';
    var label = 'Changed by @' + c.by;
    return '<span class="tdot" title="' + esc(label) + '" aria-hidden="true"></span><span class="sr-only">' + esc(label) + '</span>';
  }
  // Race: the newest race event (start, end, new leader) vs. when I last opened the Race page.
  var raceEventAt = '';
  function raceDotOn() { return !!raceEventAt && raceEventAt > seenOf('race') && page !== 'race'; }
  function checkRaceDot() {
    if (!unitsOn || !ownBoard || document.visibilityState === 'hidden') return;
    api('GET', '/api/race').then(function (r) { raceEventAt = (r && r.eventAt) || ''; if (page === 'race') markSeen('race', raceEventAt); renderNav(); }, function () {});
  }
  setInterval(checkRaceDot, 60000);
  document.addEventListener('visibilitychange', checkRaceDot);

  function sharedBadge(name) {
    var s = sharedOf(name); if (!s) return '';
    return '<span class="sbadge" title="' + esc(sharedTip(s)) + '">Shared</span>';
  }
  // Shared items carry _src; their time is only ever MY time (sharedTime), never what the shared file holds.
  function sharedItems(repo, items) {
    var st = (ownBoard && ownBoard.sharedTime) || {};
    return (items || []).map(function (it) { var c = clone(it); c._src = repo; c.time = clone(st[c.id] || []); return c; });
  }
  function mergeShared() {
    board = clone(ownBoard);
    board.projectColors = board.projectColors || {}; board.projectStages = board.projectStages || {};
    (ownBoard.shared || []).forEach(function (s) {
      var d = shared[s.repo], sb = d && d.board; if (!sb) return;
      // A shared board is one project; if it was renamed there, my entry (which says the old name) follows it.
      if (sb.projects && sb.projects.length === 1) board.shared.forEach(function (x) { if (x.repo === s.repo) x.name = sb.projects[0]; });
      var keep = (sb.projects || []).filter(function (p) { return board.projects.indexOf(p) < 0; });
      keep.forEach(function (p) {
        board.projects.push(p);
        if (sb.projectColors && sb.projectColors[p]) board.projectColors[p] = sb.projectColors[p];
        if (sb.projectStages && sb.projectStages[p]) board.projectStages[p] = sb.projectStages[p];
      });
      board.items = board.items.concat(sharedItems(s.repo, sb.items).filter(function (it) { return keep.indexOf(it.project) >= 0; }));
    });
    applyPending('board');
  }
  function setOwnBoard(b) {
    ownBoard = b;
    fillSharedFromCache('board');
    mergeShared();
  }
  function fillSharedFromCache(what) {
    ((ownBoard && ownBoard.shared) || []).forEach(function (s) {
      var d = shared[s.repo] || (shared[s.repo] = {});
      if (!d[what]) d[what] = readCache((what === 'board' ? 'shared:' : 'shared-arch:') + s.repo) || undefined;
    });
  }
  // Fetch every shared repo's board or archive in parallel; call done() if anything changed.
  function pullShared(what, done) {
    var list = (ownBoard && ownBoard.shared) || [];
    return Promise.all(list.map(function (s) {
      var d = shared[s.repo] || (shared[s.repo] = {});
      var seq = d['seq' + what] = (d['seq' + what] || 0) + 1, at = saves;
      return api('GET', '/api/s/' + s.repo + '/' + what).then(function (b) {
        // Out of date: a newer read was sent, or (boards) a change was saved meanwhile: loadBoard after the save reads it again.
        if (seq !== d['seq' + what] || (what === 'board' && at !== saves)) return false;
        var changed = d.lost || JSON.stringify(b) !== JSON.stringify(d[what]);
        d[what] = b; d.lost = false;
        writeCache((what === 'board' ? 'shared:' : 'shared-arch:') + s.repo, b);
        return changed;
      }, function (e) {
        // Lost access: keep the saved copy and say so. Anything else (offline...) keeps it quietly.
        if (e.code === 'shared' && !d.lost) { d.lost = true; return true; }
        return false;
      });
    })).then(function (ch) { if (ch.some(Boolean)) done(); });
  }
  function onSharedBoard() {
    if (!ownBoard) return; // signed out while the fetch was in flight
    mergeShared();
    var vs = page === 'board' && sharedOf(filters.project);
    if (vs) markSeen(vs.repo, repoChanges(vs.repo, '').newest); // changes that arrive while I'm looking at it aren't "new"
    render();
    if (psBg.classList.contains('open')) renderSettings();
    if (docBg.classList.contains('open') && docMode === 'list' && !docUp) renderDocs(); // not while a form is being filled
  }
  function onSharedArchive() {
    if (!ownArchive) return;
    mergeArchive(); renderArchive();
    if (page === 'timesheet') renderTimesheet();
    if (page === 'board') render(); // the project total counts archived time
  }
  function lostBanner() {
    var s = sharedOf(filters.project), d = s && shared[s.repo];
    return d && d.lost ? '<p class="shared-lost" role="alert">You no longer have access to this shared project.</p>' : '';
  }
  function refreshShared() {
    if (document.visibilityState !== 'visible' || !ownBoard || !(ownBoard.shared || []).length) return;
    pullShared('board', onSharedBoard);
    if (ownArchive) pullShared('archive', onSharedArchive);
  }
  setInterval(refreshShared, 60000);
  document.addEventListener('visibilitychange', refreshShared);

  // Back on the tab: re-read the own board, unless that would lose unsaved changes or wipe what's being typed.
  document.addEventListener('visibilitychange', function () {
    var a = document.activeElement;
    if (document.visibilityState !== 'visible' || !boardLoaded || queue.length || flushing) return;
    if (document.querySelector('.modal-bg.open') || appEl.classList.contains('gated')) return;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    loadBoard();
  });

  function loadBoard() {
    // Opened while the server was unreachable (or asleep): show the saved copy
    // straight away instead of waiting for this request to time out too.
    if (openedFromCopy && !boardLoaded) {
      openedFromCopy = false;
      var saved = readCache('board');
      if (saved) { setOwnBoard(saved); boardLoaded = true; goOffline(); render(); }
    }
    // Just saved a shared project change: read the shared boards first, or merging their old copy would hide it for a moment.
    var fresh = sharedSaved; sharedSaved = false;
    return api('GET', '/api/board').then(function (b) {
      return fresh ? pullShared('board', function () {}).then(function () { return b; }) : b;
    }).then(function (b) {
      writeCache('board', b); // the raw own board only
      setOwnBoard(b); // merges shared projects and re-applies changes not saved yet
      boardLoaded = true;
      boardWeek = TU.weekStart(new Date());
      if (fresh) onSharedBoard(); // the shared boards were just read: seen marks, open Settings and Documents follow them
      else pullShared('board', onSharedBoard); // after rendering: don't hold the own board back
      if (showingCopy) {
        showingCopy = false;
        loadSnippets(); // the library may be the saved copy too
        if (archive) loadArchive();
        if (!queue.length) {
          if (failing) toast('Back online', true);
          failing = false; retryDelay = 0;
          setSync('ok');
        }
      }
      // keep the active project filter valid
      if (filters.project !== 'all' && projectOrder().indexOf(filters.project) < 0 && !sharedOf(filters.project)) filters.project = 'all';
      if (filters.group !== 'all' && !allGroups().some(function (g) { return sameText(g, filters.group); })) filters.group = 'all';
      render();
      touchAway();
      lwCheck();
    }).catch(function (e) {
      // Already showing the board: keep it rather than blanking the screen.
      if (boardLoaded) { if (e.offline) goOffline(); return; }
      var copy = e.offline && readCache('board');
      if (copy) {
        setOwnBoard(copy);
        boardLoaded = true;
        goOffline();
        render();
        return;
      }
      boardEl.innerHTML = '<p class="empty">' + (e.offline
        ? 'Can’t load your board right now.<br>' + esc(e.message) + '<br><br>It will load once the connection is back.'
        : 'Could not load the board.<br><br>' + esc(e.message)) + '</p>';
      if (e.offline) goOffline();
    });
  }

  // Couldn't reach the server/GitHub to load: say so, and keep trying.
  function goOffline() {
    showingCopy = true;
    if (!failing) { failing = true; toastIfFree('You’re offline. Showing your last saved copy; changes will sync when you’re back.'); }
    setSync(navigator.onLine === false ? 'offline' : 'pending');
    if (!retryT && !flushing) {
      retryDelay = Math.min(Math.max(2000, retryDelay * 2), 60000);
      retryT = setTimeout(function () { retryT = null; flush(); }, retryDelay);
    }
  }

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function itemById(id) {
    for (var i = 0; i < board.items.length; i++) if (board.items[i].id === id) return board.items[i];
    return null;
  }
  // Projects in my own order (board.projectOrder), then any not in it, then any leftover labels
  // found on items (e.g. from a removed project). In-house stays first.
  function projectOrder() {
    var order = board.projects.slice(), po = board.projectOrder || [];
    board.items.forEach(function (it) {
      var p = it.project || '(no project)';
      if (order.indexOf(p) < 0) order.push(p);
    });
    function rank(p) { var k = po.indexOf(p); return p === IN_HOUSE ? -1 : k < 0 ? 1e6 : k; }
    return order.sort(function (a, b) { return rank(a) - rank(b); }); // stable: the rest keep their order
  }
  /* ---------- project stages ---------- */
  function stageIdx(k) {
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i].k === k) return i;
    return -1;
  }
  function stageName(k) { var i = stageIdx(k); return i < 0 ? '' : STAGES[i].name; }
  // A project's current stage; no entry means Implementation.
  function projStage(name) {
    var k = board.projectStages && board.projectStages[name];
    return stageIdx(k) >= 0 ? k : DEFAULT_STAGE;
  }
  // An item's stage: its own, or else its project's current one ('' without a project).
  function itemStage(it) {
    if (!staged(it.project)) return '';
    return stageIdx(it.stage) >= 0 ? it.stage : projStage(it.project);
  }
  // The built-in In-house project (see lib/model.js): no stages, can't be closed or removed.
  var IN_HOUSE = 'In-house';
  function staged(p) { return !!p && p !== IN_HOUSE; }
  function stageChip(k, tip) {
    if (!k) return '';
    return '<span class="stagechip" title="' + esc(tip + ': ' + stageName(k)) + '">' + esc(stageName(k)) + '</span>';
  }
  /* ---------- project colours ---------- */
  function projColor(p) {
    var k = board.projectColors && board.projectColors[p];
    return PROJ_COLORS.some(function (c) { return c.k && c.k === k; }) ? k : '';
  }
  function pcVar(k) { return k ? 'var(--pc-' + k + ')' : 'var(--purple)'; }
  function pcDot(k) { return k ? 'var(--pc-' + k + '-d, var(--pc-' + k + '))' : 'var(--purple)'; } // bright shade for dots and swatches
  function colorName(k) {
    for (var i = 0; i < PROJ_COLORS.length; i++) if (PROJ_COLORS[i].k === k) return PROJ_COLORS[i].name;
    return PROJ_COLORS[0].name;
  }
  function projChip(p, color) {
    var k = color == null ? projColor(p) : color;
    return '<span class="chip proj"' + (k ? ' style="--pc:' + pcVar(k) + '"' : '') + '>' + esc(p) + sharedBadge(p) + '</span>';
  }
  // When the board is filtered to a project with a colour, that colour becomes
  // the page accent (header glow, progress bar, buttons, chips, menus).
  function applyAccent() {
    var k = page === 'board' && filters.project !== 'all' ? projColor(filters.project) : '';
    var s = document.body.style;
    if (k) {
      s.setProperty('--acc', 'var(--pc-' + k + ')');
      s.setProperty('--acc-2', 'var(--pc-' + k + '-2)');
      s.setProperty('--acc-ink', 'var(--pc-ink)');
      document.body.dataset.pc = k;
    } else {
      s.removeProperty('--acc'); s.removeProperty('--acc-2'); s.removeProperty('--acc-ink');
      delete document.body.dataset.pc;
    }
  }

  // Groups are stored as one text field; commas separate several ("Books, Reporting tags").
  function groupsOf(it) {
    return String(it.group || '').split(',').map(function (g) { return g.trim(); }).filter(Boolean);
  }
  function sameText(a, b) { return String(a).toLowerCase() === String(b).toLowerCase(); }
  // Every group used on the board, case-insensitively unique, A–Z.
  function allGroups() {
    var seen = {}, out = [];
    board.items.forEach(function (it) {
      if (it.project === IN_HOUSE && filters.project !== IN_HOUSE) return; // In-house stays out of other views
      groupsOf(it).forEach(function (g) { var k = g.toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(g); } });
    });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }
  function stepsDone(it) { return (it.subtasks || []).filter(function (s) { return s.done; }).length; }
  function matchesSearch(it) {
    var q = filters.q.trim().toLowerCase();
    if (!q) return true;
    var hay = [it.title, it.note, it.group, it.project].concat((it.subtasks || []).map(function (s) { return s.text; })).join('\n').toLowerCase();
    return q.split(/\s+/).every(function (t) { return hay.indexOf(t) >= 0; });
  }
  // skip: name of one filter to ignore (used to count what the group menu would show).
  function inScope(it, skip) {
    var ih = filters.project === IN_HOUSE; // In-house has its own view: categories, no priority
    if ((it.project === IN_HOUSE) !== ih) return false;
    if (!ih && filters.prio !== 'all' && (it.prio || 'medium') !== filters.prio) return false;
    if (filters.project !== 'all' && (it.project || '(no project)') !== filters.project) return false;
    if (agentHides(it)) return false;
    if (skip !== 'group' && filters.group !== 'all' && !groupsOf(it).some(function (g) { return sameText(g, filters.group); })) return false;
    return matchesSearch(it);
  }
  // Shared items split by who they're for (it.ag = an Agent item, stamped by the server). Agents see only Agent items;
  // SEs and Admins pick Mine / Agents / Both (agView). Without units or a role nothing is hidden.
  var agView = pref('tb-agents', 'mine');
  function agentView() { return !unitsOn || !myRole ? 'both' : myRole === 'agent' ? 'agents' : agView; }
  function agentHides(it) { var v = agentView(); return !!it._src && (v === 'agents' ? !it.ag : v === 'mine' && !!it.ag); }
  // A chip with the maker's unit character on an Agent item, in the SE's Both view.
  function agentChip(it) {
    if (!it.ag || myRole === 'agent' || agentView() !== 'both') return '';
    var l = String(it.ag).toLowerCase(), adm = admins.indexOf(l) >= 0, se = adm || people[l] === 'se', role = adm ? 'Admin' : 'SE';
    var u = allUnits.filter(function (x) { return x.members.some(function (m) { return m.toLowerCase() === l; }); })[0];
    return '<span class="chip agchip" title="' + (se ? 'Added for agents by @' : 'Added by @') + esc(it.ag) + (se ? ' (' + role + ')' : ' (Agent)') + '">' +
      (u ? Crew.unitSvg(u.char, 16, false) : '') + (se ? 'From ' + role : '@' + esc(it.ag)) + '</span>';
  }
  function matchesView(it) {
    var st = it.status || 'open';
    if (filters.view === 'active') return st !== 'done';
    if (filters.view === 'all') return true;
    return st === filters.view;
  }
  function notDone(it) { return it.status !== 'done'; }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* ==========================================================
   * Board rendering
   * ========================================================== */
  // Title plus the description icon. The icon is glued to the last word so it
  // never wraps onto a line of its own.
  function titleWithNote(it) {
    var t = String(it.title || '');
    if (!it.note) return esc(t);
    var icon = '<span class="has-note" title="Has a description" aria-label="Has a description">' + ICON.note + '</span>';
    var cut = t.lastIndexOf(' ');
    return esc(t.slice(0, cut + 1)) + '<span class="nw">' + esc(t.slice(cut + 1)) + icon + '</span>';
  }

  function weekTime(it) {
    var wk = TU.weekStart(new Date());
    return (it.time || []).reduce(function (n, e) { return e.day >= wk ? n + e.mins : n; }, 0);
  }
  function cardHTML(it, showProject) {
    var st = it.status || 'open';
    var running = !!board.timer && board.timer.item === it.id;
    var h = '<article class="card s-' + st + (running ? ' timing' : '') + '" data-id="' + esc(it.id) + '" draggable="true" tabindex="0" aria-label="' + esc(it.title) + '">';
    var ih = it.project === IN_HOUSE; // ongoing all year: no done tick or status
    h += ih ? '<span class="check ongoing" aria-hidden="true">' + ICON.clock + '</span>'
      : '<button class="check" data-act="done" aria-label="' + (st === 'done' ? 'Mark not done' : 'Mark done') + '">' + ICON.check + '</button>';
    h += '<h3 class="ct">' + itemDot(it) + titleWithNote(it) + '</h3>';
    h += '<button class="more" data-act="more" aria-label="More actions" aria-haspopup="menu" aria-expanded="false">' + ICON.more + '</button>';
    h += '<div class="meta">';
    h += ih ? '<span class="pill ongoing" title="In-house items stay open all year">Ongoing</span>'
      : '<button class="pill ' + st + '" data-act="status" aria-haspopup="menu" title="Change status">' + SLAB[st] + '</button>';
    if (showProject && it.project) h += projChip(it.project);
    h += agentChip(it);
    // Items left behind in an earlier stage say so; current-stage items stay clean.
    if (staged(it.project) && stageIdx(itemStage(it)) < stageIdx(projStage(it.project))) h += stageChip(itemStage(it), 'From an earlier stage');
    groupsOf(it).forEach(function (g) {
      var on = filters.group !== 'all' && sameText(g, filters.group);
      h += '<button class="chip grp' + (on ? ' on' : '') + '" data-act="group" data-g="' + esc(g) + '" aria-pressed="' + on + '" title="' +
        (on ? 'Stop filtering by ' : 'Show only ') + esc(g) + '">' + esc(g) + '</button>';
    });
    var steps = it.subtasks || [];
    if (steps.length) {
      var sdone = stepsDone(it), label = sdone + ' of ' + steps.length + ' steps done';
      h += '<span class="steps' + (sdone === steps.length ? ' all' : '') + '" title="' + label + '" aria-label="' + label + '">' +
        ICON.steps + sdone + '/' + steps.length + '</span>';
    }
    var links = it.snippets || [];
    if (links.length) {
      var llabel = plural(links.length, 'linked snippet', 'linked snippets');
      h += '<span class="links" title="' + llabel + '" aria-label="' + llabel + '">' + ICON.link + links.length + '</span>';
    }
    var tt = ih ? weekTime(it) : timeTotal(it);
    if (tt) {
      var tlabel = ih ? 'This week: ' + TU.fmtMins(tt) : 'Time logged: ' + TU.fmtMins(tt);
      h += '<span class="ttl" title="' + tlabel + '" aria-label="' + tlabel + '">' + ICON.clock + TU.fmtMins(tt) + '</span>';
    }
    if (running) {
      h += '<button class="trun" data-act="timer-stop" title="Stop the timer" aria-label="Stop the timer"><i class="trun-dot" aria-hidden="true"></i>' +
        '<span class="t-live">' + clockNow() + '</span>' + ICON.stop + '</button>';
    } else {
      h += '<button class="tstart" data-act="timer-start" title="Start a timer" aria-label="Start a timer on ' + esc(it.title) + '">' + ICON.play + '</button>';
    }
    h += '</div></article>';
    return h;
  }

  // solo: the board shows only this priority, so its crew member sits in the page header instead.
  // cat: an In-house category band (no crew member) instead of a priority band.
  function bandHTML(p, showProject, solo, cat) {
    var all = board.items.filter(function (i) { return (cat ? catOf(i) : (i.prio || 'medium')) === p.k && inScope(i); });
    var open = all.filter(function (i) { return notDone(i) && matchesView(i); })
      .sort(function (a, b) { return SRANK[a.status || 'open'] - SRANK[b.status || 'open']; });
    var done = all.filter(function (i) { return i.status === 'done'; });
    var openCount = all.filter(notDone).length;
    var bwho = Crew.BAND[p.k];
    var hint = solo || cat ? '' : Crew.sprite(bwho, 'sleep', 22, true);

    var none = !(filters.view === 'done' ? done.length : open.length || (filters.view === 'all' && done.length)); // nothing to show: one line on a phone
    var h = '<section class="band ' + (cat ? 'cat-' : '') + p.k + (none ? ' band-empty' : '') + '" data-band="' + p.k + '">';
    h += '<div class="band-head"><span class="band-dot"></span>' + (solo || cat ? '' : Crew.slotHTML(p.k, bwho, Crew.bandMood(all, bwho), 26)) + '<h2 class="band-name">' + p.name + '</h2>';
    if (openCount) h += '<span class="band-count" title="Not done">' + openCount + '</span>';
    if (none) h += '<span class="band-none">Nothing open</span>';
    h += '<button class="band-add" data-act="band-add" data-p="' + p.k + '" title="Add a ' + p.name + ' item" aria-label="Add a ' + p.name + ' item">' + ICON.plus + '</button></div>';

    if (filters.view === 'done') {
      h += '<div class="band-body" data-band="' + p.k + '">' +
        (done.length ? done.map(function (i) { return cardHTML(i, showProject); }).join('') : '<p class="drophint">' + hint + (filters.q ? 'No matches' : 'Nothing done yet') + '</p>') + '</div>';
    } else {
      var emptyMsg = filters.q ? 'No matches' : (filters.view === 'all' || filters.view === 'active' ? 'Nothing open. Drop a card here' : 'None');
      h += '<div class="band-body" data-band="' + p.k + '">' +
        (open.length ? open.map(function (i) { return cardHTML(i, showProject); }).join('')
                     : '<p class="drophint">' + hint + emptyMsg + '</p>') + '</div>';
      if (filters.view === 'all' && done.length) {
        var ex = !!openDone[p.k];
        h += '<button class="done-toggle" data-act="done-toggle" data-p="' + p.k + '" aria-expanded="' + ex + '">' +
             '<span class="ok">' + ICON.check + '</span>' + done.length + ' done' + ICON.chev + '</button>';
        if (ex) h += '<div class="band-body done-body" data-band="' + p.k + '">' + done.map(function (i) { return cardHTML(i, showProject); }).join('') + '</div>';
      }
    }
    return h + '</section>';
  }

  // Search hits from In-house, as one last band on the other views: no crew, no +, not a drop target.
  function ihHitsHTML() {
    var hits = board.items.filter(function (i) { return i.project === IN_HOUSE && matchesSearch(i); });
    if (!hits.length) return '';
    return '<section class="band cat-ih" data-ihhits="1"><div class="band-head"><span class="band-dot"></span><h2 class="band-name">In-house</h2>' +
      '<span class="band-count">' + hits.length + '</span></div><div class="band-body">' +
      hits.map(function (i) { return cardHTML(i, false); }).join('') + '</div></section>';
  }
  // This week / month / year of all In-house time (the year restarts when Start <year> archives the old time).
  function ihSummaryHTML() {
    var day = todayStr(), wk = TU.weekStart(new Date()), t = [0, 0, 0];
    board.items.forEach(function (it) {
      if (it.project !== IN_HOUSE) return;
      (it.time || []).forEach(function (e) {
        if (e.day >= wk) t[0] += e.mins;
        if (e.day.slice(0, 7) === day.slice(0, 7)) t[1] += e.mins;
        if (e.day.slice(0, 4) === day.slice(0, 4)) t[2] += e.mins;
      });
    });
    return ['This week', 'This month', 'This year'].map(function (lab, i) {
      return '<span class="ih-t">' + lab + ' <b>' + TU.fmtMins(t[i]) + '</b></span>';
    }).join(' <span class="ih-sep" aria-hidden="true">·</span> ');
  }
  // All my time on a project's items (archived ones too), rounded like the Timesheet and the company system.
  // Shared projects: only my own time (their items carry my sharedTime).
  function projTotalHTML(name) {
    var t = tsItems().reduce(function (n, x) { return x.it.project === name ? n + TU.itemRounded(x.it.time) : n; }, 0);
    return '<span class="ih-t" title="All the time you’ve logged on this project, rounded like the Timesheet">Your time <b>' + TU.fmtMins(t) + '</b></span>';
  }
  // Open an In-house item from a search hit: switch to the In-house view and clear the search.
  function openInHouseItem(id) {
    filters.prio = 'all'; filters.project = IN_HOUSE; filters.group = 'all';
    filters.q = ''; boardSearch.value = '';
    render(); openDetail(id);
  }

  function statsHTML(scoped) {
    var n = {
      active: scoped.filter(notDone).length,
      doing: scoped.filter(function (i) { return i.status === 'doing'; }).length,
      testing: scoped.filter(function (i) { return i.status === 'testing'; }).length,
      blocked: scoped.filter(function (i) { return i.status === 'blocked'; }).length,
      done: scoped.filter(function (i) { return i.status === 'done'; }).length
    };
    var tiles = [
      { k: 'active',  lab: 'Not done', c: 'var(--acc)' },
      { k: 'doing',   lab: 'Doing',    c: SCOLOR.doing },
      { k: 'testing', lab: 'Testing',  c: SCOLOR.testing },
      { k: 'blocked', lab: 'Blocked',  c: SCOLOR.blocked },
      { k: 'done',    lab: 'Done',     c: SCOLOR.done }
    ];
    return tiles.map(function (t) {
      return '<button class="stat" style="--c:' + t.c + '" data-view="' + t.k + '" aria-pressed="' + (filters.view === t.k) + '" title="Show only ' + t.lab.toLowerCase() + ' items (click again for all)">' +
        '<span class="stat-ico">' + ICON[t.k] + '</span><span class="stat-lab">' + t.lab + '</span><span class="stat-num">' + n[t.k] + '</span></button>';
    }).join('');
  }

  // Removable chips for every active filter, shown under the board title.
  var VIEW_LAB = { active: 'Not done', doing: 'Doing', testing: 'Testing', blocked: 'Blocked', done: 'Done' };
  function activeFiltersHTML() {
    var f = [];
    if (filters.prio !== 'all' && filters.project !== IN_HOUSE) f.push({ k: 'prio', lab: 'Priority', v: PLAB[filters.prio] });
    if (filters.project !== 'all') f.push({ k: 'project', lab: 'Project', v: filters.project });
    if (filters.group !== 'all') f.push({ k: 'group', lab: 'Group', v: filters.group });
    if (filters.view !== 'all') f.push({ k: 'view', lab: 'Status', v: VIEW_LAB[filters.view] });
    if (filters.q.trim()) f.push({ k: 'q', lab: 'Search', v: '“' + filters.q.trim() + '”' });
    if (!f.length) return '';
    return f.map(function (x) {
      return '<span class="fchip' + (x.k === 'project' ? ' fchip-proj' : '') + '">' + x.lab + ': <b>' + esc(x.v) + '</b><button data-clear="' + x.k + '" aria-label="Remove ' + x.lab.toLowerCase() + ' filter" title="Remove">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></button></span>';
    }).join('') + (f.length > 1 ? '<button class="fclear" data-clear="all">Clear all</button>' : '');
  }
  function clearFilter(k) {
    if (k === 'all' || k === 'prio') filters.prio = 'all';
    if (k === 'all' || k === 'project') filters.project = 'all';
    if (k === 'all' || k === 'group') filters.group = 'all';
    if (k === 'all' || k === 'view') filters.view = 'all';
    if (k === 'all' || k === 'q') { filters.q = ''; document.getElementById('boardSearch').value = ''; }
    render();
  }
  document.getElementById('activeFilters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-clear]'); if (b) clearFilter(b.dataset.clear);
  });

  // Mine / Agents / Both at the end of the title row: SE and Admin only, and only when shared items are in view.
  function renderAgentSwitch(sw, items, project) {
    sw = sw || document.getElementById('agSw'); items = items || board.items; project = project || filters.project;
    var pool = !unitsOn || myRole === 'agent' || !myRole ? [] : items.filter(function (i) { return i._src && (project === 'all' || i.project === project); });
    sw.hidden = !pool.length;
    if (sw.hidden) return;
    var n = { mine: 0, agents: 0 };
    pool.forEach(function (i) { n[i.ag ? 'agents' : 'mine']++; });
    sw.querySelectorAll('[data-ag]').forEach(function (b) {
      var k = b.dataset.ag;
      b.setAttribute('aria-pressed', String(k === agView));
      if (k !== 'both') b.querySelector('i').textContent = n[k];
    });
  }
  ['agSw', 'archAgSw'].forEach(function (id) {
    document.getElementById(id).addEventListener('click', function (e) {
      var b = e.target.closest('[data-ag]'); if (!b) return;
      agView = b.dataset.ag; setPref('tb-agents', agView); render(); if (archive) renderArchive();
    });
  });

  var boardTop = 'Board';
  function render() {
    var scoped = board.items.filter(inScope);
    var showProject = filters.project === 'all';
    var ih = filters.project === IN_HOUSE; // the In-house view: category bands, no priority
    var prioF = ih ? 'all' : filters.prio;
    var bands = ih ? CATS : prioF === 'all' ? PRIOS : PRIOS.filter(function (p) { return p.k === prioF; });

    // header
    var title = 'All items';
    if (prioF !== 'all') title = PLAB[prioF] + ' priority';
    else if (filters.project !== 'all') title = esc(filters.project);
    else if (filters.group !== 'all') title = esc(filters.group);
    document.getElementById('boardTitle').innerHTML = title;
    // the phone top bar carries the board's name (the big title is hidden there)
    var pj = filters.project !== 'all' && !ih && filters.project !== '(no project)' && prioF === 'all';
    boardTop = title === 'All items' ? 'Board' : (pj ? '<i class="top-dot" style="--c:' + pcDot(projColor(filters.project)) + '"></i>' : '') + title;
    if (page === 'board') document.getElementById('topTitle').innerHTML = boardTop;
    renderAgentSwitch();
    // One priority on screen: its own crew member leads the page; otherwise Blip does (In-house: the whole crew).
    var soloWho = prioF !== 'all' && Crew.BAND[prioF];
    // A project board: pilot Hoot (scarf in the project colour) and Zip; All items: pilot Hoot, classic scarf; In-house: orange Blip, Hoot and my unit's character.
    var pk = filters.project !== 'all' && !ih ? pcVar(projColor(filters.project)) : null;
    document.getElementById('boardBlip').innerHTML = ih
      ? Crew.slotHTML('ih-blipo', 'blipo', 'idle', 38) + Crew.slotHTML('ih-hoot', 'hoot', 'idle', 38) +
        (Crew.enabled() && unitsOn && myUnit ? '<span class="crew-slot" data-unit-char>' + Crew.unitSvg(myUnit.char, 38, false) + '</span>' : '')
      : soloWho
      ? Crew.slotHTML(prioF, soloWho, Crew.bandMood(scoped.filter(function (i) { return (i.prio || 'medium') === prioF; }), soloWho), 38)
      : pk ? Crew.slotHTML('pilot', 'pilot', 'idle', 42, false, pk) + Crew.slotHTML('zip', 'zip', 'idle', 32, false, pk) : radarPilot();
    var sumEl = document.getElementById('ihSum');
    var onProj = filters.project !== 'all' && !ih;
    if (onProj && !archLoaded) loadArchive(); // archived items' time counts in the project total
    sumEl.hidden = !ih && !onProj; sumEl.innerHTML = ih ? ihSummaryHTML() : onProj ? projTotalHTML(filters.project) : '';
    var af = activeFiltersHTML(), afEl = document.getElementById('activeFilters');
    afEl.innerHTML = af; afEl.hidden = !af;
    var done = scoped.filter(function (i) { return i.status === 'done'; }).length;
    archDoneBtn.hidden = !done;
    document.getElementById('archDoneLab').innerHTML = '<span class="lab-long">Archive ' + done + ' done</span><span class="lab-short">Archive ' + done + '</span>';
    // In-house items never finish, so they stay out of the done count (and the In-house view has no progress).
    var counted = scoped.filter(function (i) { return i.project !== IN_HOUSE; }).length;
    document.querySelector('.hero-foot').style.display = filters.project === IN_HOUSE ? 'none' : '';
    document.getElementById('doneN').textContent = done;
    document.getElementById('totN').textContent = counted;
    document.getElementById('leftN').textContent = counted - done;
    var pct = counted ? Math.round(done / counted * 100) : 0;
    document.getElementById('barFill').style.width = pct + '%';
    document.getElementById('donePct').textContent = pct + '%';
    var gf = document.getElementById('groupFilter');
    document.getElementById('groupFilterLab').innerHTML = filters.group === 'all'
      ? '<span class="lab-long">All groups</span><span class="lab-short">Groups</span>' : esc(filters.group);
    gf.classList.toggle('on', filters.group !== 'all');
    gf.hidden = !allGroups().length;
    document.getElementById('stats').innerHTML = statsHTML(scoped);

    // layout
    boardEl.classList.toggle('compact', layout === 'compact');
    boardEl.classList.toggle('single', bands.length === 1);
    document.querySelectorAll('#layoutSw [data-layout]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.layout === layout));
    });

    if (!board.items.length) {
      boardEl.innerHTML = lostBanner() + (filters.project !== 'all' && !ih ? Crew.bubble('pilot', 'idle', 52, 'No items yet. Click <b>Add item</b> to create your first one.', pcVar(projColor(filters.project))) : Crew.bubble('blip', 'happy', 52, 'No items yet. Click <b>Add item</b> to create your first one.'));
    } else {
      boardEl.innerHTML = lostBanner() + bands.map(function (p) { return bandHTML(p, showProject, !!soloWho, ih); }).join('') +
        (!ih && filters.q.trim() ? ihHitsHTML() : '');
    }

    renderStageBar();
    renderNav();
    renderTimerBar();
    applyAccent();
    if (detailId) renderDetail();
    if (page === 'snippets') renderSnippets(); // "Used for" reads from the board
    if (page === 'timesheet') renderTimesheet();
  }

  /* ---------- stage track (board filtered to one project) ---------- */
  var stageBarEl = document.getElementById('stageBar');
  function renderStageBar() {
    var name = filters.project, more = document.getElementById('topMore');
    more.hidden = true; // the phone's ⋯ menu (Documents, Settings, Compact view) only belongs to a staged project
    if (name === 'all' || name === '(no project)' || board.projects.indexOf(name) < 0) {
      stageBarEl.hidden = true; stageBarEl.innerHTML = ''; return;
    }
    if (name === IN_HOUSE) {
      // No stages: offer the starter items while the project is empty.
      var hi = board.items.some(function (i) { return i.project === IN_HOUSE; }) ? '' :
        '<p class="stage-hint">Your home for work that isn’t a client project.</p>' +
        (pref('tb-no-starters', '') ? '' : '<span class="starter"><button type="button" class="btn primary sm" data-starter="1">Add ' + STARTERS.join(', ') + '</button>' +
          '<button type="button" class="starter-x" data-starter-hide="1" aria-label="Hide this suggestion" title="Hide this suggestion">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></button></span>');
      var yr = new Date().getFullYear();
      if (board.items.some(function (i) { return i.project === IN_HOUSE && (i.time || []).some(function (e) { return e.day < yr + '-01-01'; }); })) {
        hi += '<button type="button" class="btn sm" data-newyear="1" title="Move last year’s In-house time to the Archive and start ' + yr + ' fresh">Start ' + yr + '</button>';
      }
      hi += snipsBtn(name);
      stageBarEl.innerHTML = hi; stageBarEl.hidden = !hi; return;
    }
    var cur = stageIdx(projStage(name));
    var ro = !!sharedOf(name) && !canShare(); // an Agent only looks at a shared project's stages
    var h = '<div class="stage-track" role="group" aria-label="Stage of ' + esc(name) + '">';
    STAGES.forEach(function (s, i) {
      var cls = i < cur ? 'done' : i === cur ? 'cur' : 'todo';
      var cur_ = i === cur ? ' aria-current="step" aria-label="' + s.name + ' (current stage)"' : '';
      var inner = (i < cur ? ICON.check : '') + '<span>' + s.name + '</span>';
      h += ro ? '<span class="stage-seg ro ' + cls + '"' + cur_ + '>' + inner + '</span>'
        : '<button type="button" class="stage-seg ' + cls + '" data-stage="' + s.k + '"' +
          (i === cur ? cur_ : ' title="' + (i < cur ? 'Move back to ' : 'Move to ') + s.name + '"') + '>' + inner + '</button>';
    });
    h += '</div>';
    var last = cur === STAGES.length - 1;
    // phone: a compact card instead of the track (tap it to show the track again); desktop hides it
    h += '<div class="stage-card"><button type="button" class="stage-info" data-stage-toggle="1" aria-expanded="' + stageBarEl.classList.contains('show-track') + '" aria-label="Stage ' + (cur + 1) + ' of ' + STAGES.length + ': ' + STAGES[cur].name + '. Show all stages">' +
      '<b>' + STAGES[cur].name + '</b><span>Stage ' + (cur + 1) + ' of ' + STAGES.length + (last ? '' : ' · next: ' + STAGES[cur + 1].name) + '</span>' +
      '<span class="stage-dashes" aria-hidden="true">' + STAGES.map(function (_, i) { return '<i class="' + (i < cur ? 'done' : i === cur ? 'cur' : '') + '"></i>'; }).join('') + '</span></button>' +
      (ro ? '' : '<button type="button" class="btn primary sm" data-stage-go="1"' + (last ? ' aria-label="Close project"' : '') + '>Move on</button>') + '</div>';
    if (!ro) h += '<button type="button" class="btn primary sm stage-next" data-stage-next="1">' +
      (last ? 'Close project' : 'Move to ' + STAGES[cur + 1].name) + '</button>';
    h += snipsBtn(name) + docsBtn(name);
    h += '<button type="button" class="btn sm stage-snips" data-settings="1" aria-haspopup="dialog" title="Colour, sharing, close and remove">' + ICON.wrench + 'Settings</button>';
    stageBarEl.innerHTML = h;
    stageBarEl.hidden = false;
    more.hidden = false;
    // On a narrow screen the track scrolls sideways: keep the current stage in view.
    var tr = stageBarEl.querySelector('.stage-track'), seg = stageBarEl.querySelector('.stage-seg.cur');
    if (tr.scrollWidth > tr.clientWidth) tr.scrollLeft = Math.max(0, seg.offsetLeft - 40);
  }
  function startNewYear() {
    var yr = new Date().getFullYear(), last = yr - 1;
    confirmDialog({ title: 'Start ' + yr + '?', ok: 'Start ' + yr, plain: true,
      message: 'Time logged on In-house items before 1 January moves to the Archive as “<item> (' + last + ')”, and the items start ' + yr + ' with no time. Old Timesheet weeks still show it.' }).then(function (ok) {
      if (!ok) return;
      api('POST', '/api/inhouse/new-year', { year: yr }).then(function (r) {
        toast(r.moved ? last + ' time archived on ' + plural(r.moved, 'item', 'items') + '. Happy ' + yr + '!' : 'Nothing from ' + last + ' to archive.', true);
        archive = null; archLoaded = false;
        return loadBoard().then(function () { if (page === 'timesheet' || page === 'archive') loadArchive(); });
      }, function (err) {
        toast(err.offline ? 'You’re offline. Start ' + yr + ' once you’re back online.' : err.message);
      });
    });
  }
  var STARTERS = ['Admin', 'Research', 'Webinars', 'Certification exams'];
  function snipsBtn(name) {
    var psn = projectSnippets(name);
    return !psn.length ? '' : '<button type="button" class="btn sm stage-snips" data-snips="1" aria-haspopup="menu" aria-expanded="false" title="Snippets linked to ' + esc(name) + '">' +
        ICON.code + 'Snippets <span class="c">' + psn.length + '</span></button>';
  }
  stageBarEl.addEventListener('click', function (e) {
    var name = filters.project;
    var sb = e.target.closest('[data-snips]');
    if (sb) {
      if (popAnchor === sb) return closePop(true);
      var html = projectSnippets(name).map(function (r) {
        var how = [];
        if (r.direct) how.push('project');
        if (r.items) how.push(plural(r.items, 'item', 'items'));
        return '<button role="menuitem" data-sid="' + esc(r.s.id) + '"><span class="pp-t">' + esc(r.s.title) + '</span>' +
          '<span class="lang">' + esc(LANG_LABEL[r.s.language] || r.s.language) + '</span><span class="pp-how">' + how.join(' + ') + '</span></button>';
      }).join('');
      if (html) openPop(sb, '<p class="pop-label">Snippets for ' + esc(name) + '</p>' + html, function (d) { if (d.sid) openSnippetPage(d.sid); });
      return;
    }
    if (e.target.closest('[data-docs]')) { openDocs(name); return; }
    if (e.target.closest('[data-settings]')) { openSettings(name); return; }
    if (e.target.closest('[data-newyear]')) { startNewYear(); return; }
    if (e.target.closest('[data-starter-hide]')) { setPref('tb-no-starters', '1'); renderStageBar(); return; }
    if (e.target.closest('[data-starter]')) {
      var items = STARTERS.map(function (t) { return { id: 'i-' + rid(), title: t, project: IN_HOUSE, prio: 'low', cat: t === 'Admin' ? 'admin' : 'training', group: '', status: 'open' }; });
      change({ t: 'item.batch', m: 'POST', u: '/api/items/batch', b: { items: items }, k: items[0].id, label: items.length + ' items' });
      return;
    }
    var tg = e.target.closest('[data-stage-toggle]');
    if (tg) { tg.setAttribute('aria-expanded', String(stageBarEl.classList.toggle('show-track'))); return; }
    if (e.target.closest('[data-stage-next], [data-stage-go]')) {
      var cur = stageIdx(projStage(name));
      if (cur === STAGES.length - 1) closeProject(name); else moveProjectStage(name, STAGES[cur + 1].k);
      return;
    }
    var seg = e.target.closest('[data-stage]');
    if (seg) moveProjectStage(name, seg.dataset.stage);
  });
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function moveProjectStage(name, key) {
    var from = stageIdx(projStage(name)), to = stageIdx(key);
    if (to < 0 || to === from || board.projects.indexOf(name) < 0) return;
    var label = STAGES[to].name, mine = board.items.filter(function (i) { return i.project === name; });
    var title, msg, toArchive = [];
    if (to < from) {
      title = 'Move ' + name + ' back to ' + label + '?';
      msg = 'Nothing is archived. New items will go into ' + label + '.';
    } else {
      toArchive = mine.filter(function (i) { return i.status === 'done' && stageIdx(itemStage(i)) < to; });
      var n = toArchive.length, m = mine.filter(notDone).length;
      title = 'Move ' + name + ' to ' + label + '?';
      msg = (n ? plural(n, 'done item moves', 'done items move') + ' to the Archive.' : 'No done items to archive.') + ' ' +
        (m ? plural(m, 'unfinished item stays', 'unfinished items stay') + ' on the board.' : 'No unfinished items.');
    }
    confirmDialog({ title: title, message: msg, ok: 'Move', plain: true }).then(function (ok) {
      if (!ok) return;
      withTimerStopped(toArchive.map(function (i) { return i.id; }), function () {
        var now = new Date().toISOString();
        change({ t: 'proj.stage', m: 'POST', u: '/api/projects/' + encodeURIComponent(name) + '/stage', b: { stage: key }, k: name, label: name,
          snap: { from: projStage(name), colors: {}, items: toArchive.map(function (i) { var c = clone(i); c.archivedAt = now; c.stage = itemStage(i); return c; }) } });
        toast(name + ' moved to ' + label, true);
      });
    });
  }

  /* ---------- sidebar ---------- */
  // All items: pilot Hoot in a small radar disc like the app icon; the sweep turns once, on the first paint only.
  var radarSwept = false;
  function radarPilot() {
    var pilot = Crew.slotHTML('pilot', 'pilot', 'idle', 28, false, null);
    if (!pilot) return ''; // crew off
    var cls = 'radar' + (radarSwept ? '' : ' sweep'); radarSwept = true;
    return '<span class="' + cls + '" aria-hidden="true"><i style="left:30px;top:9px"></i><i style="left:10px;top:14px"></i><i style="left:6px;top:31px"></i>' + pilot + '</span>';
  }
  function renderNav() {
    var open = board.items.filter(function (i) { return notDone(i) && !agentHides(i); });
    var rest = open.filter(function (i) { return i.project !== IN_HOUSE; }); // In-house has its own entry
    document.getElementById('navBoardCount').textContent = rest.length || '';

    document.getElementById('navPrios').innerHTML = PRIOS.map(function (p) {
      var n = rest.filter(function (i) { return (i.prio || 'medium') === p.k; }).length;
      return '<button class="nav-item" data-nav="prio" data-v="' + p.k + '"' + (page === 'board' && filters.prio === p.k ? ' aria-current="page"' : '') + '>' +
        '<span class="nav-dot" style="--c:' + PCOLOR[p.k] + '"></span><span>' + p.name + '</span><span class="nav-count">' + (n || '') + '</span></button>';
    }).join('');

    var projs = projectOrder();
    var fa = reorder && !drag && document.activeElement && document.activeElement.classList.contains('nav-grip') ? document.activeElement.dataset.v : null; // keep focus on the moved row's handle
    if (!drag) document.getElementById('navProjects').innerHTML = projs.length ? projs.map(function (p) { // not mid-drag: a re-render would drop the row being dragged
      var n = open.filter(function (i) { return (i.project || '(no project)') === p; }).length;
      var pk = projColor(p);
      if (reorder) { // a plain row, not a button: the handle inside is the button
        return '<div class="nav-item nav-re">' + (p === IN_HOUSE ? '<span class="nav-grip-gap" aria-hidden="true"></span>' : '<button class="nav-grip" data-v="' + esc(p) + '" aria-label="Move ' + esc(p) + '" title="Drag to move, or press the up and down arrow keys">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></button>') +
          '<span class="nav-dot" style="--c:' + pcDot(pk) + '"></span><span class="nav-name">' + esc(p) + '</span></div>';
      }
      return '<button class="nav-item" data-nav="project" data-v="' + esc(p) + '"' + (pk ? ' style="--acc:' + pcVar(pk) + '"' : '') +
        (page === 'board' && filters.project === p ? ' aria-current="page"' : '') + '>' +
        '<span class="nav-dot" style="--c:' + pcDot(projColor(p)) + '"></span><span class="nav-name">' + esc(p) + sharedBadge(p) +
        (staged(p) && board.projects.indexOf(p) >= 0 ? '<span class="nav-stage"> · ' + stageName(projStage(p)) + '</span>' : '') +
        '</span><span class="nav-count">' + (n || '') + '</span>' + projectDot(p) + '</button>';
    }).join('') : '<p class="nav-empty">No projects yet</p>';
    if (fa !== null) [].filter.call(document.querySelectorAll('#navProjects .nav-grip'), function (x) { return x.dataset.v === fa; }).forEach(function (x) { x.focus(); });

    var allBoard = page === 'board' && filters.prio === 'all' && filters.project === 'all' && filters.group === 'all';
    setCurrent(document.getElementById('navBoard'), allBoard);
    setCurrent(document.getElementById('navSnips'), page === 'snippets');
    setCurrent(document.getElementById('navArchive'), page === 'archive');
    setCurrent(document.getElementById('navTimesheet'), page === 'timesheet');
    document.getElementById('navRace').hidden = !unitsOn;
    setCurrent(document.getElementById('navRace'), page === 'race');
    var rd = document.getElementById('navRaceDot'), on = raceDotOn(), rp = pulseOf('race', raceEventAt), rdot = rd.firstElementChild;
    rd.hidden = !on;
    rdot.className = 'dot' + rp.cls; rdot.style.cssText = rp.style;
    // Not before the board has loaded: the first renders would overwrite the view still waiting to be restored.
    if (boardLoaded) setPref('tb-last-view', JSON.stringify({ page: page, prio: filters.prio, project: filters.project }));
  }
  function setCurrent(el, on) { if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); }

  document.getElementById('side').addEventListener('click', function (e) {
    var b = e.target.closest('[data-nav]'); if (!b) return;
    var k = b.dataset.nav;
    if (k === 'invites') { closeMenu(); return openInv(); }
    if (k === 'snippets' || k === 'archive' || k === 'timesheet' || k === 'race') { showPage(k); }
    else {
      if (k === 'project') visitProject(b.dataset.v);
      filters.prio = k === 'prio' ? b.dataset.v : 'all';
      filters.project = k === 'project' ? b.dataset.v : 'all';
      filters.group = 'all';
      showPage('board');
      render();
    }
    closeMenu();
  });

  // Reorder mode: the Projects rows get a drag handle (and ArrowUp/ArrowDown on it); each move is saved at once, in my own board only.
  var reorder = false, reBtn = document.getElementById('navReorder');
  function setReorder(on) {
    if (on && document.getElementById('navProjHead').getAttribute('aria-expanded') !== 'true') document.getElementById('navProjHead').click();
    reorder = on;
    reBtn.textContent = on ? 'Done' : '\u2195'; reBtn.classList.toggle('txt', on);
    reBtn.setAttribute('aria-label', on ? 'Finish reordering projects' : 'Reorder projects'); reBtn.title = on ? 'Finish reordering' : 'Reorder projects';
    renderNav(); reBtn.focus();
  }
  reBtn.addEventListener('click', function () { setReorder(!reorder); });
  document.getElementById('side').addEventListener('keydown', function (e) { if (e.key === 'Escape' && reorder) setReorder(false); });
  // Move one project to place `to` among the movable ones and save it once (only if it changed).
  function moveProject(name, to) {
    var list = projectOrder().filter(function (p) { return p !== IN_HOUSE; }), i = list.indexOf(name);
    if (i < 0 || to < 0 || to >= list.length || to === i) return;
    list.splice(to, 0, list.splice(i, 1)[0]);
    change({ t: 'order.set', m: 'PUT', u: '/api/project-order', b: { order: list }, label: 'Project order' });
    document.getElementById('navLive').textContent = name + ' moved to position ' + (to + 1) + ' of ' + list.length;
  }
  var navP = document.getElementById('navProjects');
  navP.addEventListener('keydown', function (e) {
    var g = e.target.closest('.nav-grip'); if (!g || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    moveProject(g.dataset.v, projectOrder().filter(function (p) { return p !== IN_HOUSE; }).indexOf(g.dataset.v) + (e.key === 'ArrowUp' ? -1 : 1));
  });
  // Drag a handle with a pointer (mouse or touch): the row follows the pointer, the rows it passes shift aside; the DOM is only re-rendered on release.
  var drag = null;
  function dragEnd(save) {
    var d = drag; if (!d) return;
    drag = null;
    document.removeEventListener('keydown', dragKey, true);
    d.rows.forEach(function (r) { r.style.transform = ''; r.classList.remove('dragging'); });
    if (save) moveProject(d.rows[d.from].querySelector('.nav-grip').dataset.v, d.to);
    renderNav();
  }
  function dragKey(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); dragEnd(false); } }
  navP.addEventListener('pointerdown', function (e) {
    var g = e.target.closest('.nav-grip'); if (!g || e.button) return;
    var rows = [].filter.call(navP.querySelectorAll('.nav-re'), function (r) { return r.querySelector('.nav-grip'); }), row = g.closest('.nav-re'), from = rows.indexOf(row);
    e.preventDefault(); g.setPointerCapture(e.pointerId); g.focus();
    drag = { rows: rows, from: from, to: from, y: e.clientY, id: e.pointerId, r: rows.map(function (x) { return x.getBoundingClientRect(); }) };
    row.classList.add('dragging');
    document.addEventListener('keydown', dragKey, true);
  });
  navP.addEventListener('pointermove', function (e) {
    var d = drag; if (!d || e.pointerId !== d.id) return;
    var r = d.r, f = r[d.from], last = r.length - 1;
    var dy = Math.max(r[0].top - f.top, Math.min(r[last].top - f.top, e.clientY - d.y)), mid = f.top + f.height / 2 + dy, to = 0;
    r.forEach(function (x, k) { var m = x.top + x.height / 2; if (k !== d.from && (k > d.from ? m <= mid : m < mid)) to++; }); // <= below: the clamped drag reaches the last row's midpoint exactly
    d.to = to;
    d.rows.forEach(function (row, k) {
      row.style.transform = 'translateY(' + (k === d.from ? dy : k > d.from && k <= to ? -f.height : k < d.from && k >= to ? f.height : 0) + 'px)';
    });
  });
  navP.addEventListener('pointerup', function (e) { if (drag && e.pointerId === drag.id) dragEnd(true); });
  navP.addEventListener('pointercancel', function (e) { if (drag && e.pointerId === drag.id) dragEnd(false); });

  // Projects and Board fold open and shut, and remember it on this device.
  function navFold(head, list, key) {
    function set(on) { head.setAttribute('aria-expanded', String(on)); list.hidden = !on; setPref(key, on ? 'open' : 'closed'); }
    set(pref(key, 'open') === 'open');
    head.addEventListener('click', function () { set(head.getAttribute('aria-expanded') !== 'true'); });
  }
  navFold(document.getElementById('navProjHead'), document.getElementById('navProjects'), 'tb-nav-projects');
  navFold(document.getElementById('navBoardHead'), document.getElementById('navPrios'), 'tb-nav-board');

  // mobile drawer
  var menuBtn = document.getElementById('menuBtn');
  function closeMenu() { appEl.classList.remove('menu-open'); menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', function () {
    var on = !appEl.classList.contains('menu-open');
    appEl.classList.toggle('menu-open', on); menuBtn.setAttribute('aria-expanded', String(on));
  });
  document.getElementById('scrim').addEventListener('click', closeMenu);

  /* ---------- sidebar search ---------- */
  var sq = document.getElementById('sq'), sqPop = document.getElementById('sqPop'), sqList = document.getElementById('sqList');
  var sqRows = [], sqAt = 0, SQ_MAX = 6;
  if (/Mac/.test(navigator.platform)) document.getElementById('sqKbd').textContent = '\u2318 K';
  function sqHas(q, a) { return a.some(function (x) { return String(x || '').toLowerCase().indexOf(q) >= 0; }); }
  function sqToBoard(prio, project, group) {
    filters.prio = prio; filters.project = project; filters.group = group;
    showPage('board'); render();
  }
  function sqSections(q) {
    var secs = [];
    function add(label, rows) { if (rows.length) secs.push({ label: label, rows: rows.slice(0, SQ_MAX) }); }
    add('Items', board.items.filter(function (i) { return !agentHides(i) && sqHas(q, [i.title, i.note, i.group]); }).map(function (i) {
      return { c: pcVar(projColor(i.project)), t: i.title, m: (i.project || 'No project') + ' \u00b7 ' + SLAB[i.status || 'open'],
        go: function () { showPage('board'); openDetail(i.id); } };
    }));
    add('Projects', projectOrder().filter(function (p) { return sqHas(q, [p]); }).map(function (p) {
      return { c: pcVar(projColor(p)), t: p, m: staged(p) && board.projects.indexOf(p) >= 0 ? stageName(projStage(p)) : '',
        go: function () { if (p !== '(no project)') visitProject(p); sqToBoard('all', p, 'all'); } };
    }));
    add('Groups', allGroups().filter(function (g) { return sqHas(q, [g]); }).map(function (g) {
      var n = board.items.filter(function (i) { return i.project !== IN_HOUSE && groupsOf(i).some(function (x) { return sameText(x, g); }); }).length;
      return { ring: 1, t: g, m: plural(n, 'item', 'items'), go: function () { sqToBoard('all', 'all', g); } };
    }));
    add('Snippets', (snippets || []).filter(function (x) { return sqHas(q, [x.title].concat(x.tags || [])); }).map(function (x) {
      return { c: 'var(--orange)', t: x.title, m: LANG_LABEL[x.language] || x.language, go: function () { openSnippetPage(x.id); } };
    }));
    // the archive loads on demand: nothing shows here until it has arrived
    add('Archived', (archive ? archive.items : []).filter(function (i) { return sqHas(q, [i.title, i.note]); }).map(function (i) {
      return { c: 'var(--text-3)', t: i.title, m: archProjName(i) + (fmtDate(i.archivedAt) ? ' \u00b7 Archived ' + fmtDate(i.archivedAt) : ''),
        go: function () { showPage('archive'); openArchiveDetail(i.id); } };
    }));
    return secs;
  }
  function sqOpen() { return !sqPop.hidden; }
  function sqClose() { sqPop.hidden = true; sq.setAttribute('aria-expanded', 'false'); sq.removeAttribute('aria-activedescendant'); }
  function sqShow() {
    var raw = sq.value.trim(), secs = raw ? sqSections(raw.toLowerCase()) : [], h = '';
    sqRows = []; sqAt = 0;
    secs.forEach(function (sec) {
      h += '<div role="group" aria-label="' + sec.label + '"><span class="sq-lab" aria-hidden="true">' + sec.label + '</span>';
      sec.rows.forEach(function (r) {
        h += '<div class="sq-row" role="option" id="sqo' + sqRows.length + '" data-i="' + sqRows.length + '"><span class="nav-dot' + (r.ring ? ' ring' : '') + '"' +
          (r.c ? ' style="--c:' + r.c + '"' : '') + '></span><span class="sq-t">' + esc(r.t) + '</span><span class="sq-m">' + esc(r.m) + '</span></div>';
        sqRows.push(r);
      });
      h += '</div>';
    });
    if (!sqRows.length) h = '<p class="sq-msg">' + (raw ? 'Nothing matches \u201c' + esc(raw) + '\u201d.' : 'Search items, projects, groups, snippets and the archive.') + '</p>';
    sqList.innerHTML = h;
    var r = sq.getBoundingClientRect(), phone = window.innerWidth <= 900;
    sqPop.style.top = (phone ? r.bottom + 6 : r.top) + 'px';
    sqPop.style.maxHeight = Math.min(640, window.innerHeight - (phone ? r.bottom + 6 : r.top) - 16) + 'px';
    sqPop.hidden = false; sq.setAttribute('aria-expanded', 'true');
    sqMark(sqRows.length ? 0 : -1);
  }
  function sqMark(i) {
    sqAt = i;
    Array.prototype.forEach.call(sqList.querySelectorAll('.sq-row'), function (el, j) { el.classList.toggle('on', j === i); el.setAttribute('aria-selected', String(j === i)); });
    if (i < 0) return sq.removeAttribute('aria-activedescendant');
    sq.setAttribute('aria-activedescendant', 'sqo' + i);
    document.getElementById('sqo' + i).scrollIntoView({ block: 'nearest' });
  }
  function sqPick(i) {
    var r = sqRows[i]; if (!r) return;
    sqClose(); sq.value = ''; sq.blur(); closeMenu();
    r.go();
  }
  function sqType() {
    if (!archLoaded) loadArchive().then(function () { if (sqOpen()) sqShow(); });
    sqShow();
  }
  sq.addEventListener('input', sqType);
  sq.addEventListener('focus', sqType);
  sq.addEventListener('blur', sqClose);
  window.addEventListener('resize', function () { if (sqOpen()) sqShow(); });
  sq.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (sqOpen()) sqClose(); else sq.blur(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!sqOpen()) return sqShow();
      if (sqRows.length) sqMark(Math.max(0, Math.min(sqRows.length - 1, sqAt + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter' && sqOpen()) { e.preventDefault(); sqPick(sqAt); }
  });
  // mousedown (not click) so the box keeps focus and doesn't blur first
  sqPop.addEventListener('mousedown', function (e) {
    e.preventDefault();
    var el = e.target.closest('.sq-row'); if (el) sqPick(+el.dataset.i);
  });

  /* ---------- theme ---------- */
  var themePref = pref('tb-theme', 'system');
  var darkMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function applyTheme() {
    var dark = themePref === 'dark' || (themePref === 'system' && darkMQ && darkMQ.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.querySelectorAll('#themeSw [data-theme-pref]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.themePref === themePref));
    });
  }
  document.getElementById('themeSw').addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme-pref]'); if (!b) return;
    themePref = b.dataset.themePref; setPref('tb-theme', themePref); applyTheme();
  });
  if (darkMQ) {
    var onSys = function () { if (themePref === 'system') applyTheme(); };
    if (darkMQ.addEventListener) darkMQ.addEventListener('change', onSys); else if (darkMQ.addListener) darkMQ.addListener(onSys);
  }
  applyTheme();

  /* ---------- crew ---------- */
  var crewSw = document.getElementById('crewSw');
  document.getElementById('brandOwl').innerHTML = Crew.pilotSvg(null, 36, true, true); // the logo shows even with the crew off
  function applyCrew() { crewSw.setAttribute('aria-pressed', String(Crew.enabled())); }
  crewSw.addEventListener('click', function () {
    Crew.setEnabled(!Crew.enabled()); applyCrew();
    render(); renderSnippets(); applyRoam();
  });
  Crew.onWake(Crew.refresh);
  applyCrew();

  /* ---------- header controls ---------- */
  document.getElementById('layoutSw').addEventListener('click', function (e) {
    var b = e.target.closest('[data-layout]'); if (!b) return;
    layout = b.dataset.layout; setPref('tb-layout', layout); render();
  });
  // Phone: ⋯ in the top bar (project extras) and the floating + (add).
  var topMoreBtn = document.getElementById('topMore'), fabBtn = document.getElementById('fab');
  topMoreBtn.addEventListener('click', function () {
    if (popAnchor === topMoreBtn) return closePop(true);
    var name = filters.project;
    openPop(topMoreBtn, '<button role="menuitem" data-m="docs">Documents · ' + docsOf(name).length + '</button><button role="menuitem" data-m="settings">Settings</button>' +
      '<button role="menuitemcheckbox" data-m="compact" aria-checked="' + (layout === 'compact') + '">Compact view</button>', function (d) {
      if (d.m === 'docs') openDocs(name); else if (d.m === 'settings') openSettings(name);
      else { layout = layout === 'compact' ? 'cards' : 'compact'; setPref('tb-layout', layout); render(); }
    });
  });
  fabBtn.addEventListener('click', function () {
    if (popAnchor === fabBtn) return closePop(true);
    openPop(fabBtn, '<button role="menuitem" data-m="add">Add item</button><button role="menuitem" data-m="qa">Quick add</button>', function (d) {
      document.getElementById(d.m === 'add' ? 'addBtn' : 'qaBtn').click();
    });
  });
  // Group filter on the board: works alongside the priority/project/search filters.
  var groupFilterBtn = document.getElementById('groupFilter');
  groupFilterBtn.addEventListener('click', function () {
    if (popAnchor === groupFilterBtn) return closePop(true);
    var pool = board.items.filter(function (i) { return inScope(i, 'group') && notDone(i); });
    var html = '<button role="menuitemradio" data-g="" aria-checked="' + (filters.group === 'all') + '">All groups</button>';
    html += '<hr>' + allGroups().map(function (g) {
      var n = pool.filter(function (i) { return groupsOf(i).some(function (x) { return sameText(x, g); }); }).length;
      var on = filters.group !== 'all' && sameText(filters.group, g);
      return '<button role="menuitemradio" data-g="' + esc(g) + '" aria-checked="' + on + '"><span class="pop-hash">#</span>' + esc(g) +
        (n ? '<span class="pop-count">' + n + '</span>' : '') + '</button>';
    }).join('');
    openPop(groupFilterBtn, html, function (d) { filters.group = d.g || 'all'; render(); }, { matchWidth: true });
  });

  var boardSearch = document.getElementById('boardSearch');
  boardSearch.addEventListener('input', function () { filters.q = boardSearch.value; render(); });
  boardSearch.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && boardSearch.value) { e.stopPropagation(); boardSearch.value = ''; filters.q = ''; render(); }
  });
  document.getElementById('stats').addEventListener('click', function (e) {
    var b = e.target.closest('[data-view]'); if (!b) return;
    filters.view = filters.view === b.dataset.view ? 'all' : b.dataset.view;
    render();
  });

  /* ---------- item changes (shown now, saved through the sync queue) ---------- */
  // Only the fields that actually change are sent. Afterwards the message
  // offers Undo, which sends the old values back as a change of its own.
  var ITEM_DEFAULTS = { status: 'open', prio: 'medium', cat: 'admin', project: '', group: '', note: '' };
  function patchItem(id, patch, undoing) {
    var it = itemById(id);
    if (!it) { if (undoing) toast('That item no longer exists, so there’s nothing to undo.'); return; }
    var diff = {}, before = {}, any = false;
    Object.keys(patch).forEach(function (k) {
      var old = it[k] == null ? (ITEM_DEFAULTS[k] || '') : it[k];
      if (patch[k] !== old) { diff[k] = patch[k]; before[k] = old; any = true; }
    });
    if (!any) return;
    var title = it.title;
    if (!undoing) {
      var cwho = diff.prio || it.prio || 'medium'; // band slot key
      if (diff.status === 'done') { Crew.react(cwho, 'cheer'); Crew.react('blip', 'cheer'); }
      else if (diff.status === 'blocked') Crew.react(cwho, 'gasp');
    }
    change({ t: 'item.patch', m: 'PATCH', u: '/api/items/' + encodeURIComponent(id) + (undoing ? '?undo=1' : ''), b: diff, k: id, label: title });
    if (undoing) return toast('Change undone', true);
    toast(changeText(it.title, diff, it), false, function () { patchItem(id, before, true); });
  }
  function changeText(title, diff, it) {
    var t = '“' + (title.length > 40 ? title.slice(0, 39) + '…' : title) + '” ';
    var keys = Object.keys(diff);
    // The stage follows a project change, so it isn't a change of its own then.
    if (diff.project != null && keys.length === 2 && 'stage' in diff) keys = ['project'];
    if (keys.length > 1 || keys[0] === 'title') return t.replace(/ $/, '') + ' updated';
    if (keys[0] === 'status') return t + (diff.status === 'done' ? 'marked done' : 'moved to ' + SLAB[diff.status]);
    if (keys[0] === 'prio') return t + 'set to ' + PLAB[diff.prio] + ' priority';
    if (keys[0] === 'cat') return t + 'moved to ' + CLAB[diff.cat];
    if (keys[0] === 'project') return t + (diff.project ? 'moved to ' + diff.project : 'removed from its project');
    if (keys[0] === 'stage') return t + 'moved to ' + stageName(diff.stage || projStage(it.project)) + ' stage';
    return t + 'updated';
  }
  function deleteItem(id) {
    var it = itemById(id); // a running timer on it was already settled in the Stop window
    change({ t: 'item.del', m: 'DELETE', u: '/api/items/' + encodeURIComponent(id), k: id, label: it ? it.title : '' });
  }
  function confirmDelete(id) {
    var it = itemById(id); if (!it) return;
    confirmDialog({ title: 'Delete this item?', message: '“' + it.title + '” will be removed from the board.' })
      .then(function (ok) { if (ok) withTimerStopped([id], function () { closeDetail(); deleteItem(id); }); });
  }


  /* ---------- time tracking: timer ---------- */
  // One timer runs at a time (board.timer). Stopping logs it as an entry on the item.
  var LONG_RUN_MINS = 600;     // Hoot worries on the Timesheet when a timer has run this long
  var MAX_TIME = 500;          // entries per item (same as the server)
  function timeTotal(it) {
    var n = 0;
    (it.time || []).forEach(function (e) { n += e.mins; });
    return n;
  }
  function timerOn(id) { return !!board.timer && board.timer.item === id; }
  function timerMins(t, now) { return Math.max(1, Math.ceil((now - Date.parse(t.start)) / 60000)); }
  function clockNow() { return board.timer ? TU.fmtClock((Date.now() - Date.parse(board.timer.start)) / 1000) : ''; }
  function todayStr() { return TU.localDay(new Date()); }

  function startTimer(id) {
    var it = itemById(id); if (!it || timerOn(id)) return;
    var prev = board.timer;
    if (!prev) return beginTimer(it, null, null);
    // Switching: check the running timer in the Stop window first, then start this one.
    askStop(prev).then(function (r) {
      if (!r) return;
      if (!board.timer || board.timer.id !== prev.id) return startTimer(id); // changed while the window was open
      beginTimer(it, prev, r);
    });
  }
  function beginTimer(it, prev, r) {
    if (!itemById(it.id)) return;
    var b = { item: it.id, start: new Date().toISOString(), id: 't-' + rid() };
    var msg = 'Timer started on “' + shortTitle(it.title) + '”';
    if (prev) {
      var pit = itemById(prev.item), pname = shortTitle(pit ? pit.title : 'another item');
      if (r.discard) {
        // Discarded and replaced: two changes, the cancel first.
        change({ t: 'timer.cancel', m: 'POST', u: '/api/timer/cancel', b: { id: prev.id }, k: prev.item, label: pit ? pit.title : '' });
        msg = 'Discarded “' + pname + '” · started “' + shortTitle(it.title) + '”';
      } else {
        // The running timer is logged in the same change.
        b.stop = { mins: r.mins, day: r.day, cat: r.cat, note: r.note };
        if (r.start) b.stop.start = r.start;
        msg = 'Stopped “' + pname + '” (' + TU.fmtMins(r.mins) + ') · started “' + shortTitle(it.title) + '”';
      }
    }
    setPref(SEEN_KEY, String(Date.now())); // I'm here now, so Welcome back only counts time away from this moment
    change({ t: 'timer.start', m: 'POST', u: '/api/timer/start', b: b, k: it.id, label: it.title });
    toast(msg, true);
  }

  // Resolves true when nothing is running any more, false if the user backed out.
  function stopTimer() {
    var t = board.timer; if (!t) return Promise.resolve(true);
    var it = itemById(t.item);
    return askStop(t).then(function (r) {
      if (!r) return false;
      if (!board.timer || board.timer.id !== t.id) return true; // changed while the window was open
      if (r.discard) {
        change({ t: 'timer.cancel', m: 'POST', u: '/api/timer/cancel', b: { id: t.id }, k: t.item, label: it ? it.title : '' });
        toast('Timer discarded', true);
      } else {
        var b = { id: t.id, mins: r.mins, day: r.day, cat: r.cat, note: r.note };
        if (r.start) b.start = r.start;
        change({ t: 'timer.stop', m: 'POST', u: '/api/timer/stop', b: b, k: t.item, label: it ? it.title : '' });
        toast('Logged ' + TU.fmtMins(r.mins) + (it ? ' on “' + shortTitle(it.title) + '”' : ''), true);
      }
      return true;
    });
  }
  function toggleTimer(id) { if (timerOn(id)) stopTimer(); else startTimer(id); }
  // Runs fn now, or after the timer is logged when it's running on one of these items
  // (used before they leave the board, so their time goes with them).
  function withTimerStopped(ids, fn) {
    if (!board.timer || ids.indexOf(board.timer.item) < 0) return fn();
    stopTimer().then(function (done) { if (done) fn(); });
  }

  /* The Stop window, on every stop: fix the start or stop time (nudge buttons or typed HH:MM), then log, discard or keep running.
     Times are real timestamps, so a timer that crossed midnight nudges correctly. */
  var stopBg = document.getElementById('stopBg');
  var stopIn = [document.getElementById('stIn0'), document.getElementById('stIn1')];
  var stopDay = [document.getElementById('stDay0'), document.getElementById('stDay1')];
  var stopLogBtn = document.getElementById('stLog');
  var stopCat = document.getElementById('stCat'), stopDesc = document.getElementById('stDesc');
  var stopSt = null; // { t, s, e, s0, day0, active, resolve, back } while open
  var MIN_MS = 60000;
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  // '' when the pair is fine, else the reason it isn't.
  // loose: the stop only can't be before the start (a timer under a minute old still logs 1 minute).
  function stopCheck(s, e, loose) {
    if (e > Date.now()) return 'Stopped can’t be later than now (' + hm(Date.now()) + ').';
    if (e - s < (loose ? 0 : MIN_MS)) return 'Stopped has to be at least a minute after Started.';
    if ((e - s) / MIN_MS > TU.MAX_MINS) return 'An entry can be at most 24 hours. Move Started later.';
    return '';
  }
  function stopErr(msg) { document.getElementById('stErr').textContent = msg; }
  function stopPaint() {
    var st = stopSt, ms = [st.s, st.e];
    [0, 1].forEach(function (i) {
      stopIn[i].value = hm(ms[i]);
      var d = TU.localDay(new Date(ms[i]));
      stopDay[i].textContent = d === st.day0 ? '' : TU.dayLabel(d);
      stopBg.querySelector('.st-box[data-i="' + i + '"]').classList.toggle('active', st.active === i);
    });
    Array.prototype.forEach.call(stopBg.querySelectorAll('[data-n]'), function (b) {
      var d = +b.dataset.n * MIN_MS;
      b.disabled = !!(st.active ? stopCheck(st.s, st.e + d) : stopCheck(st.s + d, st.e));
    });
    document.getElementById('stNote').textContent = 'Moves ' + (st.active ? 'Stopped' : 'Started');
    var mins = Math.max(1, Math.ceil((st.e - st.s) / MIN_MS));
    document.getElementById('stDur').textContent = TU.fmtMins(mins);
    stopLogBtn.textContent = 'Log ' + TU.fmtMins(mins);
  }
  function askStop(t) {
    if (stopSt) closeStop(null);
    var it = itemById(t.item), s = Date.parse(t.start);
    stopSt = { t: t, s: s, e: Date.now(), s0: s, day0: TU.localDay(new Date(s)), active: 1, resolve: null, back: document.activeElement };
    document.getElementById('stopSub').textContent = (it ? it.title : 'Shared item') + ' · ' + TU.dayLabel(stopSt.day0);
    stopErr((stopSt.e - s) / MIN_MS > TU.MAX_MINS ? stopCheck(s, stopSt.e) : '');
    stopPaint();
    stopCat.value = stopSt.cat0 = TU.lastCat(it); syncSelect(stopCat); stopCatHint();
    stopDesc.value = '';
    stopBg.classList.add('open');
    stopIn[1].focus(); stopIn[1].select();
    return new Promise(function (resolve) { stopSt.resolve = resolve; });
  }
  function stopCatHint() {
    document.getElementById('stCatHint').textContent = stopCat.value === stopSt.cat0 ? 'Same as last time on this item' : 'Changed from ' + stopSt.cat0;
  }
  function closeStop(result) {
    if (!stopSt) return false;
    var st = stopSt; stopSt = null;
    stopBg.classList.remove('open');
    var back = st.back && document.contains(st.back) ? st.back : st.back && st.back.className === 'tb-stop' && document.querySelector('.tb-stop'); // the header pill is rebuilt as it ticks
    if (back) back.focus({ preventScroll: true });
    st.resolve(result);
    return true;
  }
  // A typed HH:MM (09:30, 9:30, 0930) for box i. Keeps the box's day; for Stopped also tries the day before
  // and for Started the day after (a timer that crossed midnight). Wrong values are refused with a message.
  function commitTyped(i) {
    var st = stopSt, txt = stopIn[i].value.trim(), m = /^(\d{1,2})[:.]?(\d{2})$/.exec(txt);
    if (!m || +m[1] > 23 || +m[2] > 59) { stopErr('Type a time like 09:30.'); stopIn[i].value = hm(i ? st.e : st.s); return false; }
    var base = new Date(i ? st.e : st.s), err = '';
    if (+m[1] === base.getHours() && +m[2] === base.getMinutes()) { stopErr(''); stopIn[i].value = hm(base); return true; } // same minute: keep the seconds
    for (var k = 0; k < 2; k++) {
      var c = new Date(base.getFullYear(), base.getMonth(), base.getDate() + (i ? -k : k), +m[1], +m[2]).getTime();
      var msg = i ? stopCheck(st.s, c) : stopCheck(c, st.e);
      if (!k) err = msg;
      if (!msg) { if (i) st.e = c; else st.s = c; stopErr(''); stopPaint(); return true; }
    }
    stopErr(err); stopIn[i].value = hm(i ? st.e : st.s);
    return false;
  }
  function stopLog() {
    var st = stopSt; if (!st) return;
    var active = document.activeElement;
    if (active === stopIn[0] || active === stopIn[1]) { if (!commitTyped(active === stopIn[1] ? 1 : 0)) return; st = stopSt; }
    var msg = stopCheck(st.s, st.e, true);
    if (msg) { stopErr(msg); return; }
    closeStop({ mins: Math.max(1, Math.ceil((st.e - st.s) / MIN_MS)), day: TU.localDay(new Date(st.s)), start: st.s !== st.s0 ? new Date(st.s).toISOString() : '', cat: stopCat.value, note: stopDesc.value.trim() });
  }
  stopBg.addEventListener('focusin', function (e) {
    var box = e.target.closest && e.target.closest('.st-box');
    if (box && stopSt) { stopSt.active = +box.dataset.i; stopPaint(); }
  });
  stopBg.addEventListener('change', function (e) {
    var i = stopIn.indexOf(e.target); if (i >= 0 && stopSt) commitTyped(i);
    if (e.target === stopCat && stopSt) stopCatHint();
  });
  stopBg.addEventListener('input', function () { stopErr(''); });
  stopBg.addEventListener('click', function (e) {
    if (!stopSt) return;
    if (e.target === stopBg) return closeStop(null);
    var box = e.target.closest('.st-box');
    if (box && e.target.tagName !== 'INPUT') stopIn[+box.dataset.i].focus();
    var n = e.target.closest('[data-n]');
    if (n && !n.disabled) {
      var d = +n.dataset.n * MIN_MS;
      if (stopSt.active) stopSt.e += d; else stopSt.s += d;
      stopErr(''); stopPaint();
    }
  });
  document.getElementById('stLog').addEventListener('click', stopLog);
  document.getElementById('stKeep').addEventListener('click', function () { closeStop(null); });
  document.getElementById('stDiscard').addEventListener('click', function () { closeStop({ discard: true }); });
  // Enter logs (unless a button has focus: then it does its own thing); Tab stays inside the window.
  function trapTab(e, bg) {
    var f = Array.prototype.filter.call(bg.querySelectorAll('input, button'), function (x) { return !x.disabled; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !bg.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !bg.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  }
  stopBg.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') trapTab(e, stopBg);
    else if (e.key === 'Enter' && !e.isComposing && e.target.tagName !== 'BUTTON') { e.preventDefault(); stopLog(); }
  });

  /* Back after 30+ minutes away with a timer running: "I stopped" opens the Stop window, "Yes, keep going" carries on.
     "Away" is the time since the app was last visible, kept in localStorage so it also works after the tab was closed. */
  var SEEN_KEY = 'tb-seen', AWAY_MINS = 30;
  var backBg = document.getElementById('backBg');
  var backBack = null, backOpen = false;
  function checkAway() {
    var t = board.timer, last = +pref(SEEN_KEY, 0);
    if (!boardLoaded || !t || !last || backOpen || stopSt) return;
    if (Date.now() - last < AWAY_MINS * MIN_MS || Date.parse(t.start) > last) return; // not away long, or started since (e.g. on a phone)
    var it = itemById(t.item);
    document.getElementById('backMsg').innerHTML = 'Your timer on <b>' + esc(it ? it.title : 'a shared item') + '</b> has been running for ' + TU.fmtMins(timerMins(t, Date.now())).replace(' ', '\u00a0') + '.';
    backBack = document.activeElement; backOpen = true;
    backBg.classList.add('open');
    document.getElementById('backStopped').focus();
  }
  function closeBack() {
    if (!backOpen) return false;
    backOpen = false; backBg.classList.remove('open');
    if (backBack && document.contains(backBack)) backBack.focus({ preventScroll: true });
    return true;
  }
  // Once per away period: the window checks, then last-seen moves to now.
  function touchAway() { if (!boardLoaded) return; checkAway(); setPref(SEEN_KEY, String(Date.now())); }
  setInterval(function () { if (document.visibilityState === 'visible') touchAway(); }, MIN_MS);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') touchAway(); else if (boardLoaded) setPref(SEEN_KEY, String(Date.now()));
  });
  document.getElementById('backStopped').addEventListener('click', function () { closeBack(); stopTimer(); });
  document.getElementById('backKeep').addEventListener('click', closeBack);
  backBg.addEventListener('keydown', function (e) { if (e.key === 'Tab') trapTab(e, backBg); });

  /* The running timer in the header, on every page. Only its text changes each second. */
  var timerBarEl = document.getElementById('timerBar');
  function renderTimerBar() {
    var t = board.timer, it = t && itemById(t.item);
    // A shared item's timer shows (and can be stopped) even before its project loads, or if the item is gone.
    if (!t || (!it && !t.shared)) { timerBarEl.hidden = true; timerBarEl.innerHTML = ''; document.body.classList.remove('timing'); return; }
    timerBarEl.innerHTML = '<span class="tb-dot" aria-hidden="true"></span>' +
      '<button type="button" class="tb-title" data-tb="open" title="Open this item">' + esc(it ? it.title : 'Shared item') + '</button>' +
      '<span class="tb-sep" aria-hidden="true">·</span><span class="t-live">' + clockNow() + '</span>' +
      '<button type="button" class="tb-stop" data-tb="stop" aria-label="Stop the timer" title="Stop the timer">' + ICON.stop + '<span>Stop</span></button>';
    timerBarEl.hidden = false;
    document.body.classList.add('timing'); // room for the pill under the page, and the toasts lift above it
  }
  timerBarEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tb]'); if (!b || !board.timer) return;
    if (b.dataset.tb === 'stop') { stopTimer(); return; }
    var id = board.timer.item;
    if (page !== 'board') showPage('board');
    openDetail(id);
  });
  function tickTimer() {
    if (!board.timer) return;
    var txt = clockNow();
    document.querySelectorAll('.t-live').forEach(function (el) { if (el.textContent !== txt) el.textContent = txt; });
  }
  setInterval(tickTimer, 1000);
  document.addEventListener('visibilitychange', tickTimer);

  /* ---------- popover menu ---------- */
  var popEl = document.getElementById('pop');
  var popAnchor = null, popHandler = null;
  // opts.matchWidth: at least as wide as the anchor (used by dropdowns).
  function openPop(anchor, html, handler, opts) {
    opts = opts || {};
    closePop();
    popEl.innerHTML = html; popEl.hidden = false;
    popAnchor = anchor; popHandler = handler;
    anchor.setAttribute('aria-expanded', 'true');
    var r = anchor.getBoundingClientRect();
    popEl.style.minWidth = opts.matchWidth ? r.width + 'px' : '';
    var pw = popEl.offsetWidth, ph = popEl.offsetHeight;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - pw - 8);
    var top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    popEl.style.left = left + 'px'; popEl.style.top = top + 'px';
    var start = popEl.querySelector('button[aria-checked="true"]') || popEl.querySelector('button');
    if (start) start.focus({ preventScroll: true });
  }
  function closePop(restoreFocus) {
    if (popEl.hidden) return false;
    var anchor = popAnchor;
    popEl.hidden = true; popEl.innerHTML = '';
    if (anchor) anchor.setAttribute('aria-expanded', 'false');
    popAnchor = null; popHandler = null;
    if (restoreFocus && anchor && document.contains(anchor)) anchor.focus({ preventScroll: true });
    return true;
  }
  popEl.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !popHandler) return;
    var h = popHandler; closePop(true); h(b.dataset);
  });
  // Keyboard: arrows / Home / End move, a letter jumps to the next match, Tab closes.
  popEl.addEventListener('keydown', function (e) {
    var btns = Array.prototype.slice.call(popEl.querySelectorAll('button'));
    var i = btns.indexOf(document.activeElement), next = -1;
    if (e.key === 'ArrowDown') next = (i + 1) % btns.length;
    else if (e.key === 'ArrowUp') next = (i - 1 + btns.length) % btns.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = btns.length - 1;
    else if (e.key === 'Tab') { closePop(true); e.preventDefault(); return; }
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      var k = e.key.toLowerCase();
      for (var n = 1; n <= btns.length; n++) {
        var b = btns[(i + n) % btns.length];
        if (b.textContent.trim().toLowerCase().indexOf(k) === 0) { next = (i + n) % btns.length; break; }
      }
    }
    if (next >= 0) { e.preventDefault(); btns[next].focus(); }
  });
  document.addEventListener('click', function (e) {
    if (!popEl.hidden && !popEl.contains(e.target) && e.target !== popAnchor && !(popAnchor && popAnchor.contains(e.target))) closePop();
  });
  window.addEventListener('resize', closePop);
  window.addEventListener('scroll', closePop, true);

  function statusMenu(cur) {
    return '<p class="pop-label">Status</p>' + STATUSES.map(function (s) {
      return '<button role="menuitemradio" data-s="' + s + '" aria-checked="' + (s === cur) + '"><span class="pd" style="--c:' + SCOLOR[s] + '"></span>' + SLAB[s] + '</button>';
    }).join('');
  }
  function moreMenu(it) {
    var ih = it.project === IN_HOUSE, pr = ih ? catOf(it) : it.prio || 'medium';
    return '<button role="menuitem" data-a="open">Open</button><button role="menuitem" data-a="edit">Edit</button>' +
      '<hr><p class="pop-label">' + (ih ? 'Category' : 'Priority') + '</p>' + (ih ? CATS : PRIOS).map(function (p) {
        return '<button role="menuitemradio" data-p="' + p.k + '" aria-checked="' + (p.k === pr) + '"><span class="pd" style="--c:' + (ih ? CCOLOR : PCOLOR)[p.k] + '"></span>' + p.name + '</button>';
      }).join('') +
      '<hr><button role="menuitem" data-a="archive">Archive</button><button role="menuitem" class="danger" data-a="del">Delete</button>';
  }

  /* ---------- styled dropdowns (#14) ----------
   * The native <select> stays in the DOM (hidden) and keeps holding the value,
   * so existing code can keep reading/writing sel.value. A button shows the
   * current choice and opens the shared popover as the list.
   */
  var SEL_CHEV = '<svg class="sel-chev" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
  function selDot(sel, v) {
    var c = sel.dataset.dots === 'prio' ? PCOLOR[v] : sel.dataset.dots === 'cat' ? CCOLOR[v] : '';
    return c ? '<span class="pd" style="--c:' + c + '"></span>' : '';
  }
  function syncSelect(sel) {
    if (!sel._btn) return;
    var o = sel.options[sel.selectedIndex];
    sel._btn.innerHTML = '<span class="sel-val">' + selDot(sel, sel.value) + esc(o ? o.text : '') + '</span>' + SEL_CHEV;
    var lab = sel.getAttribute('aria-label'); // selects built in markup carry their label here
    if (lab) sel._btn.setAttribute('aria-label', lab + ': ' + (o ? o.text : ''));
  }
  function enhanceSelect(sel) {
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'sel-btn' + (sel.dataset.btn ? ' ' + sel.dataset.btn : ''); if (sel.id) btn.id = sel.id + 'Btn';
    btn.disabled = sel.disabled; if (sel.title) btn.title = sel.title;
    btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false');
    sel.hidden = true; sel.tabIndex = -1;
    sel.parentNode.insertBefore(btn, sel.nextSibling);
    var lab = sel.id && document.querySelector('label[for="' + sel.id + '"]'); if (lab) lab.htmlFor = btn.id;
    sel._btn = btn;
    function open() {
      if (popAnchor === btn) return closePop(true);
      var html = Array.prototype.map.call(sel.options, function (o) {
        return '<button role="menuitemradio" data-v="' + esc(o.value) + '" aria-checked="' + (o.value === sel.value) + '">' +
          selDot(sel, o.value) + esc(o.text) + '</button>';
      }).join('');
      openPop(btn, html, function (d) {
        sel.value = d.v; syncSelect(sel);
        sel.dispatchEvent(new Event('input', { bubbles: true })); // a native select fires both
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }, { matchWidth: true });
    }
    btn.addEventListener('click', open);
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
    });
    syncSelect(sel);
  }
  ['mCat', 'qaCat'].forEach(function (id) {
    document.getElementById(id).innerHTML = CATS.map(function (c) { return '<option value="' + c.k + '">' + c.name + '</option>'; }).join('');
  });
  stopCat.innerHTML = TU.CATS.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  var SELECT_IDS = ['doYear', 'stCat', 'mProj', 'mStage', 'mPrio', 'mCat', 'qaProj', 'qaPrio', 'qaCat', 'sLang', 'archProj', 'archStage', 'archGrp', 'snipType', 'snipProj', 'tsProj'];
  SELECT_IDS.forEach(function (id) { enhanceSelect(document.getElementById(id)); });
  function syncSelects() { SELECT_IDS.forEach(function (id) { syncSelect(document.getElementById(id)); }); }

  /* ---------- suggestion list under a text field (#15) ----------
   * Replaces <datalist>, which Edge draws as a detached floating box.
   * multi = comma-separated field (tags): suggests for the last entry only.
   */
  function attachSuggest(input, getOptions, multi) {
    var box = document.createElement('div');
    box.className = 'suggest'; box.id = input.id + 'Sug'; box.hidden = true;
    box.setAttribute('role', 'listbox');
    input.parentNode.classList.add('has-suggest');
    input.parentNode.appendChild(box);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', box.id);
    var items = [], active = -1;

    function parts() { return input.value.split(','); }
    function query() { return (multi ? parts()[parts().length - 1] : input.value).trim().toLowerCase(); }
    function alreadyUsed() {
      return multi ? parts().slice(0, -1).map(function (s) { return s.trim().toLowerCase(); }) : [];
    }
    function highlight(o, q) {
      var i = q ? o.toLowerCase().indexOf(q) : -1;
      if (i < 0) return esc(o);
      return esc(o.slice(0, i)) + '<b>' + esc(o.slice(i, i + q.length)) + '</b>' + esc(o.slice(i + q.length));
    }
    function show() {
      var q = query(), used = alreadyUsed();
      items = getOptions().filter(function (o) {
        var l = o.toLowerCase();
        return l.indexOf(q) >= 0 && l !== q && used.indexOf(l) < 0;
      }).slice(0, 8);
      if (!items.length) return hide();
      active = -1;
      box.innerHTML = items.map(function (o, i) {
        return '<div class="sug" role="option" aria-selected="false" id="' + box.id + i + '" data-i="' + i + '">' + highlight(o, q) + '</div>';
      }).join('');
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }
    function hide() {
      box.hidden = true; box.innerHTML = ''; items = []; active = -1;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }
    function setActive(i) {
      active = i;
      Array.prototype.forEach.call(box.children, function (el, j) {
        el.classList.toggle('on', j === i); el.setAttribute('aria-selected', String(j === i));
      });
      input.setAttribute('aria-activedescendant', box.id + i);
      box.children[i].scrollIntoView({ block: 'nearest' });
    }
    function pick(i) {
      var v = items[i]; if (v == null) return;
      if (multi) {
        var keep = parts().slice(0, -1).map(function (s) { return s.trim(); }).filter(Boolean);
        keep.push(v);
        input.value = keep.join(', ') + ', ';
      } else {
        input.value = v;
      }
      hide(); input.focus();
    }
    input.addEventListener('input', show);
    input.addEventListener('focus', show);
    input.addEventListener('blur', hide);
    input.addEventListener('keydown', function (e) {
      if (box.hidden) { if (e.key === 'ArrowDown') { show(); e.preventDefault(); } return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive((active + 1) % items.length); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((active - 1 + items.length) % items.length); }
      else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(active); }
      else if (e.key === 'Escape') { e.stopPropagation(); hide(); } // close the list, not the window
      else if (e.key === 'Tab') hide();
    });
    // mousedown (not click) so the input keeps focus and doesn't blur first
    box.addEventListener('mousedown', function (e) {
      var el = e.target.closest('.sug'); if (!el) return;
      e.preventDefault(); pick(+el.dataset.i);
    });
  }
  function uniqueSorted(list) {
    var seen = {}, out = [];
    list.forEach(function (v) { var k = v.toLowerCase(); if (v && !seen[k]) { seen[k] = 1; out.push(v); } });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }
  // Groups are comma-separated, so suggest for the entry being typed (like tags).
  // In a project, the activities of the chosen stage come first.
  function groupSuggestions(project, stage) {
    if (project === undefined) { project = document.getElementById('mProj').value; stage = document.getElementById('mStage').value; }
    var i = project ? stageIdx(stage) : -1;
    return i < 0 ? allGroups() : STAGES[i].acts.concat(allGroups().filter(function (g) {
      return !STAGES[i].acts.some(function (a) { return sameText(a, g); });
    }));
  }
  attachSuggest(document.getElementById('mGroup'), groupSuggestions, true);
  attachSuggest(document.getElementById('qaGroup'), function () {
    var p = document.getElementById('qaProj').value;
    return groupSuggestions(p, p ? projStage(p) : '');
  }, true);
  attachSuggest(document.getElementById('sProjects'), function () { return board.projects; }, true);
  attachSuggest(document.getElementById('sTags'), function () {
    var all = []; snippets.forEach(function (s) { all = all.concat(s.tags); });
    return uniqueSorted(all);
  }, true);

  /* ---------- confirm dialog (#16) ---------- */
  var confirmBg = document.getElementById('confirmBg');
  var TRASH_ICON = confirmBg.querySelector('.c-ico').innerHTML;
  var confirmResolve = null, confirmReturnFocus = null;
  function confirmDialog(o) {
    if (confirmResolve) closeConfirm(false);
    document.getElementById('cTitle').textContent = o.title;
    document.getElementById('cMsg').textContent = o.message || '';
    document.getElementById('cOk').textContent = o.ok || 'Delete';
    // Moving things to the Archive isn't destructive: no red button or bin icon.
    document.getElementById('cOk').className = 'btn ' + (o.plain ? 'primary' : 'danger-solid');
    confirmBg.querySelector('.c-ico').classList.toggle('plain', !!o.plain);
    confirmBg.querySelector('.c-ico').innerHTML = o.plain ? ICON.archive : TRASH_ICON;
    confirmReturnFocus = document.activeElement;
    confirmBg.classList.add('open');
    document.getElementById('cOk').focus(); // immediately, so an Enter right away goes to Delete
    return new Promise(function (resolve) { confirmResolve = resolve; });
  }
  function closeConfirm(result) {
    if (!confirmResolve) return false;
    var resolve = confirmResolve; confirmResolve = null;
    confirmBg.classList.remove('open');
    if (confirmReturnFocus && document.contains(confirmReturnFocus)) confirmReturnFocus.focus({ preventScroll: true });
    resolve(result);
    return true;
  }
  document.getElementById('cOk').addEventListener('click', function () { closeConfirm(true); });
  document.getElementById('cCancel').addEventListener('click', function () { closeConfirm(false); });
  confirmBg.addEventListener('click', function (e) { if (e.target === confirmBg) closeConfirm(false); });
  // Enter confirms unless Cancel has focus (then Enter activates Cancel as usual).
  confirmBg.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && document.activeElement.id !== 'cCancel') { e.preventDefault(); closeConfirm(true); }
  });

  /* ---------- board interactions ---------- */
  boardEl.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    var card = e.target.closest('.card');
    if (btn) {
      var act = btn.dataset.act;
      if (act === 'band-add') return openAdd(btn.dataset.p);
      if (act === 'done-toggle') { openDone[btn.dataset.p] = !openDone[btn.dataset.p]; return render(); }
      if (act === 'group') {
        e.stopPropagation();
        var g = btn.dataset.g;
        filters.group = filters.group !== 'all' && sameText(filters.group, g) ? 'all' : g; // click again to clear
        return render();
      }
      if (!card) return;
      var id = card.dataset.id, it = itemById(id); if (!it) return;
      e.stopPropagation();
      if (act === 'done') {
        patchItem(id, { status: it.status === 'done' ? 'open' : 'done' });
      } else if (act === 'timer-start') {
        startTimer(id);
      } else if (act === 'timer-stop') {
        stopTimer();
      } else if (act === 'status') {
        if (popAnchor === btn) return closePop();
        openPop(btn, statusMenu(it.status || 'open'), function (d) { if (d.s && d.s !== it.status) patchItem(id, { status: d.s }); });
      } else if (act === 'more') {
        if (popAnchor === btn) return closePop();
        openPop(btn, moreMenu(it), function (d) {
          if (d.p) { if (it.project === IN_HOUSE) patchItem(id, { cat: d.p }); else if (d.p !== it.prio) patchItem(id, { prio: d.p }); }
          else if (d.a === 'open') openDetail(id);
          else if (d.a === 'edit') openEdit(id);
          else if (d.a === 'archive') archiveOne(id);
          else if (d.a === 'del') confirmDelete(id);
        });
      }
      return;
    }
    if (card) {
      if (card.closest('[data-ihhits]')) openInHouseItem(card.dataset.id); else openDetail(card.dataset.id);
    }
  });
  boardEl.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('card')) {
      e.preventDefault();
      if (e.target.closest('[data-ihhits]')) openInHouseItem(e.target.dataset.id); else openDetail(e.target.dataset.id);
    }
  });

  /* ---------- drag & drop between priority bands ---------- */
  var dragId = null;
  boardEl.addEventListener('dragstart', function (e) {
    var card = e.target.closest('.card'); if (!card) return;
    closePop();
    dragId = card.dataset.id; card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', dragId); } catch (_) {}
  });
  boardEl.addEventListener('dragend', function (e) {
    var card = e.target.closest('.card'); if (card) card.classList.remove('dragging');
    document.querySelectorAll('.band-body.drop-hot').forEach(function (b) { b.classList.remove('drop-hot'); });
    dragId = null;
  });
  boardEl.addEventListener('dragover', function (e) {
    var body = e.target.closest('.band-body'); if (!body || !dragId || !body.dataset.band) return; // search hits aren't a drop target
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    document.querySelectorAll('.band-body.drop-hot').forEach(function (b) { if (b !== body) b.classList.remove('drop-hot'); });
    body.classList.add('drop-hot');
  });
  boardEl.addEventListener('dragleave', function (e) {
    var body = e.target.closest('.band-body');
    if (body && !body.contains(e.relatedTarget)) body.classList.remove('drop-hot');
  });
  boardEl.addEventListener('drop', function (e) {
    var body = e.target.closest('.band-body'); if (!body || !dragId) return;
    e.preventDefault();
    var np = body.dataset.band, it = itemById(dragId), ih = filters.project === IN_HOUSE;
    // In-house cards move between categories; everything else between priorities.
    if (!it || !np || (it.project === IN_HOUSE) !== ih) return;
    if (ih ? catOf(it) !== np : it.prio !== np) patchItem(dragId, ih ? { cat: np } : { prio: np });
  });

  /* ---------- picker: a search box over a short list ----------
   * Used to link snippets to items and items to snippets, and for "More tags".
   * Lives on the page (not inside a popup), so it survives the popup being
   * rebuilt after each pick. Focus stays in the search box; the arrow keys move
   * through the list (aria-activedescendant). o: { label, placeholder, empty,
   * rows(q) -> [{ id, html }], onPick(id), keep (stay open after a pick),
   * refocus() -> element to focus when it closes }. */
  var pkEl = document.createElement('div');
  pkEl.className = 'picker'; pkEl.hidden = true;
  pkEl.innerHTML = '<input type="text" class="picker-in" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="pickerList" autocomplete="off">' +
    '<div class="picker-list" id="pickerList" role="listbox"></div>';
  document.body.appendChild(pkEl);
  var pkIn = pkEl.firstChild, pkList = pkEl.lastChild;
  var pk = null; // { o, anchor, rows, active }

  function pickerRender() {
    pk.rows = pk.o.rows(pkIn.value.trim().toLowerCase());
    if (pk.active >= pk.rows.length) pk.active = pk.rows.length - 1;
    if (pk.active < 0 && pk.rows.length) pk.active = 0;
    pkList.innerHTML = pk.rows.length ? pk.rows.map(function (r, i) {
      return '<div class="pk-row" role="option" id="pkopt' + i + '" data-i="' + i + '" aria-selected="' + (i === pk.active) + '">' + r.html + '</div>';
    }).join('') : '<p class="pk-empty">' + esc(pk.o.empty || 'Nothing to pick') + '</p>';
    if (pk.active >= 0) pkIn.setAttribute('aria-activedescendant', 'pkopt' + pk.active); else pkIn.removeAttribute('aria-activedescendant');
  }
  function pickerActive(i) {
    pk.active = i;
    Array.prototype.forEach.call(pkList.children, function (el, j) { el.setAttribute('aria-selected', String(j === i)); });
    pkIn.setAttribute('aria-activedescendant', 'pkopt' + i);
    pkList.children[i].scrollIntoView({ block: 'nearest' });
  }
  function openPicker(anchor, o) {
    closePop(); closePicker();
    pk = { o: o, anchor: anchor, rows: [], active: 0 };
    pkIn.value = ''; pkIn.placeholder = o.placeholder || 'Search…';
    pkIn.setAttribute('aria-label', o.label); pkEl.setAttribute('role', 'dialog'); pkEl.setAttribute('aria-label', o.label);
    anchor.setAttribute('aria-expanded', 'true');
    pkEl.hidden = false;
    pickerRender();
    var r = anchor.getBoundingClientRect(), pw = pkEl.offsetWidth, ph = pkEl.offsetHeight;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - pw - 8);
    var top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    pkEl.style.left = left + 'px'; pkEl.style.top = top + 'px';
    pkIn.focus({ preventScroll: true });
  }
  function closePicker(restoreFocus) {
    if (!pk) return false;
    var o = pk.o, anchor = pk.anchor;
    pk = null; pkEl.hidden = true; pkList.innerHTML = '';
    if (document.contains(anchor)) anchor.setAttribute('aria-expanded', 'false');
    if (restoreFocus) {
      var f = (o.refocus && o.refocus()) || (document.contains(anchor) ? anchor : null);
      if (f) f.focus({ preventScroll: true });
    }
    return true;
  }
  function pickerPick(i) {
    var r = pk && pk.rows[i]; if (!r) return;
    var o = pk.o;
    if (!o.keep) closePicker(true);
    o.onPick(r.id);
    if (o.keep && pk) pickerRender();
  }
  pkIn.addEventListener('input', function () { if (pk) { pk.active = 0; pickerRender(); } });
  pkIn.addEventListener('keydown', function (e) {
    if (!pk) return;
    var n = pk.rows.length;
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); pickerActive((pk.active + 1) % n); }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); pickerActive((pk.active - 1 + n) % n); }
    else if (e.key === 'Enter') { e.preventDefault(); if (!e.isComposing) pickerPick(pk.active); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePicker(true); }
    else if (e.key === 'Tab') closePicker(true);
  });
  // mousedown (not click) so the search box keeps focus
  pkList.addEventListener('mousedown', function (e) {
    var el = e.target.closest('.pk-row'); if (!el) return;
    e.preventDefault(); pickerPick(+el.dataset.i);
  });
  document.addEventListener('click', function (e) {
    if (pk && !pkEl.contains(e.target) && !(pk.anchor && pk.anchor.contains(e.target))) closePicker();
  });

  /* ---------- snippet links (item <-> snippet) ---------- */
  var MAX_LINKS = 20;
  function linkUrl(itemId, sid) {
    return '/api/items/' + encodeURIComponent(itemId) + '/snippets' + (sid ? '/' + encodeURIComponent(sid) : '');
  }
  function linkSnippet(itemId, sid) {
    var it = itemById(itemId); if (!it || it._src) return; // snippets are private
    var cur = it.snippets || [];
    if (cur.indexOf(sid) >= 0) return;
    if (cur.length >= MAX_LINKS) { toast('An item can have up to ' + MAX_LINKS + ' linked snippets.'); return; }
    var s = snipById(sid);
    change({ t: 'link.add', m: 'POST', u: linkUrl(itemId), b: { snippetId: sid }, k: itemId, sid: sid, label: s ? s.title : sid });
  }
  function unlinkSnippet(itemId, sid) {
    var it = itemById(itemId); if (!it || it._src || (it.snippets || []).indexOf(sid) < 0) return;
    var s = snipById(sid);
    change({ t: 'link.del', m: 'DELETE', u: linkUrl(itemId, sid), k: itemId, sid: sid, label: s ? s.title : sid });
  }
  function itemsLinking(sid) {
    return board.items.filter(function (i) { return (i.snippets || []).indexOf(sid) >= 0; });
  }
  function archivedLinking(sid) {
    return archive ? archive.items.filter(function (i) { return (i.snippets || []).indexOf(sid) >= 0; }) : [];
  }
  function projsOf(s) { return s.projects || []; }
  // Snippets tied to a project, directly or through its items, with how.
  function projectSnippets(name) {
    var out = [];
    snippets.forEach(function (s) {
      var direct = projsOf(s).some(function (p) { return sameText(p, name); });
      var n = board.items.filter(function (i) { return i.project === name && (i.snippets || []).indexOf(s.id) >= 0; }).length;
      if (direct || n) out.push({ s: s, direct: direct, items: n });
    });
    return out;
  }
  // Show a snippet on the Snippets page (clearing filters that would hide it).
  function openSnippetPage(sid) {
    var s = snipById(sid); if (!s) return;
    closeDetail();
    if (!snipMatches(s)) {
      snipFilter = { q: '', tag: 'all', type: 'all', project: 'all' };
      searchEl.value = '';
    }
    selectedSnip = sid;
    libEl.classList.add('show-detail');
    showPage('snippets');
    renderSnippets();
    var row = snipsEl.querySelector('.sitem[data-sid="' + sid + '"]'); if (row) row.scrollIntoView({ block: 'nearest' });
  }
  function linkSnippetPicker(anchor, itemId) {
    openPicker(anchor, {
      label: 'Link a snippet', placeholder: 'Search snippets…', keep: true, empty: 'No more snippets to link.',
      refocus: function () { return detailEl.querySelector('[data-dact="linksnip"]'); },
      rows: function (q) {
        var it = itemById(itemId), have = it ? it.snippets || [] : [];
        return snippets.filter(function (s) {
          if (have.indexOf(s.id) >= 0) return false;
          return !q || (s.title + '\n' + (s.type || '') + '\n' + s.tags.join(' ')).toLowerCase().indexOf(q) >= 0;
        }).slice(0, 50).map(function (s) {
          return { id: s.id, html: '<span class="pk-t">' + esc(s.title) + '</span><span class="lang">' + esc(LANG_LABEL[s.language] || s.language) + '</span>' +
            (s.type ? '<span class="pk-sub">' + esc(s.type) + '</span>' : '') };
        });
      },
      onPick: function (sid) { linkSnippet(itemId, sid); }
    });
  }
  function linkItemPicker(anchor, sid) {
    openPicker(anchor, {
      label: 'Link to an item', placeholder: 'Search items…', keep: true, empty: 'No more items to link.',
      refocus: function () { return snipDetailEl.querySelector('[data-act="linkitem"]'); },
      rows: function (q) {
        return board.items.filter(function (i) {
          if ((i.snippets || []).indexOf(sid) >= 0) return false;
          return !q || [i.title, i.project, i.group].join('\n').toLowerCase().indexOf(q) >= 0;
        }).slice(0, 50).map(function (i) {
          return { id: i.id, html: '<span class="pk-t">' + esc(i.title) + '</span>' + (i.project ? '<span class="pk-sub">' + esc(i.project) + '</span>' : '') };
        });
      },
      onPick: function (id) { linkSnippet(id, sid); }
    });
  }

  /* ---------- expanded card (detail) ---------- */
  var detailBg = document.getElementById('detailBg');
  var detailEl = document.getElementById('detail');

  var MAX_STEPS = 50;
  var detailRendering = false;   // true while the popup is being rebuilt (ignore the blur this causes)

  function stepRow(sid) {
    var rows = detailEl.querySelectorAll('.sub');
    for (var i = 0; i < rows.length; i++) if (rows[i].dataset.sid === sid) return rows[i];
    return null;
  }
  function stepTextBtn(text) {
    return '<button type="button" class="sub-text" title="Click to edit">' + esc(text) + '</button>';
  }
  function checklistHTML(it) {
    var steps = it.subtasks || [], done = stepsDone(it);
    var h = '<div class="d-section"><div class="d-labelrow"><p class="d-label">Checklist</p>';
    if (steps.length) h += '<span class="sub-count">' + done + ' of ' + steps.length + '</span>';
    h += '</div>';
    if (steps.length) {
      h += '<div class="sub-bar' + (done === steps.length ? ' all' : '') + '" role="progressbar" aria-label="Checklist progress" aria-valuemin="0" aria-valuemax="' + steps.length +
        '" aria-valuenow="' + done + '"><span style="width:' + Math.round(done / steps.length * 100) + '%"></span></div>';
      h += '<ul class="sub-list">' + steps.map(function (s) {
        return '<li class="sub' + (s.done ? ' done' : '') + '" data-sid="' + esc(s.id) + '">' +
          '<input type="checkbox" class="sub-cb"' + (s.done ? ' checked' : '') + ' aria-label="Done: ' + esc(s.text) + '">' +
          stepTextBtn(s.text) +
          '<button type="button" class="sub-rm" aria-label="Remove step: ' + esc(s.text) + '" title="Remove step">&times;</button></li>';
      }).join('') + '</ul>';
    }
    var full = steps.length >= MAX_STEPS;
    h += '<input type="text" class="sub-add" maxlength="200" autocomplete="off" aria-label="Add a step" placeholder="' +
      (full ? 'Step limit reached (' + MAX_STEPS + ')' : 'Add a step') + '"' + (full ? ' disabled' : '') + '></div>';
    return h;
  }
  // Linked snippets: a chip each (click opens it, x unlinks), plus a button that opens the picker.
  function snippetsSectionHTML(it) {
    var ids = it.snippets || [];
    var h = '<div class="d-section"><div class="d-labelrow"><p class="d-label">Snippets</p>' +
      '<button type="button" class="btn sm lk-add" data-dact="linksnip" aria-haspopup="dialog" aria-expanded="false">Link snippet</button></div>';
    if (ids.length) {
      h += '<ul class="lk-list">' + ids.map(function (sid) {
        var s = snipById(sid);
        if (!s) {
          var gl = snipsReady ? 'Deleted snippet' : 'Loading…';
          return '<li class="lk gone" data-sid="' + esc(sid) + '"><span class="lk-name">' + gl + '</span>' +
            '<button type="button" class="lk-rm" aria-label="Unlink ' + gl.toLowerCase() + '" title="Unlink">&times;</button></li>';
        }
        return '<li class="lk" data-sid="' + esc(sid) + '"><button type="button" class="lk-open" title="Open this snippet">' +
          '<span class="lk-name">' + esc(s.title) + '</span><span class="lang">' + esc(LANG_LABEL[s.language] || s.language) + '</span></button>' +
          '<button type="button" class="lk-rm" aria-label="Unlink ' + esc(s.title) + '" title="Unlink">&times;</button></li>';
      }).join('') + '</ul>';
    }
    return h + '</div>';
  }
  // Swap a step's text for an input. Used when clicked, and to put an
  // unfinished edit back after the popup is rebuilt.
  function startStepEdit(row, value) {
    var btn = row.querySelector('.sub-text'); if (!btn) return null;
    var inp = document.createElement('input');
    inp.type = 'text'; inp.className = 'sub-edit'; inp.maxLength = 200; inp.autocomplete = 'off';
    inp.setAttribute('aria-label', 'Edit step');
    inp.value = value != null ? value : btn.textContent;
    btn.replaceWith(inp);
    return inp;
  }
  // Leave edit mode without re-rendering. save: store the new text if it changed.
  function endStepEdit(inp, save) {
    var row = inp.closest('.sub'); if (!row || inp.dataset.fin) return;
    inp.dataset.fin = '1';
    var it = itemById(detailId), sid = row.dataset.sid;
    var st = it && (it.subtasks || []).filter(function (s) { return s.id === sid; })[0];
    var text = inp.value.replace(/[\r\n]+/g, ' ').trim();
    if (save && st && text && text !== st.text) {
      change({ t: 'sub.patch', m: 'PATCH', u: stepUrl(it.id, sid), b: { text: text }, k: it.id, sk: sid, label: text });
    } else {
      inp.outerHTML = stepTextBtn(st ? st.text : inp.value);
    }
  }
  function stepUrl(itemId, sid) {
    return '/api/items/' + encodeURIComponent(itemId) + '/subtasks' + (sid ? '/' + encodeURIComponent(sid) : '');
  }

  /* Time section of the popup: total, timer button, entries (newest first), add row.
   * What's typed in the add row, and an entry being edited, live in these variables,
   * so they survive the popup being rebuilt. */
  var timeDraft = { d: '', y: '', n: '', c: '' }; // add row: duration, day, note, category ('' = the item's last one)
  var timeAll = false;                        // false: only the latest TIME_CAP entries are listed
  var timeOlderOpen = false;                  // the "Earlier" entries are folded away until opened
  var timeEdit = null;                        // { tid, d, y, n } while an entry is being edited
  var timeErr = { where: '', msg: '' };       // 'add' or 'edit' + the message under it
  function resetTimeState() { timeDraft = { d: '', y: '', n: '', c: '' }; timeEdit = null; timeErr = { where: '', msg: '' }; timeOlderOpen = false; timeAll = false; }
  var TIME_CAP = 5;
  /* A styled date control for the time rows: a button showing the day, and a small month grid (no native picker).
     The value stays 'YYYY-MM-DD' in timeDraft.y / timeEdit.y. Any date can be picked, as with the field it replaced. */
  function dateLabel(day) {
    var t = todayStr();
    if (day === t) return 'Today';
    if (day === TU.addDays(t, -1)) return 'Yesterday';
    return TU.dayLabel(day) + (day.slice(0, 4) === t.slice(0, 4) ? '' : ' ' + day.slice(0, 4));
  }
  function dateBtnHTML(f, day, dis) {
    return '<button type="button" class="sel-btn te-date" data-f="' + f + '" data-v="' + esc(day) + '" aria-haspopup="dialog" aria-expanded="false" aria-label="Date: ' + esc(dateLabel(day)) + '"' + (dis ? ' disabled' : '') + '>' +
      '<span class="sel-val">' + esc(dateLabel(day)) + '</span>' + ICON.cal + '</button>';
  }
  var dpEl = document.createElement('div');
  dpEl.className = 'dp'; dpEl.hidden = true; dpEl.setAttribute('role', 'dialog'); dpEl.setAttribute('aria-label', 'Choose a date');
  document.body.appendChild(dpEl);
  var dpSt = null; // { btn, sel, focus } while open; focus is the day the keyboard is on
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function dpRender(keepFocus) {
    var f = TU.addDays(dpSt.focus, 0), y = +f.slice(0, 4), m = +f.slice(5, 7) - 1, today = todayStr();
    var first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
    var h = '<div class="dp-top"><button type="button" data-dp="today">Today</button><button type="button" data-dp="yesterday">Yesterday</button></div>' +
      '<div class="dp-head"><button type="button" class="dp-nav" data-dp="prev" aria-label="Previous month">' + ICON.chevl + '</button>' +
      '<span class="dp-month" aria-live="polite">' + MONTH_NAMES[m] + ' ' + y + '</span>' +
      '<button type="button" class="dp-nav" data-dp="next" aria-label="Next month">' + ICON.chevr + '</button></div><div class="dp-grid" role="grid">';
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach(function (d) { h += '<span class="dp-dow" aria-hidden="true">' + d + '</span>'; });
    for (var i = 0; i < lead; i++) h += '<span></span>';
    for (var d = 1; d <= days; d++) {
      var ds = y + '-' + (m + 1 < 10 ? '0' : '') + (m + 1) + '-' + (d < 10 ? '0' : '') + d;
      h += '<button type="button" class="dp-day' + (ds === dpSt.sel ? ' sel' : '') + (ds === today ? ' today' : '') + '" data-d="' + ds + '" tabindex="' + (ds === f ? 0 : -1) +
        '" aria-label="' + esc(TU.dowFull(ds) + ' ' + d + ' ' + MONTH_NAMES[m] + ' ' + y) + '"' + (ds === dpSt.sel ? ' aria-pressed="true"' : '') + '>' + d + '</button>';
    }
    dpEl.innerHTML = h + '</div>';
    if (keepFocus) { var b = dpEl.querySelector('.dp-day[data-d="' + f + '"]'); if (b) b.focus({ preventScroll: true }); }
  }
  function openDate(btn) {
    closeDate(false);
    var sel = btn.dataset.v || todayStr();
    dpSt = { btn: btn, sel: sel, focus: /^\d{4}-\d{2}-\d{2}$/.test(sel) ? sel : todayStr() };
    btn.setAttribute('aria-expanded', 'true');
    dpRender(false); dpEl.hidden = false;
    var r = btn.getBoundingClientRect(), pw = dpEl.offsetWidth, ph = dpEl.offsetHeight;
    var top = r.bottom + 6; if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    dpEl.style.left = Math.min(Math.max(8, r.left), window.innerWidth - pw - 8) + 'px'; dpEl.style.top = top + 'px';
    var s = dpEl.querySelector('.dp-day[tabindex="0"]'); if (s) s.focus({ preventScroll: true });
  }
  function closeDate(restore) {
    if (!dpSt) return false;
    var btn = dpSt.btn; dpSt = null; dpEl.hidden = true; dpEl.innerHTML = '';
    btn.setAttribute('aria-expanded', 'false');
    if (restore && document.contains(btn)) btn.focus({ preventScroll: true });
    return true;
  }
  function pickDate(day) {
    var btn = dpSt.btn, f = btn.dataset.f;
    if (f === 'off-from') doFrom = day; else if (f === 'off-to') doTo = day; else if (f === 'add-day') timeDraft.y = day; else if (timeEdit && f === 'ed-day') timeEdit.y = day;
    doErr.textContent = '';
    btn.dataset.v = day;
    btn.querySelector('.sel-val').textContent = dateLabel(day);
    btn.setAttribute('aria-label', 'Date: ' + dateLabel(day));
    if (timeErr.msg) { timeErr = { where: '', msg: '' }; detailEl.querySelectorAll('.te-err').forEach(function (el) { el.textContent = ''; }); }
    closeDate(true);
  }
  function dpMove(days, months) {
    var d = TU.toDate(dpSt.focus);
    dpSt.focus = months ? TU.localDay(new Date(d.getFullYear(), d.getMonth() + months, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate()))) : TU.addDays(dpSt.focus, days);
    dpRender(true);
  }
  dpEl.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !dpSt) return;
    var a = b.dataset.dp, t = todayStr();
    if (b.dataset.d) pickDate(b.dataset.d);
    else if (a === 'today') pickDate(t);
    else if (a === 'yesterday') pickDate(TU.addDays(t, -1));
    else if (a === 'prev' || a === 'next') { dpMove(0, a === 'next' ? 1 : -1); var nb = dpEl.querySelector('[data-dp="' + a + '"]'); if (nb) nb.focus({ preventScroll: true }); }
  });
  dpEl.addEventListener('keydown', function (e) {
    if (!dpSt) return;
    var day = e.target.classList && e.target.classList.contains('dp-day');
    var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (day && step) { e.preventDefault(); dpMove(step, 0); }
    else if (day && (e.key === 'PageUp' || e.key === 'PageDown')) { e.preventDefault(); dpMove(0, e.key === 'PageUp' ? -1 : 1); }
    else if (e.key === 'Tab') { e.preventDefault(); closeDate(true); }
  });
  document.addEventListener('click', function (e) {
    if (dpSt && document.contains(e.target) && !dpEl.contains(e.target) && !dpSt.btn.contains(e.target)) closeDate(false); // (a clicked grid button may already be re-rendered away)
  });
  window.addEventListener('resize', function () { closeDate(false); });

  function catSelectHTML(f, val, dis) {
    return '<select class="te-in te-cat-in" data-btn="sel-te" data-f="' + f + '" aria-label="Timesheet category" title="Timesheet category"' + (dis ? ' disabled' : '') + '>' +
      TU.CATS.map(function (c) { return '<option' + (c === val ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>';
  }
  function timeUrl(itemId, tid) {
    return '/api/items/' + encodeURIComponent(itemId) + '/time' + (tid ? '/' + encodeURIComponent(tid) : '');
  }
  function sortedTime(it) {
    return (it.time || []).map(function (e, i) { return { e: e, i: i }; }).sort(function (a, b) {
      return b.e.day.localeCompare(a.e.day) || String(b.e.start || '').localeCompare(String(a.e.start || '')) || b.i - a.i;
    }).map(function (x) { return x.e; });
  }
  function timeErrHTML(where) {
    return '<p class="te-err" data-where="' + where + '" role="alert">' + (timeErr.where === where ? esc(timeErr.msg) : '') + '</p>';
  }
  function timeRowHTML(e) {
    var label = TU.dayLabel(e.day) + ', ' + TU.fmtMins(e.mins) + ', ' + TU.catOf(e) + (e.note ? ', ' + e.note : '');
    if (timeEdit && timeEdit.tid === e.id) {
      return '<li class="te editing" data-tid="' + esc(e.id) + '"><div class="te-edit">' +
        '<input type="text" class="te-in" data-f="ed-dur" value="' + esc(timeEdit.d) + '" maxlength="12" autocomplete="off" aria-label="Duration">' +
        dateBtnHTML('ed-day', timeEdit.y) + catSelectHTML('ed-cat', timeEdit.c) +
        '<input type="text" class="te-in te-wide" data-f="ed-note" value="' + esc(timeEdit.n) + '" maxlength="200" autocomplete="off" placeholder="Note (optional)" aria-label="Note">' +
        '<span class="te-btns"><button type="button" class="btn sm primary" data-dact="time-save">Save</button>' +
        '<button type="button" class="btn sm" data-dact="time-cancel">Cancel</button></span></div>' + timeErrHTML('edit') + '</li>';
    }
    return '<li class="te" data-tid="' + esc(e.id) + '"><button type="button" class="te-main" title="Click to edit" aria-label="' + esc(label) + '">' +
      '<span class="te-day">' + TU.dayLabel(e.day) + '</span><span class="te-dur">' + TU.fmtMins(e.mins) + '</span><span class="te-cat" title="' + esc(TU.catOf(e)) + '">' + esc(TU.catOf(e)) + '</span>' +
      (e.note ? '<span class="te-note" title="' + esc(e.note) + '">' + esc(e.note) + '</span>' : '') + '</button>' +
      '<button type="button" class="te-ed" aria-label="Edit time entry: ' + esc(label) + '" title="Edit">' + ICON.pencil + '</button>' +
      '<button type="button" class="te-rm" aria-label="Remove time entry: ' + esc(label) + '" title="Remove">&times;</button></li>';
  }
  function timeSectionHTML(it) {
    var total = timeTotal(it), on = timerOn(it.id), full = (it.time || []).length >= MAX_TIME;
    var h = '<div class="d-section" id="timeSec"><div class="d-labelrow"><p class="d-label">Time</p>';
    if (total) h += '<span class="sub-count">' + TU.fmtMins(total) + ' total</span>';
    h += '<span class="grow"></span>';
    h += on
      ? '<button type="button" class="btn sm te-run on" data-dact="timer-stop" title="Stop the timer"><i class="trun-dot" aria-hidden="true"></i><span class="t-live">' + clockNow() + '</span>' + ICON.stop + 'Stop</button>'
      : '<button type="button" class="btn sm te-run" data-dact="timer-start" title="' + (board.timer ? 'Stops the timer on the other item and starts this one' : 'Start a timer') + '">' + ICON.play + 'Start timer</button>';
    h += '</div>';
    h += '<div class="te-add">' +
      '<input type="text" class="te-in" data-f="add-dur" value="' + esc(timeDraft.d) + '" maxlength="12" autocomplete="off" aria-label="Time to add, for example 1h30, 1.5h, 1:30 or 45m" title="For example 1h30, 1.5h, 1:30 or 45m" placeholder="+ Add time"' + (full ? ' disabled' : '') + '>' +
      dateBtnHTML('add-day', timeDraft.y || todayStr(), full) +
      catSelectHTML('add-cat', timeDraft.c || TU.lastCat(it), full) +
      '<input type="text" class="te-in te-wide" data-f="add-note" value="' + esc(timeDraft.n) + '" maxlength="200" autocomplete="off" aria-label="Note (optional)" placeholder="Note (optional)"' + (full ? ' disabled' : '') + '>' +
      '<button type="button" class="btn sm" data-dact="time-add"' + (full ? ' disabled' : '') + '>Add</button></div>';
    h += timeErrHTML('add');
    // This week's entries; older ones fold away by month so the list stays short.
    var wk = TU.weekStart(new Date()), all = sortedTime(it), list = timeAll ? all : all.slice(0, TIME_CAP);
    var recent = list.filter(function (e) { return e.day >= wk; }), older = list.filter(function (e) { return e.day < wk; });
    if (recent.length) h += '<ul class="te-list">' + recent.map(timeRowHTML).join('') + '</ul>';
    if (older.length) {
      if (timeEdit && older.some(function (e) { return e.id === timeEdit.tid; })) timeOlderOpen = true;
      var om = older.reduce(function (n, e) { return n + e.mins; }, 0), months = [];
      older.forEach(function (e) {
        var k = e.day.slice(0, 7), m = months[months.length - 1];
        if (!m || m.k !== k) months.push(m = { k: k, mins: 0, list: [] });
        m.mins += e.mins; m.list.push(e);
      });
      h += '<details class="te-older"' + (timeOlderOpen ? ' open' : '') + '><summary>Earlier: ' + plural(older.length, 'entry', 'entries') + ', ' + TU.fmtMins(om) + '</summary>' +
        months.map(function (m) {
          return '<p class="te-month">' + monthLabel(m.k) + ' <span>' + TU.fmtMins(m.mins) + '</span></p><ul class="te-list">' + m.list.map(timeRowHTML).join('') + '</ul>';
        }).join('') + '</details>';
    }
    if (all.length > TIME_CAP) h += '<button type="button" class="te-more" data-dact="time-more">' + (timeAll ? 'Show less' : 'Show all (' + all.length + ')') + '</button>';
    return h + '</div>';
  }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function monthLabel(ym) { return MONTHS[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4); }
  function setTimeErr(where, msg) {
    timeErr = { where: where, msg: msg };
    var el = detailEl.querySelector('.te-err[data-where="' + where + '"]');
    if (el) el.textContent = msg;
    var inp = detailEl.querySelector(where === 'add' ? '[data-f="add-dur"]' : '[data-f="ed-dur"]');
    if (inp && msg) inp.focus();
  }
  var TIME_HELP = 'Couldn’t read that time. Try 1h30, 1.5h, 1:30 or 45m (up to 24h).';
  function addTimeFromDraft() {
    var it = itemById(detailId); if (!it) return;
    var mins = TU.parseDuration(timeDraft.d), day = timeDraft.y || todayStr();
    if (!mins) return setTimeErr('add', timeDraft.d.trim() ? TIME_HELP : 'Type how long, e.g. 1h30 or 45m.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return setTimeErr('add', 'Pick a date.');
    if ((it.time || []).length >= MAX_TIME) return setTimeErr('add', 'An item can have up to ' + MAX_TIME + ' time entries.');
    var e = { id: 't-' + rid(), day: day, mins: mins, cat: timeDraft.c || TU.lastCat(it) };
    var note = timeDraft.n.replace(/[\r\n]+/g, ' ').trim();
    if (note) e.note = note;
    timeDraft.d = ''; timeDraft.n = ''; timeErr = { where: '', msg: '' };
    change({ t: 'time.add', m: 'POST', u: timeUrl(it.id), b: e, k: it.id, label: it.title });
  }
  function saveTimeEdit() {
    var it = itemById(detailId), ed = timeEdit; if (!it || !ed) return;
    var cur = timeEntryOf(it, ed.tid);
    if (!cur) { timeEdit = null; return renderDetail(); }
    var mins = TU.parseDuration(ed.d);
    if (!mins) return setTimeErr('edit', ed.d.trim() ? TIME_HELP : 'Type how long, e.g. 1h30 or 45m.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ed.y)) return setTimeErr('edit', 'Pick a date.');
    var note = ed.n.replace(/[\r\n]+/g, ' ').trim(), diff = {};
    if (mins !== cur.mins) diff.mins = mins;
    if (ed.y !== cur.day) diff.day = ed.y;
    if (note !== (cur.note || '')) diff.note = note;
    if (ed.c !== TU.catOf(cur)) diff.cat = ed.c;
    timeEdit = null; timeErr = { where: '', msg: '' };
    if (!Object.keys(diff).length) { renderDetail(); focusTimeRow(ed.tid); return; }
    change({ t: 'time.patch', m: 'PATCH', u: timeUrl(it.id, ed.tid), b: diff, k: it.id, tk: ed.tid, label: it.title });
    focusTimeRow(ed.tid);
  }
  function focusTimeRow(tid) {
    var rows = detailEl.querySelectorAll('.te');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].dataset.tid === tid) { var b = rows[i].querySelector('.te-main'); if (b) b.focus({ preventScroll: true }); return; }
    }
  }
  function removeTime(tid) {
    var it = itemById(detailId), e = it && timeEntryOf(it, tid); if (!e) return;
    var copy = clone(e), itemId = it.id, title = it.title;
    if (timeEdit && timeEdit.tid === tid) timeEdit = null;
    change({ t: 'time.del', m: 'DELETE', u: timeUrl(itemId, tid), k: itemId, tk: tid, label: title });
    toast('Removed ' + TU.fmtMins(copy.mins) + ' (' + TU.dayLabel(copy.day) + ')', false, function () {
      if (!itemById(itemId)) return toast('That item no longer exists, so there’s nothing to undo.');
      change({ t: 'time.add', m: 'POST', u: timeUrl(itemId), b: copy, k: itemId, label: title });
      toast('Time entry restored', true);
    });
  }

  // Rebuilding the popup mid-click would swallow the click (e.g. finishing a
  // step edit on blur, then clicking another step's ×). So while a pointer is
  // down inside it, the rebuild waits until just after the click.
  var detailPointer = false, detailStale = false;
  detailEl.addEventListener('pointerdown', function () { detailPointer = true; });
  function detailPointerUp() {
    if (!detailPointer) return;
    detailPointer = false;
    if (detailStale) { detailStale = false; setTimeout(function () { if (detailId) renderDetail(); }, 0); }
  }
  window.addEventListener('pointerup', detailPointerUp);
  window.addEventListener('pointercancel', detailPointerUp);

  // "Created … · Done … · Archived …", whichever dates the item has.
  function datesHTML(it) {
    var parts = [['Created', it.createdAt], ['Done', it.doneAt], ['Archived', it.archivedAt]]
      .filter(function (x) { return fmtDate(x[1]); })
      .map(function (x) { return x[0] + ' ' + fmtDate(x[1]); });
    return parts.length ? '<p class="d-dates">' + parts.join(' · ') + '</p>' : '';
  }

  function renderDetail() {
    var it = itemById(detailId);
    if (!it) { closeDetail(); return; }
    if (detailPointer) { detailStale = true; return; }
    // The popup is rebuilt from scratch, and this can run while the user is
    // typing (a background save reloads the board). Remember what they were
    // doing and put it back afterwards.
    var keep = { scroll: 0 };
    var body0 = detailEl.querySelector('.d-body'); if (body0) keep.scroll = body0.scrollTop;
    var addIn = detailEl.querySelector('.sub-add');
    if (addIn) keep.add = { v: addIn.value, s: addIn.selectionStart, e: addIn.selectionEnd };
    var ed = detailEl.querySelector('.sub-edit');
    if (ed && !ed.dataset.fin && ed.closest('.sub')) keep.edit = { sid: ed.closest('.sub').dataset.sid, v: ed.value, s: ed.selectionStart, e: ed.selectionEnd };
    var ae = document.activeElement;
    if (ae && detailEl.contains(ae)) {
      if (ae === addIn) keep.focus = { add: true };
      else if (ed && ae === ed) keep.focus = { edit: true };
      else if (ae.closest('.sub')) keep.focus = { sid: ae.closest('.sub').dataset.sid, cls: ae.className };
      else if (ae.closest('.lk')) keep.focus = { lk: ae.closest('.lk').dataset.sid, cls: ae.className };
      else if (ae.dataset && ae.dataset.dact === 'linksnip') keep.focus = { linkBtn: true };
      else if (ae.dataset && ae.dataset.f) keep.focus = { f: ae.dataset.f, s: ae.selectionStart, e: ae.selectionEnd };
    }
    var st = it.status || 'open', pr = it.prio || 'medium', dih = it.project === IN_HOUSE;
    detailEl.className = 'modal detail ' + (dih ? 'cat-' + catOf(it) : pr);
    var h = '<div class="d-top"><div class="d-crumbs"><span class="d-prio">' + (dih ? CLAB[catOf(it)] : PLAB[pr]) + '</span>';
    if (it.project) h += projChip(it.project) + stageChip(itemStage(it), 'Stage');
    groupsOf(it).forEach(function (g) { h += '<span class="chip">' + esc(g) + '</span>'; });
    h += '</div><h2 id="dTitle">' + esc(it.title) + '</h2></div>';
    h += '<div class="d-body">';
    h += it.project === IN_HOUSE
      ? '<div class="d-section"><p class="d-label">Status</p><p class="d-note">Ongoing. In-house items stay open all year: log time against them whenever you work on them.</p></div>'
      : '<div class="d-section"><p class="d-label">Status</p><div class="d-status" role="group" aria-label="Status">' +
      STATUSES.map(function (s) { return '<button data-ds="' + s + '" data-s="' + s + '" aria-pressed="' + (s === st) + '">' + SLAB[s] + '</button>'; }).join('') + '</div></div>';
    h += '<div class="d-section"><p class="d-label">Description</p>' +
      (it.note ? '<p class="d-note">' + esc(it.note) + '</p>' : '<p class="d-note muted">No description yet. Click Edit to add one.</p>') + '</div>';
    h += checklistHTML(it);
    h += timeSectionHTML(it);
    if (!it._src) h += snippetsSectionHTML(it); // snippets are private: not on shared items
    h += datesHTML(it);
    h += '</div>';
    h += '<div class="d-foot"><button class="btn sm danger" data-dact="del">Delete</button>' +
      '<button class="btn sm" data-dact="archive">Archive</button><span class="grow"></span>' +
      '<button class="btn sm" data-dact="close">Close</button><button class="btn sm primary" data-dact="edit">Edit</button></div>';
    detailRendering = true;
    detailEl.innerHTML = h;
    detailEl.querySelectorAll('select.te-cat-in').forEach(enhanceSelect);
    detailRendering = false;

    var body1 = detailEl.querySelector('.d-body'); if (body1 && keep.scroll) body1.scrollTop = keep.scroll;
    var add1 = detailEl.querySelector('.sub-add');
    if (add1 && keep.add && !add1.disabled) {
      add1.value = keep.add.v;
      try { add1.setSelectionRange(keep.add.s, keep.add.e); } catch (_) {}
    }
    var focusEl = null;
    if (keep.edit) {
      var row = stepRow(keep.edit.sid), inp = row && startStepEdit(row, keep.edit.v);
      if (inp && keep.focus && keep.focus.edit) {
        focusEl = inp;
        try { inp.setSelectionRange(keep.edit.s, keep.edit.e); } catch (_) {}
      }
    }
    if (keep.focus && keep.focus.add) focusEl = add1;
    else if (keep.focus && keep.focus.sid) {
      var r2 = stepRow(keep.focus.sid);
      // If that step is gone (just removed), carry on typing in the add box.
      focusEl = (r2 && r2.querySelector('.' + keep.focus.cls.split(' ')[0])) || add1;
    }
    else if (keep.focus && keep.focus.lk) {
      // If that link is gone (just unlinked), land on the Link snippet button.
      var lrow = detailEl.querySelector('.lk[data-sid="' + keep.focus.lk + '"]');
      focusEl = (lrow && lrow.querySelector('.' + keep.focus.cls.split(' ')[0])) || detailEl.querySelector('[data-dact="linksnip"]');
    } else if (keep.focus && keep.focus.linkBtn) focusEl = detailEl.querySelector('[data-dact="linksnip"]');
    else if (keep.focus && keep.focus.f) {
      focusEl = detailEl.querySelector('[data-f="' + keep.focus.f + '"]');
      try { if (focusEl && keep.focus.s != null) focusEl.setSelectionRange(keep.focus.s, keep.focus.e); } catch (_) { /* date fields have no selection */ }
    }
    if (focusEl && !focusEl.disabled) focusEl.focus({ preventScroll: true });
  }
  function openDetail(id) {
    if (detailId !== id) resetTimeState();
    detailId = id; renderDetail();
    detailBg.classList.add('open');
    setTimeout(function () { var b = detailEl.querySelector('[data-dact="close"]'); if (b) b.focus(); }, 30);
  }
  function closeDetail() {
    if (!detailBg.classList.contains('open')) return;
    detailBg.classList.remove('open');
    closePicker();
    var id = detailId, aid = detailArchId; detailId = null; detailArchId = null;
    resetTimeState();
    var card = id && boardEl.querySelector('.card[data-id="' + id + '"]'); if (card) card.focus({ preventScroll: true });
    var row = aid && archListEl.querySelector('.arch-row[data-id="' + aid + '"] .arch-title'); if (row) row.focus({ preventScroll: true });
  }
  detailBg.addEventListener('click', function (e) {
    if (e.target === detailBg) return closeDetail();
    if (detailArchId) {
      var ab = e.target.closest('[data-dact]'); if (!ab) return;
      var aid = detailArchId;
      if (ab.dataset.dact === 'close') closeDetail();
      else if (ab.dataset.dact === 'restore') { closeDetail(); restoreOne(aid); }
      return;
    }
    var s = e.target.closest('[data-ds]');
    if (s && detailId) { var it = itemById(detailId); if (it && it.status !== s.dataset.ds) patchItem(detailId, { status: s.dataset.ds }); return; }
    var lkAdd = e.target.closest('[data-dact="linksnip"]');
    if (lkAdd && detailId) {
      if (pk && pk.anchor === lkAdd) return closePicker(true);
      if (!snipsLoaded) loadSnippets();
      return linkSnippetPicker(lkAdd, detailId);
    }
    var lkRow = e.target.closest('.lk');
    if (lkRow && detailId) {
      var lsid = lkRow.dataset.sid;
      if (e.target.closest('.lk-rm')) unlinkSnippet(detailId, lsid);
      else if (e.target.closest('.lk-open')) openSnippetPage(lsid);
      return;
    }
    var dbtn = e.target.closest('.te-date');
    if (dbtn && detailId) { if (dpSt && dpSt.btn === dbtn) closeDate(true); else openDate(dbtn); return; }
    var td = e.target.closest('[data-dact^="time"], [data-dact^="timer"]');
    if (td && detailId) {
      var tact = td.dataset.dact;
      if (tact === 'timer-start') startTimer(detailId);
      else if (tact === 'timer-stop') stopTimer();
      else if (tact === 'time-add') addTimeFromDraft();
      else if (tact === 'time-more') { timeAll = !timeAll; renderDetail(); var mb = detailEl.querySelector('.te-more'); if (mb) mb.focus({ preventScroll: true }); }
      else if (tact === 'time-save') saveTimeEdit();
      else if (tact === 'time-cancel') {
        var cid = timeEdit && timeEdit.tid; timeEdit = null; timeErr = { where: '', msg: '' };
        renderDetail(); if (cid) focusTimeRow(cid);
      }
      return;
    }
    var teRow = e.target.closest('.te');
    if (teRow && detailId && !teRow.classList.contains('editing')) {
      var tid = teRow.dataset.tid;
      if (e.target.closest('.te-rm')) removeTime(tid);
      else if (e.target.closest('.te-main, .te-ed')) {
        var tit = itemById(detailId), te = tit && timeEntryOf(tit, tid);
        if (te) {
          timeEdit = { tid: tid, d: TU.fmtMins(te.mins), y: te.day, n: te.note || '', c: TU.catOf(te) };
          timeErr = { where: '', msg: '' };
          renderDetail();
          var edIn = detailEl.querySelector('[data-f="ed-dur"]'); if (edIn) { edIn.focus(); edIn.select(); }
        }
      }
      return;
    }
    var rm = e.target.closest('.sub-rm'), tx = e.target.closest('.sub-text');
    if ((rm || tx) && detailId) {
      var row = (rm || tx).closest('.sub'), sid = row.dataset.sid;
      if (tx) { var inp = startStepEdit(row); if (inp) { inp.focus(); inp.select(); } return; }
      var rit = itemById(detailId), rst = rit && (rit.subtasks || []).filter(function (s) { return s.id === sid; })[0];
      if (rst) change({ t: 'sub.del', m: 'DELETE', u: stepUrl(rit.id, sid), k: rit.id, sk: sid, label: rst.text });
      return;
    }
    var a = e.target.closest('[data-dact]'); if (!a) return;
    var id = detailId;
    if (a.dataset.dact === 'close') closeDetail();
    else if (a.dataset.dact === 'edit') { closeDetail(); openEdit(id); }
    else if (a.dataset.dact === 'del') confirmDelete(id);
    else if (a.dataset.dact === 'archive') { closeDetail(); archiveOne(id); }
  });
  // Remember whether "Earlier" is open, so a re-render keeps it that way. (toggle doesn't bubble.)
  detailBg.addEventListener('toggle', function (e) { if (e.target.classList && e.target.classList.contains('te-older')) timeOlderOpen = e.target.open; }, true);
  // What's typed in the Time section is kept in timeDraft / timeEdit.
  detailBg.addEventListener('input', function (e) {
    var f = e.target.dataset && e.target.dataset.f; if (!f) return;
    var v = e.target.value;
    if (f === 'add-dur') timeDraft.d = v; else if (f === 'add-day') timeDraft.y = v; else if (f === 'add-note') timeDraft.n = v; else if (f === 'add-cat') timeDraft.c = v;
    else if (timeEdit && f === 'ed-dur') timeEdit.d = v; else if (timeEdit && f === 'ed-day') timeEdit.y = v; else if (timeEdit && f === 'ed-note') timeEdit.n = v;
    else if (timeEdit && f === 'ed-cat') timeEdit.c = v;
    if (timeErr.msg) { timeErr = { where: '', msg: '' }; detailEl.querySelectorAll('.te-err').forEach(function (el) { el.textContent = ''; }); }
  });
  detailBg.addEventListener('change', function (e) {
    var cb = e.target.closest('.sub-cb'); if (!cb || !detailId) return;
    var it = itemById(detailId), sid = cb.closest('.sub').dataset.sid;
    var st = it && (it.subtasks || []).filter(function (s) { return s.id === sid; })[0];
    if (st && st.done !== cb.checked) change({ t: 'sub.patch', m: 'PATCH', u: stepUrl(it.id, sid), b: { done: cb.checked }, k: it.id, sk: sid, label: st.text });
  });
  detailBg.addEventListener('keydown', function (e) {
    var t = e.target;
    if (!t.classList) return;
    // The category dropdown button stands in for its hidden select: Enter adds/saves like the rest of the row.
    if (t.classList.contains('sel-te')) { if (e.key !== 'Enter') return; t = t.previousElementSibling; }
    if (t.classList.contains('sub-edit')) {
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation(); // Esc cancels the edit, not the popup
      if (e.isComposing) return;
      var row = t.closest('.sub'), sid = row && row.dataset.sid;
      endStepEdit(t, e.key === 'Enter');
      var r2 = sid && stepRow(sid), b = r2 && r2.querySelector('.sub-text');
      if (b) b.focus();
    } else if (t.dataset && t.dataset.f && !t.classList.contains('te-date')) { // (Enter on the date button opens its calendar)
      var tf = t.dataset.f, editing = tf.indexOf('ed-') === 0;
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        if (editing) saveTimeEdit(); else addTimeFromDraft();
      } else if (e.key === 'Escape') {
        if (editing) {
          e.stopPropagation();
          var eid = timeEdit && timeEdit.tid; timeEdit = null; timeErr = { where: '', msg: '' };
          renderDetail(); if (eid) focusTimeRow(eid);
        } else if ((tf === 'add-dur' || tf === 'add-note') && t.value) { e.stopPropagation(); t.value = ''; if (tf === 'add-dur') timeDraft.d = ''; else timeDraft.n = ''; }
      }
    } else if (t.classList.contains('sub-add')) {
      if (e.key === 'Escape' && t.value) { e.stopPropagation(); t.value = ''; return; }
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      var text = t.value.replace(/[\r\n]+/g, ' ').trim(), it = itemById(detailId);
      if (!text || !it || (it.subtasks || []).length >= MAX_STEPS) return;
      t.value = ''; // cleared first so the rebuilt popup keeps the box empty and focused
      var sid2 = 's-' + rid();
      change({ t: 'sub.add', m: 'POST', u: stepUrl(it.id), b: { id: sid2, text: text }, k: it.id, label: text });
    }
  });
  detailBg.addEventListener('focusout', function (e) {
    if (detailRendering || !e.target.classList || !e.target.classList.contains('sub-edit')) return;
    endStepEdit(e.target, true);
  });

  /* ---------- add / edit modal ---------- */
  var modalBg = document.getElementById('modalBg');
  var mErr = document.getElementById('mErr');

  // it (when editing): only projects of the item's own kind, own or the same shared repo.
  function fillProjectSelect(sel, it) {
    var kind = it ? projRepo(it.project) : '';
    sel.innerHTML = (kind ? '' : '<option value="">(no project)</option>') + board.projects.filter(function (p) { return !it || projRepo(p) === kind; }).map(function (p) { return '<option>' + esc(p) + '</option>'; }).join('');
  }
  // The Stage field only shows with a project; it starts at that project's current stage.
  function setStageField(project, stage) {
    var sel = document.getElementById('mStage');
    document.getElementById('mStageFld').hidden = !staged(project);
    sel.value = staged(project) ? (stage || projStage(project)) : DEFAULT_STAGE;
    syncSelect(sel);
  }
  document.getElementById('mStage').innerHTML = STAGES.map(function (s) { return '<option value="' + s.k + '">' + s.name + '</option>'; }).join('');
  // In-house items have a Category instead of a Priority.
  function setCatField(project) {
    document.getElementById('mPrioFld').hidden = project === IN_HOUSE;
    document.getElementById('mCatFld').hidden = project !== IN_HOUSE;
  }
  // "Add for agents": SE and Admin, new items on a shared project only.
  function setAgField(project) {
    var on = unitsOn && (myRole === 'se' || myRole === 'admin') && !editingId && !!projRepo(project);
    document.getElementById('mAgFld').hidden = !on;
    if (!on) document.getElementById('mAg').checked = false;
  }
  // "Sprints item ID": Admins, editing an own item.
  function setSprintsField(it, project) {
    var on = myRole === 'admin' && !!it && !it._src;
    document.getElementById('mSprintsFld').hidden = !on;
    document.getElementById('mSprints').value = on ? it.sprintsId || '' : '';
  }
  document.getElementById('mProj').addEventListener('change', function () { setStageField(this.value, ''); setCatField(this.value); setAgField(this.value); setSprintsField(editingId && itemById(editingId), this.value); });
  function openAdd(prio) {
    editingId = null;
    document.getElementById('mTitle').textContent = 'New item';
    document.getElementById('mSave').textContent = 'Add to board';
    mErr.textContent = '';
    document.getElementById('mTitleIn').value = '';
    document.getElementById('mGroup').value = filters.group !== 'all' ? filters.group : '';
    document.getElementById('mNote').value = '';
    var sel = document.getElementById('mProj');
    fillProjectSelect(sel);
    if (filters.project !== 'all' && board.projects.indexOf(filters.project) >= 0) sel.value = filters.project;
    // In-house is listed first, but a new item is a client item unless you're on the In-house view.
    else sel.value = board.projects[1] || '';
    // On the In-house view the band's "+" passes a category, not a priority.
    var ihAdd = sel.value === IN_HOUSE;
    document.getElementById('mPrio').value = !ihAdd && prio || (filters.prio !== 'all' ? filters.prio : 'medium');
    document.getElementById('mCat').value = ihAdd && prio || 'admin';
    setStageField(sel.value, '');
    setCatField(sel.value);
    document.getElementById('mAg').checked = false;
    setAgField(sel.value);
    setSprintsField(null, sel.value);
    syncSelects();
    modalBg.classList.add('open');
    setTimeout(function () { document.getElementById('mTitleIn').focus(); }, 30);
  }
  function openEdit(id) {
    var it = itemById(id); if (!it) return;
    editingId = id;
    document.getElementById('mTitle').textContent = 'Edit item';
    document.getElementById('mSave').textContent = 'Save changes';
    mErr.textContent = '';
    document.getElementById('mTitleIn').value = it.title || '';
    fillProjectSelect(document.getElementById('mProj'), it);
    document.getElementById('mProj').value = it.project || '';
    document.getElementById('mPrio').value = it.prio || 'medium';
    document.getElementById('mCat').value = catOf(it);
    document.getElementById('mGroup').value = it.group || '';
    document.getElementById('mNote').value = it.note || '';
    setStageField(it.project, itemStage(it));
    setCatField(it.project || '');
    setAgField(it.project);
    setSprintsField(it, it.project);
    syncSelects();
    modalBg.classList.add('open');
    setTimeout(function () { document.getElementById('mTitleIn').focus(); }, 30);
  }
  function closeModal() { modalBg.classList.remove('open'); editingId = null; }

  document.getElementById('addBtn').addEventListener('click', function () { openAdd(); });
  document.getElementById('mCancel').addEventListener('click', closeModal);
  modalBg.addEventListener('click', function (e) { if (e.target === modalBg) closeModal(); });

  document.getElementById('mSave').addEventListener('click', function () {
    var title = document.getElementById('mTitleIn').value.trim();
    if (!title) { mErr.textContent = 'Give the item a title.'; document.getElementById('mTitleIn').focus(); return; }
    var payload = {
      title: title,
      project: document.getElementById('mProj').value,
      prio: document.getElementById('mPrio').value,
      group: document.getElementById('mGroup').value.trim(),
      note: document.getElementById('mNote').value.trim(),
      stage: ''
    };
    if (payload.project === IN_HOUSE) payload.cat = document.getElementById('mCat').value;
    if (!document.getElementById('mSprintsFld').hidden) {
      payload.sprintsId = document.getElementById('mSprints').value.trim();
      if (payload.sprintsId && !/^\d{6,25}$/.test(payload.sprintsId)) { mErr.textContent = 'The Sprints ID must be 6 to 25 digits.'; document.getElementById('mSprints').focus(); return; }
    }
    var forAgents = !document.getElementById('mAgFld').hidden && document.getElementById('mAg').checked;
    if (forAgents) payload.forAgents = true;
    if (staged(payload.project)) {
      payload.stage = document.getElementById('mStage').value;
      // An item with no stage of its own that stays in its project's current stage stays stage-less.
      var cur0 = editingId && itemById(editingId);
      if (cur0 && !cur0.stage && payload.stage === projStage(payload.project)) payload.stage = '';
    }
    // if adding into a filtered-out priority/project/status, relax filters so it's visible
    if (!editingId) {
      if (filters.prio !== 'all' && filters.prio !== payload.prio) filters.prio = 'all';
      if (filters.project !== 'all' && filters.project !== payload.project) filters.project = 'all';
      if (payload.project === IN_HOUSE) { filters.project = IN_HOUSE; filters.prio = 'all'; } // In-house items only show on its view
      if (filters.view !== 'all' && filters.view !== 'active') filters.view = 'all';
      if (filters.group !== 'all' && !groupsOf(payload).some(function (g) { return sameText(g, filters.group); })) filters.group = 'all';
      if (filters.q && !matchesSearch(payload)) { filters.q = ''; boardSearch.value = ''; }
    }
    if (editingId) {
      patchItem(editingId, payload);
    } else {
      // The id is made here so the new item can be shown (and changed) before it's saved.
      payload.id = 'i-' + rid();
      Crew.react('blip', 'happy');
      change({ t: 'item.add', m: 'POST', u: '/api/items', b: payload, k: payload.id, label: payload.title });
      if (forAgents) toast('Added for agents. Find it under Agents or Both.', true);
    }
    closeModal();
  });

  /* ---------- quick add: paste a list, make many items ---------- */
  var qaBg = document.getElementById('qaBg');
  var qaText = document.getElementById('qaText');
  var qaPrev = document.getElementById('qaPrev');
  var MAX_STEPS = 50;
  var qaList = [];        // the preview: { title, note, prio, own (prio set by hand), steps: [text] }
  var qaDropped = 0;      // steps over the per-item limit
  var qaTimer = null;

  // Text -> [{ title, note, steps }]. Top-level lines are items; indented lines are
  // steps of the item above (or an item, if there is none yet).
  function parseQuickAdd(text) {
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var indented = /^[ \t]/.test(line);
      var rest = line.replace(/^[ \t]+/, '');
      // "> text" (indented or not) is description for the item above, like an email quote.
      if (/^>/.test(rest) && out.length) {
        var d = rest.replace(/^>\s?/, '').trim();
        var prev = out[out.length - 1];
        if (d) prev.desc.push(d);
        return;
      }
      var t = rest.replace(/^>\s?/, '')
        .replace(/^(?:[-*•–·]|\d+[.)]|\(\d+\)|[a-z][.)])(?:\s+|$)/i, '').trim();
      if (!t) return;
      var cut = t;
      if (t.length > 200) {
        cut = t.slice(0, 200);
        var sp = cut.lastIndexOf(' ');
        if (t.charAt(200) !== ' ' && sp > 0) cut = cut.slice(0, sp);
        cut = cut.trim();
      }
      if (indented && out.length) {
        var cur = out[out.length - 1];
        if (cur.steps.length < MAX_STEPS) cur.steps.push(cut); else cur.dropped = (cur.dropped || 0) + 1;
      } else {
        out.push({ title: cut, note: t.length > 200 ? t : '', desc: [], steps: [] });
      }
    });
    // A cut-off long title keeps its full text first, then any "> " lines.
    out.forEach(function (n) {
      n.note = [n.note].concat(n.desc).filter(Boolean).join('\n');
      delete n.desc;
    });
    return out;
  }

  function qaParse() {
    var batchPrio = document.getElementById('qaPrio').value;
    qaDropped = 0;
    qaTimer = null;
    qaList = parseQuickAdd(qaText.value).map(function (n) {
      qaDropped += n.dropped || 0;
      return { title: n.title, note: n.note, prio: batchPrio, cat: document.getElementById('qaCat').value, own: false, steps: n.steps };
    });
    qaRender();
  }
  // For In-house items the per-item and batch selects are Category instead of Priority.
  function qaIH() { return document.getElementById('qaProj').value === IN_HOUSE; }
  function qaSetIH() {
    document.getElementById('qaPrioFld').hidden = qaIH();
    document.getElementById('qaCatFld').hidden = !qaIH();
  }
  function qaValid() { return qaList.filter(function (n) { return n.title.trim(); }); }
  // The batch's shared description first, then the item's own.
  function qaNoteFor(n, shared) { return [shared, (n.note || '').trim()].filter(Boolean).join('\n\n'); }
  function qaRender() {
    var h = '';
    qaList.forEach(function (n, i) {
      h += '<div class="qa-item" data-i="' + i + '"><div class="qa-row">' +
        '<input class="qa-title" aria-label="Item title" maxlength="200" value="' + esc(n.title) + '">' +
        '<select class="qa-prio" data-btn="sel-qa" aria-label="Item ' + (qaIH() ? 'category' : 'priority') + '">' +
        (qaIH() ? CATS : PRIOS).map(function (p) {
          return '<option value="' + p.k + '"' + (p.k === (qaIH() ? n.cat : n.prio) ? ' selected' : '') + '>' + p.name + '</option>';
        }).join('') + '</select>' +
        '<button type="button" class="qa-rm" data-rm="item" aria-label="Remove ' + esc(n.title) + '">&times;</button></div>';
      if (n.note || n.noteOpen) {
        h += '<div class="qa-row qa-desc"><textarea class="qa-note" rows="2" maxlength="800" aria-label="Description for ' + esc(n.title) +
          '" placeholder="Description">' + esc(n.note) + '</textarea></div>';
      } else {
        h += '<button type="button" class="qa-addnote" data-note="' + i + '">+ Add description</button>';
      }
      n.steps.forEach(function (st, j) {
        h += '<div class="qa-row qa-step" data-j="' + j + '">' +
          '<input class="qa-stext" aria-label="Step text" maxlength="200" value="' + esc(st) + '">' +
          '<button type="button" class="qa-rm" data-rm="step" aria-label="Remove step ' + esc(st) + '">&times;</button></div>';
      });
      h += '</div>';
    });
    qaPrev.innerHTML = h;
    qaPrev.querySelectorAll('select.qa-prio').forEach(enhanceSelect);
    qaPrev.hidden = !qaList.length;
    qaUpdate();
  }
  function qaUpdate() {
    var v = qaValid(), steps = 0;
    v.forEach(function (n) { steps += n.steps.filter(function (s) { return s.trim(); }).length; });
    document.getElementById('qaCount').textContent = v.length
      ? v.length + (v.length === 1 ? ' item' : ' items') + (steps ? ' · ' + steps + (steps === 1 ? ' step' : ' steps') : '') : '';
    var over = v.length > 100;
    var shared = document.getElementById('qaNote').value.trim();
    var long = v.some(function (n) { return qaNoteFor(n, shared).length > 800; });
    document.getElementById('qaErr').textContent = over ? 'Up to 100 items at a time.'
      : long ? 'Some descriptions are over 800 characters and will be cut short.'
      : qaDropped ? qaDropped + ' extra ' + (qaDropped === 1 ? 'step was' : 'steps were') + ' left out (50 steps per item at most).' : '';
    var add = document.getElementById('qaAdd');
    add.textContent = v.length ? 'Add ' + v.length + (v.length === 1 ? ' item' : ' items') : 'Add items';
    add.disabled = !v.length || over;
  }
  qaText.addEventListener('input', function () { clearTimeout(qaTimer); qaTimer = setTimeout(qaParse, 150); });
  document.getElementById('qaNote').addEventListener('input', qaUpdate);
  qaPrev.addEventListener('input', function (e) {
    var row = e.target.closest('.qa-item'); if (!row) return;
    var n = qaList[+row.dataset.i], t = e.target;
    if (t.classList.contains('qa-title')) {
      n.title = t.value;
      row.querySelector('[data-rm="item"]').setAttribute('aria-label', 'Remove ' + t.value);
    } else if (t.classList.contains('qa-stext')) {
      n.steps[+t.closest('.qa-step').dataset.j] = t.value;
    } else if (t.classList.contains('qa-note')) {
      n.note = t.value;
    }
    qaUpdate();
  });
  qaPrev.addEventListener('change', function (e) {
    if (!e.target.classList.contains('qa-prio')) return;
    var n = qaList[+e.target.closest('.qa-item').dataset.i];
    n[qaIH() ? 'cat' : 'prio'] = e.target.value; n.own = true;
  });
  qaPrev.addEventListener('click', function (e) {
    var addNote = e.target.closest('[data-note]');
    if (addNote) {
      var k = +addNote.dataset.note;
      qaList[k].noteOpen = true;
      qaRender();
      var box = qaPrev.querySelector('.qa-item[data-i="' + k + '"] .qa-note'); if (box) box.focus();
      return;
    }
    var btn = e.target.closest('[data-rm]'); if (!btn) return;
    var i = +btn.closest('.qa-item').dataset.i;
    if (btn.dataset.rm === 'item') qaList.splice(i, 1);
    else qaList[i].steps.splice(+btn.closest('.qa-step').dataset.j, 1);
    qaRender();
    (qaPrev.querySelector('input') || qaText).focus();
  });
  document.getElementById('qaPrio').addEventListener('change', function () {
    var p = this.value;
    qaList.forEach(function (n) { if (!n.own) n.prio = p; });
    qaRender();
  });
  document.getElementById('qaCat').addEventListener('change', function () {
    var c = this.value;
    qaList.forEach(function (n) { if (!n.own) n.cat = c; });
    qaRender();
  });
  // "Add for agents": SE and Admin, shared projects only (same rule as the Add item window).
  function qaSetAg() {
    var on = unitsOn && (myRole === 'se' || myRole === 'admin') && !!projRepo(document.getElementById('qaProj').value);
    document.getElementById('qaAgFld').hidden = !on;
    if (!on) document.getElementById('qaAg').checked = false;
  }
  document.getElementById('qaProj').addEventListener('change', function () { qaSetIH(); qaSetAg(); qaRender(); });

  function openQuickAdd() {
    var sel = document.getElementById('qaProj');
    sel.innerHTML = '<option value="">(no project)</option>' + board.projects.map(function (p) { return '<option>' + esc(p) + '</option>'; }).join('');
    sel.value = filters.project !== 'all' && board.projects.indexOf(filters.project) >= 0 ? filters.project : '';
    document.getElementById('qaPrio').value = filters.prio !== 'all' ? filters.prio : 'medium';
    document.getElementById('qaCat').value = 'admin';
    qaSetIH();
    qaSetAg();
    document.getElementById('qaGroup').value = filters.group !== 'all' ? filters.group : '';
    document.getElementById('qaNote').value = '';
    qaText.value = '';
    syncSelects();
    qaParse();
    qaBg.classList.add('open');
    setTimeout(function () { qaText.focus(); }, 30);
  }
  function qaShut() {
    clearTimeout(qaTimer);
    qaBg.classList.remove('open');
    document.getElementById('qaBtn').focus({ preventScroll: true });
  }
  // Asks first when there's a list that would be lost.
  function qaClose() {
    if (!qaText.value.trim() && !document.getElementById('qaNote').value.trim()) return qaShut();
    confirmDialog({ title: 'Discard this list?', message: 'The items you pasted won’t be added.', ok: 'Discard' }).then(function (ok) {
      if (ok) qaShut();
    });
  }
  function qaSubmit() {
    if (qaTimer) { clearTimeout(qaTimer); qaParse(); } // the list changed a moment ago
    var v = qaValid();
    if (!v.length || v.length > 100) return;
    var project = document.getElementById('qaProj').value, group = document.getElementById('qaGroup').value.trim();
    var shared = document.getElementById('qaNote').value.trim();
    var items = v.map(function (n) {
      var it = { id: 'i-' + rid(), title: n.title.trim(), project: project, prio: n.prio, group: group, status: 'open' };
      if (project === IN_HOUSE) it.cat = n.cat;
      var note = qaNoteFor(n, shared).slice(0, 800);
      if (note) it.note = note;
      var steps = n.steps.map(function (s) { return s.trim(); }).filter(Boolean);
      if (steps.length) it.subtasks = steps.map(function (s) { return { id: 's-' + rid(), text: s }; });
      return it;
    });
    // relax filters so every new item is visible (as the single Add does)
    function hides(f) { return items.some(function (it) { return !f(it); }); }
    if (filters.prio !== 'all' && hides(function (it) { return it.prio === filters.prio; })) filters.prio = 'all';
    if (filters.project !== 'all' && filters.project !== project) filters.project = 'all';
    if (project === IN_HOUSE) { filters.project = IN_HOUSE; filters.prio = 'all'; } // In-house items only show on its view
    if (filters.view !== 'all' && filters.view !== 'active') filters.view = 'all';
    if (filters.group !== 'all' && hides(function (it) { return groupsOf(it).some(function (g) { return sameText(g, filters.group); }); })) filters.group = 'all';
    if (filters.q && hides(matchesSearch)) { filters.q = ''; boardSearch.value = ''; }
    qaShut();
    Crew.react('blip', 'happy');
    var forAgents = !document.getElementById('qaAgFld').hidden && document.getElementById('qaAg').checked;
    var body = { items: items };
    if (forAgents) body.forAgents = true;
    change({ t: 'item.batch', m: 'POST', u: '/api/items/batch', b: body, k: items[0].id, label: items.length + ' items' });
    toast(items.length + (items.length === 1 ? ' item added' : ' items added') + (forAgents ? ' for agents. Find them under Agents or Both.' : ''), true);
  }
  document.getElementById('qaBtn').addEventListener('click', openQuickAdd);
  document.getElementById('qaCancel').addEventListener('click', qaClose);
  qaBg.addEventListener('click', function (e) { if (e.target === qaBg) qaClose(); });
  document.getElementById('qaAdd').addEventListener('click', qaSubmit);
  qaText.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); qaSubmit(); }
  });

  /* ---------- new project and project settings ----------
   * "+" in the sidebar adds a project; the Settings button on a project page holds colour, sharing, close and remove. */
  var npBg = document.getElementById('npBg'), npName = document.getElementById('npName'), npErr = document.getElementById('npErr');
  var npGo = document.getElementById('npGo'), npShare = document.getElementById('npShare'), npUnitFld = document.getElementById('npUnitFld'), npCancel = document.getElementById('npCancel');
  var npWorking = false, newProjColor = '';
  var psBg = document.getElementById('psBg'), psBody = document.getElementById('psBody'), psName = '';

  // Without units there are no roles; with them only SEs and Admins share projects and run shared ones.
  function canShare() { return !unitsOn || myRole === 'se' || myRole === 'admin'; }

  // Palette popover shared by the settings dialog and the "New project" dialog.
  function openColorPicker(anchor, current, label, onPick) {
    if (popAnchor === anchor) return closePop(true);
    var html = '<p class="pop-label">' + esc(label) + '</p><div class="swatch-grid">' + PROJ_COLORS.map(function (c) {
      return '<button class="swatch" role="menuitemradio" data-color="' + c.k + '" aria-checked="' + (c.k === current) + '" ' +
        'aria-label="' + c.name + '" title="' + c.name + '"><span class="sw" style="--c:' + pcDot(c.k) + '"></span></button>';
    }).join('') + '</div>';
    openPop(anchor, html, function (d) { onPick(d.color || ''); });
  }

  // Change an existing project's colour: show it straight away, then save.
  function setProjectColor(name, k) {
    if (projColor(name) === k) return;
    change({ t: 'proj.color', m: 'PATCH', u: '/api/projects/' + encodeURIComponent(name), b: { color: k }, k: name, label: name });
  }

  // ----- new project -----
  var npColorBtn = document.getElementById('npColor');
  function syncNewColorBtn() {
    npColorBtn.querySelector('.sw').style.setProperty('--c', pcDot(newProjColor));
    npColorBtn.setAttribute('aria-label', 'Colour for the new project: ' + colorName(newProjColor));
    npColorBtn.title = 'Colour: ' + colorName(newProjColor);
  }
  npColorBtn.addEventListener('click', function () {
    openColorPicker(npColorBtn, newProjColor, 'Colour for new project', function (k) { newProjColor = k; syncNewColorBtn(); });
  });
  function unitOthers() { return myUnit ? myUnit.members.filter(function (m) { return m.toLowerCase() !== myLogin; }) : []; }
  function ticksHTML(others, empty) {
    return '<label>Share with</label>' + (others.length ? '' : '<p class="psub">' + (empty || 'No one else is in ' + esc(myUnit.name) + ' yet.') + ' You can still add someone outside your unit.</p>') +
      others.map(tickHTML).join('') +
      '<div class="shu-add"><input class="shu-in" placeholder="Or a GitHub username" aria-label="GitHub username of someone outside your unit" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false">' +
      '<button type="button" class="btn sm shu-btn">Add</button></div><p class="merr shu-err" role="alert"></p>';
  }
  function tickHTML(m) { return '<label class="shu"><input type="checkbox" data-l="' + esc(m) + '" checked> @' + esc(m) + '</label>'; }
  // Append an outside GitHub login as another ticked box.
  function addOutside(fld) {
    var inp = fld.querySelector('.shu-in'), err = fld.querySelector('.shu-err'), l = inp.value.trim().replace(/^@/, '');
    if (!l) return;
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(l)) { err.textContent = 'That doesn’t look like a GitHub username.'; return; }
    if (l.toLowerCase() === myLogin) { err.textContent = 'That’s you.'; return; }
    if ([].some.call(fld.querySelectorAll('input[data-l]'), function (i) { return i.dataset.l.toLowerCase() === l.toLowerCase(); })) { err.textContent = '@' + l + ' is already in the list.'; return; }
    err.textContent = ''; inp.value = '';
    fld.querySelector('.shu-add').insertAdjacentHTML('beforebegin', tickHTML(l));
    fld.dispatchEvent(new Event('change'));
  }
  function outsideEvents(fld) {
    fld.addEventListener('click', function (e) { if (e.target.closest('.shu-btn')) addOutside(fld); });
    fld.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.classList.contains('shu-in')) { e.preventDefault(); e.stopPropagation(); addOutside(fld); } });
  }
  function ticked(fld) { return [].map.call(fld.querySelectorAll('input:checked'), function (i) { return i.dataset.l; }); }
  function syncNp() { npGo.disabled = npWorking || (npShare.checked && !ticked(npUnitFld).length); }
  function setNpBusy(on) {
    npWorking = on;
    npName.disabled = npShare.disabled = npCancel.disabled = on;
    [].forEach.call(npUnitFld.querySelectorAll('input'), function (i) { i.disabled = on; });
    document.getElementById('npBusy').hidden = !on;
    syncNp();
  }
  function openNewProject() {
    var can = unitsOn && canShare() && !!myUnit;
    npErr.textContent = ''; npName.value = ''; newProjColor = ''; syncNewColorBtn();
    npShare.checked = false; npUnitFld.hidden = true;
    npUnitFld.innerHTML = can ? ticksHTML(unitOthers()) : '';
    document.getElementById('npShareRow').hidden = !can;
    setNpBusy(false);
    npBg.classList.add('open'); closeMenu();
    setTimeout(function () { npName.focus(); }, 30);
  }
  function closeNewProject() { if (!npWorking) npBg.classList.remove('open'); }
  function submitNewProject() {
    if (npWorking || npGo.disabled) return;
    var name = npName.value.trim(), color = newProjColor;
    if (!name) { npErr.textContent = 'Type a project name.'; npName.focus(); return; }
    if (name.length > 80) { npErr.textContent = 'Keep the name under 80 characters.'; return; }
    if (board.projects.some(function (p) { return p.toLowerCase() === name.toLowerCase(); })) {
      npErr.textContent = 'That project already exists.'; return;
    }
    if (!npShare.checked) {
      closeNewProject();
      change({ t: 'proj.add', m: 'POST', u: '/api/projects', b: { name: name, color: color }, k: name, label: name });
      return;
    }
    var invite = ticked(npUnitFld);
    npErr.textContent = ''; setNpBusy(true);
    api('POST', '/api/shared', { project: name, invite: invite }).then(function (r) {
      setNpBusy(false); closeNewProject();
      toast('Shared ' + r.shared.name + ' with ' + invite.map(function (l) { return '@' + l; }).join(', ') + '. They’ll see an invitation in Flightdeck.');
      return reloadSharing().then(function () { if (color) setProjectColor(r.shared.name, color); });
    }, function (e) { setNpBusy(false); npErr.textContent = sharingErr(e); npName.focus(); });
  }
  document.getElementById('newProj').addEventListener('click', function (e) { e.stopPropagation(); openNewProject(); });
  npGo.addEventListener('click', submitNewProject);
  npCancel.addEventListener('click', closeNewProject);
  npBg.addEventListener('click', function (e) { if (e.target === npBg) closeNewProject(); });
  npShare.addEventListener('change', function () { npUnitFld.hidden = !npShare.checked; syncNp(); });
  npUnitFld.addEventListener('change', syncNp);
  outsideEvents(npUnitFld);
  npBg.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.type !== 'checkbox' && e.target.tagName !== 'BUTTON') { e.preventDefault(); submitNewProject(); } });

  // ----- project settings -----
  function renderSettings() {
    var name = psName, s = sharedOf(name);
    if (board.projects.indexOf(name) < 0 && !s) return closeSettings(); // closed, removed or left
    var k = projColor(name), h = '';
    document.getElementById('psTitle').textContent = 'Project settings: ' + name;
    var sid = (board.projectSprints || {})[name] || '';
    var sprintsRow = myRole === 'admin' && !s && name !== IN_HOUSE ? '<div class="ps-name" style="margin-top:8px"><div class="fld"><input id="psSprintsIn" placeholder="Zoho Sprints Project ID" aria-label="Zoho Sprints Project ID" inputmode="numeric" maxlength="25" autocomplete="off" value="' + esc(sid) + '"' + (sid ? ' disabled' : '') + '></div>' +
      (sid ? '<button type="button" class="te-ed" id="psSprintsEdit" aria-label="Edit Zoho Sprints Project ID" title="Edit">' + ICON.pencil + '</button>' : '') + '</div><p class="merr" id="psSprintsErr" role="alert"></p>' : '';
    var nameCard = name !== IN_HOUSE && (!s || canShare()) ? '<div class="acct-unit"><h3>Name</h3><div class="ps-name"><div class="fld"><label class="sr-only" for="psNameIn">Project name</label><input id="psNameIn" maxlength="80" value="' + esc(name) + '"></div>' +
      '<button class="btn sm" id="psNameSave">Rename</button></div>' + sprintsRow + '<p class="psub" id="psNameOff" hidden>Renaming needs a connection. Try again once you’re back online.</p><p class="merr" id="psNameErr" role="alert"></p></div>' : '';
    h += '<div class="ps-pair">' + nameCard + '<div class="acct-unit"><h3>Colour</h3><div class="ps-row"><button class="swatch-btn" data-color-for="' + esc(name) + '" aria-haspopup="menu" aria-expanded="false" ' +
      'aria-label="Colour for ' + esc(name) + ': ' + colorName(k) + '" title="Colour: ' + colorName(k) + '"><span class="sw" style="--c:' + pcDot(k) + '"></span></button></div></div></div>';
    var shareBtn = '<div class="acct-btns"><button class="btn sm" id="psShare">' + 'Share…' + '</button></div>';
    h += '<div class="acct-unit"><h3>Sharing</h3>';
    if (!s) {
      h += canShare() ? '<p class="psub">Only you can see this project.</p>' + shareBtn
        : '<p class="psub">Only you can see this project. SEs share projects.</p>';
    } else if (sharedMine(s)) {
      var o = sharedOthers(s);
      h += o && o.length ? '<p class="psub">Shared with ' + esc(o.map(function (x) { return '@' + x; }).join(', ')) + '.</p>' +
          '<div class="acct-btns">' + (canShare() ? '<button class="btn sm" id="psShare">Add people…</button>' : '') + '<button class="btn sm danger" id="psLeave">Stop sharing</button></div>'
        : o ? '<p class="psub">Not shared with anyone right now.</p>' + (canShare() ? shareBtn : '') : '<p class="psub">Shared.</p>';
    } else {
      h += '<p class="psub">Shared by @' + esc(s.repo.split('/')[0]) + '.</p><div class="acct-btns"><button class="btn sm danger" id="psLeave">Leave</button></div>';
    }
    h += '</div>';
    if (unitsOn && canShare() && name !== IN_HOUSE) {
      var pp = pastOf(name);
      h += '<div class="acct-unit"><h3>Hours before Flightdeck</h3><p class="psub">Time spent on this project before you started using Flightdeck. Counts in the race when the project closes.</p>' +
        '<div class="fld"><label for="psPastH">Hours</label><input id="psPastH" type="number" min="0" max="100000" step="any" inputmode="decimal" value="' + (pp ? Math.round(pp.mins / 60 * 100) / 100 : '') + '"></div>' +
        '<div class="fld"><label for="psPastNote">Note <span class="opt">(optional)</span></label><input id="psPastNote" maxlength="200" value="' + esc(pp ? pp.note : '') + '"></div>' +
        '<div class="acct-btns" style="margin-top:0"><button class="btn sm" id="psPastSave">Save</button></div><p class="merr" id="psPastErr" role="alert"></p></div>';
    }
    var end = '';
    if (!s || canShare()) end += '<button class="btn sm" id="psClose" title="Move this project and its items to the Archive">Close project</button>';
    if (!s) end += '<button class="btn sm danger" id="psRemove">Remove project</button>';
    if (end) h += '<div class="acct-unit"><h3>Finish</h3><div class="acct-btns" style="margin-top:0">' + end + '</div></div>';
    psBody.innerHTML = h;
    nameOnline();
  }
  // Rename can't be queued, so lock it while offline or retrying.
  function nameOnline() {
    var inp = document.getElementById('psNameIn');
    if (!inp) return;
    var off = syncState === 'pending' || syncState === 'offline' || navigator.onLine === false;
    inp.disabled = document.getElementById('psNameSave').disabled = off;
    document.getElementById('psNameOff').hidden = !off;
  }
  // Rename: a direct request (needs the connection), then the open view follows the project to its new name.
  function saveName() {
    var inp = document.getElementById('psNameIn'), err = document.getElementById('psNameErr'), old = psName, s = sharedOf(old), v = inp.value.trim();
    if (!v) { err.textContent = 'Type a project name.'; inp.focus(); return; }
    if (v === old) { err.textContent = ''; return; }
    if (board.projects.some(function (p) { return p !== old && p.toLowerCase() === v.toLowerCase(); })) { err.textContent = 'That project already exists.'; inp.focus(); return; }
    err.textContent = '';
    api('PATCH', (s ? '/api/s/' + s.repo : '/api') + '/projects/' + encodeURIComponent(old), { name: v }).then(function () {
      return s ? pullShared('board', function () {}) : null; // so the shared copy already has the new name when the view moves
    }).then(function () {
      if (filters.project === old) filters.project = v;
      psName = v;
      // A shared project's rename happens in its repo: my own order still says the old name, so it keeps its place here.
      if (s && (board.projectOrder || []).indexOf(old) >= 0) change({ t: 'order.set', m: 'PUT', u: '/api/project-order', b: { order: board.projectOrder.map(function (p) { return p === old ? v : p; }) }, label: 'Project order' });
      toast('Renamed to ' + v + '.', true);
      loadSnippets(); // their "Used for" links were renamed too
      return reloadSharing();
    }, function (e) { err.textContent = sharingErr(e); });
  }
  // Hours before Flightdeck, from the board that holds the project (mine, or the shared repo's).
  function pastOf(name) {
    var s = sharedOf(name), b = s ? (shared[s.repo] || {}).board : ownBoard;
    return (b && b.projectPast && b.projectPast[name]) || null;
  }
  function savePast() {
    var inp = document.getElementById('psPastH'), err = document.getElementById('psPastErr'), s = sharedOf(psName);
    var v = inp.value.trim() === '' ? 0 : Number(inp.value);
    if (!(v >= 0 && v <= 100000)) { err.textContent = 'Hours must be a number from 0 to 100000.'; inp.focus(); return; }
    err.textContent = '';
    api('POST', (s ? '/api/s/' + s.repo : '/api') + '/projects/' + encodeURIComponent(psName) + '/past', { hours: v, note: document.getElementById('psPastNote').value }).then(function () {
      toast(v ? 'Saved ' + v + ' hours before Flightdeck.' : 'Removed the hours before Flightdeck.', true);
      return reloadSharing();
    }, function (e) { err.textContent = sharingErr(e); });
  }
  // Enter or leaving the field saves; Escape puts the saved ID back.
  function saveSprints() {
    var inp = document.getElementById('psSprintsIn'), err = document.getElementById('psSprintsErr'), v = inp.value.trim();
    var saved = (board.projectSprints || {})[psName] || '';
    if (inp.disabled) return;
    var pe = document.getElementById('psSprintsEdit');
    if (v === saved) { if (pe) { inp.disabled = true; pe.hidden = false; } return; } // unchanged: lock it again
    if (v && !/^\d{6,25}$/.test(v)) { err.textContent = 'The Sprints ID must be 6 to 25 digits.'; inp.focus(); return; }
    err.textContent = '';
    api('POST', '/api/projects/' + encodeURIComponent(psName) + '/sprints', { sprints: v }).then(function () {
      toast(v ? 'Saved the Sprints project ID.' : 'Removed the Sprints project ID.', true);
      return reloadSharing();
    }, function (e) { err.textContent = sharingErr(e); });
  }
  function openSettings(name) { psName = name; renderSettings(); psBg.classList.add('open'); closeMenu(); }
  function closeSettings() { psBg.classList.remove('open'); }
  document.getElementById('psDone').addEventListener('click', closeSettings);
  psBg.addEventListener('click', function (e) {
    if (e.target === psBg) return closeSettings();
    var b = e.target.closest('[data-color-for]');
    if (b) { var n = b.dataset.colorFor; return openColorPicker(b, projColor(n), 'Colour for ' + n, function (k) { setProjectColor(n, k); }); }
    b = e.target.closest('button'); if (!b) return;
    if (b.id === 'psShare') openShare(psName);
    else if (b.id === 'psLeave') leaveShared(sharedOf(psName));
    else if (b.id === 'psClose') closeProject(psName);
    else if (b.id === 'psRemove') removeProject(psName);
    else if (b.id === 'psPastSave') savePast();
    else if (b.id === 'psSprintsEdit') { var si = document.getElementById('psSprintsIn'); si.disabled = false; si.focus(); b.hidden = true; }
    else if (b.id === 'psNameSave') saveName();
  });
  psBody.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'psNameIn') { e.preventDefault(); saveName(); }
    else if (e.key === 'Enter' && e.target.id === 'psSprintsIn') { e.preventDefault(); saveSprints(); }
    else if (e.key === 'Escape' && e.target.id === 'psSprintsIn') { e.stopPropagation(); e.target.value = (board.projectSprints || {})[psName] || ''; renderSettings(); }
  });
  psBody.addEventListener('focusout', function (e) { if (e.target.id === 'psSprintsIn') saveSprints(); });

  function removeProject(name) {
    var n = board.items.filter(function (i) { return i.project === name; }).length;
    var msg = n > 0
      ? '“' + name + '” will be removed from your project list. The ' + n + ' item' + (n === 1 ? '' : 's') + ' tagged with it will stay on the board, still labelled “' + name + '”.'
      : '“' + name + '” will be removed from your project list.';
    confirmDialog({ title: 'Remove this project?', message: msg, ok: 'Remove' }).then(function (ok) {
      if (!ok) return;
      closeSettings();
      if (filters.project === name) filters.project = 'all';
      change({ t: 'proj.del', m: 'DELETE', u: '/api/projects/' + encodeURIComponent(name), k: name, label: name });
    });
  }
  function closeProject(name) {
    var items = board.items.filter(function (i) { return i.project === name; });
    var n = items.length, m = items.filter(notDone).length;
    var tail = 'The project leaves the board and is kept in the Archive, where you can reopen it.';
    var msg = tail;
    if (n) {
      msg = (n === 1 ? 'The item moves' : 'All ' + n + ' items move') + ' to the Archive' +
        (m ? ' (' + (n === 1 ? 'it isn’t' : m === 1 ? '1 isn’t' : m + ' aren’t') + ' done yet)' : '') + '. ' + tail;
    }
    confirmDialog({ title: 'Close ' + name + '?', message: msg, ok: 'Close project', plain: true }).then(function (ok) {
      if (!ok) return;
      closeSettings();
      if (filters.project === name) filters.project = 'all';
      withTimerStopped(items.map(function (i) { return i.id; }), function () {
        var now = new Date().toISOString();
        change({ t: 'proj.close', m: 'POST', u: '/api/projects/' + encodeURIComponent(name) + '/close', k: name, label: name,
          snap: { items: items.map(function (i) { var c = clone(i); c.archivedAt = now; return c; }), colors: oneColor(name, board.projectColors), stages: oneStage(name, projStage(name)) } });
      });
    });
  }

  /* ---------- project documents ----------
   * The SOW and anything else the team needs: uploaded files (up to 25 MB) and links. They live on the board the
   * project lives on (projectDocs), so shared projects show them to everyone. These are direct requests, not queued
   * changes: an upload needs the connection, and the others say so when offline. */
  var docBg = document.getElementById('docBg'), docBody = document.getElementById('docBody');
  var docViewBg = document.getElementById('docViewBg'), docViewer = null;
  var docName = '', docMode = 'list', docMsg = null, docUp = null; // docMode: 'list' | 'file' | 'link'
  var DOC_MAX = 25 * 1024 * 1024, DOC_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DOC_INLINE = ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp'];
  function docsOf(name) {
    var s = sharedOf(name), b = s ? (shared[s.repo] || {}).board : ownBoard;
    return (b && b.projectDocs && b.projectDocs[name]) || [];
  }
  function docsBtn(name) {
    return '<button type="button" class="btn sm stage-snips" data-docs="1" aria-haspopup="dialog" title="Documents for ' + esc(name) + '">' +
      ICON.clip + 'Documents <span class="c">' + docsOf(name).length + '</span></button>';
  }
  function docBase(name) { return (sharedOf(name) ? '/api/s/' + sharedOf(name).repo : '/api') + '/projects/' + encodeURIComponent(name); }
  function docFileUrl(name, id, dl) { return docBase(name) + '/docs/' + id + '/file' + (dl ? '?download=1' : ''); }
  function docSize(n) { return n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (Math.round(n / 104857.6) / 10) + ' MB'; }
  function docWhen(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.getDate() + ' ' + DOC_MONTHS[d.getMonth()]; }
  function docHost(url) { try { return new URL(url).host; } catch (_) { return url; } }
  function docKind(d) { // the badge on a file's row
    var m = { 'application/pdf': 'PDF', 'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/gif': 'GIF', 'image/webp': 'WEBP' }[d.type];
    var ext = /\.([A-Za-z0-9]{1,4})$/.exec(d.name);
    return m || (ext ? ext[1].toUpperCase() : '');
  }
  function docRow(name, d, canRm) {
    var lk = d.kind === 'link', badge = lk ? '<span class="dx-ft lk" aria-hidden="true">' + ICON.link + '</span>'
      : '<span class="dx-ft" aria-hidden="true">' + (docKind(d) || ICON.note) + '</span>';
    var btn = function (cls, label, icon, attrs) { return '<button type="button" class="btn sm icon ' + cls + '" aria-label="' + esc(label + ' ' + d.name) + '" title="' + esc(label + ' ' + d.name) + '" ' + attrs + '>' + icon + '</button>'; };
    var a = function (label, icon, href, extra) { return '<a class="btn sm icon" aria-label="' + esc(label) + '" title="' + esc(label) + '" href="' + esc(href) + '" ' + extra + '>' + icon + '</a>'; };
    var acts = '';
    if (lk) acts += a('Open ' + d.name + ' in a new tab', ICON.ext, d.url, 'target="_blank" rel="noopener noreferrer"');
    else {
      if (DOC_INLINE.indexOf(d.type) >= 0) acts += btn('', 'Preview', ICON.eye, 'data-doc-view="' + d.id + '"');
      acts += a('Download ' + d.name, ICON.getfile, docFileUrl(name, d.id, true), 'download');
    }
    if (canRm) acts += btn('danger', 'Remove', ICON.trash, 'data-doc-rm="' + d.id + '"');
    return '<li class="dx-row">' + badge + '<div class="dx-meta"><span class="dx-name" title="' + esc(d.name) + '">' + esc(d.name) + '</span><span class="dx-sub">' +
      (lk ? esc(docHost(d.url)) : docSize(d.size)) + ' · Added by @' + esc(d.by) + ' · ' + docWhen(d.at) + '</span></div><div class="dx-act">' + acts + '</div></li>';
  }
  function docModes() {
    return '<div class="seg-toggle" role="group" aria-label="How to add">' +
      '<button type="button" data-doc-mode="file" aria-pressed="' + (docMode === 'file') + '">' + ICON.upload + 'Upload a file</button>' +
      '<button type="button" data-doc-mode="link" aria-pressed="' + (docMode === 'link') + '">' + ICON.link + 'Add a link</button></div>';
  }
  function renderDocs() {
    var name = docName;
    if (board.projects.indexOf(name) < 0 && !sharedOf(name)) return closeDocs();
    var s = sharedOf(name), list = docsOf(name), canRm = !s || canShare();
    var h = '<p class="psub">The SOW and anything else the team needs.</p>';
    if (docMode === 'list') {
      h += list.length ? '<ul class="dx-list">' + list.map(function (d) { return docRow(name, d, canRm); }).join('') + '</ul>'
        : '<p class="dx-empty"><span class="dx-ft" aria-hidden="true">' + ICON.clip + '</span>No documents yet. Add the SOW so everyone on the project can find it.</p>';
      if (docMsg) h += '<p class="merr" role="alert">' + esc(docMsg.err) + '</p>';
      h += '<div class="dx-add"><button type="button" class="btn sm" data-doc-mode="file">' + ICON.upload + 'Upload a file</button>' +
        '<button type="button" class="btn sm" data-doc-mode="link">' + ICON.link + 'Add link</button></div>' +
        '<p class="dx-who">' + ICON.people + (s ? 'Everyone on this project can see these.' : 'Only you can see these.') + '</p>' +
        '<div class="macts"><span class="grow"></span><button type="button" class="btn" data-doc-done="1">Done</button></div>';
    } else if (docMode === 'file') {
      h += docModes();
      if (docUp) {
        h += '<div class="dx-upl"><div class="top"><span class="dx-ft" aria-hidden="true">' + (docKind({ name: docUp.name, type: docUp.type }) || ICON.note) + '</span><div class="dx-meta"><span class="dx-name">' + esc(docUp.name) +
          '</span><span class="dx-sub" id="docPct">Uploading… ' + docUp.pct + '% of ' + docSize(docUp.size) + '</span></div></div>' +
          '<div class="dx-prog" role="progressbar" aria-label="Uploading ' + esc(docUp.name) + '" aria-valuenow="' + docUp.pct + '" aria-valuemin="0" aria-valuemax="100"><i id="docBar" style="width:' + docUp.pct + '%"></i></div></div>';
      } else {
        if (docMsg && docMsg.big) {
          h += '<div class="dx-err" role="alert">' + ICON.warn + '<div>' + esc(docMsg.big) + '<br><button type="button" class="btn sm" data-doc-mode="link">' + ICON.link + 'Add as a link</button></div></div>';
        } else if (docMsg) h += '<div class="dx-err" role="alert">' + ICON.warn + '<div>' + esc(docMsg.err) + '</div></div>';
        h += '<div class="dx-drop">' + ICON.upload + '<span>Drop a PDF here or <button type="button" class="btn sm" data-doc-pick="1">choose a file</button></span>' +
          '<small>Any file type, up to 25 MB. PDFs and images can be previewed.</small></div>' +
          '<input type="file" id="docFile" hidden>' +
          '<p class="dx-hint">' + (s ? 'Others on the project get a change dot when you add something.' : 'Only you can see these.') + '</p>';
      }
      h += '<div class="macts"><span class="grow"></span><button type="button" class="btn" data-doc-back="1">Cancel</button></div>';
    } else {
      h += docModes();
      if (docMsg) h += '<div class="dx-err" role="alert">' + ICON.warn + '<div>' + esc(docMsg.err) + '</div></div>';
      h += '<div class="fld"><label for="docLinkName">Name</label><input id="docLinkName" maxlength="120" autocomplete="off" value="' + esc(docMsg && docMsg.name || '') + '"></div>' +
        '<div class="fld"><label for="docLinkUrl">URL</label><input id="docLinkUrl" type="url" inputmode="url" placeholder="https://" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(docMsg && docMsg.url || '') + '"></div>' +
        '<p class="dx-hint">Opens in a new tab. ' + (s ? 'Anyone on the project can use it.' : 'Only you can see it.') + '</p>' +
        '<div class="macts"><span class="grow"></span><button type="button" class="btn" data-doc-back="1">Cancel</button><button type="button" class="btn primary" data-doc-addlink="1">Add link</button></div>';
    }
    docBody.innerHTML = h;
  }
  function showDocs(mode, msg) { docMode = mode; docMsg = msg || null; renderDocs(); }
  function openDocs(name) {
    docName = name; docMode = 'list'; docMsg = null; docUp = null;
    renderDocs(); docBg.classList.add('open'); closeMenu();
    var done = docBody.querySelector('[data-doc-done]'); if (done) done.focus({ preventScroll: true });
  }
  function closeDocs() {
    if (docUp) { docUp.xhr.abort(); docUp = null; }
    closeDocView();
    docBg.classList.remove('open');
  }
  // Fetch what changed on the board that holds the project, then redraw the button and the dialog.
  function refreshDocs() {
    var s = sharedOf(docName);
    return (s ? pullShared('board', onSharedBoard) : loadBoard()).then(function () { if (docBg.classList.contains('open')) renderDocs(); });
  }
  function docFail(e, extra) {
    var o = { err: sharingErr(e) };
    if (e.code === 'too-big') o.big = o.err + ' Link to it instead?';
    return Object.assign(o, extra || {});
  }

  function startUpload(f) {
    if (docUp) return;
    if (f.size > DOC_MAX) return showDocs('file', { big: f.name + ' is ' + docSize(f.size) + '. The limit is 25 MB. Link to it instead?' });
    if (!f.size) return showDocs('file', { err: f.name + ' is empty.' });
    if (navigator.onLine === false) return showDocs('file', { err: OFFLINE_MSG });
    var xhr = new XMLHttpRequest(), name = docName;
    docUp = { name: f.name, type: f.type, size: f.size, pct: 0, xhr: xhr };
    docMsg = null; renderDocs();
    xhr.open('POST', docBase(name) + '/docs');
    xhr.setRequestHeader('X-Triage', '1');
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(f.name));
    xhr.setRequestHeader('X-File-Type', f.type || '');
    xhr.upload.onprogress = function (e) {
      if (!e.lengthComputable || !docUp || docUp.xhr !== xhr) return;
      docUp.pct = Math.min(99, Math.round(e.loaded / e.total * 100));
      var bar = document.getElementById('docBar'), t = document.getElementById('docPct');
      if (bar) { bar.style.width = docUp.pct + '%'; bar.parentNode.setAttribute('aria-valuenow', docUp.pct); }
      if (t) t.textContent = 'Uploading… ' + docUp.pct + '% of ' + docSize(docUp.size);
    };
    xhr.onload = function () {
      if (!docUp || docUp.xhr !== xhr) return;
      var data = {}; try { data = JSON.parse(xhr.responseText); } catch (_) { /* not JSON */ }
      docUp = null;
      if (xhr.status >= 200 && xhr.status < 300) {
        toast('Added ' + f.name + '.', true);
        showDocs('list');
        return refreshDocs();
      }
      if (data.code === 'auth' || data.code === 'setup') setTimeout(boot, 0);
      var e = new Error(data.error || 'The upload failed (' + xhr.status + ').'); e.code = data.code;
      showDocs('file', docFail(e));
    };
    xhr.onerror = xhr.ontimeout = function () {
      if (!docUp || docUp.xhr !== xhr) return;
      docUp = null; showDocs('file', { err: OFFLINE_MSG });
    };
    xhr.send(f);
  }

  function addDocLink() {
    var nm = document.getElementById('docLinkName').value.trim(), url = document.getElementById('docLinkUrl').value.trim();
    var keep = { name: nm, url: url };
    if (!nm) { showDocs('link', Object.assign({ err: 'Give the link a name.' }, keep)); return document.getElementById('docLinkName').focus(); }
    if (!/^https?:\/\/\S+$/i.test(url)) { showDocs('link', Object.assign({ err: 'Links must start with http:// or https://.' }, keep)); return document.getElementById('docLinkUrl').focus(); }
    var go = docBody.querySelector('[data-doc-addlink]'); if (go) go.disabled = true;
    api('POST', docBase(docName) + '/links', { name: nm, url: url }).then(function () {
      toast('Added ' + nm + '.', true);
      showDocs('list');
      return refreshDocs();
    }, function (e) { showDocs('link', docFail(e, keep)); });
  }

  function removeDoc(id) {
    var d = docsOf(docName).filter(function (x) { return x.id === id; })[0], name = docName;
    if (!d) return;
    confirmDialog({ title: 'Remove document?', message: 'Remove ' + d.name + ' from ' + name + '? Everyone on the project loses access to it.', ok: 'Remove' }).then(function (ok) {
      if (!ok) return;
      api('DELETE', docBase(name) + '/docs/' + id).then(function () {
        toast('Removed ' + d.name + '.', true);
        return refreshDocs();
      }, function (e) { showDocs('list', { err: sharingErr(e) }); });
    });
  }

  function openDocView(id) {
    var name = docName, d = docsOf(name).filter(function (x) { return x.id === id; })[0];
    if (!d) return;
    var url = docFileUrl(name, id);
    document.getElementById('dvTitle').textContent = d.name;
    document.getElementById('dvDown').href = docFileUrl(name, id, true);
    document.getElementById('dvOpen').href = url;
    document.getElementById('dvBody').innerHTML = d.type === 'application/pdf'
      ? '<iframe src="' + esc(url) + '" title="' + esc(d.name) + '"></iframe><p>Can’t see the preview? Use Open in new tab or Download.</p>'
      : '<img src="' + esc(url) + '" alt="' + esc(d.name) + '">';
    docViewBg.classList.add('open');
    document.getElementById('dvClose').focus({ preventScroll: true });
  }
  function closeDocView() {
    if (!docViewBg.classList.contains('open')) return false;
    docViewBg.classList.remove('open');
    document.getElementById('dvBody').innerHTML = ''; // stops the viewer
    return true;
  }
  document.getElementById('dvClose').addEventListener('click', closeDocView);
  docViewBg.addEventListener('click', function (e) { if (e.target === docViewBg) closeDocView(); });

  docBg.addEventListener('click', function (e) {
    if (e.target === docBg) return closeDocs();
    var b = e.target.closest('button'); if (!b) return;
    var d = b.dataset;
    if (d.docDone) closeDocs();
    else if (d.docBack) { if (docUp) { docUp.xhr.abort(); docUp = null; } showDocs('list'); }
    else if (d.docMode) {
      if (docUp) return;
      showDocs(d.docMode);
      var f = document.getElementById('docLinkName'); if (f) f.focus();
    }
    else if (d.docPick) document.getElementById('docFile').click();
    else if (d.docAddlink) addDocLink();
    else if (d.docView) openDocView(d.docView);
    else if (d.docRm) removeDoc(d.docRm);
  });
  docBg.addEventListener('change', function (e) {
    if (e.target.id !== 'docFile' || !e.target.files.length) return;
    var f = e.target.files[0]; e.target.value = '';
    startUpload(f);
  });
  docBg.addEventListener('dragover', function (e) {
    var z = e.target.closest('.dx-drop'); if (!z) return;
    e.preventDefault(); z.classList.add('over');
  });
  docBg.addEventListener('dragleave', function (e) { var z = e.target.closest('.dx-drop'); if (z) z.classList.remove('over'); });
  docBg.addEventListener('drop', function (e) {
    var z = e.target.closest('.dx-drop'); if (!z) return;
    e.preventDefault(); z.classList.remove('over');
    if (e.dataTransfer.files.length) startUpload(e.dataTransfer.files[0]);
  });
  docBg.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id && e.target.id.indexOf('docLink') === 0) { e.preventDefault(); addDocLink(); }
  });

  /* ---------- sharing: share dialog, leave / stop sharing, invitations ----------
   * These are direct requests (not queued changes): they need the network, so offline says so. */
  var OFFLINE_MSG = 'You’re offline — try again when you’re connected.';
  function sharingErr(e) { return e.code === 'network' ? OFFLINE_MSG : e.message; }
  // Pick up what the server changed: own board, shared boards, and the archive (leaving leaves archived copies).
  function reloadSharing() {
    return loadBoard().then(function () { if (archLoaded) return loadArchive(); }).then(function () {
      if (psBg.classList.contains('open')) renderSettings();
    });
  }

  var shareBg = document.getElementById('shareBg'), shUser = document.getElementById('shUser');
  var shErr = document.getElementById('shErr'), shBusy = document.getElementById('shBusy'), shGo = document.getElementById('shGo'), shCancel = document.getElementById('shCancel');
  var shareProj = '', shareWorking = false;
  var shUnitFld = document.getElementById('shUnitFld');
  function shTicked() { return ticked(shUnitFld); }
  function shSync() { shGo.disabled = shareWorking || (unitsOn && !shTicked().length); }
  function openShare(project) {
    shareProj = project;
    document.getElementById('shTitle').textContent = 'Share ' + project;
    shUser.value = ''; shErr.textContent = ''; shBusy.hidden = true;
    // With units on, I share with my unit's members (ticked) instead of typing a username.
    document.getElementById('shUserFld').hidden = unitsOn;
    shUnitFld.hidden = !unitsOn;
    if (unitsOn) {
      // Adding people to a project that's already shared: only list who isn't in it yet.
      var s = project && sharedOf(project), inIt = (s && sharedOthers(s)) || [];
      var others = unitOthers().filter(function (m) { return !inIt.some(function (x) { return x.toLowerCase() === m.toLowerCase(); }); });
      shUnitFld.innerHTML = !myUnit ? '<p class="psub">Join a unit to share projects.</p><button type="button" class="btn" id="shAcct">Open your account</button>'
        : ticksHTML(others, inIt.length ? 'Everyone in ' + esc(myUnit.name) + ' is already in it.' : '');
    }
    setShareBusy(false);
    shareBg.classList.add('open');
    (unitsOn ? shUnitFld.querySelector('input, button') || shCancel : shUser).focus();
  }
  function closeShare() { if (shareWorking) return; shareBg.classList.remove('open'); }
  function setShareBusy(on) {
    shareWorking = on;
    shUser.disabled = shCancel.disabled = on;
    [].forEach.call(shUnitFld.querySelectorAll('input'), function (i) { i.disabled = on; });
    shBusy.hidden = !on;
    shSync();
  }
  shUnitFld.addEventListener('change', shSync);
  outsideEvents(shUnitFld);
  shUnitFld.addEventListener('click', function (e) { if (e.target.id === 'shAcct') { closeShare(); openAccount(); } });
  function submitShare() {
    if (shareWorking || shGo.disabled) return;
    var project = shareProj, invite = unitsOn ? shTicked() : shUser.value.trim().replace(/^@/, '');
    if (!unitsOn && !invite) { shErr.textContent = 'Type their GitHub username.'; shUser.focus(); return; }
    shErr.textContent = ''; setShareBusy(true);
    api('POST', '/api/shared', { project: project, invite: invite }).then(function (r) {
      setShareBusy(false); closeShare();
      toast('Shared ' + r.shared.name + ' with ' + [].concat(invite).map(function (l) { return '@' + l; }).join(', ') + '. They’ll see an invitation in Flightdeck.'); // long: stays the default 3s
      reloadSharing();
    }, function (e) {
      setShareBusy(false); shErr.textContent = sharingErr(e);
      (unitsOn ? shGo : shUser).focus();
    });
  }
  shGo.addEventListener('click', submitShare);
  shCancel.addEventListener('click', closeShare);
  shareBg.addEventListener('click', function (e) { if (e.target === shareBg) closeShare(); });
  shareBg.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id !== 'shAcct') { e.preventDefault(); submitShare(); } });
  // Owner with someone else in it: Stop sharing. Not the owner: Leave.
  function leaveShared(s) {
    if (!s) return;
    var mine = sharedMine(s), name = s.name, others = (sharedOthers(s) || []).map(function (x) { return '@' + x; }).join(', ');
    confirmDialog({
      title: mine ? 'Stop sharing ' + name + '?' : 'Leave ' + name + '?', ok: mine ? 'Stop sharing' : 'Leave',
      message: mine ? 'Stop sharing ' + name + ' with ' + others + '? They lose access. You keep the project.'
        : 'Leave ' + name + '? You’ll lose access to it. Your time on it stays in your Timesheet. A timer running on it is stopped and logged first.'
    }).then(function (ok) {
      if (!ok) return;
      var titles = {}, d = shared[s.repo] || {};
      [d.board, d.archive].forEach(function (x) {
        ((x && x.items) || []).forEach(function (it) { titles[it.id] = { title: it.title, project: it.project }; });
      });
      api('POST', '/api/shared/leave', { repo: s.repo, titles: titles }).then(function (r) {
        toast((r.stopped ? 'Stopped sharing ' : 'Left ') + name + '.' + (r.note ? ' ' + r.note : ''), true);
        delete shared[s.repo];
        if (filters.project === name && !r.stopped) filters.project = 'all';
        reloadSharing();
      }, function (er) { toast(sharingErr(er)); });
    });
  }

  // Invitations: sidebar entry with a count, and a dialog to join or decline each.
  var invBg = document.getElementById('invBg'), invListEl = document.getElementById('invList'), navInv = document.getElementById('navInv');
  var invites = [], invCount = 0, invState = {}; // invState[id] = { busy, err, mode: 'manual' | 'name' | 'retry', url }
  function setInvites(list) { invites = list; invCount = list.length; showInvCount(); if (invBg.classList.contains('open')) renderInv(); }
  function showInvCount() {
    navInv.hidden = !invCount;
    document.getElementById('navInvCount').textContent = invCount || '';
  }
  function fetchInvites() {
    if (appEl.classList.contains('gated') || document.visibilityState !== 'visible') return;
    api('GET', '/api/shared/invites').then(setInvites, function () {});
  }
  document.addEventListener('visibilitychange', fetchInvites);

  function renderInv() {
    if (!invites.length) { invBg.classList.remove('open'); return; }
    invListEl.innerHTML = invites.map(function (v) {
      var st = invState[v.id] || {}, id = esc(String(v.id)), dis = st.busy ? ' disabled' : '';
      var note = st.mode === 'manual'
        ? '<p class="inv-note">GitHub wants you to accept this on github.com first. <a href="' + esc(st.url) + '" target="_blank" rel="noopener">Open GitHub</a></p>' : '';
      var go = st.mode === 'manual' ? 'I’ve accepted' : st.mode ? 'Try again' : 'Join';
      return '<li><div class="inv-top"><span class="pn">' + esc(v.project || v.repo) + ' — from @' + esc(v.from) + '</span>' +
        '<span class="inv-btns"><button class="btn primary" data-a="join" data-id="' + id + '"' + dis + '>' + go + '</button>' +
        (st.mode === 'name' ? '' : '<button class="btn" data-a="decline" data-id="' + id + '"' + dis + '>Decline</button>') + '</span></div>' +
        note + (st.err ? '<p class="merr" role="alert">' + esc(st.err) + '</p>' : '') + '</li>';
    }).join('');
  }
  function openInv() { renderInv(); if (!invites.length) return; invBg.classList.add('open'); var b = invListEl.querySelector('button'); if (b) b.focus(); }
  function dropInvite(id) { setInvites(invites.filter(function (v) { return String(v.id) !== String(id); })); }
  invListEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b) return;
    var v = invites.filter(function (x) { return String(x.id) === b.dataset.id; })[0]; if (!v) return;
    var st = invState[v.id] = invState[v.id] || {};
    st.busy = true; st.err = ''; renderInv();
    if (b.dataset.a === 'decline') {
      api('POST', '/api/shared/decline', { id: v.id }).then(function () { dropInvite(v.id); },
        function (er) { st.busy = false; st.err = sharingErr(er); renderInv(); });
      return;
    }
    // once GitHub has the acceptance, joining again goes by repo (the invitation id is spent)
    api('POST', '/api/shared/join', st.mode ? { repo: v.repo } : { id: v.id }).then(function (r) {
      toast('Joined ' + r.shared.name + '.', true);
      dropInvite(v.id); reloadSharing();
    }, function (er) {
      st.busy = false;
      if (er.status === 404) { toast(er.message); return dropInvite(v.id); }
      if (er.code === 'accept-manual') { st.mode = 'manual'; st.url = er.data.url; st.err = ''; }
      else if (er.status === 409) { st.mode = er.code === 'name' ? 'name' : 'retry'; st.err = er.message; }
      else st.err = sharingErr(er);
      renderInv();
    });
  });
  document.getElementById('invClose').addEventListener('click', function () { invBg.classList.remove('open'); });
  invBg.addEventListener('click', function (e) { if (e.target === invBg) invBg.classList.remove('open'); });

  /* ---------- units: account panel, setup card, builder, join, leave ----------
   * A unit is a group of colleagues with a name and a unique pixel character. I can be in one.
   * Units off on the server (s.units false): none of this shows and sharing keeps the free-text username. */
  var unitsOn = false, myUnit = null, sessionNow = null;
  var allUnits = [], myRole = null, people = {}, admins = []; // 'admin' | 'se' | 'agent' | null; people: login -> role (Admin panel)
  var acctBg = document.getElementById('acctBg'), acUnitEl = document.getElementById('acUnit'), acctResult = '';
  var UN = Crew.UNIT;
  function unitFlagKey() { return 'tb-unit-setup:' + who; }
  function markUnitSetup() { try { localStorage.setItem(unitFlagKey(), '1'); } catch (_) {} showUnitCard(); }
  function showUnitCard() {
    var seen = false; try { seen = !!localStorage.getItem(unitFlagKey()); } catch (_) {}
    // An SE has to be in a unit: no Later for them, the card stays until they are.
    var needRole = unitsOn && !myRole, needUnit = unitsOn && !!myRole && !myUnit && (!seen || myRole === 'se');
    document.getElementById('ucLater').hidden = myRole === 'se';
    document.getElementById('unitCard').hidden = !(needRole || needUnit);
    document.getElementById('ucRole').hidden = !needRole;
    document.getElementById('ucUnit').hidden = !needUnit;
    document.getElementById('ucCreate').hidden = myRole === 'agent'; // Agents join; SEs create
  }
  var ROLE_NAME = { admin: 'Admin', se: 'SE', agent: 'Agent' };
  function chooseRole(role) {
    api('POST', '/api/units/role', { role: role }).then(function () {
      myRole = role; showUnitCard(); unitChanged(); render(); toast('You’re an ' + ROLE_NAME[role] + '.', true);
    }, function (e) { refreshMyUnit().then(unitChanged); toast(unitsErr(e)); });
  }
  function setUnit(u) {
    var was = JSON.stringify(myUnit && myUnit.char); myUnit = u || null; showUnitCard(); applyRoam();
    if (was === JSON.stringify(myUnit && myUnit.char)) return;
    if (page === 'timesheet') renderHoot(); else if (page === 'board' && filters.project === IN_HOUSE) render(); // the In-house header shows my unit's character
  }
  /* Roam: my unit's character leaves its spot by Hoot and wanders the app (roam.js). Each person turns it on
     for themselves in Your profile > Preferences, per browser like Show crew; it needs a unit and the crew showing. */
  var roamSw = document.getElementById('roamSw');
  function roamKey() { return 'tb-roam:' + who; }
  function roamOn() { return pref(roamKey(), 'off') === 'on'; }
  function roaming() { return unitsOn && !!myUnit && Crew.enabled() && roamOn(); }
  function applyRoam() {
    roamSw.hidden = !(unitsOn && myUnit);
    roamSw.setAttribute('aria-pressed', String(roamOn()));
    var was = Roam.on();
    Roam.set(roaming() ? myUnit.char : null);
    if (was !== Roam.on() && page === 'timesheet') renderHoot(); // it leaves, or comes back to, the bench by Hoot
  }
  roamSw.addEventListener('click', function () { setPref(roamKey(), roamOn() ? 'off' : 'on'); applyRoam(); });
  function unitsErr(e) { return e.code === 'units-off' ? 'Units aren’t set up on this server yet.' : sharingErr(e); }
  // Re-read the unit list; true when my unit changed.
  function refreshMyUnit() {
    return api('GET', '/api/units').then(function (r) {
      var mine = r.units.filter(function (u) { return u.id === r.mine; })[0] || null, changed = JSON.stringify(mine) !== JSON.stringify(myUnit);
      var was = myRole;
      people = r.people || {}; admins = r.admins || []; allUnits = r.units;
      myRole = admins.indexOf(myLogin) >= 0 ? 'admin' : people[myLogin] || null;
      setUnit(mine); return changed || was !== myRole;
    }, function () { return false; });
  }
  function charHTML(c, size) { return Crew.unitSvg(c, size, false); }

  function openAccount(result) {
    acctResult = result || '';
    renderAccount();
    acctBg.classList.add('open');
    if (unitsOn) refreshMyUnit().then(function () { if (acctBg.classList.contains('open')) renderAccount(); render(); });
  }
  function closeAccount() { acctBg.classList.remove('open'); }
  function renderAccount() {
    var s = sessionNow || {}, gh = s.mode === 'github';
    var av = document.getElementById('acAvatar'), roleEl = document.getElementById('acRole');
    av.hidden = !gh; if (gh) av.src = s.user.avatar || '';
    document.getElementById('acName').textContent = gh ? '@' + s.user.login : 'Local mode';
    document.getElementById('acNote').textContent = gh ? '' : 'Saved on this computer';
    document.getElementById('acNote').hidden = gh;
    roleEl.hidden = !(unitsOn && myRole);
    roleEl.innerHTML = roleEl.hidden ? '' : 'Your role: <span class="role-badge">' + ROLE_NAME[myRole] + '</span>';
    document.getElementById('signOut').hidden = !gh;
    var h = acctResult ? '<p class="acct-result" role="status">' + esc(acctResult) + '</p>' : '';
    var yc = doCounts(+todayStr().slice(0, 4));
    h += '<div class="acct-unit"><button type="button" class="btn sm ppl-open" id="acDaysOff" aria-haspopup="dialog">Days off · ' + yc.leave + ' leave, ' + yc.sick + ' sick this year <span aria-hidden="true">›</span></button></div>';
    var se = myRole === 'se' || myRole === 'admin';
    if (unitsOn && !myRole) {
      h += '<div class="acct-unit"><h3>What’s your role?</h3><p class="psub"><b>SE</b>: you set up units and share projects with them. <b>Agent</b>: you join a unit and work in the projects your SEs share with you. You choose once.</p>' +
        '<div class="acct-btns"><button class="btn primary sm" id="acRoleSe">SE</button><button class="btn sm" id="acRoleAgent">Agent</button></div></div>';
    }
    if (unitsOn && myUnit) {
      h += '<div class="acct-unit"><h3>Your unit</h3><div class="acct-unit-top">' + charHTML(myUnit.char, 64) +
        '<div><b>' + esc(myUnit.name) + '</b><span class="acct-members"><span class="acct-mcount">' + plural(myUnit.members.length, 'member', 'members') + '</span>' +
        myUnit.members.map(function (m) { return '<span class="acct-m">' + avatarHTML(m) + '@' + esc(m) + '</span>'; }).join(' ') + '</span></div></div>' +
        achievementsHTML(myUnit) +
        '<div class="acct-btns">' + (se ? '<button class="btn sm" id="acRename">Rename</button><button class="btn sm" id="acChange">Change character</button>' : '') +
        '<button class="btn sm danger acct-leave" id="acLeave">Leave unit</button></div></div>';
    } else if (unitsOn && myRole) {
      h += '<div class="acct-unit"><h3>Your unit</h3><p class="psub">You’re not in a unit. ' + (se ? 'You need one to share projects. ' : '') + 'You can still join projects others share with you.</p>' +
        '<div class="acct-btns">' + (se ? '<button class="btn primary sm" id="acCreate">Create a unit</button>' : '') + '<button class="btn ' + (se ? '' : 'primary ') + 'sm" id="acJoin">Join a unit</button></div></div>';
    }
    if (unitsOn && myRole === 'admin') h += peopleHTML();
    acUnitEl.innerHTML = h;
  }
  function achievementsHTML(u) {
    var list = (u.badges || []).slice().reverse();
    return '<div class="acct-ach"><h4>Achievements</h4>' + (list.length
      ? '<div class="acct-badges">' + list.map(function (b) { return '<div class="acct-badge">' + Crew.badgeSvg(b.place, b.year, 40) + '<span>' + ORD[b.place - 1] + '</span></div>'; }).join('') + '</div>'
      : '<p class="psub" role="status">No badges yet. Win a race to earn one.</p>') + '</div>';
  }
  // Admin only: everyone known (roles and units) with an SE / Agent toggle.
  function peopleLogins() {
    var logins = [];
    function add(l) { l = String(l).toLowerCase(); if (logins.indexOf(l) < 0) logins.push(l); }
    Object.keys(people).forEach(add); admins.forEach(add);
    allUnits.forEach(function (u) { u.members.forEach(add); });
    logins.sort();
    return logins;
  }
  function peopleHTML() {
    var logins = peopleLogins();
    return '<div class="acct-unit"><button type="button" class="btn sm ppl-open" id="acPeopleOpen" aria-haspopup="dialog">People · ' + logins.length + ' <span aria-hidden="true">›</span></button></div>';
  }
  // A person's public GitHub picture over their first letter, which shows when it can't load (offline, local mode).
  function avatarHTML(l) {
    var gh = (sessionNow || {}).mode === 'github';
    return '<span class="pav" aria-hidden="true">' + esc(String(l).charAt(0).toUpperCase()) +
      (gh ? '<img src="https://github.com/' + encodeURIComponent(l) + '.png?size=64" alt="" loading="lazy">' : '') + '</span>';
  }
  document.addEventListener('error', function (e) { if (e.target.matches && e.target.matches('.pav img')) e.target.remove(); }, true);
  function peopleListHTML() {
    var logins = peopleLogins();
    return logins.map(function (l) {
      var u = allUnits.filter(function (x) { return x.members.some(function (m) { return m.toLowerCase() === l; }); })[0];
      var ctl = admins.indexOf(l) >= 0 ? '<span class="role-badge">Admin</span>'
        : '<div class="seg-toggle" role="group" aria-label="Role of @' + esc(l) + '">' + ['se', 'agent'].map(function (r) {
          return '<button type="button" data-login="' + esc(l) + '" data-r="' + r + '" aria-pressed="' + (people[l] === r) + '">' + ROLE_NAME[r] + '</button>';
        }).join('') + '</div>';
      return '<li data-q="' + esc(l + ' ' + (u ? u.name : '').toLowerCase()) + '">' + avatarHTML(l) + '<span class="pn">@' + esc(l) + '<small class="ppl-unit">' + (u ? esc(u.name) : 'No unit') + '</small></span>' + ctl + '</li>';
    }).join('');
  }
  var pplBg = document.getElementById('pplBg'), pplList = document.getElementById('acPeople'), pplQ = document.getElementById('pplQ');
  function renderPeople() { pplList.innerHTML = peopleListHTML(); filterPeople(); }
  function filterPeople() {
    var q = pplQ.value.trim().toLowerCase();
    Array.prototype.forEach.call(pplList.children, function (li) { li.hidden = q && li.dataset.q.indexOf(q) < 0; });
  }
  pplQ.addEventListener('input', filterPeople);
  function closePeople() { pplBg.classList.remove('open'); }
  document.getElementById('pplX').addEventListener('click', closePeople);
  pplBg.addEventListener('click', function (e) { if (e.target === pplBg) closePeople(); });
  document.getElementById('who').addEventListener('click', function () { openAccount(); });
  document.getElementById('who').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAccount(); } });
  document.getElementById('acX').addEventListener('click', closeAccount);
  acctBg.addEventListener('click', function (e) { if (e.target === acctBg) closeAccount(); });
  acUnitEl.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'acDaysOff') return openDaysOff();
    if (b.id === 'acPeopleOpen') { pplQ.value = ''; renderPeople(); pplBg.classList.add('open'); pplQ.focus(); return; }
    if (b.id === 'acRoleSe' || b.id === 'acRoleAgent') chooseRole(b.id === 'acRoleSe' ? 'se' : 'agent');
    else if (b.id === 'acCreate') openBuilder('create');
    else if (b.id === 'acChange') openBuilder('change');
    else if (b.id === 'acJoin') openJoin();
    else if (b.id === 'acRename') openRename();
    else if (b.id === 'acLeave') leaveUnit();
  });
  pplList.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-login]');
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    api('POST', '/api/units/role', { login: b.dataset.login, role: b.dataset.r }).then(function (r) {
      people[r.login] = r.role; renderAccount(); renderPeople();
      toast('@' + r.login + ' is now ' + (r.role === 'se' ? 'an SE' : 'an Agent') + '.', true);
    }, function (er) { toast(unitsErr(er)); });
  });

  /* ---------- Days off window (from the profile): my leave and sick days per year, and adding a range ---------- */
  var doBg = document.getElementById('doBg'), doYearSel = document.getElementById('doYear'), doErr = document.getElementById('doErr');
  var doYear = 0, doKind = 'leave', doFrom = '', doTo = '';
  var DO_KIND_NAME = { leave: 'Leave', sick: 'Sick', holiday: 'Public holiday' };
  function doCounts(year) {
    var c = { leave: 0, sick: 0, pub: 0 }, off = board.daysOff || {}, hol = TU.holidays(year);
    Object.keys(off).forEach(function (d) { if (+d.slice(0, 4) === year && c[off[d]] != null) c[off[d]]++; });
    Object.keys(hol).forEach(function (d) { if (TU.isWeekday(d)) c.pub++; });
    return c;
  }
  function doNext(d) { do { d = TU.addDays(d, 1); } while (!TU.isWeekday(d) || TU.holidayName(d)); return d; } // the next working day
  // Consecutive working days of the same kind become one row: [{ kind, days }]
  function doGroups(days) {
    var off = board.daysOff || {}, out = [];
    days.forEach(function (d) {
      var g = out[out.length - 1];
      // a new year starts a new row: leave counts per year
      if (g && g.kind === off[d] && doNext(g.days[g.days.length - 1]) === d && g.days[0].slice(0, 4) === d.slice(0, 4)) g.days.push(d); else out.push({ kind: off[d], days: [d] });
    });
    return out;
  }
  function doRange(a, z) {
    if (a === z) return TU.dayLabel(a) + ' ' + a.slice(0, 4);
    if (a.slice(0, 7) === z.slice(0, 7)) return TU.dowShort(a) + ' ' + (+a.slice(8)) + ' – ' + TU.dayLabel(z) + ' ' + z.slice(0, 4);
    return TU.dayLabel(a) + (a.slice(0, 4) === z.slice(0, 4) ? '' : ' ' + a.slice(0, 4)) + ' – ' + TU.dayLabel(z) + ' ' + z.slice(0, 4);
  }
  function doRowHTML(kind, label, text, g) {
    return '<div class="do-row"><span class="off-tag k-' + kind + '">' + esc(label) + '</span><span class="do-when">' + esc(text) + '</span>' +
      (g ? '<button type="button" class="do-x" data-days="' + g.days.join(',') + '" data-kind="' + g.kind + '" aria-label="Remove ' + esc(label + ' ' + text) + '" title="Remove">&times;</button>' : '') + '</div>';
  }
  function renderDaysOff() {
    var today = todayStr(), cy = +today.slice(0, 4), off = board.daysOff || {}, years = [cy, doYear];
    Object.keys(off).forEach(function (d) { if (years.indexOf(+d.slice(0, 4)) < 0) years.push(+d.slice(0, 4)); });
    years = years.filter(function (y, i) { return years.indexOf(y) === i; }).sort();
    setOptions(doYearSel, years.map(function (y) { return { v: String(y), t: String(y) }; }), String(doYear));
    var c = doCounts(doYear);
    document.getElementById('doStats').innerHTML = [[c.leave, 'Leave days'], [c.sick, 'Sick days'], [c.pub, 'Public holidays on weekdays']].map(function (x) {
      return '<div class="do-stat"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>';
    }).join('');
    var days = Object.keys(off).sort(), horizon = TU.addDays(today, 60), up = [];
    doGroups(days.filter(function (d) { return d > today; })).forEach(function (g) {
      up.push({ at: g.days[0], html: doRowHTML(g.kind, DO_KIND_NAME[g.kind], doRange(g.days[0], g.days[g.days.length - 1]) + (g.days.length > 1 ? ' · ' + g.days.length + ' days' : ''), g) });
    });
    [cy, cy + 1].forEach(function (y) {
      var hol = TU.holidays(y);
      Object.keys(hol).forEach(function (d) { if (d >= today && d <= horizon) up.push({ at: d, html: doRowHTML('public', 'Holiday', TU.dayLabel(d) + ' ' + d.slice(0, 4) + ' · ' + hol[d]) }); });
    });
    up.sort(function (a, b) { return a.at.localeCompare(b.at); });
    document.getElementById('doUp').innerHTML = up.length ? up.map(function (x) { return x.html; }).join('') : '<p class="do-none">Nothing coming up.</p>';
    var taken = doGroups(days.filter(function (d) { return d <= today && +d.slice(0, 4) === doYear; }));
    document.getElementById('doTaken').innerHTML = taken.length ? taken.map(function (g) {
      return doRowHTML(g.kind, DO_KIND_NAME[g.kind], doRange(g.days[0], g.days[g.days.length - 1]) + (g.days.length > 1 ? ' · ' + g.days.length + ' days' : ''), g);
    }).join('') : '<p class="do-none">None yet.</p>';
    document.getElementById('doTakenH').textContent = 'Taken in ' + doYear;
  }
  function openDaysOff() {
    doYear = +todayStr().slice(0, 4); doKind = 'leave'; doFrom = doTo = todayStr(); doErr.textContent = '';
    document.getElementById('doFromWrap').innerHTML = dateBtnHTML('off-from', doFrom);
    document.getElementById('doToWrap').innerHTML = dateBtnHTML('off-to', doTo);
    Array.prototype.forEach.call(document.querySelectorAll('#doKind button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.k === doKind)); });
    renderDaysOff();
    doBg.classList.add('open');
    document.getElementById('doFromWrap').firstChild.focus();
  }
  function closeDaysOff() { doBg.classList.remove('open'); }
  document.getElementById('doX').addEventListener('click', closeDaysOff);
  doBg.addEventListener('click', function (e) { if (e.target === doBg) closeDaysOff(); });
  doYearSel.addEventListener('change', function () { doYear = +doYearSel.value; renderDaysOff(); });
  doBg.addEventListener('click', function (e) {
    var dbtn = e.target.closest('.te-date');
    if (dbtn) { if (dpSt && dpSt.btn === dbtn) closeDate(true); else openDate(dbtn); return; }
    var kb = e.target.closest('#doKind button');
    if (kb) {
      doKind = kb.dataset.k;
      Array.prototype.forEach.call(kb.parentNode.children, function (b) { b.setAttribute('aria-pressed', String(b === kb)); });
      return;
    }
    var x = e.target.closest('.do-x');
    if (x) {
      var days = x.dataset.days.split(','), kind = x.dataset.kind;
      setDaysOff(days, '');
      toast('Removed ' + plural(days.length, 'day', 'days') + ' of ' + DO_KIND_NAME[kind].toLowerCase(), false, function () { setDaysOff(days, kind); });
      return;
    }
    if (!e.target.closest('#doAdd')) return;
    if (doTo < doFrom) { doErr.textContent = 'The end date is before the start date.'; return; }
    var list = [];
    for (var d = doFrom; d <= doTo && list.length <= 400; d = TU.addDays(d, 1)) if (TU.isWeekday(d) && !TU.holidayName(d)) list.push(d);
    if (!list.length) { doErr.textContent = 'There are no working days in that range.'; return; }
    if (list.length > 400) { doErr.textContent = 'That’s more than 400 days. Add it in smaller parts.'; return; }
    doErr.textContent = '';
    doYear = +doFrom.slice(0, 4);
    setDaysOff(list, doKind);
    toast('Added ' + plural(list.length, 'day', 'days') + ' of ' + DO_KIND_NAME[doKind].toLowerCase(), true);
  });
  document.getElementById('ucSe').addEventListener('click', function () { chooseRole('se'); });
  document.getElementById('ucAgent').addEventListener('click', function () { chooseRole('agent'); });
  document.getElementById('ucCreate').addEventListener('click', function () { openBuilder('create'); });
  document.getElementById('ucJoin').addEventListener('click', openJoin);
  document.getElementById('ucLater').addEventListener('click', markUnitSetup);
  // After any change: refresh the panel behind and the share dialog's list.
  function unitChanged() { if (acctBg.classList.contains('open')) renderAccount(); }

  // ----- builder -----
  var ubBg = document.getElementById('ubBg'), ubErr = document.getElementById('ubErr'), ubGo = document.getElementById('ubGo'), ubName = document.getElementById('ubName');
  var ub = null, ubWorking = false; // { mode, body, color, eyes, hat, hc ('auto' | 0-10), others }
  function ubChar(over) { // the character for the current picks, with one option swapped; Auto resolved
    var c = { body: ub.body, color: ub.color, eyes: ub.eyes, hat: ub.hat, hc: ub.hc };
    for (var k in over) c[k] = over[k];
    var col = UN.colored.indexOf(c.hat) >= 0;
    return { body: c.body, color: c.color, eyes: c.eyes, hat: c.hat, hatColor: !col ? null : c.hc === 'auto' ? Crew.autoHatColor(c.color) : c.hc };
  }
  function ubKey(c) { return [c.body, c.color, c.eyes, c.hat, c.hatColor === null ? '' : c.hatColor].join('|'); }
  function ubOwner(c) { var k = ubKey(c); return ub.others.filter(function (u) { return ubKey(u.char) === k; })[0] || null; }
  var LOCK_SVG = '<span class="lock" aria-hidden="true"><svg viewBox="0 0 12 14"><rect x="0" y="6" width="12" height="8" rx="2"/><path d="M3 7V4a3 3 0 0 1 6 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg></span>';
  function ubOpts(g, vals, names, sel, draw, extra) {
    return vals.map(function (v) {
      var cand = ubChar(g === 'hc' ? { hc: v } : (function () { var o = {}; o[g] = v; return o; })());
      var owner = v === sel ? null : ubOwner(cand), label = names[vals.indexOf(v)] || String(v);
      return '<button type="button" class="ub-o' + (v === 'auto' ? ' auto' : '') + '" data-g="' + g + '" data-v="' + v + '" aria-pressed="' + (v === sel) + '" aria-label="' + label +
        '" title="' + (owner ? esc(owner.name) + ' already has this combination' : label) + '"' + (owner ? ' disabled' : '') + '>' + draw(v, cand) + (owner ? LOCK_SVG : '') + '</button>';
    }).join('');
  }
  function renderBuilder() {
    var fo = document.activeElement, fg = fo && fo.dataset && fo.dataset.g ? fo.dataset.g + ':' + fo.dataset.v : '';
    var cur = ubChar({}), owner = ubOwner(cur), colored = UN.colored.indexOf(ub.hat) >= 0;
    document.getElementById('ubPreview').innerHTML = Crew.unitSvg(cur, 96, true);
    var st = document.getElementById('ubStatus');
    st.className = 'ub-status' + (owner ? ' taken' : '');
    st.textContent = owner ? owner.name + ' already has this character. Change one part.' : 'This character is free.';
    document.getElementById('ubBodyN').textContent = '- ' + UN.bodies[ub.body];
    document.getElementById('ubColorN').textContent = '- ' + UN.colors[ub.color];
    document.getElementById('ubEyesN').textContent = '- ' + ub.eyes;
    document.getElementById('ubHatN').textContent = '- ' + ub.hat;
    var idx = function (n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; };
    var sprite = function (v, cand) { return charHTML(cand, 36); };
    document.getElementById('ubBody').innerHTML = ubOpts('body', idx(10), UN.bodies, ub.body, sprite);
    document.getElementById('ubColor').innerHTML = ubOpts('color', idx(9), UN.colors, ub.color, function (v) { return '<span class="sw" style="background:' + UN.swatch[v] + '"></span>'; });
    document.getElementById('ubEyes').innerHTML = ubOpts('eyes', UN.eyes, UN.eyes, ub.eyes, sprite);
    document.getElementById('ubHat').innerHTML = ubOpts('hat', UN.hats, UN.hats, ub.hat, sprite);
    document.getElementById('ubHcRow').hidden = !colored;
    document.getElementById('ubHcN').textContent = '- ' + (ub.hc === 'auto' ? 'auto' : UN.hatColors[ub.hc]);
    document.getElementById('ubHc').innerHTML = ubOpts('hc', idx(11).concat('auto'), UN.hatColors.concat('Auto'), ub.hc, function (v) {
      return v === 'auto' ? 'Auto' : '<span class="sw" style="background:' + UN.swatch[v] + '"></span>';
    });
    ubGo.disabled = ubWorking || !!owner;
    if (fg) { var again = ubBg.querySelector('[data-g="' + fg.split(':')[0] + '"][data-v="' + fg.split(':')[1] + '"]'); if (again && !again.disabled) again.focus(); }
  }
  function openBuilder(mode) {
    ubErr.textContent = '';
    api('GET', '/api/units').then(function (r) {
      var mine = r.units.filter(function (u) { return u.id === r.mine; })[0] || null;
      if (mine !== null || myUnit) setUnit(mine);
      if (mode === 'create' && mine) { unitChanged(); closeBuilder(); return toast('You’re already in ' + mine.name + '.'); }
      if (mode === 'change' && !mine) { unitChanged(); return toast('You’re not in a unit.'); }
      ub = { mode: mode, body: 0, color: 0, eyes: 'dots', hat: 'none', hc: 'auto', others: r.units.filter(function (u) { return u.id !== r.mine; }) };
      if (mode === 'change') {
        var c = mine.char; ub.body = c.body; ub.color = c.color; ub.eyes = c.eyes; ub.hat = c.hat; ub.hc = c.hatColor === null ? 'auto' : c.hatColor;
      } else { // start on a free combination
        var free = false;
        for (var b = 0; b < 10 && !free; b++) for (var k = 0; k < 9 && !free; k++) if (!ubOwner(ubChar({ body: b, color: k }))) { ub.body = b; ub.color = k; free = true; }
      }
      document.getElementById('ubTitle').textContent = mode === 'create' ? 'Create your unit' : 'Change character';
      document.getElementById('ubNameFld').hidden = mode !== 'create';
      ubName.value = '';
      ubGo.textContent = mode === 'create' ? 'Create unit' : 'Save character';
      ubWorking = false; ubName.disabled = false;
      renderBuilder();
      ubBg.classList.add('open');
      (mode === 'create' ? ubName : ubGo).focus();
    }, function (e) { toast(unitsErr(e)); });
  }
  function closeBuilder() { if (!ubWorking) ubBg.classList.remove('open'); }
  document.getElementById('ubCancel').addEventListener('click', closeBuilder);
  ubBg.addEventListener('click', function (e) {
    if (e.target === ubBg) return closeBuilder();
    var b = e.target.closest('.ub-o'); if (!b || b.disabled || ubWorking) return;
    var v = b.dataset.v; ub[b.dataset.g] = b.dataset.g === 'body' || b.dataset.g === 'color' || (b.dataset.g === 'hc' && v !== 'auto') ? Number(v) : v;
    ubErr.textContent = ''; renderBuilder();
  });
  ubName.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submitBuilder(); } });
  ubGo.addEventListener('click', submitBuilder);
  function submitBuilder() {
    if (ubWorking || ubGo.disabled) return;
    var create = ub.mode === 'create', name = ubName.value.trim();
    if (create && !name) { ubErr.textContent = 'Give the unit a name.'; ubName.focus(); return; }
    ubErr.textContent = ''; ubWorking = true; ubGo.disabled = true; ubName.disabled = true;
    var char = ubChar({});
    api('POST', create ? '/api/units' : '/api/units/character', create ? { name: name, char: char } : { char: char }).then(function (r) {
      ubWorking = false; ubName.disabled = false; setUnit(r.unit); ubBg.classList.remove('open'); markUnitSetup(); unitChanged();
      toast(create ? 'Created ' + r.unit.name + '.' : 'Character changed.', true);
    }, function (e) {
      ubWorking = false; ubName.disabled = false; ubErr.textContent = unitsErr(e);
      if (e.status === 409) refreshMyUnit().then(function () { return api('GET', '/api/units'); }).then(function (r) {
        ub.others = r.units.filter(function (u) { return u.id !== r.mine; }); renderBuilder();
      }, function () {});
      else renderBuilder();
    });
  }

  // ----- join -----
  var ujBg = document.getElementById('ujBg'), ujList = document.getElementById('ujList'), ujErr = document.getElementById('ujErr'), ujBusy = false;
  function openJoin() {
    ujErr.textContent = ''; ujList.innerHTML = '';
    api('GET', '/api/units').then(function (r) {
      if (r.mine) { refreshMyUnit().then(unitChanged); return toast('You’re already in a unit.'); }
      ujList.innerHTML = r.units.length ? r.units.map(function (u) {
        return '<li>' + charHTML(u.char, 40) + '<span class="uj-txt"><b>' + esc(u.name) + '</b><small>' + u.members.length + (u.members.length === 1 ? ' member: ' : ' members: ') +
          esc(u.members.map(function (m) { return '@' + m; }).join(', ')) + '</small></span><button class="btn primary sm" data-id="' + esc(u.id) + '">Join</button></li>';
      }).join('') : '<li>No units yet. Create the first one.</li>';
      ujBg.classList.add('open');
      var b = ujList.querySelector('button'); if (b) b.focus();
    }, function (e) { toast(unitsErr(e)); });
  }
  function closeJoin() { ujBg.classList.remove('open'); }
  document.getElementById('ujClose').addEventListener('click', closeJoin);
  ujBg.addEventListener('click', function (e) { if (e.target === ujBg) closeJoin(); });
  ujList.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-id]'); if (!b || ujBusy) return;
    ujBusy = true; ujErr.textContent = ''; b.disabled = true;
    api('POST', '/api/units/join', { id: b.dataset.id }).then(function (r) {
      ujBusy = false; setUnit(r.unit); closeJoin(); markUnitSetup(); unitChanged(); toast('Joined ' + r.unit.name + '.', true);
    }, function (er) {
      ujBusy = false; b.disabled = false; ujErr.textContent = unitsErr(er);
      if (er.status === 404) openJoin(); // it's gone: show the list again
    });
  });

  // ----- rename -----
  var urBg = document.getElementById('urBg'), urName = document.getElementById('urName'), urErr = document.getElementById('urErr'), urGo = document.getElementById('urGo'), urWorking = false;
  function openRename() { urName.value = myUnit ? myUnit.name : ''; urErr.textContent = ''; urBg.classList.add('open'); urName.focus(); urName.select(); }
  function closeRename() { if (!urWorking) urBg.classList.remove('open'); }
  function submitRename() {
    if (urWorking) return;
    var name = urName.value.trim();
    if (!name) { urErr.textContent = 'Give the unit a name.'; return; }
    urErr.textContent = ''; urWorking = true; urGo.disabled = true;
    api('POST', '/api/units/rename', { name: name }).then(function (r) {
      urWorking = false; urGo.disabled = false; setUnit(r.unit); urBg.classList.remove('open'); unitChanged(); toast('Renamed to ' + r.unit.name + '.', true);
    }, function (e) { urWorking = false; urGo.disabled = false; urErr.textContent = unitsErr(e); });
  }
  urGo.addEventListener('click', submitRename);
  document.getElementById('urCancel').addEventListener('click', closeRename);
  urBg.addEventListener('click', function (e) { if (e.target === urBg) closeRename(); });
  urName.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submitRename(); } });

  // ----- leave -----
  function leaveUnit() {
    var u = myUnit; if (!u) return;
    confirmDialog({
      title: 'Leave ' + u.name + '?', ok: 'Leave unit',
      message: 'Leaving ' + u.name + ' also leaves the shared projects of its members that you joined. Projects you created stay shared with the others.'
    }).then(function (ok) {
      if (!ok) return;
      api('POST', '/api/units/leave').then(function (r) {
        var left = r.left || [], kept = r.kept || [], failed = r.failed || [];
        var msg = 'Left ' + u.name + '.' + (left.length ? ' You also left: ' + left.join(', ') + '.' : '') +
          (kept.length ? ' Still shared with the others: ' + kept.join(', ') + '.' : '') +
          (failed.length ? ' Couldn’t leave: ' + failed.map(function (f) { return f.name + ' (' + f.error + ')'; }).join(', ') + '.' : '');
        left.forEach(function (n) { var s = sharedOf(n); if (s) delete shared[s.repo]; if (filters.project === n) filters.project = 'all'; });
        setUnit(null); markUnitSetup(); acctResult = msg; unitChanged();
        toast(msg, true); reloadSharing();
      }, function (e) { toast(unitsErr(e)); });
    });
  }

  // Once per load: invite people who joined my unit since to my shared projects.
  function syncUnit() {
    if (!unitsOn || !myUnit) return;
    api('POST', '/api/units/sync').then(function (r) {
      var list = (r && r.invited) || []; if (!list.length) return;
      toast('Invited ' + list.map(function (i) { return i.login + ' to ' + i.project; }).join(', ') + '.');
    }, function () {});
  }

  /* ---------- toast ---------- */
  // A message at the bottom of the screen. With `undo` it also shows an Undo
  // button (and Ctrl+Z works) for 6 seconds; hovering or focusing it keeps it open.
  var toastEl = null, toastMsg, toastBtn, toastT = null, toastMs = 0, toastHeld = false, toastUndo = null;
  function toast(msg, ok, undo) {
    if (!toastEl) {
      toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status');
      toastEl.innerHTML = '<span class="toast-msg"></span><button type="button" class="toast-btn" aria-keyshortcuts="Control+Z" hidden>Undo</button>';
      toastMsg = toastEl.firstChild; toastBtn = toastEl.lastChild;
      toastBtn.addEventListener('click', runUndo);
      toastEl.addEventListener('mouseenter', holdToast);
      toastEl.addEventListener('focusin', holdToast);
      toastEl.addEventListener('mouseleave', releaseToast);
      toastEl.addEventListener('focusout', function (e) { if (!toastEl.contains(e.relatedTarget)) releaseToast(); });
      document.body.appendChild(toastEl);
    }
    var hadFocus = toastEl.contains(document.activeElement);
    toastMsg.textContent = msg;
    toastUndo = undo || null;
    toastBtn.hidden = !undo;
    toastEl.classList.toggle('ok', !!ok);
    toastEl.classList.toggle('act', !!undo);
    toastEl.classList.add('show');
    if (hadFocus && !undo) { toastHeld = false; document.activeElement.blur(); }
    toastMs = undo ? 6000 : ok ? 1600 : 3200;
    clearTimeout(toastT);
    if (!toastHeld) toastT = setTimeout(hideToast, toastMs);
  }
  // Sync problems are already shown on the label, so they don't push an Undo off screen.
  function toastIfFree(msg) { if (!toastUndo) toast(msg); }
  function hideToast() { toastEl.classList.remove('show'); toastUndo = null; toastHeld = false; }
  function holdToast() { toastHeld = true; clearTimeout(toastT); }
  function releaseToast() {
    if (!toastHeld) return;
    toastHeld = false; clearTimeout(toastT);
    if (toastEl.classList.contains('show')) toastT = setTimeout(hideToast, toastMs);
  }
  function runUndo() {
    var f = toastUndo; if (!f) return false;
    var hadFocus = toastEl.contains(document.activeElement);
    hideToast(); f();
    if (hadFocus) toastBtn.blur();
    return true;
  }

  /* ==========================================================
   * Snippet library (two-pane)
   * ========================================================== */
  var snippets = [];
  var snipsLoaded = false;
  var snipsReady = false;   // the list has really arrived (snipsLoaded is set when loading starts)
  var snipFilter = { q: '', tag: 'all', type: 'all', project: 'all' };
  // Suggestions for "Used in"; anything else typed is kept too.
  var TYPE_PRESETS = ['Workflow function', 'Standalone function', 'Scheduled function', 'Custom button', 'Client script', 'Webhook'];
  function snipTypes() {
    var seen = {}, out = [];
    snippets.forEach(function (s) { var k = (s.type || '').toLowerCase(); if (k && !seen[k]) { seen[k] = 1; out.push(s.type); } });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }
  var selectedSnip = null;
  var editingSnip = null;
  var libEl = document.getElementById('lib');
  var snipsEl = document.getElementById('snips');
  var snipDetailEl = document.getElementById('snipDetail');
  var snipBg = document.getElementById('snipBg');
  var sErr = document.getElementById('sErr');
  var LANG_LABEL = { deluge: 'Deluge', javascript: 'JS', json: 'JSON', sql: 'SQL', python: 'Python', html: 'HTML', css: 'CSS', bash: 'Shell', plaintext: 'Text' };
  var HLJS_NAME = { deluge: 'deluge', javascript: 'javascript', json: 'json', sql: 'sql', python: 'python', html: 'xml', css: 'css', bash: 'bash' };

  // highlight.js has no Deluge grammar, so register a small one.
  function registerDeluge() {
    if (!window.hljs || hljs.getLanguage('deluge')) return;
    hljs.registerLanguage('deluge', function (hl) {
      return {
        name: 'Deluge',
        keywords: {
          keyword: 'if else for each in while return break continue void try catch throw invokeurl info alert ' +
                   'cancel submit openUrl sendmail insert into update delete fetch from where range sort by',
          type: 'string int bigint long decimal float bool boolean date datetime time map list collection file',
          literal: 'true false null',
          built_in: 'zoho input thisapp'
        },
        contains: [
          hl.C_LINE_COMMENT_MODE, hl.C_BLOCK_COMMENT_MODE,
          hl.QUOTE_STRING_MODE, hl.APOS_STRING_MODE, hl.C_NUMBER_MODE,
          { className: 'title.function', begin: /(?<=\.)[A-Za-z_]\w*(?=\s*\()/, relevance: 0 }
        ]
      };
    });
  }

  function highlight(code, lang) {
    var name = HLJS_NAME[lang];
    if (window.hljs && name) {
      registerDeluge();
      if (hljs.getLanguage(name)) {
        try { return hljs.highlight(code, { language: name, ignoreIllegals: true }).value; } catch (_) {}
      }
    }
    return esc(code);
  }

  /* Highlight code that may contain {{placeholders}}. Each one is swapped for a plain
   * identifier before hljs runs (so it stays in one piece, even inside strings and
   * comments), then swapped back as a styled span. Lines are never added or removed. */
  function highlightSnip(code, lang) {
    var segs = SnipVars.split(code);
    if (!segs.some(function (g) { return g.ph; })) return highlight(code, lang);
    var tag;
    do { tag = 'tbph' + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, 'q'); } while (code.indexOf(tag) >= 0);
    var phs = [];
    var masked = segs.map(function (g) {
      if (!g.ph) return g.text;
      phs.push(g);
      return tag + 'n' + (phs.length - 1) + 'x';
    }).join('');
    return highlight(masked, lang).replace(new RegExp(tag + 'n(\\d+)x', 'g'), function (_, i) {
      return '<span class="ph" title="Placeholder: filled in when you copy">' + esc(phs[+i].raw) + '</span>';
    });
  }

  function loadSnippets() {
    snipsLoaded = true; // set up front so concurrent callers don't double-fetch
    return api('GET', '/api/snippets').then(function (list) {
      writeCache('snips', list);
      snippets = list; snipsReady = true;
      applyPending('snip'); // changes not saved yet stay on screen
      afterSnipsChange();
    }).catch(function (e) {
      snipsLoaded = false; // try again next time the page is opened
      if (e.offline) {
        goOffline();
        if (snippets.length) return; // keep what's on screen
        var copy = readCache('snips');
        if (copy) { snippets = copy; snipsReady = true; applyPending('snip'); afterSnipsChange(); return; }
      }
      snipsEl.innerHTML = '<p class="empty">Could not load snippets.<br><br>' + esc(e.message) + '</p>';
    });
  }

  // Same clean-up the server does (lib/model.js), so a snippet looks the same
  // before and after it's saved. Updates `into` if given, else makes a new one.
  function snipTags(raw) {
    var out = [];
    String(raw || '').split(',').forEach(function (t) {
      t = t.replace(/[\r\n]+/g, ' ').trim().slice(0, 30).toLowerCase();
      if (t && out.indexOf(t) < 0 && out.length < 20) out.push(t);
    });
    return out;
  }
  function snipProjects(raw) {
    var out = [];
    (Array.isArray(raw) ? raw : String(raw || '').split(',')).forEach(function (n) {
      n = String(n).replace(/[\r\n]+/g, ' ').replace(/,/g, '').trim().slice(0, 80).trim();
      if (n && !out.some(function (x) { return sameText(x, n); }) && out.length < 20) out.push(n);
    });
    return out;
  }
  // The snippet lists changed: redraw everything that shows them.
  function afterSnipsChange() {
    renderSnippets();
    renderStageBar();
    if (detailId) renderDetail();
  }
  function localSnippet(p, into) {
    var now = new Date().toISOString();
    var s = into || { id: p.id, created: now, title: '', language: 'deluge', type: '', tags: [], projects: [], description: '', code: '' };
    ['title', 'language', 'type', 'description', 'code'].forEach(function (k) { if (k in p) s[k] = p[k]; });
    if ('tags' in p) s.tags = snipTags(p.tags);
    if ('projects' in p) s.projects = snipProjects(p.projects);
    s.updated = now;
    return s;
  }
  function snipSlug(title) {
    return String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'snippet';
  }

  // Everything the Project filter can offer: name -> { name, ids } where ids are the
  // snippets linked to it directly or through one of its items.
  function snipProjectIndex() {
    var idx = {}, have = {};
    snippets.forEach(function (s) { have[s.id] = true; });
    function add(name, id) {
      var k = String(name).toLowerCase();
      if (!k) return;
      var e = idx[k] || (idx[k] = { name: name, ids: {} });
      e.ids[id] = true;
    }
    board.projects.forEach(function (p) { idx[p.toLowerCase()] = { name: p, ids: {} }; });
    snippets.forEach(function (s) { projsOf(s).forEach(function (p) { add(p, s.id); }); });
    board.items.forEach(function (it) {
      if (it.project) (it.snippets || []).forEach(function (id) { if (have[id]) add(it.project, id); });
    });
    Object.keys(idx).forEach(function (k) { if (!Object.keys(idx[k].ids).length) delete idx[k]; });
    return idx;
  }
  // "#tag" words in the search box that exactly match a tag are filters (and not
  // searched as text); anything else, like a half-typed "#boo", is plain text.
  function parseSnipQuery(q, tags) {
    var text = [], used = [];
    q.trim().split(/\s+/).filter(Boolean).forEach(function (w) {
      var t = w.charAt(0) === '#' ? w.slice(1).toLowerCase() : '';
      if (t && tags.indexOf(t) >= 0) { if (used.indexOf(t) < 0) used.push(t); } else text.push(w);
    });
    return { text: text, tags: used };
  }
  var snipCtx = { idx: {}, query: { text: [], tags: [] } }; // set by renderSnippets for snipMatches
  function snipMatches(s) {
    var c = snipCtx;
    if (snipFilter.tag !== 'all' && s.tags.indexOf(snipFilter.tag) < 0) return false;
    if (!c.query.tags.every(function (t) { return s.tags.indexOf(t) >= 0; })) return false;
    if (snipFilter.type !== 'all' && !sameText(s.type || '', snipFilter.type)) return false;
    if (snipFilter.project !== 'all') {
      var e = c.idx[snipFilter.project.toLowerCase()];
      if (!e || !e.ids[s.id]) return false;
    }
    if (!c.query.text.length) return true;
    var hay = (s.title + '\n' + (s.type || '') + '\n' + s.description + '\n' + s.tags.map(function (t) { return '#' + t; }).join(' ') + '\n' + s.code).toLowerCase();
    return c.query.text.every(function (w) { return hay.indexOf(w.toLowerCase()) >= 0; });
  }
  function snipById(id) {
    for (var i = 0; i < snippets.length; i++) if (snippets[i].id === id) return snippets[i];
    return null;
  }

  function renderSnippets() {
    document.getElementById('navSnipCount').textContent = snippets.length || '';

    // Filter row: Used in and Project menus, the most-used tags, a menu for the rest.
    var types = snipTypes();
    if (snipFilter.type !== 'all' && !types.some(function (x) { return sameText(x, snipFilter.type); })) snipFilter.type = 'all';
    var counts = {};
    snippets.forEach(function (s) { s.tags.forEach(function (x) { counts[x] = (counts[x] || 0) + 1; }); });
    var tags = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); });
    if (snipFilter.tag !== 'all' && !counts[snipFilter.tag]) snipFilter.tag = 'all';
    var pidx = snipProjectIndex();
    if (snipFilter.project !== 'all' && !pidx[snipFilter.project.toLowerCase()]) snipFilter.project = 'all';
    snipCtx = { idx: pidx, query: parseSnipQuery(snipFilter.q, tags) };

    var typeOpts = [{ v: 'all', t: 'Used in: any' }].concat(types.map(function (x) {
      return { v: x, t: x + ' (' + snippets.filter(function (s) { return sameText(s.type || '', x); }).length + ')' };
    }));
    setOptions(snipTypeSel, typeOpts, snipFilter.type);
    document.getElementById('snipTypeWrap').hidden = typeOpts.length < 2;
    var pnames = Object.keys(pidx).map(function (k) { return pidx[k]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    var projOpts = [{ v: 'all', t: 'Project: any' }].concat(pnames.map(function (e) { return { v: e.name, t: e.name + ' (' + Object.keys(e.ids).length + ')' }; }));
    setOptions(snipProjSel, projOpts, snipFilter.project === 'all' ? 'all' : pidx[snipFilter.project.toLowerCase()].name);
    document.getElementById('snipProjWrap').hidden = projOpts.length < 2;

    var TOP_TAGS = 6;
    var shown = tags.slice(0, TOP_TAGS);
    if (snipFilter.tag !== 'all' && shown.indexOf(snipFilter.tag) < 0) shown.push(snipFilter.tag);
    var chips = shown.map(function (x) {
      return '<button type="button" class="tagbtn" data-tag="' + esc(x) + '" aria-pressed="' + (snipFilter.tag === x) + '" title="' +
        (snipFilter.tag === x ? 'Stop filtering by #' : 'Show only #') + esc(x) + '">#' + esc(x) + ' <span class="c">' + counts[x] + '</span></button>';
    }).join('');
    if (tags.length > TOP_TAGS) {
      chips += '<button type="button" class="tagbtn tag-more" data-more="1" aria-haspopup="dialog" aria-expanded="false">More tags <span class="c">' +
        (tags.length - TOP_TAGS) + '</span></button>';
    }
    document.getElementById('tagFilters').innerHTML = chips;

    var act = [];
    if (snipFilter.type !== 'all') act.push({ k: 'type', lab: 'Used in', v: snipFilter.type });
    if (snipFilter.project !== 'all') act.push({ k: 'project', lab: 'Project', v: pidx[snipFilter.project.toLowerCase()].name });
    if (snipFilter.tag !== 'all') act.push({ k: 'tag', lab: 'Tag', v: '#' + snipFilter.tag });
    snipCtx.query.tags.forEach(function (x) { act.push({ k: 'tok', t: x, lab: 'Tag', v: '#' + x }); });
    if (snipCtx.query.text.length) act.push({ k: 'q', lab: 'Search', v: '“' + snipCtx.query.text.join(' ') + '”' });
    var actEl = document.getElementById('snipActive');
    actEl.innerHTML = act.map(function (x) {
      return '<span class="fchip">' + x.lab + ': <b>' + esc(x.v) + '</b><button data-clear="' + x.k + '"' + (x.t ? ' data-t="' + esc(x.t) + '"' : '') +
        ' aria-label="Remove ' + x.lab.toLowerCase() + ' filter" title="Remove">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></button></span>';
    }).join('') + (act.length > 1 ? '<button class="fclear" data-clear="all">Clear all</button>' : '');
    actEl.hidden = !act.length;

    var vis = snippets.filter(snipMatches);
    document.getElementById('snipBlip').innerHTML = Crew.slotHTML('blipo', 'blipo', snippets.length && !vis.length ? 'worried' : 'idle', 38);
    if (!vis.some(function (s) { return s.id === selectedSnip; })) {
      selectedSnip = vis.length ? vis[0].id : null;
      libEl.classList.remove('show-detail');
    }

    if (!snippets.length) {
      snipsEl.innerHTML = Crew.bubble('blipo', 'happy', 52, 'No snippets yet.<br>Click <b>New snippet</b> to save your first one.');
    } else if (!vis.length) {
      snipsEl.innerHTML = Crew.bubble('blipo', 'worried', 52, 'Nothing matches that search.');
    } else {
      snipsEl.innerHTML = '<div role="listbox" aria-label="Snippets">' + vis.map(function (s) {
        return '<button class="sitem" role="option" data-sid="' + esc(s.id) + '" aria-selected="' + (s.id === selectedSnip) + '">' +
          '<span class="sitem-top"><span class="sitem-title">' + esc(s.title) + '</span><span class="lang">' + esc(LANG_LABEL[s.language] || s.language) + '</span></span>' +
          (s.type || s.tags.length ? '<span class="sitem-tags">' + (s.type ? '<span class="sitem-type">' + esc(s.type) + '</span>' : '') +
            s.tags.map(function (t) { return '#' + esc(t); }).join('  ') + '</span>' : '') +
          '</button>';
      }).join('') + '</div>';
    }
    renderSnipDetail();
  }

  // Projects the snippet is linked to, and the items that use it (board first, then archived).
  function snipLinksHTML(s) {
    // The archive loads the first time a detail pane needs it.
    if (!archLoaded) loadArchive().then(function () { if (archLoaded && page === 'snippets') renderSnipDetail(); });
    var h = '<div class="sd-links">';
    var projs = projsOf(s);
    if (projs.length) {
      h += '<div class="sd-row"><span class="sd-lab">Projects</span><span class="sd-chips">' + projs.map(function (n) {
        var known = board.projects.indexOf(n) >= 0;
        if (!known) return '<span class="chip proj gone" title="No longer on the board">' + esc(n) + '</span>';
        var k = projColor(n);
        return '<button type="button" class="chip proj" data-act="goproj" data-p="' + esc(n) + '"' + (k ? ' style="--pc:' + pcVar(k) + '"' : '') +
          ' title="Show ' + esc(n) + ' on the board">' + esc(n) + '</button>';
      }).join('') + '</span></div>';
    }
    var onBoard = itemsLinking(s.id), arch = archivedLinking(s.id);
    h += '<div class="sd-row sd-used"><span class="sd-lab">Used for</span><button type="button" class="btn sm" data-act="linkitem" aria-haspopup="dialog" aria-expanded="false">Link to item</button></div>';
    if (!onBoard.length && !arch.length) {
      h += '<p class="sd-none">Not linked to any items yet.</p>';
    } else {
      h += '<ul class="uf-list">' + onBoard.map(function (i) {
        var st = i.status || 'open';
        return '<li class="uf" data-id="' + esc(i.id) + '"><button type="button" class="uf-open" data-act="openitem" title="Open this item">' + esc(i.title) + '</button>' +
          (i.project ? projChip(i.project) + stageChip(itemStage(i), 'Stage') : '') +
          '<span class="pill static ' + st + '">' + SLAB[st] + '</span>' +
          '<button type="button" class="uf-rm" data-act="unlink" aria-label="Unlink ' + esc(i.title) + '" title="Unlink">&times;</button></li>';
      }).join('') + arch.map(function (i) {
        var st = i.status || 'open';
        return '<li class="uf arch" data-id="' + esc(i.id) + '"><button type="button" class="uf-open" data-act="openarch" title="Open in the Archive">' + esc(i.title) + '</button>' +
          '<span class="uf-tag">Archived</span>' + (i.project ? archProjChip(i.project) : '') +
          '<span class="pill static ' + st + '">' + SLAB[st] + '</span></li>';
      }).join('') + '</ul>';
    }
    return h + '</div>';
  }

  function renderSnipDetail() {
    var s = snipById(selectedSnip);
    if (!s) {
      snipDetailEl.innerHTML = '<div class="sd-empty">' + ICON.code + '<p>' + (snippets.length ? 'Pick a snippet from the list.' : 'Your saved code will show up here.') + '</p></div>';
      return;
    }
    var lines = s.code.split('\n').length;
    var gutter = ''; for (var i = 1; i <= lines; i++) gutter += i + (i < lines ? '\n' : '');
    var nph = SnipVars.parse(s.code).length;
    var h = '<div class="sd-head">';
    h += '<button class="btn sm sd-back" data-act="back">' + ICON.back + 'All snippets</button>';
    h += '<div class="sd-title"><h2>' + esc(s.title) + '</h2><div class="sd-sub"><span class="lang">' + esc(LANG_LABEL[s.language] || s.language) + '</span>' +
      (nph ? '<span class="ph-count">' + nph + (nph === 1 ? ' placeholder' : ' placeholders') + '</span>' : '') +
      (s.type ? '<button class="stype" data-act="type" data-type="' + esc(s.type) + '" title="Show only ' + esc(s.type) + ' snippets">' + esc(s.type) + '</button>' : '') +
      s.tags.map(function (t) { return '<button class="stag" data-act="tag" data-tag="' + esc(t) + '">#' + esc(t) + '</button>'; }).join('') + '</div></div>';
    h += '<div class="sd-acts"><button class="btn sm primary" data-act="copy">' + ICON.copy + 'Copy</button>' +
      '<button class="btn sm" data-act="sedit">Edit</button><button class="btn sm danger" data-act="sdel" aria-label="Delete snippet">Delete</button></div>';
    h += '</div>';
    h += snipLinksHTML(s);
    if (s.description) h += '<p class="sd-desc">' + esc(s.description) + '</p>';
    h += '<div class="codebox"><div class="gutter" aria-hidden="true">' + gutter + '</div><pre><code class="hljs">' + highlightSnip(s.code, s.language) + '</code></pre></div>';
    snipDetailEl.innerHTML = h;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('Copy failed')); }
      catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  function copySnippet(s, text, values) {
    return copyText(text).then(function () {
      if (values) savePhValues(s.id, values);
      Crew.react('blipo', 'cheer'); Crew.refresh(); toast('Copied “' + s.title + '”', true);
      return true;
    }, function () { toast('Could not copy. Select the code manually.'); return false; });
  }

  /* Placeholder values are remembered per snippet, in this browser only. */
  function readPhValues(id) {
    try {
      var v = JSON.parse(localStorage.getItem('triage.ph.' + id));
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (_) { return {}; }
  }
  function savePhValues(id, values) {
    try {
      var out = {};
      Object.keys(values).forEach(function (k) { if (values[k]) out[k] = String(values[k]).slice(0, 2000); });
      localStorage.setItem('triage.ph.' + id, JSON.stringify(out));
    } catch (_) {}
  }

  /* "Fill in placeholders" window shown when copying a snippet that has {{placeholders}}. */
  var phBg = document.getElementById('phBg');
  var phFields = document.getElementById('phFields');
  var phSnip = null, phList = [], phReturnFocus = null;
  function askPlaceholders(s) {
    if (phSnip) closePh();
    phSnip = s; phList = SnipVars.parse(s.code);
    var saved = readPhValues(s.id);
    phFields.innerHTML = phList.map(function (p, i) {
      var v = typeof saved[p.name] === 'string' && saved[p.name] ? saved[p.name] : (p.def || '');
      return '<div class="fld"><label for="phIn' + i + '">' + esc(p.name) + '</label>' +
        '<input id="phIn' + i + '" autocomplete="off" maxlength="2000" value="' + esc(v) + '"' +
        (p.def ? ' placeholder="' + esc(p.def) + '"' : '') + '></div>';
    }).join('');
    phReturnFocus = document.activeElement;
    phBg.classList.add('open');
    var first = phFields.querySelector('input');
    if (first) { first.focus(); first.select(); }
  }
  function closePh() {
    if (!phSnip) return false;
    phSnip = null;
    phBg.classList.remove('open');
    if (phReturnFocus && document.contains(phReturnFocus)) phReturnFocus.focus({ preventScroll: true });
    return true;
  }
  function submitPh(asIs) {
    var s = phSnip; if (!s) return;
    var values = {};
    phList.forEach(function (p, i) { values[p.name] = phFields.querySelector('#phIn' + i).value; });
    closePh();
    if (asIs) copySnippet(s, s.code, null);
    else copySnippet(s, SnipVars.fill(s.code, values), values);
  }
  document.getElementById('phOk').addEventListener('click', function () { submitPh(false); });
  document.getElementById('phAsIs').addEventListener('click', function () { submitPh(true); });
  document.getElementById('phCancel').addEventListener('click', closePh);
  phBg.addEventListener('click', function (e) { if (e.target === phBg) closePh(); });
  phFields.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submitPh(false); }
  });

  libEl.addEventListener('click', function (e) {
    var item = e.target.closest('.sitem');
    if (item) {
      selectedSnip = item.dataset.sid;
      libEl.classList.add('show-detail');
      snipsEl.querySelectorAll('.sitem').forEach(function (b) { b.setAttribute('aria-selected', String(b === item)); });
      renderSnipDetail();
      snipDetailEl.scrollTop = 0;
      return;
    }
    var btn = e.target.closest('[data-act]'); if (!btn) return;
    var act = btn.dataset.act;
    if (act === 'back') { libEl.classList.remove('show-detail'); return; }
    var s = snipById(selectedSnip); if (!s) return;
    if (act === 'copy') {
      if (SnipVars.parse(s.code).length) askPlaceholders(s);
      else copySnippet(s, s.code, null);
    } else if (act === 'tag') {
      snipFilter.tag = btn.dataset.tag; renderSnippets();
    } else if (act === 'type') {
      snipFilter.type = btn.dataset.type; renderSnippets();
    } else if (act === 'goproj') {
      visitProject(btn.dataset.p);
      filters.prio = 'all'; filters.project = btn.dataset.p; filters.group = 'all';
      showPage('board'); render();
    } else if (act === 'openitem') {
      showPage('board'); openDetail(btn.closest('.uf').dataset.id);
    } else if (act === 'openarch') {
      showPage('archive'); openArchiveDetail(btn.closest('.uf').dataset.id);
    } else if (act === 'unlink') {
      unlinkSnippet(btn.closest('.uf').dataset.id, s.id);
    } else if (act === 'linkitem') {
      if (pk && pk.anchor === btn) return closePicker(true);
      linkItemPicker(btn, s.id);
    } else if (act === 'sedit') {
      openSnip(s);
    } else if (act === 'sdel') {
      var nl = itemsLinking(s.id).length + archivedLinking(s.id).length;
      var dmsg = '“' + s.title + '” will be removed from your code library.' +
        (nl ? ' It’s linked to ' + plural(nl, 'item', 'items') + '; those links will show as “Deleted snippet”.' : '');
      confirmDialog({ title: 'Delete this snippet?', message: dmsg }).then(function (ok) {
        if (ok) change({ t: 'snip.del', m: 'DELETE', u: '/api/snippets/' + encodeURIComponent(s.id), k: s.id, label: s.title });
      });
    }
  });

  var snipTypeSel = document.getElementById('snipType');
  var snipProjSel = document.getElementById('snipProj');
  snipTypeSel.addEventListener('change', function () { snipFilter.type = snipTypeSel.value; renderSnippets(); });
  snipProjSel.addEventListener('change', function () { snipFilter.project = snipProjSel.value; renderSnippets(); });
  document.getElementById('tagFilters').addEventListener('click', function (e) {
    var b = e.target.closest('.tagbtn'); if (!b) return;
    if (b.dataset.more) {
      if (pk && pk.anchor === b) return closePicker(true);
      var counts = {};
      snippets.forEach(function (s) { s.tags.forEach(function (x) { counts[x] = (counts[x] || 0) + 1; }); });
      var all = Object.keys(counts).sort(function (a, c) { return counts[c] - counts[a] || a.localeCompare(c); });
      openPicker(b, {
        label: 'Filter by tag', placeholder: 'Search tags…', empty: 'No tags match.',
        refocus: function () { return document.querySelector('#tagFilters [data-more]'); },
        rows: function (q) {
          return all.filter(function (x) { return !q || x.indexOf(q.replace(/^#/, '')) >= 0; }).map(function (x) {
            return { id: x, html: '<span class="pk-t">#' + esc(x) + '</span><span class="pk-sub">' + counts[x] + '</span>' };
          });
        },
        onPick: function (x) { snipFilter.tag = x; renderSnippets(); }
      });
      return;
    }
    snipFilter.tag = snipFilter.tag === b.dataset.tag ? 'all' : b.dataset.tag; // click again to clear
    renderSnippets();
  });
  document.getElementById('snipActive').addEventListener('click', function (e) {
    var b = e.target.closest('[data-clear]'); if (!b) return;
    var k = b.dataset.clear, tok = b.dataset.t;
    if (k === 'all' || k === 'type') snipFilter.type = 'all';
    if (k === 'all' || k === 'project') snipFilter.project = 'all';
    if (k === 'all' || k === 'tag') snipFilter.tag = 'all';
    if (k === 'all') snipFilter.q = '';
    else if (k === 'tok' || k === 'q') {
      // Take that part out of the search box; the rest of what was typed stays.
      var words = snipFilter.q.trim().split(/\s+/).filter(Boolean);
      snipFilter.q = words.filter(function (w) {
        var isTag = snipCtx.query.tags.indexOf(w.slice(1).toLowerCase()) >= 0 && w.charAt(0) === '#';
        return k === 'tok' ? w.slice(1).toLowerCase() !== tok || w.charAt(0) !== '#' : isTag;
      }).join(' ');
    }
    searchEl.value = snipFilter.q;
    renderSnippets();
  });

  var searchEl = document.getElementById('snipSearch');
  searchEl.addEventListener('input', function () { snipFilter.q = searchEl.value; renderSnippets(); });

  function openSnip(s) {
    editingSnip = s ? s.id : null;
    document.getElementById('sTitle').textContent = s ? 'Edit snippet' : 'New snippet';
    sErr.textContent = '';
    document.getElementById('sTitleIn').value = s ? s.title : '';
    document.getElementById('sLang').value = s ? s.language : 'deluge';
    document.getElementById('sType').value = s ? (s.type || '') : (snipFilter.type !== 'all' ? snipFilter.type : '');
    document.getElementById('sTags').value = s ? s.tags.join(', ') : (snipFilter.tag !== 'all' ? snipFilter.tag : '');
    // A new snippet starts in the project being looked at.
    var dp = snipFilter.project !== 'all' ? snipFilter.project : (filters.project !== 'all' && board.projects.indexOf(filters.project) >= 0 ? filters.project : '');
    document.getElementById('sProjects').value = s ? projsOf(s).join(', ') : dp;
    document.getElementById('sDesc').value = s ? s.description : '';
    document.getElementById('sCode').value = s ? s.code : '';
    syncSelects();
    snipBg.classList.add('open');
    setTimeout(function () { document.getElementById('sTitleIn').focus(); }, 30);
  }
  function closeSnip() { snipBg.classList.remove('open'); editingSnip = null; }

  // "Used in": suggest the common places plus any custom ones already used.
  attachSuggest(document.getElementById('sType'), function () { return uniqueSorted(TYPE_PRESETS.concat(snipTypes())); });

  document.getElementById('snipAdd').addEventListener('click', function () { openSnip(null); });
  document.getElementById('sCancel').addEventListener('click', closeSnip);
  snipBg.addEventListener('click', function (e) { if (e.target === snipBg) closeSnip(); });

  // Tab key inserts two spaces in the code box instead of leaving it.
  document.getElementById('sCode').addEventListener('keydown', function (e) {
    if (e.key !== 'Tab' || e.shiftKey) return;
    e.preventDefault();
    var ta = e.target, a = ta.selectionStart, b = ta.selectionEnd;
    ta.value = ta.value.slice(0, a) + '  ' + ta.value.slice(b);
    ta.selectionStart = ta.selectionEnd = a + 2;
  });

  document.getElementById('sSave').addEventListener('click', function () {
    var title = document.getElementById('sTitleIn').value.trim();
    var code = document.getElementById('sCode').value;
    if (!title) { sErr.textContent = 'Give the snippet a title.'; document.getElementById('sTitleIn').focus(); return; }
    if (!code.trim()) { sErr.textContent = 'Paste some code.'; document.getElementById('sCode').focus(); return; }
    var payload = {
      title: title,
      language: document.getElementById('sLang').value,
      type: document.getElementById('sType').value.trim(),
      tags: document.getElementById('sTags').value,
      projects: snipProjects(document.getElementById('sProjects').value),
      description: document.getElementById('sDesc').value.trim(),
      code: code
    };
    if (editingSnip) {
      change({ t: 'snip.patch', m: 'PATCH', u: '/api/snippets/' + encodeURIComponent(editingSnip), b: payload, k: editingSnip, label: title });
    } else {
      // The id is made here so the new snippet can be shown (and changed) before it's saved.
      payload.id = snipSlug(title) + '-' + Math.random().toString(36).slice(2, 6);
      selectedSnip = payload.id;
      change({ t: 'snip.add', m: 'POST', u: '/api/snippets', b: payload, k: payload.id, label: title });
    }
    closeSnip();
  });

  /* ==========================================================
   * Archive
   * ========================================================== */
  var archListEl = document.getElementById('archList');
  var archBannerEl = document.getElementById('archBanner');
  var archSearch = document.getElementById('archSearch');
  var archProjSel = document.getElementById('archProj');
  var archGrpSel = document.getElementById('archGrp');
  var archStageSel = document.getElementById('archStage');
  var archDoneBtn = document.getElementById('archDone');

  // The displayed archive: my own plus each shared repo's (items tagged _src, only my time on them).
  function mergeArchive() {
    var a = ownArchive;
    archive = { items: (a.items || []).slice(), projects: (a.projects || []).slice() };
    ((ownBoard && ownBoard.shared) || []).forEach(function (s) {
      var sa = shared[s.repo] && shared[s.repo].archive; if (!sa) return;
      archive.items = archive.items.concat(sharedItems(s.repo, sa.items));
      (sa.projects || []).forEach(function (p) {
        if (!archive.projects.some(function (x) { return x.name === p.name; })) archive.projects.push(Object.assign({}, p, { _src: s.repo }));
      });
    });
    applyPending('arch'); // changes not saved yet stay on screen
  }

  function loadArchive() {
    archLoaded = true; // set up front so concurrent callers don't double-fetch
    return api('GET', '/api/archive').then(function (a) {
      writeCache('archive', a);
      ownArchive = a;
      fillSharedFromCache('archive');
      mergeArchive();
      renderArchive();
      if (page === 'timesheet') renderTimesheet();
      if (page === 'board') render(); // the project total counts archived time
      lwCheck();
      pullShared('archive', onSharedArchive);
    }).catch(function (e) {
      archLoaded = false; // try again next time the page is opened
      if (e.offline) {
        goOffline();
        if (archive) return; // keep what's on screen
        var copy = readCache('archive');
        if (copy) { ownArchive = copy; fillSharedFromCache('archive'); mergeArchive(); renderArchive(); if (page === 'timesheet') renderTimesheet(); return; }
      }
      archListEl.innerHTML = '<p class="empty">Could not load the archive.<br><br>' + esc(e.message) + '</p>';
    });
  }

  function oneStage(name, k) { var o = {}; o[name] = k; return o; }
  function oneColor(name, map) { var o = {}; if (map && map[name]) o[name] = map[name]; return o; }
  function closedRec(name) {
    var list = archive ? archive.projects : [];
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }
  function shortTitle(t) { return t.length > 40 ? t.slice(0, 39) + '…' : t; }

  // Move items off the board (any status). Undo sends them back.
  function archiveItemsNow(items) {
    var now = new Date().toISOString();
    var copies = items.map(function (i) { var c = clone(i); c.archivedAt = now; return c; });
    for (var n = 0; n < copies.length; n += 1000) { // the server takes up to 1000 at a time
      var part = copies.slice(n, n + 1000);
      change({ t: 'arch.add', m: 'POST', u: '/api/archive', b: { ids: part.map(function (i) { return i.id; }) }, k: part[0].id,
        label: part.length === 1 ? part[0].title : part.length + ' items', snap: { items: part, colors: {} } });
    }
    return copies;
  }
  function archiveOne(id) {
    // A timer running on it is logged first, so its time goes with it.
    withTimerStopped([id], function () {
      var it = itemById(id); if (!it) return;
      var copy = archiveItemsNow([it])[0];
      toast('“' + shortTitle(copy.title) + '” archived', false, function () {
        sendRestore([copy]);
        toast('Restored to the board', true);
      });
    });
  }
  function sendRestore(items) {
    var colors = {}, stages = {};
    if (archive) archive.projects.forEach(function (p) { if (p.color) colors[p.name] = p.color; if (p.stage) stages[p.name] = p.stage; });
    change({ t: 'arch.restore', m: 'POST', u: '/api/archive/restore', b: { ids: items.map(function (i) { return i.id; }) }, k: items[0].id,
      label: items.length === 1 ? items[0].title : items.length + ' items', snap: { items: items.map(clone), colors: colors, stages: stages } });
  }
  function restoreOne(id) {
    var it = archItemById(id); if (!it) return;
    var title = it.title;
    sendRestore([it]);
    toast('“' + shortTitle(title) + '” restored to the board', true);
  }

  archDoneBtn.addEventListener('click', function () {
    var items = board.items.filter(function (i) { return i.status === 'done' && inScope(i); });
    var n = items.length; if (!n) return;
    var parts = [];
    if (filters.prio !== 'all') parts.push(PLAB[filters.prio] + ' priority');
    if (filters.project !== 'all') parts.push(filters.project);
    if (filters.group !== 'all') parts.push(filters.group);
    if (filters.q.trim()) parts.push('“' + filters.q.trim() + '”');
    var msg = (parts.length ? 'Done items in ' + parts.join(' · ') : 'All done items') + ' will move to the Archive, where you can restore them.';
    confirmDialog({ title: 'Archive ' + n + ' done item' + (n === 1 ? '' : 's') + '?', message: msg, ok: 'Archive', plain: true }).then(function (ok) {
      if (!ok) return;
      withTimerStopped(items.map(function (i) { return i.id; }), function () {
        archiveItemsNow(items);
        toast(n + ' item' + (n === 1 ? '' : 's') + ' archived', true);
      });
    });
  });

  function archProjName(it) { return it.project || '(no project)'; }
  function archProjChip(name) {
    var k = projColor(name), rec = closedRec(name);
    if (!k && rec && PROJ_COLORS.some(function (c) { return c.k && c.k === rec.color; })) k = rec.color;
    return projChip(name, k);
  }
  // An archived item's stage: its own, or its closed project's.
  function archStage(it) {
    if (stageIdx(it.stage) >= 0) return it.stage;
    var rec = it.project && closedRec(it.project);
    return rec && stageIdx(rec.stage) >= 0 ? rec.stage : '';
  }
  function archMatches(it) {
    if (archFilter.stage !== 'all' && archStage(it) !== archFilter.stage) return false;
    if (archFilter.project !== 'all' && archProjName(it) !== archFilter.project) return false;
    if (archFilter.group !== 'all' && !groupsOf(it).some(function (g) { return sameText(g, archFilter.group); })) return false;
    var q = archFilter.q.trim().toLowerCase();
    if (!q) return true;
    var hay = [it.title, it.note, it.group, it.project].concat((it.subtasks || []).map(function (x) { return x.text; })).join('\n').toLowerCase();
    return q.split(/\s+/).every(function (t) { return hay.indexOf(t) >= 0; });
  }
  function setOptions(sel, opts, value) {
    sel.innerHTML = opts.map(function (o) { return '<option value="' + esc(o.v) + '">' + esc(o.t) + '</option>'; }).join('');
    sel.value = value; syncSelect(sel);
  }

  function renderArchive() {
    if (!archive) { archListEl.innerHTML = '<p class="empty">Loading…</p>'; return; }
    var items = archive.items.filter(function (it) { return !agentHides(it); });
    renderAgentSwitch(document.getElementById('archAgSw'), archive.items, archFilter.project);
    var nf = ['project', 'stage', 'group'].filter(function (k) { return archFilter[k] !== 'all'; }).length;
    document.getElementById('archFilters').textContent = nf ? 'Filters · ' + nf : 'Filters';

    var names = [];
    items.forEach(function (it) { var n = archProjName(it); if (names.indexOf(n) < 0) names.push(n); });
    archive.projects.forEach(function (p) { if (names.indexOf(p.name) < 0) names.push(p.name); });
    names.sort(function (a, b) { return a.localeCompare(b); });
    if (archFilter.project !== 'all' && names.indexOf(archFilter.project) < 0) archFilter.project = 'all';
    setOptions(archProjSel, [{ v: 'all', t: 'All projects' }].concat(names.map(function (n) {
      var r = closedRec(n), d = r && fmtDate(r.closedAt);
      return { v: n, t: r ? n + ' · closed' + (d ? ' ' + d : '') : n };
    })), archFilter.project);

    setOptions(archStageSel, [{ v: 'all', t: 'All stages' }].concat(STAGES.map(function (s) { return { v: s.k, t: s.name }; })), archFilter.stage);

    var groups = [];
    items.forEach(function (it) {
      if (archFilter.project !== 'all' && archProjName(it) !== archFilter.project) return;
      groupsOf(it).forEach(function (g) { if (!groups.some(function (x) { return sameText(x, g); })) groups.push(g); });
    });
    groups.sort(function (a, b) { return a.localeCompare(b); });
    if (archFilter.group !== 'all' && !groups.some(function (g) { return sameText(g, archFilter.group); })) archFilter.group = 'all';
    setOptions(archGrpSel, [{ v: 'all', t: 'All groups' }].concat(groups.map(function (g) { return { v: g, t: g }; })), archFilter.group);

    var rec = archFilter.project !== 'all' ? closedRec(archFilter.project) : null;
    if (rec) {
      var cn = items.filter(function (it) { return archProjName(it) === rec.name; }).length, cd = fmtDate(rec.closedAt);
      archBannerEl.innerHTML = '<div class="arch-banner"><p><b>' + esc(rec.name) + '</b> was closed' + (cd ? ' on ' + cd : '') + ' · ' + cn + ' item' + (cn === 1 ? '' : 's') +
        '</p><button type="button" class="btn sm primary" data-act="reopen">Reopen project</button></div>';
    } else {
      archBannerEl.innerHTML = '';
    }

    var vis = items.filter(archMatches).sort(function (a, b) { return String(b.archivedAt || '').localeCompare(String(a.archivedAt || '')); });
    if (!items.length) {
      archListEl.innerHTML = '<p class="empty">Nothing archived yet. Done items you archive will show here.</p>';
    } else if (!vis.length) {
      archListEl.innerHTML = '<p class="empty">No matches</p>';
    } else {
      archListEl.innerHTML = '<ul class="arch-items">' + vis.map(archRowHTML).join('') + '</ul>';
    }
    if (detailArchId) renderArchiveDetail();
  }

  function archRowHTML(it) {
    var st = it.status || 'open';
    var h = '<li class="arch-row" data-id="' + esc(it.id) + '"><div class="arch-main">';
    h += '<button type="button" class="arch-title" data-act="open">' + esc(it.title) + '</button>';
    h += '<div class="meta"><span class="pill static ' + st + '">' + SLAB[st] + '</span>';
    if (it.project) h += archProjChip(it.project);
    h += agentChip(it);
    if (archStage(it)) h += stageChip(archStage(it), 'Stage');
    groupsOf(it).forEach(function (g) { h += '<span class="chip">' + esc(g) + '</span>'; });
    var steps = it.subtasks || [];
    if (steps.length) {
      var sd = stepsDone(it), label = sd + ' of ' + steps.length + ' steps done';
      h += '<span class="steps' + (sd === steps.length ? ' all' : '') + '" title="' + label + '" aria-label="' + label + '">' + ICON.steps + sd + '/' + steps.length + '</span>';
    }
    h += '</div>';
    var dates = [];
    if (fmtDate(it.doneAt)) dates.push('Done ' + fmtDate(it.doneAt));
    if (fmtDate(it.archivedAt)) dates.push('Archived ' + fmtDate(it.archivedAt));
    h += '<div class="arch-foot"><p class="arch-dates">' + dates.join(' · ') + '</p>' +
      '<button type="button" class="btn sm" data-act="restore" aria-label="Restore: ' + esc(it.title) + '">Restore</button></div></div></li>';
    return h;
  }

  archListEl.addEventListener('click', function (e) {
    var row = e.target.closest('.arch-row'); if (!row) return;
    var btn = e.target.closest('[data-act]');
    if (btn && btn.dataset.act === 'restore') restoreOne(row.dataset.id);
    else openArchiveDetail(row.dataset.id);
  });
  archBannerEl.addEventListener('click', function (e) {
    if (!e.target.closest('[data-act="reopen"]')) return;
    var name = archFilter.project, rec = closedRec(name); if (!rec) return;
    var items = archive.items.filter(function (it) { return archProjName(it) === name; });
    var n = items.length, colors = {}, stages = {};
    if (rec.color) colors[name] = rec.color;
    if (rec.stage) stages[name] = rec.stage;
    confirmDialog({ title: 'Reopen ' + name + '?', message: 'The project and its ' + n + ' item' + (n === 1 ? '' : 's') + ' go back on the board.', ok: 'Reopen', plain: true }).then(function (ok) {
      if (!ok) return;
      archFilter.project = 'all'; archFilter.group = 'all';
      change({ t: 'proj.reopen', m: 'POST', u: '/api/projects/' + encodeURIComponent(name) + '/reopen', k: name, label: name,
        snap: { items: items.map(clone), colors: colors, stages: stages } });
      toast(name + ' reopened', true);
    });
  });
  archSearch.addEventListener('input', function () { archFilter.q = archSearch.value; renderArchive(); });
  archSearch.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && archSearch.value) { e.stopPropagation(); archSearch.value = ''; archFilter.q = ''; renderArchive(); }
  });
  document.getElementById('archFilters').addEventListener('click', function () {
    var on = document.querySelector('.arch-filters').classList.toggle('fopen');
    this.setAttribute('aria-expanded', String(on));
  });
  archProjSel.addEventListener('change', function () { archFilter.project = archProjSel.value; renderArchive(); });
  archStageSel.addEventListener('change', function () { archFilter.stage = archStageSel.value; renderArchive(); });
  archGrpSel.addEventListener('change', function () { archFilter.group = archGrpSel.value; renderArchive(); });

  // Read-only look at an archived item, in the same popup as board items.
  function openArchiveDetail(id) {
    detailId = null; detailArchId = id;
    renderArchiveDetail();
    detailBg.classList.add('open');
    setTimeout(function () { var b = detailEl.querySelector('[data-dact="close"]'); if (b) b.focus(); }, 30);
  }
  function renderArchiveDetail() {
    var it = archItemById(detailArchId);
    if (!it) { closeDetail(); return; }
    var st = it.status || 'open', pr = it.prio || 'medium', steps = it.subtasks || [], sd = stepsDone(it);
    detailEl.className = 'modal detail ' + pr;
    var h = '<div class="d-top"><div class="d-crumbs"><span class="d-prio">' + PLAB[pr] + '</span>';
    if (it.project) h += archProjChip(it.project);
    if (archStage(it)) h += stageChip(archStage(it), 'Stage');
    groupsOf(it).forEach(function (g) { h += '<span class="chip">' + esc(g) + '</span>'; });
    h += '</div><h2 id="dTitle">' + esc(it.title) + '</h2></div><div class="d-body">';
    h += '<div class="d-section"><p class="d-label">Status</p><span class="pill static ' + st + '">' + SLAB[st] + '</span></div>';
    h += '<div class="d-section"><p class="d-label">Description</p>' +
      (it.note ? '<p class="d-note">' + esc(it.note) + '</p>' : '<p class="d-note muted">No description.</p>') + '</div>';
    if (steps.length) {
      h += '<div class="d-section"><div class="d-labelrow"><p class="d-label">Checklist</p><span class="sub-count">' + sd + ' of ' + steps.length + '</span></div>' +
        '<ul class="sub-list">' + steps.map(function (x) {
          return '<li class="sub' + (x.done ? ' done' : '') + '"><input type="checkbox" class="sub-cb" disabled' + (x.done ? ' checked' : '') +
            ' aria-label="' + (x.done ? 'Done' : 'Not done') + ': ' + esc(x.text) + '"><span class="sub-ro">' + esc(x.text) + '</span></li>';
        }).join('') + '</ul></div>';
    }
    if ((it.time || []).length) {
      h += '<div class="d-section"><div class="d-labelrow"><p class="d-label">Time</p><span class="sub-count">' + TU.fmtMins(timeTotal(it)) + ' total</span></div>' +
        '<ul class="te-list">' + sortedTime(it).map(function (x) {
          return '<li class="te"><span class="te-main ro"><span class="te-day">' + TU.dayLabel(x.day) + '</span><span class="te-dur">' + TU.fmtMins(x.mins) + '</span>' +
            (x.note ? '<span class="te-note">' + esc(x.note) + '</span>' : '') + '</span></li>';
        }).join('') + '</ul></div>';
    }
    h += datesHTML(it) + '</div>';
    h += '<div class="d-foot"><span class="grow"></span><button class="btn sm" data-dact="close">Close</button>' +
      '<button class="btn sm primary" data-dact="restore">Restore</button></div>';
    var prev = detailEl.querySelector('.d-body');
    var scroll = prev ? prev.scrollTop : 0;
    detailEl.innerHTML = h;
    var body = detailEl.querySelector('.d-body'); if (body && scroll) body.scrollTop = scroll;
  }

  /* ==========================================================
   * Timesheet: one week (Mon-Sun) of logged time
   * ========================================================== */
  var tsWeek = TU.weekStart(new Date());   // Monday of the week shown
  var tsProject = 'all';
  var tsExact = pref('tb-ts-exact', '') === '1';   // false: each item's day and category rounded to 15 minutes
  var tsBodyEl = document.getElementById('tsBody');
  var tsProjSel = document.getElementById('tsProj');
  var tsCopyBtn = document.getElementById('tsCopy');
  var tsCsvBtn = document.getElementById('tsCsv');
  var tsThisBtn = document.getElementById('tsThis');
  var tsExactBtn = document.getElementById('tsExact');
  var tsMoreBtn = document.getElementById('tsMore');
  var tsPhTop = document.getElementById('tsPhTop');
  var tsDay = null;      // phone: 0-6 = Mon..Sun, 7 = whole week, null = today (this week) or the week
  var tsOpenRows = {};   // phone: item ids whose entries are open
  document.getElementById('tsPrev').innerHTML = ICON.chevl;
  document.getElementById('tsNext').innerHTML = ICON.chevr;
  tsCopyBtn.innerHTML = ICON.copy + '<span>Copy</span>';
  tsCsvBtn.innerHTML = ICON.down + '<span class="lab-long">Download CSV</span><span class="lab-short">CSV</span>';
  tsMoreBtn.innerHTML = ICON.dots;
  tsCopyBtn.setAttribute('aria-label', 'Copy'); tsCsvBtn.setAttribute('aria-label', 'Download CSV'); // (the ⋯ button is the only icon-only one on a phone)

  function tsNoProj(p) { return p === '(no project)' ? '' : p; }

  // Board items, then archived ones that aren't on the board (mid-move copies).
  function tsItems() {
    var seen = {}, out = [];
    board.items.forEach(function (it) { seen[it.id] = 1; out.push({ it: it, archived: false }); });
    if (archive) archive.items.forEach(function (it) { if (!seen[it.id]) { seen[it.id] = 1; out.push({ it: it, archived: true }); } });
    return out;
  }
  function tsProjectNames() {
    var names = [];
    tsItems().forEach(function (x) { var n = x.it.project || '(no project)'; if (names.indexOf(n) < 0) names.push(n); });
    return names.sort(function (a, b) { return a.localeCompare(b); });
  }
  // The week's rows (one per item with time that week, grouped by project) and the flat entry list.
  function tsData() {
    var days = [], i;
    for (i = 0; i < 7; i++) days.push(TU.addDays(tsWeek, i));
    var rows = [], entries = [];
    tsItems().forEach(function (x) {
      var proj = x.it.project || '(no project)';
      if (tsProject !== 'all' && proj !== tsProject) return;
      var row = null;
      (x.it.time || []).forEach(function (e) {
        var di = days.indexOf(e.day); if (di < 0) return;
        if (!row) row = { it: x.it, archived: x.archived, project: proj, cells: [0, 0, 0, 0, 0, 0, 0], ents: [[], [], [], [], [], [], []], total: 0 };
        row.ents[di].push(e);
        entries.push({ day: e.day, id: x.it.id, project: proj, title: x.it.title || '', cat: TU.catOf(e), mins: e.mins, rounded: 0, note: e.note || '', start: e.start || '' });
      });
      if (row) {
        row.ents.forEach(function (es, k) {
          row.cells[k] = tsExact ? es.reduce(function (n, e) { return n + e.mins; }, 0) : TU.dayRound(es);
          row.total += row.cells[k];
        });
        rows.push(row);
      }
    });
    var order = projectOrder();
    function rank(n) { var k = order.indexOf(n); return k < 0 ? 1e6 : k; }
    rows.sort(function (a, b) {
      return rank(a.project) - rank(b.project) || a.project.localeCompare(b.project) || String(a.it.title).localeCompare(String(b.it.title));
    });
    entries.sort(function (a, b) {
      return a.day.localeCompare(b.day) || a.project.localeCompare(b.project) || a.title.localeCompare(b.title) || a.start.localeCompare(b.start);
    });
    // rounded: the item's day-and-category total, rounded once, on that group's last entry (the others get 0)
    var sums = {}, last = {};
    entries.forEach(function (e, n) { var k = e.day + '\n' + e.id + '\n' + e.cat; sums[k] = (sums[k] || 0) + e.mins; last[k] = n; });
    Object.keys(last).forEach(function (k) { entries[last[k]].rounded = TU.roundQ(sums[k]); });
    var groups = [];
    rows.forEach(function (r) {
      var g = groups[groups.length - 1];
      // g.r: the day totals rounded as Sprints bills whatever the Exact toggle says (what a company-system tick stores); g.old: the old per-entry rounding
      if (!g || g.project !== r.project) { g = { project: r.project, rows: [], cells: [0, 0, 0, 0, 0, 0, 0], r: [0, 0, 0, 0, 0, 0, 0], old: [0, 0, 0, 0, 0, 0, 0], total: 0 }; groups.push(g); }
      g.rows.push(r);
      r.cells.forEach(function (v, k) { g.cells[k] += v; });
      r.ents.forEach(function (es, k) { g.r[k] += TU.dayRound(es); es.forEach(function (e) { g.old[k] += TU.roundUp15(e.mins); }); });
      g.total += r.total;
    });
    var dayTotals = [0, 0, 0, 0, 0, 0, 0], week = 0;
    groups.forEach(function (g) { g.cells.forEach(function (v, k) { dayTotals[k] += v; }); week += g.total; });
    // Mon-Fri, plus any weekend day that has time (index into days)
    var cols = [0, 1, 2, 3, 4];
    if (dayTotals[5]) cols.push(5);
    if (dayTotals[6]) cols.push(6);
    return { days: days, cols: cols, rows: rows, groups: groups, entries: entries, dayTotals: dayTotals, week: week };
  }

  /* ---------- Hoot's health: this week's bars (Mon..today), whatever week is shown ---------- */
  var HEART = ['.KK.KK.', 'KRWKRRK', 'KRRRRRK', 'KRRRRRK', '.KRRRK.', '..KRK..', '...K...'];
  var DROP = ['...K...', '..KBK..', '.KBBBK.', 'KBWBBBK', 'KBBBBBK', '.KBBBK.', '..KKK..'];
  var BARS = {
    heart: { rows: HEART, name: 'Hearts', col: { K: '#3b0712', R: '#f43f5e', W: '#fecdd3' } },
    drop: { rows: DROP, name: 'Droplets', col: { K: '#0b2447', B: '#38bdf8', W: '#e0f2fe' } }
  };
  // Five 7x7 icons, 1px apart, two halves each; they empty from the right. One path per colour.
  function barSVG(kind, halves) {
    var d = BARS[kind], paths = {};
    for (var i = 0; i < 5; i++) {
      var st = halves >= 2 * i + 2 ? 2 : halves === 2 * i + 1 ? 1 : 0;
      d.rows.forEach(function (row, y) {
        row.split('').forEach(function (ch, x) {
          if (ch === '.') return;
          var c = ch === 'K' || st === 2 || (st === 1 && x <= 3) ? ch : 'E';
          (paths[c] = paths[c] || []).push('M' + (i * 8 + x) + ' ' + y + 'h1v1h-1z');
        });
      });
    }
    return '<svg viewBox="0 0 39 7" width="156" height="28" shape-rendering="crispEdges" role="img" aria-label="' + d.name + ' ' + halves / 2 + ' of 5">' +
      Object.keys(paths).map(function (c) { return '<path style="fill:' + (c === 'E' ? 'var(--ts-empty)' : d.col[c]) + '" d="' + paths[c].join('') + '"/>'; }).join('') + '</svg>';
  }
  // The board's minutes per day, counted like the Timesheet's day totals (archive too, In-house included).
  function tsBoardMins() {
    var m = {};
    tsItems().forEach(function (x) {
      var byDay = {};
      (x.it.time || []).forEach(function (e) { (byDay[e.day] = byDay[e.day] || []).push(e); });
      Object.keys(byDay).forEach(function (day) {
        m[day] = (m[day] || 0) + (tsExact ? byDay[day].reduce(function (n, e) { return n + e.mins; }, 0) : TU.dayRound(byDay[day]));
      });
    });
    return m;
  }
  // True when the bar has dropped since it was last shown here (remembered per browser).
  function tsDropped(key, halves) {
    var k = 'tb-health-' + key, prev = pref(k, '');
    setPref(k, String(halves));
    return prev !== '' && +prev > halves;
  }
  function tsHealthHTML(hl) {
    function bar(kind, label, b) {
      var flash = archLoaded && tsDropped(kind, b.halves); // not before the archive's time is in, or it would flash on every visit
      return '<div class="ts-bar"><span class="ts-bar-lab">' + label + '</span><span class="ts-bar-ico' + (flash ? ' flash' : '') + (b.halves <= 2 ? ' shake' : '') + '">' + barSVG(kind, b.halves) +
        '</span></div>';
    }
    return '<div class="ts-hbars">' + bar('drop', 'Board time', hl.board) + bar('heart', 'Company log', hl.log) + '</div>';
  }

  // Company-system ticks: { day: { project: mins } }. Hearts count every tick, shown or not.
  function coMins() {
    var m = {};
    Object.keys(board.coTicks || {}).forEach(function (day) {
      Object.keys(board.coTicks[day]).forEach(function (p) { m[day] = (m[day] || 0) + board.coTicks[day][p]; });
    });
    return m;
  }
  function setDaysOff(days, kind) {
    change({ t: 'off.set', m: 'PUT', u: '/api/days-off', b: { days: days, kind: kind }, k: days[0], label: 'Days off' });
    if (acctBg.classList.contains('open')) renderAccount();
    if (doBg.classList.contains('open')) renderDaysOff();
  }
  function coTick(day, project, mins) {
    change({ t: 'co.tick', m: 'PUT', u: '/api/co-ticks/' + day, b: { project: project, mins: mins }, k: day, label: 'Company system tick' });
  }
  // Ticking stores the day's rounded total; a stale tick (the total moved since) re-ticks with the new one.
  tsBodyEl.addEventListener('change', function (e) {
    var inp = e.target.closest('.ts-tick-in'); if (!inp) return;
    var day = inp.dataset.day, project = inp.dataset.project, cur = 0, old = 0;
    var d = tsData(), di = d.days.indexOf(day);
    d.groups.forEach(function (g) { if (g.project === project) cur = g.r[di]; });
    d.groups.forEach(function (g) { if (g.project === project) old = g.old[di]; });
    var stored = ((board.coTicks || {})[day] || {})[project] || 0;
    coTick(day, project, cur && (inp.checked || (stored && stored !== cur && stored !== old)) ? cur : 0);
  });

  // The company-system tick for a project on a day (table and phone list share it).
  function tsTickHTML(g, di, day) {
    var cur = g.r[di], t = ((board.coTicks || {})[day] || {})[g.project] || 0;
    var stale = t && t !== cur && t !== g.old[di]; // a tick whose day now shows another total (even 0) stays, flagged
    return cur || t ? '<label class="ts-tick' + (stale ? ' stale' : '') + '"' + (stale ? ' title="Logged ' + TU.fmtMins(t) + ', now ' + (cur ? TU.fmtMins(cur) : '0m') + ' — tick again to update"' : '') +
      '><input type="checkbox" class="ts-tick-in" data-day="' + day + '" data-project="' + esc(g.project) + '"' + (t ? ' checked' : '') +
      ' aria-label="' + esc(g.project) + ' ' + TU.dowFull(day) + ' logged in company system"><span aria-hidden="true">Logged</span></label>' : '';
  }
  function tsOffCls(day) { var o = TU.dayOff(day, board.daysOff); return o ? ' ts-off ts-off-' + o.kind : ''; }
  function tsOffAttr(day) { var c = tsOffCls(day); return c ? ' class="' + c.trim() + '"' : ''; }
  function tsCell(v) { return v ? TU.fmtMins(v) : '<span class="ts-nil" aria-label="nothing">–</span>'; }

  /* Hoot's patch fills the gap between the title and the bars when the header is wide (Crew.patchWide), else sits under the title at 200px.
     The first paint is 200px; the width the browser then gives it is measured and the patch redrawn once at that width. */
  var hootMood = 'idle', hootW = 0;
  function renderHoot() {
    var hootEl = document.getElementById('tsHoot'), hero = hootEl.parentNode;
    hootEl.classList.toggle('wide', Crew.patchWide(hero.clientWidth));
    Crew.setBuddy(unitsOn && myUnit && !roaming() ? myUnit.char : null); // his unit's character walks with him on the wide patch, unless it's out roaming
    hootEl.innerHTML = Crew.patchHTML(hootMood, hootW || 200);
    var w = Crew.layout(hootEl.clientWidth).w;
    if (hootEl.clientWidth && w !== (hootW || 200)) { hootEl.innerHTML = Crew.patchHTML(hootMood, w); }
    hootW = hootEl.clientWidth ? w : hootW;
    Crew.walk(hootEl);
  }
  if (window.ResizeObserver) new ResizeObserver(function () {
    var hootEl = document.getElementById('tsHoot');
    if (hootEl.parentNode.clientWidth && hootEl.innerHTML && (Crew.patchWide(hootEl.parentNode.clientWidth) !== hootEl.classList.contains('wide') || Crew.layout(hootEl.clientWidth).w !== hootW)) renderHoot();
  }).observe(document.getElementById('tsHoot').parentNode);

  /* ---------- phone (<= 700px): the same data as a day strip and a list; CSS shows one or the other ---------- */
  function tsMinsOr(v) { return v ? TU.fmtMins(v) : '–'; }
  function tsPhTopHTML(d, today, sel) {
    var cur = tsWeek === TU.weekStart(new Date());
    var h = '<div class="tsp-week"><button type="button" class="tsp-ib" data-tsp="prev" aria-label="Previous week">' + ICON.chevl + '</button>' +
      '<button type="button" class="tsp-wk" data-tsp="this"' + (cur ? ' disabled' : ' title="Go to this week"') + '><b>' + (cur ? 'This week' : 'Week of ' + TU.dayLabel(tsWeek)) + '</b><span>' +
      esc(document.getElementById('tsRange').textContent) + ' · ' + tsMinsOr(d.week) + '</span></button>' +
      '<button type="button" class="tsp-ib" data-tsp="next" aria-label="Next week">' + ICON.chevr + '</button></div>' +
      '<div class="tsp-days" role="group" aria-label="Day">';
    function chip(label, mins, i, isToday, off) {
      return '<button type="button" class="tsp-day' + (isToday ? ' today' : '') + (off ? ' ts-off ts-off-' + off.kind : '') + '" data-day="' + i + '" aria-pressed="' + (sel === i) + '"' +
        (off ? ' title="' + esc(off.name) + '"' : '') + '><span>' + label + '</span><b>' + tsMinsOr(mins).replace(' ', '') + '</b>' + (off ? '<i class="tsp-off">Off</i>' : '') + '</button>';
    }
    d.days.forEach(function (day, i) { h += chip(TU.dowShort(day), d.dayTotals[i], i, day === today, TU.dayOff(day, board.daysOff)); });
    return h + chip('Week', d.week, 7) + '</div>';
  }
  function tsPhListHTML(d, today, sel) {
    var wk = sel === 7, day = d.days[sel], any = false;
    var h = '<div class="tsp-list"><p class="tsp-head"><b>' + (wk ? 'Whole week' : (day === today ? 'Today · ' : '') + TU.dayLabel(day) + (TU.dayOff(day, board.daysOff) ? ' · ' + esc(TU.dayOff(day, board.daysOff).name) : '')) + '</b><span>' +
      (tsExact ? 'Exact times' : 'Rounded to 15 min') + '</span></p>';
    d.groups.forEach(function (g) {
      var gt = wk ? g.total : g.cells[sel]; if (!gt) return;
      any = true;
      var k = projColor(g.project);
      h += '<div class="tsp-grp"><div class="tsp-gh"><span class="tsp-dot"' + (k ? ' style="--pc:' + pcDot(k) + '"' : '') + '></span><span class="tsp-gn">' + esc(g.project) + '</span>' +
        (wk ? '' : tsTickHTML(g, sel, day)) + '<b>' + TU.fmtMins(gt) + '</b></div>';
      g.rows.forEach(function (r) {
        var v = wk ? r.total : r.cells[sel]; if (!v) return;
        var open = !!tsOpenRows[r.it.id];
        h += '<div class="tsp-item"><button type="button" class="tsp-row" data-id="' + esc(r.it.id) + '" aria-expanded="' + open + '"><span class="tsp-t">' + esc(r.it.title) +
          (r.archived ? '<span class="uf-tag" title="This item is in the Archive">Archived</span>' : '') + '</span><b>' + TU.fmtMins(v) + '</b></button><div class="tsp-ents"' + (open ? '' : ' hidden') + '>';
        r.ents.forEach(function (es, di) {
          if (!wk && di !== sel) return;
          es.slice().sort(function (a, b) { return String(a.start || '').localeCompare(String(b.start || '')); }).forEach(function (en) {
            h += '<div class="tsp-ent"><span class="tsp-ed">' + TU.dowShort(d.days[di]) + ' ' + (+d.days[di].slice(8)) + '</span><b>' + TU.fmtMins(en.mins) + '</b><span class="tsp-ec">' + esc(TU.catOf(en)) +
              (en.note ? ' · ' + esc(en.note) : '') + '</span></div>';
          });
        });
        h += '<button type="button" class="tsp-open" data-id="' + esc(r.it.id) + '" data-arch="' + (r.archived ? '1' : '') + '">Open item</button></div></div>';
      });
      h += '</div>';
    });
    return h + (any ? '' : '<p class="empty tsp-none">Nothing logged on ' + (wk ? 'this week' : TU.dowFull(day)) + '.</p>') + '</div>';
  }

  function renderTimesheet() {
    var d = tsData(), today = todayStr();
    // project filter
    var names = tsProjectNames();
    if (tsProject !== 'all' && names.indexOf(tsProject) < 0) tsProject = 'all';
    setOptions(tsProjSel, [{ v: 'all', t: 'All projects' }].concat(names.map(function (n) { return { v: n, t: n }; })), tsProject);
    // week controls
    var sun = TU.addDays(tsWeek, 6);
    document.getElementById('tsRange').textContent = TU.dayLabel(tsWeek) + ' – ' + TU.dayLabel(sun) + ' ' + sun.slice(0, 4);
    tsThisBtn.disabled = tsWeek === TU.weekStart(new Date());
    tsExactBtn.setAttribute('aria-checked', String(tsExact));
    tsCopyBtn.disabled = tsCsvBtn.disabled = !d.entries.length;
    // Hoot looks after the Timesheet
    var longRun = !!board.timer && timerMins(board.timer, Date.now()) > LONG_RUN_MINS;
    lwBanner();
    var hl = TU.weekHealth(today, tsBoardMins(), coMins(), board.daysOff);
    document.getElementById('tsHealth').innerHTML = Crew.enabled() ? tsHealthHTML(hl) : '';
    hootMood = Crew.timesheetMood(hl, longRun);
    renderHoot();
    var sel = tsDay == null ? (d.days.indexOf(today) < 0 ? 7 : d.days.indexOf(today)) : tsDay;
    tsPhTop.innerHTML = tsPhTopHTML(d, today, sel);

    if (!d.entries.length) {
      tsBodyEl.innerHTML = Crew.bubble('hoot', 'sleep', 52, 'Nothing logged this week.<br>Start a timer on a card, or add time from an item’s popup.');
      return;
    }
    var h = '<p class="ts-note">' + (tsExact ? 'Exact times, as logged.' : 'Each item\u2019s time per day and category is rounded to 15 minutes.') +
      ' Click a time to see its entries.</p>';
    h += '<div class="ts-scroll" tabindex="0" role="region" aria-label="Timesheet, ' + esc(document.getElementById('tsRange').textContent) + '"><table class="ts-table"><thead><tr><th scope="col" class="ts-name">Item</th>';
    d.cols.forEach(function (di) {
      var day = d.days[di];
      var off = TU.dayOff(day, board.daysOff), inner = '<span class="ts-dow">' + TU.dowShort(day) + '</span><span class="ts-dnum">' + (+day.slice(8)) + '</span>' +
        (off ? '<span class="ts-tag" title="' + esc(off.name) + '">' + esc(off.name) + '</span>' : '');
      h += '<th scope="col" class="ts-day' + (day === today ? ' today' : '') + tsOffCls(day) + '">' + (TU.isWeekday(day)
        ? '<button type="button" class="ts-dh" data-day="' + day + '" aria-haspopup="true" aria-expanded="false" title="Mark as a day off">' + inner + '</button>' : inner) + '</th>';
    });
    h += '<th scope="col" class="ts-tot">Total</th></tr></thead><tbody>';
    d.groups.forEach(function (g) {
      var k = projColor(g.project);
      var pc = k ? ' style="--pc:' + pcVar(k) + '"' : '';
      h += '<tr class="ts-proj"><th scope="row" class="ts-name"><span class="ts-pname"' + pc + '>' + esc(g.project) + '</span></th><td colspan="' + (d.cols.length + 1) + '"></td></tr>';
      g.rows.forEach(function (r) {
        h += '<tr class="ts-item' + (r.archived ? ' arch' : '') + '"><th scope="row" class="ts-name"><button type="button" class="ts-open" data-id="' + esc(r.it.id) + '" data-arch="' + (r.archived ? '1' : '') + '" title="Open this item">' + esc(r.it.title) + '</button>' +
          (r.archived ? '<span class="uf-tag" title="This item is in the Archive">Archived</span>' : '') + '</th>';
        d.cols.forEach(function (di) {
          var v = r.cells[di];
          h += '<td' + tsOffAttr(d.days[di]) + '>' + (v ? '<button type="button" class="ts-cell" data-id="' + esc(r.it.id) + '" data-di="' + di + '" aria-haspopup="true" aria-expanded="false" title="Show the entries">' + TU.fmtMins(v) + '</button>' : tsCell(0)) + '</td>';
        });
        h += '<td class="ts-tot">' + TU.fmtMins(r.total) + '</td></tr>';
      });
      h += '<tr class="ts-ptot"><th scope="row" class="ts-name"><span class="ts-pname"' + pc + '>' + esc(g.project) + ' total</span></th>';
      d.cols.forEach(function (di) {
        var v = g.cells[di];
        h += '<td' + tsOffAttr(d.days[di]) + '>' + tsTickHTML(g, di, d.days[di]) + (v ? TU.fmtMins(v) : '') + '</td>';
      });
      h += '<td class="ts-tot">' + TU.fmtMins(g.total) + '</td></tr>';
    });
    h += '</tbody><tfoot><tr><th scope="row" class="ts-name">Total</th>';
    d.cols.forEach(function (di) { var v = d.dayTotals[di]; h += '<td' + tsOffAttr(d.days[di]) + '>' + (v ? TU.fmtMins(v) : '') + '</td>'; });
    h += '<td class="ts-tot">' + TU.fmtMins(d.week) + '</td></tr></tfoot></table></div>';
    tsBodyEl.innerHTML = h + tsPhListHTML(d, today, sel);
  }

  function tsSetWeek(monday) { tsWeek = monday; tsDay = null; closePop(); renderTimesheet(); }

  /* ---------- last week's company logging: a window on the first open of the week, and a banner on the Timesheet ---------- */
  var LW_KEY = 'tb-lastweek-seen', lwBg = document.getElementById('lwBg'), lwOpen = false, lwTried = false, lwBack = null;
  var lwTsEl = document.getElementById('tsLast');
  function lwMon() { return TU.addDays(TU.weekStart(new Date()), -7); }
  function lwMissing() { return TU.missingLog(lwMon(), tsItems().map(function (x) { return x.it; }), board.coTicks); }
  // How last week ended: its Saturday makes all five workdays count. Happy or idle can't be right with time still unticked.
  function lwMood() {
    var m = Crew.timesheetMood(TU.weekHealth(TU.addDays(lwMon(), 5), tsBoardMins(), coMins(), board.daysOff), false);
    return m === 'happy' || m === 'idle' ? 'worried' : m;
  }
  function lwBanner() {
    var r = lwMissing(), mon = lwMon();
    lwTsEl.innerHTML = !r.total ? '' : '<div class="lw-banner">' + (Crew.enabled() ? Crew.svg('hoot', lwMood(), 28, true) : '') + '<span>Last week: <b>' + TU.fmtMins(r.total) +
      '</b> isn’t logged with the company yet.</span>' + (tsWeek === mon ? '' : '<button type="button" class="lw-link" id="lwShow">Show last week</button>') + '</div>';
  }
  lwTsEl.addEventListener('click', function (e) { if (e.target.closest('#lwShow')) tsSetWeek(lwMon()); });
  // Once per week, after the board and the archive (its time counts) are in, and not on top of another window or the sign-in screen.
  function lwCheck() {
    var wk = TU.weekStart(new Date());
    // Only on a board read from the server this week: the saved copy, or one read last week, may be missing ticks made since.
    if (!boardLoaded || showingCopy || boardWeek !== wk || lwOpen || pref(LW_KEY, '') === wk) return;
    if (!archive) { if (!archLoaded && !lwTried) { lwTried = true; loadArchive(); } return; }
    if (appEl.classList.contains('gated') || document.querySelector('.modal-bg.open')) return;
    setPref(LW_KEY, wk);
    var r = lwMissing(); if (!r.total) return;
    var m = lwMood();
    var hootTile = document.getElementById('lwHoot'); hootTile.hidden = !Crew.enabled(); hootTile.innerHTML = Crew.enabled() ? Crew.svg('hoot', m, 60, true) : '';
    document.getElementById('lwSub').textContent = m === 'fainted' ? 'Hoot didn’t make it through last week. Get him back on his feet.' : m === 'hurt' ? 'Hoot’s hearts ran low last week.' : 'A few days still need ticking.';
    document.getElementById('lwList').innerHTML = r.days.map(function (d) {
      return '<div class="lw-row"><span class="lw-day">' + TU.dayLabel(d.day) + '</span><span class="lw-chips">' + d.projects.map(function (p) {
        var k = projColor(p);
        return '<span class="lw-chip"><i' + (k ? ' style="--pc:' + pcDot(k) + '"' : '') + '></i>' + esc(p) + '</span>';
      }).join('') + d.changed.map(function (p) { return '<span class="lw-chg">' + esc(p) + ' changed since you ticked it</span>'; }).join('') +
        '</span><b>' + TU.fmtMins(d.mins) + '</b></div>';
    }).join('') + '<div class="lw-foot"><span>Not logged with the company</span><b>' + TU.fmtMins(r.total) + '</b></div>';
    lwBack = document.activeElement; lwOpen = true;
    lwBg.classList.add('open');
    document.getElementById('lwOpen').focus();
  }
  function closeLw() {
    if (!lwOpen) return false;
    lwOpen = false; lwBg.classList.remove('open');
    if (lwBack && document.contains(lwBack)) lwBack.focus({ preventScroll: true });
    return true;
  }
  document.getElementById('lwLater').addEventListener('click', closeLw);
  document.getElementById('lwOpen').addEventListener('click', function () { var mon = lwMon(); closeLw(); showPage('timesheet'); tsSetWeek(mon); });
  lwBg.addEventListener('click', function (e) { if (e.target === lwBg) closeLw(); });
  lwBg.addEventListener('keydown', function (e) { if (e.key === 'Tab') trapTab(e, lwBg); });
  setInterval(lwCheck, 3000); // picks up after another window or the sign-in screen has closed
  document.getElementById('tsPrev').addEventListener('click', function () { tsSetWeek(TU.addDays(tsWeek, -7)); });
  document.getElementById('tsNext').addEventListener('click', function () { tsSetWeek(TU.addDays(tsWeek, 7)); });
  tsThisBtn.addEventListener('click', function () { tsSetWeek(TU.weekStart(new Date())); });
  tsProjSel.addEventListener('change', function () { tsProject = tsProjSel.value; renderTimesheet(); });
  tsExactBtn.addEventListener('click', function () {
    tsExact = !tsExact; setPref('tb-ts-exact', tsExact ? '1' : '');
    closePop(); renderTimesheet();
  });
  tsMoreBtn.addEventListener('click', function () {
    if (popAnchor === tsMoreBtn) return closePop(true);
    openPop(tsMoreBtn, '<button role="menuitemcheckbox" aria-checked="' + tsExact + '" title="' + esc(tsExactBtn.title) + '">Exact times</button>', function () { tsExactBtn.click(); });
  });
  // phone: week nav and day chips
  tsPhTop.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.tsp) return tsSetWeek(b.dataset.tsp === 'this' ? TU.weekStart(new Date()) : TU.addDays(tsWeek, b.dataset.tsp === 'prev' ? -7 : 7));
    tsDay = +b.dataset.day; renderTimesheet();
    var on = tsPhTop.querySelector('[aria-pressed="true"]'); if (on) on.focus();
  });

  tsBodyEl.addEventListener('click', function (e) {
    var dh = e.target.closest('.ts-dh');
    if (dh) {
      if (popAnchor === dh) return closePop(true);
      var day = dh.dataset.day, off = TU.dayOff(day, board.daysOff), html = '<p class="pop-label">' + esc(TU.dayLabel(day)) + '</p>';
      if (off && off.kind === 'public') html += '<p class="pop-hint"><b>' + esc(off.name) + '.</b> Public holiday: no 6h target. Time you log here still counts.</p>';
      else {
        html += [['', 'Working day', ''], ['leave', 'Leave', 'var(--st-doing)'], ['sick', 'Sick', 'var(--orange)'], ['holiday', 'Public holiday (one-off)', 'var(--med)']].map(function (o) {
          return '<button role="menuitemradio" data-k="' + o[0] + '" aria-checked="' + ((off ? off.kind : '') === o[0]) + '">' + (o[2] ? '<span class="pd" style="--c:' + o[2] + '"></span>' : '') + o[1] + '</button>';
        }).join('') + '<hr><p class="pop-hint">For a longer break, use Days off in your profile.</p>';
      }
      openPop(dh, html, function (v) { if (v.k != null) setDaysOff([day], v.k); });
      return;
    }
    var cell = e.target.closest('.ts-cell');
    if (cell) {
      if (popAnchor === cell) return closePop(true);
      var d = tsData(), row = null;
      d.rows.forEach(function (r) { if (r.it.id === cell.dataset.id) row = r; });
      if (!row) return;
      var di = +cell.dataset.di, html = '<p class="pop-label">' + esc(shortTitle(row.it.title)) + ' · ' + TU.dayLabel(d.days[di]) + '</p>';
      row.ents[di].slice().sort(function (a, b) { return String(a.start || '').localeCompare(String(b.start || '')); }).forEach(function (en) {
        html += '<div class="ts-ent"><b>' + TU.fmtMins(en.mins) + '</b><span class="ts-ent-c">' + esc(TU.catOf(en)) + '</span>' +
          (en.note ? '<span class="ts-ent-n">' + esc(en.note) + '</span>' : '') + '</div>';
      });
      openPop(cell, html, function () {});
      return;
    }
    var row = e.target.closest('.tsp-row');
    if (row) {
      var ents = row.nextElementSibling, shut = !ents.hidden;
      ents.hidden = shut; row.setAttribute('aria-expanded', String(!shut)); tsOpenRows[row.dataset.id] = !shut;
      return;
    }
    var open = e.target.closest('.ts-open, .tsp-open');
    if (open) {
      if (open.dataset.arch) openArchiveDetail(open.dataset.id); else openDetail(open.dataset.id);
    }
  });

  function tsClean(v) { return String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' '); }
  function tsHours(mins) { return (mins / 60).toFixed(2); }
  function csvField(v) {
    v = String(v == null ? '' : v);
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  // One line per entry: Date, Project, Item, Category, Hours (exact), Note, Rounded hours (on an item, day and category's last entry; tabs, so it pastes into cells).
  tsCopyBtn.addEventListener('click', function () {
    var list = tsData().entries; if (!list.length) return;
    var text = list.map(function (e) {
      return [e.day, tsNoProj(e.project), e.title, e.cat, tsHours(e.mins), e.note, e.rounded ? tsHours(e.rounded) : ''].map(tsClean).join('\t');
    }).join('\n');
    copyText(text).then(function () { Crew.react('hoot', 'cheer'); Crew.refresh(); toast('Copied ' + plural(list.length, 'entry', 'entries'), true); },
      function () { toast('Could not copy. Try Download CSV instead.'); });
  });
  tsCsvBtn.addEventListener('click', function () {
    var list = tsData().entries; if (!list.length) return;
    var lines = [['Date', 'Project', 'Item', 'Category', 'Hours', 'Minutes', 'Note', 'Rounded hours', 'Rounded minutes'].join(',')];
    list.forEach(function (e) {
      lines.push([e.day, tsNoProj(e.project), e.title, e.cat, tsHours(e.mins), e.mins, e.note, e.rounded ? tsHours(e.rounded) : '', e.rounded || ''].map(csvField).join(','));
    });
    var blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'timesheet-' + tsWeek + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    Crew.react('hoot', 'cheer'); Crew.refresh();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    toast('Downloaded ' + a.download, true);
  });

  /* ---------- global keys ---------- */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (closePop(true)) return;
      if (closeDate(true)) return;
      if (closeStop(null)) return;
      if (closeBack()) return;
      if (closeLw()) return;
      if (closePicker(true)) return;
      if (closeConfirm(false)) return;
      if (closePh()) return;
      if (closeDocView()) return;
      if (docBg.classList.contains('open')) return closeDocs();
      if (qaBg.classList.contains('open')) return qaClose();
      if (modalBg.classList.contains('open')) return closeModal();
      if (snipBg.classList.contains('open')) return closeSnip();
      if (urBg.classList.contains('open')) return closeRename();
      if (ujBg.classList.contains('open')) return closeJoin();
      if (ubBg.classList.contains('open')) return closeBuilder();
      if (shareBg.classList.contains('open')) return closeShare();
      if (doBg.classList.contains('open')) return closeDaysOff();
      if (pplBg.classList.contains('open')) return closePeople();
      if (acctBg.classList.contains('open')) return closeAccount();
      if (invBg.classList.contains('open')) return invBg.classList.remove('open');
      if (psBg.classList.contains('open')) return closeSettings();
      if (npBg.classList.contains('open')) return closeNewProject();
      if (detailBg.classList.contains('open')) return closeDetail();
      if (appEl.classList.contains('menu-open')) return closeMenu();
    }
    // Ctrl/Cmd+K jumps to the menu's search, even from a text field (opens the drawer on a phone).
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K') &&
        !document.querySelector('.modal-bg.open') && !appEl.classList.contains('gated')) {
      e.preventDefault(); appEl.classList.add('menu-open'); menuBtn.setAttribute('aria-expanded', 'true'); sq.focus(); return;
    }
    // Shortcuts: "/" focuses the page's search, "N" adds a board item.
    // Ignored while typing, with a window open, or with Ctrl/Cmd/Alt held.
    var tag = (e.target.tagName || '').toLowerCase();
    var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    // Ctrl+Z undoes the last change while its message is showing. In a text
    // field it's left alone, so it undoes typing as usual.
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'z' || e.key === 'Z')) {
      if (!typing && toastUndo && runUndo()) e.preventDefault();
      return;
    }
    // "T" starts or stops the timer on the item that's open in the popup.
    if ((e.key === 't' || e.key === 'T') && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && detailId &&
        document.querySelectorAll('.modal-bg.open').length === 1 && detailBg.classList.contains('open')) {
      e.preventDefault(); toggleTimer(detailId); return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal-bg.open') || appEl.classList.contains('gated')) return;
    if (e.key === '/') { e.preventDefault(); (page === 'snippets' ? searchEl : page === 'archive' ? archSearch : boardSearch).focus(); }
    else if ((e.key === 'n' || e.key === 'N') && page === 'board') { e.preventDefault(); openAdd(); }
    else if ((e.key === 'q' || e.key === 'Q') && page === 'board') { e.preventDefault(); openQuickAdd(); }
  });

  /* ==========================================================
   * Race: units racing through the year on hours of closed projects
   * ========================================================== */
  var raceAt = 0, raceStale = false, raceData = null, raceErr = '';
  // Tell the server my minutes on this year's closed projects: on load, at most every 10 minutes, and right after a close.
  function raceReport(force) {
    if (!unitsOn || (!force && Date.now() - raceAt < 600000)) return Promise.resolve();
    raceAt = Date.now();
    return api('POST', '/api/race/report').catch(function () { raceAt = 0; });
  }
  function loadRace() {
    raceReport(raceStale).then(function () {
      raceStale = false;
      return api('GET', '/api/race');
    }).then(function (r) { raceData = r; raceErr = ''; raceEventAt = r.eventAt || ''; if (page === 'race') markSeen('race', raceEventAt); renderRace(); }, function (e) {
      raceErr = e.offline ? 'Can’t reach the server.' : e.message; renderRace();
    });
  }
  function raceAgo(iso) {
    if (!iso) return 'Not updated yet';
    var m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    return 'Updated ' + (m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago');
  }
  var ORD = ['1st', '2nd', '3rd'];
  // A unit's badges, newest first.
  function medalsHTML(u, size) {
    var list = (u.badges || []).slice().reverse();
    return list.length ? '<span class="rc-medals">' + list.map(function (b) { return Crew.badgeSvg(b.place, b.year, size); }).join('') + '</span>' : '';
  }
  function raceNum(p) { return String(Math.round(p * 100) / 100); }
  function raceRank(list, u) { return list[0].points === 0 ? '-' : String(1 + list.filter(function (o) { return o.points > u.points; }).length); }
  function raceStandings(d, list, title) {
    return '<section class="rc-panel" aria-label="' + title + '"><h2>' + title + '</h2>' +
      '<div class="rc-tr rc-th"><span>Rank</span><span>Unit</span><span class="r">Projects closed</span><span class="r">Hours</span><span class="r">Points</span></div>' +
      list.map(function (u) {
        var rank = raceRank(list, u), mine = u.id === d.mine, sub = u.projects + (u.projects === 1 ? ' project' : ' projects') + ' - ' + u.hours + ' h' + (u.carried ? ' (incl. ' + u.carried + ' h carried in)' : '');
        return '<div class="rc-tr' + (mine ? ' mine' : '') + '"><span class="rc-rank' + (rank === '1' ? ' lead' : rank === '2' ? ' r2' : rank === '3' ? ' r3' : '') + '">' + rank + '</span>' +
          '<div class="rc-unit"><span class="rc-av" aria-hidden="true">' + Crew.unitSvg(u.char, 32, false) + '</span><div class="rc-un"><div class="rc-l1"><span class="rc-name">' + esc(u.name) + '</span>' +
          medalsHTML(u, 28) + (mine ? '<span class="rc-bdg rc-you">You</span>' : '') + '</div><div class="rc-sub">' + esc(sub) + '</div></div></div>' +
          '<span class="r rc-w">' + u.projects + '</span>' +
          '<span class="r rc-w">' + u.hours + ' h' + (u.carried ? '<small>incl. ' + u.carried + ' h carried in</small>' : '') + '</span>' +
          '<span class="r rc-pn">' + raceNum(u.points) + '</span></div>';
      }).join('') + '</section>';
  }
  function raceTrack(d, list) {
    var top = list.length ? list[0].points : 0, empty = top === 0;
    var rows = list.map(function (u, i) {
      var lead = !empty && u.points === top, mine = u.id === d.mine;
      var pos = empty ? 0 : Math.round(9000 * u.points / top) / 100;
      var pts = raceNum(u.points) + (u.points === 1 ? ' point' : ' points');
      var badges = (lead ? '<span class="rc-bdg rc-first">1st</span>' : '') + (mine ? '<span class="rc-bdg rc-you">You</span>' : '');
      var name = '<span class="rc-name">' + esc(u.name) + '</span>';
      return '<div class="rc-lane' + (mine ? ' mine' : '') + '">' +
        '<div class="rc-lab-c">' + name + badges + '<span class="grow"></span><span class="rc-pts">' + pts + '</span></div>' +
        '<div class="rc-row"><div class="rc-lab-w"><div class="rc-l1">' + name + (lead ? '<span class="rc-bdg rc-first">1st</span>' : '') + '</div>' +
        '<div class="rc-pts">' + pts + (mine ? '<span class="rc-yours"> - your unit</span>' : '') + '</div></div>' +
        '<div class="rc-scene" aria-hidden="true"><i class="rc-star" style="left:18%;top:10px"></i><i class="rc-star" style="left:47%;top:38px"></i><i class="rc-star" style="left:76%;top:16px"></i>' +
        '<i class="rc-cloud" style="left:' + (20 + i * 17 % 60) + '%;top:' + (6 + (i % 2) * 24) + 'px;width:40px"></i><i class="rc-cloud" style="left:' + (62 - i * 9 % 40) + '%;top:' + (32 - (i % 2) * 22) + 'px;width:26px"></i>' +
        '<div class="rc-edge"><i class="rc-finish"></i>' +
        '<div class="rc-run" style="--p:' + pos + ';animation-delay:' + (i * 0.08).toFixed(2) + 's"><i class="rc-trail"></i><div class="rc-fly" style="animation-delay:-' + (i * 0.7).toFixed(1) + 's">' +
        '<span class="rc-pilot">' + Crew.unitSvg(u.char, 36, false) + '</span>' + Crew.planeSvg(Crew.unitColor(u.char), false, 72) + '</div></div></div></div></div></div>';
    });
    return '<section class="rc-panel" aria-label="Race track"><div class="rc-lanes">' + rows.join('') + '</div>' +
      '<div class="rc-axis" aria-hidden="true"><span class="rc-lab-w"></span><div><span class="rc-ax-s">Start</span><span class="rc-ax-f">Finish</span></div></div>' +
      (empty ? '<p class="rc-empty" role="status">Nobody has closed a project in this race yet. Close one and your unit will take off.</p>' : '') + '</section>';
  }
  // The podium: blocks rise, 3rd / 2nd / 1st hop on, the gold badge flips onto the winner. Ties share a block; missing places stay empty.
  var CONF = ['#fbbf24', '#f43f5e', '#22d3ee', '#a3e635', '#8b5cf6', '#fb7a5c', '#ffffff'];
  function confetti(seed) {
    var out = '';
    for (var i = 0; i < 16; i++) {
      var an = -Math.PI * (0.08 + 0.84 * i / 15), sp = 50 + ((i * 37 + seed * 11) % 50), dx = Math.round(Math.cos(an) * sp * 1.4), dy = Math.round(Math.sin(an) * sp);
      out += '<i class="pd-conf" style="background:' + CONF[(i + seed) % CONF.length] + ';--dx:' + dx + 'px;--dy:' + dy + 'px;--fy:' + (dy + 90) + 'px;animation-delay:' + (3.1 + (i % 4) * 0.04).toFixed(2) + 's"></i>';
    }
    return out;
  }
  function racePodium(d, list, compact) {
    var T = { 1: { rise: 0.3, hop: 2.0, fx: 0, badge: 2.7 }, 2: { rise: 0.15, hop: 1.5, fx: -40, badge: 3.4 }, 3: { rise: 0, hop: 1.0, fx: 40, badge: 3.55 } };
    var cols = [2, 1, 3].map(function (place) {
      var t = T[place], us = list.filter(function (u) { return u.place === place; });
      var units = us.map(function (u, k) {
        var win = place === 1, bs = win ? (compact ? 36 : 40) : 32;
        return '<div class="pd-hop" style="--fx:' + t.fx + 'px;animation-delay:' + t.hop.toFixed(2) + 's"><div class="pd-sp' + (win ? ' pd-bounce' : '') + '" style="animation-delay:3.1s" aria-hidden="true"><i class="pd-sh"></i>' + Crew.unitSvg(u.char, 64, false) + '</div>' +
          '<div class="pd-bdg p' + place + '" style="animation-delay:' + t.badge.toFixed(2) + 's">' + Crew.badgeSvg(place, d.race.year, bs) + '</div>' +
          (win ? '<div class="pd-cfx" aria-hidden="true">' + confetti(k) + '</div>' : '') + '</div>';
      }).join('');
      return '<div class="pd-col"><div class="pd-units">' + units + '</div><div class="pd-block p' + place + (us.length ? '' : ' empty') + '" style="animation-delay:' + t.rise.toFixed(2) + 's"><span class="pd-ord">' + ORD[place - 1] + '</span>' +
        us.map(function (u) { return '<div style="max-width:100%"><div class="pd-bn">' + esc(u.name) + '</div><div class="pd-bp">' + raceNum(u.points) + (u.points === 1 ? ' point' : ' points') + '</div></div>'; }).join('') + '</div></div>';
    });
    // Fly-by behind the podium: the winner leads, 2nd above and 3rd below, ~0.3 s behind (with a tie the first unit of that place flies).
    var FB = [{ top: 58, dl: 1.6 }, { top: 14, dl: 1.9 }, { top: 102, dl: 1.9 }];
    var fly = [1, 2, 3].map(function (place) {
      var u = list.filter(function (o) { return o.place === place; })[0];
      if (!u) return '';
      var c = Crew.unitColor(u.char), f = FB[place - 1];
      return '<div class="pd-fb" style="top:' + f.top + 'px;animation-delay:' + f.dl + 's"><i class="pd-trail" style="background:linear-gradient(90deg,rgba(0,0,0,0),' + c + ');animation-delay:' + f.dl + 's"></i>' + Crew.planeSvg(c, true, 72) + '</div>';
    }).join('');
    return '<section class="rc-panel" aria-label="Podium"><div class="pd-scene"><div class="pd-sky" aria-hidden="true">' + fly + '</div><div class="pd-cols">' + cols.join('') + '</div><div class="pd-ground" aria-hidden="true"><i></i><i></i></div></div>' +
      '<div class="pd-replay"><button type="button" data-race="replay">Replay ceremony</button></div></section>';
  }
  var raceAsk = '', raceBusy = false, raceSig = '', raceReplays = 0;
  // The Admin button (and its confirm card) at the top right.
  function raceActHTML(d) {
    if (!d || !d.admin) return '';
    var st = d.state, name = d.race ? d.race.name : '';
    if (raceAsk && st !== 'none') {
      var end = st === 'running';
      return '<div class="rc-confirm" role="alertdialog" aria-label="' + (end ? 'Confirm ending the race' : 'Confirm starting a new race') + '"><p>' +
        (end ? '<strong>End ' + esc(name) + ' now?</strong> ' + (d.units.some(function (u) { return u.points > 0; }) ? 'Badges go to the top 3.' : 'Nobody has scored yet, so no badges will be given.') : '<strong>Start a new race?</strong> The podium will be cleared from this page.') +
        '</p><div><button type="button" class="btn sm" data-race="cancel"' + (raceBusy ? ' disabled' : '') + '>Cancel</button><button type="button" class="btn primary sm" data-race="' + (end ? 'end' : 'start') + '"' + (raceBusy ? ' disabled' : '') + '>' + (end ? 'End race' : 'Start race') + '</button></div></div>';
    }
    return st === 'running' ? '<button type="button" class="btn sm" data-race="ask" title="Ends the race and opens the podium">End race</button>'
      : '<button type="button" class="btn primary sm" data-race="' + (st === 'none' ? 'start' : 'ask') + '"' + (raceBusy ? ' disabled' : '') + '>' + (st === 'none' ? 'Start race' : 'Start new race') + '</button>';
  }
  function raceSeenKey(d) { return 'triage.race.seen.' + d.race.id; }
  function renderRace() {
    var d = raceData, body = document.getElementById('raceBody'), st = d ? d.state : '';
    document.getElementById('raceNote').hidden = !d || st !== 'running' || !!d.mine;
    document.getElementById('raceUpd').textContent = d ? raceAgo(d.updatedAt) : '';
    document.getElementById('raceTitle').textContent = d && d.race ? d.race.name : 'Race';
    document.getElementById('raceAct').innerHTML = raceActHTML(d);
    var sub = 'Units race on closed projects. Every 100 hours logged on a closed project is 1 point.';
    if (!d) { body.innerHTML = '<p class="empty">' + esc(raceErr || 'Loading…') + '</p>'; raceSig = ''; document.getElementById('raceSub').textContent = sub; return; }
    var sig = JSON.stringify(d.units) + st + (d.race ? d.race.id : '') + raceReplays;
    if (st === 'ended') {
      var win = d.units.filter(function (u) { return u.place === 1; }).map(function (u) { return u.name; });
      sub = win.length ? 'The race is over. Congratulations, ' + (win.length > 1 ? win.slice(0, -1).join(', ') + ' and ' + win[win.length - 1] : win[0]) + '!' : 'The race is over. Nobody scored.';
    }
    document.getElementById('raceSub').textContent = sub;
    if (sig === raceSig) return; // nothing new: don't restart the animations
    raceSig = sig;
    if (st === 'none') { body.innerHTML = '<p class="empty">The race hasn’t started yet.</p>'; return; }
    var list = d.units.slice().sort(function (a, b) { return b.points - a.points || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0); });
    if (st === 'running') { body.innerHTML = raceTrack(d, list) + raceStandings(d, list, 'Standings'); return; }
    var seen = false;
    try { seen = !!localStorage.getItem(raceSeenKey(d)); localStorage.setItem(raceSeenKey(d), '1'); } catch (_) {}
    body.innerHTML = '<div class="pd' + (seen && !raceReplays ? ' pd-still' : '') + '">' + racePodium(d, list, document.getElementById('raceView').clientWidth < 700) + '</div>' + raceStandings(d, list, 'Final standings');
  }
  function raceDo(what) {
    raceBusy = true; renderRace();
    api('POST', '/api/race/' + what).then(function () { raceAsk = ''; raceReplays = 0; }, function (e) { toast(e.offline ? 'Can’t reach the server.' : e.message); }).then(function () {
      raceBusy = false; raceAt = 0; loadRace();
    });
  }
  document.getElementById('raceView').addEventListener('click', function (e) {
    var b = e.target.closest('[data-race]');
    if (!b || raceBusy) return;
    var k = b.getAttribute('data-race');
    if (k === 'ask') { raceAsk = '1'; renderRace(); }
    else if (k === 'cancel') { raceAsk = ''; renderRace(); }
    else if (k === 'replay') { raceReplays++; renderRace(); }
    else raceDo(k);
  });

  /* ==========================================================
   * Pages, session and sign-in gate
   * ========================================================== */
  var gateEl = document.getElementById('gate');

  function showPage(name) {
    page = name === 'snippets' || name === 'archive' || name === 'timesheet' || (name === 'race' && unitsOn) ? name : 'board';
    appEl.dataset.page = page;
    document.body.dataset.page = page;
    applyAccent(); // project colour only applies on the board
    document.getElementById('boardView').hidden = page !== 'board';
    document.getElementById('snippetsView').hidden = page !== 'snippets';
    document.getElementById('archiveView').hidden = page !== 'archive';
    document.getElementById('timesheetView').hidden = page !== 'timesheet';
    document.getElementById('raceView').hidden = page !== 'race';
    document.getElementById('topTitle').innerHTML = page === 'board' ? boardTop : { snippets: 'Snippets', archive: 'Archive', timesheet: 'Timesheet', race: 'Race' }[page];
    try { history.replaceState(null, '', page === 'board' ? location.pathname : '#' + page); } catch (_) {}
    if (page === 'snippets' && !snipsLoaded) loadSnippets();
    if (page === 'archive') { if (!archLoaded) loadArchive(); else renderArchive(); }
    if (page === 'timesheet') { if (!archLoaded) loadArchive(); renderTimesheet(); } // archived items' time counts too
    if (page === 'race') { renderRace(); loadRace(); markSeen('race', raceEventAt); }
    closePop(); closePicker();
    renderNav();
  }

  function setGated(on) {
    appEl.classList.toggle('gated', on);
    gateEl.hidden = !on;
    if (on) {
      Roam.set(null); // signed out or setting up: no one to roam for
      document.getElementById('boardView').hidden = true;
      document.getElementById('snippetsView').hidden = true;
      document.getElementById('archiveView').hidden = true;
      document.getElementById('timesheetView').hidden = true;
      document.getElementById('raceView').hidden = true;
    }
  }

  function gateLogin() {
    setGated(true);
    gateEl.innerHTML =
      '<div class="gate-card"><div class="lineup">' + Crew.sprite('siren', 'idle', 44) + Crew.sprite('ember', 'happy', 44) +
      Crew.sprite('pilot', 'idle', 68) + Crew.sprite('mint', 'idle', 44) + Crew.sprite('drift', 'sleep', 44) + '</div><h2>Sign in</h2>' +
      '<p>Your board and snippet library live in a private GitHub repo that only you can see. ' +
      'Every change is a commit, so you get full history for free.</p>' +
      '<a class="btn primary" href="/auth/login">Sign in with GitHub</a></div>';
  }

  function gateSetup(s, notice) {
    setGated(true);
    var install = s.installUrl
      ? '<a href="' + esc(s.installUrl) + '" target="_blank" rel="noopener">Install the app</a> and choose <b>Only select repositories</b> → <code>' + esc(s.repo) + '</code>.'
      : 'Install this board’s GitHub App on <b>only</b> that repo (ask whoever runs this board for the install link).';
    gateEl.innerHTML =
      '<div class="gate-card"><div class="lineup">' + Crew.sprite('pilot', 'idle', 56) + '</div><h2>One-time setup</h2>' +
      '<p>Signed in as <b>@' + esc(s.user.login) + '</b>, but the board can’t reach <code>' + esc(s.repo) + '</code> yet.</p>' +
      '<ol>' +
      '<li><a href="' + esc(s.newRepoUrl) + '" target="_blank" rel="noopener">Create a private repo</a> named <code>' + esc(s.repo.split('/')[1]) + '</code>. Leave it empty.</li>' +
      '<li>' + install + '</li>' +
      '</ol>' +
      (notice ? '<p class="gate-msg" role="alert">' + esc(notice) + '</p>' : '') +
      '<div class="macts"><form method="post" action="/auth/logout"><button class="btn" type="submit">Sign out</button></form>' +
      '<button class="btn primary" id="gateRetry">I’ve done this, check again</button></div></div>';
    document.getElementById('gateRetry').addEventListener('click', function () { recheckSetup(s, this); });
  }

  // #17: give visible feedback instead of silently re-rendering the same card.
  function recheckSetup(prev, btn) {
    btn.disabled = true; btn.textContent = 'Checking…';
    var minWait = new Promise(function (r) { setTimeout(r, 600); }); // long enough to notice
    Promise.all([api('GET', '/api/session'), minWait]).then(function (res) {
      var s = res[0];
      if (!s.signedIn) return gateLogin();
      if (s.ready) return enterApp(s);
      gateSetup(s, 'Still can’t reach ' + s.repo + '. Check that the repo exists, is named exactly “' +
        s.repo.split('/')[1] + '”, and that the app is installed on it. Then try again.');
    }).catch(function (e) {
      gateSetup(prev, 'Couldn’t check right now: ' + e.message);
    });
  }

  function enterApp(s) {
    setGated(false);
    var gh = s.mode === 'github';
    // Changes waiting to be saved belong to this user (or to local mode).
    syncMode = s.mode;
    who = gh ? s.user.login.toLowerCase() : 'local';
    myLogin = String(s.login || (gh ? s.user.login : 'me')).toLowerCase();
    invites = []; invCount = s.invites || 0; invState = {}; showInvCount();
    QKEY = 'tb-queue:' + who;
    // Remembered so the app can still open from the saved copy when offline.
    try { localStorage.setItem('tb-last-session', JSON.stringify(s)); } catch (_) {}
    syncPaused = false;
    readQueue();
    setSync(queue.length ? 'saving' : 'ok');
    sessionNow = s; unitsOn = !!s.units; myUnit = s.unit || null; myRole = s.role || null; people = {}; admins = []; allUnits = []; acctResult = '';
    var av = document.getElementById('whoAvatar');
    av.hidden = !gh;
    document.getElementById('whoLocal').hidden = gh;
    document.getElementById('whoNote').hidden = gh;
    var repoA = document.getElementById('whoRepo');
    repoA.hidden = !gh;
    if (gh) {
      av.src = s.user.avatar || '';
      document.getElementById('whoName').textContent = '@' + s.user.login;
      repoA.textContent = s.repo;
      repoA.href = 'https://github.com/' + s.repo;
      if (s.repoPrivate === false) toast('Heads up: ' + s.repo + ' is PUBLIC. Make it private in its GitHub settings.');
    } else {
      document.getElementById('whoName').textContent = 'Local mode';
    }
    snipsLoaded = false;
    archLoaded = false; archive = null; ownArchive = null; ownBoard = null; shared = {};
    var last = {};
    try { last = JSON.parse(pref('tb-last-view', '{}')) || {}; } catch (_) {}
    var hp = location.hash.slice(1); // a link in the address wins over the last view
    // A saved project that has gone is dropped by loadBoard once the board is in (shared ones too: they are in the board's list before they load).
    if (!/^(snippets|archive|timesheet|race)$/.test(hp) && last.page === 'board') {
      filters.prio = PRIOS.some(function (p) { return p.k === last.prio; }) ? last.prio : 'all';
      filters.project = typeof last.project === 'string' ? last.project : 'all';
    }
    showPage(/^(snippets|archive|timesheet|race)$/.test(hp) ? hp : last.page);
    loadBoard();
    fetchInvites(); // the session's count shows until this answers
    showUnitCard(); syncUnit(); applyRoam();
    if (unitsOn) refreshMyUnit().then(function () { if (boardLoaded) render(); }); // the unit list names the characters on Agent items
    raceReport().then(checkRaceDot);
    if (!snipsLoaded) loadSnippets(); // for the sidebar count
    flush(); // send anything left over from last time (or from before signing in again)
  }

  var bootT = null, openedFromCopy = false;
  function boot() {
    clearTimeout(bootT);
    api('GET', '/api/session').then(function (s) {
      if (!s.signedIn) return gateLogin();
      if (!s.ready) return gateSetup(s);
      enterApp(s);
    }).catch(function (e) {
      // Already showing the board (e.g. checking the session after a failed
      // save): keep it on screen, the sync label shows what's wrong.
      if (boardLoaded) { bootT = setTimeout(boot, 10000); return; }
      // Offline: open as the last signed-in user, from the saved copy.
      // Saving waits until the session can be checked again.
      var last = null;
      try { last = JSON.parse(localStorage.getItem('tb-last-session') || 'null'); } catch (_) {}
      if (e.offline && last && last.ready) { openedFromCopy = true; enterApp(last); return; }
      boardEl.innerHTML = '<p class="empty">' + (e.offline
        ? 'Can’t connect right now.<br>' + esc(e.message)
        : 'Could not start the board.<br>' + esc(e.message)) + '<br><br>Trying again…</p>';
      bootT = setTimeout(boot, 5000);
    });
  }

  // Signing out: don't leave a copy of the board behind in this browser.
  // (Covers the sidebar button and the one on the setup screen.)
  document.addEventListener('submit', function (e) {
    if (/\/auth\/logout$/.test(e.target.getAttribute('action') || '')) clearCaches();
  });

  /* ---------- installable app: service worker + update bar ---------- */
  function showUpdateBar(reg) {
    if (document.getElementById('updateBar')) return;
    var bar = document.createElement('div');
    bar.id = 'updateBar'; bar.className = 'update-bar'; bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>New version available</span><button type="button">Reload</button>';
    bar.querySelector('button').addEventListener('click', function () {
      bar.querySelector('button').disabled = true;
      if (reg.waiting) reg.waiting.postMessage('skipWaiting'); else location.reload();
    });
    document.body.appendChild(bar);
  }
  var swc = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
  if (swc) {
    window.addEventListener('load', function () {
      swc.register('/sw.js').then(function (reg) {
        if (!reg) return;
        // A worker is only an update when this page already has a controller.
        function offer() { if (swc.controller && reg.waiting) showUpdateBar(reg); }
        offer();
        reg.addEventListener('updatefound', function () {
          var w = reg.installing;
          if (w) w.addEventListener('statechange', function () { if (w.state === 'installed') offer(); });
        });
        var lastCheck = Date.now();
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 30 * 60 * 1000) return;
          lastCheck = Date.now();
          reg.update().catch(function () {});
        });
      }, function () {});
      var reloading = false;
      swc.addEventListener('controllerchange', function () {
        // First install also fires this (clients.claim): only reload for an update.
        if (reloading || !hadController) return;
        reloading = true;
        location.reload();
      });
    });
  }
  var hadController = !!(swc && swc.controller);

  /* ---------- go ---------- */
  boot();
})();
