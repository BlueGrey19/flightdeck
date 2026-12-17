/* Small time helpers shared by the browser (window.TimeUtil) and the Node tests
 * (module.exports). Pure functions, no DOM. Days are local-time 'YYYY-MM-DD'. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TimeUtil = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var MAX_MINS = 1440; // one entry is at most a day

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // '90', '1h30', '1h 30m', '1.5h', '1:30', '45m', '2h' -> minutes (1..1440), else null.
  function parseDuration(str) {
    if (typeof str !== 'string') return null;
    var s = str.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!s) return null;
    var m, mins = null;
    if ((m = /^(\d+):(\d{1,2})$/.exec(s))) {
      if (+m[2] < 60) mins = +m[1] * 60 + +m[2];
    } else if ((m = /^(\d+(?:[.,]\d+)?) ?h(?:ours?|rs?)?$/.exec(s))) {
      mins = Math.round(parseFloat(m[1].replace(',', '.')) * 60);
    } else if ((m = /^(\d+) ?h(?:ours?|rs?)? ?(\d+) ?(?:m|min|mins|minutes?)?$/.exec(s))) {
      if (+m[2] < 60) mins = +m[1] * 60 + +m[2];
    } else if ((m = /^(\d+) ?(?:m|min|mins|minutes?)$/.exec(s))) {
      mins = +m[1];
    } else if ((m = /^(\d+)$/.exec(s))) {
      mins = +m[1];
    }
    return mins != null && mins >= 1 && mins <= MAX_MINS ? mins : null;
  }

  // 135 -> '2h 15m', 45 -> '45m', 120 -> '2h', 0 -> '0m'
  function fmtMins(m) {
    m = Math.max(0, Math.round(m || 0));
    var h = Math.floor(m / 60), r = m % 60;
    if (!h) return r + 'm';
    return r ? h + 'h ' + r + 'm' : h + 'h';
  }

  // The old rule (each entry rounded up to a quarter hour). Kept for company-system ticks stored before dayRound.
  function roundUp15(m) { return Math.ceil(m / 15) * 15; }
  // As Zoho Sprints bills: up to the next quarter hour, but 1-2 minutes past a quarter fall back to it.
  function roundQ(m) {
    if (m <= 0) return 0;
    if (m < 15) return 15;
    var r = m % 15;
    return r === 0 ? m : r <= 2 ? m - r : m - r + 15;
  }
  // One item's entries for one day: the exact minutes are added per category, then each sum is rounded once.
  function dayRound(entries) {
    var by = {}, c, sum = 0;
    (entries || []).forEach(function (e) { c = catOf(e); by[c] = (by[c] || 0) + e.mins; });
    for (c in by) sum += roundQ(by[c]);
    return sum;
  }
  // One item's time entries, rounded the way the Timesheet does: per day and category, added then rounded once.
  function itemRounded(entries) {
    var by = {}, n = 0, d;
    (entries || []).forEach(function (e) { (by[e.day] = by[e.day] || []).push(e); });
    for (d in by) n += dayRound(by[d]);
    return n;
  }

  // A Date, or a 'YYYY-MM-DD' string, as a local Date at midnight/the same moment.
  function toDate(d) {
    if (typeof d === 'string') {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
      return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(NaN);
    }
    return d instanceof Date ? d : new Date(d);
  }

  function localDay(date) {
    var d = toDate(date);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // The Monday (YYYY-MM-DD) of the week (Mon-Sun) containing the date.
  function weekStart(date) {
    var d = toDate(date);
    var back = (d.getDay() + 6) % 7; // Monday = 0 ... Sunday = 6
    return localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back));
  }

  function addDays(day, n) {
    var d = toDate(day);
    return localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
  }

  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // 'Tue 24 Nov'
  function dayLabel(day) {
    var d = toDate(day);
    return DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()];
  }
  function dowShort(day) { return DOW[toDate(day).getDay()]; }

  // Live counter: 42 -> '0:42', 3725 -> '1:02:05'
  function fmtClock(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return h ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
  }

  // Timesheet categories, as in the company time log. Every entry has one.
  var CATS = ['Build', 'Research', 'Scoping', 'Training/Workshop', 'Testing & Troubleshooting', 'Client Amendments',
    'External Meetings', 'Internal Meetings', 'Brainstorms', 'Other'];
  // The category of an item's latest entry that has one (the default for its next entry), else 'Other'.
  function lastCat(it) {
    var t = (it && it.time) || [];
    for (var i = t.length - 1; i >= 0; i--) if (CATS.indexOf(t[i].cat) >= 0) return t[i].cat;
    return 'Other';
  }
  // Entries from before categories existed count as 'Other'.
  function catOf(e) { return CATS.indexOf(e && e.cat) >= 0 ? e.cat : 'Other'; }

  /* ---------- Hoot's health: this week's board time (droplets) and company-system time (hearts) ---------- */
  var DAY_CAP = 360; // 6h a day is the target; more than that doesn't make up for another day
  var FULL_DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function dowFull(day) { return FULL_DOW[toDate(day).getDay()]; }

  /* ---------- Days off: South African public holidays (built in) and the user's own leave/sick/one-off holidays ---------- */
  var HOL_CACHE = {};
  // Anonymous Gregorian algorithm -> Easter Sunday as a Date.
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31), dy = (h + l - 7 * m + 114) % 31 + 1;
    return new Date(y, mo - 1, dy);
  }
  // { 'YYYY-MM-DD': name } for a year, including the Monday (or next free day) after a holiday that falls on a Sunday.
  function holidays(year) {
    if (HOL_CACHE[year]) return HOL_CACHE[year];
    var out = {}, base = [], es = easter(year), e = localDay(es);
    [['01-01', "New Year's Day"], ['03-21', 'Human Rights Day'], ['04-27', 'Freedom Day'], ['05-01', "Workers' Day"],
      ['06-16', 'Youth Day'], ['08-09', "National Women's Day"], ['09-24', 'Heritage Day'], ['12-16', 'Day of Reconciliation'],
      ['12-25', 'Christmas Day'], ['12-26', 'Day of Goodwill']].forEach(function (x) { base.push([year + '-' + x[0], x[1]]); });
    base.push([addDays(e, -2), 'Good Friday'], [addDays(e, 1), 'Family Day']);
    base.forEach(function (x) { out[x[0]] = x[1]; });
    base.forEach(function (x) {
      if (toDate(x[0]).getDay() !== 0) return;
      var d = addDays(x[0], 1);
      while (out[d]) d = addDays(d, 1);
      out[d] = x[1] + ' (observed)';
    });
    return (HOL_CACHE[year] = out);
  }
  function holidayName(day) { return holidays(+String(day).slice(0, 4))[day] || ''; }
  function isWeekday(day) { var w = toDate(day).getDay(); return w >= 1 && w <= 5; }
  // daysOff: the board's { day: 'leave'|'sick'|'holiday' }. -> { kind: 'public'|'leave'|'sick'|'holiday', name } or null.
  function dayOff(day, daysOff) {
    if (!isWeekday(day)) return null;
    var n = holidayName(day), k = daysOff && daysOff[day];
    if (n) return { kind: 'public', name: n };
    if (k === 'leave' || k === 'sick' || k === 'holiday') return { kind: k, name: k === 'holiday' ? 'Public holiday' : k === 'leave' ? 'Leave' : 'Sick' };
    return null;
  }

  // boardMins / logMins: { 'YYYY-MM-DD': mins }. Weekdays only. Target: 6h per workday up to yesterday,
  // except days off (daysOff = the board's map; public holidays always), which have no target.
  // Each bar is 0..10 halves; the numerator counts every weekday Mon..today, each capped at 6h.
  function weekHealth(today, boardMins, logMins, daysOff) {
    var mon = weekStart(today), n = Math.min(5, (toDate(today).getDay() + 6) % 7 + 1), target = 0, i, day;
    var out = { target: 0, board: { num: 0, halves: 10 }, log: { num: 0, halves: 10 } }, lost = { b: 0, l: 0 };
    for (i = 0; i < n; i++) {
      day = addDays(mon, i);
      var b = Math.min(boardMins[day] || 0, DAY_CAP), l = Math.min(logMins[day] || 0, DAY_CAP);
      out.board.num += b; out.log.num += l;
      if (day < today && !dayOff(day, daysOff)) {
        target += DAY_CAP; lost.b += DAY_CAP - b; lost.l += DAY_CAP - l;
      }
    }
    out.target = target;
    // Bars start the week full and drain with each workday's shortfall: four missed days (Mon–Thu) empty them,
    // so on Friday a week with nothing logged shows empty. Any shortfall costs at least half an icon.
    [['board', 'b'], ['log', 'l']].forEach(function (k) { out[k[0]].halves = Math.max(0, 10 - Math.ceil(lost[k[1]] * 10 / (4 * DAY_CAP))); });
    return out;
  }

  // What of a week's Mon-Fri board time isn't ticked in the company system. items: [{ project, time: [{ day, mins, cat }] }],
  // coTicks: { day: { project: mins } }. A project's day total (per item, day and category: exact minutes added, then rounded
  // once, as the Timesheet does) counts when it's above 0 and has no tick or a stale one. A tick equal to the old per-entry
  // rounded total still counts as done. -> { days: [{ day, projects, mins, changed }], total }
  function missingLog(monday, items, coTicks) {
    var out = { days: [], total: 0 }, i, k, tot = {}, old = {};
    (items || []).forEach(function (it) {
      var p = it.project || '(no project)', byDay = {};
      (it.time || []).forEach(function (e) {
        (byDay[e.day] = byDay[e.day] || []).push(e);
        var key = e.day + '\n' + p; old[key] = (old[key] || 0) + roundUp15(e.mins);
      });
      Object.keys(byDay).forEach(function (day) { var key = day + '\n' + p; tot[key] = (tot[key] || 0) + dayRound(byDay[day]); });
    });
    for (i = 0; i < 5; i++) {
      var d = { day: addDays(monday, i), projects: [], mins: 0, changed: [] };
      for (k in tot) {
        var at = k.indexOf('\n'), p = k.slice(at + 1), t = ((coTicks || {})[d.day] || {})[p] || 0;
        if (k.slice(0, at) !== d.day || !tot[k] || t === tot[k] || t === old[k]) continue;
        d.projects.push(p); d.mins += tot[k]; if (t) d.changed.push(p);
      }
      if (!d.projects.length) continue;
      d.projects.sort(function (a, b) { return a.localeCompare(b); }); d.changed.sort(function (a, b) { return a.localeCompare(b); });
      out.days.push(d); out.total += d.mins;
    }
    return out;
  }

  return {
    holidays: holidays, holidayName: holidayName, dayOff: dayOff, isWeekday: isWeekday,
    weekHealth: weekHealth, missingLog: missingLog, dowFull: dowFull, CATS: CATS, lastCat: lastCat, catOf: catOf,
    MAX_MINS: MAX_MINS, parseDuration: parseDuration, fmtMins: fmtMins, roundUp15: roundUp15, roundQ: roundQ, dayRound: dayRound, itemRounded: itemRounded,
    toDate: toDate, localDay: localDay, weekStart: weekStart, addDays: addDays, dayLabel: dayLabel, dowShort: dowShort, fmtClock: fmtClock
  };
});
