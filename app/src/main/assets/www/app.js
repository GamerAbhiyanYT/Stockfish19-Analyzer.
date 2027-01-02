/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 *
 * Antarmuka aplikasi: papan, analisis multi-line, main lawan mesin, pengaturan mesin,
 * manajemen jaringan NNUE, dan konsol UCI. Logika catur di chess.js, protokol UCI di engine.js.
 */
(function () {
  'use strict';

  var C = window.Chess, U = window.UciEngine;
  var A = window.Android || null;      // jembatan Java (null saat dibuka di browser biasa)
  // Mode jendela float: UI yang sama, tata letak lebih ringkas (class "float" di <html>, lihat style.css).
  var FLOAT = /[?&]float=1/.test(window.location.search) || !!(A && typeof A.isFloat === 'function' && A.isFloat());
  if (FLOAT) document.documentElement.classList.add('float');

  /* ---------------------------------------------------------------- util */
  function $(s, r) { return (r || document).querySelector(s); }
  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function raf(fn) { return window.requestAnimationFrame ? window.requestAnimationFrame(fn) : setTimeout(fn, 16); }

  var store = {
    get: function (k, d) {
      try {
        var v = A ? A.getPref(k) : window.localStorage.getItem(k);
        if (v === null || v === undefined || v === '') return d;
        return JSON.parse(v);
      } catch (e) { return d; }
    },
    set: function (k, v) {
      try { var s = JSON.stringify(v); if (A) A.setPref(k, s); else window.localStorage.setItem(k, s); } catch (e) { /* abaikan */ }
    }
  };
  // Bahasa antarmuka (default English). Disimpan di kunci tersendiri "lang" agar jendela float dan Java ikut membaca yang sama.
  I18N.setLang(store.get('lang', 'en'));

  var toastTimer = null;
  var autoplayTimer = null, autoplay = false;
  var soundPool = Object.create(null);
  function motionAllowed() {
    if (S.animate === false) return false;
    try { return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return true; }
  }
  function motionScale() { return ({ fast: 0.65, normal: 1, slow: 1.6 })[S.animSpeed] || 1; }
  /* ===================== SUARA (WebAudio: bisa diperkeras > 100%, tanpa jeda dekode) ===================== */
  var actx = null, abuf = Object.create(null), aloading = false, amaster = null;
  function audioCtx() {
    if (actx) return actx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      actx = new AC({ latencyHint: 'interactive' });
      var comp = actx.createDynamicsCompressor();          // limiter lunak: gain besar tanpa pecah/clipping
      comp.threshold.value = -9; comp.knee.value = 5; comp.ratio.value = 14; comp.attack.value = 0.001; comp.release.value = 0.09;
      amaster = actx.createGain(); amaster.connect(comp); comp.connect(actx.destination);
    } catch (e) { actx = null; }
    return actx;
  }
  // Volume 0-100% -> penguat 0-4x (100% = +12 dB di atas file; limiter menjaga puncaknya).
  function soundGain() { return clamp(Number(S.soundVolume == null ? 62 : S.soundVolume), 0, 100) / 100 * 4; }
  function warmSounds() {
    var c = audioCtx();
    if (!c || !window.SOUND_B64) return;
    try { if (c.state === 'suspended' && c.resume) c.resume(); } catch (e) { /* abaikan */ }
    if (aloading) return;
    aloading = true;
    Object.keys(window.SOUND_B64).forEach(function (name) {
      if (abuf[name]) return;
      try {
        var bin = atob(window.SOUND_B64[name]), u8 = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        var ok = function (b) { abuf[name] = b; };
        var p = c.decodeAudioData(u8.buffer, ok, function () { /* pakai cadangan */ });
        if (p && p.catch) p.catch(function () {});
      } catch (e) { /* abaikan */ }
    });
  }
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) { document.addEventListener(ev, warmSounds, { passive: true }); });
  function playSound(name) {
    if (window.__sfxLog) window.__sfxLog.push(name);          // hanya dipakai tes otomatis
    if (S.soundEnabled === false) return;
    var c = actx, b = abuf[name];
    if (c && b) {
      try {
        if (c.state === 'suspended' && c.resume) c.resume();
        var src = c.createBufferSource(); src.buffer = b; src.connect(amaster);
        amaster.gain.value = soundGain();
        src.start(0);
        return;
      } catch (e) { /* jatuh ke cadangan */ }
    }
    try {                                                    // cadangan: elemen audio (maks. 100%)
      var a = soundPool[name];
      if (!a) { a = new Audio('sounds/default/' + name + '.mp3'); a.preload = 'auto'; soundPool[name] = a; }
      a.volume = clamp(Number(S.soundVolume == null ? 62 : S.soundVolume) / 100, 0, 1);
      a.currentTime = 0;
      var p = a.play(); if (p && p.catch) p.catch(function () {});
    } catch (e) { /* abaikan */ }
    warmSounds();
  }

  /* ===================== ANIMASI GERAK BIDAK =====================
   * Prinsip "mulus seperti mentega" di WebView:
   *  - HANYA transform & opacity (jalan di thread compositor, tetap 60fps walau thread utama sibuk).
   *    Tidak ada filter/drop-shadow/blur yang dianimasikan (itu memaksa repaint tiap frame).
   *  - Bidak asli yang digeser (teknik FLIP): tidak ada klon/overlay, tidak ada bidak yang disembunyikan lalu muncul.
   *  - Easing easeOutQuint: cepat di awal, mendarat lembut; durasi sesuai jarak.
   *  - Pekerjaan berat (daftar langkah, panah, mesin) ditunda sampai animasi selesai (lihat afterChange). */
  var shownBoard = null;          // papan yang terakhir digambar (untuk membandingkan langkah)
  var moveHint = null;            // diisi playMove: {from,to,isFromDrag,tilt,promo}
  var animBusyUntil = 0;          // sampai kapan animasi papan masih berjalan (ms, performance.now)
  var lastAnimMs = 0;
  var EASE_MOVE = 'cubic-bezier(.22,1,.36,1)';
  function nowMs() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function boardAnimating() { return nowMs() < animBusyUntil; }
  function whenBoardIdle(fn) {
    var wait = animBusyUntil - nowMs();
    if (wait <= 0) fn(); else setTimeout(function () { whenBoardIdle(fn); }, wait + 8);
  }
  function animateCaptureShatter(rect, node, k) {
    var layer = document.createElement('div'); layer.className = 'capture-shatter';
    layer.style.left = rect.left + 'px'; layer.style.top = rect.top + 'px';
    layer.style.width = rect.width + 'px'; layer.style.height = rect.height + 'px';
    var clips = ['polygon(0 0,52% 0,42% 48%,0 42%)', 'polygon(52% 0,100% 0,100% 48%,42% 48%)', 'polygon(0 42%,42% 48%,50% 100%,0 100%)',
      'polygon(42% 48%,100% 48%,100% 100%,50% 100%)', 'polygon(52% 0,72% 20%,42% 48%,42% 0)', 'polygon(42% 48%,72% 20%,100% 48%,100% 72%)'];
    var vectors = [[-19, -22], [20, -19], [-22, 17], [22, 20], [2, -28], [28, 2]];
    for (var i = 0; i < clips.length; i++) {
      var shard = document.createElement('div'); shard.className = 'capture-shard';
      shard.style.clipPath = clips[i];
      var p = node.cloneNode(true); p.style.width = '100%'; p.style.height = '100%'; p.style.position = 'relative'; p.style.zIndex = '';
      shard.appendChild(p); layer.appendChild(shard);
      var v = vectors[i];
      if (shard.animate) shard.animate([
        { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', opacity: 1 },
        { transform: 'translate3d(' + v[0] + 'px,' + v[1] + 'px,0) rotate(' + (i % 2 ? 34 : -31) + 'deg) scale(.7)', opacity: 0 }
      ], { duration: Math.round(460 * k), delay: Math.round(i * 14 * k), easing: 'cubic-bezier(.16,.72,.24,1)', fill: 'forwards' });
    }
    document.body.appendChild(layer);
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, Math.round(620 * k) + 60);
  }
  function sqDistance(a, b) { return Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3))); }
  // Bandingkan papan yang terakhir tampil dengan papan baru -> satu langkah (<=4 petak berubah).
  function planAnim(prev, next) {
    var diff = [], vanished = [], appeared = [], usedV = {}, usedA = {}, moves = [], i;
    for (i = 0; i < 64; i++) if (prev[i] !== next[i]) { diff.push(i); if (prev[i]) vanished.push(i); if (next[i]) appeared.push(i); }
    if (!diff.length || diff.length > 4) return null;
    function nearest(a, match) {
      var best = -1, dist = 99;
      vanished.forEach(function (v) { if (!usedV[v] && match(v)) { var d = sqDistance(v, a); if (d < dist) { dist = d; best = v; } } });
      return best;
    }
    appeared.forEach(function (a) {
      var v = nearest(a, function (x) { return prev[x] === next[a]; });
      if (v >= 0) { usedV[v] = usedA[a] = true; moves.push({ from: v, to: a, code: next[a] }); }
    });
    appeared.forEach(function (a) {
      if (usedA[a]) return;
      var v = nearest(a, function (x) { return C.typeOf(prev[x]) === C.P && C.colorOf(prev[x]) === C.colorOf(next[a]); });
      if (v >= 0) { usedV[v] = usedA[a] = true; moves.push({ from: v, to: a, code: next[a], promo: true }); }
    });
    return { moves: moves, out: vanished.filter(function (v) { return !usedV[v]; }), inn: appeared.filter(function (a) { return !usedA[a]; }) };
  }
  function runAnimations(plan, origins, nodes, hint) {
    var k = motionScale(), maxDur = 0, promoTo = -1;
    plan.moves.forEach(function (m) {
      var dst = nodes[m.to], o = origins[m.from];
      if (!dst || !o || !dst.animate) return;
      if (m.promo) promoTo = m.to;
      var dropped = !!(hint && hint.isFromDrag && hint.to === m.to);
      var dur;
      if (dropped) {                                       // bidak yang diseret: sudah di bawah jari, cukup "mendarat"
        dur = Math.round(170 * k);
        dst.style.willChange = 'transform';
        var d = dst.animate([{ transform: 'translate3d(0,0,0) rotate(' + ((hint.tilt || 0) * 0.6) + 'deg) scale(1.14)' }, { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)' }],
          { duration: dur, easing: EASE_MOVE });
        d.onfinish = d.oncancel = function () { dst.style.willChange = ''; };
        maxDur = Math.max(maxDur, dur);
        return;
      }
      var r = dst.getBoundingClientRect();
      var dx = (o.left + o.width / 2) - (r.left + r.width / 2), dy = (o.top + o.height / 2) - (r.top + r.height / 2);
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      var dist = Math.max(1, sqDistance(m.from, m.to));
      dur = Math.round((190 + 26 * Math.min(dist, 7)) * k);
      dst.style.willChange = 'transform'; dst.style.zIndex = '25';
      var a = dst.animate([
        { transform: 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(1.08)' },
        { transform: 'translate3d(0,0,0) scale(1)' }
      ], { duration: dur, easing: EASE_MOVE });
      var done = function () { dst.style.willChange = ''; dst.style.zIndex = ''; };
      a.onfinish = a.oncancel = done;
      maxDur = Math.max(maxDur, dur);
    });
    plan.out.forEach(function (q) {                        // bidak dimakan: pecah tepat saat penyerang tiba
      var node = nodes['out' + q];
      if (!node) return;
      var rect = node.getBoundingClientRect(), delay = Math.round(maxDur * 0.42);
      setTimeout(function () {
        if (!node.parentNode) return;
        node.parentNode.removeChild(node);
        if (rect.width) animateCaptureShatter(rect, node, k);
      }, delay);
      maxDur = Math.max(maxDur, delay + Math.round(520 * k));
    });
    plan.inn.forEach(function (q) {                        // bidak muncul kembali (batal langkah)
      var n = nodes[q];
      if (n && n.animate) n.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: Math.round(Math.max(maxDur * 0.8, 220)), easing: 'ease-out' });
    });
    if (promoTo >= 0) setTimeout(function () {
      var sqE = sqEls[promoTo], fx = h('span', 'promotion-stars');
      ['✦', '✧', '✦', '✧', '✦'].forEach(function (mark, n) { var star = h('i', 'promotion-star', mark); star.style.setProperty('--star-index', n); fx.appendChild(star); });
      sqE.appendChild(fx);
      setTimeout(function () { if (fx.parentNode) fx.parentNode.removeChild(fx); }, 950);
    }, Math.max(240, maxDur - 80));
    lastAnimMs = maxDur;
    animBusyUntil = nowMs() + maxDur + 30;
  }
  function toast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }

  /* ----------------------------------------------------------- pengaturan */
  var cores = 4;
  try { cores = A ? Number(A.cores()) || 4 : (navigator.hardwareConcurrency || 4); } catch (e) { /* default */ }

  var DEF = {
    multipv: 4, threads: Math.min(4, Math.max(1, cores)), hash: 256, soundEnabled: true, soundVolume: 62, animate: true, animSpeed: 'normal',
    limitMode: 'depth', limitDepth: 18, limitTime: 3600, reviewDepth: 18,
    play: { on: false, clock: 0, color: 'w', limitStrength: true, elo: 1500, skill: 10, mode: 'time', time: 1000, depth: 10 },
    opts: {}, flip: false, userPov: true, arrows: true, arrowMode: 'continuation', coords: true, pieces: 'images', moveClassification: true, liveAnalysis: true, hideBrilliant: false, hideGreat: false, hideTricky: false, hideBook: false
  };
  var S = (function () {
    var saved = store.get('settings', {}) || {}, s = JSON.parse(JSON.stringify(DEF)), k;
    for (k in saved) if (k !== 'play' && k !== 'opts') s[k] = saved[k];
    if (saved.play) for (k in saved.play) s.play[k] = saved.play[k];
    if (saved.opts) s.opts = saved.opts;
    // Migrasi sekali agar pengguna lama juga menerima default engine terbaru.
    if (!(Number(saved.engineDefaultsVersion) >= 1)) {
      s.multipv = 4; s.threads = Math.min(4, Math.max(1, cores)); s.hash = 256;
      s.limitMode = 'depth'; s.limitDepth = 18; s.reviewDepth = 18;
      s.engineDefaultsVersion = 1;
    }
    s.threads = clamp(Number(s.threads) || 1, 1, cores);
    s.reviewDepth = clamp(Number(s.reviewDepth) || 18, 8, 30);
    s.multipv = clamp(Number(s.multipv) || 1, 1, 20);
    return s;
  })();
  function saveSettings() { store.set('settings', S); }

  /* ------------------------------------------------------------ permainan */
  var game;
  try {
    var saved = store.get('game', null);
    game = new C.Game(saved && saved.fen ? saved.fen : undefined);
    if (saved && saved.moves) {
      for (var gi = 0; gi < saved.moves.length; gi++) {
        var gm = game.pos.parseUci(saved.moves[gi]);
        if (!gm) break;
        game.play(gm);
      }
      if (typeof saved.index === 'number') game.goto(saved.index);
    }
  } catch (e) { game = new C.Game(); }

  function saveGame() { store.set('game', { fen: game.startFen, moves: game.uciMoves(game.moves.length), index: game.index }); }

  /* ------------------------------------------------------------ status UI */
  var eng = null, engineReady = false, analyzing = S.liveAnalysis !== false, paused = false;
  var nets = [], netInfo = null;

  var GLYPH = { 1: '♟', 2: '♞', 3: '♝', 4: '♜', 5: '♛', 6: '♚' };
  var LETTER = { 1: 'P', 2: 'N', 3: 'B', 4: 'R', 5: 'Q', 6: 'K' };

  function setChip(kind, text) {
    var c = $('#engStatus');
    c.className = 'chip ' + kind; c.textContent = text;
  }

  function refreshChip() {
    if (!eng) return;
    var s = eng.state, cur = eng.cur;
    if (s === 'dead') setChip('bad', tr('Engine stopped'));
    else if (s === 'booting' || s === 'off') setChip('warn', tr('Loading engine…'));
    else if (s === 'searching' || s === 'stopping') setChip('busy', cur && cur.type === 'play' ? tr('Engine thinking…') : tr('Analyzing…'));
    else setChip('ok', tr('Engine ready'));
  }

  /* --------------------------------------------------------------- papan */
  var boardEl = $('#board'), wrapEl = $('#boardWrap'), arrowsEl = $('#arrows'), ghostEl = $('#ghost');
  var sqEls = [], selected = -1, selMoves = [], drag = null, promoPending = null;

  (function buildBoard() {
    for (var i = 0; i < 64; i++) {
      var d = h('div', 'sq');
      d.dataset.sq = String(i);
      var f = i & 7, r = i >> 3;
      d.classList.add((f + r) % 2 === 0 ? 'd' : 'l');   // a1 gelap
      sqEls[i] = d;
    }
  })();

  function layoutBoard() {
    while (boardEl.firstChild) boardEl.removeChild(boardEl.firstChild);
    for (var row = 0; row < 8; row++) for (var col = 0; col < 8; col++) {
      var sq = S.flip ? row * 8 + (7 - col) : (7 - row) * 8 + col;
      var d = sqEls[sq];
      var cf = d.querySelector('.cf'), cr = d.querySelector('.cr');
      if (cf) d.removeChild(cf);
      if (cr) d.removeChild(cr);
      if (S.coords) {
        if (row === 7) d.appendChild(h('span', 'cf', 'abcdefgh'[sq & 7]));
        if (col === 0) d.appendChild(h('span', 'cr', String((sq >> 3) + 1)));
      }
      boardEl.appendChild(d);
    }
    boardEl.className = S.coords ? 'coords' : '';
  }

  function pieceNode(p) {
    var t = C.typeOf(p), w = C.colorOf(p) === 0;
    var names = {}; names[C.P] = 'p'; names[C.N] = 'n'; names[C.B] = 'b'; names[C.R] = 'r'; names[C.Q] = 'q'; names[C.K] = 'k';
    var n = h('i', 'pc ' + (w ? 'w' : 'b') + ' piece-' + (w ? 'w' : 'b') + names[t]);
    if (window.ChessAssets && window.ChessAssets.pieces) {
      n.style.backgroundImage = 'url(' + window.ChessAssets.pieces + ')';
      n.style.backgroundSize = '600% 200%';
      var col = [C.P,C.N,C.B,C.R,C.Q,C.K].indexOf(t);
      n.style.backgroundPosition = (col * 20) + '% ' + (w ? '0%' : '100%');
      n.textContent = '';
    } else n.textContent = S.pieces === 'letters' ? LETTER[t] : GLYPH[t] + '︎';
    return n;
  }

  var FEEDBACK_POS = { brilliant:[0,0], great:[1,0], best:[2,0], excellent:[3,0], good:[4,0], mistake:[5,0], inaccuracy:[0,1], miss:[1,1], forced:[2,1], book:[3,1], blunder:[4,1], tricky:[5,1] };
  function feedbackNode(kind) {
    var xy = FEEDBACK_POS[kind]; if (!xy || !window.ChessAssets || !window.ChessAssets.feedback) return null;
    var n = h('span', 'feedback-icon fb-' + kind);
    n.style.backgroundImage = 'url(' + window.ChessAssets.feedback + ')';
    n.style.backgroundSize = '600% 200%';
    n.style.backgroundPosition = (xy[0] * 20) + '% ' + (xy[1] * 100) + '%';
    return n;
  }

  function kingSquare(pos, color) {
    for (var i = 0; i < 64; i++) if (pos.board[i] === (C.K | (color << 3))) return i;
    return -1;
  }

  function renderBoard() {
    try { renderCoachCard(); } catch (e) { /* kartu opsional */ }
    var pos = game.pos, last = game.index > 0 ? game.moves[game.index - 1] : null;
    var chk = pos.inCheck() ? kingSquare(pos, pos.turn) : -1;
    var dests = {};
    for (var i = 0; i < selMoves.length; i++) dests[selMoves[i].to] = selMoves[i].flags & C.F_CAP ? 2 : 1;
    var isMate=!!game.status()&&pos.inCheck();
    boardEl.classList.toggle('mate',isMate);
    var nextBoard=Array.prototype.slice.call(pos.board,0,64), plan=null, origins={}, nodes={}, hint=moveHint; moveHint=null;
    if(shownBoard && motionAllowed()) {
      try {
        plan=planAnim(shownBoard,nextBoard);
        if(plan) plan.moves.forEach(function(m){
          var oldNode=sqEls[m.from].querySelector('.pc:not(.pc-out)');
          origins[m.from]=(oldNode||sqEls[m.from]).getBoundingClientRect();
        });
      } catch(e) { plan=null; }
    }
    for (var sq = 0; sq < 64; sq++) {
      var el = sqEls[sq], p = pos.board[sq];
      var cls = 'sq ' + (((sq & 7) + (sq >> 3)) % 2 === 0 ? 'd' : 'l');
      if (last && (last.from === sq || last.to === sq)) {
        cls += ' last';
        var lg = S.moveClassification ? gradeFor(game.index - 1) : null;
        if (lg && !gradeHidden(lg)) cls += ' g-' + lg.cls;
      }
      if (sq === selected) cls += ' sel';
      if (sq === chk) cls += isMate ? ' chk mate-king' : ' chk';
      if (dests[sq] === 1) cls += ' dest'; else if (dests[sq] === 2) cls += ' destcap';
      if (drag && drag.moved && drag.sq === sq) cls += ' hide';
      el.className = cls;
      var old = el.querySelector('.pc:not(.pc-out)');
      var oldBadge = el.querySelector('.board-feedback');
      if (oldBadge) el.removeChild(oldBadge);
      if (old && el._code === (p || 0) && p) { nodes[sq]=old; continue; }
      if (old) {
        if (plan && plan.out.indexOf(sq)>=0) {
          old.classList.add('pc-out');
          old.style.cssText += ';position:absolute;left:6%;top:6%;width:88%;height:88%;z-index:2';
          nodes['out'+sq]=old;
        } else el.removeChild(old);
      }
      el._code=p||0;
      if(p){var nn=pieceNode(p);el.appendChild(nn);nodes[sq]=nn;}
    }
    if (game.index > 0 && S.moveClassification) {
      var grade = gradeFor(game.index - 1);
      if (grade && !gradeHidden(grade)) {
        var badge = feedbackNode(grade.cls);
        if (badge) { badge.classList.add('board-feedback');
          var to = game.moves[game.index - 1].to, file = to & 7, rank = to >> 3;
          if (file === (S.flip ? 0 : 7)) badge.classList.add('edge-r');
          if (rank === (S.flip ? 0 : 7)) badge.classList.add('edge-t');
          sqEls[game.moves[game.index - 1].to].appendChild(badge); }
      }
    }
    if(plan) { try { runAnimations(plan,origins,nodes,hint); } catch(e) { /* animasi tidak boleh merusak papan */ } }
    shownBoard=nextBoard;
  }

  // Penilaian untuk ply ke-i (0-based): hasil penilaian cepat lebih diutamakan daripada review penuh.
  function gradeFor(i) {
    var key = game.startFen + '|' + game.uciMoves(i + 1).join(' '), q = moveGrades[i];
    if (q && q.key === key) return q;
    if (review && review.rows && review.rows[i] && review.moves[i] === game.uciMoves(i + 1)[i]) return review.rows[i];
    return null;
  }
  function gradeHidden(g) {
    return (g.cls === 'brilliant' && S.hideBrilliant) || (g.cls === 'great' && S.hideGreat) || (g.cls === 'tricky' && S.hideTricky) || (g.cls === 'book' && S.hideBook);
  }

  function sqFromPoint(x, y) {
    var r = boardEl.getBoundingClientRect();
    var c = Math.floor((x - r.left) / r.width * 8), rr = Math.floor((y - r.top) / r.height * 8);
    if (c < 0 || c > 7 || rr < 0 || rr > 7) return -1;
    return S.flip ? rr * 8 + (7 - c) : (7 - rr) * 8 + c;
  }

  function humanTurn() {
    if (game.status()) return false;
    if (S.play.on && game.index === game.moves.length) {
      var engineColor = S.play.color === 'w' ? 1 : 0;
      if (game.pos.turn === engineColor) return false;
    }
    return true;
  }

  function select(sq) {
    selected = sq;
    selMoves = game.pos.legalMoves().filter(function (m) { return m.from === sq; });
    renderBoard();
  }
  function clearSel() { selected = -1; selMoves = []; renderBoard(); }

  function tryMove(from, to, isFromDrag, dragTilt) {
    var cands = selMoves.filter(function (m) { return m.from === from && m.to === to; });
    if (!cands.length) { clearSel(); return; }
    if (cands.length > 1 && cands[0].promo) { askPromotion(cands, isFromDrag, dragTilt); return; }
    playMove(cands[0], null, isFromDrag, dragTilt);
  }

  function askPromotion(cands, isFromDrag, dragTilt) {
    promoPending = cands;
    var box = $('#promoBtns'); box.textContent = '';
    var color = game.pos.turn;
    [C.Q, C.R, C.B, C.N].forEach(function (t) {
      var m = cands.filter(function (x) { return x.promo === t; })[0];
      if (!m) return;
      var b = h('button');
      b.appendChild(pieceNode(t | (color << 3)));
      b.onclick = function () { $('#promo').hidden = true; promoPending = null; playMove(m, null, isFromDrag, dragTilt); };
      box.appendChild(b);
    });
    $('#promo').hidden = false;
  }
  $('#promo').addEventListener('click', function (e) {
    if (e.target === this) { this.hidden = true; promoPending = null; clearSel(); }
  });

  // ---- Efek suara langkah. Prioritas (seperti Chess.com): skakmat/seri > skak > promosi > rokade > tangkap > langkah biasa.
  // Dipanggil dengan posisi SESUDAH langkah m (game.pos / game.status() saat itu). Mengembalikan daftar nama sfx.
  function moveSfxFor(m, moverColor) {
    var chk = game.pos.inCheck();
    if (game.status()) return chk ? ['move-check', 'game-end'] : ['game-end'];
    if (chk) return ['move-check'];
    if (m.promo) return ['promote'];
    if (m.flags & (C.F_OO | C.F_OOO)) return ['castle'];
    if (m.flags & (C.F_CAP | C.F_EP)) return ['capture'];
    // Langkah biasa: saat bermain lawan mesin, langkah mesin berbunyi "move-opponent".
    if (S.play.on && moverColor !== (S.play.color === 'w' ? 0 : 1)) return ['move-opponent'];
    return ['move-self'];
  }
  function playSfxList(list) {
    playSound(list[0]);
    if (list[1]) setTimeout(function () { playSound(list[1]); }, 230);
  }

  // ---- Premove (langkah pra-set saat giliran mesin), tawaran seri, dan jam bermain ----
  var premove = null, premoveSel = -1, agreedDraw = false, timeLoss = null;
  function userColorValue() { return S.play.color === 'w' ? 0 : 1; }
  function premoveTurn() {
    return S.play.on && !game.status() && game.index === game.moves.length && game.pos.turn !== userColorValue() && $('#promo').hidden;
  }
  function premoveTap(sq) {
    var p = game.pos.board[sq], mine = p && C.colorOf(p) === userColorValue();
    if (premoveSel >= 0 && sq === premoveSel) { premoveSel = -1; premove = null; selected = -1; selMoves = []; renderBoard(); return; }
    if (premoveSel >= 0 && !mine) {
      premove = { from: premoveSel, to: sq }; premoveSel = -1; selected = -1; selMoves = []; renderBoard();
      toast(tr('Premove set'), 900); return;
    }
    if (mine) { premoveSel = sq; selected = sq; selMoves = []; renderBoard(); return; }
    premove = null; premoveSel = -1; selected = -1; selMoves = []; renderBoard();
  }
  function runPremove() {
    var pm = premove; premove = null; premoveSel = -1;
    if (!pm || !humanTurn() || game.status()) return false;
    var c = game.pos.legalMoves().filter(function (m) { return m.from === pm.from && m.to === pm.to; });
    if (!c.length) { playSound('illegal'); return false; }
    var m = c.filter(function (x) { return x.promo === C.Q; })[0] || c[0];
    playMove(m, 'premove'); return true;
  }
  function soundStart() { playSound('game-start'); }

  var clock = { w: 0, b: 0, last: 0, warned: false, timer: 0 };
  function clockOn() { return S.play.on && Number(S.play.clock) > 0; }
  function resetClock() {
    var ms = (Number(S.play.clock) || 0) * 60000;
    clock.w = clock.b = ms; clock.last = Date.now(); clock.warned = false; timeLoss = null;
    renderClocks();
  }
  function fmtClock(ms) {
    var t = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(t / 60), sec = t % 60;
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }
  function renderClocks() {
    var el = $('#clocks'); if (!el) return;
    if (!clockOn()) { el.hidden = true; return; }
    el.hidden = false;
    var me = userColorValue() === 0 ? 'w' : 'b', op = me === 'w' ? 'b' : 'w';
    var run = !game.status() && !timeLoss && game.moves.length >= 1 && game.index === game.moves.length, turn = game.pos.turn === 0 ? 'w' : 'b';
    el.innerHTML = '';
    [[op, tr('Opponent')], [me, tr('You')]].forEach(function (p) {
      var c = h('span', 'clk' + (run && turn === p[0] ? ' run' : '') + (p[0] === me && clock[p[0]] <= 10000 ? ' low' : ''), p[1] + ' ' + fmtClock(clock[p[0]]));
      el.appendChild(c);
    });
  }
  function clockTick() {
    var now = Date.now(), dt = now - clock.last; clock.last = now;
    if (!clockOn()) { renderClocks(); return; }
    if (paused || dt > 5000 || game.status() || timeLoss || game.moves.length < 1 || game.index !== game.moves.length) { renderClocks(); return; }
    var side = game.pos.turn === 0 ? 'w' : 'b', me = userColorValue() === 0 ? 'w' : 'b';
    clock[side] = Math.max(0, clock[side] - dt);
    if (side === me && clock[me] <= 10000 && clock[me] > 0 && !clock.warned) { clock.warned = true; playSound('tenseconds'); }
    if (side !== me) clock.warned = clock.warned && clock[me] <= 10000;
    if (clock[side] <= 0) {
      timeLoss = side === 'w' ? '0-1' : '1-0'; saveCurrent(); document.body.classList.remove('botgame'); S.play.on = false; saveSettings();
      playSound('game-end'); toast(tr('Time is up!'), 2200); renderEngineSettings(); scheduleEngine();
    }
    renderClocks(); renderStatus();
  }
  clock.timer = setInterval(clockTick, 250);
  function offerDraw() {
    if (!S.play.on || game.status() || agreedDraw || !game.moves.length) return;
    playSound('drawoffer');
    var rec = cacheRec(game.index), eColor = userColorValue() === 0 ? 1 : 0;
    var engCp = rec && Number.isFinite(rec.white) ? rec.white * (eColor === 0 ? 1 : -1) : null;
    setTimeout(function () {
      if (engCp !== null && engCp <= 30 && game.moves.length >= 20) {
        agreedDraw = true; saveCurrent(); document.body.classList.remove('botgame'); S.play.on = false; saveSettings(); playSound('game-end');
        toast(tr('Draw agreed'), 2000); renderEngineSettings(); scheduleEngine(); renderStatus();
      } else toast(tr('The engine declined the draw'), 2000);
    }, 700);
  }
  function playMove(m, soundKind, isFromDrag, dragTilt) {
    var mover = game.pos.turn;
    moveHint = { from: m.from, to: m.to, isFromDrag: !!isFromDrag, tilt: Number(dragTilt) || 0, promo: !!m.promo };
    game.play(m);
    if (clockOn() && S.play.inc && !game.status()) clock[mover === 0 ? 'w' : 'b'] += Number(S.play.inc) * 1000;
    var sl = moveSfxFor(m, mover);
    if (soundKind === 'premove' && sl[0] === 'move-self') sl = ['premove'];
    playSfxList(sl);
    afterChange();
  }

  wrapEl.addEventListener('pointerdown', function (e) {
    if (!$('#promo').hidden) return;
    var sq = sqFromPoint(e.clientX, e.clientY);
    if (sq < 0) return;
    if (premoveTurn()) { premoveTap(sq); return; }
    if (selected >= 0 && selMoves.some(function (m) { return m.to === sq; })) { tryMove(selected, sq); return; }
    var p = game.pos.board[sq];
    if (selected >= 0 && sq !== selected && humanTurn() && !(p && C.colorOf(p) === game.pos.turn)) playSound('illegal');
    if (p && C.colorOf(p) === game.pos.turn && humanTurn()) {
      select(sq);
      drag = { sq: sq, x: e.clientX, y: e.clientY, lastX:e.clientX, lastY:e.clientY, lastTime:Date.now(), angle:0, moved: false };
      try { wrapEl.setPointerCapture(e.pointerId); } catch (x) { /* abaikan */ }
    } else clearSel();
  });
  wrapEl.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
      drag.moved = true;
      ghostEl.textContent = '';
      ghostEl.appendChild(pieceNode(game.pos.board[drag.sq]));
      ghostEl.classList.add('drag-active');
      ghostEl.style.display = 'block';
      renderBoard();
    }
    if (drag.moved) {
      var now=Date.now(),dt=Math.max(1,now-drag.lastTime),vx=(e.clientX-drag.lastX)/dt,vy=(e.clientY-drag.lastY)/dt;
      drag.angle=clamp(vx*1.35+vy*.16,-9,9);
      var ghostPiece=ghostEl.querySelector('.pc');
      if(ghostPiece)ghostPiece.style.transform='scale(1.27) rotate('+drag.angle+'deg)';
      ghostEl.style.left = e.clientX + 'px'; ghostEl.style.top = e.clientY + 'px';
      drag.lastX=e.clientX;drag.lastY=e.clientY;drag.lastTime=now;
    }
  });
  function endDrag(e, cancel) {
    if (!drag) return;
    var d = drag; drag = null;
    ghostEl.style.display = 'none'; ghostEl.classList.remove('drag-active');
    if (d.moved) {
      var sq = cancel ? -1 : sqFromPoint(e.clientX, e.clientY);
      if (sq >= 0 && sq !== d.sq && selMoves.some(function (m) { return m.to === sq; })) tryMove(d.sq, sq, true, d.angle);
      else { if (sq >= 0 && sq !== d.sq) playSound('illegal'); clearSel(); }
    } else renderBoard();
  }
  wrapEl.addEventListener('pointerup', function (e) { endDrag(e, false); });
  wrapEl.addEventListener('pointercancel', function (e) { endDrag(e, true); });

  /* -------------------------------------------------------------- panah */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var ARROW_COLORS = ['#3fb27f', '#4a90d9', '#e0a030'], ARROW_THREAT = '#e0584f';

  function center(sq, flip) {
    var f = sq & 7, r = sq >> 3;
    return { x: (flip ? 7 - f : f) + 0.5, y: (flip ? r : 7 - r) + 0.5 };
  }

  function svgEl(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  // Panah simetris: batang dari pusat petak asal, kepala segitiga sama kaki dengan ujung
  // tepat di pusat petak tujuan. Satu <g> berisi batang + kepala sehingga opasitas tidak menumpuk.
  function drawArrow(pts, color, svg) {
    var n = pts.length, t = pts[n - 1], q = pts[n - 2];
    var dx = t.x - q.x, dy = t.y - q.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    var HL = 0.5, HW = 0.25, SW = 0.2;
    var bx = t.x - ux * HL, by = t.y - uy * HL;
    var d = 'M ' + pts[0].x + ' ' + pts[0].y;
    for (var i = 1; i < n - 1; i++) d += ' L ' + pts[i].x + ' ' + pts[i].y;
    d += ' L ' + bx + ' ' + by;
    var g = svgEl('g', { opacity: '0.85' });
    g.appendChild(svgEl('path', { d: d, fill: 'none', stroke: color, 'stroke-width': SW, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    g.appendChild(svgEl('polygon', { fill: color, points: t.x + ',' + t.y + ' ' + (bx - uy * HW) + ',' + (by + ux * HW) + ' ' + (bx + uy * HW) + ',' + (by - ux * HW) }));
    svg.appendChild(g);
  }
  // Dipakai papan Game Review dan Puzzle. Papan 8x8 satuan (viewBox 0 0 8 8).
  function moveArrow(svg, from, to, flip, color) {
    var a = center(from, flip), b = center(to, flip), dx = b.x - a.x, dy = b.y - a.y;
    var pts;
    if (Math.abs(dx) * Math.abs(dy) === 2)   // kuda: bentuk L, sumbu panjang dahulu
      pts = Math.abs(dy) > Math.abs(dx) ? [a, { x: a.x, y: b.y }, b] : [a, { x: b.x, y: a.y }, b];
    else pts = [a, b];
    drawArrow(pts, color || ARROW_COLORS[0], svg);
  }

  function renderArrows() {
    while (arrowsEl.firstChild) arrowsEl.removeChild(arrowsEl.firstChild);
    if (!S.arrows || game.status() || botPlaying()) return;
    var u = null, color = ARROW_COLORS[0];
    if (povOn() && game.pos.turn !== userTurnValue()) color = ARROW_THREAT;   // giliran lawan: perkiraan balasan lawan (merah)
    if (S.arrowMode === 'alternative') {
      // Top Alternatif: langkah terbaik di posisi SEBELUM langkah yang sedang ditampilkan.
      var g = game.index > 0 ? gradeFor(game.index - 1) : null;
      var prevRec = game.index > 0 ? evalCache[keyAt(game.index - 1)] : null;
      u = (g && g.best) || (prevRec && prevRec.best); color = ARROW_COLORS[2];
    } else {
      // Top Lanjutan: langkah terbaik engine untuk posisi sekarang (bukan langkah yang dimainkan).
      // Gunakan PV terbaik yang sudah tersedia meskipun pencarian baru saja selesai.
      // Job yang selesai tidak membuat suggestion arrow menjadi hilang.
      var ln = an.lines[1], cached = cacheRec(game.index);
      // Keep the current PV when available; otherwise reuse the same position's cache.
      u = (ln && ln.pv && ln.pv[0]) || (cached && cached.pv && cached.pv[0]) || (cached && cached.best);
    }
    if (!u || u.length < 4) return;
    // Ignore stale/illegal continuation moves instead of drawing misleading arrows.
    if (S.arrowMode !== 'alternative' && !game.pos.parseUci(u)) return;
    var from = C.sqFrom(u.substr(0, 2)), to = C.sqFrom(u.substr(2, 2));
    if (from < 0 || to < 0) return;
    moveArrow(arrowsEl, from, to, S.flip, color);
  }

  /* ------------------------------------------------------------- status */
  function renderStatus() {
    var st = game.status(), el = $('#status');
    el.className = '';
    if (agreedDraw && !st) { el.textContent = tr('Draw agreed') + ' — 1/2-1/2'; el.className = 'over'; }
    else if (timeLoss && !st) { el.textContent = tr('Time is up!') + ' — ' + timeLoss; el.className = 'over'; }
    else if (st) { el.textContent = st.reason + ' — ' + st.result; el.className = 'over'; }
    else if (eng && eng.cur && eng.cur.type === 'play' && eng.state === 'searching') el.textContent = tr('Engine thinking…');
    else {
      var t = game.pos.turn ? tr('Black to move') : tr('White to move');
      if (povOn()) t += game.pos.turn === userTurnValue() ? tr(' (you)') : tr(' (opponent)');
      if (game.pos.inCheck()) { t += tr(' — check!'); el.className = 'check'; }
      el.textContent = t;
    }
    var bd = $('#bDraw'); if (bd) bd.hidden = !(S.play.on && !st);
    $('#bStart').disabled = $('#bPrev').disabled = game.index === 0;
    $('#bNext').disabled = $('#bEnd').disabled = game.index === game.moves.length;
  }

  function renderMoves() {
    var box = $('#movelist'); box.textContent = '';
    if (!game.moves.length) { box.appendChild(h('div', 'empty', tr('No moves yet.'))); }
    var white = game.start.turn === 0, num = game.start.full, i = 0, n = game.moves.length;
    while (i < n) {
      box.appendChild(h('div', 'num', num + '.'));
      if (!white) { box.appendChild(h('div', 'mv', '…')); box.appendChild(plyCell(i)); i++; }
      else {
        box.appendChild(plyCell(i)); i++;
        if (i < n) { box.appendChild(plyCell(i)); i++; } else box.appendChild(h('div'));
      }
      num++; white = true;
    }
    $('#fenShow').textContent = game.pos.fen();
    var cur = box.querySelector('.cur');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function plyCell(i) {
    var d = h('div', 'mv' + (game.index === i + 1 ? ' cur' : ''));
    d.appendChild(h('span', 'san', game.moves[i].san));
    var g = S.moveClassification ? gradeFor(i) : null;
    if (g && !gradeHidden(g)) { var bd = feedbackNode(g.cls); if (bd) d.appendChild(bd); }
    d.onclick = function () { game.goto(i + 1); afterChange(); };
    return d;
  }

  /* ------------------------------------------------------------ analisis */
  var an = freshAn();
  function freshAn() { return { job: null, key: '', lines: {}, depth: 0, seldepth: 0, nps: 0, nodes: 0, hashfull: 0, time: 0, done: false }; }

  // Analisis per langkah: evaluasi posisi sebelum dan sesudah setiap ply.
  var review = { active: false, done: false, index: 0, scores: [], secondScores: [], best: [], rows: [], moves: [], fen: '', depth: 14, lines: [] };
  var moveGrades = Object.create(null);

  /* Klasifikasi langkah memakai CACHE evaluasi per posisi (kunci = 4 kolom pertama FEN).
   * - Live Analysis selalu mendapat prioritas; hasilnya otomatis disalin ke cache bila sudah cukup dalam.
   * - Pencarian klasifikasi ("cls") hanya mengisi posisi yang belum punya evaluasi, dan hanya berjalan
   *   bila Live Analysis posisi aktif sudah "matang" (depth >= LIVE_READY) serta memberi jeda CLS.SLICE.
   * - Evaluasi "sebelum" suatu langkah = evaluasi "sesudah" langkah sebelumnya (posisi yang sama),
   *   sehingga tidak ada dua pencarian berbeda yang saling bertabrakan noise-nya. */
  // Higher verification depths reduce shallow-search mislabels; no silent depth reduction.
  var CLS = { DEPTH: 14, MIN: 10, LIVE_READY: 10, DEEP: 18, DEEP_OK: 18, TIME_NEW: 5000, TIME_OLD: 4000, TIME_DEEP: 12000, SLICE: 1000 };
  var evalCache = Object.create(null), clsAttempts = Object.create(null), termChecked = Object.create(null);
  var lastClsEnd = 0, clsTimer = 0;
  // Persist only completed Stockfish results; cap storage to keep Android preferences bounded.
  var CACHE_STORE_KEY = 'sf19.analysis-cache.v3', CACHE_LIMIT = 320;
  (function loadPersistentCache() {
    var savedCache = store.get(CACHE_STORE_KEY, {}) || {};
    Object.keys(savedCache).forEach(function (key) {
      var r = savedCache[key];
      if (r && r.done && Number(r.depth) >= CLS.MIN && r.best && Number.isFinite(r.white) && Array.isArray(r.pv)) {
        if (!Array.isArray(r.alternatives)) {
          r.alternatives = [{ move:r.best, white:r.white, pv:(r.pv || []).slice(0,12), depth:r.depth }];
          if (r.secondMove && Number.isFinite(r.second)) r.alternatives.push({ move:r.secondMove, white:r.second, pv:[], depth:r.depth });
        }
        evalCache[key] = r;
      }
    });
  })();
  function persistEvalCache() {
    var keys = Object.keys(evalCache), saved = Object.create(null), kept = 0;
    keys.sort(function (a, b) { return (evalCache[b].depth || 0) - (evalCache[a].depth || 0); });
    for (var i = 0; i < keys.length && kept < CACHE_LIMIT; i++) {
      var r = evalCache[keys[i]];
      if (!r || !r.done || !Number.isFinite(r.white) || !r.best) continue;
      saved[keys[i]] = { depth:r.depth, best:r.best, pv:(r.pv || []).slice(0,12), white:r.white, wdl:r.wdl || null,
        second:r.second, secondMove:r.secondMove, playedCandidate:r.playedCandidate || null, alternatives:(r.alternatives || []).slice(0,4).map(function (a) {
          return { move:a.move, white:a.white, wdl:a.wdl || null, pv:(a.pv || []).slice(0,12), depth:a.depth || r.depth };
        }), done:true, deep:!!r.deep };
      kept++;
    }
    store.set(CACHE_STORE_KEY, saved);
  }
  var reviewPlayers = { white:'White', black:'Black' };   // nama bawaan = kunci terjemahan; ditampilkan lewat tr()
  function reviewScore(sc, turn) {
    if (!sc) return null;
    // UCI score selalu dikonversi ke sudut pandang Putih agar posisi sebelum/sesudah
    // dapat dibandingkan tanpa membalik tanda secara keliru.
    var sign = turn === 0 ? 1 : -1;
    return sc.type === 'mate' ? (sc.value > 0 ? 30000 : -30000) * sign : sc.value * sign;
  }
  // Batas waktu per posisi agar HP lambat (~150k n/s) tidak macet di depth 14-16. Pencarian berhenti pada
  // depth target ATAU batas waktu; depth yang benar-benar tercapai dicatat. Langkah kunci diverifikasi lebih dalam
  // di latar belakang oleh antrean klasifikasi setelah review selesai.
  var REVIEW_MIN_OK = 12;
  function reviewTimeFor(d) { return d <= 12 ? 1500 : d <= 14 ? 2500 : d <= 16 ? 3500 : d <= 18 ? 4500 : d <= 20 ? 6500 : 9000; }
  // Dua varian teratas cukup untuk Best/Great/Brilliant dan jauh lebih cepat daripada empat (diukur: setengah waktunya).
  var REVIEW_LINES = 2;
  function reviewJob(index, candidate) {
    var pos = game.positionAt(index);
    return { type: 'review', reviewIndex: index, startFen: game.startFen, candidateUci: candidate || null, found: null,
      moves: game.uciMoves(index), pos: pos,
      go: 'depth ' + review.depth + ' movetime ' + reviewTimeFor(review.depth) + (candidate ? ' searchmoves ' + candidate : ''),   // searchmoves HARUS terakhir
      options: { MultiPV: candidate ? 1 : REVIEW_LINES, UCI_ShowWDL: 'true', UCI_LimitStrength: 'false', 'Skill Level': 20 }, cancelled: false };
  }
  // Populate review data from cache only when its completed depth meets the requested depth.
  function nextReviewIndex(from) {
    for (var ri = from; ri <= review.moves.length; ri++) {
      var cached = cacheRec(ri), legalCount = game.positionAt(ri).legalMoves().length;
      var cachedLines = cached && Array.isArray(cached.alternatives) ? cached.alternatives : [];
      if (!cached || !cached.done || cached.depth < Math.min(review.depth, REVIEW_MIN_OK) || cachedLines.length < Math.min(REVIEW_LINES, legalCount)) return ri;
      review.scores[ri] = cached.white; review.secondScores[ri] = cached.second;
      review.best[ri] = cached.best; review.pv = review.pv || []; review.pv[ri] = (cached.pv || []).slice();
      review.lines[ri] = cachedLines.slice(0,4);
      if (cached.secondMove) { review.secondMoves = review.secondMoves || []; review.secondMoves[ri] = cached.secondMove; }
    }
    return review.moves.length + 1;
  }
  var OPENING_BOOK_LINES = [
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6',
    'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8',
    'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6',
    'e2e4 e7e6 d2d4 d7d5 b1c3 f8b4',
    'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5',
    'g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7 d2d3 e8g8',
    'c2c4 e7e5 b1c3 g8f6 g2g3 d7d5'
  ].map(function (s) { return s.split(' '); });
  // A move is Book only while the complete game prefix follows legal database edges.
  // Reaching a known/transposed position after leaving theory never re-enables Book.
  function isBookMove(index, uci) {
    if (index < 0 || index >= 40 || game.startFen !== C.START_FEN) return false;
    var prefix = game.uciMoves(index), BK = window.OPENING_BOOK_MOVES;
    if (!BK) return OPENING_BOOK_LINES.some(function (line) {
      var seq = prefix.concat([uci]);
      return seq.length <= line.length && seq.every(function (m, i) { return line[i] === m; });
    });
    var pos;
    try { pos = C.Position.fromFen(game.startFen); } catch (e) { return false; }
    for (var i = 0; i <= prefix.length; i++) {
      var move = i < prefix.length ? prefix[i] : uci;
      var allowed = BK[pos.fen().split(' ').slice(0, 4).join(' ')];
      if (!allowed || allowed.indexOf(move) < 0) return false;
      var parsed = pos.parseUci(move);
      if (!parsed) return false;
      pos.make(parsed);
    }
    return true;
  }
  // Classification V3: satu kurva EP, dengan WDL native Stockfish bila tersedia.
  function expectedPoints(cp) { return window.ClassificationV3.expectedPoints(cp); }
  function wpOf(cp) { return expectedPoints(cp) * 100; }
  var MAT_VAL = {}; MAT_VAL[C.P] = 1; MAT_VAL[C.N] = 3; MAT_VAL[C.B] = 3; MAT_VAL[C.R] = 5; MAT_VAL[C.Q] = 9;
  function matDiff(pos, color) {
    var s = 0;
    for (var i = 0; i < 64; i++) { var p = pos.board[i]; if (!p) continue; s += (MAT_VAL[C.typeOf(p)] || 0) * (C.colorOf(p) === color ? 1 : -1); }
    return s;
  }
  // Pengorbanan yang benar-benar disebabkan oleh LANGKAH kandidat:
  // periksa hanya langkah kandidat dan balasan langsung lawan. Jangan menghitung
  // pengorbanan pada langkah kita yang lebih jauh di PV sebagai pengorbanan kandidat.
  // Pertukaran biasa (kehilangan lalu merebut kembali) tidak dihitung.
  function isSacrifice(before, pv) {
    if (!pv || !pv.length || !window.ClassificationV4) return false;
    var audit = window.ClassificationV4.auditPv(before, pv[0], pv);
    return !!(audit.valid && audit.sacrifice);
  }
  // Materi terbesar yang bisa direbut pihak yang jalan lewat pertukaran di petak sq.
  function exchange(pos, sq) {
    var victim = MAT_VAL[C.typeOf(pos.board[sq])] || 0, best = 0;
    pos.legalMoves().forEach(function (m) {
      if (m.to !== sq) return;
      var p = pos.clone(); p.make(m);
      best = Math.max(best, victim - exchange(p, sq));
    });
    return best;
  }
  // Sesudah langkah ini ada perwira kita yang tetap ditawarkan (bisa direbut untung >= 2) dan nilainya
  // tidak tertutup oleh bidak yang baru kita makan. Pengorbanan yang dibiarkan berlanjut ikut dihitung.
  function leftEnPrise(before, uci) {
    var p = before.clone(), m = p.parseUci(uci);
    if (!m) return false;
    var us = before.turn, got = before.board[m.to] ? MAT_VAL[C.typeOf(before.board[m.to])] || 0 : 0;
    p.make(m);
    return p.board.some(function (x, sq) {
      return !!x && C.colorOf(x) === us && C.typeOf(x) !== C.P && C.typeOf(x) !== C.K && exchange(p, sq) - got >= 2;
    });
  }
  // Bidak yang dijalankan sedang terancam: menyelamatkannya adalah langkah wajar, bukan Great.
  function escapes(before, uci) {
    var m = before.parseUci(uci);
    if (!m || C.typeOf(before.board[m.from]) === C.K) return false;
    var e = before.clone(); e.turn = 1 - before.turn; e.ep = -1;
    return exchange(e, m.from) >= 2;
  }
  // Sudah ada perwira kita yang bisa direbut dengan untung >= 2 SEBELUM langkah ini? (pengorbanan lama)
  // Bila ya, PV mesin yang berisi hilangnya perwira itu bukan hasil langkah ini -> bukan Brilliant.
  function alreadyHanging(before, movedFrom) {   // bidak yang dijalankan tidak dihitung
    var us = before.turn, e = before.clone();
    e.turn = 1 - us; e.ep = -1;
    return e.board.some(function (x, sq) {
      return sq !== movedFrom && !!x && C.colorOf(x) === us && C.typeOf(x) !== C.P && C.typeOf(x) !== C.K && exchange(e, sq) >= 2;
    });
  }
  // Tricky: ancaman baru (skakmat 1 langkah atau garpu) dari buah yang tidak bisa direbut.
  function makesThreat(before, uci) {
    var p = before.clone(), m = p.parseUci(uci);
    if (!m) return false;
    var us = before.turn, fwd = (m.to >> 3) - (m.from >> 3);
    if (p.board[m.to]) return false; // capture langsung bukan Tricky; jangan menolak langkah non-pion yang bergerak ke belakang
    p.make(m);
    if (p.inCheck()) {
      // skak sekaligus menyerang perwira lain
      if (exchange(p, m.to) > 0) return false;
    } else if (exchange(p, m.to) > 0) return false;
    var check = p.inCheck(), mine = MAT_VAL[C.typeOf(p.board[m.to])] || 100;
    var q = p.clone(); q.turn = us; q.ep = -1;
    var seen = {}, targets = check ? 1 : 0, mate = false;
    q.legalMoves().forEach(function (n) {
      var t = q.board[n.to];
      if (n.from === m.to && t && !seen[n.to] && C.typeOf(t) !== C.K) {
        seen[n.to] = true;
        if ((MAT_VAL[C.typeOf(t)] || 0) > mine || (C.typeOf(t) !== C.P && exchange(q, n.to) > 0)) targets++;
      }
      if (!check && !mate) { var r = q.clone(); r.make(n); if (r.inCheck() && !r.legalMoves().length) mate = true; }
    });
    // Multi-ply poisoned-piece / intermediate-threat detection. The PV must show
    // a forcing continuation after the opponent's best reply, not just a visual threat.
    return mate || targets >= 2;
  }
  // "Sulit dihadapi" menurut mesin: lawan hanya punya SATU balasan bagus, dan balasan itu bukan
  // sekadar merebut kembali bidak yang baru jalan. null = data MultiPV belum cukup.
  function onlyGoodReply(before, uci, rec) {
    var lines = rec && rec.alternatives;
    if (!lines || lines.length < 2) return null;
    var p = before.clone(), m = p.parseUci(uci);
    if (!m) return null;
    p.make(m);
    if (p.legalMoves().length < 3) return false;
    var sg = p.turn === 0 ? 1 : -1, reply = p.parseUci(lines[0].move);
    if (!reply || (reply.to === m.to && p.board[reply.to])) return false;
    return expectedPoints(lines[0].white * sg) - expectedPoints(lines[1].white * sg) >= 0.12;
  }
  function givesCheck(before, uci) {
    var p = before.clone(), m = p.parseUci(uci);
    if (!m) return false;
    p.make(m);
    return p.inCheck();
  }
  function zone(w) { return w < 35 ? 0 : w > 65 ? 2 : 1; }
  // Langkah ini merebut kembali bidak yang baru saja memakan (rekaptur sederhana)?
  function isRecapture(index) {
    if (index < 1) return false;
    var prev = game.moves[index - 1], cur = game.moves[index];
    return !!(prev && cur && prev.to === cur.to && /x/.test(prev.san));
  }
  // Urutan: Forced, Book, Brilliant, Great, Best, Miss, Tricky, lalu tabel peluang menang.
  // isBest   : langkah yang dimainkan = langkah terbaik mesin (atau setara).
  // solid    : evaluasi cukup dalam/diverifikasi. Brilliant & Great HANYA diberikan bila solid;
  //            bila belum, hasilnya sementara "Best" dengan penanda pending (diverifikasi lebih dalam).
  // Hasil: [label, simbol, kelas, pending]
  // Selisih materi (kita - lawan) pada akhir PV, maksimal `plies` setengah langkah.
  function pvSwing(before, pv, plies) {
    var p = before.clone(), us = before.turn, start = matDiff(p, us), end = start;
    for (var i = 0; i < Math.min((pv || []).length, plies); i++) {
      var m = p.parseUci(pv[i]); if (!m) break;
      p.make(m); end = matDiff(p, us);
    }
    return end - start;
  }
  // Kumpulkan fakta satu langkah, lalu serahkan ke ClassificationV5 (satu fungsi per label).
  function gradeMove(before, uci, isBest, bestPv, moverBefore, moverAfter, moverSecond, index, solid, epMetrics) {
    var em = epMetrics || {}, num = Number.isFinite;
    var epB = num(em.before) ? em.before : expectedPoints(moverBefore);
    var epA = num(em.after) ? em.after : expectedPoints(moverAfter);
    var hasSecond = moverSecond !== null && moverSecond !== undefined;
    var prev = index > 0 ? moveGrades[index - 1] : null;
    var pv = bestPv || [], topPv = em.topPv || [];
    function after() { var p = before.clone(), m = p.parseUci(uci); if (m) p.make(m); return p; }
    return window.ClassificationV5.classify({
      isBest: isBest, solid: solid, loss: isBest ? 0 : Math.max(0, epB - epA), epBefore: epB, epAfter: epA,
      epSecond: num(em.second) ? em.second : hasSecond ? expectedPoints(moverSecond) : null,
      cpBefore: moverBefore, cpAfter: moverAfter, cpSecond: hasSecond ? moverSecond : null,
      gapCp: hasSecond ? Math.max(0, moverBefore - moverSecond) : null,
      bestGapCp: num(em.bestGapCp) ? em.bestGapCp : 0, draw: em.draw || 0, allowsMate: !!em.allowsMate,
      prevLoss: prev && prev.evidence ? prev.evidence.epLoss : 0,
      legalCount: before.legalMoves().length, inCheck: before.inCheck(), recapture: isRecapture(index),
      inBook: function () { return isBookMove(index, uci) && Math.abs(moverAfter) <= BOOK_MAX_CP && prevIsBookOrNone(index); },
      sacrifice: function () {
        if (leftEnPrise(before, uci)) return true;
        var a = window.ClassificationV4.auditPv(before, uci, pv);
        return !alreadyHanging(before) && !!(a.valid && a.sacrifice);
      },
      escapes: function () { return escapes(before, uci); },
      retreat: function () {
        var m = before.parseUci(uci), pc = m && before.board[m.from]; if (!pc || C.typeOf(pc) === C.P || before.board[m.to]) return false;
        return before.turn === 0 ? (m.to >> 3) < (m.from >> 3) : (m.to >> 3) > (m.from >> 3);
      },
      givesCheck: function () { return givesCheck(before, uci); },
      givesMate: function () { var p = after(); return p.inCheck() && !p.legalMoves().length; },
      trap: function () { return em.onlyReply != null ? em.onlyReply : makesThreat(before, uci); },
      hanging: function () {
        var p = after(), best = 0;
        for (var sq = 0; sq < 64; sq++) if (p.board[sq] && C.colorOf(p.board[sq]) === before.turn) best = Math.max(best, exchange(p, sq));
        return best;
      },
      materialCollapse: function () {
        var played = pvSwing(before, pv[0] === uci ? pv : [uci].concat(pv), 4);
        return played <= -2 && pvSwing(before, topPv, 4) - played >= 2;
      },
      bestWinsMaterial: function () { return pvSwing(before, topPv, 4) > 0; },
      bestForcing: function () {
        var m = topPv[0] && before.parseUci(topPv[0]);
        return !!m && (!!before.board[m.to] || givesCheck(before, topPv[0]));
      }
    });
  }
  var BOOK_MAX_CP = 130;
  function prevIsBookOrNone(index) {
    if (index < 1) return true;
    var pg = gradeFor(index - 1);
    return !pg || pg.cls === 'book';
  }
  // SUMBER TUNGGAL: baris laporan Review diambil dari klasifikasi cache (moveGrades) yang sama dengan badge di
  // papan, daftar Langkah, dan Live Analysis. Review hanya menambah evaluasi ke cache; tidak punya rumus sendiri.
  function reviewRowFor(index) {
    regradePly(index, game.uciMoves(game.moves.length));
    var g = moveGrades[index];
    if (!g) return { index: index, uci: review.moves[index], loss: null, lossWp: null, label: tr('Unrated'), symbol: '—', cls: 'unknown', best: review.best[index] };
    return { index: index, uci: g.uci, loss: g.loss, lossWp: g.lossWp, label: g.label, symbol: g.symbol, cls: g.cls, best: g.best, pending: g.pending };
  }
  function rebuildReviewRows() {
    if (!review.done) return;
    review.rows = [];
    for (var i = 0; i < review.moves.length; i++) review.rows.push(reviewRowFor(i));
  }
  /* ------------------------------------------- cache evaluasi + antrean klasifikasi */
  function keyOfFen(fen) { return fen.split(' ').slice(0, 4).join(' '); }
  function fenAt(n) { return n <= 0 ? game.startFen : game.moves[n - 1].fen; }
  function keyAt(n) { return keyOfFen(fenAt(n)); }
  function moveKeyAt(i, all) { return game.startFen + '|' + all.slice(0, i + 1).join(' '); }
  function cpWhite(score, turn) { return reviewScore(score, turn); }
  function isDeepRec(r) { return !!r && (r.deep || r.terminal || r.depth >= CLS.DEEP_OK); }
  function recOk(r) { return !!r && (r.terminal || r.depth >= CLS.MIN || r.done); }

  // Posisi berakhir (skakmat/stalemate) tidak perlu mesin.
  function ensureTerminal(n) {
    var key = keyAt(n);
    if (evalCache[key] || termChecked[key]) return;
    termChecked[key] = true;
    var p;
    try { p = C.Position.fromFen(fenAt(n)); } catch (e) { return; }
    if (p.legalMoves().length) return;
    evalCache[key] = { depth: 99, terminal: true, best: null, pv: [], second: null, secondMove: null,
      white: p.inCheck() ? (p.turn === 0 ? -30000 : 30000) : 0 };
  }
  function cacheRec(n) { ensureTerminal(n); return evalCache[keyAt(n)] || null; }

  function cacheMerge(key, rec) {
    var old = evalCache[key];
    if (!old) { evalCache[key] = rec; if (rec.done) persistEvalCache(); return true; }
    if (old.terminal) return false;
    var oldCount = Array.isArray(old.alternatives) ? old.alternatives.length : (old.secondMove ? 2 : 1);
    var newCount = Array.isArray(rec.alternatives) ? rec.alternatives.length : (rec.secondMove ? 2 : 1);
    var oldWdlCount = (old.wdl ? 1 : 0) + (old.alternatives || []).filter(function (x) { return !!x.wdl; }).length;
    var newWdlCount = (rec.wdl ? 1 : 0) + (rec.alternatives || []).filter(function (x) { return !!x.wdl; }).length;
    var wdlChanged = JSON.stringify([old.wdl || null, (old.alternatives || []).map(function (x) { return x.wdl || null; })]) !==
      JSON.stringify([rec.wdl || null, (rec.alternatives || []).map(function (x) { return x.wdl || null; })]);
    var deeper = rec.depth > old.depth || (rec.depth === old.depth && (newCount > oldCount || newWdlCount > oldWdlCount || wdlChanged));
    if (!rec.playedCandidate && old.playedCandidate) rec.playedCandidate = old.playedCandidate;
    rec.done = !!(rec.done || old.done); rec.deep = !!(rec.deep || old.deep);
    if (deeper || (rec.deep && !old.deep)) { evalCache[key] = rec; if (rec.done) persistEvalCache(); return true; }
    old.done = rec.done; old.deep = rec.deep;
    if (rec.done) persistEvalCache();
    return false;
  }

  // Salin empat kandidat Live Analysis ke cache hanya bila berasal dari depth yang sebanding.
  function liveToCache(job) {
    var l1 = an.lines[1], legalCount = job.pos.legalMoves().length;
    if (!l1 || !l1.pv.length || l1.depth < CLS.MIN) return false;
    var expected = Math.min(S.moveClassification ? 4 : 2, legalCount), alternatives = [];
    for (var li = 1; li <= 4; li++) {
      var line = an.lines[li];
      if (line && line.pv && line.pv.length && Math.abs(line.depth - l1.depth) <= 1)
        alternatives.push({ move:line.pv[0], white:reviewScore(line.score, job.pos.turn), wdl:line.wdl || null, pv:line.pv.slice(0,12), depth:line.depth });
    }
    if (alternatives.length < expected) return false;
    var second = alternatives[1] || null;
    var rec = { depth:l1.depth, best:l1.pv[0], pv:l1.pv.slice(0,12), white:reviewScore(l1.score, job.pos.turn), wdl:l1.wdl || null,
      second:second ? second.white : null, secondMove:second ? second.move : null, alternatives:alternatives,
      done:false, deep:false };
    var changed = cacheMerge(job.key, rec);
    if (changed) regradeKey(job.key);
    return changed;
  }

  // Menilai ply ke-i dari dua rekaman cache. Hasil: [label, simbol, kelas, pending] + info.
  function gradeFromRecs(i, a, b) {
    var uci = game.moves[i].uci, before = C.Position.fromFen(fenAt(i));
    var sg = before.turn === 0 ? 1 : -1, mB = a.white * sg, mA = b.white * sg;
    var alternatives = Array.isArray(a.alternatives) ? a.alternatives : [{ move:a.best, white:a.white, pv:a.pv || [] }];
    var candidate = null, bestOtherLine = null, mS = null, bestOther = -Infinity, rank = null;
    alternatives.forEach(function (line, lineIndex) {
      if (!line || !Number.isFinite(line.white)) return;
      if (line.move === uci) { if (!candidate) { candidate = line; rank = lineIndex + 1; } }
      else if (line.white * sg > bestOther) { bestOther = line.white * sg; bestOtherLine = line; }
    });
    if (!candidate && a.playedCandidate && a.playedCandidate.move === uci) candidate = a.playedCandidate;
    if (candidate) mA = candidate.white * sg;
    if (bestOther > -Infinity) mS = bestOther;
    var isBest = uci === a.best;
    if (isBest) mA = mB;
    if (!isBest && candidate && expectedPoints(mA) >= expectedPoints(mB)) isBest = true;   // Best = peringkat #1 (atau skor identik), tanpa toleransi
    var candidatePv = candidate && candidate.pv && candidate.pv.length ? candidate.pv : (isBest ? a.pv : null);
    var solid = isDeepRec(a) && (isDeepRec(b) || isBest);
    // WDL dan skor CP disatukan pada perspektif pemain yang melangkah. Bila WDL tidak
    // tersedia, V3 memakai sigmoid ChessLens-style yang konsisten untuk before/after.
    var metrics = window.ClassificationV3.measure(a, candidate || b, sg);
    metrics.second = bestOtherLine ? window.ClassificationV3.expectedPointsFor(bestOtherLine, sg, !!(a.wdl && bestOtherLine.wdl)) : null;
    if (isBest) metrics.after = metrics.before;
    metrics.onlyReply = onlyGoodReply(before, uci, b);
    metrics.allowsMate = b.white * sg <= -29000;
    metrics.topPv = a.pv || [];
    metrics.draw = a.wdl ? a.wdl[1] : 0;
    metrics.bestGapCp = bestOther > -Infinity && !isBest ? Math.max(0, mB - mS) : 0;
    var res = gradeMove(before, uci, isBest, candidatePv, mB, mA, mS, i, solid, metrics);
    // Kesalahan berat dari evaluasi yang belum diverifikasi dalam sering keliru (taktik jauh / mat yang baru
    // terlihat di depth tinggi, atau depth kedua posisi tidak sama). Tampilkan sementara paling berat
    // "Inaccuracy" (pending) sampai kedua posisi diverifikasi; setelah itu label penuh dipakai.
    if (!solid && (res[2] === 'mistake' || res[2] === 'blunder' || res[2] === 'miss')) res = ['Inaccuracy', '?!', 'inaccuracy', true];
    return { res: res, solid: solid, lossCp: isBest ? 0 : Math.max(0, mB - mA), lossWp: isBest ? 0 : Math.max(0, metrics.before - metrics.after) * 100,
      evidence: { epBefore:metrics.before, epAfter:metrics.after, epLoss:Math.max(0, metrics.before - metrics.after), candidateRank:rank,
        candidateGapCp:bestOther > -Infinity ? Math.max(0, mB - bestOther) : null, depth:Math.min(a.depth || 0, b.depth || 0), usedNativeWdl:!!metrics.usedWdl } };
  }

  // Kegagalan klasifikasi TIDAK BOLEH mematikan Live Analysis / panah. Catat ke Console, beri tahu sekali.
  var clsFaultShown = false;
  function clsFault(e) {
    var msg = (e && e.message) ? e.message : String(e);
    try { conPush('err', 'Classification error: ' + msg); } catch (x) { /* abaikan */ }
    if (!clsFaultShown) {
      clsFaultShown = true;
      var miss = ['ClassificationV3', 'ClassificationV4', 'ClassificationV5'].filter(function (n) { return !window[n]; });
      toast(miss.length ? tr('Missing file: {f}. Upload it to the www folder.', { f: miss.map(function (n) { return n.replace('Classification', 'classification-').toLowerCase() + '.js'; }).join(', ') })
        : tr('Move classification error (analysis continues): {m}', { m: msg }), 7000);
    }
  }
  function regradePly(i, all) {
    var a = cacheRec(i), b = cacheRec(i + 1);
    if (!a || !b || !recOk(a) || !recOk(b)) return false;
    var key = moveKeyAt(i, all), old = moveGrades[i];
    var sig = [a.depth, a.deep ? 1 : 0, a.best, JSON.stringify((a.alternatives || []).map(function (x) { return [x.move, x.white, x.wdl, x.depth]; })), JSON.stringify(a.playedCandidate || null), a.wdl, b.depth, b.deep ? 1 : 0, b.white, b.wdl,
      JSON.stringify((b.alternatives || []).map(function (x) { return [x.move, x.white]; }))].join(',');
    if (old && old.key === key && old.sig === sig) return false;     // tidak ada yang berubah
    var g;
    try { g = gradeFromRecs(i, a, b); } catch (e) { clsFault(e); return false; }
    moveGrades[i] = { sig: sig, key: key, index: i, uci: game.moves[i].uci, label: g.res[0], symbol: g.res[1], cls: g.res[2], pending: !!g.res[3], verified: g.solid,
      best: a.best, loss: g.lossCp, lossWp: g.lossWp, evidence:g.evidence };
    return !old || old.key !== key || old.cls !== g.res[2] || old.pending !== !!g.res[3];
  }

  var regradeQueued = false;
  function regradeKey(key) {
    if (!S.moveClassification) { scheduleLines(); return; }
    var all = game.uciMoves(game.moves.length), prevChanged = false, any = false;
    for (var i = 0; i < game.moves.length; i++) {
      var hit = keyAt(i) === key || keyAt(i + 1) === key;
      if (hit || prevChanged) { prevChanged = regradePly(i, all); any = any || prevChanged; } else prevChanged = false;
    }
    if (any && !regradeQueued) {
      regradeQueued = true;
      raf(function () { whenBoardIdle(function () { regradeQueued = false; renderBoard(); renderMoves(); renderArrows(); if (review.done) renderReview(); }); });
    }
  }
  function regradeAll() {
    if (!S.moveClassification) return;
    var all = game.uciMoves(game.moves.length);
    for (var i = 0; i < game.moves.length; i++) regradePly(i, all);
  }

  function clsWanted() { return !!eng && engineReady && !review.active && !paused && !botPlaying() && (S.moveClassification !== false || S.arrowMode === 'alternative'); }

  function mkClsTask(n, deep) {
    return { key: keyAt(n), fen: fenAt(n), moves: game.uciMoves(n), deep: deep, candidateUci: arguments.length > 2 ? arguments[2] : null, time: Math.round((deep ? CLS.TIME_DEEP : (n >= game.index - 1 ? CLS.TIME_NEW : CLS.TIME_OLD)) * (1 + 1.5 * (clsAttempts[keyAt(n) + (deep ? 'D' : 'S')] || 0))) };
  }
  // Posisi berikutnya yang butuh pencarian. Terbaru dulu; verifikasi dalam hanya untuk kandidat penting.
  function nextClsTask() {
    if (!clsWanted() || game.index < 1) return null;
    var n = game.index, full = S.moveClassification !== false, lo = full ? 0 : n - 1, i, p;
    for (i = n - 1; i >= lo; i--) {
      for (var k = 1; k >= 0; k--) {
        if (!full && k === 1) continue;
        p = i + k;
        var r = cacheRec(p);
        if (r && recOk(r)) continue;
        if ((clsAttempts[keyAt(p) + 'S'] || 0) >= 2) continue;
        return mkClsTask(p, false);
      }
    }
    if (!full) return null;
    // Every played move outside MultiPV 1–4 receives its own restricted search.
    // This prevents the post-move cached position score from standing in for the move itself.
    for (i = 0; i < game.moves.length; i++) {
      var baseRec = cacheRec(i), played = game.moves[i].uci;
      if (!baseRec || baseRec.terminal) continue;
      var inWindow = (baseRec.alternatives || []).some(function (x) { return x.move === played; });
      if (inWindow || (baseRec.playedCandidate && baseRec.playedCandidate.move === played &&
        baseRec.playedCandidate.depth >= Math.max(CLS.MIN, Math.min(baseRec.depth, CLS.DEEP) - 2))) continue;
      var ptag = keyAt(i) + 'P' + played + (baseRec.deep ? 'D' : '');
      if ((clsAttempts[ptag] || 0) < 2) return mkClsTask(i, !!baseRec.deep, played);
    }
    var dt = deepTargets();
    return dt.length ? mkClsTask(dt[0], true) : null;
  }
  // Posisi yang perlu diverifikasi lebih dalam (depth 20): kandidat Brilliant/Great (sementara "pending") dan
  // Mistake/Blunder/Miss. Semua langkah yang dinilai Inaccuracy ke atas (seluruh partai) ikut diverifikasi.
  function deepTargets() {
    var out = [], seen = {};
    if (S.moveClassification === false) return out;
    var limit = game.moves.length;
    for (var i = limit - 1; i >= 0; i--) {
      var g = moveGrades[i];
      if (!g || g.verified) continue;
      var bad = g.cls === 'mistake' || g.cls === 'blunder' || g.cls === 'miss' || g.cls === 'inaccuracy' || g.cls === 'tricky';
      if (!(g.pending || g.cls === 'brilliant' || g.cls === 'great' || bad)) continue;
      for (var q = 0; q <= 1; q++) {
        var rr = cacheRec(i + q), k = keyAt(i + q);
        if (!rr || isDeepRec(rr) || seen[k] || (clsAttempts[k + 'D'] || 0) >= 2) continue;
        seen[k] = true; out.push(i + q);
      }
    }
    return out;
  }

  function liveSettled() {
    return !!an.job && an.key === keyAt(game.index) && (an.depth >= CLS.LIVE_READY || an.done);
  }
  // Berapa ms lagi pencarian klasifikasi boleh memakai mesin. 0 = boleh sekarang, Infinity = Live belum matang.
  function liveWait() {
    if (!analyzing || game.status()) return 0;
    if (review.done && deepTargets().length) return 0;     // baru selesai Review: verifikasi taktik dulu
    if (!liveSettled()) return Infinity;
    return Math.max(0, lastClsEnd + CLS.SLICE - Date.now());
  }

  function makeClsJob(t) {
    var turn = 0;
    try { turn = C.Position.fromFen(t.fen).turn; } catch (e) { /* abaikan */ }
    return { type: 'cls', key: t.key, deep: t.deep, candidateUci: t.candidateUci || null, startFen: game.startFen, moves: t.moves, turn: turn, lines: {},
      go: 'depth ' + (t.deep ? CLS.DEEP : CLS.DEPTH) + ' movetime ' + t.time + (t.candidateUci ? ' searchmoves ' + t.candidateUci : ''),  // searchmoves HARUS terakhir
      options: { MultiPV: t.candidateUci ? 1 : 4, UCI_ShowWDL: 'true', UCI_LimitStrength: 'false', 'Skill Level': 20 }, cancelled: false };
  }

  function clsStore(job, completed) {
    var l1 = job.lines[1], tag = job.candidateUci ? job.key + 'P' + job.candidateUci + (job.deep ? 'D' : '') : job.key + (job.deep ? 'D' : 'S');
    if (completed) clsAttempts[tag] = (clsAttempts[tag] || 0) + 1;
    if (!l1 || !l1.pv.length) return;
    if (!completed && l1.depth < CLS.MIN) return;
    if (job.candidateUci) {
      var base = evalCache[job.key];
      if (base && !base.terminal && (!base.playedCandidate || l1.depth >= base.playedCandidate.depth)) {
        base.playedCandidate = { move:job.candidateUci, white:l1.white, wdl:l1.wdl || null, pv:l1.pv.slice(0,12), depth:l1.depth, done:!!completed };
        if (completed) persistEvalCache();
        regradeKey(job.key);
      }
      return;
    }
    if (!completed && l1.depth < CLS.MIN) return;
    var alternatives = [];
    for (var li = 1; li <= 4; li++) {
      var line = job.lines[li];
      if (line && line.pv && line.pv.length && Math.abs(line.depth - l1.depth) <= 1)
        alternatives.push({ move:line.pv[0], white:line.white, wdl:line.wdl || null, pv:line.pv.slice(0,12), depth:line.depth });
    }
    var second = alternatives[1] || null;
    var rec = { depth:l1.depth, best:l1.pv[0], pv:l1.pv.slice(0,12), white:l1.white, wdl:l1.wdl || null,
      second:second ? second.white : null, secondMove:second ? second.move : null, alternatives:alternatives,
      done:!!completed, deep:!!(completed && job.deep) };
    if (cacheMerge(job.key, rec)) regradeKey(job.key);
    else if (review.done) renderReview();   // jatah percobaan habis: ringkasan tetap harus muncul
  }

  // Dipanggil dari scheduleEngine/onInfo: mulai pencarian klasifikasi bila Live Analysis sudah memberi giliran.
  function clsKick() {
    if (clsTimer) { clearTimeout(clsTimer); clsTimer = 0; }
    if (!clsWanted() || review.active) return;
    if (eng.state === 'searching' && eng.cur && eng.cur.type === 'cls') return;
    if (!game.status() && S.play.on && game.index === game.moves.length && game.pos.turn === (S.play.color === 'w' ? 1 : 0)) return;
    var t = nextClsTask();
    if (!t) return;
    var wait = liveWait();
    if (wait === Infinity) return;                     // onInfo akan memanggil lagi saat Live matang
    if (wait > 0) { clsTimer = setTimeout(clsKick, wait + 20); return; }
    eng.search(makeClsJob(t));
    refreshUi();
  }

  function finishReview() {
    review.active = false; review.done = true; review.rows = [];
    for (var i = 0; i < review.moves.length; i++) review.rows.push(reviewRowFor(i));
    renderReview(); renderBoard(); renderMoves(); renderArrows();
    if (window.AXHome) window.AXHome.saveEntry(snapshot());
    toast(tr('Analyzed {n} moves', { n: review.rows.length }));
    scheduleEngine();
  }
  /* ---- Ringkasan permainan bergaya Chess.com Game Review ----
   * 1) grafik: area putih = peluang menang putih (skala logistik seperti bar evaluasi), titik berwarna = langkah penting,
   *    garis oranye = posisi yang sedang tampil; ketuk grafik untuk melompat ke posisi itu.
   * 2) pemain + akurasi, 3) tabel: [label] [jumlah putih] [badge] [jumlah hitam]. */
  var reportGraph = null;
  var DOT_COLORS = { tricky:'#a873e8', brilliant:'#26c2a3', great:'#749bbf', inaccuracy:'#f7c631', mistake:'#ffa459', miss:'#ff7769', blunder:'#fa412d' };
  function whitePct(cp) {                                   // 0..100 (peluang menang putih)
    if (Math.abs(cp) >= 20000) return cp > 0 ? 100 : 0;
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  }
  function updateGraphCursor() {
    var g = reportGraph;
    if (g && g.cursor && g.cursor.isConnected) g.cursor.style.left = (game.index / g.n * 100) + '%';
  }
  function buildEvalGraph() {
    var n = review.scores.length - 1, wrap = h('div', 'eg-wrap');
    wrap.setAttribute('role', 'img'); wrap.setAttribute('aria-label', tr('Evaluation graph from White’s point of view'));
    if (n < 1 || review.scores.filter(function (v) { return Number.isFinite(v); }).length < 2) {
      wrap.classList.add('eg-empty'); wrap.appendChild(h('div', 'eg-note', tr('Not enough data for the evaluation graph yet.'))); return wrap;
    }
    var last = 0, ys = review.scores.map(function (v) { if (Number.isFinite(v)) last = v; return 100 - whitePct(last); });
    var X = function (i) { return (i / n * 1000).toFixed(1); };
    var d = 'M0,100 L' + ys.map(function (y, i) { return X(i) + ',' + y.toFixed(2); }).join(' L') + ' L1000,100 Z';
    var svg = svgEl('svg', { viewBox: '0 0 1000 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('path', { d: d, class: 'eg-area' }));
    svg.appendChild(svgEl('polyline', { points: ys.map(function (y, i) { return X(i) + ',' + y.toFixed(2); }).join(' '), class: 'eg-line' }));
    svg.appendChild(svgEl('line', { x1: 0, y1: 50, x2: 1000, y2: 50, class: 'eg-mid' }));
    wrap.appendChild(svg);
    review.rows.forEach(function (r) {
      var col = DOT_COLORS[r.cls];
      if (!col || (r.cls === 'brilliant' && S.hideBrilliant) || (r.cls === 'great' && S.hideGreat) || (r.cls === 'tricky' && S.hideTricky)) return;
      var i = r.index + 1;                                   // posisi SESUDAH langkah ini
      if (i > n) return;
      var dot = h('i', 'eg-dot');
      dot.style.left = (i / n * 100) + '%'; dot.style.top = ys[i] + '%'; dot.style.background = col;
      wrap.appendChild(dot);
    });
    var cur = h('i', 'eg-cursor'); wrap.appendChild(cur);
    reportGraph = { cursor: cur, n: n };
    wrap.onclick = function (e) {
      var rc = wrap.getBoundingClientRect();
      game.goto(Math.round(clamp((e.clientX - rc.left) / rc.width, 0, 1) * n)); afterChange();
    };
    return wrap;
  }

  // Kartu Coach di ATAS papan: ikon klasifikasi + langkah + alasan + saran (langkah terbaik / sanggahan lawan).
  function renderCoachCard() {
    var cc = $('#coachCard');
    if (!cc) { cc = h('div', ''); cc.id = 'coachCard'; cc.hidden = true; var st = $('#stage'), ab = $('#boardArea'); if (st && ab) st.insertBefore(cc, ab); else return; }
    var i = game.index - 1, gg = S.moveClassification && i >= 0 ? gradeFor(i) : null, V = window.ClassificationV5,
      ds = gg && V && V.describe ? V.describe(gg.cls, window.I18N && I18N.getLang()) : null;
    if (!ds || gradeHidden(gg)) { cc.hidden = true; return; }
    var en = !(window.I18N && I18N.getLang() === 'id'), lines = [];
    try {
      var before = game.positionAt(i), bestUci = gg.best && gg.best !== game.moves[i].uci ? gg.best : null;
      if (bestUci && ['inaccuracy', 'mistake', 'miss', 'blunder', 'good', 'tricky'].indexOf(gg.cls) >= 0) {
        var bm = before.parseUci(bestUci);
        if (bm) lines.push((en ? 'Best was ' : 'Terbaik: ') + before.san(bm, before.legalMoves()));
      }
      if (['tricky', 'mistake', 'blunder'].indexOf(gg.cls) >= 0) {
        var nr = cacheRec(i + 1), after = game.positionAt(i + 1);
        if (nr && nr.best) { var rm = after.parseUci(nr.best); if (rm) lines.push((en ? 'Opponent’s best reply: ' : 'Balasan terbaik lawan: ') + after.san(rm, after.legalMoves())); }
      }
    } catch (e) { /* saran opsional */ }
    cc.hidden = false; cc.textContent = ''; cc.style.borderLeftColor = ds.color;
    var ic = h('span', 'cc-ic'); ic.appendChild(badgeFor(gg.cls)); cc.appendChild(ic);
    var tx = h('div', 'cc-tx'), hd = h('b', '', game.moves[i].san + ' — ' + tr(ds.label) + (gg.pending ? '…' : '')); hd.style.color = ds.color;
    tx.appendChild(hd); tx.appendChild(h('div', 'cc-msg', ds.comment));
    if (lines.length) tx.appendChild(h('div', 'cc-adv', lines.join(' · ')));
    cc.appendChild(tx);
  }
  function badgeFor(cls) {
    var b = feedbackNode(cls);
    if (b) return b;
    var f = h('span', 'rc-fallback ' + cls, cls.charAt(0).toUpperCase()); return f;
  }
  function renderReviewReport(box) {
    var report = h('section', 'review-report');
    report.appendChild(h('div', 'report-title', tr('Game summary')));
    reportGraph = null;
    report.appendChild(buildEvalGraph());

    var st = game.status(), res = st && st.result;
    var sides = [0, 1].map(function (color) {
      var rows = review.rows.filter(function (r) { return game.positionAt(r.index).turn === color; });
      var acc = rows.filter(function (r) { return Number.isFinite(r.lossWp); }).map(function (r) { return 100 * Math.exp(-0.065 * r.lossWp); });
      return { color: color, name: tr(color ? reviewPlayers.black : reviewPlayers.white), rows: rows,
        avg: acc.length ? acc.reduce(function (a, b) { return a + b; }, 0) / acc.length : null,
        won: (color === 0 && res === '1-0') || (color === 1 && res === '0-1') };
    });
    var pcs = h('div', 'report-players');
    sides.forEach(function (sd) {
      var card = h('div', 'report-player');
      card.appendChild(h('div', 'report-player-name', sd.name));
      card.appendChild(h('div', 'report-accuracy', sd.avg === null ? '—' : sd.avg.toFixed(1)));
      card.appendChild(h('div', 'muted small', tr('Estimated accuracy')));
      pcs.appendChild(card);
    });
    report.appendChild(pcs);

    var table = h('div', 'rc-table');
    var head = h('div', 'rc-row rc-head');
    head.appendChild(h('span', 'rc-label', tr('Move classification')));
    head.appendChild(h('span', 'rc-num', sides[0].name)); head.appendChild(h('span', 'rc-icon'));
    head.appendChild(h('span', 'rc-num', sides[1].name));
    table.appendChild(head);
    // Urutan tetap: Brilliant, Great, Tricky, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder (+Forced bila ada)
    var labels = [['Brilliant', tr('Brilliant')], ['Great', tr('Great')], ['Tricky', tr('Tricky')], ['Best', tr('Best')],
      ['Excellent', tr('Excellent')], ['Good', tr('Good')], ['Book', tr('Book')], ['Inaccuracy', tr('Inaccuracy')],
      ['Mistake', tr('Mistake')], ['Miss', tr('Miss')], ['Blunder', tr('Blunder')], ['Forced', tr('Forced')]];
    labels.forEach(function (pair) {
      var cnt = sides.map(function (sd) { return sd.rows.filter(function (r) { return r.label === pair[0]; }).length; });
      if (pair[0] === 'Forced' && !cnt[0] && !cnt[1]) return;
      var key = pair[0].toLowerCase(), line = h('div', 'rc-row');
      line.appendChild(h('span', 'rc-label ' + key, pair[1]));
      line.appendChild(h('strong', 'rc-num ' + key + (cnt[0] ? '' : ' zero'), String(cnt[0])));
      var ic = h('span', 'rc-icon'); ic.appendChild(badgeFor(key)); line.appendChild(ic);
      line.appendChild(h('strong', 'rc-num ' + key + (cnt[1] ? '' : ' zero'), String(cnt[1])));
      table.appendChild(line);
    });
    report.appendChild(table);
    box.appendChild(report);
    updateGraphCursor();
  }
  // Coach Game Review: sapaan + maksimal 3 momen (muncul bergantian kiri ke kanan) + penjelasan momen terpilih.
  function renderReviewCoach(box) {
    var K = window.CoachReview;
    if (!K || !review.rows.length) return;
    var lang = window.I18N && I18N.getLang() === 'id' ? 'id' : 'en';
    var sideName = function (c) { return tr(c ? reviewPlayers.black : reviewPlayers.white); };
    var sides = [0, 1].map(function (c) {
      var rows = review.rows.filter(function (r) { return game.positionAt(r.index).turn === c; });
      var acc = rows.filter(function (r) { return Number.isFinite(r.lossWp); }).map(function (r) { return 100 * Math.exp(-0.065 * r.lossWp); });
      var count = function (cls) { return rows.filter(function (r) { return r.cls === cls && !r.pending; }).length; };
      return { name: sideName(c), accuracy: acc.length ? acc.reduce(function (a, b) { return a + b; }, 0) / acc.length : null,
        blunder: count('blunder'), mistake: count('mistake'), miss: count('miss') };
    });
    var moments = review.rows.map(function (r) {
      var g = moveGrades[r.index];
      return { index: r.index, san: game.moves[r.index].san, cls: r.cls, pending: !!r.pending, hidden: gradeHidden(r),
        best: r.best, evidence: g && g.cls === r.cls ? g.evidence : null };
    });
    var picks = K.pick(moments, 3);
    picks.forEach(function (m) {
      var before = game.positionAt(m.index);
      m.side = sideName(before.turn);
      try {
        if (m.best && m.best !== game.moves[m.index].uci) { var bm = before.parseUci(m.best); if (bm) m.bestSan = before.san(bm, before.legalMoves()); }
        var nr = cacheRec(m.index + 1), after = game.positionAt(m.index + 1);
        if (nr && nr.best) { var rm = after.parseUci(nr.best); if (rm) m.replySan = after.san(rm, after.legalMoves()); }
      } catch (e) { /* saran opsional */ }
    });
    var sig = picks.map(function (m) { return m.index + m.cls; }).join();
    var fresh = review.coachSig !== sig;                     // animasi hanya saat momen berubah, bukan tiap render ulang
    if (fresh) { review.coachSig = sig; review.coachSel = 0; review.coachAt = Date.now(); }
    var wrap = h('section', 'rv-coach');
    var bubble = function (text) {
      var b = h('div', 'rv-say'); b.appendChild(h('span', 'rv-face', '♞'));
      var t = h('p', 'rv-text', text); b.appendChild(t); wrap.appendChild(b); return t;
    };
    bubble(K.intro(sides, { count: picks.length, pending: review.rows.some(function (r) { return r.pending; }) }, lang));
    if (picks.length) {
      var strip = h('div', 'rv-moments'), age = Date.now() - review.coachAt, say, cards = [];
      var num = function (m) { return (Math.floor((m.index + (game.positionAt(0).turn ? 1 : 0)) / 2) + game.start.full) + (game.positionAt(m.index).turn ? '… ' : '. '); };
      var select = function (k) {
        review.coachSel = k;
        cards.forEach(function (c, j) { c.classList.toggle('on', j === k); c.setAttribute('aria-pressed', j === k ? 'true' : 'false'); });
        var c = picks[k].cls;
        say.textContent = num(picks[k]) + picks[k].san + ' — ' + tr(c.charAt(0).toUpperCase() + c.slice(1)) + '. ' + K.explain(picks[k], lang);
      };
      picks.forEach(function (m, k) {
        var card = h('button', 'rv-moment ' + m.cls); card.type = 'button';
        card.style.animationDelay = (k * 600 - age) + 'ms';
        var ic = h('span', 'rv-icon'); ic.appendChild(badgeFor(m.cls)); card.appendChild(ic);
        card.appendChild(h('strong', 'rv-san', num(m) + m.san));
        card.appendChild(h('span', 'rv-label', tr(m.cls.charAt(0).toUpperCase() + m.cls.slice(1))));
        card.onclick = function () { select(k); game.goto(m.index + 1); afterChange(); };
        cards.push(card); strip.appendChild(card);
      });
      wrap.appendChild(strip);
      say = bubble('');
      select(Math.min(review.coachSel || 0, picks.length - 1));
    }
    box.appendChild(wrap);
  }
  function renderReview() {
    var box = $('#reviewResults');
    if (!box) return;
    box.textContent = '';
    if (review.active) {
      box.appendChild(h('div', 'review-progress', tr('Analyzing position {i}/{n} · depth {d}', { i: Math.min(review.index + 1, review.moves.length + 1), n: review.moves.length + 1, d: review.depthNow || review.depth })));
      return;
    }
    if (!review.done) return;
    var pendingDeep = deepTargets().length;
    // Kandidat Brilliant/Great tampil sebagai "Best" sebelum diverifikasi, jadi ringkasan baru ditampilkan setelah
    // verifikasi selesai. Bila Live Analysis mati, verifikasi tidak jalan: tampilkan hasil sementara.
    if (pendingDeep && analyzing && !paused) {
      box.appendChild(h('div', 'review-progress', tr('Verifying key moves (depth {d}) · {n} positions left…', { d: CLS.DEEP, n: pendingDeep })));
      return;
    }
    if (pendingDeep) box.appendChild(h('div', 'review-progress', tr('Provisional result · turn on Live Analysis to verify {n} positions', { n: pendingDeep })));
    rebuildReviewRows();
    var counts = {};
    review.rows.forEach(function (r) { counts[r.label] = (counts[r.label] || 0) + 1; });
    renderReviewCoach(box);
    renderReviewReport(box);
    var summary = h('div', 'review-summary');
    ['Brilliant','Great','Tricky','Best','Excellent','Good','Book','Forced','Inaccuracy','Mistake','Miss','Blunder'].forEach(function (name) {
      if ((name === 'Brilliant' && S.hideBrilliant) || (name === 'Great' && S.hideGreat) || (name === 'Tricky' && S.hideTricky) || (name === 'Book' && S.hideBook)) return;
      if (counts[name]) summary.appendChild(h('span', 'review-pill ' + name.toLowerCase(), name + ' ' + counts[name]));
    });
    box.appendChild(summary);
    review.rows.forEach(function (r) {
      var move = game.moves[r.index], row = h('button', 'review-row ' + r.cls);
      row.type = 'button';
      row.appendChild(h('span', 'review-number', String(Math.floor(r.index / 2) + game.start.full) + (r.index % 2 ? '…' : '.')));
      row.appendChild(h('strong', 'review-san', move.san));
      var hiddenGrade = (r.cls === 'brilliant' && S.hideBrilliant) || (r.cls === 'great' && S.hideGreat) || (r.cls === 'tricky' && S.hideTricky) || (r.cls === 'book' && S.hideBook);
      var badge = hiddenGrade ? null : feedbackNode(r.cls); if (badge) row.appendChild(badge);
      row.appendChild(h('span', 'review-grade', r.label));
      row.appendChild(h('span', 'review-loss', r.loss === null ? '—' : Math.round(r.loss) + ' cp'));
      row.onclick = (function (n) { return function () { game.goto(n + 1); afterChange(); }; })(r.index);
      box.appendChild(row);
    });
  }
  function startReview() {
    if (!engineReady || !game.moves.length) { toast(tr('Play some moves or import a PGN first')); return; }
    if (review.active) { review.active = false; eng.stop(); renderReview(); scheduleEngine(); return; }
    if (clsTimer) { clearTimeout(clsTimer); clsTimer = 0; }
    review = { active: true, done: false, index: 0, scores: [], secondScores: [], best: [], rows: [], lines: [],
      moves: game.uciMoves(game.moves.length), fen: game.startFen,
      depth: clamp(Number(S.reviewDepth) || 18, 8, 30) };
    review.index = nextReviewIndex(0);
    if (review.index <= review.moves.length) eng.search(reviewJob(review.index));
    else finishReview();
    keepAwake();
    renderReview();
  }


  function pvToSan(pos0, pv, maxPlies) {
    var p = pos0.clone(), out = [], num = pos0.full, white = pos0.turn === 0;
    for (var i = 0; i < pv.length && i < maxPlies; i++) {
      var legal = p.legalMoves(), m = p.parseUci(pv[i], legal);
      if (!m) break;
      out.push({ san: p.san(m, legal), white: white, num: num });
      p.make(m);
      if (!white) num++;
      white = !white;
    }
    return out;
  }

  function fmtScore(sc) {
    if (sc.type === 'mate') return (sc.white > 0 ? '+' : '−') + '#' + Math.abs(sc.value);
    var v = sc.white / 100;
    return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
  }
  /* Sudut pandang pengguna: sisi yang ada di BAWAH papan adalah "Anda". Hanya warna panah dan label status
   * yang mengikutinya; SEMUA angka skor tetap dari sudut Putih (+ Putih unggul, − Hitam unggul). */
  function povOn() { return S.userPov !== false; }
  function userTurnValue() { return S.flip ? 1 : 0; }           // nilai pos.turn milik Anda (0 putih, 1 hitam)
  function fmtCount(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'G';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(0) + 'k';
    return String(n);
  }

  var linesDirty = false;
  function scheduleLines() {
    if (linesDirty) return;
    linesDirty = true;
    raf(function () { whenBoardIdle(function () { linesDirty = false; renderLines(); renderArrows(); }); });
  }

  function onInfo(job, info) {
    if (job.cancelled) return;
    if (job.type === 'play' && job.bot && info.score && !info.score.bound && info.pv && info.pv.length) {
      var sc = info.score, mate = sc.type === 'mate' ? sc.value : undefined;
      job.cands[(info.multipv || 1) - 1] = { uci: info.pv[0], mate: mate, cp: reviewScore(sc, 0) };
    }
    if (job.type === 'review' && job.candidateUci) {
      if (info.score && !info.score.bound && info.pv && info.pv.length && (info.multipv || 1) === 1) {
        var cw = info.wdl ? (job.pos.turn === 0 ? info.wdl : [info.wdl[2], info.wdl[1], info.wdl[0]]) : null;
        job.found = { move:job.candidateUci, white:reviewScore(info.score, job.pos.turn), wdl:cw, pv:info.pv.slice(0,12), depth:info.depth, done:true };
      }
    } else if (job.type === 'review') {
      if (info.score && !info.score.bound) {
        var reviewMpv = info.multipv || 1, reviewWhite = reviewScore(info.score, job.pos.turn);
        var reviewWdl = info.wdl ? (job.pos.turn === 0 ? info.wdl : [info.wdl[2], info.wdl[1], info.wdl[0]]) : null;
        if (reviewMpv === 1) review.scores[job.reviewIndex] = reviewWhite;
        else if (reviewMpv === 2) {
          review.secondScores = review.secondScores || []; review.secondScores[job.reviewIndex] = reviewWhite;
          review.secondMoves = review.secondMoves || []; if (info.pv && info.pv.length) review.secondMoves[job.reviewIndex] = info.pv[0];
        }
        if (info.pv && info.pv.length && reviewMpv <= 4) {
          review.lines[job.reviewIndex] = review.lines[job.reviewIndex] || [];
          review.lines[job.reviewIndex][reviewMpv - 1] = { move:info.pv[0], white:reviewWhite, wdl:reviewWdl, pv:info.pv.slice(0,12), depth:info.depth };
        }
      }
      if ((info.multipv || 1) === 1 && info.pv && info.pv.length) review.pv = review.pv || [], review.pv[job.reviewIndex] = info.pv.slice();
      if (info.depth !== undefined) {
        review.depthNow = info.depth;
        if ((info.multipv || 1) === 1) { review.depthAt = review.depthAt || []; review.depthAt[job.reviewIndex] = info.depth; }
        renderReview();
      }
      return;
    }
    if (job.type === 'cls') {
      if (info.score && !info.score.bound && info.depth !== undefined) {
        var cm = info.multipv || 1;
        job.lines[cm] = { depth: info.depth, white: reviewScore(info.score, job.turn),
          wdl: info.wdl ? (job.turn === 0 ? info.wdl : [info.wdl[2], info.wdl[1], info.wdl[0]]) : null, pv: info.pv ? info.pv.slice() : [] };
      }
      return;
    }
    if (job.type !== 'analyze') return;
    if (an.job !== job) {
      // Job baru untuk posisi yang sama (mis. setelah giliran klasifikasi): pertahankan hasil terbaik di layar.
      var keep = an.key === job.key && an.depth > 0;
      if (!keep) an = freshAn();
      an.job = job; an.key = job.key; an.done = false; job.keepBest = keep;
    }
    if (info.depth !== undefined && info.score) {
      if (info.score.bound) return;                    // hanya hasil final per depth
      var mpv = info.multipv || 1, sign = job.pos.turn === 0 ? 1 : -1;
      if (job.keepBest && an.lines[mpv] && info.depth < an.lines[mpv].depth) return;   // jangan mundur ke depth rendah
      var sc = { type: info.score.type, value: info.score.value, white: info.score.value * sign };
      var wdl = info.wdl ? (sign === 1 ? info.wdl : [info.wdl[2], info.wdl[1], info.wdl[0]]) : null;
      var pv = info.pv || [];
      an.lines[mpv] = { depth: info.depth, seldepth: info.seldepth || info.depth, score: sc, wdl: wdl, pv: pv, san: pvToSan(job.pos, pv, 14) };
      if (mpv === 1) {
        an.depth = info.depth; an.seldepth = info.seldepth || an.seldepth;
        an.nps = info.nps || an.nps; an.nodes = info.nodes || an.nodes; an.time = info.time || an.time; an.hashfull = info.hashfull || 0;
      }
      // Salin ke cache evaluasi (dasar klasifikasi), lalu beri kesempatan antrean klasifikasi
      // begitu Live Analysis posisi ini sudah matang.
      try { liveToCache(job); } catch (e) { clsFault(e); }
      if (!job.readyFired && an.depth >= CLS.LIVE_READY) { job.readyFired = true; clsKick(); }
      scheduleLines();
    }
  }

  function renderLines() {
    var box = $('#lines'); box.textContent = '';
    var l1 = an.lines[1];
    // papan evaluasi
    var pct = 50;
    if (l1) {
      pct = l1.score.type === 'mate' ? (l1.score.white > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * l1.score.white)) - 1);
    } else if (game.pos.inCheck() && !game.pos.legalMoves().length) {
      pct = game.pos.turn === 0 ? 0 : 100;                 // skakmat: mesin tidak mencari, bar tetap penuh untuk pemenang
    }
    // Isian = porsi Putih. Papan dibalik: bar diputar (Putih di atas), porsinya tidak ikut dibalik.
    $('#evalFill').style.height = pct + '%';
    var bar = $('#evalbar'); bar.style.transform = S.flip ? 'rotate(180deg)' : '';
    // Angka di bar: tampil di sisi yang unggul, dalam nilai pion. +1.5 = Putih unggul 1,5 pion, −1.5 = Hitam unggul.
    // "M3" = skakmat dalam 3 langkah. Sisi berwarna Putih ikut pindah ke atas bila papan dibalik.
    var evW = $('#evalW'), evB = $('#evalB');
    if (l1) {
      var scr = l1.score, whiteAhead = scr.type === 'mate' ? scr.white > 0 : scr.white >= 0, evTxt, evSgn = scr.white;
      if (scr.type === 'mate') evTxt = 'M' + Math.min(99, Math.abs(scr.value));
      else {
        var av = Math.abs(scr.white) / 100;
        evTxt = av >= 10 ? String(Math.min(99, Math.round(av))) : av.toFixed(1);
        if (evTxt === '0.0') evSgn = 0;
      }
      evTxt = (evSgn > 0 ? '+' : evSgn < 0 ? '−' : '') + evTxt;
      var evPx = evTxt.length <= 3 ? 10 : evTxt.length === 4 ? 9 : 8;      // selalu muat di bar (26 px)
      evW.style.fontSize = evB.style.fontSize = evPx + 'px';
      evW.textContent = whiteAhead ? evTxt : ''; evB.textContent = whiteAhead ? '' : evTxt;
    } else { evW.textContent = ''; evB.textContent = ''; }
    evW.style.transform = evB.style.transform = S.flip ? 'rotate(180deg)' : '';
    $('#evalBig').textContent = l1 ? fmtScore(l1.score) : '—';
    var wb = $('#wdlBox');
    if (l1 && l1.wdl) {
      wb.hidden = false;
      var tot = l1.wdl[0] + l1.wdl[1] + l1.wdl[2] || 1;
      var is = $('#wdlBar').children;
      is[0].style.width = l1.wdl[0] / tot * 100 + '%'; is[1].style.width = l1.wdl[1] / tot * 100 + '%'; is[2].style.width = l1.wdl[2] / tot * 100 + '%';
      $('#wdlText').textContent = tr('White {w}% · Draw {d}% · Black {b}%', { w: Math.round(l1.wdl[0] / 10), d: Math.round(l1.wdl[1] / 10), b: Math.round(l1.wdl[2] / 10) });
    } else wb.hidden = true;

    // ringkasan
    var sum = $('#sumInfo');
    if (an.job && an.depth) {
      sum.textContent = tr('depth {d}/{s} · {nps} n/s · {nodes} nodes{done}', { d: an.depth, s: an.seldepth, nps: fmtCount(an.nps), nodes: fmtCount(an.nodes), done: an.done ? tr(' · done') : '' });
    } else sum.textContent = '—';

    var n = S.multipv;
    for (var i = 1; i <= n; i++) {
      var ln = an.lines[i], row = h('div', 'line');
      if (!ln) {
        if (analyzing && engineReady && !game.status()) { row.appendChild(h('div', 'sc', '…')); row.appendChild(h('div', 'pv muted', 'menghitung…')); box.appendChild(row); }
        continue;
      }
      var sc = h('div', 'sc ' + (ln.score.type === 'mate' ? 'mate' : ln.score.white >= 0 ? 'pos' : 'neg'), fmtScore(ln.score));
      var pv = h('div', 'pv');
      ln.san.forEach(function (m, k) {
        if (m.white) pv.appendChild(h('span', 'n', m.num + '. '));
        else if (k === 0) pv.appendChild(h('span', 'n', m.num + '… '));
        var s = h(k === 0 ? 'b' : 'span', '', m.san + ' ');
        pv.appendChild(s);
      });
      var dp = h('div', 'dp', 'd' + ln.depth);
      row.appendChild(sc); row.appendChild(pv); row.appendChild(dp);
      row.onclick = (function (line, job) {
        return function () {
          if (job.cancelled || !line.pv.length) return;
          var m = game.pos.parseUci(line.pv[0]);
          if (m) playMove(m);
        };
      })(ln, an.job);
      box.appendChild(row);
    }
    renderCoachCard();
    var hint = $('#hint');
    if (!engineReady) hint.textContent = eng && eng.state === 'dead' ? tr('Engine stopped. Close and reopen the app.') : tr('Waiting for the engine…');
    else if (game.status()) hint.textContent = tr('Game over — nothing to analyze.');
    else if (!analyzing) hint.textContent = tr('Live Analysis is off. Turn it on to analyze the position and grade every move you play.');
    else hint.textContent = '';
    var btn = $('#bAnalyze');
    btn.disabled = !engineReady;
    $('#bReview').disabled = !engineReady || !game.moves.length;
    $('#bReview').textContent = review.active ? tr('■ Stop move analysis') : (review.done ? tr('↻ Re-analyze the whole game') : tr('♟ Analyze the whole game'));
    if (analyzing) { btn.textContent = tr('● Live Analysis: On · Turn off'); btn.classList.add('stop'); }
    else { btn.textContent = tr('▶ Turn on Live Analysis'); btn.classList.remove('stop'); }
  }

  function goString(mode, depth, secs) {
    if (mode === 'depth') return 'depth ' + clamp(Math.round(depth), 1, 99);
    if (mode === 'time') return 'movetime ' + Math.round(clamp(secs, 1, 3600) * 1000);
    return 'infinite';
  }

  function jobBase(type) {
    return { type: type, startFen: game.startFen, moves: game.uciMoves(), pos: game.pos.clone(), cancelled: false };
  }

  function makeAnalyzeJob() {
    var j = jobBase('analyze');
    j.key = keyAt(game.index);
    j.go = goString(S.limitMode, S.limitDepth, S.limitTime);
    j.options = { MultiPV: Math.max(S.multipv, S.moveClassification ? 4 : 1, S.arrowMode === 'alternative' ? 2 : 1), UCI_ShowWDL: 'true', UCI_LimitStrength: 'false', 'Skill Level': 20 };
    return j;
  }

  // Bot aktif = main lawan bot: semua bantuan (panah, evaluasi, klasifikasi) disembunyikan sampai selesai.
  function curBot() { return S.play.on && S.play.bot && window.AXHome ? window.AXHome.botById(S.play.bot) : null; }
  function botPlaying() { return !!curBot() && !game.status() && !timeLoss && !agreedDraw; }
  function makeBotJob(b) {
    var j = jobBase('play');
    j.bot = b; j.cands = [];
    j.go = b.depth ? 'depth ' + b.depth : 'movetime ' + b.time;
    j.options = { MultiPV: b.multipv || 1, UCI_LimitStrength: b.uciElo ? 'true' : 'false', 'Skill Level': b.multipv ? 0 : (b.skill !== undefined ? b.skill : 20) };
    if (b.uciElo) j.options.UCI_Elo = b.uciElo;
    return j;
  }
  // Level bawah: sesekali langkah acak, selebihnya pilih di antara kandidat yang tidak terlalu jauh dari yang terbaik.
  function botChoose(job, best) {
    var b = job.bot, rnd = Math.random;
    if (!b.multipv) return best;
    var list = (job.cands || []).filter(function (c) { return c && c.uci; });
    if (list.length && list[0].mate > 0 && list[0].mate <= 1) return best;            // mat satu langkah selalu diambil
    if (rnd() < b.random) {
      var legal = job.pos.legalMoves();
      if (legal.length) return job.pos.moveUci(legal[Math.floor(rnd() * legal.length)]);
    }
    if (!list.length) return best;
    var top = list[0].cp, pool = list.filter(function (c) { return top - c.cp <= b.window; });
    var w = pool.map(function (c) { return Math.exp(-(top - c.cp) / (b.window / 2)); });
    var sum = w.reduce(function (a, x) { return a + x; }, 0), r = rnd() * sum;
    for (var i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i].uci; }
    return best;
  }

  function makePlayJob() {
    var bot = curBot();
    if (bot) return makeBotJob(bot);
    var j = jobBase('play'), p = S.play;
    j.go = p.mode === 'depth' ? 'depth ' + clamp(p.depth, 1, 60) : 'movetime ' + clamp(p.time, 100, 120000);
    j.options = { MultiPV: 1 };
    if (p.limitStrength) {
      var o = eng && eng.options['UCI_Elo'];
      j.options.UCI_LimitStrength = 'true';
      j.options.UCI_Elo = clamp(p.elo, o ? o.min : 1320, o ? o.max : 3190);
      j.options['Skill Level'] = 20;
    } else { j.options.UCI_LimitStrength = 'false'; j.options['Skill Level'] = clamp(p.skill, 0, 20); }
    return j;
  }

  function keepAwake() {
    var on = !paused && engineReady && (analyzing || S.play.on || !!(review && review.active));
    try { if (A && A.setKeepAwake) A.setKeepAwake(on); } catch (e) { /* abaikan */ }
  }

  // Pemilih tunggal "apa yang dikerjakan mesin sekarang". Urutan prioritas:
  //   1. Review seluruh permainan   2. Giliran mesin (main lawan)   3. Live Analysis posisi aktif
  //   4. Antrean klasifikasi - hanya bila Live Analysis sudah matang dan jeda CLS.SLICE terlewati
  //      (atau Live Analysis tidak aktif). Klasifikasi TIDAK PERNAH menggantikan Live Analysis yang belum matang.
  function scheduleEngine() {
    keepAwake();
    if (clsTimer) { clearTimeout(clsTimer); clsTimer = 0; }
    if (!eng || !engineReady) return;
    if (paused) { eng.stop(); refreshUi(); return; }
    if (review.active) { eng.search(reviewJob(review.index)); return; }
    var over = !!game.status();
    var engineTurn = !over && S.play.on && game.index === game.moves.length && game.pos.turn === (S.play.color === 'w' ? 1 : 0);
    if (engineTurn) { eng.search(makePlayJob()); refreshUi(); return; }
    var task = nextClsTask(), wait = task ? liveWait() : Infinity;
    if (task && wait === 0) eng.search(makeClsJob(task));
    else if (analyzing && !over && !botPlaying()) {
      eng.search(makeAnalyzeJob());
      if (task && wait !== Infinity) clsTimer = setTimeout(clsKick, wait + 20);
    } else eng.stop();
    refreshUi();
  }

  function refreshUi() { refreshChip(); renderStatus(); scheduleLines(); }

  function onBestMove(job, mv, ponder, cancelled) {
    if (job.type === 'cls') {
      try { clsStore(job, !cancelled); } catch (e) { clsFault(e); }
      lastClsEnd = Date.now();
      if (review.done) { rebuildReviewRows(); renderReview(); }
      if (cancelled) refreshUi(); else scheduleEngine();   // dibatalkan = job lain sudah menunggu giliran
      return;
    }
    if (cancelled) { refreshUi(); return; }
    if (job.type === 'review') {
      if (!review.active) return;
      if (job.candidateUci) {
        var rec = evalCache[keyAt(job.reviewIndex)];
        // mati di tengah jalan tanpa skor: tandai tetap agar tidak diulang tanpa henti
        if (rec && !rec.terminal && job.found) { rec.playedCandidate = job.found; persistEvalCache(); }
      } else review.best[job.reviewIndex] = mv;
      if (!job.candidateUci) (function () {
        var ri = job.reviewIndex, sc = review.scores[ri], pvr = review.pv && review.pv[ri];
        if (Number.isFinite(sc) && pvr && pvr.length) {
          var lines = review.lines && review.lines[ri] || [], d = Math.min(review.depth || 14, (review.depthAt && review.depthAt[ri]) || review.depth || 14);
          var alternatives = lines.filter(function (x) { return x && x.move && Number.isFinite(x.white) && Math.abs((x.depth || d) - d) <= 1; }).slice(0,4);
          if (!alternatives.length) alternatives = [{ move:mv, white:sc, pv:pvr.slice(0,12), depth:d }];
          alternatives[0] = { move:mv, white:sc, wdl:(lines[0] && lines[0].wdl) || null, pv:pvr.slice(0,12), depth:d };
          var secondLine = alternatives[1] || null;
          cacheMerge(keyAt(ri), { depth:d, best:mv, pv:pvr.slice(0,12), white:sc, wdl:(alternatives[0] && alternatives[0].wdl) || null,
            second:secondLine ? secondLine.white : null, secondMove:secondLine ? secondLine.move : null, alternatives:alternatives,
            done:true, deep:d >= CLS.DEEP_OK });
        }
      })();
      // Langkah yang dimainkan tidak masuk dua varian teratas: cari khusus, sedalam pencarian utamanya.
      var played = review.moves[job.reviewIndex], base = evalCache[keyAt(job.reviewIndex)];
      if (!job.candidateUci && played && base && !base.terminal && !(base.alternatives || []).some(function (x) { return x.move === played; }) &&
          !(base.playedCandidate && base.playedCandidate.move === played && base.playedCandidate.depth >= base.depth - 2)) {
        eng.search(reviewJob(job.reviewIndex, played));
        renderReview();
        return;
      }
      review.index = job.reviewIndex + 1;
      var n = job.reviewIndex - 1;
      if (n >= 0) {
        review.rows[n] = reviewRowFor(n);
        renderBoard(); renderMoves();
      }
      review.index = nextReviewIndex(review.index);
      if (review.index <= review.moves.length) eng.search(reviewJob(review.index));
      else finishReview();
      renderReview();
      return;
    }
    if (job.type === 'play') {
      var stale = job.moves.length !== game.index || game.index !== game.moves.length;
      if (!stale && mv && mv !== '(none)') {
        var m = game.pos.parseUci(job.bot ? botChoose(job, mv) : mv) || game.pos.parseUci(mv);
        if (m) { playMove(m, 'move-opponent'); if (premove) setTimeout(runPremove, 120); return; }
      }
    } else if (job.type === 'analyze') {
      if (an.job === job) an.done = true;
      scheduleLines();
      // Batas depth/waktu tercapai: hasil dan panah tetap ditampilkan (tidak diulang tanpa henti).
      // Antrean klasifikasi boleh memakai mesin sekarang; tombol Live Analysis memulai ulang bila perlu.
      clsKick();
    }
    refreshUi();
  }

  /* ----------------------------------------------------------- nama pembukaan (ECO) */
  var lastOpeningName = '';
  function openingAt(n) {       // pembukaan bernama terdalam pada posisi ke-n atau sebelumnya
    var O = window.OPENINGS;
    if (!O) return null;
    for (var i = Math.min(n, game.moves.length, 60); i >= 1; i--) {
      var o = O[keyAt(i)];
      if (o) return { eco: o[0], name: o[1], ply: i };
    }
    return null;
  }
  function renderOpening(announce) {
    var el = $('#openingName');
    if (!el) return;
    var o = openingAt(game.index);
    el.textContent = '';
    if (o) {
      el.appendChild(h('span', 'eco', o.eco));
      el.appendChild(document.createTextNode(o.name));
    }
    el.classList.toggle('has', !!o);
    el.title = o ? 'ECO ' + o.eco : '';
    if (o && announce && o.name !== lastOpeningName) toast(o.name, 3400);
    lastOpeningName = o ? o.name : '';
  }

  var restTimer = null, engineTimer = null;
  function syncBotUi() {
    document.body.classList.toggle('botgame', botPlaying());
    var over = !!curBot() && !botPlaying() && game.index === game.moves.length;
    if (over) saveCurrent();
    var b = $('#bBotReview');
    if (b) b.hidden = !over;
    if (window.AXHome && window.AXHome.gameTick) window.AXHome.gameTick(botInfo(over));
  }
  function botInfo(over) {
    var bot = curBot(); if (!bot) return { bot: false };
    var last = game.index ? game.moves[game.index - 1] : null, st = game.status(), res = timeLoss || (agreedDraw ? '1/2-1/2' : st && st.result);
    var me = userColorValue(), outcome = res === '1/2-1/2' ? 'draw' : (res === '1-0') === (me === 0) ? 'win' : 'loss';
    return { bot: true, botName: bot.name, ply: game.index, total: game.moves.length, over: over, outcome: outcome, key: game.moves.map(function (m) { return m.uci; }).join(),
      check: !!last && game.pos.inCheck(), capture: !!last && last.san.indexOf('x') >= 0, myTurn: game.pos.turn === me,
      opening: game.index >= 3 && game.index <= 6 ? $('#openingName').textContent : '' };
  }
  function saveCurrent() { if (window.AXHome && game.moves.length) window.AXHome.saveEntry(snapshot()); }
  function snapshot() {
    var st = game.status(), bot = curBot(), names = { white: reviewPlayers.white, black: reviewPlayers.black };
    if (bot) { var me = tr('You'); names = S.play.color === 'w' ? { white: me, black: bot.name } : { white: bot.name, black: me }; }
    var res = '*';
    if (st) res = game.pos.inCheck() && !game.pos.legalMoves().length ? (game.pos.turn === 0 ? '0-1' : '1-0') : '1/2-1/2';
    else if (game.headers && game.headers.Result) res = game.headers.Result;
    if (timeLoss) res = timeLoss; else if (agreedDraw) res = '1/2-1/2';
    var e = { fen: game.startFen, moves: game.uciMoves(game.moves.length), white: names.white, black: names.black, result: res };
    if (bot) e.me = S.play.color;
    if (review.done) {
      var acc = [0, 1].map(function (color) {
        var a = review.rows.filter(function (r) { return Number.isFinite(r.lossWp) && game.positionAt(r.index).turn === color; });
        return a.length ? (a.reduce(function (x, r) { return x + 100 * Math.exp(-0.065 * r.lossWp); }, 0) / a.length).toFixed(1) : '—';
      });
      e.accuracy = acc.join(' / ');
    }
    return e;
  }
  function afterChange() {
    if (review.active) { review.active = false; if (eng) eng.stop(); }
    if (review.done && (review.fen !== game.startFen || review.moves.join(' ') !== game.uciMoves(game.moves.length).join(' '))) {
      review = { active: false, done: false, index: 0, scores: [], secondScores: [], best: [], rows: [], moves: [], fen: '', depth: 14, lines: [] };
    }
    selected = -1; selMoves = [];
    saveGame();
    an = freshAn();
    syncBotUi();
    // Nilai yang sudah ada di cache (mis. dari Live Analysis posisi sebelumnya) langsung dipakai.
    regradeAll();
    renderBoard();
    var rest = function () {
      renderMoves(); renderStatus(); renderLines(); renderArrows();
      renderOpening(game.index > 0 && game.index === game.moves.length); updateGraphCursor();
    };
    var animating = boardAnimating();
    // Bila papan sedang beranimasi: gambar daftar/panah satu frame sesudahnya, dan mulai mesin (CPU berat)
    // setelah animasi selesai. Pemanggilan beruntun (autoplay, ketuk cepat) digabung, hanya yang terakhir jalan.
    clearTimeout(restTimer); clearTimeout(engineTimer);
    if (animating) {
      restTimer = setTimeout(rest, 40);
      engineTimer = setTimeout(function () { whenBoardIdle(scheduleEngine); }, 40);
      return;
    }
    rest();
    // Live Analysis posisi baru selalu dijadwalkan lebih dulu. Antrean klasifikasi baru boleh jalan
    // setelah Live Analysis matang (lihat scheduleEngine/clsKick) - tidak pernah menggantikannya.
    scheduleEngine();
  }

  /* ----------------------------------------------------------- navigasi */
  function stopAutoplay(){if(autoplayTimer!==null){clearInterval(autoplayTimer);autoplayTimer=null;}autoplay=false;var b=$('#bPlay');if(b){b.textContent='▶';b.title=tr('Autoplay');b.classList.remove('playing');}}
  // Suara untuk langkah ke-game.index (posisi sekarang = sesudah langkah itu).
  function sfxAtCurrent() {
    if (game.index <= 0) return null;
    var h = game.moves[game.index - 1];
    if (!h) return null;
    // Riwayat hanya menyimpan {uci, san, fen}; jenis langkah dibaca dari SAN: x = tangkap, O-O = rokade, = = promosi.
    var m = { promo: /=/.test(h.san) ? 1 : 0, flags: (/^O-O/.test(h.san) ? C.F_OO : 0) | (/x/.test(h.san) ? C.F_CAP : 0) };
    return moveSfxFor(m, game.index % 2 === 1 ? game.start.turn : 1 - game.start.turn);
  }
  function soundForHistoryMove() { var l = sfxAtCurrent(); if (l) playSfxList(l); }
  function stepAutoplay(){if(game.index>=game.moves.length){stopAutoplay();return;}game.goto(game.index+1);soundForHistoryMove();afterChange();if(game.index>=game.moves.length)stopAutoplay();}
  function toggleAutoplay(){if(autoplay){stopAutoplay();return;}if(game.index>=game.moves.length)game.goto(0);autoplay=true;var b=$('#bPlay');b.textContent='Ⅱ';b.title=tr('Pause');b.classList.add('playing');afterChange();autoplayTimer=setInterval(stepAutoplay,850);}
  $('#bStart').onclick = function () { stopAutoplay(); game.goto(0); afterChange(); };
  // ← memainkan suara langkah yang DIBATALKAN (jenisnya: tangkap, rokade, skak, ...); → memainkan suara langkah yang baru ditampilkan.
  $('#bPrev').onclick = function () { stopAutoplay(); var l = sfxAtCurrent(); game.goto(game.index - 1); if (l) playSfxList(l); afterChange(); };
  $('#bPlay').onclick = toggleAutoplay;
  $('#bNext').onclick = function () { stopAutoplay(); var before = game.index; game.goto(game.index + 1); if (game.index !== before) soundForHistoryMove(); afterChange(); };
  $('#bEnd').onclick = function () { stopAutoplay(); game.goto(game.moves.length); afterChange(); };
  $('#bFlip').onclick = function () { S.flip = !S.flip; saveSettings(); layoutBoard(); renderBoard(); renderStatus(); renderLines(); renderArrows(); };
  $('#bSound').onclick = function () { S.soundEnabled = S.soundEnabled === false; saveSettings(); this.textContent = S.soundEnabled ? '🔊' : '🔇'; this.title = S.soundEnabled ? tr('Mute') : tr('Unmute'); if(S.soundEnabled)playSound('move-self'); };
  $('#bSound').textContent = S.soundEnabled === false ? '🔇' : '🔊';

  $('#bAnalyze').onclick = function () {
    if (!engineReady) { toast(tr('The Stockfish engine is not ready. Wait until it finishes loading.')); return; }
    // Jika pencarian sebelumnya sudah selesai tetapi status masih Aktif,
    // tombol memulai ulang analisis, bukan justru mematikannya.
    var stalled = analyzing && (!an.job || an.done);
    if (review.active) {
      review.active = false;
      if (eng) eng.stop();
      renderReview();
    }
    if (stalled) { analyzing = true; an = freshAn(); }
    else analyzing = !analyzing;
    S.liveAnalysis = analyzing;
    saveSettings();
    if (analyzing) an = freshAn();
    scheduleEngine();
    renderLines();
  };

  $('#bReview').onclick = startReview;
  $('#reviewDepth').value = String(S.reviewDepth || 14);
  $('#reviewDepth').onchange = function () { S.reviewDepth = clamp(Number(this.value) || 14, 8, 30); saveSettings(); };

  function newGame(fen) {
    try { game = new C.Game(fen || C.START_FEN); } catch (e) { toast(tr('Invalid FEN: {m}', { m: trm(e.message) }), 3600); return false; }
    paused = false; S.play.on = false;

    // Buang seluruh hasil dari permainan sebelumnya agar tidak ada badge,
    // klasifikasi, atau laporan lama yang terbawa ke papan baru.
    moveGrades = Object.create(null); evalCache = Object.create(null); clsAttempts = Object.create(null); termChecked = Object.create(null);
    lastOpeningName = '';
    if (clsTimer) { clearTimeout(clsTimer); clsTimer = 0; }
    review = { active: false, done: false, index: 0, scores: [], secondScores: [], best: [], rows: [], moves: [], fen: '', depth: 14 , lines: [] };
    reviewPlayers = { white: 'White', black: 'Black' };
    S.play.bot = null; document.body.classList.remove('botgame');
    an = freshAn();

    selected = -1; selMoves = []; drag = null; promoPending = null; premove = null; premoveSel = -1; agreedDraw = false; timeLoss = null;
    $('#reviewResults').textContent = '';
    if (eng) { eng.stop(); eng.newGame(); }
    if (S.play.on) S.flip = S.play.color === 'b';
    saveSettings(); layoutBoard();
    afterChange();
    return true;
  }


  function importPgnText(raw) {
    var text = String(raw || ''), headers = {}, hm, re = /^\s*\[([A-Za-z0-9_]+)\s+"([^"]*)"\]\s*$/gm;
    while ((hm = re.exec(text))) headers[hm[1]] = hm[2];
    var fen = headers.SetUp === '1' && headers.FEN ? headers.FEN : C.START_FEN;
    var g = new C.Game(fen); g.headers = headers;
    text = text.replace(/^\s*\[[^\]]*\]\s*$/gm, '');
    text = text.replace(/\{[^}]*\}/g, ' ').replace(/;[^\r\n]*/g, ' ');
    // Buang variasi berkurung, termasuk variasi bersarang.
    var out = '', depth = 0;
    for (var i = 0; i < text.length; i++) {
      if (text[i] === '(') { depth++; continue; }
      if (text[i] === ')') { depth = Math.max(0, depth - 1); continue; }
      if (!depth) out += text[i];
    }
    var tokens = out.replace(/\$\d+/g, ' ').replace(/\r?\n/g, ' ').trim().split(/\s+/);
    for (var ti = 0; ti < tokens.length; ti++) {
      var tok = tokens[ti];
      if (!tok || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok) || /^e\.p\.?$/i.test(tok)) continue;
      tok = tok.replace(/^\d+\.(?:\.\.)?/, '');
      if (!tok || /^\.+$/.test(tok)) continue;
      tok = tok.replace(/[!?]+$/g, '').replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O');
      var legal = g.pos.legalMoves(), target = tok.replace(/[+#]+$/g, '');
      var found = null;
      for (var mi = 0; mi < legal.length; mi++) {
        var san = g.pos.san(legal[mi], legal);
        if (san.replace(/[+#]+$/g, '') === target) { found = legal[mi]; break; }
      }
      if (!found) throw new Error(tr('Unrecognized PGN move at ply {n}: {t}', { n: g.moves.length + 1, t: tok }));
      g.play(found);
    }
    if (!g.moves.length) throw new Error(tr('The PGN contains no readable moves.'));
    return g;
  }

  function copyText(t) {
    if (A && A.copy) { A.copy(t); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast(tr('Copied')); }, function () { toast(tr('Copy failed')); });
  }
  function pasteText(cb) {
    if (A && A.paste) { cb(String(A.paste() || '')); return; }
    if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(cb, function () { cb(''); });
    else cb('');
  }

  // Papan Baru = setelan awal INSTAN. Catatan: WebView Android tanpa WebChromeClient membuat
  // window.confirm() selalu mengembalikan false tanpa menampilkan dialog, sehingga tombol ini dulu
  // tidak berbuat apa-apa bila sudah ada langkah. Karena itu tidak memakai confirm lagi.
  // ---- Bahasa: English / Bahasa Indonesia
  function applyLanguage(l, persist) {
    I18N.setLang(l);
    if (persist) store.set('lang', I18N.getLang());
    I18N.applyDom();
    $('#langSel').value = I18N.getLang();
    var bs = $('#bSound'); if (bs) bs.title = tr(S.soundEnabled === false ? 'Unmute' : 'Mute');
    var bp = $('#bPlay'); if (bp) bp.title = tr(autoplay ? 'Pause' : 'Autoplay');
    refreshChip(); renderStatus(); renderMoves(); renderLines(); renderReview(); renderEngineSettings();
    if (window.AXHome) window.AXHome.render();
    if (!A) $('#engVersion').textContent = tr('opened in a browser');
  }
  $('#langSel').value = I18N.getLang();
  $('#langSel').onchange = function () { applyLanguage(this.value, true); toast(tr('Language: English')); };
  if (I18N.getLang() !== 'en') I18N.applyDom();

  // Tombol Jendela Float (dulu tombol biru melayang yang menutupi header). Sekarang ada di tab Pengaturan.
  if (FLOAT) $('#bFloat').hidden = true;
  $('#bFloat').onclick = function () {
    if (A && A.openFloat) A.openFloat();
    else toast(tr('The floating window is only available in the Android app'));
  };
  $('#bNew').onclick = function () {
    saveCurrent(); if (newGame()) { soundStart(); toast(tr('New board: back to the starting position')); }
  };
  $('#bDraw').onclick = offerDraw;
  $('#bTakeback').onclick = function () {
    if (!game.moves.length) return;
    var back = botPlaying() && game.pos.turn === userColorValue() ? 2 : 1;
    game.goto(Math.max(0, game.moves.length - back));
    game.moves.length = game.index;
    afterChange();
  };
  function loadPositionText() {
    var type = $('#positionType').value, raw = $('#positionText').value.trim();
    if (!raw) { toast(tr('Paste PGN or FEN text first')); return; }
    try {
      if (type === 'fen') { if (newGame(raw)) { soundStart(); toast(tr('FEN loaded')); } }
      else {
        var imported = importPgnText(raw); game = imported;
        reviewPlayers = { white: imported.headers && imported.headers.White || 'White',
          black: imported.headers && imported.headers.Black || 'Black' };
        game.goto(game.moves.length);
        review = { active:false, done:false, index:0, scores:[], best:[], rows:[], moves:[], fen:'', depth:14 , lines:[] };
        if (eng) { eng.stop(); eng.newGame(); } afterChange();
        toast(tr('PGN loaded · {n} moves', { n: game.moves.length }));
      }
    } catch (e) { toast(tr('Invalid {k}: {m}', { k: type === 'fen' ? 'FEN' : 'PGN', m: trm(e.message) }), 4200); }
  }
  function exportPositionText() { $('#positionText').value = $('#positionType').value === 'fen' ? game.pos.fen() : game.pgn(); }
  $('#bLoadText').onclick = loadPositionText;
  $('#bExportText').onclick = exportPositionText;
  $('#bCopyText').onclick = function () { copyText($('#positionText').value || ($('#positionType').value === 'fen' ? game.pos.fen() : game.pgn())); };
  $('#bCopyFen').onclick = function () { $('#positionType').value='fen'; exportPositionText(); copyText($('#positionText').value); };
  $('#bPasteFen').onclick = function () { $('#positionType').value='fen'; loadPositionText(); };
  $('#bCopyPgn').onclick = function () { $('#positionType').value='pgn'; exportPositionText(); copyText($('#positionText').value); };
  $('#bImportPgn').onclick = function () { $('#positionType').value='pgn'; loadPositionText(); };
  $('#bSharePgn').onclick = function () { if (A && A.share) A.share(game.pgn()); else copyText(game.pgn()); };

  function addManualMoves() {
    var raw = $('#manualMove').value.trim(); if (!raw) return;
    var tokens = raw.split(/[\s,]+/).filter(Boolean), added = 0, candidate = new C.Game(game.startFen);
    try {
      for (var replay=0; replay<game.index; replay++) { var prior=candidate.pos.parseUci(game.moves[replay].uci); if (!prior) throw new Error(tr('The current move history is corrupted')); candidate.play(prior); }
      for (var i=0;i<tokens.length;i++) {
        var tok=tokens[i].replace(/^\d+\.(?:\.\.)?/, '').replace(/[!?+#]+$/g,''); if (!tok) continue;
        var legal=candidate.pos.legalMoves(), move=null;
        if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(tok)) move=candidate.pos.parseUci(tok.toLowerCase(),legal);
        if (!move) { var target=tok.replace(/0-0-0/g,'O-O-O').replace(/0-0/g,'O-O');
          for(var j=0;j<legal.length;j++) if(candidate.pos.san(legal[j],legal).replace(/[+#]+$/g,'')===target){move=legal[j];break;}
        }
        if (!move) throw new Error(tr('Illegal or unrecognized move: {t}', { t: tok }));
        candidate.play(move); added++;
      }
      if (!added) throw new Error(tr('No moves recognized'));
      game = candidate; $('#manualMove').value=''; afterChange(); toast(tr('{n} moves added', { n: added }));
    } catch(e) { toast(trm(e.message),3800); }
  }
  $('#bAddMove').onclick = addManualMoves;
  $('#manualMove').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();addManualMoves();}});

  /* ---------------------------------------------------------------- tab */
  Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
    b.onclick = function () {
      Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (x) { x.classList.toggle('on', x === b); });
      Array.prototype.forEach.call(document.querySelectorAll('.tabbody'), function (x) { x.classList.toggle('on', x.id === 'tab-' + b.dataset.tab); });
      if (b.dataset.tab === 'console') { renderConsole(true); }
      if (b.dataset.tab === 'engine') renderEngineSettings();
    };
  });

  /* ------------------------------------------------- pengaturan mesin UI */
  var HIDDEN_OPTS = { 'Debug Log File': 1, 'NumaPolicy': 1, 'EvalFile': 1, 'Threads': 1, 'Hash': 1, 'MultiPV': 1, 'Skill Level': 1,
    'UCI_LimitStrength': 1, 'UCI_Elo': 1, 'UCI_Chess960': 1, 'Ponder': 1 };

  function field(label, hint, control) {
    var f = h('div', 'field'), l = h('label');
    l.appendChild(document.createTextNode(label));
    if (hint) l.appendChild(h('span', 'hint', hint));
    f.appendChild(l); f.appendChild(control);
    return f;
  }
  function mkSwitch(on, cb) {
    var w = h('span', 'sw'), i = h('input'); i.type = 'checkbox'; i.checked = !!on;
    i.onchange = function () { cb(i.checked); };
    w.appendChild(i); w.appendChild(h('i'));
    return w;
  }
  function mkSelect(options, value, cb) {
    var s = h('select');
    options.forEach(function (o) {
      var op = h('option', '', o[1]); op.value = String(o[0]); if (String(o[0]) === String(value)) op.selected = true; s.appendChild(op);
    });
    s.onchange = function () { cb(s.value); };
    return s;
  }
  function mkNumber(value, min, max, cb) {
    var i = h('input'); i.type = 'number'; i.value = value; i.min = min; i.max = max; i.inputMode = 'numeric';
    i.onchange = function () { var v = clamp(Number(i.value) || min, min, max); i.value = v; cb(v); };
    return i;
  }
  function mkRange(value, min, max, step, fmt, cb) {
    var box = h('span', 'row'), r = h('input'), v = h('span', 'val', fmt(value));
    r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = value;
    r.oninput = function () { v.textContent = fmt(Number(r.value)); };
    r.onchange = function () { cb(Number(r.value)); };
    box.style.flex = '1.6'; r.style.flex = '1';
    box.appendChild(r); box.appendChild(v);
    return box;
  }
  function section(title) { var s = h('div', 'sect'); s.appendChild(h('h3', '', title)); return s; }

  function applyEngineOptions() {
    if (!eng) return;
    var o = {}, k;
    for (k in S.opts) o[k] = S.opts[k];
    o.Threads = S.threads; o.Hash = S.hash;
    eng.setOptions(o);
  }
  function settingChanged(restart) {
    saveSettings(); applyEngineOptions();
    if (restart) { an = freshAn(); scheduleEngine(); renderLines(); renderArrows(); }
  }

  function renderEngineSettings() {
    var root = $('#engineSettings'), scrollTop = $('#tab-engine').scrollTop;
    root.textContent = '';
    var sA = section(tr('Analysis'));
    sA.appendChild(field(tr('Number of lines (MultiPV)'), tr('Best variations shown at once'),
      mkRange(S.multipv, 1, 10, 1, String, function (v) { S.multipv = v; settingChanged(true); })));
    sA.appendChild(field(tr('Analysis limit'), tr('Stops by itself when the limit is reached'),
      mkSelect([['inf', tr('No limit')], ['depth', 'Depth'], ['time', tr('Time (seconds)')]], S.limitMode, function (v) { S.limitMode = v; settingChanged(true); renderEngineSettings(); })));
    if (S.limitMode === 'depth') sA.appendChild(field('Depth', null, mkNumber(S.limitDepth, 1, 99, function (v) { S.limitDepth = v; settingChanged(true); })));
    if (S.limitMode === 'time') sA.appendChild(field(tr('Seconds per position'), null, mkNumber(S.limitTime, 1, 3600, function (v) { S.limitTime = v; settingChanged(true); })));
    sA.appendChild(field('Thread', tr('This phone has {n} cores. Too many will make it hot.', { n: cores }),
      mkRange(S.threads, 1, cores, 1, String, function (v) { S.threads = v; settingChanged(true); })));
    sA.appendChild(field(tr('Hash memory'), tr('Too large may make the system close the app'),
      mkSelect([[16, '16 MB'], [32, '32 MB'], [64, '64 MB'], [128, '128 MB'], [256, '256 MB'], [512, '512 MB'], [1024, '1 GB']], S.hash, function (v) { S.hash = Number(v); settingChanged(true); })));
    root.appendChild(sA);

    var sP = section(tr('Play against the engine')); sP.id = 'sectPlay';
    sP.appendChild(field(tr('Enable'), tr('The engine replies to each of your moves'), mkSwitch(S.play.on, function (v) {
      S.play.on = v; S.play.bot = null; syncBotUi(); if (v) { S.flip = S.play.color === 'b'; layoutBoard(); agreedDraw = false; premove = null; resetClock(); soundStart(); } saveSettings(); renderBoard(); scheduleEngine(); renderEngineSettings();
    })));
    sP.appendChild(field(tr('Clock'), tr('Plays a warning sound at 10 seconds'), mkSelect([[0, tr('Off')], [1, '1 min'], [3, '3 min'], [5, '5 min'], [10, '10 min'], [15, '15 min']], S.play.clock || 0, function (v) { S.play.clock = Number(v); saveSettings(); resetClock(); })));
    sP.appendChild(field(tr('You play as'), null, mkSelect([['w', tr('White')], ['b', tr('Black')]], S.play.color, function (v) {
      S.play.color = v; S.flip = v === 'b'; saveSettings(); layoutBoard(); renderBoard(); scheduleEngine();
    })));
    sP.appendChild(field(tr('Limit strength (Elo)'), tr('Off = use the Skill Level below'), mkSwitch(S.play.limitStrength, function (v) {
      S.play.limitStrength = v; saveSettings(); renderEngineSettings(); scheduleEngine();
    })));
    var eo = eng && eng.options['UCI_Elo'], emin = eo ? eo.min : 1320, emax = eo ? eo.max : 3190;
    if (S.play.limitStrength) sP.appendChild(field(tr('Engine Elo'), null, mkRange(clamp(S.play.elo, emin, emax), emin, emax, 10, String, function (v) { S.play.elo = v; saveSettings(); scheduleEngine(); })));
    else sP.appendChild(field('Skill Level (0–20)', null, mkRange(S.play.skill, 0, 20, 1, String, function (v) { S.play.skill = v; saveSettings(); scheduleEngine(); })));
    sP.appendChild(field(tr('Engine thinks'), null, mkSelect([['time', tr('By time')], ['depth', tr('By depth')]], S.play.mode, function (v) { S.play.mode = v; saveSettings(); renderEngineSettings(); })));
    if (S.play.mode === 'time') sP.appendChild(field(tr('Milliseconds per move'), null, mkNumber(S.play.time, 100, 120000, function (v) { S.play.time = v; saveSettings(); })));
    else sP.appendChild(field(tr('Depth per move'), null, mkNumber(S.play.depth, 1, 60, function (v) { S.play.depth = v; saveSettings(); })));
    sP.appendChild(h('div', 'small muted', tr('Strength settings only apply when the engine plays. Analysis always uses full strength.')));
    sP.lastChild.style.padding = '4px 0 10px';
    root.appendChild(sP);

    var sN = section(tr('NNUE network (evaluation brain)'));
    nets.forEach(function (n) {
      var r = h('div', 'netrow');
      r.appendChild(h('div', 'nm', n.name + '  ·  ' + (n.size / 1048576).toFixed(0) + ' MB' + (n.isDefault ? tr('  ·  built-in') : '')));
      if (n.active) r.appendChild(h('span', 'chip ok', tr('active')));
      else {
        var use = h('button', '', tr('Use')); use.onclick = function () { useNet(n.name); }; r.appendChild(use);
        if (!n.isDefault) { var del = h('button', '', tr('Delete')); del.onclick = function () { deleteNet(n.name); }; r.appendChild(del); }
      }
      sN.appendChild(r);
    });
    if (!nets.length) sN.appendChild(h('div', 'small muted', A ? tr('No networks yet.') : tr('Only available in the Android app.')));
    var imp = h('button', '', tr('Import .nnue file…')); imp.style.margin = '10px 0 12px'; imp.disabled = !A;
    imp.onclick = function () { A.importNet(); };
    sN.appendChild(imp);
    sN.appendChild(h('div', 'small muted', tr('Only networks compatible with Stockfish 19 can be used. An incompatible network will make the engine stop; the app then goes back to the built-in network when reopened.')));
    sN.lastChild.style.padding = '0 0 10px';
    root.appendChild(sN);

    var sV = section(tr('Display'));
    sV.appendChild(field('Move Classification', tr('Automatically grades every move · game review compares the two best lines with the move played, Brilliant/Great/Blunder verified at depth 18'), mkSwitch(S.moveClassification !== false, function (v) {
      S.moveClassification = v; saveSettings();
      if (v) regradeAll();
      scheduleEngine();
      renderBoard();
    })));
    sV.appendChild(field(tr('Sound effect volume'), tr('Set the sound effect loudness (0–100%)'), mkRange(clamp(Number(S.soundVolume==null?62:S.soundVolume),0,100), 0, 100, 1, function(v){return v+'%';}, function(v){S.soundVolume=v;saveSettings();} )));
    sV.appendChild(field(tr('Piece move animation'), tr('Turn the animation of moves, captures, castling and promotion on or off.'), mkSwitch(S.animate !== false, function(v){S.animate=v;saveSettings();} )));
    sV.appendChild(field(tr('Animation speed'), tr('Fast, normal or slow.'), mkSelect([['fast',tr('Fast')],['normal','Normal'],['slow',tr('Slow')]], S.animSpeed || 'normal', function(v){S.animSpeed=v;saveSettings();} )));
    sV.appendChild(field(tr('Move arrows'), null, mkSwitch(S.arrows, function (v) { S.arrows = v; saveSettings(); renderArrows(); })));
    sV.appendChild(field(tr('My point of view'), tr('Bottom side of the board = you: green arrow = suggestion for you, red arrow = expected opponent reply. Flip the board to play as Black. Scores always read + for White, − for Black.'), mkSwitch(povOn(), function (v) { S.userPov = v; saveSettings(); renderStatus(); renderLines(); renderArrows(); })));
    sV.appendChild(field(tr('Arrow mode'), tr('Top Continuation = the next best move · Top Alternative = the best move in the previous position'), mkSelect([['continuation',tr('Top Continuation')],['alternative',tr('Top Alternative')]], S.arrowMode, function(v){S.arrowMode=v;settingChanged(true);})));
    sV.appendChild(field(tr('Hide Brilliant'), tr('Only hides the badge, not the evaluation'), mkSwitch(S.hideBrilliant, function(v){S.hideBrilliant=v;saveSettings();renderBoard();renderReview();})));
    sV.appendChild(field(tr('Hide Great'), tr('Only hides the badge, not the evaluation'), mkSwitch(S.hideGreat, function(v){S.hideGreat=v;saveSettings();renderBoard();renderReview();})));
    sV.appendChild(field(tr('Hide Tricky'), tr('Only hides the badge, not the evaluation'), mkSwitch(S.hideTricky, function(v){S.hideTricky=v;saveSettings();renderBoard();renderReview();})));
    sV.appendChild(field(tr('Hide Book'), tr('Only hides the badge, not the evaluation'), mkSwitch(S.hideBook, function(v){S.hideBook=v;saveSettings();renderBoard();renderReview();})));
    sV.appendChild(field(tr('Board coordinates'), null, mkSwitch(S.coords, function (v) { S.coords = v; saveSettings(); layoutBoard(); renderBoard(); })));
    sV.appendChild(h('div','small muted',tr('Pieces use the images from the asset pack you provided.')));
    root.appendChild(sV);

    // Semua opsi UCI yang dilaporkan mesin
    var det = h('details', 'sect'), sum = h('summary', '', tr('All UCI options (advanced)'));
    det.appendChild(sum);
    var any = false;
    if (eng) eng.order.forEach(function (name) {
      if (HIDDEN_OPTS[name]) return;
      var o = eng.options[name]; any = true;
      var cur = S.opts[name] !== undefined ? S.opts[name] : o.def, ctl;
      if (o.type === 'check') ctl = mkSwitch(cur === 'true', function (v) { S.opts[name] = String(v); settingChanged(true); });
      else if (o.type === 'spin') ctl = mkNumber(cur, o.min, o.max, function (v) { S.opts[name] = String(v); settingChanged(true); });
      else if (o.type === 'combo') ctl = mkSelect(o.vars.map(function (v) { return [v, v]; }), cur, function (v) { S.opts[name] = v; settingChanged(true); });
      else if (o.type === 'button') { ctl = h('button', '', tr('Run')); ctl.onclick = function () { eng.pressButton(name); toast(tr('{n} executed', { n: name })); }; }
      else {
        ctl = h('input'); ctl.type = 'text'; ctl.value = cur; ctl.setAttribute('autocapitalize', 'off');
        ctl.onchange = function () { S.opts[name] = ctl.value; settingChanged(true); };
      }
      det.appendChild(field(name, o.type + (o.type === 'spin' ? ' (' + o.min + '–' + o.max + ')' : ''), ctl));
    });
    if (!any) det.appendChild(h('div', 'small muted', tr('Options appear once the engine is ready.')));
    var rst = h('button', '', tr('Reset advanced options to default')); rst.style.margin = '8px 0 12px';
    rst.onclick = function () {
      var o = {};
      Object.keys(S.opts).forEach(function (k) { if (eng.options[k]) o[k] = eng.options[k].def; });
      S.opts = {}; saveSettings(); eng.setOptions(o); renderEngineSettings(); toast(tr('Options restored')); scheduleEngine();
    };
    det.appendChild(rst);
    root.appendChild(det);
    $('#tab-engine').scrollTop = scrollTop;
  }

  /* ------------------------------------------------------- jaringan NNUE */
  function refreshNets() {
    if (!A) return;
    try { nets = JSON.parse(A.nets()); } catch (e) { nets = []; }
  }
  function useNet(name) {
    if (!eng || !engineReady) { toast(tr('Wait for the engine to be ready')); return; }
    var r;
    try { r = JSON.parse(A.useNet(name)); } catch (e) { toast(tr('Could not select the network')); return; }
    if (!r || !r.path) { toast(tr('Network not found')); return; }
    toast(tr('Loading network…'), 4000);
    engineReady = false;
    eng.loadNet(r.path, function () {
      engineReady = true;
      evalCache = Object.create(null); clsAttempts = Object.create(null); moveGrades = Object.create(null);
      store.set(CACHE_STORE_KEY, {});   // network NNUE berbeda = cache evaluasi berbeda
      A.netOk();
      refreshNets(); renderEngineSettings();
      toast(tr('Active network: {n}', { n: name }));
      scheduleEngine(); refreshUi();
    });
  }
  // Dialog konfirmasi di dalam halaman (window.confirm tidak berfungsi di WebView ini).
  function askConfirm(msg, onYes) {
    var ov = h('div'), box = h('div'), row = h('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:24px';
    box.style.cssText = 'background:#23262e;color:#fff;border-radius:14px;padding:18px;max-width:340px;width:100%;font-size:15px;line-height:1.4';
    row.style.cssText = 'display:flex;gap:10px;justify-content:flex-end;margin-top:16px';
    box.appendChild(h('div', '', msg));
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    var no = h('button', '', tr('Cancel')), yes = h('button', 'primary', tr('Delete'));
    no.onclick = close; yes.onclick = function () { close(); onYes(); };
    row.appendChild(no); row.appendChild(yes); box.appendChild(row); ov.appendChild(box);
    ov.onclick = function (e) { if (e.target === ov) close(); };
    document.body.appendChild(ov);
  }
  function deleteNet(name) {
    askConfirm(tr('Delete {n}?', { n: name }), function () { A.deleteNet(name); refreshNets(); renderEngineSettings(); });
  }
  window.onNetImported = function (res) {
    if (typeof res === 'string') { try { res = JSON.parse(res); } catch (e) { res = {}; } }
    refreshNets(); renderEngineSettings();
    if (res && res.ok) toast(tr('Imported: {n}', { n: res.name })); else toast((res && res.error) || tr('Import cancelled'), 4000);
  };

  /* -------------------------------------------------------------- konsol */
  var conLines = [], conDirty = false;
  function conPush(cls, text) {
    conLines.push({ cls: cls, text: text });
    if (conLines.length > 300) conLines.splice(0, conLines.length - 300);
    if (!conDirty) { conDirty = true; raf(function () { conDirty = false; if ($('#tab-console').classList.contains('on')) renderConsole(); }); }
  }
  function renderConsole(force) {
    var box = $('#conLog');
    var atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 24 || force;
    box.textContent = '';
    var frag = document.createDocumentFragment();
    conLines.forEach(function (l) { frag.appendChild(h('div', l.cls, l.text)); });
    box.appendChild(frag);
    if (atEnd) box.scrollTop = box.scrollHeight;
  }
  $('#conForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var inp = $('#conIn'), cmd = inp.value.trim();
    inp.value = '';
    if (!cmd) return;
    if (!eng) { conPush('err', tr('The engine is not available yet.')); return; }
    var err = eng.userCommand(cmd);
    if (err) conPush('err', err);
  });

  /* ----------------------------------------------------- hubungan native */
  function makeController() {
    eng = new U.Controller({ send: function (c) { return A ? A.send(c) : undefined; } }, {
      onLog: function (dir, line) { conPush(dir === '>' ? 'out' : 'in', dir + ' ' + line); },
      onInfo: onInfo,
      onBestMove: onBestMove,
      onState: function () { refreshUi(); },
      onOptions: function () { renderEngineSettings(); },
      onFatal: function (msg) {
        engineReady = false;
        setChip('bad', tr('Engine command failed'));
        $('#hint').textContent = msg || tr('Stockfish could not process the request.');
        toast(msg || tr('Stockfish could not process the request.'), 6000);
        renderLines();
      },
      onReady: function () {
        engineReady = true;
        $('#engVersion').textContent = eng.version + (netInfo ? ' · ' + netInfo.name : '');
        applyEngineOptions();
        refreshUi(); renderEngineSettings();
        scheduleEngine();
      }
    });
  }

  var nativeBootFinished = false;
  window.onNativeProgress = function (info) {
    if (typeof info === 'string') { try { info = JSON.parse(info); } catch (e) { info = { stage: info }; } }
    var stage = info && info.stage ? String(info.stage) : tr('Preparing engine…');
    setChip('warn', stage);
    conPush('out', '[startup] ' + stage);
  };
  window.onNativeReady = function (info) {
    nativeBootFinished = true;
    conPush('out', '[startup] Native initialization callback received.');
    if (typeof info === 'string') { try { info = JSON.parse(info); } catch (e) { info = { ok: false, error: tr('Startup data is corrupted') }; } }
    if (!info.ok) { conPush('err', '[startup] ' + (info.error || tr('The engine failed to start.'))); setChip('bad', tr('Engine failed to start')); $('#engVersion').textContent = info.error || ''; $('#hint').textContent = info.error || tr('The engine failed to start.'); return; }
    netInfo = info.net;
    refreshNets();
    if (info.crashedNet) toast(tr('Network "{n}" made the engine stop, so it was deleted. Reverted to the built-in network.', { n: info.crashedNet }), 7000);
    if (!netInfo || !netInfo.path) { setChip('bad', tr('NNUE network missing')); $('#hint').textContent = tr('NNUE network file not found. Import it from the Settings tab.'); return; }
    makeController();
    eng.boot(netInfo.path);
    // Jangan biarkan kegagalan handshake UCI terlihat sebagai loading tanpa batas.
    setTimeout(function () {
      if (!engineReady && eng && eng.state === 'booting') {
        var msg = tr('Stockfish did not respond to the UCI startup handshake within 60 seconds.');
        conPush('err', '[startup] ' + msg);
        setChip('bad', tr('Engine startup timed out'));
        $('#hint').textContent = msg;
      }
    }, 60000);
  };
  window.onEngineLines = function (lines) {
    if (!eng) return;
    for (var i = 0; i < lines.length; i++) eng.handleLine(lines[i]);
  };
  window.onEngineClosed = function () {
    engineReady = false;
    if (eng) eng.engineClosed();
    setChip('bad', tr('Engine stopped'));
    $('#hint').textContent = tr('Engine stopped. If you just changed the NNUE network, close and reopen the app.');
    toast(tr('Engine stopped. Reopen the app.'), 6000);
    renderLines();
  };
  window.onAppPause = function () { paused = true; if (eng && engineReady) eng.stop(); keepAwake(); };
  window.onAppResume = function () { paused = false; if (eng && engineReady) applyEngineOptions(); scheduleEngine(); };

  // Pintu uji (hanya aktif bila halaman menyetel window.__AXTEST = {} sebelum memuat skrip).
  if (window.__AXTEST) window.__AXTEST = { gradeMove: gradeMove, wpOf: wpOf, v3: window.ClassificationV3, v4: window.ClassificationV4, isSacrifice: isSacrifice, game: function () { return game; },
    cache: function () { return evalCache; }, openingAt: openingAt, isBookMove: isBookMove, grades: function () { return moveGrades; }, CLS: CLS, regradeAll: regradeAll, keyAt: keyAt };

  /* ------------------------------------------------------ API untuk home.js */
  function useGame(g, white, black) {
    saveCurrent(); newGame(g.startFen);
    game = g; reviewPlayers = { white: white || 'White', black: black || 'Black' };
    saveGame(); afterChange();
  }
  $('#bBotReview').onclick = function () {
    saveCurrent();
    S.play.on = false; S.play.bot = null; saveSettings(); this.hidden = true; syncBotUi(); renderEngineSettings();
    window.AX.tab('analysis'); startReview();
  };
  function reviewBot() { $('#bBotReview').onclick.call($('#bBotReview')); }
  window.AX = {
    moveArrow: moveArrow,
    reviewBot: reviewBot, openFloat: function () { $('#bFloat').onclick(); }, offerDraw: function () { offerDraw(); }, sound: function (n) { playSound(n); },
    engineReady: function () { return !!engineReady; },
    botName: function () { var b = curBot(); return b ? b.name : ''; }, botId: function () { return curBot() ? S.play.bot : ''; },
    build: function () { return A && A.appBuild ? Number(A.appBuild()) : 0; },
    version: function () { var n = A && A.appBuild ? Number(A.appBuild()) : 0; return n > 1 ? 'build ' + n : 'dev'; },
    openUrl: function (u) { if (A && A.openUrl) A.openUrl(u); else window.open(u, '_blank'); },
    setLanguage: function (l) { applyLanguage(l, true); },
    engineSettings: function () { return { depth: Number($('#reviewDepth').value), multipv: S.multipv, threads: S.threads, hash: S.hash, cores: (A && A.cores && A.cores()) || navigator.hardwareConcurrency || 4 }; },
    setEngine: function (k, v) {
      if (k === 'depth') { var sel = $('#reviewDepth'); sel.value = String(v); if (sel.value !== String(v)) { var o = document.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o); sel.value = String(v); } sel.dispatchEvent(new Event('change')); return; }
      S[k] = v; settingChanged(true); renderEngineSettings();
    },
    paste: pasteText, pgnError: function (t) { try { importPgnText(t); return ''; } catch (e) { return trm(e.message); } },
    store: store, toast: toast, pieceNode: pieceNode, copy: copyText, startReview: startReview, snapshot: snapshot,
    newGame: function (fen) { saveCurrent(); var ok = newGame(fen); if (ok) { S.flip = !!fen && fen.split(' ')[1] === 'b'; saveSettings(); layoutBoard(); renderBoard(); } return ok; },
    moveCount: function () { return game.moves.length; },
    currentFen: function () { return game.pos.fen(); },
    tab: function (name) { var b = document.querySelector('#tabs [data-tab="' + name + '"]'); if (b) b.click(); },
    renderEngine: function () { renderEngineSettings(); }, renderConsole: function () { renderConsole(true); },
    botActive: function () { return botPlaying(); },
    endBot: function () { saveCurrent(); S.play.on = false; S.play.bot = null; saveSettings(); syncBotUi(); resetClock(); renderBoard(); renderStatus(); renderEngineSettings(); scheduleEngine(); },
    startBot: function (b, color, minutes, inc) {
      if (!engineReady) { toast(tr('The engine is still loading')); return false; }
      saveCurrent(); newGame();
      S.play.on = true; S.play.bot = b.id; S.play.color = color; S.play.clock = minutes || 0; S.play.inc = inc || 0; S.flip = color === 'b'; saveSettings();
      layoutBoard(); resetClock(); soundStart(); renderEngineSettings(); afterChange();
      return true;
    },
    loadPgn: function (text) {
      var t = String(text || '').trim();
      if (!t) { toast(tr('Play some moves or import a PGN first')); return false; }
      try {
        var g = importPgnText(t), hd = g.headers || {};
        useGame(g, hd.White, hd.Black); return true;
      } catch (e) { toast(trm(e.message), 3600); return false; }
    },
    loadEntry: function (e) {
      try {
        var g = new C.Game(e.fen);
        e.moves.forEach(function (u) { var m = g.pos.parseUci(u); if (!m) throw new Error(u); g.play(m); });
        useGame(g, e.white, e.black); return true;
      } catch (x) { toast(tr('This saved game cannot be opened')); return false; }
    }
  };

  syncBotUi();

  /* --------------------------------------------------------------- mulai */
  [layoutBoard, renderBoard, renderMoves, renderStatus, renderLines, renderEngineSettings].forEach(function (fn) {
    try { fn(); } catch (e) { try { conPush('err', '[startup] ' + fn.name + ': ' + (e && e.message)); } catch (x) { /* abaikan */ } }
  });
  if (A) {
    setChip('warn', tr('Preparing engine…'));
    conPush('out', '[startup] Requesting native engine initialization.');
    A.init();
    setTimeout(function () {
      if (!nativeBootFinished && !eng) {
        var msg = tr('Android did not finish native engine initialization within 60 seconds. Check the last [startup] entry in Console.');
        conPush('err', '[startup] ' + msg);
        setChip('bad', tr('Engine initialization timed out'));
        $('#hint').textContent = msg;
      }
    }, 60000);
  }
  else { setChip('bad', tr('Preview (no engine)')); $('#engVersion').textContent = tr('opened in a browser'); }
})();