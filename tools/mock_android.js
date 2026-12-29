// Jembatan Android PALSU + mesin palsu untuk menguji UI di browser (Playwright).
(function () {
  if (window.__NOHOME === undefined) window.__NOHOME = true;   // tes lama mengharapkan papan langsung tampil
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
  function tick() {
    if (!eng.searching) return;
    eng.depth++;
    var lines = [];
    for (var k = 1; k <= eng.mpv; k++) {
      var l = legalFirst(k);
      if (l.none) { if (k === 1) lines.push('info depth 0 score mate 0'); break; }
      lines.push('info depth ' + eng.depth + ' seldepth ' + (eng.depth + 4) + ' multipv ' + k + ' score cp ' + (30 - 10 * k + eng.depth) +
        ' wdl 300 600 100 nodes ' + eng.depth * 5000 + ' nps 900000 hashfull 4 tbhits 0 time ' + eng.depth * 7 + ' pv ' + l.pv.join(' '));
    }
    out(lines);
  }
  function stopSearch() {
    clearInterval(eng.timer); clearTimeout(eng.tmo); eng.searching = false;
    out(['bestmove ' + legalFirst(1).first]);
  }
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
        if (w[1] === 'depth' && Number(w[2]) <= 1) { out(['info depth 1 multipv 1 score cp 10 nodes 20 pv e2e4', 'bestmove e2e4']); return; }
        clearInterval(eng.timer); clearTimeout(eng.tmo);     // timer pencarian lama tidak boleh mematikan pencarian baru
        eng.searching = true; eng.depth = 0;
        eng.timer = setInterval(tick, 40);
        if (w[1] === 'movetime') eng.tmo = setTimeout(function () { if (eng.searching) stopSearch(); }, 150);
        if (w[1] === 'depth') eng.tmo = setTimeout(function () { if (eng.searching) stopSearch(); }, 300);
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
