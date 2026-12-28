// Jembatan Android PALSU + mesin palsu untuk menguji UI di browser (Playwright).
(function () {
  var prefs = window.__prefs0 || {}, eng = { pos: null, timer: null, searching: false, mpv: 1, depth: 0 };
  var OPTS = [
    'option name Debug Log File type string default <empty>', 'option name NumaPolicy type string default auto',
    'option name Threads type spin default 1 min 1 max 1024', 'option name Hash type spin default 16 min 1 max 33554432',
    'option name Clear Hash type button', 'option name Ponder type check default false',
    'option name MultiPV type spin default 1 min 1 max 256', 'option name Skill Level type spin default 20 min 0 max 20',
    'option name Move Overhead type spin default 10 min 0 max 5000', 'option name nodestime type spin default 0 min 0 max 10000',
    'option name UCI_Chess960 type check default false', 'option name UCI_LimitStrength type check default false',
    'option name UCI_Elo type spin default 1320 min 1320 max 3190', 'option name UCI_ShowWDL type check default false',
    'option name SyzygyPath type string default <empty>', 'option name EvalFile type string default nn-1a298aa575a0.nnue'];
  window.__sent = [];
  function out(lines) { setTimeout(function () { window.onEngineLines(lines); }, 0); }
  function legalFirst(k) {
    var C = window.Chess, parts = eng.pos.split(' ');
    var mi = parts.indexOf('moves'), fen = parts.slice(2, mi < 0 ? undefined : mi).join(' '), moves = mi < 0 ? [] : parts.slice(mi + 1);
    if (parts[1] === 'startpos') fen = C.START_FEN;
    var p = C.Position.fromFen(fen);
    moves.forEach(function (u) { p.make(p.parseUci(u)); });
    var ls = p.legalMoves();
    if (!ls.length) return { first: '(none)', pv: [], none: true };
    var m = ls[(k - 1) % ls.length], q = p.clone();
    q.make(m); var r = q.legalMoves()[0];
    return { first: p.moveUci(m), pv: [p.moveUci(m)].concat(r ? [q.moveUci(r)] : []) };
  }

  var VAL = {};  // diisi saat pertama dipakai
  function evalPos(p) {   // materi + sedikit posisi, dari sisi yang akan melangkah (cp)
    var C = window.Chess, s = 0, v = [0, 100, 320, 330, 500, 900, 0];
    for (var i = 0; i < 64; i++) {
      var x = p.board[i]; if (!x) continue;
      var t = C.typeOf(x), val = v[t] || 0, r = i >> 3, f = i & 7, cen = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5)) * 0.5;
      val += t === 1 ? 0 : Math.round(cen * 8);
      s += C.colorOf(x) === p.turn ? val : -val;
    }
    return s;
  }
  function nega(p, d, a, b, ply, st) {
    st.nodes++;
    var ms = p.legalMoves();
    if (!ms.length) return p.inCheck() ? -30000 + ply : 0;
    if (d <= 0) return evalPos(p);
    ms.sort(function (x, y) { return (p.board[y.to] ? 1 : 0) - (p.board[x.to] ? 1 : 0); });
    var best = -Infinity;
    for (var i = 0; i < ms.length; i++) {
      var q = p.clone(); q.make(ms[i]);
      var s = -nega(q, d - 1, -b, -a, ply + 1, st);
      if (s > best) best = s; if (best > a) a = best; if (a >= b) break;
    }
    return best;
  }
  function parsePos(cmd) {
    var C = window.Chess, parts = cmd.split(' '), mi = parts.indexOf('moves'), fen = parts.slice(2, mi < 0 ? undefined : mi).join(' ');
    if (parts[1] === 'startpos') fen = C.START_FEN;
    var p = C.Position.fromFen(fen); (mi < 0 ? [] : parts.slice(mi + 1)).forEach(function (u) { p.make(p.parseUci(u)); }); return p;
  }
  function pvOf(p, first, d) {
    var out = [p.moveUci(first)], q = p.clone(); q.make(first);
    for (var i = 1; i < d; i++) {
      var ms = q.legalMoves(); if (!ms.length) break;
      var bm = null, bs = -Infinity;
      ms.forEach(function (m) { var z = q.clone(); z.make(m); var s = -nega(z, 0, -Infinity, Infinity, 0, { nodes: 0 }); if (s > bs) { bs = s; bm = m; } });
      out.push(q.moveUci(bm)); q.make(bm);
    }
    return out;
  }
  function iterate() {
    if (!eng.searching) return;
    var p = eng.p, d = ++eng.depth, st = { nodes: 0 }, t0 = Date.now(), res = [];
    var ms = p.legalMoves();
    if (eng.only) ms = ms.filter(function (m) { return eng.only.indexOf(p.moveUci(m)) >= 0; });
    ms.forEach(function (m) { var q = p.clone(); q.make(m); res.push({ m: m, s: -nega(q, d - 1, -Infinity, Infinity, 1, st) }); });
    res.sort(function (x, y) { return y.s - x.s; });
    eng.nodesTot += st.nodes;
    var lines = [], n = Math.min(eng.mpv, res.length);
    if (!res.length) { lines.push('info depth 0 score ' + (p.inCheck() ? 'mate 0' : 'cp 0')); }
    for (var k = 0; k < n; k++) {
      var r = res[k], sc = Math.abs(r.s) > 29000 ? 'mate ' + (r.s > 0 ? Math.ceil((30000 - r.s) / 2) : -Math.ceil((30000 + r.s) / 2)) : 'cp ' + r.s;
      var w = Math.max(0, Math.min(1000, Math.round(1000 / (1 + Math.exp(-r.s / 220))))), dr = Math.round(Math.max(0, 1000 - w) * .4), lo = 1000 - w - dr;
      lines.push('info depth ' + d + ' seldepth ' + (d + 3) + ' multipv ' + (k + 1) + ' score ' + sc + ' wdl ' + w + ' ' + dr + ' ' + Math.max(0, lo) + ' nodes ' + eng.nodesTot + ' nps ' + Math.round(eng.nodesTot / Math.max(.001, (Date.now() - eng.t0) / 1000)) + ' hashfull 3 tbhits 0 time ' + (Date.now() - eng.t0) + ' pv ' + pvOf(p, r.m, 14).join(' '));
    }
    eng.best = res[0] ? p.moveUci(res[0].m) : '(none)'; eng.ponder = '';
    out(lines);
    if (eng.maxDepth && d >= eng.maxDepth) return finish();
    if (eng.moveTime && Date.now() - eng.t0 >= eng.moveTime) return finish();
    if (d >= 4) { if (eng.infinite) return; return finish(); }
    eng.tmo = setTimeout(iterate, 0);
  }
  function finish() { if (!eng.searching) return; eng.searching = false; clearTimeout(eng.tmo); out(['bestmove ' + eng.best]); }
  function stopSearch() { if (eng.searching) { eng.searching = false; clearTimeout(eng.tmo); out(['bestmove ' + (eng.best || '0000')]); } }
  window.__floatOpened = 0;
  window.Android = {
    openFloat: function () { window.__floatOpened++; },
    init: function () {
      setTimeout(function () {
        window.onNativeReady(JSON.stringify({ ok: true, fresh: true, cores: 8, net: { name: 'nn-1a298aa575a0.nnue', path: '/data/nets/nn-1a298aa575a0.nnue' } }));
      }, 20);
    },
    send: function (cmd) {
      window.__sent.push(cmd);
      var w = cmd.split(' ');
      if (w[0] === 'uci') out(['Stockfish 19 by the Stockfish developers (see AUTHORS file)', 'id name Stockfish 19', 'id author the Stockfish developers'].concat(OPTS, ['uciok']));
      else if (w[0] === 'isready') out(['readyok']);
      else if (w[0] === 'position') eng.pos = cmd;
      else if (w[0] === 'setoption') { var m = /name (.+?)(?: value (.*))?$/.exec(cmd); if (m[1] === 'MultiPV') eng.mpv = Number(m[2]); if (eng.searching) out(['<<DEADLOCK>>']); }
      else if (w[0] === 'go') {
        if (w[1] === 'depth' && Number(w[2]) <= 1 && !eng.p0) { out(['info depth 1 multipv 1 score cp 10 nodes 20 pv e2e4', 'bestmove e2e4']); eng.p0 = 1; return; }
        clearTimeout(eng.tmo);
        eng.p = parsePos(eng.pos); eng.searching = true; eng.depth = 0; eng.nodesTot = 0; eng.t0 = Date.now(); eng.best = '';
        var di = w.indexOf('depth'), mt = w.indexOf('movetime'), so = w.indexOf('searchmoves');
        eng.maxDepth = di >= 0 ? Number(w[di + 1]) : 0; eng.moveTime = mt >= 0 ? Number(w[mt + 1]) : 0; eng.infinite = w.indexOf('infinite') >= 0;
        eng.only = so >= 0 ? w.slice(so + 1) : null;
        eng.tmo = setTimeout(iterate, 0);
      }
      else if (w[0] === 'stop') { if (eng.searching) stopSearch(); }
      else if (w[0] === 'd') out(['', ' +---+', 'Fen: x']);
    },
    getPref: function (k) { return prefs[k] === undefined ? '' : prefs[k]; },
    setPref: function (k, v) { prefs[k] = v; },
    cores: function () { return 8; },
    nets: function () { return JSON.stringify([{ name: 'nn-1a298aa575a0.nnue', size: 98511183, path: '/data/nets/nn-1a298aa575a0.nnue', active: true, isDefault: true }]); },
    useNet: function (n) { return JSON.stringify({ path: '/data/nets/' + n }); }, netOk: function () {}, deleteNet: function () {}, importNet: function () {},
    setKeepAwake: function (b) { window.__awake = b; }, copy: function (t) { window.__copied = t; }, paste: function () { return window.__paste || ''; }, share: function () {}
  };
})();
