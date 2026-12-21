/* Roam: with the Roam setting on, your unit's character leaves its spot by Hoot and wanders the app.
 * It walks along the tops of the page's panels and cards and hops between them, rests (stands, sits,
 * looks around), plays hide and seek (ducks behind a panel, peeks out, then comes over to the pointer
 * with a heart) and keeps still while you type or a dialog is open. Tap it for a heart (caught peeking,
 * it startles instead); left alone for a while it naps; on the Timesheet it now and then visits Hoot.
 * It never gets in the way: the layer ignores the pointer (taps are read from the page's own
 * pointerdowns), only stops where nothing is to read or press, and fades while the pointer is over it.
 * Plain script: exposes window.Roam, and module.exports for Node tests. */
(function () {
  'use strict';

  var S = 32;     // the sprite's box in px: 2px per art pixel
  var WALK = 50;  // px per second
  var FALL = 2600; // px per second squared
  var Roam = { SIZE: S, PACE: 1, NAP: 600000 }; // PACE scales the rests and waits, NAP: ms without input before it naps (tests shorten both)

  /* ---------- planning (pure) ---------- */

  function dist(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // A hop from a to b ({ x, y }: the feet, px) at t (0-1): the straight line with a parabola on top, higher for longer hops.
  Roam.arc = function (a, b, t) {
    var h = Math.min(140, 24 + dist(a, b) * 0.18);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 4 * h * t * (1 - t) };
  };
  Roam.hopMs = function (a, b) { return Math.round(Math.min(1100, 380 + dist(a, b) * 0.8)); };

  // The next place to go: one of spots ([{ x, y, w? }]), nearer ones likelier, each times its own weight w (default 1),
  // never where it already stands. null if none.
  Roam.pickSpot = function (spots, from, rand) {
    var c = spots.filter(function (s) { return dist(from, s) > 40; });
    if (!c.length) return null;
    var w = c.map(function (s) { return (s.w == null ? 1 : s.w) / (1 + dist(from, s) / 350); });
    var r = (rand || Math.random)() * w.reduce(function (a, b) { return a + b; }, 0);
    for (var i = 0; i < c.length; i++) { r -= w[i]; if (r <= 0) return c[i]; }
    return c[c.length - 1];
  };

  // Where to stand to find you at p: on each ledge ({ x0, x1, y }) a step to the pointer's side (side: -1 left, 1 right),
  // best first. Ledges below the pointer beat ones above it, so it looks up at you rather than stand on your cursor.
  Roam.seekSpots = function (ledges, p, side) {
    return ledges.map(function (l, i) {
      var x = Math.round(clamp(p.x + side * S, l.x0, l.x1));
      return { i: i, x: x, y: l.y, d: dist(p, { x: x, y: l.y - S / 2 }) + (l.y < p.y - 8 ? 80 : 0) };
    }).sort(function (a, b) { return a.d - b.d; });
  };

  /* ---------- the page: ledges to stand on ---------- */
  var LEDGES = '.hero, .band, .card, .hoot-patch, .arch-row, .ts-scroll, .rc-panel, .rc-lane, .lib-list, .lib-detail';
  var BUSY = 'a, button, input, select, textarea, label, summary, [role="button"], [role="switch"], [tabindex], [contenteditable], svg, img, canvas, video, iframe, .modal-bg';
  var EDIT = 'input, textarea, select, [contenteditable]';
  var CLICK = 'a, button, input, select, textarea, label, summary, [role="button"], [role="switch"], [tabindex], [contenteditable]';
  var ZED = '<svg viewBox="0 0 4 4" aria-hidden="true" style="width:8px;height:8px;display:block;stroke:none;shape-rendering:crispEdges">' +
    ['XXXX', '..X.', '.X..', 'XXXX'].map(function (r, y) {
      return r.split('').map(function (c, x) { return c === 'X' ? '<rect x="' + x + '" y="' + y + '" width="1.03" height="1.03" style="fill:var(--zz,#8a8fab)"/>' : ''; }).join('');
    }).join('') + '</svg>';
  var HEART = '<svg viewBox="0 0 7 6" aria-hidden="true" style="width:14px;height:12px;display:block;stroke:none;shape-rendering:crispEdges">' +
    ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'].map(function (r, y) {
      return r.split('').map(function (c, x) { return c === 'X' ? '<rect x="' + x + '" y="' + y + '" width="1.03" height="1.03" style="fill:#f43f5e"/>' : ''; }).join('');
    }).join('') + '</svg>';

  function vw() { return window.innerWidth; }
  function vh() { return window.innerHeight; }
  function now() { return Date.now(); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function floorBox() { return { left: 0, x0: S / 2, x1: vw() - S / 2, y: vh() - 2 }; }

  // A ledge's top edge in viewport px ({ left, x0, x1, y }: x0-x1 is where the feet can go), or null when it can't
  // hold the character: gone, hidden, in a dialog, too small or off screen. pick also wants room above it for the body.
  // inset: stand inside el instead, that many px above its bottom (the floor of Hoot's patch).
  function box(el, pick, inset) {
    if (!el || !el.isConnected || el.closest('.modal-bg, [hidden]')) return null;
    var r = el.getBoundingClientRect();
    if (r.width < S * 1.5 || r.height < 12) return null;
    var x0 = Math.max(r.left, 0) + S / 2, x1 = Math.min(r.right, vw()) - S / 2;
    var y = inset == null ? r.top : r.bottom - inset;
    if (x1 < x0 || y > vh() - 4 || y < (pick ? S + 10 : 0)) return null;
    return { left: r.left, x0: x0, x1: x1, y: Math.round(y) };
  }

  // How to find a ledge again after the page re-renders it.
  function keyOf(el) {
    if (el.id) return '#' + CSS.escape(el.id);
    var c = el.classList[0], sel = el.tagName.toLowerCase() + (c ? '.' + CSS.escape(c) : ''), d = el.dataset;
    if (d.id) return sel + '[data-id="' + CSS.escape(d.id) + '"]';
    if (d.band) return sel + '[data-band="' + CSS.escape(d.band) + '"]';
    return sel + '|' + Array.prototype.indexOf.call(document.querySelectorAll(sel), el);
  }
  function byKey(k) { var p = k.split('|'); return (p.length > 1 ? document.querySelectorAll(p[0])[+p[1]] : document.querySelector(k)) || null; }

  // Nothing to read or press at a point (the roamer itself never counts: it ignores the pointer).
  function clearAt(x, y) {
    if (x < 1 || y < 1 || x > vw() - 1 || y > vh() - 1) return false;
    var e = document.elementFromPoint(x, y);
    if (!e || e.closest(BUSY)) return false;
    for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) return false;
    return true;
  }
  // Room for the body standing at (x, y): h px of it showing (all of it, or the top when it peeks over the edge).
  function free(x, y, h) {
    h = h || S;
    return [[-0.35, 0.15], [0.35, 0.15], [0, 0.5], [-0.3, 0.85], [0.3, 0.85]]
      .every(function (p) { return clearAt(x + p[0] * S, y - p[1] * h); });
  }

  // The ledges on screen it could stand on: [{ el, x0, x1, y }] (el null: the bottom of the window).
  function ledges() {
    var out = [], els = document.querySelectorAll(LEDGES);
    for (var i = 0; i < els.length; i++) {
      var b = box(els[i], true);
      if (b) out.push({ el: els[i], x0: b.x0, x1: b.x1, y: b.y });
    }
    var f = floorBox();
    out.push({ el: null, x0: f.x0, x1: f.x1, y: f.y });
    return out;
  }

  // Free spots, at most one per ledge (a couple of tries each), with h px of the body showing: [{ el, x, y, w }].
  // The bottom of the window is the fallback, so its spots weigh less: it's there to explore the page.
  function spots(h) {
    var out = [];
    ledges().forEach(function (l) {
      if (out.length >= 40) return;
      for (var k = 0; k < 2; k++) {
        var x = Math.round(rnd(l.x0, l.x1));
        if (free(x, l.y, h)) { out.push({ el: l.el, x: x, y: l.y, w: l.el ? 1 : 0.3 }); return; }
      }
    });
    return out;
  }

  /* ---------- the roamer ---------- */
  // R while it's out: { ch, el, face, x, y (its feet, viewport px), dx (x from its ledge's left edge), dir (1 right, -1 left),
  // g ({ el, key } or null for the bottom of the window), sink (px hidden behind the ledge), pose, act, mv, raf, timer, ... }
  var R = null;

  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function setAct(a) {
    if (a !== 'nap' && R.z) { R.z.remove(); R.z = null; } // woken, or knocked off its ledge
    R.act = a; R.el.setAttribute('data-act', a);
  }

  // The ground under it now, refreshed (the page scrolls and re-renders beneath it). null: it has lost its footing.
  function ground() {
    if (!R.g) return floorBox();
    if (!R.g.el.isConnected) R.g.el = byKey(R.g.key) || R.g.el;
    return box(R.g.el, false, R.g.in);
  }
  function stick() { var g = ground(); if (g) R.dx = R.x - g.left; }

  function draw() {
    var s = Math.round(R.sink);
    R.el.style.transform = 'translate(' + Math.round(R.x - S / 2) + 'px,' + Math.round(R.y - S + s) + 'px)';
    R.el.style.clipPath = s > 0 ? 'inset(0 0 ' + s + 'px 0)' : '';
    R.face.classList.toggle('left', R.dir < 0);
    under();
  }
  // Fades while the pointer is over it, so whatever is underneath stays readable.
  // (Not while it reacts to a tap: you'd miss the reaction.)
  function over(p) { return !!p && Math.abs(p.x - R.x) < S / 2 + 6 && p.y > R.y - S + R.sink - 6 && p.y < R.y + 6; }
  function under() { R.el.classList.toggle('under', over(R.ptr) && R.act !== 'pet' && R.act !== 'caught'); }
  // Poses come from Crew.unitSvg: stand, sit, look (up), strideA (in the air), alarm (falling, startled). walking moves the legs.
  // Its own 'nap' token closes the eyes.
  function pose(p, walking) {
    R.el.classList.toggle('walking', !!walking);
    if (R.pose === p) return;
    R.pose = p;
    var ch = / nap$/.test(p) ? Object.assign({}, R.ch, { eyes: 'sleepy' }) : R.ch;
    R.face.innerHTML = window.Crew ? Crew.unitSvg(ch, S, false, p) : '';
  }
  function bump(cls, ms) {
    var el = R.el;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, ms);
  }

  // One motion at a time, run on animation frames: step(t) places it for t in 0-1 (false: it lost its footing and
  // is falling instead), done() runs at the end. A hidden tab pauses the frames; the motion then ends on return.
  function stop() {
    if (R.raf) cancelAnimationFrame(R.raf);
    clearTimeout(R.timer);
    R.raf = 0; R.timer = null; R.mv = null;
  }
  function move(ms, step, done) {
    stop();
    R.mv = { t0: now(), ms: Math.max(1, ms), step: step, done: done };
    frame();
  }
  function frame() {
    R.raf = 0;
    var m = R.mv;
    if (!m) return;
    var t = Math.min(1, (now() - m.t0) / m.ms);
    if (m.step(t) === false) return;
    draw();
    if (t < 1) { R.raf = requestAnimationFrame(frame); return; }
    R.mv = null;
    if (m.done) m.done();
  }
  function later(ms, fn) {
    clearTimeout(R.timer);
    R.timer = setTimeout(function () { if (R) { R.timer = null; fn(); } }, ms);
  }

  // Along its ledge to x (fast: hurrying). Offsets are kept from the ledge's left edge, so it rides along when the page scrolls.
  function walkTo(x, done, fast) {
    var g0 = ground();
    if (!g0) return fall();
    var from = R.x - g0.left, to = clamp(x, g0.x0, g0.x1) - g0.left;
    if (Math.abs(to - from) < 2) { stick(); return done(); }
    R.dir = to > from ? 1 : -1;
    pose('stand', true);
    move(Math.abs(to - from) / (fast ? WALK * 2 : WALK) * 1000, function (t) {
      var g = ground();
      if (!g) { fall(); return false; }
      R.x = g.left + from + (to - from) * t; R.y = g.y;
    }, function () { pose('stand', false); stick(); done(); });
  }

  // A hop onto a spot ({ el, x }), following it if the page moves meanwhile.
  function hopTo(s, done) {
    var el = s.el, key = el ? keyOf(el) : null, b0 = el ? box(el, false, s.in) : floorBox();
    if (!b0) { stick(); return done(); }
    var dx = s.x - b0.left, a = { x: R.x, y: R.y }, b = { x: s.x, y: b0.y };
    function target() { // the ledge now, or null when it has gone
      if (el && !el.isConnected) el = byKey(key);
      return s.el ? el && box(el, false, s.in) : floorBox();
    }
    R.dir = b.x >= a.x ? 1 : -1; R.sink = 0;
    pose('strideA', false);
    move(Roam.hopMs(a, b), function (t) {
      var g = target();
      if (g) b = { x: clamp(g.left + dx, g.x0, g.x1), y: g.y }; // gone: keeps for where it was
      var p = Roam.arc(a, b, t);
      R.x = p.x; R.y = p.y;
    }, function () {
      if (!target()) return fall(); // its ledge went away mid-air
      R.g = el ? { el: el, key: key, in: s.in } : null;
      pose('stand'); bump('land', 260); stick();
      done();
    });
  }

  // Lost its footing (its ledge scrolled away or was re-rendered out): drops to the bottom of the window, then rests.
  function fall() {
    var y0 = R.y, d = Math.max(0, floorBox().y - y0);
    R.g = null; R.sink = 0; setAct('fall');
    pose('alarm', false);
    move(Math.sqrt(2 * d / FALL) * 1000, function (t) {
      R.y = Math.min(floorBox().y, y0 + d * t * t);
    }, function () {
      var f = floorBox();
      R.x = clamp(R.x, f.x0, f.x1); R.y = f.y;
      pose('stand'); bump('land', 260); stick(); draw();
      rest(rnd(2500, 4500));
    });
  }

  // How far it hides behind its ledge (S: out of sight, 0: standing on it).
  function sinkTo(to, ms, done) {
    var from = R.sink;
    move(ms, function (t) {
      var g = ground();
      if (!g) { fall(); return false; }
      R.x = clamp(g.left + R.dx, g.x0, g.x1); R.y = g.y; R.sink = from + (to - from) * t;
    }, done);
  }

  // Walk along its ledge towards the spot (a few steps at most), then hop over; on the same ledge, just walk.
  function travel(s, done, fast) {
    if (R.g ? s.el === R.g.el && s.in === R.g.in : !s.el) return walkTo(s.x, done, fast);
    var g = ground(), x = g ? clamp(s.x, g.x0, g.x1) : R.x;
    walkTo(R.x + clamp(x - R.x, -160, 160), function () { hopTo(s, done); }, fast);
  }

  // Re-place it on its ledge after a scroll, resize or re-render.
  function follow() {
    if (!R || R.mv) return;
    var g = ground();
    if (!g) return R.still ? still() : fall();
    var x = clamp(g.left + R.dx, g.x0, g.x1);
    if (x !== R.x || g.y !== R.y) { R.x = x; R.y = g.y; draw(); }
  }

  /* ---------- what it gets up to ---------- */
  function rest(ms, p) {
    setAct('rest');
    var r = Math.random();
    pose(p || (r < 0.5 ? 'stand' : r < 0.75 ? 'sit' : 'look'));
    later((ms || rnd(4000, 10000)) * Roam.PACE, next);
  }

  function next() {
    if (document.hidden || document.querySelector('.modal-bg.open')) return later(2500, next); // waits for you
    if (now() < R.quiet) { pose('sit'); return later(R.quiet - now() + 500, next); } // you're typing
    if (now() - R.lastIn >= Roam.NAP) return nap(); // you've been away
    var r = Math.random();
    if (now() >= R.seekAt && r < 0.35) return hide();
    if (now() >= R.visitAt && r < 0.5 && hoot()) return visit();
    if (r < 0.8) return explore();
    stroll();
  }

  function explore() {
    var s = Roam.pickSpot(spots(), R);
    if (!s) return stroll();
    setAct('explore');
    travel(s, function () { rest(); });
  }

  function stroll() {
    var g = ground();
    if (!g) return fall();
    var x = R.x + (Math.random() < 0.5 ? -1 : 1) * rnd(40, 160);
    if (!free(clamp(x, g.x0, g.x1), g.y)) x = R.x - (x - R.x); // the other way, then
    setAct('stroll');
    walkTo(x, function () { rest(); });
  }

  // Where you are: the pointer, else the focused control, else the middle of the window.
  function you() {
    var p = R.ptr, a = document.activeElement;
    if (p && now() - p.at < 120000) return p;
    if (a && a !== document.body && a.getBoundingClientRect) {
      var r = a.getBoundingClientRect();
      if (r.width && r.bottom > 0 && r.top < vh()) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return { x: vw() / 2, y: vh() * 0.6 };
  }
  function faceYou() { R.dir = you().x >= R.x ? 1 : -1; draw(); }

  // Peeking, everything below its eyes is hidden: art rows are 2px, drawn 4 rows down, and the eyes are 2 rows tall.
  function peekSink() {
    var rows = window.Crew && Crew.UNIT.eyeRows, e = rows ? rows[R.ch.body] : 4;
    return Math.max(4, S - (e + 6) * 2 - 1);
  }

  // Hide and seek: off to a ledge away from you, ducks behind it, peeks out for a while, then comes to find you.
  function hide() {
    R.seekAt = now() + rnd(180000, 300000) * Roam.PACE;
    var p = you(), list = spots(S - peekSink()).filter(function (s) { return dist(p, s) > 220; });
    var s = list.length ? list[Math.floor(Math.random() * list.length)] : { el: null, x: R.x, y: floorBox().y };
    setAct('hide');
    travel(s, function () {
      faceYou();
      sinkTo(S, 350, function () { // out of sight
        later(rnd(1500, 3000) * Roam.PACE, function () {
          setAct('peek'); faceYou();
          sinkTo(peekSink(), 450, function () { // eyes over the edge
            later(rnd(5000, 9000) * Roam.PACE, function () { sinkTo(0, 220, seek); });
          });
        });
      });
    }, true); // scurries off
  }

  function seek() {
    var p = you(), ls = ledges(), c = Roam.seekSpots(ls, p, R.x < p.x ? -1 : 1);
    var best = c.filter(function (k) { return free(k.x, k.y); })[0] || c[0];
    setAct('seek'); stick();
    travel({ el: ls[best.i].el, x: best.x, y: best.y }, function () {
      setAct('found'); faceYou();
      pose(p.y < R.y - S ? 'look' : 'stand');
      bump('hop', 480);
      heart(R.el);
      later(rnd(6000, 10000) * Roam.PACE, function () { rest(); });
    }, true);
  }

  function heart(on) {
    var h = document.createElement('span');
    h.className = 'roam-heart'; h.innerHTML = HEART;
    on.appendChild(h);
    setTimeout(function () { h.remove(); }, 1700);
  }

  // A tap on it: a hop and a heart. Caught peeking or ducking: a startled "!" and it pops up, no heart.
  function tapped() {
    if (R.still) { if (!R.el.querySelector('.roam-heart')) heart(R.el); return; }
    if (R.act === 'pet' || R.act === 'caught' || R.act === 'fall' || R.pose === 'strideA') return; // busy reacting, or mid-air
    var hiding = R.act === 'hide' || R.act === 'peek';
    stop(); stick();
    setAct(hiding ? 'caught' : 'pet'); faceYou();
    if (hiding) {
      pose('alarm');
      return sinkTo(0, 160, function () { bump('hop', 480); later(1400, function () { rest(); }); });
    }
    pose(you().y < R.y - S ? 'look' : 'stand');
    bump('hop', 480); heart(R.el);
    later(1700, function () { rest(); });
  }

  // Nobody about: it sits where it is and sleeps until you're back.
  function nap() {
    setAct('nap'); pose('sit nap');
    R.z = document.createElement('span');
    R.z.className = 'roam-z'; R.z.innerHTML = ZED;
    R.el.appendChild(R.z);
  }
  function wake() {
    setAct('wake'); pose('look');
    bump('stretch', 700);
    later(1500, function () { rest(); });
  }

  // Hoot on screen, on his patch at full size (not the phone's half-size one) and not up in his tree: his walker, else null.
  function hoot() {
    var w = document.querySelector('.hoot-patch .hoot-walker'), r = w && w.getBoundingClientRect();
    if (!r || r.width < 40 || w.style.visibility === 'hidden' || !box(w.closest('.hoot-patch'), false)) return null;
    return r.top >= 0 && r.bottom <= vh() ? w : null;
  }
  // Visit Hoot: hops down into his patch, goes up to him, and they swap a heart. He's looked up afresh each step:
  // the Timesheet redraws his patch.
  function visit() {
    R.visitAt = now() + rnd(120000, 240000) * Roam.PACE;
    var w = hoot();
    if (!w) return explore();
    var patch = w.closest('.hoot-patch'), inset = Math.round(patch.getBoundingClientRect().bottom - w.getBoundingClientRect().bottom);
    function by(r) { var x = r.left + r.width / 2; return x + (R.x < x ? -1 : 1) * (r.width / 2 + 6); }
    setAct('visit');
    travel({ el: patch, x: by(w.getBoundingClientRect()), in: inset }, function () {
      var h = hoot();
      if (!h) return rest(); // he's gone up his tree, or off screen: another time
      walkTo(by(h.getBoundingClientRect()), function () { // he may have walked on meanwhile
        var h2 = hoot(), r = (h2 || h).getBoundingClientRect();
        setAct('greet'); R.dir = r.left + r.width / 2 >= R.x ? 1 : -1;
        pose('stand'); bump('hop', 480); heart(R.el); draw();
        setTimeout(function () { // his back, above his patch (it clips), unless he has fainted
          var w3 = hoot(), sp = w3 && w3.querySelector('svg.sp');
          if (!w3 || (sp && sp.getAttribute('data-mood') === 'fainted')) return;
          var q = w3.getBoundingClientRect(), d = document.createElement('div');
          d.className = 'roam-hoot-heart';
          d.style.transform = 'translate(' + Math.round(q.left + q.width / 2 - 7) + 'px,' + Math.round(w3.closest('.hoot-patch').getBoundingClientRect().top - 4) + 'px)';
          d.setAttribute('aria-hidden', 'true');
          document.body.appendChild(d); heart(d);
          setTimeout(function () { d.remove(); }, 1800);
        }, 600);
        later(rnd(5000, 8000) * Roam.PACE, function () { rest(); });
      });
    });
  }

  // Reduced motion: it sits still at the bottom right of the window and stays there.
  function still() {
    var f = floorBox();
    R.g = null; R.sink = 0; R.x = f.x1 - 24; R.y = f.y; R.dx = R.x; R.dir = -1;
    setAct('still'); pose('sit'); draw();
  }

  /* ---------- in and out ---------- */
  var listening = false;
  function listen() {
    if (listening) return;
    listening = true;
    var queued = false;
    function soon() { if (!R || queued) return; queued = true; requestAnimationFrame(function () { queued = false; follow(); }); }
    function back() { R.lastIn = now(); if (R.act === 'nap') wake(); }
    function ptr(e) {
      if (!R) return;
      var napping = R.act === 'nap';
      R.ptr = { x: e.clientX, y: e.clientY, at: now() }; back(); under();
      // a tap on it (it ignores the pointer, so the tap lands on what's behind; never one meant for a control there)
      if (e.type === 'pointerdown' && !napping && over(R.ptr) && !(e.target && e.target.closest && e.target.closest(CLICK))) tapped();
    }
    window.addEventListener('scroll', soon, { capture: true, passive: true });
    window.addEventListener('wheel', function () { if (R) back(); }, { passive: true });
    window.addEventListener('resize', soon, { passive: true });
    document.addEventListener('pointermove', ptr, { passive: true });
    document.addEventListener('pointerdown', ptr, { passive: true });
    document.addEventListener('keydown', function (e) {
      if (R) back();
      if (!R || !e.target || !e.target.closest || !e.target.closest(EDIT)) return;
      R.quiet = now() + 8000;
      if (!R.mv && !R.sink && !R.still) pose('sit');
    }, true);
  }

  function start(ch) {
    var el = document.createElement('div');
    el.className = 'roamer';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<span class="roam-body"><span class="roam-face"></span></span>';
    document.body.appendChild(el);
    R = { ch: ch, el: el, face: el.querySelector('.roam-face'), x: 0, y: 0, dx: 0, dir: -1, g: null, sink: 0, pose: '', act: '',
      mv: null, raf: 0, timer: null, ptr: null, quiet: 0, seekAt: now() + 60000 * Roam.PACE, visitAt: now() + 30000 * Roam.PACE,
      lastIn: now(), z: null, still: reduced(),
      watch: setInterval(follow, 700) }; // catches re-renders that don't scroll
    listen();
    if (R.still) return still();
    var f = floorBox();
    R.x = f.x1 + S; R.y = f.y; draw(); // walks in from the right
    setAct('enter');
    walkTo(f.x1 - rnd(60, 220), function () { rest(rnd(2000, 4000)); });
  }

  /* Out with this character ({ body, color, eyes, hat, hatColor }), or back to its spot (null). Safe to call often. */
  Roam.set = function (ch) {
    if (!ch) {
      if (!R) return;
      stop(); clearInterval(R.watch); R.el.remove(); R = null;
      return;
    }
    if (!R) return start(ch);
    if (JSON.stringify(ch) === JSON.stringify(R.ch)) return;
    var p = R.pose;
    R.ch = ch; R.pose = ''; pose(p, R.el.classList.contains('walking'));
  };
  Roam.on = function () { return !!R; };

  /* For tests and the console: start hide and seek, seeking, exploring, a nap or a visit to Hoot now. */
  Roam.play = function (what) {
    if (!R || R.still) return;
    stop(); R.sink = 0; stick();
    ({ hide: hide, seek: seek, explore: explore, nap: nap, visit: visit })[what]();
  };

  if (typeof window !== 'undefined') window.Roam = Roam;
  if (typeof module !== 'undefined' && module.exports) module.exports = Roam;
})();
