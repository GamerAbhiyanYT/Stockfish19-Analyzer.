/*
 * Copyright (C) 2026 GamerAbhiyan — GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 * Antarmuka utama: Main, Profile, Settings, lawan bot, riwayat, editor FEN, impor, tentang.
 * Berkomunikasi dengan app.js hanya lewat window.AX.
 */
(function () {
  'use strict';
  var AX = window.AX, C = window.Chess;
  if (!AX) return;
  var REPO = 'https://github.com/GamerAbhiyanYT/Stockfish19-Analyzer.';
  function tr(s, p) { return window.tr(s, p); }
  function store(k, d) { var v = AX.store.get(k, d); return v === null || v === undefined ? d : v; }
  function keep(k, v) { AX.store.set(k, v); }

  /* ------------------------------------------------------------------ bot */
  var BOTS = [
    { id: 'sari', name: 'Sari', elo: 400, tier: 'Beginner', quote: 'I am still learning!', skin: ['#fdd9a8', '#e0673d'], depth: 1, multipv: 8, window: 600, random: 0.3 },
    { id: 'budi', name: 'Budi', elo: 1000, tier: 'Casual', quote: 'Coffee first, then I move.', skin: ['#c3e2ff', '#2f6fb3'], depth: 4, multipv: 5, window: 220, random: 0.08 },
    { id: 'dewi', name: 'Dewi', elo: 1800, tier: 'Advanced', quote: 'Keep your king safe.', skin: ['#ddceff', '#6a47b8'], uciElo: 1800, time: 1000 },
    { id: 'arka', name: 'GM Arka', elo: 2800, tier: 'Grandmaster', quote: 'Show me what you can do.', skin: ['#bdf0d2', '#10251a'], uciElo: 2800, time: 1500 }
  ];
  function customCfg() {
    var c = { kind: 'elo', elo: store('customElo', 1500), skill: 20, think: 'time', ms: 1000, depth: 12 }, saved = store('customBot', {});
    for (var k in saved) c[k] = saved[k];
    return c;
  }
  function setCustom(k, v) { var c = customCfg(); c[k] = v; keep('customBot', c); }
  function customLabel(c) { return c.kind === 'elo' ? 'ELO ' + c.elo : 'Skill ' + c.skill; }
  function customBot() {
    var c = customCfg(), b = { id: 'custom', name: tr('Custom bot'), elo: c.kind === 'elo' ? c.elo : 'Skill ' + c.skill, tier: 'Custom', quote: 'Let us play.', skin: ['#ffe9a8', '#8a6d1d'] };
    if (c.kind === 'elo') b.uciElo = c.elo; else b.skill = c.skill;
    if (c.think === 'time') b.time = c.ms; else b.depth = c.depth;
    return b;
  }
  function botById(id) {
    if (id === 'custom') return customBot();
    return BOTS.filter(function (b) { return b.id === id; })[0] || null;
  }
  var TIMES = [{ id: '3|2', min: 3, inc: 2 }, { id: '10|0', min: 10, inc: 0 }, { id: '30|0', min: 30, inc: 0 }, { id: '∞', min: 0, inc: 0 }];
  function avatar(b) {
    var s = '<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="' + b.skin[0] + '"/><path d="M12 64c2-14 10-20 20-20s18 6 20 20z" fill="' + b.skin[1] + '"/>' +
      '<circle cx="32" cy="29" r="14" fill="#e9b48a"/><path d="M17 28c-1-22 31-22 30 0-4-3-6-7-6-9-6 6-16 8-24 9z" fill="#2a1a14"/>' +
      '<circle cx="27" cy="30" r="1.8" fill="#222"/><circle cx="37" cy="30" r="1.8" fill="#222"/><path d="M27 36q5 4 10 0" stroke="#7a3b2a" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';
    var d = el('span', 'av'); d.innerHTML = s; return d;
  }

  /* -------------------------------------------------------------- riwayat */
  var HKEY = 'history', HMAX = 100;
  function history() { var a = AX.store.get(HKEY, []); return Array.isArray(a) ? a : []; }
  function saveEntry(e) {
    if (!e.moves || !e.moves.length) return false;
    var key = e.fen + '|' + e.moves.join(' '), old = null;
    var list = history().filter(function (x) { if (x.fen + '|' + x.moves.join(' ') === key) { old = x; return false; } return true; });
    if (old) { for (var k in old) if (e[k] === undefined) e[k] = old[k]; if (e.white === 'White' && old.white) { e.white = old.white; e.black = old.black; } }
    e.date = Date.now();
    list.unshift(e);
    keep(HKEY, list.slice(0, HMAX));
    return true;
  }
  function outcome(e) {
    if (!e.me || !e.result || e.result === '*') return null;
    if (e.result === '1/2-1/2') return 'draw';
    return (e.result === '1-0') === (e.me === 'w') ? 'win' : 'loss';
  }
  function myAccuracy(e) {
    if (!e.accuracy || !e.me) return null;
    var v = parseFloat(e.accuracy.split(' / ')[e.me === 'w' ? 0 : 1]);
    return isNaN(v) ? null : v;
  }
  function streak() {
    var s = store('streak', { day: '', n: 0 }), today = new Date().toDateString();
    if (s.day !== today) {
      var y = new Date(Date.now() - 86400000).toDateString();
      s = { day: today, n: s.day === y ? s.n + 1 : 1 }; keep('streak', s);
    }
    return s.n;
  }

  /* -------------------------------------------------------------- bantuan DOM */
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  var ICON = {
    bot: 'M12 3v3M7 6h10a3 3 0 013 3v7a3 3 0 01-3 3H7a3 3 0 01-3-3V9a3 3 0 013-3zM9 11v2M15 11v2M9 16h6',
    review: 'M10 17a7 7 0 100-14 7 7 0 000 14zM15 15l6 6M7 12l2-3 2 2 3-4',
    fen: 'M3 3h14v7M3 3v14h7M3 10h14M10 3v14M14 20l6-6 2 2-6 6h-2z',
    puzzle: 'M8 7a2 2 0 100-4 2 2 0 000 4zM6 9h4l1 8H5zM4 21h8M17 3a4 4 0 00-2 7v2h4v-2a4 4 0 00-2-7zM16 15h2',
    learn: 'M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v13',
    history: 'M4 12a8 8 0 108-8 8 8 0 00-7 4M4 4v4h4M12 8v5l3 2',
    bell: 'M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4',
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
    user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM5 21c1-5 4-7 7-7s6 2 7 7',
    sliders: 'M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M7 16v4'
  };
  function icon(name) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[name]); s.appendChild(p); return s;
  }
  function miniBoard(fen) {
    var m = el('span', 'mini'), rows = fen.split(' ')[0].split('/');
    rows.forEach(function (row, r) {
      var f = 0;
      row.split('').forEach(function (ch) {
        if (/\d/.test(ch)) { for (var i = 0; i < +ch; i++) sq(r, f++, null); }
        else sq(r, f++, ch);
      });
    });
    function sq(r, f, ch) {
      var cell = el('i', ((r + f) % 2 ? 'd' : 'l') + (ch && ch === ch.toUpperCase() ? ' w' : ''));
      if (ch) {
        var code = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();
        var piece = AX.pieceNode(('PNBRQK'.indexOf(code[1]) + 1) | ((code[0] === 'w' ? 0 : 1) << 3));
        if (piece) cell.appendChild(piece);
      }
      m.appendChild(cell);
    }
    return m;
  }
  function entryFen(e) {
    try { var p = C.Position.fromFen(e.fen); e.moves.forEach(function (u) { p.make(p.parseUci(u)); }); return p.fen(); }
    catch (x) { return e.fen; }
  }

  /* -------------------------------------------------------------------- layar */
  var root = el('div'); root.id = 'home'; root.hidden = true; document.body.appendChild(root);
  var modal = el('div'); modal.id = 'uiModal'; modal.hidden = true; document.body.appendChild(modal);
  var view = 'main', stack = [], opt = { bot: 'dewi', color: 'w', time: '10|0' }, filter = 'all', scanMode = false;
  var NAV = ['main', 'profile', 'settings'];

  function show(v) {
    v = v || 'main'; if (v === 'home') v = 'main';
    if (window.Study && v !== view) window.Study.leave();
    view = v; root.hidden = false; render(); root.scrollTop = 0;
  }
  function hide() { root.hidden = true; chrome(); }
  function header(title, right) {
    var h = el('div', 'u-head');
    add(h, btn('u-back', '‹', function () { show('main'); }), el('h1', '', title), right);
    return h;
  }
  function pill(text, fn) { return fn ? btn('u-pill', text, fn) : el('span', 'u-pill', text); }
  function segmented(items, cur, fn) {
    var row = el('div', 'u-seg');
    items.forEach(function (it) { var b = btn(cur === it[0] ? 'on' : '', it[1], function () { fn(it[0]); }); b.dataset.seg = it[0]; row.appendChild(b); });
    return row;
  }
  function render() {
    // Nav dibuat sekali dan dibiarkan di tempatnya; hanya isi layar yang dibuat ulang.
    if (!navBar) { navBar = nav(); root.appendChild(navBar.el); }
    Array.prototype.slice.call(root.childNodes).forEach(function (c) { if (c !== navBar.el) root.removeChild(c); });
    root.className = 'v-' + view;
    root.classList.toggle('liquid-off', !store('homeLiquid', true));
    var fn = { main: renderMain, profile: renderProfile, settings: renderSettings, bots: renderBots, history: renderHistory, editor: renderEditor, puzzles: renderPuzzles, learn: renderLearn, about: renderAbout }[view] || renderMain;
    fn();
    navBar.sync(view);
  }
  var navBar = null;
  // Navigasi bawah dengan lensa "liquid glass". Lensa digerakkan pegas lewat transform saja.
  function nav() {
    var PAD = 5, SLACK = 4, SLOP = 8, OPEN_MS = 400;
    var n = el('nav', 'u-nav'), lens = el('span', 'u-lens'), tabs = [];
    lens.setAttribute('aria-hidden', 'true'); n.appendChild(lens);
    var x = { p: 0, v: 0, to: 0, k: 520, c: 40 }, sx = { p: 1, v: 0, to: 1, k: 700, c: 34 }, sy = { p: 1, v: 0, to: 1, k: 700, c: 34 };
    var W = 0, T = 0, raf = 0, last = 0, press = null, timers = [], skipClick = 0, active = 0, shown = false;
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    [['main', 'home', 'Main'], ['profile', 'user', 'Profile'], ['settings', 'sliders', 'Settings']].forEach(function (it, i) {
      var b = btn('', undefined, function () { if (Date.now() > skipClick) select(i); });   // papan ketik & pembaca layar
      b.id = 'nav-' + it[0]; b.dataset.nav = it[0];
      add(b, icon(it[1]), el('small', '', it[2])); n.appendChild(b); tabs.push(b);
    });

    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function measure() { var w = n.clientWidth - 2 * PAD; if (w > 0) { W = w; T = w / tabs.length; } return w > 0; }
    function center(i) { return T * (i + 0.5); }
    // Pusat lensa yang diizinkan untuk lebar skala s: lensa tidak pernah keluar dari bar.
    function inside(c, s) { return clamp(c, T * s / 2 - SLACK, W - T * s / 2 + SLACK); }
    function paint() {
      if (!W) return;
      lens.style.transform = 'translate3d(' + (inside(x.p, sx.p) - T / 2).toFixed(2) + 'px,0,0) scale(' + sx.p.toFixed(4) + ',' + sy.p.toFixed(4) + ')';
    }
    function snap(s) { s.p = s.to; s.v = 0; }
    function step(s, dt) { s.v += (s.k * (s.to - s.p) - s.c * s.v) * dt; s.p += s.v * dt; }
    function settled(s, eps) { return Math.abs(s.to - s.p) < eps && Math.abs(s.v) < eps * 20; }
    function wake() { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }
    function tick(now) {
      var dt = last ? Math.min(0.048, (now - last) / 1000) : 0.016; last = now;
      if (press && press.moved) follow(now);
      for (var left = dt; left > 0; left -= 0.008) { var h = Math.min(0.008, left); step(x, h); step(sx, h); step(sy, h); }
      if (press && press.moved) snap(x);        // saat digeser lensa menempel di jari, tanpa jeda
      var done = !(press && press.moved) && settled(x, 0.3) && settled(sx, 0.002) && settled(sy, 0.002);
      if (done) { snap(x); snap(sx); snap(sy); }
      paint();
      raf = done ? 0 : requestAnimationFrame(tick);
    }
    function shape(w, h, k, c) { sx.to = w; sy.to = h; sx.k = sy.k = k; sx.c = sy.c = c; }
    function later(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function cancelTimers() { timers.forEach(clearTimeout); timers = []; }
    function mark(cls, i) { tabs.forEach(function (b, j) { b.classList.toggle(cls, i === j); }); }

    // Lensa meluncur ke tab i, meregang lalu memantul; tab baru dibuka setelahnya (sekali saja).
    function select(i) {
      cancelTimers(); measure();
      active = i; mark('on', i); x.to = center(i);
      if (calm.matches) { shape(1, 1, 700, 34); snap(x); snap(sx); snap(sy); paint(); if (view !== NAV[i]) show(NAV[i]); return; }
      shape(1.15, 0.92, 900, 42);
      later(120, function () { shape(1, 1, 420, 21); wake(); });
      later(OPEN_MS, function () { if (view !== NAV[i]) show(NAV[i]); });
      wake();
    }

    function fingerX(e) { return e.clientX - n.getBoundingClientRect().left - n.clientLeft - PAD; }
    // Posisi dan bentuk lensa selama digeser.
    function follow(now) {
      var speed = press.speed * Math.exp(-Math.max(0, now - press.t) / 70);       // px/ms, mereda saat jari melambat
      var t = calm.matches ? 0 : Math.min(1, speed / 1.2), w = 0.8 + 0.25 * t, h = 1.08 - 0.06 * t;
      var lo = T * 0.4 - SLACK, hi = W - T * 0.4 + SLACK, f = press.x;
      var over = f < lo ? lo - f : f > hi ? f - hi : 0;
      if (over && !calm.matches) {                                                  // menabrak dinding: memipih
        var q = Math.min(1, over / (T * 0.5));
        w = 0.8 - 0.1 * q; h = 1.08 + 0.04 * q;
      }
      shape(w, h, 900, 45);
      if (calm.matches) { sx.to = sy.to = 1; snap(sx); snap(sy); }
      x.to = over ? (f < lo ? T * sx.p / 2 - SLACK : W - T * sx.p / 2 + SLACK) : f;   // sisi yang menyentuh tetap di dinding
      snap(x);
      mark('hot', clamp(Math.floor(inside(x.p, sx.p) / T), 0, tabs.length - 1));
    }

    function release() {
      press = null; n.classList.remove('dragging'); mark('hot', -1);
      x.k = 520; x.c = 40; skipClick = Date.now() + 450;
    }
    n.addEventListener('pointerdown', function (e) {
      if (press || (e.button !== undefined && e.button > 0) || !measure()) return;
      cancelTimers();
      var f = fingerX(e);
      press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: f, t: performance.now(), speed: 0, moved: false };
      try { n.setPointerCapture(e.pointerId); } catch (_) {}
      x.to = inside(f, 0.8);
      if (calm.matches) { snap(x); paint(); } else { shape(0.8, 1.08, 700, 34); wake(); }
    });
    n.addEventListener('pointermove', function (e) {
      if (!press || e.pointerId !== press.id) return;
      var f = fingerX(e), now = performance.now();
      if (!press.moved && Math.hypot(e.clientX - press.x0, e.clientY - press.y0) < SLOP) return;
      press.speed = Math.abs(f - press.x) / Math.max(8, now - press.t);
      press.x = f; press.t = now;
      if (!press.moved) { press.moved = true; n.classList.add('dragging'); }
      follow(now); paint(); wake();
    });
    n.addEventListener('pointerup', function (e) {
      if (!press || e.pointerId !== press.id) return;
      var i;
      if (press.moved) i = Math.round(inside(x.p, sx.p) / T - 0.5);     // tab terdekat dari posisi terakhir lensa
      else i = Math.floor(fingerX(e) / T);
      release(); select(clamp(i, 0, tabs.length - 1));
    });
    function abort(e) {
      if (!press || e.pointerId !== press.id) return;
      release(); x.to = center(active); shape(1, 1, 420, 24); wake();
    }
    n.addEventListener('pointercancel', abort);
    n.addEventListener('lostpointercapture', abort);
    n.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('resize', function () { if (measure()) { x.to = center(active); snap(x); paint(); } });

    return {
      el: n,
      // Dipanggil setiap layar dirender: samakan nav dengan layar, tanpa membuat ulang.
      sync: function (v) {
        var i = NAV.indexOf(v);
        n.hidden = i < 0;
        if (i < 0) { cancelTimers(); shown = false; return; }
        if (press) return;
        var changed = i !== active;
        if (changed) cancelTimers();
        active = i; mark('on', i);
        if (!measure()) { requestAnimationFrame(function () { if (measure()) { x.to = center(active); snap(x); paint(); } }); return; }
        x.to = center(i);
        if (!shown || calm.matches) { shape(1, 1, 700, 34); snap(x); snap(sx); snap(sy); paint(); } else if (changed) wake(); else paint();
        shown = true;
      }
    };
  }

  /* ---------------------------------------------------------------- Main */
  function renderMain() {
    var name = store('userName', 'User'), rating = window.Study ? window.Study.rating() : 800;
    var top = el('div', 'm-top'), who = el('div');
    var chips = el('div', 'm-chips');
    var on = el('span', 'u-pill' + (AX.engineReady() ? ' live' : ''), '● ' + (AX.engineReady() ? tr('Online') : tr('Loading')) + ' • Stockfish 19'); on.id = 'mEngine';
    add(chips, on, el('span', 'u-pill', tr('Rating') + ': ' + rating + '  |  ⚡ ' + streak()));
    add(who, el('div', 'm-hello', tr('Hello, {n}', { n: name })), chips);
    var h = btn('m-round', undefined, function () { show('history'); }); h.id = 'mHistory'; h.title = tr('History'); h.appendChild(icon('history'));
    var bell = btn('m-round' + (update ? ' dot' : ''), undefined, function () { checkUpdate(true); }); bell.id = 'mBell'; bell.title = tr('Updates'); bell.appendChild(icon('bell'));
    add(top, who, add(el('div', 'm-actions'), h, bell));
    root.appendChild(top);

    if (update) {
      var up = btn('m-update', undefined, showUpdate); up.id = 'mUpdate';
      add(up, el('b', '', tr('Update available')), el('small', '', tr('Build {n} is ready to download', { n: update.build })));
      root.appendChild(up);
    }

    var hero = el('section', 'm-hero'), title = el('div', 'm-title');
    add(title, el('h2', '', 'Stockfish19-Analyzer'), pill('GitHub | ' + AX.version(), function () { AX.openUrl(REPO); }));
    var art = el('span', 'm-art');
    art.setAttribute('aria-hidden', 'true');
    art.innerHTML = '<svg viewBox="0 0 220 190" role="presentation"><defs><linearGradient id="heroGlass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d5ffe6"/><stop offset="1" stop-color="#55d99a"/></linearGradient></defs><g fill="none" stroke="#a6f5ce" stroke-width="2" opacity=".65"><path d="M18 132L58 88 94 112 145 42 192 70M58 88L84 40 145 42 180 120 192 70M94 112L180 120M84 40L18 132"/><circle cx="18" cy="132" r="5"/><circle cx="58" cy="88" r="5"/><circle cx="84" cy="40" r="5"/><circle cx="145" cy="42" r="5"/><circle cx="192" cy="70" r="5"/><circle cx="180" cy="120" r="5"/></g><path d="M35 145L113 105 198 146 116 184Z" fill="#0b2b1e" stroke="#8be9b5" stroke-width="2"/><path d="M52 145L114 114 179 146 116 176Z" fill="#4b966a" opacity=".5"/><g fill="url(#heroGlass)" stroke="#e3fff0" stroke-width="2" stroke-linejoin="round"><path d="M87 126h58l-7 10H94zM92 122l8-48h32l8 48zM96 74l-5-9h50l-5 9zM105 62l-7-12h36l-7 12zM108 47V30h8v17M99 37h26M112 18v12"/></g><path d="M105 50l7-12 7 12" fill="none" stroke="#fff" stroke-width="3"/></svg>';
    add(hero, title, art, el('p', '', tr('A modern chess analysis app powered by Stockfish 19. Study tactics, evaluate positions and understand your games.')),
      el('p', 'm-bullet', tr('Stockfish 19 engine built in')), el('p', 'm-bullet', tr('Accurate position analysis and evaluation')));
    var hb = el('div', 'm-hbtns');
    add(hb, btn('m-white', tr('Visit GitHub') + ' ↗', function () { AX.openUrl(REPO); }), btn('m-ghost', tr('About the app'), function () { show('about'); }));
    hb.lastChild.id = 'mAbout';
    hero.appendChild(hb); root.appendChild(hero);

    var q = el('div', 'm-quick');
    [['bots', 'bot', 'Play bot', 'hmBots'], ['review', 'review', 'Game review', 'hmReview'], ['editor', 'fen', 'Make FEN', 'hmEditor'],
     ['puzzles', 'puzzle', 'Puzzles', 'hmPuzzles'], ['learn', 'learn', 'Learn', 'hmLearn']].forEach(function (it) {
      var b = btn('', undefined, function () { if (it[0] === 'editor') openEditor(); else if (it[0] === 'review') openReview(); else show(it[0]); });
      b.id = it[3]; add(b, add(el('span'), icon(it[1])), el('small', '', tr(it[2]))); q.appendChild(b);
    });
    root.appendChild(q);

    var daily = window.Study && window.Study.daily();
    if (daily) {
      var d = btn('m-card m-daily', undefined, function () { window.Study.open(daily); show('puzzles'); }); d.id = 'mDaily';
      var white = daily.fen.split(' ')[1] === 'w';
      var tx = el('span', 'm-tx');
      add(tx, el('b', '', tr('Puzzle of the day')), el('small', '', (white ? tr('White to move') : tr('Black to move')) + '. ' + tr('Find the move.')),
        el('em', '', tr('Try it') + ' ›'), el('span', 'u-pill', (daily.rating < 900 ? tr('Easy') : daily.rating < 1400 ? tr('Medium') : tr('Hard')) + ' • ' + daily.rating));
      add(d, miniBoard(daily.fen), tx); root.appendChild(d);
    }

    var list = history();
    if (AX.moveCount()) {
      var c = btn('m-card m-continue', undefined, function () { hide(); }); c.id = 'hmContinue';
      var cur = AX.snapshot();
      add(c, el('i'), add(el('span', 'm-tx'), el('b', '', tr('Continue game')), el('small', '', (AX.botName() ? 'vs ' + AX.botName() : cur.white + ' – ' + cur.black) + ' · ' + tr('Move {n}', { n: Math.ceil(AX.moveCount() / 2) }))), el('span', 'm-go', '›'));
      root.appendChild(c);
    }

    var two = el('div', 'm-two');
    var hc = btn('m-card', undefined, function () { show('history'); }); hc.id = 'hmHistory';
    add(hc, icon('history'), add(el('span', 'm-tx'), el('b', '', tr('History & analysis')), el('small', '', tr('Saved games')), el('small', '', tr('{n} games', { n: list.length }))));
    var pct = window.Study ? window.Study.percent() : 0;
    var lc = btn('m-card', undefined, function () { show('learn'); }); lc.id = 'mCourse';
    var bar = el('span', 'u-bar'); add(bar, el('i')); bar.firstChild.style.width = pct + '%';
    add(lc, icon('learn'), add(el('span', 'm-tx'), el('b', '', tr('Chess course')), el('small', '', tr('{n}% done', { n: pct })), bar));
    add(two, hc, lc); root.appendChild(two);
  }

  /* --------------------------------------------------------- Pilih lawan */
  function renderBots() {
    root.appendChild(header(tr('Choose opponent')));
    var list = el('div', 'b-list');
    BOTS.forEach(function (b) {
      var c = btn('b-card' + (opt.bot === b.id ? ' on' : ''), undefined, function () { opt.bot = b.id; render(); });
      c.id = 'bot-' + b.id;
      add(c, avatar(b), add(el('span', 'b-tx'), el('b', '', b.name + ' · ' + b.elo), el('small', '', '“' + tr(b.quote) + '”')), el('em', '', tr(b.tier)));
      list.appendChild(c);
    });
    root.appendChild(list);
    var cfg = customCfg(), custom = el('div', 'b-custom' + (opt.bot === 'custom' ? ' on' : ''));
    var val = el('em', '', customLabel(cfg));
    function chooseCustom() { opt.bot = 'custom'; render(); }
    function range(id, min, max, step, value, fn) {
      var rg = el('input'); rg.type = 'range'; rg.id = id; rg.min = min; rg.max = max; rg.step = step; rg.value = value;
      rg.onchange = function () { fn(+rg.value); chooseCustom(); };
      return rg;
    }
    add(custom, add(el('div', 'b-row'), el('b', '', tr('Custom bot')), val),
      segmented([['elo', 'ELO'], ['skill', 'Skill Level']], cfg.kind, function (v) { setCustom('kind', v); chooseCustom(); }),
      cfg.kind === 'elo' ? range('botElo', 1320, 3190, 10, cfg.elo, function (v) { setCustom('elo', v); }) : range('botSkill', 0, 20, 1, cfg.skill, function (v) { setCustom('skill', v); }),
      el('div', 'b-sub', tr('Engine thinks')),
      segmented([['time', tr('By time')], ['depth', tr('By depth')]], cfg.think, function (v) { setCustom('think', v); chooseCustom(); }),
      add(el('div', 'b-row'), el('small', '', cfg.think === 'time' ? tr('Seconds per move') : 'Depth'), el('em', '', String(cfg.think === 'time' ? cfg.ms / 1000 : cfg.depth))),
      cfg.think === 'time' ? range('botMs', 100, 10000, 100, cfg.ms, function (v) { setCustom('ms', v); }) : range('botDepth', 1, 30, 1, cfg.depth, function (v) { setCustom('depth', v); }));
    root.appendChild(custom);
    var opts = el('div', 'b-opts');
    TIMES.forEach(function (t) { opts.appendChild(btn(opt.time === t.id ? 'on' : '', t.id, function () { opt.time = t.id; render(); })); });
    var colors = { w: '♔ ' + tr('White'), b: '♚ ' + tr('Black'), r: '⚄ ' + tr('Random') };
    var cb = btn('', colors[opt.color], function () { opt.color = { w: 'b', b: 'r', r: 'w' }[opt.color]; render(); }); cb.id = 'botColor';
    opts.appendChild(cb); root.appendChild(opts);
    var start = btn('u-cta', tr('Play vs {n}', { n: botById(opt.bot).name }), function () {
      var t = TIMES.filter(function (x) { return x.id === opt.time; })[0];
      var color = opt.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : opt.color;
      var b = botById(opt.bot);
      if (AX.startBot(b, color, t.min, t.inc)) { say = tr(b.quote); overShown = ''; hide(); }
    });
    start.id = 'botStart'; root.appendChild(start);
    root.appendChild(el('p', 'u-note', tr('Ratings are approximate. Hints and the evaluation are hidden during the game.')));
  }

  /* ------------------------------------------------- layar main bot / review */
  var say = '', overShown = '', lastPly = -1;
  var botBar = el('div'); botBar.id = 'botBar';
  var stage = document.getElementById('stage') || document.getElementById('boardArea').parentNode;
  stage.insertBefore(botBar, document.getElementById('boardArea'));
  var top = document.getElementById('top');
  var back = btn('', '‹', function () { show('main'); }); back.id = 'bHome'; back.title = 'Home';
  var title = el('h1'); title.id = 'viewTitle';
  var imp = btn('', tr('Import FEN / PGN'), function () {
    window.ImportSheet.open({ paste: AX.paste, submit: function (type, text, ok) {
      if (type === 'FEN') { try { C.Position.fromFen(text); } catch (e) { return window.trm(e.message); } if (!AX.newGame(text)) return tr('This position cannot be opened'); ok(); toBoard(); return ''; }
      var bad = AX.pgnError(text); if (bad) return bad;
      if (!AX.loadPgn(text)) return tr('This position cannot be opened');
      ok(); toBoard(); AX.startReview(); return '';
    } });
  }); imp.id = 'bImport';
  if (top) { top.insertBefore(back, top.firstChild); top.insertBefore(title, back.nextSibling); top.appendChild(imp); }
  var eng = btn('', '', function () { openSheet(); });
  eng.id = 'bEngine';
  var tabs = document.getElementById('tabs'); if (tabs) tabs.parentNode.insertBefore(eng, tabs.nextSibling);

  function chrome() {
    var bot = AX.botName();
    title.textContent = bot ? bot : tr('Game Review');
    imp.textContent = tr('Import FEN / PGN');
    eng.textContent = tr('Engine settings');
    botBar.hidden = !bot;
    botBar.textContent = '';
    if (bot) {
      var b = botById(AX.botId());
      if (b) add(botBar, avatar(b), store('chat', true) && say ? el('p', '', say) : el('p', 'plain', b.name + ' · ' + b.elo));
      var dr = btn('b-draw', '½', function () { AX.offerDraw(); }); dr.id = 'bBotDraw'; dr.title = tr('Offer Draw'); botBar.appendChild(dr);
    }
  }
  // Dipanggil app.js setiap posisi berubah.
  function gameTick(info) {
    if (info.bot) {
      if (info.ply !== lastPly) {
        lastPly = info.ply;
        if (info.check) say = tr(info.myTurn ? 'Check! Watch your king.' : 'Nice check.');
        else if (info.capture) say = tr(info.myTurn ? 'I will take that, thank you.' : 'Hey, that was mine!');
        else if (info.opening) say = info.opening + '. ' + tr('Let us see how well you know it.');
      }
      if (info.over && info.ply === info.total && overShown !== info.key) { overShown = info.key; setTimeout(function () { showOver(info); }, 500); }
    } else lastPly = -1;
    chrome();
  }
  function closeModal() { modal.hidden = true; modal.textContent = ''; }
  function dialog(cls) { modal.textContent = ''; var box = el('div', 'u-dialog ' + (cls || '')); modal.appendChild(box); modal.hidden = false; return box; }
  function showOver(info) {
    var box = dialog('g-over');
    var head = info.outcome === 'win' ? tr('You won!') : info.outcome === 'loss' ? tr('You lost') : tr('Draw');
    add(box, el('h2', '', head), el('p', '', tr('Against {n} · {m} moves', { n: info.botName, m: Math.ceil(info.total / 2) })),
      el('p', 'u-note', tr('Run Game Review to see your accuracy.')),
      btn('u-cta', tr('New game'), function () { closeModal(); show('bots'); }),
      btn('', tr('Game Review'), function () { closeModal(); AX.reviewBot(); }),
      btn('u-link', tr('Close'), closeModal));
    box.childNodes[4].id = 'overReview';
  }

  /* -------------------------------------------------------- papan review */
  function toBoard() { hide(); AX.tab('analysis'); chrome(); }
  // Game Review langsung membuka papan analisis; PGN/FEN diimpor lewat tombol di atas papan.
  function openReview() {
    if (!AX.botActive()) { if (AX.botName()) AX.endBot(); toBoard(); return; }
    var box = dialog('g-end');
    add(box, el('h2', '', tr('Game in progress')), el('p', '', tr('End the bot game and analyze it? It is saved in History.')),
      btn('u-cta', tr('End and analyze'), function () { closeModal(); AX.endBot(); toBoard(); }),
      btn('', tr('Continue game'), function () { closeModal(); hide(); }),
      btn('u-link', tr('Close'), closeModal));
  }

  /* ------------------------------------------------- lembar pengaturan mesin */
  var sheet = el('div'); sheet.id = 'engSheet'; sheet.hidden = true;
  var sheetBox = el('div', 'sh-box'), grip = el('div', 'sh-grip'), heads = el('div', 'sh-tabs'), track = el('div', 'sh-track');
  var tabSet = btn('on', '', function () { sheetPage(0); }), tabCon = btn('', 'Console', function () { sheetPage(1); });
  tabSet.id = 'shSettings'; tabCon.id = 'shConsole';
  var sheetTimer = 0;
  add(heads, tabSet, tabCon); add(sheetBox, grip, heads, track); sheet.appendChild(sheetBox); document.body.appendChild(sheet);
  function sheetPage(i) { track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' }); markSheet(i); }
  function markSheet(i) { tabSet.classList.toggle('on', i === 0); tabCon.classList.toggle('on', i === 1); if (i === 1) AX.renderConsole(); }
  track.addEventListener('scroll', function () {
    var i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
    if (tabCon.classList.contains('on') !== (i === 1)) markSheet(i);
  });
  function openSheet() {
    clearTimeout(sheetTimer);
    if (!track.firstChild) add(track, document.getElementById('tab-engine'), document.getElementById('tab-console'));
    Array.prototype.forEach.call(track.children, function (x) { x.classList.add('on'); });
    tabSet.textContent = tr('Engine settings');
    AX.renderEngine();
    sheet.hidden = false; void sheet.offsetWidth; sheet.classList.add('open');
    track.scrollLeft = 0; markSheet(0);
  }
  function closeSheet() {
    sheet.classList.remove('open'); sheetBox.style.transform = '';
    clearTimeout(sheetTimer); sheetTimer = setTimeout(function () { sheet.hidden = true; }, 260);
  }
  sheet.onclick = function (e) { if (e.target === sheet) closeSheet(); };
  var pull = null;
  grip.addEventListener('pointerdown', function (e) { pull = e.clientY; try { grip.setPointerCapture(e.pointerId); } catch (_) {} });
  grip.addEventListener('pointermove', function (e) { if (pull !== null) sheetBox.style.transform = 'translateY(' + Math.max(0, e.clientY - pull) + 'px)'; });
  grip.addEventListener('pointerup', function (e) { if (pull === null) return; var d = e.clientY - pull; pull = null; if (d > 90 || Math.abs(d) < 6) closeSheet(); else sheetBox.style.transform = ''; });
  grip.addEventListener('pointercancel', function () { pull = null; sheetBox.style.transform = ''; });

  /* --------------------------------------------------------------- impor */
  /* ------------------------------------------------------------- riwayat */
  function renderHistory() {
    root.appendChild(header(tr('History')));
    root.appendChild(segmented([['all', tr('All')], ['bot', tr('Vs bot')], ['pgn', tr('Analysis')]], filter, function (f) { filter = f; render(); }));
    if (AX.moveCount()) { var sv = btn('u-wide', tr('Save the current game'), function () { if (saveEntry(AX.snapshot())) { AX.toast(tr('Game saved')); render(); } }); sv.id = 'hSave'; root.appendChild(sv); }
    var all = history(), list = all.filter(function (e) { return filter === 'all' || (filter === 'bot') === !!e.me; });
    if (!list.length) { root.appendChild(el('p', 'u-note', tr('No saved games yet. Bot games and reviewed games are saved automatically.'))); return; }
    var day = '', today = new Date().toDateString(), yest = new Date(Date.now() - 86400000).toDateString();
    list.forEach(function (e) {
      var d = new Date(e.date), ds = d.toDateString(), label = ds === today ? tr('Today') : ds === yest ? tr('Yesterday') : d.toLocaleDateString();
      if (label !== day) { day = label; root.appendChild(el('div', 'h-day', label)); }
      var row = el('div', 'h-item'), o = outcome(e), acc = myAccuracy(e);
      var sub = tr('{n} moves', { n: Math.ceil(e.moves.length / 2) }) + (acc !== null ? ' · ' + tr('Accuracy') + ' ' + acc + '%' : e.accuracy ? ' · ' + e.accuracy : '');
      var open = btn('h-open', undefined, function () { if (AX.loadEntry(e)) { hide(); AX.tab('analysis'); } });
      add(open, miniBoard(entryFen(e)), add(el('span', 'h-tx'), el('b', '', e.me ? 'vs ' + (e.me === 'w' ? e.black : e.white) : e.white + ' – ' + e.black), el('small', '', sub)),
        el('em', o || '', o === 'win' ? tr('Won') : o === 'loss' ? tr('Lost') : o === 'draw' ? tr('Draw') : 'PGN'));
      var del = btn('h-del', '✕', function () {
        if (del.dataset.sure) { keep(HKEY, history().filter(function (x) { return x.date !== e.date; })); render(); return; }
        del.dataset.sure = '1'; del.textContent = tr('Delete?');
      });
      del.title = tr('Delete');
      add(row, open, del); root.appendChild(row);
    });
  }

  /* ------------------------------------------------------------- editor FEN */
  var ed = { board: [], turn: 'w', pick: 'wP', flip: false };
  function fromFen(fen) {
    var rows = fen.split(' ')[0].split('/'), b = new Array(64).fill(null);
    rows.forEach(function (r, i) {
      var f = 0;
      for (var k = 0; k < r.length; k++) {
        var ch = r[k];
        if (/\d/.test(ch)) f += Number(ch); else { b[(7 - i) * 8 + f] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase(); f++; }
      }
    });
    ed.board = b; ed.turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  }
  function edFen() {
    var rows = [];
    for (var r = 7; r >= 0; r--) {
      var s = '', n = 0;
      for (var f = 0; f < 8; f++) {
        var p = ed.board[r * 8 + f];
        if (!p) { n++; continue; }
        if (n) { s += n; n = 0; }
        s += p[0] === 'w' ? p[1] : p[1].toLowerCase();
      }
      rows.push(s + (n || ''));
    }
    var b = ed.board, cs = '';
    if (b[4] === 'wK') { if (b[7] === 'wR') cs += 'K'; if (b[0] === 'wR') cs += 'Q'; }
    if (b[60] === 'bK') { if (b[63] === 'bR') cs += 'k'; if (b[56] === 'bR') cs += 'q'; }
    return rows.join('/') + ' ' + ed.turn + ' ' + (cs || '-') + ' - 0 1';
  }
  function edError() {
    var count = function (x) { return ed.board.filter(function (p) { return p === x; }).length; };
    if (count('wK') !== 1 || count('bK') !== 1) return tr('Each side needs exactly one king.');
    for (var f = 0; f < 8; f++) if (/P$/.test(ed.board[f] || '') || /P$/.test(ed.board[56 + f] || '')) return tr('Pawns cannot stand on the first or last rank.');
    if (['w', 'b'].some(function (c) { return ed.board.filter(function (p) { return p && p[0] === c; }).length > 16; })) return tr('A side cannot have more than 16 pieces.');
    try {
      var other = edFen().split(' '); other[1] = ed.turn === 'w' ? 'b' : 'w'; other[2] = '-';
      if (C.Position.fromFen(other.join(' ')).inCheck()) return tr('The side that is not moving is in check.');
    } catch (e) { return window.trm(e.message); }
    return '';
  }
  function openEditor() { fromFen(AX.currentFen()); scanMode = false; window.FenScan.reset(); show('editor'); }
  function pieceEl(code) { return AX.pieceNode(('PNBRQK'.indexOf(code[1]) + 1) | ((code[0] === 'w' ? 0 : 1) << 3)); }
  // Seret bidak ke petak lain; lepas di luar papan untuk menghapusnya. Ketuk tetap bekerja.
  var edSkip = 0;
  function edDrag(down, bd, cell, from) {
    var code = ed.board[from], ghost = null;
    if (!code || (down.pointerType === 'mouse' && down.button !== 0)) return;
    function move(e) {
      if (e.pointerId !== down.pointerId) return;
      if (!ghost) {
        if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) <= 8) return;
        var w = cell.getBoundingClientRect().width;
        ghost = el('div', 'ed-ghost'); ghost.style.width = ghost.style.height = w + 'px';
        ghost.appendChild(pieceEl(code)); document.body.appendChild(ghost); cell.classList.add('lifted');
      }
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    }
    function end(e) {
      if (e.pointerId !== down.pointerId) return;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      if (!ghost) return;
      ghost.remove(); cell.classList.remove('lifted');
      if (e.type === 'pointercancel') return;
      var at = document.elementFromPoint(e.clientX, e.clientY), to = at && at.closest ? at.closest('.ed-sq') : null;
      if (to === cell) { edSkip = Date.now() + 350; return; }   // dikembalikan: abaikan klik yang menyusul
      if (to && bd.contains(to)) { var s = to.dataset.sq; ed.board[(Number(s[1]) - 1) * 8 + 'abcdefgh'.indexOf(s[0])] = code; }
      ed.board[from] = null; render();
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  function renderEditor() {
    root.appendChild(header(tr('FEN maker')));
    root.appendChild(segmented([['manual', tr('Set up by hand')], ['scan', tr('Scan an image')]], scanMode ? 'scan' : 'manual', function (m) { scanMode = m === 'scan'; window.FenScan.reset(); render(); }));
    if (scanMode) { window.FenScan.render(root, render, function (fen) { if (AX.newGame(fen)) { hide(); AX.tab('analysis'); } }); return; }
    var bd = el('div', 'ed-board');
    for (var i = 0; i < 64; i++) {
      var r = ed.flip ? Math.floor(i / 8) : 7 - Math.floor(i / 8), f = ed.flip ? 7 - i % 8 : i % 8;
      (function (sq) {
        var c = btn('ed-sq ' + ((sq + (sq >> 3)) % 2 ? 'l' : 'd'), undefined, function () { if (Date.now() < edSkip) return; ed.board[sq] = ed.pick === 'x' || ed.board[sq] === ed.pick ? null : ed.pick; render(); });
        c.dataset.sq = 'abcdefgh'[sq & 7] + ((sq >> 3) + 1);
        if (ed.board[sq]) c.appendChild(pieceEl(ed.board[sq]));
        if (i % 8 === 0) c.appendChild(el('b', 'ed-rank', String((sq >> 3) + 1)));
        if (i >= 56) c.appendChild(el('b', 'ed-file', 'abcdefgh'[sq & 7]));
        c.addEventListener('pointerdown', function (e) { edDrag(e, bd, c, sq); });
        bd.appendChild(c);
      })(r * 8 + f);
    }
    root.appendChild(bd);
    var bottom = el('p', 'ed-orient', tr(ed.flip ? 'Black is at the bottom' : 'White is at the bottom')); bottom.id = 'edOrient'; root.appendChild(bottom);
    var pal = el('div', 'e-pal');
    ['w', 'b'].forEach(function (col) {
      'KQRBNP'.split('').forEach(function (t) {
        var code = col + t, b = btn('ed-pick' + (ed.pick === code ? ' on' : ''), undefined, function () { ed.pick = code; render(); });
        b.dataset.piece = code; b.appendChild(pieceEl(code)); pal.appendChild(b);
      });
      var tool = col === 'w' ? btn('ed-pick' + (ed.pick === 'x' ? ' on' : ''), '⌫', function () { ed.pick = 'x'; render(); }) : btn('ed-pick ed-flip', '⟲', function () { ed.flip = !ed.flip; render(); });
      pal.appendChild(tool);
    });
    root.appendChild(pal);
    root.appendChild(segmented([['w', tr('White to move')], ['b', tr('Black to move')]], ed.turn, function (t) { ed.turn = t; render(); }));
    var row = el('div', 'e-tools');
    add(row, btn('', tr('Start position'), function () { fromFen(C.START_FEN); render(); }), btn('', tr('Clear'), function () { ed.board = new Array(64).fill(null); render(); }));
    row.lastChild.id = 'edClear'; root.appendChild(row);
    var err = edError(), box = el('div', 'e-fen'), code = el('span', '', edFen()); code.id = 'edFen';
    var cp = btn('', tr('Copy'), function () { AX.copy(edFen()); }); cp.disabled = !!err;
    add(box, code, cp); root.appendChild(box);
    if (err) root.appendChild(el('p', 'u-err', err));
    var go = btn('u-cta', tr('Analyze this position') + ' ›', function () { if (AX.newGame(edFen())) { hide(); AX.tab('analysis'); } });
    go.id = 'edAnalyze'; go.disabled = !!err; root.appendChild(go);
  }

  /* ------------------------------------------------------- teka-teki, belajar */
  function renderPuzzles() {
    var right = pill(tr('Rating') + ' ' + window.Study.rating());
    root.appendChild(header(tr('Puzzles'), right));
    window.Study.puzzle(root, render);
  }
  function renderLearn() {
    root.appendChild(header(tr('Learn'), pill(window.Study.xp() + ' XP  ·  ★ ' + window.Study.stars() + '/' + window.COURSE.length * 3)));
    window.Study.learn(root, render);
  }

  /* ------------------------------------------------------------- profile */
  function renderProfile() {
    root.appendChild(el('h1', 'u-title', tr('Profile')));
    var list = history(), name = el('input');
    name.id = 'pName'; name.value = store('userName', 'User'); name.maxLength = 24;
    name.onchange = function () { keep('userName', name.value.trim() || 'User'); render(); };
    var who = el('div', 'p-who');
    add(who, el('span', 'p-av', '♞\uFE0E'), name, el('small', '', tr('Stockfish 19 Analyzer player · tap the name to change it')));
    root.appendChild(who);

    var n = { win:0, draw:0, loss:0 };
    list.forEach(function (e) { var o = outcome(e); if (o) n[o]++; });
    var played = n.win + n.draw + n.loss, winRate = played ? Math.round(100 * n.win / played) : 0;
    var accAll = list.map(myAccuracy).filter(function (v) { return v !== null; });
    var avg = accAll.length ? accAll.reduce(function (a,b) { return a+b; }, 0) / accAll.length : null;
    var recent = accAll.slice(0, 7).reverse();
    var stats = el('div', 'p-stats p-stats-four');
    [['games', String(played), tr('Games')], ['win', String(n.win), tr('Won')], ['draw', String(n.draw), tr('Draws')], ['loss', String(n.loss), tr('Lost')]].forEach(function (x) {
      var c = el('div', 'p-stat'); add(c, el('b', '', x[1]), el('small', '', x[2])); stats.appendChild(c);
    });
    root.appendChild(stats);

    var accuracy = el('section', 'p-chart p-accuracy');
    var head = el('div', 'p-chart-head');
    add(head, el('b', '', tr('Accuracy')), el('strong', '', avg === null ? '—' : avg.toFixed(1) + '%'));
    accuracy.appendChild(head);
    var sub = el('p', 'p-sub', avg === null ? tr('Complete a Game Review to build your accuracy profile.') : tr('Average from {n} reviewed games', { n: accAll.length }));
    accuracy.appendChild(sub);
    if (recent.length > 1) {
      var lo = Math.max(0, Math.min.apply(null, recent) - 5), hi = Math.min(100, Math.max.apply(null, recent) + 5);
      if (hi - lo < 8) { lo = Math.max(0, lo - 4); hi = Math.min(100, hi + 4); }
      var pts = recent.map(function (v,i) { return (8 + i * 284 / (recent.length - 1)).toFixed(1) + ',' + (88 - (v - lo) / Math.max(1, hi - lo) * 68).toFixed(1); });
      var svg = el('div'); svg.innerHTML = '<svg viewBox="0 0 300 100" role="img" aria-label="Accuracy trend"><defs><linearGradient id="accFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#67e6a1" stop-opacity=".35"/><stop offset="1" stop-color="#67e6a1" stop-opacity="0"/></linearGradient></defs><path class="p-area" d="M' + pts[0].replace(',', ' ') + ' L' + pts.slice(1).map(function(p){return p.replace(',', ' ');}).join(' L') + ' L292 96 L8 96Z"/><polyline points="' + pts.join(' ') + '"/>' + pts.map(function(p){var a=p.split(',');return '<circle cx="'+a[0]+'" cy="'+a[1]+'" r="3.5"/>';}).join('') + '</svg>';
      accuracy.appendChild(svg);
      var labels = el('div', 'p-chart-foot'); add(labels, el('small', '', tr('Older')), el('small', '', tr('Recent'))); accuracy.appendChild(labels);
    } else {
      accuracy.appendChild(el('p', 'u-note', tr('Review at least two games to see your accuracy trend.')));
    }
    root.appendChild(accuracy);

    var extras = el('div', 'p-insights');
    var wr = el('div', 'p-insight');
    add(wr, el('span', 'p-insight-ic', '↗'), el('b', '', winRate + '%'), el('small', '', tr('Win rate')));
    var streakCard = el('div', 'p-insight');
    add(streakCard, el('span', 'p-insight-ic', '⚡'), el('b', '', String(streak())), el('small', '', tr('Day streak')));
    var currentRating = window.Study ? window.Study.rating() : 800;
    var ratingCard = el('div', 'p-insight');
    add(ratingCard, el('span', 'p-insight-ic', '♟'), el('b', '', String(currentRating)), el('small', '', tr('Puzzle rating')));
    add(extras, wr, streakCard, ratingCard); root.appendChild(extras);

    var note = el('div', 'p-tip');
    add(note, el('b', '', tr('Your next improvement')), el('p', '', avg === null ? tr('Analyze a completed game to unlock your personal accuracy insights.') : avg >= 85 ? tr('Great consistency. Focus on reducing inaccuracies in equal positions.') : tr('Review your biggest mistakes first, then replay those positions without hints.')));
    root.appendChild(note);
  }

  /* ------------------------------------------------------------ settings */
  function slider(box, label, id, min, max, step, val, fmt, fn) {
    var w = el('label', 's-slider'), out = el('em', '', fmt(val)), r = el('input');
    r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = val; r.id = id;
    r.oninput = function () { out.textContent = fmt(+r.value); }; r.onchange = function () { fn(+r.value); };
    add(w, add(el('span'), el('b', '', label), out), r); box.appendChild(w);
  }
  function renderSettings() {
    root.appendChild(el('h1', 'u-title', tr('Settings')));
    root.appendChild(el('p', 'u-note s-intro', tr('Personalize the Home Screen. Engine controls stay inside Game Review.')));
    var app = el('div', 's-box s-home-box');
    function line(label, detail, control) {
      var row = el('div', 's-home-line'), tx = el('span', 's-home-tx');
      add(tx, el('b', '', label), el('small', '', detail));
      add(row, tx, control); app.appendChild(row);
    }
    var lang = btn('u-pill', (window.I18N.getLang() === 'id' ? 'Indonesia' : 'English') + ' ›', function () { AX.setLanguage(window.I18N.getLang() === 'id' ? 'en' : 'id'); });
    lang.id = 'sLang'; line(tr('Language'), tr('Choose the app display language.'), lang);

    var liquid = el('input'); liquid.type = 'checkbox'; liquid.className = 's-switch'; liquid.id = 'sLiquid';
    liquid.checked = store('homeLiquid', true);
    liquid.onchange = function () { keep('homeLiquid', liquid.checked); root.classList.toggle('liquid-off', !liquid.checked); };
    line(tr('Liquid animated background'), tr('Animate the soft green glass glow on Home and Profile.'), liquid);

    var chat = el('input'); chat.type = 'checkbox'; chat.className = 's-switch'; chat.id = 'sChat';
    chat.checked = store('chat', true); chat.onchange = function () { keep('chat', chat.checked); };
    line(tr('Bot chat'), tr('Show short opponent reactions while playing against a bot.'), chat);

    var updates = el('input'); updates.type = 'checkbox'; updates.className = 's-switch'; updates.id = 'sUpdates';
    updates.checked = store('autoUpdateCheck', true);
    updates.onchange = function () { keep('autoUpdateCheck', updates.checked); };
    line(tr('Check for updates automatically'), tr('Check GitHub for a newer release when Home opens.'), updates);

    root.appendChild(app);
    var actions = el('div', 's-home-actions');
    var check = btn('s-action', undefined, function () { checkUpdate(true); });
    add(check, el('span', 's-action-icon', '↻'), add(el('span', 's-home-tx'), el('b', '', tr('Check for updates')), el('small', '', tr('Look for the latest APK release.'))), el('span', '', '›'));
    check.id = 'sCheckUpdate';
    var about = btn('s-action', undefined, function () { show('about'); });
    add(about, el('span', 's-action-icon', 'ⓘ'), add(el('span', 's-home-tx'), el('b', '', tr('About the app')), el('small', '', tr('Version, credits and project information.'))), el('span', '', '›'));
    about.id = 'sAbout';
    actions.appendChild(check); actions.appendChild(about); root.appendChild(actions);
    root.classList.toggle('liquid-off', !store('homeLiquid', true));
  }

  /* --------------------------------------------------------- tentang, update */
  var update = null;
  function renderAbout() {
    root.appendChild(header(tr('About the app')));
    if (update) { var up = btn('m-update', undefined, showUpdate); add(up, el('b', '', tr('Update available')), el('small', '', tr('Build {n} is ready to download', { n: update.build }))); root.appendChild(up); }
    var box = el('div', 's-box a-box');
    add(box, el('span', 'p-av', '♞\uFE0E'), el('h2', '', 'Stockfish19-Analyzer'), el('p', '', tr('Version {v}', { v: AX.version() })),
      el('p', '', tr('Made by {n}', { n: 'GamerAbhiyan' })), el('p', 'u-note', tr('Includes Stockfish 19 (GPL-3.0). Opening names from lichess-org/chess-openings (CC0). Not affiliated with Stockfish, Chess.com or Lichess.')),
      el('p', 'u-note', tr('Move labels and accuracy are this app’s own estimates.')));
    root.appendChild(box);
    var ck = btn('u-cta', tr('Check for updates'), function () { checkUpdate(true); }); ck.id = 'aCheck';
    add(root, ck, btn('u-wide', tr('Visit GitHub') + ' ↗', function () { AX.openUrl(REPO); }));
  }
  function showUpdate() {
    var box = dialog('g-update'); box.id = 'updDialog';
    add(box, el('h2', '', tr('Update available')), el('p', '', tr('Build {n} is ready to download', { n: update.build })),
      el('p', 'u-note', tr('If Android refuses to install it, uninstall the old version first. This removes your saved games.')),
      btn('u-cta', tr('Download'), function () { AX.openUrl(update.url); closeModal(); }), btn('u-link', tr('Later'), closeModal));
  }
  // Membandingkan nomor build aplikasi dengan rilis terbaru di GitHub.
  function checkUpdate(manual) {
    var mine = AX.build();
    if (mine <= 1) { if (manual) AX.toast(tr('Updates are only checked in release builds')); return; }
    fetch('https://api.github.com/repos/GamerAbhiyanYT/Stockfish19-Analyzer./releases/latest')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        var n = Number((/apk-build-(\d+)/.exec(j.tag_name) || [])[1]);
        if (n > mine) {
          update = { build: n, url: REPO + '/releases/latest' };
          if (!root.hidden) render();
          if (manual || store('updateSeen', 0) !== n) { keep('updateSeen', n); showUpdate(); }
        } else if (manual) AX.toast(tr('You have the latest version'));
      })
      .catch(function () { if (manual) AX.toast(tr('Could not check for updates. Are you online?')); });
  }

  window.AXHome = {
    show: show, hide: hide, bots: BOTS, botById: botById, saveEntry: saveEntry, history: history, gameTick: gameTick,
    render: function () { if (!root.hidden) render(); chrome(); },
    back: function () {
      if (!modal.hidden) { closeModal(); return true; }
      if (window.ImportSheet.close()) return true;
      if (window.Study && window.Study.back()) return true;
      if (sheet.classList.contains('open')) { closeSheet(); return true; }
      if (root.hidden) { show('main'); return true; }
      if (view !== 'main') { show('main'); return true; }
      return false;
    }
  };
  window.appBack = function () { return window.AXHome.back(); };

  if (!window.__NOHOME && !document.documentElement.classList.contains('float')) {
    document.body.classList.add('ui2');
    show('main'); chrome();
    document.documentElement.classList.remove('boot'); setTimeout(function () { if (store('autoUpdateCheck', true)) checkUpdate(false); }, 2000);
  }
})();
