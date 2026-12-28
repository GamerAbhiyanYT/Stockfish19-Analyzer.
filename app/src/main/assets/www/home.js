/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 *
 * Beranda, lawan bot, riwayat permainan, dan editor papan (FEN).
 * Berkomunikasi dengan app.js hanya lewat window.AX.
 */
(function () {
  'use strict';
  var AX = window.AX, C = window.Chess;
  if (!AX) return;
  var tr = window.tr;

  // Level bot. depth/multipv/window/random mengatur seberapa sering bot salah; angka "level" hanya perkiraan.
  var BOTS = [
    { id: 'pawn',   icon: '♟', name: 'Pawn',   desc: 'Just learned the rules. Often blunders.', depth: 1,  multipv: 8, window: 600, random: 0.35, skill: 0 },
    { id: 'knight', icon: '♞', name: 'Knight', desc: 'Beginner. Misses simple tactics.',        depth: 3,  multipv: 6, window: 300, random: 0.15, skill: 0 },
    { id: 'bishop', icon: '♝', name: 'Bishop', desc: 'Casual player. Makes some mistakes.',     depth: 5,  multipv: 4, window: 150, random: 0.05, skill: 2 },
    { id: 'rook',   icon: '♜', name: 'Rook',   desc: 'Club player (engine set to about 1500).', elo: 1500, time: 800 },
    { id: 'queen',  icon: '♛', name: 'Queen',  desc: 'Strong player (engine set to about 2000).', elo: 2000, time: 1200 },
    { id: 'king',   icon: '♚', name: 'King',   desc: 'Stockfish at full strength.',             full: true, time: 1500 }
  ];
  function botById(id) { for (var i = 0; i < BOTS.length; i++) if (BOTS[i].id === id) return BOTS[i]; return null; }

  /* ------------------------------------------------------------------ riwayat */
  var HKEY = 'history', HMAX = 100;
  function history() { var a = AX.store.get(HKEY, []); return Array.isArray(a) ? a : []; }
  // Permainan yang sama (FEN awal + langkah) diperbarui, bukan diduplikasi.
  function saveEntry(e) {
    if (!e.moves || !e.moves.length) return false;
    var key = e.fen + '|' + e.moves.join(' '), list = history(), old = null;
    list = list.filter(function (x) { if (x.fen + '|' + x.moves.join(' ') === key) { old = x; return false; } return true; });
    if (old) { for (var k in old) if (e[k] === undefined) e[k] = old[k]; if (e.white === 'White' && old.white) { e.white = old.white; e.black = old.black; } }
    e.date = Date.now();
    list.unshift(e);
    AX.store.set(HKEY, list.slice(0, HMAX));
    return true;
  }

  /* -------------------------------------------------------------------- layar */
  var root = document.createElement('div');
  root.id = 'home'; root.hidden = true;
  document.body.appendChild(root);
  var view = 'home', botColor = 'w';

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function tile(icon, title, sub, fn, id) {
    var b = btn('hm-tile', undefined, fn); if (id) b.id = id;
    b.appendChild(el('span', 'hm-ic', icon));
    var t = el('span', 'hm-tx'); t.appendChild(el('b', '', title)); t.appendChild(el('small', '', sub)); b.appendChild(t);
    return b;
  }
  function header(title) {
    var h = el('div', 'hm-head');
    if (view !== 'home') h.appendChild(btn('hm-back', '←', function () { show('home'); }));
    else h.appendChild(el('span', 'logo', '♞'));
    h.appendChild(el('h1', '', title));
    return h;
  }
  function show(v) { view = v || 'home'; root.hidden = false; render(); root.scrollTop = 0; }
  function hide() { root.hidden = true; }
  function render() {
    root.textContent = '';
    ({ home: renderHome, bots: renderBots, review: renderImport, history: renderHistory, editor: renderEditor }[view] || renderHome)();
  }

  function renderHome() {
    root.appendChild(header('Stockfish 19 Analyzer'));
    var g = el('div', 'hm-list');
    if (AX.moveCount()) g.appendChild(tile('▶', tr('Continue'), tr('Back to the current board'), hide, 'hmContinue'));
    g.appendChild(tile('♜', tr('Play a bot'), tr('Six levels, from first steps to full Stockfish'), function () { show('bots'); }, 'hmBots'));
    g.appendChild(tile('★', tr('Game review'), tr('Paste a PGN and get every move rated'), function () { show('review'); }, 'hmReview'));
    g.appendChild(tile('⌕', tr('Analysis board'), tr('Move pieces freely with engine lines'), function () { AX.newGame(); hide(); AX.tab('analysis'); }, 'hmAnalysis'));
    g.appendChild(tile('▦', tr('Board editor'), tr('Place pieces and create a FEN'), function () { openEditor(); }, 'hmEditor'));
    g.appendChild(tile('☰', tr('History'), tr('{n} saved games', { n: history().length }), function () { show('history'); }, 'hmHistory'));
    g.appendChild(tile('⚙', tr('Settings'), tr('Language, engine and floating window'), function () { hide(); AX.tab('engine'); }, 'hmSettings'));
    root.appendChild(g);
  }

  function renderBots() {
    root.appendChild(header(tr('Play a bot')));
    var row = el('div', 'hm-row');
    [['w', tr('White')], ['b', tr('Black')], ['r', tr('Random')]].forEach(function (c) {
      row.appendChild(btn('hm-seg' + (botColor === c[0] ? ' on' : ''), c[1], function () { botColor = c[0]; render(); }));
    });
    root.appendChild(row);
    var g = el('div', 'hm-list');
    BOTS.forEach(function (b) {
      g.appendChild(tile(b.icon, b.name, tr(b.desc), function () {
        var color = botColor === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : botColor;
        if (!AX.startBot(b, color)) return;
        hide();
      }, 'bot-' + b.id));
    });
    root.appendChild(g);
    root.appendChild(el('p', 'hm-note', tr('Hints, arrows and the evaluation bar are hidden while you play a bot.')));
  }

  function renderImport() {
    root.appendChild(header(tr('Game review')));
    var ta = el('textarea'); ta.id = 'hmPgn'; ta.rows = 9; ta.placeholder = tr('Paste PGN or FEN text here…'); ta.spellcheck = false;
    root.appendChild(ta);
    var row = el('div', 'hm-row');
    row.appendChild(btn('primary', tr('Analyze the whole game'), function () {
      if (!AX.loadPgn(ta.value)) return;
      hide(); AX.tab('analysis'); AX.startReview();
    }));
    root.appendChild(row);
    if (AX.moveCount()) root.appendChild(btn('hm-wide', tr('Analyze the current game'), function () { hide(); AX.tab('analysis'); AX.startReview(); }));
  }

  function renderHistory() {
    root.appendChild(header(tr('History')));
    if (AX.moveCount()) root.appendChild(btn('hm-wide', tr('Save the current game'), function () {
      if (saveEntry(AX.snapshot())) { AX.toast(tr('Game saved')); render(); }
    }));
    var list = history();
    if (!list.length) { root.appendChild(el('p', 'hm-note', tr('No saved games yet. Bot games and reviewed games are saved automatically.'))); return; }
    var g = el('div', 'hm-list');
    list.forEach(function (e, i) {
      var row = el('div', 'hm-item'), d = new Date(e.date);
      var sub = d.toLocaleDateString() + ' · ' + tr('{n} moves', { n: Math.ceil(e.moves.length / 2) }) + (e.result && e.result !== '*' ? ' · ' + e.result : '') +
        (e.accuracy ? ' · ' + tr('Accuracy') + ' ' + e.accuracy : '');
      var open = tile('♘', e.white + ' – ' + e.black, sub, function () { if (AX.loadEntry(e)) { hide(); AX.tab('analysis'); } });
      row.appendChild(open);
      var del = btn('hm-del', '✕', function () {
        if (del.dataset.sure) { var l = history(); l.splice(i, 1); AX.store.set(HKEY, l); render(); return; }
        del.dataset.sure = '1'; del.textContent = tr('Delete?');
      });
      del.title = tr('Delete');
      row.appendChild(del);
      g.appendChild(row);
    });
    root.appendChild(g);
  }

  /* ------------------------------------------------------------- editor papan */
  var ed = { board: [], turn: 'w', pick: 'wP', flip: false };
  var ORDER = 'KQRBNP', GL = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  function fromFen(fen) {
    var rows = fen.split(' ')[0].split('/'), b = new Array(64).fill(null);
    rows.forEach(function (r, i) {
      var f = 0;
      for (var k = 0; k < r.length; k++) {
        var ch = r[k];
        if (/\d/.test(ch)) f += Number(ch);
        else { b[(7 - i) * 8 + f] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase(); f++; }
      }
    });
    ed.board = b; ed.turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  }
  // Hak rokade diturunkan dari posisi: raja dan benteng masih di petak asalnya.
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
    for (var f = 0; f < 8; f++) {
      if (/P$/.test(ed.board[f] || '') || /P$/.test(ed.board[56 + f] || '')) return tr('Pawns cannot stand on the first or last rank.');
    }
    if (['w', 'b'].some(function (c) { return ed.board.filter(function (p) { return p && p[0] === c; }).length > 16; })) return tr('A side cannot have more than 16 pieces.');
    try {
      // Pihak yang TIDAK mendapat giliran tidak boleh sedang diskak.
      var other = edFen().split(' '); other[1] = ed.turn === 'w' ? 'b' : 'w'; other[2] = '-';
      if (C.Position.fromFen(other.join(' ')).inCheck()) return tr('The side that is not moving is in check.');
    } catch (e) { return window.trm(e.message); }
    return '';
  }
  function openEditor() { fromFen(AX.currentFen()); show('editor'); }
  function pieceEl(code) {
    var t = 'PNBRQK'.indexOf(code[1]) + 1;
    return AX.pieceNode(t | ((code[0] === 'w' ? 0 : 1) << 3));
  }
  function renderEditor() {
    root.appendChild(header(tr('Board editor')));
    var bd = el('div', 'ed-board');
    for (var i = 0; i < 64; i++) {
      var r = ed.flip ? Math.floor(i / 8) : 7 - Math.floor(i / 8), f = ed.flip ? 7 - i % 8 : i % 8;
      (function (sq) {
        var c = btn('ed-sq ' + ((sq + (sq >> 3)) % 2 ? 'l' : 'd'), undefined, function () {
          ed.board[sq] = ed.pick === 'x' || ed.board[sq] === ed.pick ? null : ed.pick; render();
        });
        c.dataset.sq = 'abcdefgh'[sq & 7] + ((sq >> 3) + 1);
        if (ed.board[sq]) c.appendChild(pieceEl(ed.board[sq]));
        bd.appendChild(c);
      })(r * 8 + f);
    }
    root.appendChild(bd);
    ['w', 'b'].forEach(function (col) {
      var row = el('div', 'ed-pal');
      ORDER.split('').forEach(function (t) {
        var code = col + t, b = btn('ed-pick' + (ed.pick === code ? ' on' : ''), undefined, function () { ed.pick = code; render(); });
        b.dataset.piece = code; b.title = GL[t];
        b.appendChild(pieceEl(code));
        row.appendChild(b);
      });
      row.appendChild(btn('ed-pick' + (ed.pick === 'x' ? ' on' : ''), '⌫', function () { ed.pick = 'x'; render(); }));
      root.appendChild(row);
    });
    var row1 = el('div', 'hm-row');
    row1.appendChild(btn('hm-seg' + (ed.turn === 'w' ? ' on' : ''), tr('White to move'), function () { ed.turn = 'w'; render(); }));
    row1.appendChild(btn('hm-seg' + (ed.turn === 'b' ? ' on' : ''), tr('Black to move'), function () { ed.turn = 'b'; render(); }));
    root.appendChild(row1);
    var row2 = el('div', 'hm-row');
    row2.appendChild(btn('', tr('Start position'), function () { fromFen(C.START_FEN); render(); }));
    row2.appendChild(btn('', tr('Clear'), function () { ed.board = new Array(64).fill(null); render(); }));
    row2.appendChild(btn('', tr('Flip board'), function () { ed.flip = !ed.flip; render(); }));
    root.appendChild(row2);
    var err = edError();
    var fen = el('div', 'mono small ed-fen', edFen()); fen.id = 'edFen';
    root.appendChild(fen);
    if (err) root.appendChild(el('p', 'hm-err', err));
    var row3 = el('div', 'hm-row');
    var go = btn('primary', tr('Analyze'), function () { if (AX.newGame(edFen())) { hide(); AX.tab('analysis'); } });
    go.id = 'edAnalyze'; go.disabled = !!err;
    var cp = btn('', tr('Copy FEN'), function () { AX.copy(edFen()); }); cp.disabled = !!err;
    row3.appendChild(go); row3.appendChild(cp);
    root.appendChild(row3);
  }

  /* ----------------------------------------------------------------- sambungan */
  var homeBtn = btn('', '⌂', function () { show('home'); });
  homeBtn.id = 'bHome'; homeBtn.title = 'Home';
  var top = document.getElementById('top');
  if (top) top.insertBefore(homeBtn, top.firstChild);

  window.AXHome = {
    show: show, hide: hide, bots: BOTS, botById: botById, saveEntry: saveEntry, history: history,
    render: function () { if (!root.hidden) render(); },
    // Tombol kembali Android: true = sudah ditangani.
    back: function () {
      if (root.hidden) { show('home'); return true; }
      if (view !== 'home') { show('home'); return true; }
      return false;
    }
  };
  window.appBack = function () { return window.AXHome.back(); };

  if (!window.__NOHOME && !document.documentElement.classList.contains('float')) show('home');
})();
