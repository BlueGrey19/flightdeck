/* The crew: pixel-art mascots (Blip and the four priority members), their mood
 * rules and the timing that makes them animate for a few seconds and then hold
 * still. Plain script: exposes window.Crew, and module.exports for Node tests. */
(function () {
  'use strict';

  var CREW = {
    blip: { g: '#c084fc', def: 'idle',
      pal: { a: '#e879f9', p: '#8b7cf6', P: '#6d5ae6', v: '#1e1b4b', h: '#d946ef', m: '#e879f9', f: 'var(--feet)', e: '#67e8f9', k: '#1b1640' },
      rows: ['.....a......', '.....p......', '...pppppp...', '..pppppppp..', '.hvvvvvvvvh.', '.hvvvvvvvvh.', '.hpppppppph.', '..pppppppPm.', '..ppppppPP..', '...PPPPPP...', '...f....f...', '..ff....ff..'],
      eye: 'e', eyes: 4, mouth: 7, beacon: [[5, 0]] },
    blipo: { g: '#fb923c', def: 'idle',
      pal: { a: '#fde047', p: '#fb923c', P: '#ea580c', v: '#431407', h: '#f97316', m: '#fde047', f: 'var(--feet)', e: '#67e8f9', k: '#431407' },
      rows: null, eye: 'e', eyes: 4, mouth: 7, beacon: [[5, 0]] },
    siren: { g: '#fb7185', def: 'idle',
      pal: { b: '#fde047', r: '#f43f5e', R: '#be123c', f: 'var(--feet)', k: '#3b0712' },
      rows: ['.....bb.....', '.....RR.....', '.r..rrrr..r.', '.rr.rrrr.rr.', '..rrrrrrrr..', '.rrrrrrrrrr.', '.rrrrrrrrrr.', '.rrrrrrrrrr.', '.rrrrrrrrrr.', '..RRRRRRRR..', '..f......f..', '.ff......ff.'],
      eye: 'k', eyes: 5, mouth: 8, beacon: [[5, 0], [6, 0]] },
    ember: { g: '#fbbf24', def: 'idle',
      pal: { F: '#f97316', o: '#fbbf24', O: '#d97706', f: 'var(--feet)', k: '#3a1d02' },
      rows: ['.....F......', '....FF..F...', '...FoFFFF...', '...FooooF...', '..oooooooo..', '.oooooooooo.', '.oooooooooo.', '.oooooooooo.', '.oooooooooo.', '..OOOOOOOO..', '..f......f..', '.ff......ff.'],
      eye: 'k', eyes: 5, mouth: 8, flick: true },
    mint: { g: '#2dd4bf', def: 'idle',
      pal: { t: '#2dd4bf', T: '#0d9488', w: '#ccfbf1', c: '#fda4af', k: '#042f2e' },
      rows: ['............', '............', '....tttt....', '..tttttttt..', '.twtttttttt.', '.tttttttttt.', 'tttttttttttt', 'tttttttttttt', 'tctttttttctt', '.tttttttttt.', '..TTTTTTTT..', '............'],
      eye: 'k', eyes: 6, mouth: 9 },
    drift: { g: '#94a3b8', def: 'sleep', halfEyes: true,
      pal: { g: '#94a3b8', G: '#64748b', w: '#e2e8f0', k: '#1e293b' },
      rows: ['............', '............', '............', '............', '............', '....gggg....', '..gggggggg..', '.gwgggggggg.', 'gggggggggggg', 'gggggggggggg', 'GGGGGGGGGGGG', '............'],
      eye: 'k', eyes: 7, mouth: 9 },
    // The Timesheet's night owl. No mouth: the beak does the job.
    hoot: { g: '#d6a77a', def: 'idle',
      pal: { b: '#b07d56', w: '#fff7ed', c: '#f5d0a9', y: '#f59e0b', k: '#2b1a0e' },
      rows: ['.b........b.', '.bb......bb.', '.bbbbbbbbbb.', 'bbwwwbbwwwbb', 'bbwwwbbwwwbb', 'bbwwwbbwwwbb', '.bbbbyybbbb.', '.bbccccccbb.', '.bccccccccb.', '.bbccccccbb.', '...y....y...', '..yy....yy..'],
      eye: 'k', eyes: 3, mouth: null }
  };
  CREW.blipo.rows = CREW.blip.rows;

  var Crew = {
    ANIM: 6000,
    BAND: { critical: 'siren', high: 'ember', medium: 'mint', low: 'drift' },
    MOODS: ['idle', 'happy', 'worried', 'cheer', 'gasp', 'sleep', 'thirsty', 'hurt', 'fainted']
  };

  function px(x, y, f, cls) {
    return '<rect' + (cls ? ' class="' + cls + '"' : '') + ' x="' + x + '" y="' + y + '" width="1.03" height="1.03" style="fill:' + f + '"/>';
  }

  // Hoot's palette drains as he gets worse: hurt is halfway to fainted (eye whites stay)
  var HOOT_HURT = { b: '#97775f', w: '#fff7ed', c: '#dfc7ad', y: '#cea054', k: '#2b1a0e' };
  var HOOT_FAINT = { b: '#7d7068', w: '#fff7ed', c: '#c9bdb2', y: '#a8a29e', k: '#2b1a0e' };

  /* Pilot Hoot (goggles, scarf: the brand mark) and Zip (a side-on jet): fixed art that takes a project colour.
     colour is any CSS colour (null = the classic orange scarf); the darker shade is mixed from it. Idle only, no moods.
     Zip's art stops at row 13, so his box is cropped to 16x14 and bottoms line up with Hoot's. */
  var PILOT = ['..............', '..............', '..bgg....ggb..', '.nncCnnnncCnn.', '..bbbbbbbbbb..', '.bbwwwbbwwwbb.', '.bbwkwbbwkwbb.', '.bbwwwbbwwwbb.', '..bbbbyybbbb..', '..bbppppppbb..', '..ssssssssss..', '..bbppppppbSS.', '....y....y..S.', '...yy....yy...'];
  var ZIP = ['................', '................', '................', '.DD.............', '.DDD............', '.DDDD.....WWW...', '..PPPPPPPWWWWW..', 'RPPPPPPPPPPPPPP.', 'FPPPPPPPPPPPEEPP', 'RPPPPPPPPPPPEAPP', '.LLLLLLLLLLPPPPP', '..LLLDDDDDLLLL..', '......DDDD......', '.......DD.......'];
  function darker(c) { return 'color-mix(in srgb,' + c + ' 75%,#000)'; }
  function art(who, rows, pal, eyeCh, w, h, g, size, still, plain) {
    var body = [], eyes = [];
    rows.forEach(function (row, y) { row.split('').forEach(function (ch, x) { if (pal[ch]) (ch === eyeCh ? eyes : body).push(px(x, y, pal[ch])); }); });
    return '<svg class="' + (plain ? 'plain' : 'sp crew idle' + (still ? ' still' : '') + '" data-who="' + who + '" data-mood="idle') + '" style="--g:' + g + ';width:' + size + 'px;height:' + size * h / w + 'px" width="' + size + '" height="' + size * h / w + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><g class="body">' + body.join('') + '<g class="eyes">' + eyes.join('') + '</g></g></svg>';
  }
  Crew.pilotSvg = function (colour, size, still, plain) { // plain: not a crew sprite (the logo: no animation, ignores the Show crew switch)
    var s = colour || '#fb923c', t = colour ? darker(colour) : '#ea580c';
    return art('pilot', PILOT, { b: '#b07d56', g: '#94a3b8', n: '#7c4a24', c: '#67e8f9', C: '#a5f3fc', w: '#fff7ed', k: '#2b1a0e', y: '#f59e0b', p: '#f5d0a9', s: s, S: t }, 'k', 14, 14, s, size, still, plain);
  };
  Crew.zipSvg = function (colour, size, still) {
    var c = colour || 'var(--purple)';
    return art('zip', ZIP, { P: c, D: darker(c), W: '#a5f3fc', E: '#ffffff', A: '#0b0f24', F: '#fbbf24', R: '#fb923c', L: '#e2e8f0' }, 'A', 16, 14, c, size, still);
  };

  Crew.svg = function (who, mood, size, still, colour) {
    if (who === 'pilot') return Crew.pilotSvg(colour, size, still);
    if (who === 'zip') return Crew.zipSvg(colour, size, still);
    var hoot = who === 'hoot', C = CREW[who];
    var P = hoot && mood === 'hurt' ? HOOT_HURT : hoot && mood === 'fainted' ? HOOT_FAINT : C.pal;
    var body = [], ec = P[C.eye], y = C.eyes, my = C.mouth;
    C.rows.forEach(function (row, ry) {
      row.split('').forEach(function (ch, x) {
        if (!P[ch]) return;
        var isBeacon = C.beacon && C.beacon.some(function (b) { return b[0] === x && b[1] === ry; });
        var isFlick = C.flick && ch === 'F' && ry < 2;
        // Hoot's feet get a side class so the patch's walk cycle can lift them in turn
        body.push(px(x, ry, P[ch], isBeacon ? 'beacon' : isFlick ? 'flick' : hoot && ry >= 10 ? (x < 6 ? 'ftl' : 'ftr') : ''));
      });
    });
    var eyes = [], mouth = [], extra = [], over = [];
    function cells(list, f, dst) { list.forEach(function (p) { (dst || over).push(px(p[0], p[1], f)); }); }
    if (hoot && mood === 'thirsty') { // droopy lids, pale chest, open beak, a sweat drop
      cells([[2, 3], [3, 3], [4, 3], [7, 3], [8, 3], [9, 3]], P.b);
      cells([2, 3, 4, 5, 6, 7, 8, 9].map(function (x) { return [x, 8]; }), '#e7c39b');
      cells([[5, 7], [6, 7]], P.k, mouth);
      extra.push('<g class="drop">' + px(12, 1, '#60a5fa') + px(12, 2, '#60a5fa') + px(11, 2, '#93c5fd') + '</g>');
    }
    if (hoot && mood === 'hurt') { // bruise beside and under the left eye, and half a cracked heart overhead
      cells([[1, 3], [2, 6], [3, 6], [4, 6]], '#a78bfa'); cells([[1, 4], [1, 5]], '#7c3aed');
      var crack = { '3,1': 1, '4,2': 1, '3,3': 1, '3,4': 1 }, outline = { '4,0': 1, '5,0': 1, '6,1': 1, '6,2': 1, '5,3': 1, '4,4': 1 }, hp = [];
      ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'].forEach(function (r, ry) {
        r.split('').forEach(function (ch, rx) {
          var k = rx + ',' + ry, f = crack[k] ? '#1a0f2e' : rx <= 3 || outline[k] ? '#f43f5e' : null;
          if (ch === 'X' && f) hp.push(px(8 / 3 + rx, ry - 14 / 3, f));
        });
      });
      // hflip: the patch mirrors him when he faces left; this keeps the filled half on the left
      extra.push('<g class="hflip"><g class="hbob">' + hp.join('') + '</g></g>');
    }
    [[3, -1], [8, 1]].forEach(function (e) {
      var x = e[0], side = e[1];
      if (hoot && mood === 'thirsty') eyes.push(px(x, y + 1, ec));
      else if (hoot && mood === 'hurt') eyes.push(px(x, y + 1, ec), px(x + side, y, P.b)); // pupil low under a drooping brown lid
      else if (hoot && mood === 'fainted') eyes.push(px(x - 1, y, ec), px(x + 1, y, ec), px(x, y + 1, ec), px(x - 1, y + 2, ec), px(x + 1, y + 2, ec));
      else if (mood === 'happy' || mood === 'cheer') eyes.push(px(x - 1, y + 1, ec), px(x, y, ec), px(x + 1, y + 1, ec));
      else if (mood === 'sleep') eyes.push(px(x, y + 1, ec), px(x - side, y + 1, ec));
      else if (mood === 'gasp') eyes.push(px(x, y, ec), px(x, y + 1, ec), px(x - side, y, ec), px(x - side, y + 1, ec));
      else if (mood === 'idle' && C.halfEyes) eyes.push(px(x, y + 1, ec), px(x - side, y + 1, ec), px(x, y, P.G || ec));
      else eyes.push(px(x, y, ec), px(x, y + 1, ec));
      if (mood === 'worried') eyes.push(px(x - side, y - 1, ec));
    });
    var k = P.k;
    if (my != null) { // Hoot has no mouth
      if (mood === 'idle') mouth.push(px(5, my, k), px(6, my, k));
      if (mood === 'happy') mouth.push(px(4, my, k), px(7, my, k), px(5, my + 1, k), px(6, my + 1, k));
      if (mood === 'worried') mouth.push(px(5, my, k), px(6, my, k), px(4, my + 1, k), px(7, my + 1, k));
      if (mood === 'cheer') mouth.push(px(4, my, k), px(5, my, k), px(6, my, k), px(7, my, k), px(5, my + 1, k), px(6, my + 1, k));
      if (mood === 'gasp') mouth.push(px(5, my, k), px(6, my, k), px(5, my + 1, k), px(6, my + 1, k));
    }
    if (hoot && mood === 'fainted') { // an empty heart blinking overhead
      var eh = [];
      ['.XX.XX.', 'X..X..X', 'X.....X', '.X...X.', '..X.X..', '...X...'].forEach(function (r, ry) {
        r.split('').forEach(function (ch, rx) { if (ch === 'X') eh.push(px(8 / 3 + rx, ry - 14 / 3, '#f43f5e')); });
      });
      extra.push('<g class="beat">' + eh.join('') + '</g>');
    }
    if (mood === 'worried') extra.push('<g class="drop">' + px(12, 2, '#60a5fa') + px(12, 3, '#60a5fa') + '</g>');
    if (mood === 'gasp') extra.push('<g class="bang">' + px(12, -3, '#f59e0b') + px(12, -2, '#f59e0b') + px(12, 0, '#f59e0b') + '</g>');
    if (mood === 'sleep') extra.push('<g class="zz">' + [[10, -3], [11, -3], [12, -3], [11, -2], [10, -1], [11, -1], [12, -1]].map(function (p) { return px(p[0], p[1], 'var(--zz)'); }).join('') + '</g>');
    if (mood === 'cheer') extra.push('<g class="spark">' + [[-1, 2], [-2, 3], [0, 3], [-1, 4]].map(function (p) { return px(p[0], p[1], '#f59e0b'); }).join('') + '</g>' +
      '<g class="spark">' + [[12, 0], [11, 1], [13, 1], [12, 2]].map(function (p) { return px(p[0], p[1], '#f472b6'); }).join('') + '</g>');
    return '<svg class="sp crew ' + mood + (still ? ' still' : '') + '" data-who="' + who + '" data-mood="' + mood + '" style="--g:' + C.g + ';width:' + size + 'px;height:' + size + 'px" width="' + size + '" height="' + size + '" viewBox="-2 -4 16 16" aria-hidden="true"><g class="body"' + (hoot && mood === 'fainted' ? ' transform="rotate(-14 6 6)"' : '') + '>' + body.join('') + over.join('') +
      '<g class="eyes">' + eyes.join('') + '</g>' + mouth.join('') + '</g>' + extra.join('') + '</svg>';
  };

  /* ---------- mood rules (pure) ---------- */
  function allDone(items) { return items.length > 0 && items.every(function (i) { return i.status === 'done'; }); }
  function anyBlocked(items) { return items.some(function (i) { return i.status === 'blocked'; }); }

  /* Hoot on the Timesheet: worried while a timer has run too long, then by how this
     week's two bars stand (TU.weekHealth): fainted, hurt (hearts), thirsty (droplets), worried (both at half), happy. */
  Crew.timesheetMood = function (h, longTimer) {
    if (longTimer) return 'worried';
    if (h.board.halves <= 1 || h.log.halves <= 1) return 'fainted';
    if (h.log.halves <= 4) return 'hurt';
    if (h.board.halves <= 4) return 'thirsty';
    if (h.board.halves <= 5 && h.log.halves <= 5) return 'worried';
    return h.board.halves >= 8 && h.log.halves >= 8 ? 'happy' : 'idle';
  };

  Crew.boardMood = function (items) {
    items = items || [];
    if (allDone(items)) return 'cheer';
    if (anyBlocked(items)) return 'worried';
    var done = items.filter(function (i) { return i.status === 'done'; }).length;
    if (items.length && done / items.length > 0.75) return 'happy';
    return 'idle';
  };

  Crew.bandMood = function (items, who) {
    items = items || [];
    if (allDone(items)) return 'cheer';
    if (anyBlocked(items)) return 'worried';
    return CREW[who] ? CREW[who].def : 'idle';
  };

  /* ---------- preference (per browser) ---------- */
  var KEY = 'triage.crew';
  Crew.enabled = function () {
    try { return localStorage.getItem(KEY) !== 'off'; } catch (_) { return true; }
  };
  Crew.setEnabled = function (on) {
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (_) {}
  };

  /* ---------- slots: animate on change or reaction, then hold still ---------- */
  var slots = {}, reactions = {}, info = {}, wake = null, wakers = [];
  function now() { return Date.now(); }

  function schedule(ms) {
    var at = now() + ms;
    if (wake && wake.at <= at) return;
    if (wake) clearTimeout(wake.t);
    wake = { at: at, t: setTimeout(function () { wake = null; wakers.forEach(function (fn) { fn(); }); }, ms) };
  }

  Crew.onWake = function (fn) { wakers.push(fn); };

  Crew.react = function (key, mood) {
    reactions[key] = { mood: mood, until: now() + Crew.ANIM };
    schedule(Crew.ANIM + 20);
  };

  function slot(key, boardMood) {
    var t = now(), r = reactions[key];
    if (r && t < r.until) {
      slots[key] = { mood: r.mood, react: true };
      schedule(r.until - t + 20); // an earlier timer may fire first; make sure this reaction's end is still due
      return { mood: r.mood, still: false };
    }
    var s = slots[key];
    if (!s) s = slots[key] = { mood: boardMood, since: t };
    else if (s.react) s = slots[key] = { mood: boardMood, since: 0 };
    else if (s.mood !== boardMood) s = slots[key] = { mood: boardMood, since: t };
    var left = s.since + Crew.ANIM - t;
    if (left > 0) schedule(left + 20);
    return { mood: boardMood, still: left <= 0 };
  }

  function slotInner(key) {
    var d = info[key], s = slot(key, d.mood);
    var still = s.still && !d.live; // a live slot never holds still
    return { html: Crew.svg(d.who, s.mood, d.size, still, d.colour), sig: s.mood + (still ? ':still' : '') };
  }

  /* Markup for a mood slot; Crew.refresh() redraws it in place when a timer ends. */
  Crew.slotHTML = function (key, who, boardMood, size, live, colour) {
    if (!Crew.enabled()) return '';
    info[key] = { who: who, mood: boardMood, size: size, live: live, colour: colour };
    var r = slotInner(key);
    return '<span class="crew-slot" data-crew-slot="' + key + '" data-sig="' + r.sig + '">' + r.html + '</span>';
  };

  Crew.refresh = function () {
    if (typeof document === 'undefined') return;
    var els = document.querySelectorAll('[data-crew-slot]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], key = el.getAttribute('data-crew-slot');
      if (!info[key]) continue;
      var r = slotInner(key);
      if (el.getAttribute('data-sig') !== r.sig) { el.innerHTML = r.html; el.setAttribute('data-sig', r.sig); }
    }
  };

  /* A fixed sprite (lineup, empty-column hint). Nothing when the crew is off. */
  Crew.sprite = function (who, mood, size, still, colour) {
    return Crew.enabled() ? Crew.svg(who, mood, size, still, colour) : '';
  };

  /* Sprite plus speech bubble (the sprite animates once, then holds still).
     Without the crew it's just the text. */
  Crew.bubble = function (who, mood, size, html, colour) {
    if (!Crew.enabled()) return '<p class="empty">' + html + '</p>';
    return '<div class="bubble-row">' + Crew.slotHTML('bubble-' + who, who, mood, size, false, colour) + '<p class="bubble empty">' + html + '</p></div>';
  };

  /* ---------- Hoot's patch: a strip of grass he walks across now and then ---------- */
  var SPRITE = 48; // Hoot's svg box in px: 3px per art pixel, 16 art pixels
  var HERO_WIDE = 900; // below this hero width the patch drops under the title at 200px

  Crew.patchWide = function (heroW) { return heroW >= HERO_WIDE; };

  /* The signed-in user's unit character (or null): walks with Hoot on the wide patch only. */
  var buddyCh = null;
  Crew.setBuddy = function (ch) { buddyCh = ch || null; };

  /* Scene geometry for a patch width: wide (>= 320px) adds the tree, mailbox and bench. All px. */
  Crew.layout = function (width) {
    var w = Math.max(200, Math.min(640, Math.round(width) || 200)), tx = 3 * Math.round((w - 69) / 3), bx = 3 * Math.round(w * 0.3 / 3);
    return { w: w, wide: w >= 320, tx: tx, bx: bx, bl: bx - 4 + (buddyCh && w >= 320 ? 3 : 0), l1: Math.min(w - SPRITE, tx - 30), l2: tx - 2 }; // bl: on the bench, l1: at the trunk, l2: under the hollow
  };

  /* Sky for a mood: clear, dull (worried/thirsty), over (hurt) or storm (fainted). */
  Crew.weather = function (mood) {
    return mood === 'fainted' ? 'storm' : mood === 'hurt' ? 'over' : mood === 'worried' || mood === 'thirsty' ? 'dull' : 'clear';
  };

  /* The next walk for a mood, or null when he just lies there. x, width and spriteW are px.
     stop ({kind: 'bench' | 'tree', to}) sends him there instead of anywhere, unless the mood rules it out
     (worried keeps running, hurt can't hop up into the hollow). */
  var SPEEDS = { thirsty: 18, hurt: 15, worried: 60 }; // px per second
  Crew.walkPlan = function (mood, x, width, spriteW, rand, stop) {
    if (mood === 'fainted') return null;
    rand = rand || Math.random;
    var max = width - spriteW, to, kind = null;
    if (stop && mood !== 'worried' && !(stop.kind === 'tree' && mood === 'hurt')) { to = stop.to; kind = stop.kind; }
    else if (mood === 'worried') to = x < max / 2 ? max * 0.7 + rand() * max * 0.3 : rand() * max * 0.3; // runs to the far side
    else {
      to = rand() * max;
      if (Math.abs(to - x) < 20) to = x < max / 2 ? Math.min(max, x + 20 + rand() * 40) : Math.max(0, x - 20 - rand() * 40);
    }
    to = Math.round(to);
    var speed = SPEEDS[mood] || 30;
    return {
      to: to, ms: Math.round(Math.abs(to - x) / speed * 1000), stop: kind,
      rest: mood === 'hurt' ? 800 : 0,
      hop: !kind && mood === 'happy' && rand() < 0.5,
      next: Math.round(mood === 'worried' ? 3000 + rand() * 2000 : 20000 + rand() * 20000)
    };
  };

  function sq(x, y, f, cls, delay, o) {
    return '<rect' + (cls ? ' class="' + cls + '"' : '') + ' x="' + x + '" y="' + y + '" width="3" height="3" style="fill:' + f + (o != null ? ';opacity:' + o : '') + (delay ? ';animation-delay:' + delay + 's' : '') + '"/>';
  }
  function cells(rows, x, y, f, cls) { // a 3px-cell sprite from 'X' rows
    var s = '';
    rows.forEach(function (r, ry) { r.split('').forEach(function (ch, rx) { if (ch === 'X') s += sq(x + rx * 3, y + ry * 3, f, cls); }); });
    return s;
  }

  /* Scenery plus the walker holding Hoot's live slot. '' when the crew is off.
     Light/dark and the weather colours come from CSS (.nt = night only, .dy = day only, --var fills). */
  Crew.patchHTML = function (mood, width) {
    if (!Crew.enabled()) return '';
    var L = Crew.layout(width), w = L.w, wide = L.wide, tx = L.tx, bx = L.bx, bd = wide && !!buddyCh, bxl = bd ? bx - 36 : bx, wx = Crew.weather(mood), i;
    var happy = mood === 'happy', calm = happy || mood === 'idle', wilt = mood === 'fainted', droop = wx === 'dull' || mood === 'hurt';
    var tiles = Math.ceil(w / 198), nr, s1 = '', cl = '', s2 = '', fx = '';
    var sx = wide ? 3 * Math.round(w * 0.5 / 3) : 160; // sun / moon x
    function free(x) { return x <= w - 12 && !(wide && (x > tx - 6 || (x >= bxl - 6 && x <= bx + 42))); }
    // stars (night)
    var stars = { clear: [[30, 9, '#fde68a', 0], [87, 18, '#cbd5ff', 0.5], [141, 8, '#cbd5ff', 1.1], [176, 21, '#fde68a', 0.8]], dull: [[30, 9, '#fde68a', 0], [141, 8, '#cbd5ff', 1.1]], over: [[87, 18, '#cbd5ff', 0.5]], storm: [] }[wx];
    if (happy) stars = stars.concat([[9, 24, '#cbd5ff', 0.3], [58, 6, '#fde68a', 0.9], [114, 12, '#fde68a', 0.2], [160, 33, '#cbd5ff', 1.4], [193, 6, '#cbd5ff', 0.6], [66, 30, '#fde68a', 1]]);
    for (i = 0; i < tiles; i++) stars.forEach(function (s) {
      var x = s[0] + i * 198, y = s[1] + (i % 2) * (s[1] > 14 ? -3 : 6);
      if (x < w - 3 && !(wide && x > tx - 3 && y < 24)) s1 += sq(x, y, s[2], 'nt star', s[3] + i * 0.3, wx === 'over' ? 0.5 : 1);
    });
    if (wide && (wx === 'clear' || wx === 'dull')) s1 += cells(['.XXX.', 'XXX..', 'XX...', 'XXX..', '.XXX.'], sx, 6, '#fef3c7', 'nt'); // crescent moon
    if (wx === 'clear' || wx === 'dull') { // sun (day); happy: bigger, with a glow and four rays
      var sun = happy ? '#fcd34d' : '#fbbf24';
      if (happy) {
        s1 += '<circle class="dy" cx="' + (sx + 15) + '" cy="17" r="21" style="fill:url(#hpGlow)"/>';
        [[10, -5], [10, 17], [-1, 6], [21, 6]].forEach(function (p) { s1 += sq(sx + p[0] + 2, 6 + p[1], sun, 'dy'); });
        [[5, 0], [14, 0], [5, 9], [14, 9]].forEach(function (p) { s1 += sq(sx + p[0], 4 + p[1], sun, 'dy'); });
      }
      [[8, 0], [11, 0], [5, 3], [8, 3], [11, 3], [14, 3], [5, 6], [8, 6], [11, 6], [14, 6], [8, 9], [11, 9]].forEach(function (p) { s1 += sq(sx + p[0], 4 + p[1], sun, 'dy'); });
    }
    // clouds: 3px-cell, small 15x6 or big 24x9; the lower row is a shade darker unless the sky is clear
    function cloud(x, y, big, cls) {
      var rows = big ? [[6, 9, 12], [3, 6, 9, 12, 15, 18], [0, 3, 6, 9, 12, 15, 18, 21]] : [[3, 6], [0, 3, 6, 9, 12]], s = '';
      rows.forEach(function (r, k) { r.forEach(function (cx) { s += sq(x + cx, y + k * 3, wx === 'clear' ? '#fff' : k === rows.length - 1 ? 'var(--cc2)' : 'var(--cc1)', cls); }); });
      return s;
    }
    if (wx === 'dull') { s1 += cloud(sx + 2, 11, false, 'dy'); if (wide) s1 += cloud(sx - 3, 12, false, 'nt'); } // half covers the sun / moon
    var layout = { clear: [[40, 10, 0], [104, 16, 0]], dull: [[30, 8, 1], [100, 16, 0], [135, 3, 1]], over: [[0, 0, 1], [46, 5, 0], [80, 1, 1], [132, 6, 0], [160, 0, 1], [12, 13, 0], [104, 14, 0], [50, 10, 1], [136, 13, 1]], storm: [] }[wx];
    if (wx === 'storm') for (i = 0; i < 11; i++) layout.push([i * 18, (i % 2) * 3, 1]);
    if (happy) layout = layout.slice(0, 1);
    for (i = 0; i <= Math.ceil((w + 198) / 198); i++) layout.forEach(function (c) {
      var x = c[0] + i * 198, y = c[1] + (wx === 'clear' ? (i % 2) * (c[1] > 12 ? -6 : 3) : 0);
      if (x < w + 3) cl += cloud(x, y, !!c[2], wx === 'clear' ? 'dy' : '');
    });
    // lightning flicker (night, storm)
    if (wx === 'storm') s1 += '<rect class="nt lt" x="0" y="0" width="' + w + '" height="56" style="fill:#e6efff;opacity:0"/>';
    // puddles
    if (wx === 'storm') for (i = 0; i < tiles * 2; i++) {
      var pu = 40 + i * 97;
      if (pu < w - 20 && !(wide && pu > bxl - 12 && pu < bx + 42) && !(wide && pu > tx - 6)) s2 += sq(pu, 50, 'var(--pud1)') + sq(pu + 3, 50, 'var(--pud2)');
    }
    if (wide) { // the tree: round canopy, a trunk with a hollow Hoot hops up into, a mailbox beside it and a bench
      [7, 11, 13, 15, 15, 13, 11].forEach(function (n, r) {
        var c0 = (15 - n) / 2;
        for (var c = 0; c < n; c++) {
          var col = r >= 5 ? 's' : (r <= 2 && c < 3 && c0 + c < 7) ? 'h' : (r + c) % 5 === 0 && r > 2 ? 's' : (r + c) % 7 === 3 && r < 4 ? 'h' : 'm';
          s2 += sq(tx + (c0 + c) * 3, 1 + r * 3, 'var(--t-' + col + ')');
        }
      });
      for (var r2 = 0; r2 < 10; r2++) { // trunk 7 cells wide from y 22, flared roots on the last two rows
        var flare = r2 >= 8;
        for (var c2 = flare ? -1 : 0; c2 < (flare ? 8 : 7); c2++) s2 += sq(tx + 12 + c2 * 3, 22 + r2 * 3, c2 <= 0 && !flare ? 'var(--b-h)' : c2 >= 6 ? 'var(--b-d)' : 'var(--b-m)');
      }
      s2 += cells(['.XXX.', 'XXXXX', 'XXXXX', 'XXXXX', '.XXX.'], tx + 15, 25, 'var(--hol)'); // the hollow
      s2 += sq(tx + 21, 34, '#b45309', 'nt glow', 0, 0.8) + sq(tx + 24, 34, '#f59e0b', 'nt glow', 0.6, 0.8) + sq(tx + 21, 37, '#f59e0b', 'nt glow', 1.2, 0.8);
      var mb = tx + 51;
      for (i = 0; i < 3; i++) s2 += sq(mb + 3, 42 + i * 3, 'var(--b-d)');
      for (i = 0; i < 4; i++) s2 += sq(mb + i * 3, 36, 'var(--mb1)') + sq(mb + i * 3, 39, 'var(--mb2)');
      s2 += sq(mb + 9, 33, 'var(--flag)');
      var bn = bd ? 26 : 13; // the bench grows to seat the companion too
      for (i = 0; i < bn; i++) s2 += sq(bxl + i * 3, 44, i === 0 ? 'var(--b-h)' : 'var(--b-m)'); // bench
      s2 += sq(bxl, 47, 'var(--b-d)') + sq(bxl + (bn - 1) * 3, 47, 'var(--b-d)');
    }
    s2 += '<rect x="0" y="50" width="' + w + '" height="3" style="fill:#3fd176"/><rect x="0" y="53" width="' + w + '" height="3" style="fill:#14532d"/>';
    var T1 = wilt ? '#a3a35a' : droop ? '#6fbf8a' : '#3fd176', T2 = wilt ? '#7f7f3f' : droop ? '#4aa56d' : '#22c55e';
    for (i = 0; i < tiles; i++) [24, 102, 171].forEach(function (gx) {
      var x = gx + i * 200;
      if (free(x + 3)) s2 += sq(x, 47, T1) + sq(x + 3, 44, T2) + sq(x + 6, 47, T1) + sq(x + 3, 47, T2);
    });
    // flowers: normal, extra in bloom when happy, drooping when dull or hurt, flat and wilted when fainted
    var COL = ['#f472b6', '#fde047', '#c4b5fd'], flowers = [[66, COL[0]]], ci = 1;
    if (w >= 440) flowers.push([3 * Math.round(w * 0.62 / 3), COL[0]]);
    if (happy) for (i = 0; i < tiles; i++) [45, 84, 138, 156].forEach(function (x) { flowers.push([x + i * 200, COL[1 + (ci++ % 2)]]); });
    flowers.forEach(function (f) {
      var x = f[0];
      if (!free(x)) return;
      if (wilt) s2 += sq(x, 47, '#a3a35a') + sq(x + 3, 47, '#8b7a85');
      else if (droop) s2 += sq(x, 47, '#6fbf8a') + sq(x, 44, '#6fbf8a') + sq(x + 3, 44, '#cdb4c4');
      else s2 += sq(x, 47, '#22c55e') + sq(x, 44, f[1]);
    });
    // Hoot's head in the hollow (shown by Crew.walk while he is "inside"), with a lid layer for the blink
    var peek = '';
    if (wide) {
      var face = { b: '#b07d56', w: '#fff7ed', k: '#2b1a0e', y: '#f59e0b', c: '#f5d0a9' }, pk = '';
      ['b...b', 'bbbbb', 'wkbkw', 'bbybb', '.ccc.'].forEach(function (r, ry) {
        r.split('').forEach(function (ch, rx) { if (ch !== '.') pk += sq(rx * 3, ry * 3, face[ch]); if (ry === 2 && ch !== 'b' && ch !== 'y') pk += sq(rx * 3, 6, '#b07d56', 'lid'); });
      });
      peek = '<g class="peek" transform="translate(' + (tx + 15) + ' 25)">' + pk + '</g>';
    }
    // in front of Hoot: rain across the whole patch, and critters (idle / happy, wide only)
    if (wx === 'storm') for (i = 0, nr = Math.round(w / 12); i < nr; i++) {
      var ry0 = (i * 17) % 36 + 6;
      fx += '<rect class="rain" x="' + Math.round(i * w / nr + (i * 7) % 6) + '" y="' + ry0 + '" width="2" height="6" style="--f:' + (52 - ry0) + 'px;animation-delay:' + (-((i * 13) % 10) / 10) + 's;animation-duration:' + (0.75 + (i % 3) * 0.15) + 's"/>';
    }
    if (wide && calm) {
      [[-34, 24, 0], [-16, 10, 1.3], [10, 30, 2.6], [40, 14, 0.7]].forEach(function (f, k) {
        fx += '<rect class="nt ff" x="' + Math.min(w - 6, tx + f[0]) + '" y="' + f[1] + '" width="2" height="2" rx="1" style="--dx:' + (k % 2 ? -7 : 6) + 'px;--dy:' + (k % 3 ? 5 : -6) + 'px;animation-delay:' + f[2] + 's"/>';
      });
      var bxc = Math.round(w * 0.42), pts = [[-30, 10], [-12, -4], [8, 6], [28, -8], [44, 8], [24, 18], [-4, 14], [-24, 0]].map(function (p) { return [bxc + p[0], 24 + p[1]]; });
      fx += '<style>@keyframes hpbf{' + pts.concat([pts[0]]).map(function (p, k) { return (k / pts.length * 100).toFixed(2) + '%{transform:translate(' + p[0] + 'px,' + p[1] + 'px)}'; }).join('') + '}</style>' +
        '<g class="dy bf"><rect class="wl" x="0" y="0" width="3" height="3"/><rect x="3" y="0" width="2" height="3" style="fill:#4a2c14"/><rect class="wr" x="5" y="0" width="3" height="3"/></g>';
    }
    return '<svg class="patch-scene" aria-hidden="true" width="' + w + '" height="56" viewBox="0 0 ' + w + ' 56" style="width:' + w + 'px" data-wx="' + wx + '" data-mood="' + mood + '" shape-rendering="crispEdges">' +
      '<defs><radialGradient id="hpGlow"><stop offset="0" stop-color="rgba(253,224,71,.5)"/><stop offset=".68" stop-color="rgba(253,224,71,0)"/></radialGradient></defs>' +
      s1 + '<g class="cl">' + cl + '</g>' + s2 + peek + '</svg>' +
      (bd ? '<span class="buddy-walker"><span class="buddy-face"></span></span>' : '') + // behind Hoot
      '<span class="hoot-walker"><span class="hoot-face">' + Crew.slotHTML('hoot', 'hoot', mood, SPRITE, true) + '</span></span>' +
      (fx ? '<svg class="patch-scene patch-fx" aria-hidden="true" width="' + w + '" height="56" viewBox="0 0 ' + w + ' 56" style="width:' + w + 'px" shape-rendering="crispEdges">' + fx + '</svg>' : '');
  };

  /* The walker. Position, facing and any walk or stop in progress live here, not in the DOM:
     the Timesheet re-renders the patch often, and each render calls Crew.walk() to pick up where he was. */
  var W = { x: 0, face: 1, nextAt: 0, mv: null, act: null, ri: 0, lay: null, lw: 0 }, wtimer = null, whost = null, wlisten = false;
  var ROUTE = ['bench', 0, 'tree', 0, 0]; // wide patch: the bench, anywhere, the hollow, anywhere, anywhere, round again

  function paint(w, x) { W.x = x; w.style.transition = 'none'; w.style.transform = 'translateX(' + x + 'px)'; }
  function go(w, to, ms, limp) {
    void w.offsetWidth; // commit the painted start so the transition runs from it
    w.style.transition = 'transform ' + ms + 'ms linear'; w.style.transform = 'translateX(' + to + 'px)';
    w.classList.add('walking'); w.classList.toggle('limp', limp);
  }
  function halt(w) { w.classList.remove('walking', 'limp'); }
  function moodOf(w) { var s = w.querySelector('svg.sp'); return s && s.getAttribute('data-mood'); }

  // A stop at the bench (sits 5s) or the tree (hops into the hollow, head out ~4s, hops down), as a function of time since arrival.
  // Returns ms until the next change, or 0 when finished.
  var STOP_MS = { bench: 5600, tree: 6200 };
  function clearAct(w) {
    w.classList.remove('sit', 'leapup', 'leapdown'); w.style.visibility = ''; w.style.animationDelay = '';
    var pk = w.parentNode.querySelector('.peek'); if (pk) { pk.style.opacity = 0; pk.classList.remove('blink'); }
  }
  function actAt(w, kind, e) {
    var l1 = W.lay.l1, l2 = W.lay.l2, pk = w.parentNode.querySelector('.peek'), left;
    clearAct(w);
    if (e >= STOP_MS[kind]) return 0;
    if (kind === 'bench') {
      halt(w);
      if (e < 200) left = 200 - e;
      else if (e < 5200) { w.classList.add('sit'); left = 5200 - e; }
      else left = 5600 - e;
      return left;
    }
    function arc(cls, from, to, t0, ms) { paint(w, from + (to - from) * (e - t0) / ms); go(w, to, t0 + ms - e, false); halt(w); w.classList.add(cls); w.style.animationDelay = -(e - t0) + 'ms'; }
    if (e < 600) { paint(w, l1); halt(w); left = 600 - e; }
    else if (e < 1100) { arc('leapup', l1, l2, 600, 500); left = 1100 - e; }
    else if (e < 5500) {
      W.face = -1; w.firstChild.classList.add('left'); paint(w, l2); halt(w); w.style.visibility = 'hidden';
      if (e >= 1300 && e < 5300) { pk.style.opacity = 1; pk.classList.toggle('blink', e >= 3200 && e < 3350); }
      left = [1300, 3200, 3350, 5300, 5500].filter(function (t) { return t > e; })[0] - e;
    }
    else if (e < 6100) { arc('leapdown', l2, l1, 5500, 600); left = 6100 - e; }
    else { paint(w, l1); halt(w); left = 6200 - e; }
    return left;
  }

  function driveAct(w) {
    wtimer = null;
    if (!document.contains(w)) return;
    var a = W.act, left = actAt(w, a.kind, Date.now() - a.t0);
    if (left > 0) { wtimer = setTimeout(function () { driveAct(w); }, left); return; }
    W.act = null; W.nextAt = Date.now() + a.next;
    later(w);
  }

  // Runs the current walk from wherever the clock says he is: leg, rest (hurt), leg, arrival.
  function drive(w) {
    wtimer = null;
    if (!document.contains(w)) return;
    var m = W.mv, e = Date.now() - m.t0, half = m.rest ? m.ms / 2 : m.ms, mid = m.rest ? (m.from + m.to) / 2 : m.to, left;
    if (e < half) { paint(w, m.from + (mid - m.from) * e / half); left = half - e; go(w, mid, left, m.rest > 0); }
    else if (e < half + m.rest) { paint(w, mid); halt(w); left = half + m.rest - e; }
    else if (e < m.ms + m.rest) { paint(w, mid + (m.to - mid) * (e - half - m.rest) / (m.ms - half)); left = m.ms + m.rest - e; go(w, m.to, left, true); }
    else {
      paint(w, m.to); halt(w); W.mv = null;
      if (m.stop) { W.act = { kind: m.stop, t0: Date.now(), next: m.next }; return driveAct(w); }
      W.nextAt = Date.now() + m.next;
      if (m.hop) { w.classList.add('hop'); w.addEventListener('animationend', function () { w.classList.remove('hop'); }, { once: true }); }
      return later(w);
    }
    wtimer = setTimeout(function () { drive(w); }, left);
  }

  function start(w) {
    wtimer = null;
    if (!document.contains(w)) return;
    var r = W.lay.wide ? ROUTE[W.ri++ % ROUTE.length] : 0, stop = r === 'bench' ? { kind: r, to: W.lay.bl } : r === 'tree' ? { kind: r, to: W.lay.l1 } : null;
    var p = Crew.walkPlan(moodOf(w), W.x, whost.clientWidth || 200, SPRITE, null, stop);
    if (!p) return;
    if (p.to !== W.x) W.face = p.to > W.x ? 1 : -1;
    w.firstChild.classList.toggle('left', W.face < 0);
    W.mv = { from: W.x, to: p.to, ms: p.ms, rest: p.rest, hop: p.hop, stop: p.stop, next: p.next, t0: Date.now() };
    drive(w);
  }

  function later(w) { wtimer = setTimeout(function () { start(w); }, Math.max(0, W.nextAt - Date.now())); }

  /* The companion: keeps about 60px behind Hoot (42 when he is hurt) at 1.15x his speed, sits beside him on the bench,
     waits left of the trunk while he is in the hollow, and stands by him when he has fainted. Ticks every 100ms; Crew.walk restarts it. */
  var B = { x: null, side: -1, key: '', t: null };
  function buddyShow(bw, x, face, pose, walking) {
    bw.style.transition = bw.style.transform ? 'transform 100ms linear' : 'none'; bw.style.transform = 'translateX(' + x + 'px)';
    bw.classList.toggle('walking', walking);
    var f = bw.firstChild, key = pose + '|' + face;
    f.classList.toggle('left', face < 0);
    if (B.key !== key || !f.firstChild) { B.key = key; f.innerHTML = Crew.unitSvg(buddyCh, SPRITE, false, pose); }
  }
  function buddyTick() {
    var bw = whost && whost.querySelector('.buddy-walker'), w = whost && whost.querySelector('.hoot-walker');
    if (!bw || !w || !document.contains(bw)) { clearInterval(B.t); B.t = null; return; }
    var mood = moodOf(w), max = whost.clientWidth - SPRITE, wf = mood === 'hurt' || mood === 'worried' ? ' worry drop' : '', gap = mood === 'hurt' ? 42 : 60;
    var hx = new DOMMatrixReadOnly(getComputedStyle(w).transform).m41, sit = w.classList.contains('sit'), hid = w.style.visibility === 'hidden';
    function cl(v) { return Math.max(0, Math.min(max, v)); }
    var want = hx + B.side * gap;
    if (want < 0 || want > max) { B.side = -B.side; want = hx + B.side * gap; }
    if (B.x === null) B.x = cl(hx - gap);
    var d = cl(sit ? W.lay.bl - 39 : hid ? W.lay.l1 : want) - B.x, vb = (SPEEDS[mood] || 30) * 1.15;
    var st = Math.max(-vb * 0.1, Math.min(vb * 0.1, d)), mv = Math.abs(st) > 0.01;
    B.x = cl(B.x + st);
    buddyShow(bw, Math.round(B.x * 10) / 10, mv ? (st > 0 ? 1 : -1) : sit || hid ? 1 : W.face, (mv ? 'walk' : sit && Math.abs(d) < 2 ? 'sit' : hid && Math.abs(d) < 2 ? 'look' : 'stand') + wf, mv);
  }
  function buddyStart(host, still) {
    clearInterval(B.t); B.t = null;
    var bw = host.querySelector('.buddy-walker');
    if (!bw) return;
    if (still) { // fainted, tab hidden or reduced motion: placed once beside him, no walking
      var m = moodOf(host.querySelector('.hoot-walker')), max = host.clientWidth - SPRITE;
      var g = m === 'fainted' ? 39 : m === 'hurt' ? 42 : 60;
      B.x = W.x - g < 0 ? Math.min(max, W.x + g) : W.x - g; // no room on his left: stands on his right
      return buddyShow(bw, B.x, 1, m === 'fainted' ? 'alarm' : 'walk strideA' + (m === 'hurt' || m === 'worried' ? ' worry drop' : ''), false);
    }
    buddyTick();
    B.t = setInterval(buddyTick, 100);
  }

  /* Call after the patch's markup is (re)written. One pending timer at most; a new call replaces it. */
  Crew.walk = function (host) {
    clearTimeout(wtimer); wtimer = null;
    var w = host && host.querySelector('.hoot-walker');
    if (!w) return;
    whost = host;
    if (!wlisten && typeof document !== 'undefined') {
      wlisten = true;
      document.addEventListener('visibilitychange', function () { if (whost) Crew.walk(whost); });
    }
    var hw = host.clientWidth || 200, still = moodOf(w) === 'fainted' || document.hidden || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (W.lw !== hw) { W.lw = hw; W.mv = W.act = null; W.x = Math.min(W.x, hw - SPRITE); } // resized: stops and targets moved
    W.lay = Crew.layout(hw);
    if (still && W.mv) { W.x = W.mv.to; W.mv = null; } // a walk cut short (tab hidden, he fainted) ends where it was heading
    if (still && W.act) { if (W.act.kind === 'tree') W.x = W.lay.l1; W.act = null; }
    paint(w, W.x);
    w.firstChild.classList.toggle('left', W.face < 0 && moodOf(w) !== 'fainted');
    buddyStart(host, still);
    if (still) return;
    if (W.act) return driveAct(w);
    if (W.mv) return drive(w);
    if (!W.nextAt) W.nextAt = Date.now() + 1500 + Math.random() * 1500;
    later(w);
  };

  /* ---------- unit characters ----------
   * What a unit picks for itself: body, colour, eyes, headwear (+ a headwear colour for cap, bow and
   * headphones). 12x12 art on the same 16x16 grid as Crew.svg, origin (-2,-4). top = head-top row,
   * eyes = first of 2 eye rows, ex = eye columns, hy = first row of the headphone cups. */
  var UBODIES = [
    { top: 2, eyes: 5, ex: [3, 8], hy: 5, rows: ['............', '............', '....oooo....', '..ohhooooO..', '.ohoooooooO.', '.oooooooooO.', '.oooooooooO.', '.ooooooooOO.', '.oooooooOOO.', '..OOOOOOOO..', '...O....O...', '..OO....OO..'] },
    { top: 2, eyes: 4, ex: [3, 8], hy: 4, rows: ['............', '............', '.hhhhhhhhhh.', '.hooooooooO.', 'OooooooooooO', 'OooooooooooO', '.oooooooooO.', '.ooOoOoOooO.', '.OOOOOOOOOO.', '..OO....OO..', '..OO....OO..', '.OOO....OOO.'] },
    { top: 1, eyes: 3, ex: [4, 7], hy: 3, rows: ['............', '....oooo....', '...hooooO...', '..hooooooO..', '..ooooooOO..', '..ooooooOO..', '..ooooooOO..', '..ooooooOO..', '..ooooooOO..', '..ooooooOO..', '...OOOOOO...', '...OO..OO...'] },
    { top: 2, eyes: 7, ex: [4, 7], hy: 4, rows: ['............', '............', '...oooooo...', '.ooohhooooo.', 'oohhooooohhO', 'oooooooooooO', 'OOOOOOOOOOOO', '...ssssss...', '...ssssss...', '...sssssO...', '..OOOOOOOO..', '............'] },
    { top: 1, eyes: 4, ex: [3, 8], hy: 4, rows: ['............', '....oooo....', '..ohhooooO..', '.ohoooooooO.', '.oooooooooO.', '.oooooooooO.', '.ooooooooOO.', '.oooooooooO.', '.oooooooooO.', '.ooooooooOO.', '.oooooooooO.', '.oo.oo.oo.O.'] },
    { top: 2, eyes: 4, ex: [3, 8], hy: 4, rows: ['............', '.oO......Oo.', '.oooooooooo.', '.ohoooooooO.', '.oooooooooO.', '.oooooooooO.', '.ooooOOoooo.', '.oooooooooO.', '.ooooooooOO.', '..OOOOOOOO..', '..OO....OO..', '..OO....OO..'] },
    { top: 2, eyes: 3, ex: [3, 8], hy: 4, rows: ['............', '............', '..ooo..ooo..', '.ohoooooooO.', '.oooooooooO.', 'oooooooooooO', 'oooooooooooO', 'oooooooooooO', '.ooooooooOO.', '.OOOOOOOOOO.', '.OO......OO.', 'OOO......OOO'] },
    { top: 1, eyes: 4, ex: [3, 8], hy: 4, rows: ['............', '....oooo....', '..ohhooooO..', '.ohoooooooO.', '.oooooooooO.', '.oooooooooO.', '.oooooooooO.', '.oooooooooO.', '.ooooooooOO.', '..OOOOOOOO..', '.OO.OO.OO.O.', 'OO..OO.OO..O'] },
    { top: 1, eyes: 3, ex: [4, 7], hy: 3, rows: ['............', '....oooo....', '...hooooO...', '...oooooO...', 'oo.oooooO.oo', 'oo.oooooO.oo', 'ooooooooOOoo', '...oooooO...', '...oooooO...', '..tttttttt..', '...tttttu...', '....tttu....'] },
    { top: 4, eyes: 6, ex: [3, 8], hy: 6, rows: ['...oo..oo...', '...oo..oo...', '...oh..ho...', '...oh..ho...', '..oooooooo..', '.ohoooooooO.', '.oooooooooO.', '.oooooooooO.', '.ooooooooOO.', '..OOOOOOOO..', '..OO....OO..', '..OO....OO..'] }
  ];
  var UCOLORS = [['#8b5cf6', '#5b34c4', '#c4b0ff'], ['#38bdf8', '#0e7fb8', '#a5e4ff'], ['#14b8a6', '#0b7c70', '#7ae8da'], ['#a3e635', '#5f9a10', '#d9f99d'], ['#fbbf24', '#b97a06', '#fde68a'], ['#fb7a5c', '#c2432a', '#ffb8a5'], ['#e0287a', '#9f1050', '#ff7eb0'], ['#64748b', '#3d4a5e', '#a9b6c9'], ['#ef4444', '#b91c1c', '#fca5a5']];
  var UHCOL = UCOLORS.concat([['#f8fafc', '#cbd5e1', '#ffffff'], ['#1e1b2e', '#0b0a14', '#4b5563']]);
  var UAUTO = [9, 5, 8, 0, 0, 2, 9, 4, 9]; // a contrasting headwear colour for each body colour
  var UFIX = { k: '#141230', s: '#f4ecdc', t: '#c2652d', u: '#8f451c', P: '#7a86e0', Q: '#4d58b0', y: '#fde047', Y: '#d4a017', m: '#22d3ee', R: '#f43f5e', S: '#be123c', W: '#ffffff', X: '#cbd5e1', G: '#1b1640', Z: '#0a0a14', l: '#dff5ff', T: '#94a3b8', g: '#fde047', j: 'rgba(253,224,71,0.4)', F: '#f9a8d4', N: '#22c55e' };
  Crew.UNIT = {
    bodies: ['blob', 'robot', 'bean', 'mushroom', 'ghost', 'cat', 'frog', 'octopus', 'cactus', 'bunny'],
    colors: ['violet', 'sky', 'teal', 'lime', 'amber', 'coral', 'rose', 'slate', 'red'],
    hatColors: ['violet', 'sky', 'teal', 'lime', 'amber', 'coral', 'rose', 'slate', 'red', 'white', 'black'],
    swatch: UHCOL.map(function (c) { return c[0]; }), // body colours first, then white and black
    eyes: ['dots', 'big', 'sleepy', 'happy', 'determined', 'glasses', 'sunglasses'],
    hats: ['none', 'tophat', 'cap', 'crown', 'bow', 'headphones', 'antenna', 'flower'],
    colored: ['cap', 'bow', 'headphones'],
    eyeRows: UBODIES.map(function (b) { return b.eyes; }) // each body's first eye row (roam.js peeks up to the eyes)
  };
  Crew.autoHatColor = function (color) { return UAUTO[color]; };

  // A unit's own colour (the body colour of its character).
  Crew.unitColor = function (ch) { return UCOLORS[Math.max(0, Math.min(8, ch.color | 0))][0]; };

  // A little 32x16 pixel plane facing right in the given stripe/tail colour; closed = canopy shut (no pilot gap). size is the width in px.
  var PLANE = ['................................', '................................', '................................', '................................', '..TT............................', '..TTT...........................', '..TTTT..........................', '..TTTTT.............WW.......P..', '..TTTTTB.............WW......P..', '..BBBBBBBB........BBBBBBBBBN.P..', '...BBBBBBBBBBBBBBBBBBBBBBBBNNP..', '...SSSSSSSSSSSSSSSSSSSSSSSSNNP..', '....DDDDDDDDDDDDDDDDDDDDDDDN.P..', '..........SSSSSSSSSSSSSS.....P..', '............K.......K...........', '...........KKK.....KKK..........'];
  Crew.planeSvg = function (colour, closed, size) {
    var pal = { B: '#f1f5f9', S: colour, D: '#cbd5e1', W: '#a5f3fc', P: '#94a3b8', K: '#334155', T: colour, N: '#64748b' }, out = [];
    PLANE.forEach(function (row, y) {
      for (var x = 0; x < 32; x++) {
        var c = pal[row.charAt(x)];
        if (closed && y === 8 && x >= 12 && x <= 16) c = '#a5f3fc';
        if (closed && y === 9 && x >= 10 && x <= 17) c = '#67e8f9';
        if (c) out.push(px(x, y, c));
      }
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16" width="' + size + '" height="' + (size / 2) + '" shape-rendering="crispEdges" style="stroke:none" aria-hidden="true">' + out.join('') + '</svg>';
  };

  // An SVG string of a unit's character. Static unless animate (only the builder preview does).
  Crew.unitSvg = function (ch, size, animate, pose) {
    var bi = Math.max(0, Math.min(9, ch.body | 0)), ci = Math.max(0, Math.min(8, ch.color | 0));
    var eyes = ch.eyes || 'dots', hat = ch.hat || 'none';
    var B = UBODIES[bi], C = UCOLORS[ci], t = B.top, y = B.eyes, L = B.ex[0], R = B.ex[1];
    var hci = ch.hatColor, H = UHCOL[typeof hci === 'number' && hci >= 0 && hci <= 10 ? hci : UAUTO[ci]];
    var pal = { o: C[0], O: C[1], h: C[2], a: H[0], b: H[1], c: H[2] };
    var out = [];
    // pose (companion only): space-separated tokens: walk, strideA (frozen stride), sit, look (up), worry (brows), drop (sweat), alarm (worry + "!" + bob)
    var tk = ' ' + (pose || '') + ' ', has = function (t) { return tk.indexOf(' ' + t + ' ') >= 0; };
    var alarm = has('alarm'), sit = has('sit'), look = has('look'), worry = has('worry') || alarm, sA = has('strideA');
    var LIFT = [1, 1, 1, 0, 0, 1, 1, 1, 0, 1][bi], LEG = [10, 9, 11, 11, 11, 10, 10, 10, 11, 10][bi]; // legs to lift (else it hops); first leg row, hidden when sitting
    function add(x, py, c, cls, pc) { out.push(px(x + 2, py + 4 + (sA && pc === 'bd-l' ? -1 : 0), pal[c] || UFIX[c], animate ? cls : pose ? pc : '')); }
    function ext(r) { var row = B.rows[r], l = 0, rr = 11; while (l < 12 && row.charAt(l) === '.') l++; while (rr >= 0 && row.charAt(rr) === '.') rr--; return [l, rr]; }
    B.rows.forEach(function (row, ry) { for (var rx = 0; rx < 12; rx++) if (row.charAt(rx) !== '.' && !(sit && ry >= LEG)) add(rx, ry, row.charAt(rx), '', LIFT && ry >= LEG ? (rx < 6 ? 'bd-l' : 'bd-r') : ''); });
    var pairs = [[L - 1, L], [R, R + 1]], x, dy0 = look ? -1 : 0;
    if (worry && (eyes === 'sleepy' || eyes === 'happy' || eyes === 'determined')) eyes = 'dots'; // calm eyes read as calm, so dots first
    if (eyes === 'dots' || eyes === 'determined') {
      B.ex.forEach(function (ex) { add(ex, y + dy0, 'k', 'uc-eye'); add(ex, y + 1 + dy0, 'k', 'uc-eye'); });
      if (eyes === 'determined') { add(L - 1, y - 1, 'k'); add(L, y - 1, 'k'); add(L + 1, y, 'k'); add(R + 1, y - 1, 'k'); add(R, y - 1, 'k'); add(R - 1, y, 'k'); }
    } else if (eyes === 'big') {
      pairs.forEach(function (p) { p.forEach(function (ex) { add(ex, y + dy0, ex === p[0] ? 'W' : 'k', 'uc-eye'); add(ex, y + 1 + dy0, 'k', 'uc-eye'); }); });
    } else if (eyes === 'sleepy') {
      pairs.forEach(function (p) { add(p[0], y + 1 + dy0, 'k'); add(p[1], y + 1 + dy0, 'k'); });
    } else if (eyes === 'happy') {
      B.ex.forEach(function (ex) { add(ex - 1, y + 1, 'k'); add(ex, y + dy0, 'k'); add(ex + 1, y + 1, 'k'); });
    } else if (eyes === 'glasses') {
      B.ex.forEach(function (ex) {
        add(ex, y - 1, 'G'); add(ex, y + 2, 'G'); add(ex - 1, y, 'G'); add(ex + 1, y, 'G'); add(ex - 1, y + 1, 'G'); add(ex + 1, y + 1, 'G');
        add(ex, look ? y + 1 : y, 'l'); add(ex, look ? y : y + 1, 'k');
      });
      for (x = L + 2; x < R - 1; x++) add(x, y, 'G');
    } else if (eyes === 'sunglasses') {
      B.ex.forEach(function (ex) { for (var dx = -1; dx <= 1; dx++) { add(ex + dx, y + dy0, 'Z'); add(ex + dx, y + 1 + dy0, 'Z'); } add(ex - 1, y + dy0, 'l'); });
      for (x = L + 2; x < R - 1; x++) add(x, y + dy0, 'Z');
    }
    if (worry) B.ex.forEach(function (ex, i) { var bx = ex + (i === 0 ? 1 : -1); if (B.rows[y - 1] && B.rows[y - 1].charAt(bx) !== '.') add(bx, y - 1, 'k'); }); // brows
    if (hat === 'tophat') {
      for (x = 4; x <= 7; x++) { add(x, t - 3, x === 7 ? 'Q' : 'P'); add(x, t - 2, 'y'); }
      for (x = 3; x <= 8; x++) add(x, t - 1, x === 8 ? 'Q' : 'P');
    } else if (hat === 'cap') {
      for (x = 4; x <= 7; x++) add(x, t - 2, x === 4 ? 'c' : 'a');
      for (x = 3; x <= 7; x++) add(x, t - 1, 'a');
      for (x = 8; x <= 10; x++) add(x, t - 1, 'b');
    } else if (hat === 'crown') {
      [3, 5, 6, 8].forEach(function (cx) { add(cx, t - 2, 'y'); });
      for (x = 3; x <= 8; x++) add(x, t - 1, x === 5 || x === 6 ? 'm' : x === 8 ? 'Y' : 'y');
    } else if (hat === 'bow') {
      [4, 5, 7, 8].forEach(function (bx) { add(bx, t - 2, 'a'); });
      add(6, t - 2, 'b'); add(5, t - 1, 'a'); add(6, t - 1, 'b'); add(7, t - 1, 'a');
    } else if (hat === 'headphones') {
      var e0 = ext(t), eh = ext(B.hy), lc = Math.max(1, eh[0]), rc = Math.min(10, eh[1]);
      for (x = e0[0]; x <= e0[1]; x++) add(x, t - 1, 'a');
      for (var r = t; r < B.hy; r++) { var e = ext(r); add(Math.max(0, e[0] - 1), r, 'a'); add(Math.min(11, e[1] + 1), r, 'a'); }
      for (var dy = 0; dy < 3; dy++) { add(lc - 1, B.hy + dy, 'b'); add(lc, B.hy + dy, 'a'); add(rc, B.hy + dy, 'a'); add(rc + 1, B.hy + dy, 'b'); }
    } else if (hat === 'antenna') {
      add(5, t - 1, 'T'); add(5, t - 2, 'T');
      add(5, t - 3, 'g', 'uc-glow'); add(6, t - 3, 'g', 'uc-glow');
      add(4, t - 3, 'j', 'uc-glow'); add(7, t - 3, 'j', 'uc-glow'); add(5, t - 4, 'j', 'uc-glow'); add(6, t - 4, 'j', 'uc-glow');
    } else if (hat === 'flower') {
      add(6, t - 3, 'F'); add(5, t - 2, 'F'); add(7, t - 2, 'F'); add(6, t - 2, 'y'); add(6, t - 1, 'N');
    }
    if (pose && has('drop')) out.push(px(14, t + 5, '#60a5fa', 'bd-dp'), px(14, t + 6, '#60a5fa', 'bd-dp')); // sweat drop and "!" on the same cells as Hoot's
    if (alarm) [t - 3, t - 2, t].forEach(function (r) { out.push(px(14, r + 4, '#f59e0b', 'bd-bg')); });
    var gt = sit ? 'translate(0 ' + (11 - LEG) + ')' : sA && !LIFT ? 'translate(0 -1)' : ''; // sit: seat lowered to Hoot's seat level
    var delay = -((bi * 0.37 + ci * 0.21) % 1.6).toFixed(2);
    if (pose) return '<svg class="uchar" viewBox="0 0 16 16" aria-hidden="true" focusable="false" style="width:' + size + 'px;height:' + size +
      'px;stroke:none;fill:none;display:block;flex:none;shape-rendering:crispEdges"><g class="bd-g' + (LIFT ? '' : ' bd-nl') + (alarm ? ' bd-al' : '') + '"' + (gt ? ' transform="' + gt + '"' : '') + '>' + out.join('') + '</g></svg>';
    return '<svg class="uchar" viewBox="0 0 16 16" aria-hidden="true" focusable="false" style="width:' + size + 'px;height:' + size +
      'px;stroke:none;fill:none;display:block;flex:none;shape-rendering:crispEdges"><g' + (animate ? ' class="uc-bob" style="animation-delay:' + delay + 's"' : '') + '>' + out.join('') + '</g></svg>';
  };

  // A race medal: ribbon tails, a round medal and a banner with the race year in 3x5 pixel digits (all four digits from 32px up, else the last two).
  // size is the height in px; the width follows. 1st twinkles.
  var BPAL = [
    { o: '#fbbf24', O: '#b97a06', h: '#fde68a', r: '#e0287a', R: '#9f1050', n: '#6b4200' },
    { o: '#cbd5e1', O: '#64748b', h: '#f8fafc', r: '#38bdf8', R: '#0e7fb8', n: '#334155' },
    { o: '#e08a4a', O: '#8f451c', h: '#f5b987', r: '#14b8a6', R: '#0b7c70', n: '#4a220a' }
  ];
  var BDIG = { 0: 'XXXX.XX.XX.XXXX', 1: '.X.XX..X..X.XXX', 2: 'XXX..XXXXX..XXX', 3: 'XXX..XXXX..XXXX', 4: 'X.XX.XXXX..X..X', 5: 'XXXX..XXX..XXXX', 6: 'XXXX..XXXX.XXXX', 7: 'XXX..X..X.X..X.', 8: 'XXXX.XXXXX.XXXX', 9: 'XXXX.XXXX..XXXX' };
  var BHW = [2, 3, 4, 4, 4, 4, 4, 3, 2];
  Crew.badgeSvg = function (place, year, size) {
    place = Math.max(1, Math.min(3, place | 0 || 1));
    var P = BPAL[place - 1], full = size >= 32, txt = String(year).slice(full ? -4 : -2), W = full ? 19 : 11, cx = (W - 1) / 2, out = [], ry, dx;
    function add(x, y, f, cls) { out.push('<rect' + (cls ? ' class="' + cls + '"' : '') + ' x="' + x + '" y="' + y + '" width="1" height="1" style="fill:' + f + '"/>'); }
    for (ry = 0; ry < 4; ry++) for (dx = 1; dx <= 3; dx++) { add(cx - dx, ry, dx === 1 ? P.R : P.r); add(cx + dx, ry, dx === 3 ? P.R : P.r); }
    for (ry = 0; ry < 9; ry++) {
      for (dx = -BHW[ry]; dx <= BHW[ry]; dx++) {
        var ad = Math.abs(dx), ring = ad === BHW[ry] || ry === 0 || ry === 8 || (ry > 0 && ad > BHW[ry - 1]) || (ry < 8 && ad > BHW[ry + 1]);
        add(cx + dx, 2 + ry, ring ? P.O : !ring && ((ry === 2 && dx <= -2) || (ry === 3 && dx === -3)) ? P.h : P.o);
      }
    }
    for (ry = 0; ry < 9; ry++) for (dx = 0; dx < W; dx++) add(dx, 9 + ry, ry === 0 || ry === 8 || dx === 0 || dx === W - 1 ? P.O : P.h);
    var x0 = (W - (txt.length * 4 - 1)) / 2;
    txt.split('').forEach(function (ch, k) {
      var g = BDIG[ch] || BDIG[0];
      for (var i = 0; i < 15; i++) if (g.charAt(i) === 'X') add(x0 + k * 4 + i % 3, 11 + Math.floor(i / 3), P.n);
    });
    if (place === 1) {
      var sx = W - 2;
      [[sx, 1], [sx - 1, 2], [sx, 2], [sx + 1, 2], [sx, 3]].forEach(function (p) { add(p[0], p[1], p[0] === sx && p[1] === 2 ? 'var(--bd-s)' : 'var(--bd-s2)', 'uc-glow'); });
      add(0, 6, 'var(--bd-s)', 'uc-glow');
    }
    var label = ['1st', '2nd', '3rd'][place - 1] + ' place, Race ' + year;
    return '<svg class="bdg" viewBox="0 0 ' + W + ' 18" role="img" aria-label="' + label + '" style="width:' + Math.round(W * size / 18) + 'px;height:' + size +
      'px;stroke:none;fill:none;display:block;flex:none;shape-rendering:crispEdges"><title>' + label + '</title>' + out.join('') + '</svg>';
  };

  if (typeof window !== 'undefined') window.Crew = Crew;
  if (typeof module !== 'undefined' && module.exports) module.exports = Crew;
})();
