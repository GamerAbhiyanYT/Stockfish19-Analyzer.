/*
 * Copyright (C) 2026 GamerAbhiyan — GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 * Teka-teki dan pelajaran dengan papan latihan sendiri (tidak menyentuh permainan utama).
 */
(function () {
  'use strict';
  var C = window.Chess;
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function tr(s, p) { return window.tr(s, p); }
  function txt(pair) { return pair[window.I18N.getLang() === 'id' ? 1 : 0]; }
  function store(k, d) { var v = window.AX.store.get(k, d); return v === null || v === undefined ? d : v; }

  function board(o, redraw) {
    var bd = el('div', 'ed-board'), pos = o.pos, legal = pos.legalMoves();
    for (var i = 0; i < 64; i++) {
      var r = o.flip ? Math.floor(i / 8) : 7 - Math.floor(i / 8), f = o.flip ? 7 - i % 8 : i % 8;
      (function (sq) {
        var cls = 'ed-sq ' + ((sq + (sq >> 3)) % 2 ? 'l' : 'd');
        if (sq === o.sel || (o.last && (sq === o.last.from || sq === o.last.to))) cls += ' hi';
        if (legal.some(function (m) { return m.from === o.sel && m.to === sq; })) cls += ' dot';
        var c = btn(cls, undefined, function () {
          if (!o.onMove) return;
          var ms = legal.filter(function (m) { return m.from === o.sel && m.to === sq; });
          if (ms.length) { o.sel = -1; o.onMove(ms.filter(function (m) { return m.promo === C.Q; })[0] || ms[0]); return; }
          var p = pos.board[sq];
          o.sel = p && C.colorOf(p) === pos.turn ? sq : -1; redraw();
        });
        c.dataset.sq = 'abcdefgh'[sq & 7] + ((sq >> 3) + 1);
        if (pos.board[sq]) c.appendChild(window.AX.pieceNode(pos.board[sq]));
        bd.appendChild(c);
      })(r * 8 + f);
    }
    return bd;
  }
  function sanMove(pos, san) {
    var legal = pos.legalMoves(), t = san.replace(/[+#]+$/, '');
    for (var i = 0; i < legal.length; i++) if (pos.san(legal[i], legal).replace(/[+#]+$/, '') === t) return legal[i];
    return null;
  }

  /* ----------------------------------------------------------------- teka-teki */
  var VAL = [0, 1, 3, 3, 5, 9, 100];
  var pz = null, timer = 0, kind = 'best';
  function stats() { var s = store('puzzle', null); return s && s.solved ? s : { rating: 800, solved: {}, right: 0, total: 0 }; }
  // "Brilliant": langkah pertama menaruh bidak bernilai di petak yang bisa direbut bidak lebih murah (pengorbanan).
  function isSacrifice(p) {
    if (p.sac !== undefined) return p.sac;
    var pos = C.Position.fromFen(p.fen), m = pos.parseUci(p.moves[0]);
    var mine = VAL[C.typeOf(pos.board[m.from])], got = pos.board[m.to] ? VAL[C.typeOf(pos.board[m.to])] : 0;
    pos.make(m);
    p.sac = mine >= 3 && got < mine && pos.legalMoves().some(function (r) { return r.to === m.to && VAL[C.typeOf(pos.board[r.from])] < mine; });
    return p.sac;
  }
  function ofKind(k) {
    return (window.PUZZLES || []).filter(function (p) {
      if (k === 'mate') return p.theme.indexOf('mate') === 0;
      if (k === 'brilliant') return isSacrifice(p);
      return p.theme.indexOf('mate') !== 0;
    });
  }
  function pick() {
    var all = ofKind(kind), s = stats();
    if (!all.length) all = window.PUZZLES || [];
    var free = all.filter(function (p) { return !s.solved[p.fen]; });
    if (!free.length) free = all.slice();
    free.sort(function (a, b) { return Math.abs(a.rating - s.rating) - Math.abs(b.rating - s.rating); });
    var near = free.slice(0, 6);
    return near[Math.floor(Math.random() * near.length)];
  }
  function newPuzzle(p) {
    clearTimeout(timer);
    p = p || pick(); if (!p) { pz = null; return; }
    var pos = C.Position.fromFen(p.fen);
    pz = { p: p, pos: pos, flip: pos.turn === 1, sel: -1, last: null, step: 0, state: 'play', clean: true, rated: false, msg: '' };
  }
  function daily() {
    var list = (window.PUZZLES || []).filter(function (p) { return p.theme === 'mate1'; });
    if (!list.length) list = window.PUZZLES || [];
    return list.length ? list[Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) % list.length] : null;
  }
  function rate(ok) {
    if (pz.rated) return;
    pz.rated = true;
    var s = stats(), exp = 1 / (1 + Math.pow(10, (pz.p.rating - s.rating) / 400));
    if (!s.solved[pz.p.fen]) {
      s.rating = Math.round(Math.max(400, s.rating + 40 * ((ok ? 1 : 0) - exp)));
      s.total++; if (ok) s.right++;
      s.solved[pz.p.fen] = 1;
      window.AX.store.set('puzzle', s);
    }
  }
  function apply(m) { pz.pos.make(m); pz.last = { from: m.from, to: m.to }; pz.step++; }
  function tryMove(m, redraw) {
    if (pz.state !== 'play') return;
    var u = pz.pos.moveUci(m), probe = pz.pos.clone(); probe.make(m);
    var mates = probe.inCheck() && !probe.legalMoves().length;
    if (u !== pz.p.moves[pz.step] && !mates) { pz.clean = false; rate(false); pz.msg = 'wrong'; redraw(); return; }
    apply(m); pz.msg = '';
    if (mates || pz.step >= pz.p.moves.length) { pz.state = 'done'; rate(pz.clean); window.AX.sound('game-end'); redraw(); return; }
    pz.state = 'wait'; window.AX.sound('move-self'); redraw();
    timer = setTimeout(function () { apply(pz.pos.parseUci(pz.p.moves[pz.step])); pz.state = 'play'; window.AX.sound('move-opponent'); redraw(); }, 500);
  }
  function renderPuzzle(root, redraw) {
    if (!pz) newPuzzle();
    var seg = el('div', 'u-seg');
    [['best', 'Best move'], ['brilliant', 'Brilliant'], ['mate', 'Checkmate']].forEach(function (k) {
      if (!ofKind(k[0]).length) return;
      var b = btn(kind === k[0] ? 'on' : '', tr(k[1]), function () { kind = k[0]; newPuzzle(); redraw(); }); b.id = 'pz-' + k[0]; seg.appendChild(b);
    });
    root.appendChild(seg);
    if (!pz) { root.appendChild(el('p', 'u-note', tr('No puzzles are available in this build.'))); return; }
    var black = C.Position.fromFen(pz.p.fen).turn === 1, mate = pz.p.theme.indexOf('mate') === 0;
    var head = el('div', 'z-head');
    head.appendChild(el('b', '', black ? tr('Black to move') : tr('White to move')));
    head.appendChild(el('small', '', (mate ? tr('Mate in {n}', { n: pz.p.theme.slice(4) }) : tr('Find the best move')) + ' · ' + pz.p.rating));
    root.appendChild(head);
    pz.onMove = function (m) { tryMove(m, redraw); };
    root.appendChild(board(pz, redraw));
    var msg = pz.state === 'done' ? (pz.clean ? tr('Solved!') : tr('Finished, with help or mistakes.')) : pz.msg === 'wrong' ? tr('Not that one. Try again.') : pz.msg === 'hint' ? tr('Look at the highlighted piece.') : tr('Tap a piece, then its target square.');
    var m = el('div', 'z-msg' + (pz.msg === 'wrong' ? ' bad' : pz.state === 'done' ? ' good' : ''), msg); m.id = 'pzMsg'; root.appendChild(m);
    var row = el('div', 'z-btns');
    if (pz.state === 'play') {
      row.appendChild(btn('', tr('Hint'), function () { pz.clean = false; pz.msg = 'hint'; pz.sel = pz.pos.parseUci(pz.p.moves[pz.step]).from; redraw(); }));
      row.appendChild(btn('primary', tr('Show answer'), function () {
        pz.clean = false; rate(false); pz.state = 'wait';
        (function next() {
          if (pz.step >= pz.p.moves.length) { pz.state = 'done'; redraw(); return; }
          apply(pz.pos.parseUci(pz.p.moves[pz.step])); redraw(); timer = setTimeout(next, 700);
        })();
      }));
    }
    var nx = btn(pz.state === 'done' ? 'primary wide' : 'skip', tr('Next puzzle'), function () { rate(false); newPuzzle(); redraw(); });
    nx.id = 'pzNext'; row.appendChild(nx);
    root.appendChild(row);
  }

  /* ------------------------------------------------------------------- belajar */
  var ls = null, unit = 0;
  var PIECE = { pawn: '♟', knight: '♞', bishop: '♝', rook: '♜', queen: '♛', king: '♚' };
  function doneMap() { return store('lessons', {}); }
  function loadStep(lesson, i) {
    var st = lesson.steps[i];
    ls = { lesson: lesson, i: i, pos: C.Position.fromFen(st.fen), demo: st.demo ? st.demo.split(' ') : [], sel: -1, last: null, done: false, msg: '' };
  }
  function renderLearn(root, redraw) {
    var done = doneMap();
    if (!ls) {
      var cats = window.LESSON_CATS, mine = window.LESSONS.filter(function (l) { return l.cat === unit; });
      var n = mine.filter(function (l) { return done[l.id]; }).length;
      var banner = el('div', 'l-unit'), bar = el('span', 'u-bar'); bar.appendChild(el('i')); bar.firstChild.style.width = (100 * n / mine.length) + '%';
      banner.appendChild(el('b', '', tr('Unit {n}', { n: unit + 1 }) + ' · ' + txt(cats[unit]))); banner.appendChild(bar);
      root.appendChild(banner);
      var path = el('div', 'l-path'), open = true;
      mine.forEach(function (l, i) {
        var locked = !open && !done[l.id];
        var node = btn('l-node' + (done[l.id] ? ' done' : locked ? ' locked' : ' now'), undefined, function () { loadStep(l, 0); redraw(); });
        node.id = 'lesson-' + l.id; node.disabled = locked;
        node.style.marginLeft = [18, 44, 60, 40, 18, 6][i % 6] + '%';
        node.appendChild(el('span', '', (PIECE[l.id] || ['♟', '♞', '♝', '♜', '♛', '♚'][(i + unit) % 6]) + '\uFE0E'));
        var t = el('span'); t.appendChild(el('b', '', txt(l.title))); t.appendChild(el('small', '', done[l.id] ? tr('Done') + ' ✓' : locked ? tr('Locked') : tr('Start')));
        node.appendChild(t); path.appendChild(node);
        if (!done[l.id]) open = false;
      });
      root.appendChild(path);
      root.appendChild(el('div', 'h-day', tr('Other units')));
      var chips = el('div', 'l-chips');
      cats.forEach(function (c, i) { if (i !== unit) { var b = btn('', (i + 1) + ' · ' + txt(c), function () { unit = i; redraw(); }); b.id = 'unit-' + i; chips.appendChild(b); } });
      root.appendChild(chips);
      return;
    }
    var l = ls.lesson, st = l.steps[ls.i];
    var top = el('div', 'l-unit'), pb = el('span', 'u-bar'); pb.appendChild(el('i')); pb.firstChild.style.width = (100 * (ls.i + 1) / l.steps.length) + '%';
    top.appendChild(el('b', '', txt(l.title))); top.appendChild(pb); root.appendChild(top);
    root.appendChild(el('p', 'l-text', txt(st.text)));
    var waiting = !!st.task && !ls.demo.length && !ls.done;
    ls.onMove = waiting ? function (m) {
      var want = sanMove(ls.pos, st.task);
      if (want && ls.pos.moveUci(m) === ls.pos.moveUci(want)) { ls.pos.make(m); ls.last = { from: m.from, to: m.to }; ls.done = true; ls.msg = tr('Correct!'); window.AX.sound('move-self'); }
      else { ls.msg = tr('Not that one. Try again.'); window.AX.sound('illegal'); }
      redraw();
    } : null;
    root.appendChild(board(ls, redraw));
    var msg = el('div', 'z-msg' + (ls.done ? ' good' : ''), ls.msg || (waiting ? tr('Your move') : tr('Press Next to continue'))); msg.id = 'lsMsg'; root.appendChild(msg);
    var row = el('div', 'z-btns');
    row.appendChild(btn('', tr('Lessons'), function () { ls = null; redraw(); }));
    row.appendChild(btn('', tr('Restart'), function () { loadStep(l, ls.i); redraw(); }));
    var more = ls.demo.length, last = ls.i === l.steps.length - 1;
    var nx = btn('primary wide', !more && last ? tr('Finish') : tr('Next'), function () {
      if (ls.demo.length) {
        var m = sanMove(ls.pos, ls.demo.shift());
        if (m) { ls.pos.make(m); ls.last = { from: m.from, to: m.to }; window.AX.sound('move-self'); }
      } else if (!last) loadStep(l, ls.i + 1);
      else { var d = doneMap(); d[l.id] = 1; window.AX.store.set('lessons', d); ls = null; }
      redraw();
    });
    nx.id = 'lsNext'; nx.disabled = waiting;
    row.appendChild(nx);
    root.appendChild(row);
  }

  window.Study = {
    puzzle: renderPuzzle, learn: renderLearn, sanMove: sanMove, daily: daily, open: newPuzzle,
    rating: function () { return stats().rating; },
    xp: function () { return Object.keys(doneMap()).length * 20; },
    current: function () { return pz; },
    leave: function () { ls = null; clearTimeout(timer); if (pz && pz.state !== 'play') pz = null; }
  };
})();
