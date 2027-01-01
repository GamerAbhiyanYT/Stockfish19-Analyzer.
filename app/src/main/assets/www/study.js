/*
 * Copyright (C) 2026 GamerAbhiyan — GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 * Puzzle campuran dan jalur belajar, dengan papan sendiri (tidak menyentuh permainan utama).
 */
(function () {
  'use strict';
  var C = window.Chess, COURSE = window.COURSE;
  function T(en, id) { return window.I18N.getLang() === 'id' ? id : en; }
  function P(s) { var a = s.split('|'); return T(a[0], a[1] || a[0]); }
  function store(k, d) { var v = window.AX.store.get(k, d); return v === null || v === undefined ? d : v; }
  function keep(k, v) { window.AX.store.set(k, v); }
  function sound(n) { window.AX.sound(n); }
  var hostRedraw = function () {}, view = '';
  function redraw() { var h = document.getElementById('home'); if (h && !h.hidden && h.classList.contains('v-' + view)) hostRedraw(); }
function el(tag, attrs) {
  var n = document.createElement(tag);
  for (var k in attrs || {}) { var v = attrs[k]; if (v === null || v === undefined || v === false) continue;
    if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v; else if (k.slice(0, 2) === 'on') n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
  for (var i = 2; i < arguments.length; i++) [arguments[i]].flat(3).forEach(function (c) { if (c !== null && c !== undefined && c !== false) n.appendChild(typeof c === 'object' ? c : document.createTextNode(c)); });
  return n;
}
function btn(cls, label, fn, id) { return el('button', { type: 'button', class: cls, onclick: fn, id: id }, label); }
function sprite(code) { var i = 'PNBRQK'.indexOf(code[1]); return el('i', { class: 'xpc', style: 'background-image:url(' + window.ChessAssets.pieces + ');background-position:' + (i * 20) + '% ' + (code[0] === 'w' ? '0%' : '100%') }); }
function codeOf(p) { return p ? (C.colorOf(p) === 0 ? 'w' : 'b') + 'PNBRQK'[[C.P, C.N, C.B, C.R, C.Q, C.K].indexOf(C.typeOf(p))] : null; }
function sqName(s) { return 'abcdefgh'[s & 7] + ((s >> 3) + 1); }
function toArr(fen) { var b = new Array(64).fill(null); fen.split(' ')[0].split('/').forEach(function (row, r) { var f = 0; row.split('').forEach(function (ch) { if (/\d/.test(ch)) f += +ch; else { b[(7 - r) * 8 + f] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase(); f++; } }); }); return b; }
function dropGhost() { var g = document.querySelectorAll('.px-ghost'); for (var i = 0; i < g.length; i++) g[i].remove(); }
// Bidak mengikuti jari. targets = petak tujuan sah (ditandai begitu bidak terangkat).
function follow(bd, down, from, code, targets) {
  var cell = bd.querySelector('[data-sq=' + sqName(from) + ']'), ghost = null, lastX = down.clientX;
  function move(e) {
    if (e.pointerId !== down.pointerId) return;
    if (!ghost) {
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) <= 8) return;
      var w = cell.getBoundingClientRect().width;
      dropGhost(); ghost = el('div', { class: 'px-ghost', style: 'width:' + w + 'px;height:' + w + 'px' }, sprite(code)); document.body.appendChild(ghost);
      cell.classList.add('lifted', 'sel');
      targets.forEach(function (t) { var c = bd.querySelector('[data-sq=' + sqName(t.sq) + ']'); c.classList.add('dot'); if (t.cap) c.classList.add('cap'); });
    }
    var tilt = Math.max(-9, Math.min(9, (e.clientX - lastX) * .9)); lastX = e.clientX;
    ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    ghost.firstChild.style.transform = 'scale(1.27) rotate(' + tilt + 'deg)';
  }
  function end(e) {
    if (e.pointerId !== down.pointerId) return;
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
    if (!ghost) return;
    dropGhost(); cell.classList.remove('lifted', 'sel');
    bd.querySelectorAll('.dot').forEach(function (c) { c.classList.remove('dot', 'cap'); });
  }
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
}
// o: {cells:[64], flip, cls:{sq:'a b'}, onTap, coords}
function board(o) {
  var bd = el('div', { class: 'board' });
  for (var i = 0; i < 64; i++) {
    var r = o.flip ? (i / 8 | 0) : 7 - (i / 8 | 0), f = o.flip ? 7 - i % 8 : i % 8, s = r * 8 + f;
    var cell = el('button', { type: 'button', class: 'xsq ' + ((r + f) % 2 ? '' : 'd ') + ((o.cls && o.cls[s]) || ''), 'data-sq': sqName(s), 'aria-label': sqName(s), tabindex: o.onTap ? 0 : -1 });
    if (o.onTap) cell.onclick = (function (s) { return function () { o.onTap(s); }; })(s);
    if (o.onDrag) cell.addEventListener('pointerdown', (function (s) { return function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; var targets = o.onDrag('start', s, e); if (targets) follow(bd, e, s, o.cells[s], targets); }; })(s));
    if (o.coords !== false && i % 8 === 0) cell.appendChild(el('b', null, String(r + 1)));
    if (o.coords !== false && i >= 56) cell.appendChild(el('b', { class: 'file' }, 'abcdefgh'[f]));
    if (o.cells[s]) cell.appendChild(sprite(o.cells[s]));
    bd.appendChild(cell);
  }
  if (o.onDrag) {
    bd.classList.add('can-drag');
    bd.addEventListener('pointerup', function (e) {
      var target = document.elementFromPoint(e.clientX, e.clientY), cell = target && target.closest ? target.closest('.xsq') : null;
      if (!cell) { o.onDrag('cancel', -1, e); return; }
      var name = cell.getAttribute('data-sq'), sq = 'abcdefgh'.indexOf(name.charAt(0)) + (parseInt(name.slice(1), 10) - 1) * 8;
      o.onDrag('end', sq, e);
    });
    bd.addEventListener('pointercancel', function (e) { o.onDrag('cancel', -1, e); });
  }
  if (o.arrow) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'board-arrow'); svg.setAttribute('viewBox', '0 0 8 8'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    window.AX.moveArrow(svg, o.arrow.from, o.arrow.to, o.flip);
    bd.appendChild(svg);
  }
  return el('div', { class: 'boardwrap' }, bd);
}
function cellsOf(pos) { var a = []; for (var s = 0; s < 64; s++) a.push(codeOf(pos.board[s])); return a; }
function sanMove(pos, san) {
  var legal = pos.legalMoves(), t = san.replace(/0/g, 'O').replace(/[+#!?]+$/g, '');
  for (var i = 0; i < legal.length; i++) if (pos.san(legal[i], legal).replace(/[+#]+$/, '') === t) return legal[i];
  return null;
}
// Papan yang bisa dimainkan: st = {pos, sel, cls, flip}
var dropped = false;   // langkah hasil seret sudah "sampai", jadi tidak dianimasikan ulang
function playable(st, onMove, redraw) {
  var legal = st.pos.legalMoves(), cls = Object.assign({}, st.cls), dragFrom = -1, suppressTap = false;
  function add(s, c) { cls[s] = (cls[s] || '') + ' ' + c; }
  if (st.sel >= 0) { add(st.sel, 'sel'); legal.forEach(function (m) { if (m.from === st.sel) add(m.to, st.pos.board[m.to] || ((m.from & 7) !== (m.to & 7) && codeOf(st.pos.board[m.from])[1] === 'P') ? 'dot cap' : 'dot'); }); }
  function choose(s) {
    var ms = legal.filter(function (m) { return m.from === st.sel && m.to === s; });
    if (ms.length) { st.sel = -1; onMove(ms.filter(function (m) { return m.promo === C.Q; })[0] || ms[0]); return; }
    var p = st.pos.board[s]; st.sel = p && C.colorOf(p) === st.pos.turn ? s : -1; redraw();
  }
  return board({ cells: cellsOf(st.pos), flip: st.flip, cls: cls, arrow: st.arrow || null,
    onTap: onMove ? function (s) { if (suppressTap) { suppressTap = false; return; } choose(s); } : null,
    onDrag: onMove ? function (phase, s) {
      if (phase === 'start') { var p = st.pos.board[s]; dragFrom = p && C.colorOf(p) === st.pos.turn ? s : -1;
        return dragFrom < 0 ? null : legal.filter(function (m) { return m.from === s; }).map(function (m) { return { sq: m.to, cap: !!st.pos.board[m.to] || ((m.from & 7) !== (m.to & 7) && codeOf(st.pos.board[m.from])[1] === 'P') }; }); }
      if (phase === 'cancel') { dragFrom = -1; return; }
      if (dragFrom < 0) return;
      var from = dragFrom; dragFrom = -1;
      if (from !== s) {
        var ms = legal.filter(function (m) { return m.from === from && m.to === s; });
        if (ms.length) { suppressTap = true; st.sel = -1; dropped = true; onMove(ms.filter(function (m) { return m.promo === C.Q; })[0] || ms[0]); setTimeout(function(){ suppressTap = false; }, 80); dropped = false; }
        else { suppressTap = true; st.sel = from; choose(s); setTimeout(function(){ suppressTap = false; }, 80); }
      }
    } : null
  });
}
function burst(node) {
  var cols = ['#c6ff4d', '#4de8e0', '#ffd84d', '#7bf0a8'], b = el('div', { class: 'burst' });
  for (var i = 0; i < 16; i++) { var a = i / 16 * 6.283; b.appendChild(el('s', { style: 'background:' + cols[i % 4] + ';--x:' + Math.cos(a) * 130 + 'px;--y:' + Math.sin(a) * 130 + 'px' })); }
  node.appendChild(b); setTimeout(function () { b.remove(); }, 900);
}
function soundFor(pos, m, mine) {   // pos = posisi SEBELUM langkah m
  var code = codeOf(pos.board[m.from]), q = pos.clone(); q.make(m);
  if (q.inCheck()) return 'move-check';
  if (m.promo) return 'promote';
  if (code[1] === 'K' && Math.abs((m.from & 7) - (m.to & 7)) === 2) return 'castle';
  if (pos.board[m.to] || (code[1] === 'P' && (m.from & 7) !== (m.to & 7))) return 'capture';
  return mine ? 'move-self' : 'move-opponent';
}
function slide(root, from, to) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  var a = root.querySelector('[data-sq=' + sqName(from) + ']'), b = root.querySelector('[data-sq=' + sqName(to) + ']'), pc = b && b.querySelector('.xpc');
  if (!a || !pc || !pc.animate) return;
  var x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); b.classList.add('moving');
  pc.animate([{ transform: 'translate(' + (x.left - y.left) + 'px,' + (x.top - y.top) + 'px)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.3,.7,.2,1)' }).onfinish = function () { b.classList.remove('moving'); };
}
  /* ------------------------------------------------------------ puzzle */
  var pz = null, pool = null, newT = 0;
  function stats() { var s = store('puzzle', null); s = s && s.solved ? s : { rating: 800, solved: {}, right: 0, total: 0 }; if (!s.list) s.list = []; return s; }
  function build() {   // campuran: taktik/mat/brilliant dari daftar, prediksi balasan lawan, dan beberapa soal tulisan tangan
    if (pool) return pool;
  var out = [];
  [['2r1R1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', 'c8e8'],            // balasan lawan
   ['k6Q/8/2K5/8/8/8/8/8 b - - 0 1', 'a8a7'],
   ['rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5', 'f3e5 g4d1 c4f7 e8e7 c3d5']   // pengorbanan menteri
  ].forEach(function (a) { out.push({ fen: a[0], moves: a[1].split(' '), rating: 1000, rare: true }); });
  (window.PUZZLES || []).forEach(function (z, i) {
    out.push({ fen: z.fen, moves: z.moves, rating: z.rating });
    if (z.moves.length < 2) return;
    var p = C.Position.fromFen(z.fen), m = p.parseUci(z.moves[0]); p.make(m); var l = p.legalMoves(), back = l.filter(function (r) { return r.to === m.to; });
    // prediksi balasan lawan: hanya bila jawabannya pasti (satu langkah sah, atau satu rekaptur yang sama dengan garis mesin)
    if (l.length === 1 || (back.length === 1 && p.moveUci(back[0]) === z.moves[1])) out.push({ fen: p.fen(), moves: [z.moves[1]], rating: z.rating, rare: true });
  });
    pool = out; return out;
  }
  function pick() {
    var s = stats(), n = store('puzzleN', 0), all = build(), rare = n % 4 === 3;
    var free = all.filter(function (p) { return !s.solved[p.fen] && (!rare || p.rare); });
    if (!free.length) free = all.filter(function (p) { return !s.solved[p.fen]; });
    if (!free.length) free = all.slice();
    // acak luas di sekitar rating (minimal 40 soal), supaya tiap pemasangan mendapat urutan berbeda
    function gap(p) { return Math.abs(p.rating - s.rating); }
    free.sort(function (a, b) { return gap(a) - gap(b); });
    var limit = Math.max(gap(free[Math.min(39, free.length - 1)]), 150);
    var near = free.filter(function (p) { return gap(p) <= limit; }); keep('puzzleN', n + 1);
    return near[Math.floor(Math.random() * near.length)];
  }
  function setPuzzle(z) {
    var pos = C.Position.fromFen(z.fen);
    pz = { p: z, pos: pos, flip: pos.turn === 1, sel: -1, step: 0, hints: 0, used: 0, left: 3, cls: {}, state: 'play', nextConfirm: false };
  }
  function newPuzzle(delay) {
    clearTimeout(newT); pz = { state: 'loading' }; redraw();
    newT = setTimeout(function () { setPuzzle(pick()); redraw(); }, delay === undefined ? 250 : delay);
  }
  // Rating hanya berubah sekali per soal; hint dan salah jawab mengurangi nilai yang didapat.
  function record(ok) {
    var s = stats(), z = pz.p, before = s.rating;
    if (!s.solved[z.fen]) {
      var exp = 1 / (1 + Math.pow(10, ((z.rating || 800) - s.rating) / 400)), gain = Math.max(0.25, 1 - 0.2 * pz.used - 0.2 * (3 - pz.left));
      var d = ok ? Math.max(1, Math.round(40 * (1 - exp) * gain)) : -Math.round(40 * exp);
      s.rating = Math.max(400, s.rating + d); s.total++; if (ok) s.right++; s.solved[z.fen] = 1;
    }
    s.list.push({ r: s.rating, ok: ok ? 1 : 0, h: pz.used }); s.list = s.list.slice(-20); keep('puzzle', s); pz.delta = s.rating - before;
  }
var NEXT_AFTER = 5000;
function secondsLeft(z) { return Math.max(1, Math.ceil((z.deadline - Date.now()) / 1000)); }
function countdown(z) {   // hanya mengubah angka di tombol, supaya Coach tidak digambar ulang
  var t = setInterval(function () {
    if (pz !== z) { clearInterval(t); return; }
    if (Date.now() >= z.deadline) { clearInterval(t); newPuzzle(0); return; }
    var n = document.getElementById('nextCount'); if (n) n.textContent = ' (' + secondsLeft(z) + ')';
  }, 200);
}
// Penjelasan sesudah berhasil: langkah kunci, lalu seluruh garis bila lebih dari satu langkah.
function solvedText(p) {
  var pos = C.Position.fromFen(p.fen), first = pos.parseUci(p.moves[0]);
  var text = T('Well done! ', 'Hebat! ') + coachExplanation(pos, first, p.moves);
  if (p.moves.length > 1) {
    var q = pos.clone(), line = [];
    p.moves.forEach(function (u) { var m = q.parseUci(u); if (!m) return; line.push(q.san(m, q.legalMoves())); q.make(m); });
    text += ' ' + T('Full line: ', 'Garis lengkap: ') + line.join(' ') + '.';
    if (q.inCheck() && !q.legalMoves().length) text += ' ' + T('It ends in checkmate.', 'Berakhir dengan skakmat.');
  }
  return text;
}
function moveNow(z, m, mine, cls) {   // jalankan langkah dengan suara dan data animasi
  sound(soundFor(z.pos, m, mine)); z.pos.make(m); z.anim = m; z.cls = {}; z.cls[m.from] = z.cls[m.to] = cls;
}
function answer(m) {
  var z = pz, pos = z.pos, u = pos.moveUci(m), probe = pos.clone(); probe.make(m); z.nextConfirm = false;
  // Hanya langkah UCI yang benar-benar ada dalam solusi yang diterima.
  if (u !== z.p.moves[z.step]) {
    z.left--; z.state = 'wrong'; z.show = probe; z.anim = m; z.cls = {}; z.cls[m.from] = z.cls[m.to] = 'bad'; z.shake = true; sound('illegal');
    if (!z.left) record(false);
    redraw();
    setTimeout(function () {
      if (pz !== z) return;
      z.show = null; z.cls = {};
      if (z.left) { z.state = 'play'; redraw(); return; }
      z.state = 'coach';
      var correct = z.pos.parseUci(z.p.moves[z.step]);
      z.cls[correct.from] = 'coach-from'; z.cls[correct.to] = 'coach-to';
      z.coachText = coachExplanation(z.pos, correct, z.p.moves.slice(z.step));
      redraw();
    }, 850);
    return;
  }
  moveNow(z, m, true, 'good'); z.step++; z.hints = 0; z.hintMsg = '';
  if (z.step >= z.p.moves.length) { z.state = 'right'; z.solvedText = solvedText(z.p); z.deadline = Date.now() + NEXT_AFTER; z.nextConfirm = false; record(true); redraw(); setTimeout(function () { if (pz === z) sound('game-end'); }, 280); var w = document.querySelector('.boardwrap'); if (w) burst(w);
    countdown(z);
    return; }
  z.state = 'wait'; redraw();
  setTimeout(function () { if (pz !== z) return; moveNow(z, z.pos.parseUci(z.p.moves[z.step]), false, 'last'); z.step++; z.state = 'play'; redraw(); }, 600);
}
function pieceName(code) {
  return ({ P: T('pawn','pion'), N: T('knight','kuda'), B: T('bishop','gajah'), R: T('rook','benteng'), Q: T('queen','menteri'), K: T('king','raja') })[code ? code[1] : ''] || T('piece','bidak');
}
// Fakta tentang langkah m yang bisa dibuktikan dari posisi. Tidak menebak motif.
function quietFacts(pos, m, q, line) {
  var me = pos.turn, opp = 1 - me, piece = codeOf(q.board[m.to]), name = pieceName(piece), out = [], s;
  var view = q.clone(); view.turn = me; view.ep = -1;
  var reach = view.legalMoves().filter(function (r) { return r.from === m.to; });
  if (pos._attacked(m.from, opp) && !q._attacked(m.to, opp)) out.push(T('The ' + name + ' was under attack on ' + sqName(m.from) + '; on ' + sqName(m.to) + ' it is not.', capital(name) + ' tadinya diserang di ' + sqName(m.from) + '; di ' + sqName(m.to) + ' tidak lagi.'));
  var guard = [];
  for (s = 0; s < 64; s++) {
    var own = codeOf(q.board[s]);
    if (s === m.to || !own || own[0] !== piece[0] || own[1] === 'K') continue;
    var t = view.clone(); t.board[s] = opp << 3 | C.P;   // ganti dengan bidak lawan: bila bisa ditangkap, petak itu terjaga
    if (t.legalMoves().some(function (r) { return r.from === m.to && r.to === s; })) guard.push({ s: s, hot: q._attacked(s, opp), pawn: own[1] === 'P', text: pieceName(own) + ' ' + sqName(s) });
  }
  guard.sort(function (a, b) { return (b.hot - a.hot) || (a.pawn - b.pawn); });
  if (guard.length) out.push(T('It now protects the ' + guard[0].text + (guard[0].hot ? ', which is under attack.' : '.'), 'Sekarang ia melindungi ' + guard[0].text + (guard[0].hot ? ' yang sedang diserang.' : '.')));
  var pawns = reach.filter(function (r) { var c = codeOf(q.board[r.to]); return c && c[1] === 'P'; }).map(function (r) { return sqName(r.to); });
  if (pawns.length) out.push(T('It attacks the pawn on ' + pawns[0] + '.', 'Ia menyerang pion di ' + pawns[0] + '.'));
  var king = q.board.indexOf(opp << 3 | C.K), near = reach.filter(function (r) { return Math.abs((r.to & 7) - (king & 7)) <= 1 && Math.abs((r.to >> 3) - (king >> 3)) <= 1; }).map(function (r) { return sqName(r.to); }).filter(function (v, i, a) { return a.indexOf(v) === i; });
  if (piece[1] !== 'P' && near.length) out.push(T('It controls ' + near.join(', ') + ' next to the enemy king.', 'Ia menguasai ' + near.join(', ') + ' di dekat raja lawan.'));
  out = out.slice(0, 2);
  if (!out.length) {
    var before = pos.legalMoves().filter(function (r) { return r.from === m.from; }).length;
    if (reach.length > before) out.push(T('The ' + name + ' gets more room: ' + reach.length + ' possible moves instead of ' + before + '.', capital(name) + ' jadi lebih leluasa: ' + reach.length + ' kemungkinan langkah, sebelumnya ' + before + '.'));
  }
  if (line && line.length > 2) {
    var p = q.clone(), reply = p.parseUci(line[1]);
    if (reply) {
      var a = p.san(reply, p.legalMoves()); p.make(reply); var next = p.parseUci(line[2]);
      if (next) { var b = p.san(next, p.legalMoves()); out.push(T('In the solution line, after ' + a + ' you continue with ' + b + '.', 'Di garis solusi, setelah ' + a + ' lanjutkan dengan ' + b + '.')); }
    }
  }
  if (!out.length) out.push(T('A quiet move: no check and no capture.', 'Ini langkah tenang: tanpa skak dan tanpa menangkap.'));
  return out;
}
function capital(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
function moveFacts(pos, m, line) {
  var code = codeOf(pos.board[m.from]), q = pos.clone(); q.make(m);
  var out = [], check = q.inCheck(), replies = q.legalMoves();
  if (check && !replies.length) out.push(T('It is checkmate.', 'Ini skakmat.'));
  if (pos.inCheck()) out.push(T('It gets your king out of check.', 'Langkah ini mengeluarkan rajamu dari skak.'));
  if (pos.legalMoves().length === 1) out.push(T('It is the only legal move.', 'Ini satu-satunya langkah yang sah.'));
  if (m.promo) { var made = pieceName(codeOf(q.board[m.to])); out.push(T('The pawn promotes to a ' + made + '.', 'Pion promosi menjadi ' + made + '.')); }
  var ep = !pos.board[m.to] && code[1] === 'P' && (m.from & 7) !== (m.to & 7);
  if (pos.board[m.to] || ep) {
    var taken = ep ? pieceName('bP') : pieceName(codeOf(pos.board[m.to]));
    out.push(T('It captures the ' + taken + ' on ' + sqName(m.to) + '.', 'Langkah ini menangkap ' + taken + ' di ' + sqName(m.to) + '.'));
    if (replies.length) out.push(replies.some(function (r) { return r.to === m.to; })
      ? T('The opponent can capture back on that square.', 'Lawan bisa mengambil kembali di petak itu.')
      : T('The opponent cannot capture back right away.', 'Lawan tidak bisa langsung mengambil kembali.'));
  }
  if (code[1] === 'K' && Math.abs((m.from & 7) - (m.to & 7)) === 2) out.push(T('This is castling.', 'Ini rokade.'));
  if (check && replies.length) {
    out.push(T('It gives check.', 'Langkah ini memberi skak.'));
    if (replies.length === 1) out.push(T('The opponent has only one legal reply.', 'Lawan hanya punya satu balasan sah.'));
  }
  if (replies.length) {   // bidak bernilai (kuda ke atas) yang kini diserang bidak yang baru bergerak
    var view = q.clone(); view.turn = 1 - view.turn; view.ep = -1;
    var hit = view.legalMoves().filter(function (r) { return r.from === m.to && q.board[r.to] && 'NBRQ'.indexOf(codeOf(q.board[r.to])[1]) >= 0; })
      .map(function (r) { return r.to; }).filter(function (s, i, a) { return a.indexOf(s) === i; })
      .map(function (s) { return pieceName(codeOf(q.board[s])) + ' ' + sqName(s); });
    if (hit.length) out.push(T('From ' + sqName(m.to) + ' it now attacks: ' + hit.join(', ') + '.', 'Dari ' + sqName(m.to) + ' bidak ini sekarang menyerang: ' + hit.join(', ') + '.'));
  }
  if (!out.length) out = quietFacts(pos, m, q, line);
  return out.join(' ');
}
function coachExplanation(pos, m, line) {
  var san = pos.san(m, pos.legalMoves()), p = pieceName(codeOf(pos.board[m.from]));
  var head = T('The correct move is ' + san + ': ' + p + ' from ' + sqName(m.from) + ' to ' + sqName(m.to) + '.', 'Langkah yang benar adalah ' + san + ': ' + p + ' dari ' + sqName(m.from) + ' ke ' + sqName(m.to) + '.');
  return head + ' ' + moveFacts(pos, m, line);
}
function hintText(level) {
  var m = pz.pos.parseUci(pz.p.moves[pz.step]), name = pieceName(codeOf(pz.pos.board[m.from]));
  if (level === 1) return T('Look at your ' + name + ' on ' + sqName(m.from) + '.', 'Perhatikan ' + name + ' milikmu di ' + sqName(m.from) + '.');
  if (level === 2) return T('The move is ' + sqName(m.from) + ' → ' + sqName(m.to) + '. Follow the arrow on the board.', 'Langkahnya ' + sqName(m.from) + ' → ' + sqName(m.to) + '. Ikuti panah pada papan.');
  return coachExplanation(pz.pos, m, pz.p.moves.slice(pz.step));
}
function coachCard(message, mood, id) {
  var card = el('section', { class: 'puzzle-coach mood-' + mood, 'data-mood': mood, 'aria-label': 'Puzzle coach', role: 'status' });
  var art = el('div', { class: 'coach-bot', html: '<svg viewBox="0 0 180 220" role="img" aria-label="Friendly humanoid chess coach robot"><defs><linearGradient id="botMetal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#eafff5"/><stop offset=".45" stop-color="#8bcbb0"/><stop offset="1" stop-color="#367d63"/></linearGradient><linearGradient id="botGlass" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#123e32"/><stop offset="1" stop-color="#061b17"/></linearGradient></defs><ellipse cx="90" cy="211" rx="48" ry="7" fill="#000" opacity=".22"/><g class="bot-body"><path d="M70 91h40l8 13-4 53H66l-4-53z" fill="url(#botMetal)" stroke="#d5fff0" stroke-width="2"/><path d="M72 105h36l4 39H68z" fill="#164b3b" stroke="#4de8e0" stroke-width="2"/><rect x="78" y="116" width="24" height="18" rx="5" fill="#07170f"/><path d="M83 125h14" stroke="#7bf0a8" stroke-width="3" stroke-linecap="round"/><circle cx="90" cy="110" r="3" fill="#c6ff4d"/><g class="bot-arm-l"><path d="M67 106Q52 108 48 124l-8 29q-2 9 7 11 7 1 10-7l13-29" fill="#8bcbb0" stroke="#d5fff0" stroke-width="3" stroke-linejoin="round"/><circle cx="45" cy="159" r="8" fill="#4de8e0" stroke="#d5fff0" stroke-width="2"/></g><g class="bot-arm"><path d="M113 106q15 2 19 18l8 29q2 9-7 11-7 1-10-7l-13-29" fill="#8bcbb0" stroke="#d5fff0" stroke-width="3" stroke-linejoin="round"/><circle cx="135" cy="159" r="8" fill="#4de8e0" stroke="#d5fff0" stroke-width="2"/></g><path d="M74 157l-3 27h14l5-21 5 21h14l-3-27" fill="#8bcbb0" stroke="#d5fff0" stroke-width="3" stroke-linejoin="round"/><path d="M69 181h18v14H64q-4-8 5-14M93 181h18q9 6 5 14H98z" fill="#245b49" stroke="#d5fff0" stroke-width="2"/><path d="M83 91v-8h14v8" stroke="#d5fff0" stroke-width="5"/><g class="bot-head"><rect x="51" y="17" width="78" height="76" rx="24" fill="#8bcbb0" stroke="#eafff5" stroke-width="3"/><path d="M59 35q30-22 62 0v35q-30 25-62 0z" fill="#07170f" stroke="#4de8e0" stroke-width="2"/><g class="bot-eyes"><ellipse cx="75" cy="52" rx="7" ry="9" fill="#c6ff4d"/><ellipse cx="105" cy="52" rx="7" ry="9" fill="#c6ff4d"/><circle cx="77" cy="50" r="2" fill="#fff"/><circle cx="107" cy="50" r="2" fill="#fff"/></g><path class="bot-brows" d="M68 39q7-5 14 0M98 39q7-5 14 0" fill="none" stroke="#c6ff4d" stroke-width="3" stroke-linecap="round"/><g class="bot-mouths"><path class="mo mo-smile" d="M77 68q13 10 26 0" fill="none" stroke="#7bf0a8" stroke-width="4" stroke-linecap="round"/><ellipse class="mo mo-talk bot-mouth" cx="90" cy="71" rx="9" ry="4" fill="#7bf0a8"/><path class="mo mo-grin" d="M75 66q15 20 30 0z" fill="#c6ff4d"/><path class="mo mo-frown" d="M78 75q12-10 24 0" fill="none" stroke="#ff9a9a" stroke-width="4" stroke-linecap="round"/><path class="mo mo-flat" d="M80 72h17" fill="none" stroke="#7bf0a8" stroke-width="4" stroke-linecap="round"/></g><path d="M51 47h-9v19h9M129 47h9v19h-9" fill="#367d63" stroke="#d5fff0" stroke-width="3"/><circle cx="45" cy="57" r="5" fill="#c6ff4d"/><circle cx="135" cy="57" r="5" fill="#c6ff4d"/><path d="M90 11v6M85 11h10" stroke="#4de8e0" stroke-width="3" stroke-linecap="round"/></g></g></svg>' });
  card.appendChild(art);
  card.appendChild(el('div', { class: 'puzzle-coach-copy' }, el('b', null, T('Your chess coach', 'Coach caturmu')), el('p', { id: id }, message)));
  return card;
}
// Lima keadaan Coach: diam, berpikir, benar, salah, menjelaskan.
function coachSays(black) {
  if (pz.state === 'coach') return coachCard(pz.coachText, 'explain');
  if (pz.state === 'right') return coachCard(pz.solvedText, 'right', 'solvedText');
  if (pz.state === 'wrong') return coachCard(pz.left ? T('Not that one. Chances left: ' + pz.left + '.', 'Bukan itu. Sisa kesempatan: ' + pz.left + '.') : T('Let me show you.', 'Saya tunjukkan, ya.'), 'wrong');
  if (pz.state === 'wait') return coachCard(T('Correct. Watch the reply.', 'Benar. Perhatikan balasannya.'), 'right');
  if (pz.hints) return coachCard('💡 ' + pz.hintMsg, 'explain', 'hintText');
  if (pz.sel >= 0) return coachCard(T('Where should it go? Check what the opponent can do next.', 'Mau ke mana? Periksa dulu apa balasan lawan.'), 'think');
  return coachCard(black ? T('Find the best move for Black.', 'Cari langkah terbaik untuk Hitam.') : T('Find the best move for White.', 'Cari langkah terbaik untuk Putih.'), 'idle');
}
function renderPuzzle(main) {
  if (!pz) setPuzzle(pick());
  main.appendChild(el('div', { class: 'rating' }, el('span', { class: 'muted' }, 'Rating'), el('strong', { id: 'rating' }, String(stats().rating)), pz.delta ? el('b', { style: 'color:' + (pz.delta > 0 ? 'var(--mint)' : 'var(--coral)') }, (pz.delta > 0 ? '+' : '') + pz.delta) : null));
  if (pz.state === 'loading') { main.appendChild(el('p', { class: 'task' }, T('Loading puzzle…', 'Memuat puzzle…'))); main.appendChild(el('div', { class: 'skel', id: 'skel' })); }
  else {
    var black = C.Position.fromFen(pz.p.fen).turn === 1;
    var lost = pz.state === 'wrong' || pz.state === 'failed';
    var msg = pz.state === 'right' ? T('Correct!', 'Benar!') : pz.state === 'coach' ? T('Let’s learn the correct move.', 'Mari pelajari langkah yang benar.') : pz.state === 'failed' ? T('No chances left.', 'Kesempatan habis.') : pz.state === 'wrong' ? T('Not this one.', 'Bukan itu.') : (black ? T('Black to move. Find the move.', 'Giliran Hitam. Temukan langkahnya.') : T('White to move. Find the move.', 'Giliran Putih. Temukan langkahnya.'));
    main.appendChild(el('p', { class: 'task', id: 'task', style: 'color:' + (pz.state === 'right' ? 'var(--mint)' : lost ? 'var(--coral)' : 'var(--text)') }, msg));
    main.appendChild(el('div', { class: 'tries', id: 'tries', 'data-left': pz.left, role: 'status' }, T('Chances', 'Kesempatan'), [1, 2, 3].map(function (i) { return el('i', { class: i > pz.left ? 'off' : '' }); })));
    var cls = Object.assign({}, pz.cls), solution = null;
    if ((pz.state === 'play' && pz.hints >= 1) || pz.state === 'coach') {
      solution = pz.pos.parseUci(pz.p.moves[pz.step]);
      cls[solution.from] = (cls[solution.from] || '') + (pz.state === 'coach' ? ' coach-from' : ' hint-from');
      if (pz.hints >= 2 || pz.state === 'coach') cls[solution.to] = (cls[solution.to] || '') + (pz.state === 'coach' ? ' coach-to' : ' hint-to');
    }
    var st = { pos: pz.show || pz.pos, sel: pz.sel, flip: pz.flip, cls: cls, arrow: solution && (pz.hints >= 2 || pz.state === 'coach') ? { from: solution.from, to: solution.to } : null };
    var bd = playable(st, pz.state === 'play' ? function (m) { pz.sel = -1; answer(m); } : null, function () { pz.sel = st.sel; redraw(); });
    if (pz.shake) { bd.classList.add('shake'); pz.shake = false; }
    main.appendChild(bd);
    var byDrag = dropped; dropped = false;   // hasil seret sudah sampai: jangan diluncurkan lagi
    if (pz.anim) { var an = pz.anim, moved = codeOf((pz.show || pz.pos).board[an.to]); pz.anim = null; requestAnimationFrame(function () { if (!byDrag) slide(bd, an.from, an.to); if (moved && moved[1] === 'K' && Math.abs(an.to - an.from) === 2) { var k = an.to > an.from; slide(bd, an.from + (k ? 3 : -4), an.from + (k ? 1 : -1)); } }); }
    main.appendChild(coachSays(black));
  }
  var bulbs = el('div', { class: 'hints' }, [1, 2, 3].map(function (i) {
    var used = pz.hints >= i, b = btn(used ? 'used' : '', el('span', { html: '<svg viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-4 12.700c.700.600 1 1.300 1 2.300h6c0-1 .300-1.700 1-2.300A7 7 0 0 0 12 2zM9 19h6v1.500H9zM10 21.500h4V23h-4z"/></svg>' }), function () { if (pz.state !== 'play' || pz.hints !== i - 1) return; pz.hints = i; pz.used = Math.max(pz.used, i); pz.hintMsg = hintText(i); redraw(); }, 'bulb' + i);
    b.setAttribute('aria-label', T('Hint ', 'Petunjuk ') + i); b.disabled = pz.state !== 'play' || pz.hints < i - 1; return b;
  }));
  var next = btn(pz.nextConfirm ? 'primary next next-confirm' : 'primary next', [pz.nextConfirm ? T('Sure?', 'Yakin?') : T('Next', 'Lanjut'), pz.state === 'right' ? el('b', { id: 'nextCount' }, ' (' + secondsLeft(pz) + ')') : null, el('span', null, pz.nextConfirm ? '✓' : '→')], function () { if (pz.state === 'right') { newPuzzle(); return; } if (!pz.nextConfirm) { pz.nextConfirm = true; redraw(); return; } if (pz.state === 'play' || pz.state === 'wait') record(false); newPuzzle(); }, 'next');
  next.disabled = pz.state === 'loading' || pz.state === 'wrong' || pz.state === 'wait';
  main.appendChild(el('div', { class: 'under' }, bulbs, next));
  main.appendChild(perfCard());
}
function perfCard() {
  var L = stats().list, card = el('div', { class: 'xcard', id: 'perf' }, el('h3', null, T('Last 20 puzzles', '20 puzzle terakhir')));
  if (!L.length) { card.appendChild(el('p', { class: 'muted' }, T('No puzzles yet. Solve one to start your graph.', 'Belum ada puzzle. Selesaikan satu untuk memulai grafik.'))); return card; }
  var lo = Math.min.apply(null, L.map(function (a) { return a.r; })) - 10, hi = Math.max.apply(null, L.map(function (a) { return a.r; })) + 10;
  var pt = L.map(function (a, i) { return [34 + (L.length < 2 ? 0 : i * 280 / (L.length - 1)), 92 - (a.r - lo) / (hi - lo) * 80]; });
  var line = pt.map(function (p) { return p.join(','); }).join(' ');
  card.appendChild(el('div', { html: '<svg class="chart" viewBox="0 0 324 102" role="img" aria-label="rating"><g fill="#bfe0cf" font-size="9"><text x="0" y="15">' + (hi - 10) + '</text><text x="0" y="95">' + (lo + 10) + '</text></g><path d="M34 12H314M34 92H314" stroke="#3d7a5c" stroke-dasharray="3 4" fill="none"/><polygon points="34,96 ' + line + ' ' + pt[pt.length - 1][0] + ',96" fill="rgba(77,232,224,.16)"/><polyline points="' + line + '" fill="none" stroke="#4de8e0" stroke-width="2.5"/>' + pt.map(function (p, i) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" fill="' + (L[i].ok ? '#7bf0a8' : '#ff6b6b') + '" stroke="#07170f"/>'; }).join('') + '</svg>' }));
  var win = Math.round(100 * L.filter(function (a) { return a.ok; }).length / L.length), hint = (L.reduce(function (s, a) { return s + a.h; }, 0) / L.length).toFixed(1), streak = 0;
  for (var i = L.length - 1; i >= 0 && L[i].ok; i--) streak++;
  card.appendChild(el('div', { class: 'stats' }, [[win + '%', T('solved', 'berhasil'), 'var(--mint)'], [hint, T('hints avg.', 'rata2 hint'), 'var(--cyan)'], [streak, T('streak', 'streak'), 'var(--gold)']].map(function (a) { return el('div', null, el('strong', { style: 'color:' + a[2] }, String(a[0])), el('small', null, a[1])); })));
  return card;
}
/* ------------------------------------------------------------ belajar */
var prog = null, ls = null, hop;
function loadProg() { var p = store('path', null); prog = p && p.stat ? p : { done: 0, seen: {}, stat: {}, intro: {} }; if (!prog.intro) prog.intro = {}; return prog; }
function saveProg() { keep('path', prog); }
function statOf(i) { return prog.stat[i] || (prog.stat[i] = { stars: 0, tries: 0, miss: 0 }); }
function starTotal() { return Object.keys(prog.stat).reduce(function (a, k) { return a + prog.stat[k].stars; }, 0); }
// 3: sempurna sekali coba tanpa salah latihan · 2: paling banyak 2 percobaan dan 2 salah · 1: lulus
function starsFor(pct, tries, miss) { return pct === 100 && tries === 1 && !miss ? 3 : tries <= 2 && miss <= 2 ? 2 : 1; }
function starRow(n) { return el('div', { class: 'stars', 'aria-label': n + '/3' }, [1, 2, 3].map(function (i) { return el(i <= n ? 'span' : 's', null, '★'); })); }
function xp() { return loadProg().done * 50; }
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function bankOf(i) {
  var L = COURSE[i];
  if (L.final) { var all = []; COURSE.forEach(function (x, j) { if (!x.final) all = all.concat(bankOf(j)); }); return all; }
  var bank = [], n = L.f.length;
  L.f.forEach(function (f, k) {
    var g = L.f[(k + 1) % n], h = L.f[(k + 2) % n];
    bank.push({ key: i + 'a' + k, L: i, sec: f[0], ask: 'Which statement is true?|Pernyataan mana yang benar?', right: f[1], wrong: [f[2], g[2]] });
    bank.push({ key: i + 'b' + k, L: i, sec: f[0], ask: 'Which statement is FALSE?|Pernyataan mana yang SALAH?', right: f[2], wrong: [g[1], h[1]] });
    [1, 2].forEach(function (v) { bank.push({ key: i + 't' + v + k, L: i, sec: f[0], tf: 1, say: f[v], right: v === 1 ? 'True|Benar' : 'False|Salah', wrong: [v === 1 ? 'False|Salah' : 'True|Benar'] }); });
  });
  L.p.forEach(function (p, k) { bank.push({ key: i + 'p' + k, L: i, sec: L.s.length - 1, fen: p[0], san: p[1], why: p[2] }); });
  return bank;
}
function makeExam(i, avoid) {
  var bank = bankOf(i), fresh = shuffle(bank.filter(function (q) { return !avoid[q.key]; })), used = shuffle(bank.filter(function (q) { return avoid[q.key]; }));
  var seenText = {}, out = [];
  fresh.concat(used).forEach(function (q) { var id = q.fen ? q.fen + q.san : q.tf ? q.say : q.right; if (out.length < 5 && !seenText[id]) { seenText[id] = 1; out.push(q); } });
  return out.map(function (q) { if (!q.fen) q.opts = q.tf ? ['True|Benar', 'False|Salah'] : shuffle([q.right].concat(q.wrong)); return q; });
}
var XS = [0, 74, 108, 74, 0, -74, -108, -74];
function tileXY(i, n, w) { return [w / 2 + XS[i % 8] * Math.min(1, w / 380), (n - 1 - i) * 92 + 70]; }
function tileSVG(state, stars) {
  var c = state === 'done' ? ['#7bf0a8', '#2fae68', '#1f7f4c'] : state === 'now' ? ['#ffe978', '#e0ab1e', '#a97a0c'] : ['#3a6552', '#24463a', '#18342a'];
  var icon = state === 'done' ? '<path d="M36 34l8 8 17-15" fill="none" stroke="#052414" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' :
    state === 'now' ? '<path d="M48 17l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z" fill="#fff" stroke="#8a6200" stroke-width="2" stroke-linejoin="round"/>' :
    '<g stroke="#bfe0cf" stroke-width="4" fill="none"><path d="M41 33v-6a7 7 0 0 1 14 0v6"/></g><rect x="37" y="32" width="22" height="17" rx="4" fill="#bfe0cf"/>';
  return '<svg viewBox="0 0 96 84"><ellipse cx="48" cy="74" rx="44" ry="10" fill="rgba(0,0,0,.35)"/><path d="M4 34L48 58V74L4 50z" fill="' + c[1] + '"/><path d="M92 34L48 58V74L92 50z" fill="' + c[2] + '"/><path d="M48 10L92 34 48 58 4 34z" fill="' + c[0] + '" stroke="#eafff1" stroke-opacity=".5" stroke-width="1.5"/>' + icon + (state === 'done' ? [0, 1, 2].map(function (k) { return '<path transform="translate(' + (27 + k * 21) + ' ' + (k === 1 ? -3 : 3) + ')" d="M0-9l2.6 5.6 6 .7-4.500 4.1 1.3 6L0 4.300l-5.400 3.100 1.300-6-4.500-4.100 6-.7z" fill="' + (k < stars ? '#ffd84d' : '#24463a') + '" stroke="#07170f" stroke-width="1.500"/>'; }).join('') : '') + '</svg>';
}
function renderLearn(main) {
  loadProg();
  var n = COURSE.length, map = el('div', { class: 'map', style: 'height:' + (n * 92 + 60) + 'px' }); main.appendChild(map);
  var w = map.clientWidth || 360, cur = Math.min(prog.done, n - 1);
  if (prog.done >= n) main.insertBefore(el('div', { class: 'hero', id: 'course' }, el('h2', null, T('Course complete', 'Semua pelajaran selesai')), el('strong', null, '★ ' + starTotal() + '/' + n * 3), starRow(Math.round(starTotal() / n))), map);
  function path(a, b) { var d = ''; for (var i = a; i <= b; i++) { var q = tileXY(i, n, w); d += (i === a ? 'M' : 'L') + q[0] + ' ' + (q[1] + 8); } return d; }
  map.appendChild(el('div', { html: '<svg class="trail" width="' + w + '" height="' + (n * 92 + 60) + '"><path d="' + path(0, n - 1) + '" fill="none" stroke="#3d7a5c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 13"/>' + (cur ? '<path d="' + path(0, cur) + '" fill="none" stroke="#7bf0a8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/>' : '') + '</svg>' }));
  for (var i = 0; i < n; i++) (function (i) {
    var st = i < prog.done ? 'done' : i === prog.done ? 'now' : 'lock', p = tileXY(i, n, w);
    var b = el('button', { type: 'button', class: 'tile ' + st, id: 'node' + i, style: 'left:' + p[0] + 'px;top:' + (p[1] - 34) + 'px;z-index:' + (i === cur ? 2 : 1), html: tileSVG(st, st === 'done' ? statOf(i).stars : 0),
      'aria-label': P(COURSE[i].t) + ', ' + (st === 'done' ? T('completed', 'selesai') + ', ' + statOf(i).stars + T(' of 3 stars', ' dari 3 bintang') : st === 'now' ? T('current', 'sedang dipelajari') : T('locked', 'terkunci')) });
    b.onclick = function () { if (st === 'lock') { b.classList.remove('wig'); void b.offsetWidth; b.classList.add('wig'); return; } openLesson(i); };
    map.appendChild(b);
  })(i);
  var from = tileXY(hop !== undefined ? hop : cur, n, w), to = tileXY(cur, n, w);
  var pawn = el('div', { class: 'hero-pawn', id: 'pawn', 'aria-hidden': 'true' }, sprite('wP'));
  var side = -30; pawn.style.left = (to[0] + side) + 'px'; pawn.style.top = (to[1] - 14) + 'px'; map.appendChild(pawn);
  if (hop !== undefined && hop !== cur && pawn.animate && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
    pawn.animate([{ left: (from[0] + side) + 'px', top: (from[1] - 14) + 'px' }, { left: ((from[0] + to[0]) / 2 + side) + 'px', top: (Math.min(from[1], to[1]) - 90) + 'px', offset: .5 }, { left: (to[0] + side) + 'px', top: (to[1] - 14) + 'px' }], { duration: 700, delay: 250, easing: 'ease-in-out', fill: 'backwards' });
    hop = undefined;
  }
  var scroller = main.parentNode; requestAnimationFrame(function () { scroller.scrollTop = Math.max(0, map.offsetTop + to[1] - scroller.clientHeight / 2); });
}
var lessonBox = null;
function openLesson(i, step) {
  closeLesson(true); loadProg();
  ls = { i: i, step: step === undefined ? (prog.intro[i] || i < prog.done ? 1 : 0) : step, sec: 0, demo: 0, prac: 0, k: 0, free: false, st: null, exam: null, q: 0, score: 0, missed: {}, picked: null, msg: '', ok: false };
  lessonBox = el('div', { class: 'px px-modal' }); document.body.appendChild(lessonBox); drawLesson();
}
function closeLesson(silent) {
  if (!lessonBox) return false; clearInterval(ls.timer); lessonBox.remove(); lessonBox = null; ls = null;
  if (silent !== true) redraw();
  return true;
}
function fenBoard(fen) { return board({ cells: toArr(fen) }); }
function drawLesson() {
  if (ls.step === 4 && !ls.exam) ls.exam = makeExam(ls.i, prog.seen);
  var L = COURSE[ls.i], main = el('main'), foot = el('footer'), names = [T('Try it', 'Pengenalan'), T('Explanation', 'Penjelasan'), 'Demo', T('Practice', 'Latihan'), T('Exam', 'Ujian')];
  var head = el('header', null, el('h2', { class: 'grow' }, P(L.t)), btn('chip', '✕', function () { closeLesson(); }, 'lsClose'));
  head.lastChild.setAttribute('aria-label', T('Close', 'Tutup'));
  main.appendChild(el('div', { class: 'steps' }, names.map(function (x, k) { return el('i', { class: k <= ls.step ? 'on' : '' }); })));
  main.appendChild(el('p', { class: 'muted' }, (ls.step + 1) + '/5 · ' + names[ls.step]));
  function goStep(k) { ls.step = k; ls.st = null; ls.msg = ''; drawLesson(); }
  if (ls.step === 0) introStep(L, main, foot, goStep);
  else if (ls.step === 1) {
    var s = L.s[ls.sec];
    main.appendChild(el('h3', null, P(s[0]))); main.appendChild(el('p', null, P(s[1]))); main.appendChild(fenBoard(s[2]));
    main.appendChild(el('p', { class: 'muted' }, T('Part ', 'Bagian ') + (ls.sec + 1) + '/' + L.s.length));
    if (ls.sec) foot.appendChild(btn('', T('Back', 'Kembali'), function () { ls.sec--; drawLesson(); }));
    foot.appendChild(btn('primary grow', T('Continue', 'Lanjut'), function () { if (ls.sec < L.s.length - 1) { ls.sec++; drawLesson(); } else goStep(2); }, 'lsNext'));
  } else if (ls.step === 2) {
    var moves = L.d[1].split(' '), pos = C.Position.fromFen(L.d[0]), cls = {};
    for (var k = 0; k < ls.demo; k++) { var m = sanMove(pos, moves[k]); if (!m) break; cls = {}; cls[m.from] = cls[m.to] = 'last'; pos.make(m); }
    main.appendChild(board({ cells: cellsOf(pos), cls: cls }));
    main.appendChild(el('p', { class: 'task' }, moves.map(function (x, k) { return el('span', { style: 'margin:0 4px;color:' + (k < ls.demo ? 'var(--lime)' : 'var(--muted)') }, x); })));
    main.appendChild(btn('info wide', ls.demo >= moves.length ? T('↺ Replay', '↺ Putar ulang') : T('▶ Play the moves', '▶ Putar langkah'), function () {
      clearInterval(ls.timer); var me = ls; ls.demo = 0; drawLesson(); ls.timer = setInterval(function () { if (ls !== me || me.step !== 2 || me.demo >= moves.length) { clearInterval(me.timer); return; } me.demo++; drawLesson(); }, 700);
    }, 'lsPlay'));
    foot.appendChild(btn('', T('Back', 'Kembali'), function () { goStep(1); }));
    foot.appendChild(btn('primary grow', T('Practise', 'Latihan'), function () { clearInterval(ls.timer); goStep(3); }, 'lsNext'));
  } else if (ls.step === 3) {
    var pr = L.p[ls.prac];
    if (!ls.st) ls.st = { pos: C.Position.fromFen(pr[0]), sel: -1, cls: {} };
    var want = ls.ok ? null : sanMove(ls.st.pos, pr[1]);
    main.appendChild(el('p', { class: 'task' }, ls.st.pos.turn ? T('Black to move. Play the right move.', 'Giliran Hitam. Mainkan langkah yang tepat.') : T('White to move. Play the right move.', 'Giliran Putih. Mainkan langkah yang tepat.')));
    main.appendChild(playable(ls.st, ls.ok ? null : function (m) {
      var st = ls.st, san = st.pos.san(m, st.pos.legalMoves());
      if (st.pos.moveUci(m) === st.pos.moveUci(want)) { st.pos.make(m); st.cls = {}; st.cls[m.from] = st.cls[m.to] = 'good'; ls.ok = true; ls.msg = T('Correct! ', 'Benar! ') + P(pr[2]); }
      else { statOf(ls.i).miss++; saveProg(); st.cls = {}; st.cls[m.to] = 'bad'; ls.msg = san + T(' is not it. ', ' bukan jawabannya. ') + P(pr[2]); }
      drawLesson();
    }, drawLesson));
    main.appendChild(el('p', { class: ls.ok ? 'ok' : ls.msg ? 'err' : 'muted', id: 'pracMsg' }, ls.msg || T('Tap a piece, then its square.', 'Ketuk bidak, lalu petaknya.')));
    foot.appendChild(btn('', T('Back', 'Kembali'), function () { ls.ok = false; goStep(2); }));
    var nx = btn('primary grow', T('Take the exam', 'Mulai ujian'), function () { ls.ok = false; ls.graded = false; ls.exam = makeExam(ls.i, prog.seen); ls.q = 0; ls.score = 0; ls.missed = {}; ls.picked = null; goStep(4); }, 'lsNext');
    nx.disabled = !ls.ok; foot.appendChild(nx);
  } else examStep(L, main, foot);
  var first = !lessonBox.firstChild, top = first ? 0 : lessonBox.querySelector('main').scrollTop;
  lessonBox.textContent = ''; lessonBox.appendChild(el('div', { class: first ? 'pop enter' : 'pop', role: 'dialog', 'aria-modal': 'true' }, head, main, foot));
  main.scrollTop = top;
}
function examStep(L, main, foot) {
  if (ls.q >= ls.exam.length) return examResult(L, main, foot);
  var q = ls.exam[ls.q];
  main.appendChild(el('p', { class: 'muted' }, T('Question ', 'Soal ') + (ls.q + 1) + '/' + ls.exam.length + ' · ' + T('pass at 80%', 'lulus jika 80%')));
  function mark(ok) { if (ok) ls.score++; else ls.missed[q.L + ':' + q.sec] = 1; prog.seen[q.key] = 1; saveProg(); }
  if (q.fen) {
    if (!ls.st) ls.st = { pos: C.Position.fromFen(q.fen), sel: -1, cls: {} };
    main.appendChild(el('h3', null, ls.st.pos.turn ? T('Black to move. Find the move.', 'Giliran Hitam. Temukan langkahnya.') : T('White to move. Find the move.', 'Giliran Putih. Temukan langkahnya.')));
    main.appendChild(playable(ls.st, ls.picked !== null ? null : function (m) {
      var ok = ls.st.pos.san(m, ls.st.pos.legalMoves()).replace(/[+#]/g, '') === q.san.replace(/[+#]/g, '');
      ls.st.cls = {}; ls.st.cls[m.from] = ls.st.cls[m.to] = ok ? 'good' : 'bad'; ls.picked = ok; mark(ok); drawLesson();
    }, drawLesson));
  } else {
    main.appendChild(el('h3', null, q.tf ? T('True or false?', 'Benar atau salah?') : P(q.ask)));
    if (q.tf) main.appendChild(el('p', { class: 'xcard' }, P(q.say)));
    q.opts.forEach(function (o, k) {
      var cls = 'opt' + (ls.picked === null ? '' : o === q.right ? ' good' : ls.pick === k ? ' bad' : '');
      var b = btn(cls, P(o), function () { if (ls.picked !== null) return; ls.pick = k; ls.picked = o === q.right; mark(ls.picked); drawLesson(); }, 'opt' + k);
      main.appendChild(b);
    });
  }
  if (ls.picked !== null) main.appendChild(el('p', { class: ls.picked ? 'ok' : 'err' }, ls.picked ? T('Correct.', 'Benar.') : T('Wrong. ', 'Salah. ') + (q.fen ? P(q.why) : '')));
  var nx = btn('primary grow', T('Continue', 'Lanjut'), function () { ls.q++; ls.st = null; ls.picked = null; drawLesson(); }, 'lsNext');
  nx.disabled = ls.picked === null; foot.appendChild(nx);
}
function examResult(L, main, foot) {
  var pct = Math.round(100 * ls.score / ls.exam.length), pass = pct >= 80;
  var rec = statOf(ls.i);
  if (!ls.graded) { ls.graded = true; rec.tries++; if (pass) { ls.got = starsFor(pct, rec.tries, rec.miss); ls.why = [rec.tries, rec.miss]; rec.stars = Math.max(rec.stars, ls.got); rec.tries = 0; rec.miss = 0; if (ls.i === prog.done) { hop = prog.done; prog.done++; } } saveProg(); }
  main.appendChild(el('div', { class: 'hero' + (pass ? '' : ' fail'), id: 'result' }, el('strong', null, pct + '%'), pass ? starRow(ls.got) : null, el('h2', null, pass ? T('Passed!', 'Lulus!') : T('Not passed yet', 'Belum lulus')), el('p', null, pass ? '+50 XP · ' + T('attempts: ', 'percobaan: ') + ls.why[0] + ' · ' + T('practice mistakes: ', 'salah latihan: ') + ls.why[1] : T('You need 80%. The next try uses different questions.', 'Butuh 80%. Percobaan berikutnya memakai soal berbeda.'))));
  if (!pass) {
    main.appendChild(el('h3', null, T('Study these again', 'Pelajari lagi bagian ini')));
    Object.keys(ls.missed).forEach(function (k) { var a = k.split(':'), x = COURSE[+a[0]]; main.appendChild(btn('wide', P(x.t) + ' · ' + P(x.s[Math.min(+a[1], x.s.length - 1)][0]), function () { var back = +a[0]; if (back === ls.i) { ls.step = 1; ls.sec = +a[1]; ls.st = null; drawLesson(); } else openLesson(back); })); });
    foot.appendChild(btn('', T('Review lesson', 'Ulangi materi'), function () { ls.step = 1; ls.sec = 0; drawLesson(); }));
    foot.appendChild(btn('primary grow', T('Try again', 'Coba lagi'), function () { ls.graded = false; ls.exam = makeExam(ls.i, prog.seen); ls.q = 0; ls.score = 0; ls.missed = {}; ls.picked = null; ls.st = null; drawLesson(); }, 'lsNext'));
  } else {
    if (prog.done >= COURSE.length) main.appendChild(el('p', { class: 'gold', id: 'allDone' }, T('Every lesson is complete. You can replay any of them.', 'Semua pelajaran selesai. Kamu bisa mengulang yang mana pun.')));
    foot.appendChild(btn('primary grow', T('Back to the map', 'Kembali ke peta'), function () { closeLesson(); }, 'lsNext'));
  }
}

// Pengenalan interaktif: tiap langkah dimainkan sendiri, lalu boleh mencoba bebas.
function introStep(L, main, foot, goStep) {
  var moves = L.d[1].split(' '), note = L.intro || [], done = !ls.free && ls.k >= moves.length;
  if (!ls.st) ls.st = { pos: C.Position.fromFen(L.d[0]), sel: -1, cls: {} };
  var want = !ls.free && !done ? sanMove(ls.st.pos, moves[ls.k]) : null;
  var cls = Object.assign({}, ls.st.cls);
  if (want) { cls[want.from] = (cls[want.from] || '') + ' pulse'; cls[want.to] = (cls[want.to] || '') + ' zone'; }
  main.appendChild(el('p', { class: 'xcard' }, P(note[0] || '')));
  main.appendChild(el('p', { class: 'task', id: 'introTask' }, ls.free ? T('Free practice: move any piece.', 'Coba bebas: gerakkan bidak mana pun.') : done ? T('Well done. You played every move.', 'Bagus. Semua langkah sudah kamu mainkan.') :
    T('Move ' + (ls.k + 1) + '/' + moves.length + ': ' + sqName(want.from) + ' to ' + sqName(want.to), 'Langkah ' + (ls.k + 1) + '/' + moves.length + ': ' + sqName(want.from) + ' ke ' + sqName(want.to))));
  var view = { pos: ls.st.pos, sel: ls.st.sel, cls: cls };
  var bd = playable(view, done ? null : function (m) {
    var st = ls.st;
    if (want && st.pos.moveUci(m) !== st.pos.moveUci(want)) { sound('illegal'); ls.msg = T('Follow the glowing piece to the lit square.', 'Ikuti bidak yang berdenyut ke petak yang menyala.'); st.sel = -1; drawLesson(); return; }
    sound(soundFor(st.pos, m, true)); st.pos.make(m); st.cls = {}; st.cls[m.from] = st.cls[m.to] = 'good'; st.sel = -1;
    if (!ls.free) { ls.msg = P(note[ls.k + 1] || ''); ls.k++; }
    drawLesson();
  }, function () { ls.st.sel = view.sel; drawLesson(); });
  main.appendChild(bd);
  main.appendChild(el('p', { class: ls.msg ? 'ok' : 'muted', id: 'introMsg', role: 'status' }, ls.msg || T('Tap the piece, then the square.', 'Ketuk bidaknya, lalu petaknya.')));
  if (done || ls.free) {
    main.appendChild(btn('wide', ls.free ? T('↺ Reset the position', '↺ Ulangi posisi') : T('Try moving freely', 'Coba gerakkan bebas'), function () { ls.free = true; ls.st = null; ls.msg = ''; drawLesson(); }, 'introFree'));
  }
  foot.appendChild(btn('', T('Restart', 'Ulangi'), function () { ls.k = 0; ls.free = false; ls.st = null; ls.msg = ''; drawLesson(); }, 'introReset'));
  var nx = btn('primary grow', T('Continue', 'Lanjut'), function () { prog.intro[ls.i] = 1; saveProg(); ls.free = false; goStep(1); }, 'lsNext');
  nx.disabled = !(done || ls.free || prog.intro[ls.i] || ls.i < prog.done); foot.appendChild(nx);
}

  function mount(root, fn, v, draw) { hostRedraw = fn; view = v; var host = el('div', { class: 'px px-' + v }); root.appendChild(host); draw(host); }
  window.PxKit = { explain: function (fen, u) { var p = C.Position.fromFen(fen); return coachExplanation(p, p.parseUci(u)); }, el: el, btn: btn, board: board, sprite: sprite, toArr: toArr, sqName: sqName, T: T };
  window.Study = {
    puzzle: function (root, fn) { mount(root, fn, 'puzzles', renderPuzzle); },
    learn: function (root, fn) { mount(root, fn, 'learn', renderLearn); },
    sanMove: sanMove,
    daily: function () { var list = (window.PUZZLES || []).filter(function (p) { return p.theme === 'mate1'; }); if (!list.length) list = window.PUZZLES || []; return list.length ? list[Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) % list.length] : null; },
    open: function (p) { clearTimeout(newT); setPuzzle({ fen: p.fen, moves: p.moves, rating: p.rating }); },
    rating: function () { return stats().rating; },
    xp: xp,
    stars: function () { loadProg(); return starTotal(); },
    percent: function () { return Math.round(100 * loadProg().done / COURSE.length); },
    current: function () { return pz; },
    lesson: function () { return ls; },
    back: function () { return closeLesson(); },
    leave: function () { closeLesson(true); clearTimeout(newT); if (pz && pz.state !== 'play') pz = null; }
  };
})();
