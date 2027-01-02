/*
 * Copyright (C) 2026 GamerAbhiyan — GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 * Scan gambar papan (potong 4 titik, luruskan, periksa) dan lembar impor PGN/FEN di atas papan.
 */
(function () {
  'use strict';
  var C = window.Chess;
  function K() { return window.PxKit; }
  function el() { return K().el.apply(null, arguments); }
  function btn(a, b, c, d) { return K().btn(a, b, c, d); }
  function T(en, id) { return K().T(en, id); }
  function seg(key, items, cur, fn) { return el('div', { class: 'seg' }, items.map(function (it) { return btn(it[0] === cur ? 'on' : '', it[1], function () { fn(it[0]); }, key + '-' + it[0]); })); }
  var fm = { step: 1, img: null, pts: null, angle: 0, flat: null, result: null, unsure: {}, flip: false, sturn: 'w', err: '', busy: false };
  var redraw = function () {}, done = function () {};
  function live() { var h = document.getElementById('home'); return h && !h.hidden && h.classList.contains('v-editor'); }
  function render() { if (live()) redraw(); }
  function pieceName(c) { if (!c) return T('Empty', 'Kosong'); var n = { P: ['pawn', 'pion'], N: ['knight', 'kuda'], B: ['bishop', 'gajah'], R: ['rook', 'benteng'], Q: ['queen', 'menteri'], K: ['king', 'raja'] }[c[1]]; return c[0] === 'w' ? T('White ' + n[0], n[1] + ' putih') : T('Black ' + n[0], n[1] + ' hitam'); }
  function fenFrom(b, turn) {
    var rows = [];
    for (var r = 7; r >= 0; r--) { var s = '', n = 0; for (var f = 0; f < 8; f++) { var p = b[r * 8 + f]; if (!p) { n++; continue; } if (n) { s += n; n = 0; } s += p[0] === 'w' ? p[1] : p[1].toLowerCase(); } rows.push(s + (n || '')); }
    var c = ''; if (b[4] === 'wK') { if (b[7] === 'wR') c += 'K'; if (b[0] === 'wR') c += 'Q'; } if (b[60] === 'bK') { if (b[63] === 'bR') c += 'k'; if (b[56] === 'bR') c += 'q'; }
    return rows.join('/') + ' ' + turn + ' ' + (c || '-') + ' - 0 1';
  }
  function boardError(b, turn) {
    var n = function (c) { return b.filter(function (p) { return p === c; }).length; };
    if (n('wK') !== 1 || n('bK') !== 1) return T('Each colour needs exactly one king.', 'Tiap warna harus punya tepat satu raja.');
    for (var f = 0; f < 8; f++) if (/P$/.test(b[f] || '') || /P$/.test(b[56 + f] || '')) return T('No pawn may stand on rank 1 or 8.', 'Tidak boleh ada pion di baris 1 atau 8.');
    if (['w', 'b'].some(function (c) { return b.filter(function (p) { return p && p[0] === c; }).length > 16; })) return T('A side can have at most 16 pieces.', 'Satu pihak maksimal 16 bidak.');
    try { if (C.Position.fromFen(fenFrom(b, turn === 'w' ? 'b' : 'w')).inCheck()) return T('The side that just moved is in check.', 'Pihak yang baru jalan sedang diskak.'); } catch (e) { return T('This position is not legal.', 'Posisi ini tidak sah.'); }
    return '';
  }
  function footer(main, b, turn) {
    var err = boardError(b, turn), fen = fenFrom(b, turn);
    main.appendChild(el('div', { class: 'fen', id: 'fenOut' }, fen));
    main.appendChild(el('p', { class: err ? 'err' : 'ok', id: 'fenState' }, err || T('Position is valid.', 'Posisi sah.')));
    var copy = btn('info grow', T('Copy FEN', 'Salin FEN'), function () { window.AX.copy(fen); }, 'copyFen');
    var an = btn('primary grow', T('Analyze position', 'Analisis Posisi'), function () { done(fen); }, 'anFen');
    copy.disabled = an.disabled = !!err;
    main.appendChild(el('div', { class: 'row' }, copy, an));
  }
  function board(o) { return K().board(o); }
  function sprite(c) { return K().sprite(c); }
  function sqName(s) { return K().sqName(s); }
/* ---- homografi ---- */
function homography(src, dst) { // 4 titik -> matriks 3x3
  var A = [], b = [], i, j, k;
  for (i = 0; i < 4; i++) { var x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
  for (i = 0; i < 8; i++) { var p = i; for (j = i + 1; j < 8; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; var t = A[i]; A[i] = A[p]; A[p] = t; var tb = b[i]; b[i] = b[p]; b[p] = tb;
    for (j = i + 1; j < 8; j++) { var f = A[j][i] / (A[i][i] || 1e-9); for (k = i; k < 8; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; } }
  var h = new Array(8); for (i = 7; i >= 0; i--) { var s = b[i]; for (k = i + 1; k < 8; k++) s -= A[i][k] * h[k]; h[i] = s / (A[i][i] || 1e-9); }
  h.push(1); return h;
}
function map(h, x, y) { var w = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; }
function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function warp(source, pts, size) { // ambil segi empat pts dari source menjadi persegi size x size
  var out = cv(size, size), g = out.getContext('2d'), d = g.createImageData(size, size), s = source.getContext('2d').getImageData(0, 0, source.width, source.height);
  var h = homography([[0, 0], [size, 0], [size, size], [0, size]], pts);
  for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
    var p = map(h, x + .5, y + .5), sx = p[0] - .5, sy = p[1] - .5, x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0, o = (y * size + x) * 4;
    for (var c = 0; c < 4; c++) { var at = function (ix, iy) { ix = Math.max(0, Math.min(s.width - 1, ix)); iy = Math.max(0, Math.min(s.height - 1, iy)); return s.data[(iy * s.width + ix) * 4 + c]; };
      d.data[o + c] = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy; }
  }
  g.putImageData(d, 0, 0); return out;
}
// Luruskan, lalu geser sudutnya ke garis petak yang terlihat.
function straighten(source, pts) {
  var flat = warp(source, pts, 512), g = window.BoardScan.grid(flat);
  if (!g) return flat;
  var h = homography([[0, 0], [512, 0], [512, 512], [0, 512]], pts);
  return warp(source, [[g.x, g.y], [g.x + g.w, g.y], [g.x + g.w, g.y + g.h], [g.x, g.y + g.h]].map(function (p) { return map(h, p[0], p[1]); }), 512);
}
function bottomLabel(black) { return black ? T('Black is at the bottom', 'Hitam ada di bawah') : T('White is at the bottom', 'Putih ada di bawah'); }
function useImage(canvas, pts) { fm.img = canvas; fm.pts = pts || [[.12, .12], [.88, .12], [.88, .88], [.12, .88]].map(function (p) { return [p[0] * canvas.width, p[1] * canvas.height]; }); fm.angle = 0; fm.step = 2; fm.err = ''; render(); }
function rotated() { var s = fm.img, c = cv(s.width, s.height), g = c.getContext('2d'); g.fillStyle = '#07170f'; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height / 2); g.rotate(fm.angle * Math.PI / 180); g.drawImage(s, -c.width / 2, -c.height / 2); return c; }
function renderScan(main) {
  main.appendChild(el('div', { class: 'steps', 'aria-label': T('Step ', 'Langkah ') + fm.step + '/4' }, [1, 2, 3, 4].map(function (i) { return el('i', { class: i <= fm.step ? 'on' : '' }); })));
  var h = [T('1. Choose an image', '1. Pilih gambar'), T('2. Crop the board only', '2. Potong bagian papan saja'), T('3. Check the straightened board', '3. Periksa papan yang diluruskan'), T('4. Check the result', '4. Periksa hasil')][fm.step - 1];
  main.appendChild(el('h2', null, h));
  if (fm.step === 1) {
    var file = el('input', { type: 'file', accept: 'image/*', id: 'file', hidden: true });
    file.onchange = function () {
      var f = file.files[0]; if (!f) return; var img = new Image();
      img.onload = function () { var k = Math.min(1, 720 / Math.max(img.width, img.height)), c = cv(Math.round(img.width * k), Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); useImage(c); };
      img.onerror = function () { fm.err = T('This file is not a readable image.', 'Berkas ini bukan gambar yang bisa dibaca.'); render(); };
      img.src = URL.createObjectURL(f);
    };
    main.appendChild(el('label', { class: 'drop', for: 'file', tabindex: 0 }, el('div', { style: 'font-size:54px' }, '🖼️'), el('h2', { class: 'gold' }, T('Choose an image file', 'Pilih file gambar')), el('p', { class: 'muted' }, T('A screenshot of a digital board reads best.', 'Screenshot papan digital paling mudah dibaca.')), file));
    if (fm.err) main.appendChild(el('p', { class: 'err' }, fm.err));
  } else if (fm.step === 2) cropStep(main);
  else if (fm.step === 3) {
    var prev = cv(384, 384); prev.style.cssText = 'width:100%;border-radius:16px;display:block'; prev.getContext('2d').drawImage(fm.flat, 0, 0, 384, 384);
    main.appendChild(el('div', { class: 'boardwrap' }, prev));
    if (fm.busy) main.appendChild(el('div', { class: 'card', id: 'scanning' }, el('div', { class: 'spin' }), el('p', { style: 'text-align:center' }, T('Reading 64 squares…', 'Membaca 64 petak…'))));
    else { main.appendChild(btn('primary wide', T('Scan', 'Pindai'), doScan, 'scan')); main.appendChild(btn('wide', T('Back to cropping', 'Kembali memotong'), function () { fm.step = 2; render(); })); }
    if (fm.err) main.appendChild(el('p', { class: 'err' }, fm.err));
  } else resultStep(main);
}
function doScan() {
  fm.busy = true; fm.err = ''; render();
  setTimeout(function () {
    window.BoardScan.readFlat(fm.flat).then(function (list) {
      fm.result = list.board; fm.unsure = list.unsure; fm.flip = window.BoardScan.blackBottom(list.board); fm.busy = false; fm.step = 4; render();
    }).catch(function () { fm.busy = false; fm.err = T('Reading failed. Crop again.', 'Pembacaan gagal. Potong ulang.'); render(); });
  }, 500);
}
function resultStep(main) {
  // fm.result memakai sudut pandang gambar (indeks 0 = kiri bawah gambar).
  var real = fm.flip ? fm.result.slice().reverse() : fm.result, unsure = {};
  Object.keys(fm.unsure).forEach(function (k) { unsure[fm.flip ? 63 - +k : +k] = 'unsure'; });
  var bd = board({ cells: real, flip: fm.flip, cls: unsure, onTap: function (s) { pickPiece(s); } });
  bd.id = 'result';
  var crop = cv(192, 192); crop.getContext('2d').drawImage(fm.flat, 0, 0, 192, 192);
  main.appendChild(el('div', { class: 'pair' }, bd, el('div', null, crop, el('p', { class: 'muted' }, T('Your crop', 'Potongan asli')))));
  var n = Object.keys(fm.unsure).length;
  main.appendChild(el('p', { class: n ? 'gold' : 'ok', id: 'unsure' }, n ? T(n + ' square(s) marked yellow need checking. Tap to fix.', n + ' petak kuning perlu diperiksa. Ketuk untuk memperbaiki.') : T('No doubtful squares. Tap any square to change it.', 'Tidak ada petak ragu. Ketuk petak untuk mengubah.')));
  var turnBoard = btn('flip', '⟲', function () { fm.flip = !fm.flip; render(); }, 'flipBoard');
  turnBoard.setAttribute('aria-label', T('Flip board', 'Balik papan'));
  main.appendChild(el('div', { class: 'row orient' }, turnBoard, el('span', { id: 'orient' }, bottomLabel(fm.flip))));
  main.appendChild(seg('turn', [['w', T('White to move', 'Giliran Putih')], ['b', T('Black to move', 'Giliran Hitam')]], fm.sturn, function (v) { fm.sturn = v; render(); }));
  footer(main, real, fm.sturn);
  main.appendChild(btn('wide', T('Scan another image', 'Scan gambar lain'), function () { fm.step = 1; render(); }));
}
// Petak ragu berikutnya, urut seperti terlihat di papan (kiri atas ke kanan bawah).
function nextUnsure() {
  for (var row = 7; row >= 0; row--) for (var col = 0; col < 8; col++) { var raw = row * 8 + col; if (fm.unsure[raw]) return fm.flip ? 63 - raw : raw; }
  return -1;
}
function pickPiece(s) {
  openSheet(function (body) {
    var raw = fm.flip ? 63 - s : s, doubtful = !!fm.unsure[raw], left = Object.keys(fm.unsure).length;
    function set(c) {
      fm.result[raw] = c; delete fm.unsure[raw]; render();
      var next = doubtful ? nextUnsure() : -1;
      if (next >= 0) pickPiece(next); else closeSheet();
    }
    var zoom = cv(96, 96); zoom.className = 'square-zoom';   // potongan petak ini dari gambar asli
    zoom.getContext('2d').drawImage(fm.flat, (raw & 7) * 64, (7 - (raw >> 3)) * 64, 64, 64, 0, 0, 96, 96);
    body.appendChild(el('div', { class: 'row' }, zoom, el('div', { class: 'grow' }, el('h2', { id: 'pickTitle' }, sqName(s) + ' · ' + pieceName(fm.result[raw])),
      el('p', { class: 'muted' }, doubtful ? T(left + ' doubtful square(s) left', 'Sisa ' + left + ' petak ragu') : T('Choose the right piece', 'Pilih bidak yang benar')))));
    var pal = el('div', { class: 'palette' });
    ['w', 'b'].forEach(function (col) { 'KQRBNP'.split('').forEach(function (t) { var c = col + t, b = btn(fm.result[raw] === c ? 'on' : '', sprite(c), function () { set(c); }, 'set-' + c); b.setAttribute('aria-label', pieceName(c)); pal.appendChild(b); }); pal.appendChild(el('span')); });
    body.appendChild(pal);
    body.appendChild(el('div', { class: 'row' }, btn('grow', T('Empty square', 'Petak kosong'), function () { set(null); }, 'set-empty'),
      doubtful ? btn('primary grow', T('Already right', 'Sudah benar'), function () { set(fm.result[raw]); }, 'set-keep') : null));
  }, null, true);
}
function cropStep(main) {
  var src = rotated(), view = cv(src.width, src.height), box = el('div', { class: 'crop' }, view), loupe = cv(240, 240), handles = [];
  loupe.className = 'loupe'; loupe.hidden = true;
  function draw() {
    var g = view.getContext('2d'); g.drawImage(src, 0, 0);
    var h = homography([[0, 0], [8, 0], [8, 8], [0, 8]], fm.pts);
    g.lineWidth = Math.max(1.5, src.width / 260);
    for (var i = 0; i <= 8; i++) { g.strokeStyle = i % 8 ? 'rgba(77,232,224,.9)' : '#c6ff4d';
      [[map(h, i, 0), map(h, i, 8)], [map(h, 0, i), map(h, 8, i)]].forEach(function (l) { g.beginPath(); g.moveTo(l[0][0], l[0][1]); g.lineTo(l[1][0], l[1][1]); g.stroke(); }); }
    handles.forEach(function (n, i) { n.style.left = (fm.pts[i][0] / src.width * 100) + '%'; n.style.top = (fm.pts[i][1] / src.height * 100) + '%'; });
  }
  function magnify(i) {
    var p = fm.pts[i], g = loupe.getContext('2d'), r = src.width / 14;
    g.fillStyle = '#07170f'; g.fillRect(0, 0, 240, 240); g.drawImage(src, p[0] - r, p[1] - r, 2 * r, 2 * r, 0, 0, 240, 240);
    g.strokeStyle = '#c6ff4d'; g.lineWidth = 3; g.beginPath(); g.moveTo(120, 80); g.lineTo(120, 160); g.moveTo(80, 120); g.lineTo(160, 120); g.stroke();
    loupe.hidden = false;
    // di atas jari; bila mepet tepi atas, di bawahnya. Selalu di dalam lebar gambar.
    var bw = view.clientWidth, x = p[0] / src.width * bw, y = p[1] / src.height * view.clientHeight, size = loupe.offsetWidth;
    loupe.style.left = Math.max(0, Math.min(bw - size, x - size / 2)) + 'px';
    loupe.style.top = (y - size - 36 >= -40 ? y - size - 36 : y + 44) + 'px';
  }
  var names = [T('Top left corner', 'Sudut kiri atas'), T('Top right corner', 'Sudut kanan atas'), T('Bottom right corner', 'Sudut kanan bawah'), T('Bottom left corner', 'Sudut kiri bawah')];
  names.forEach(function (name, i) {
    var n = el('button', { type: 'button', class: 'handle', 'aria-label': name, id: 'h' + i }), on = false;
    function to(x, y) { fm.pts[i] = [Math.max(0, Math.min(src.width, x)), Math.max(0, Math.min(src.height, y))]; draw(); magnify(i); }
    n.onpointerdown = function (e) { on = true; try { n.setPointerCapture(e.pointerId); } catch (x) {} magnify(i); e.preventDefault(); };
    n.onpointermove = function (e) { if (!on) return; var r = view.getBoundingClientRect(); to((e.clientX - r.left) / r.width * src.width, (e.clientY - r.top) / r.height * src.height); };
    n.onpointerup = n.onpointercancel = function () { on = false; loupe.hidden = true; };
    n.onkeydown = function (e) { var d = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]; if (d) { e.preventDefault(); to(fm.pts[i][0] + d[0], fm.pts[i][1] + d[1]); } };
    n.onblur = function () { loupe.hidden = true; };
    handles.push(n); box.appendChild(n);
  });
  box.appendChild(loupe); main.appendChild(box);
  var lab = el('span', { class: 'muted' }, T('Rotate', 'Putar') + ' ' + fm.angle + '°'), rg = el('input', { type: 'range', min: -45, max: 45, value: fm.angle, id: 'rot', 'aria-label': T('Rotate', 'Putar') });
  rg.oninput = function () { fm.angle = +rg.value; lab.textContent = T('Rotate', 'Putar') + ' ' + fm.angle + '°'; src = rotated(); draw(); };
  main.appendChild(el('div', null, lab, rg));
  main.appendChild(el('div', { class: 'row' }, btn('', T('Back', 'Kembali'), function () { fm.step = 1; render(); }), btn('primary grow', T('Straighten', 'Luruskan'), function () { fm.flat = straighten(src, fm.pts); fm.step = 3; render(); }, 'straight')));
  draw();
}
var sheetState = null;
function openSheet(build, onClose, pull) {
  closeSheet(true);
  var body = el('div', { class: 'sheet-body' }), grip = el('div', { class: 'grip', 'aria-hidden': 'true' }),
    box = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, grip, body), scrim = el('div', { class: 'px px-scrim scrim' }, box), y0 = null;
  scrim.onclick = function (e) { if (e.target === scrim) closeSheet(); };
  grip.onpointerdown = function (e) { y0 = e.clientY; box.style.transition = 'none'; try { grip.setPointerCapture(e.pointerId); } catch (x) {} };
  grip.onpointermove = function (e) { if (y0 !== null) box.style.transform = 'translateY(' + Math.max(0, e.clientY - y0) + 'px)'; };
  grip.onpointerup = grip.onpointercancel = function (e) { if (y0 === null) return; var d = e.clientY - y0; y0 = null; box.style.transition = ''; box.style.transform = ''; if (e.type === 'pointerup' && d > 80) closeSheet(); };
  if (pull) pullToClose(box);
  build(body); document.body.appendChild(scrim); void scrim.offsetWidth; scrim.classList.add('open');
  sheetState = { scrim: scrim, box: box, onClose: onClose };
  fitKeyboard();
}
// Geser turun dari mana saja (bukan hanya pegangan) untuk menutup; ketukan pada tombol tetap jalan.
function pullToClose(box) {
  box.classList.add('pick');
  var start = null, moved = false;
  box.addEventListener('pointerdown', function (e) { if (!e.target.classList.contains('grip')) { start = { y: e.clientY, id: e.pointerId }; moved = false; } });
  box.addEventListener('pointermove', function (e) {
    if (!start || e.pointerId !== start.id) return;
    var d = e.clientY - start.y;
    if (!moved && d < 12) return;
    if (!moved) { moved = true; box.style.transition = 'none'; try { box.setPointerCapture(e.pointerId); } catch (x) {} }
    box.style.transform = 'translateY(' + Math.max(0, d) + 'px)';
  });
  function end(e) {
    if (!start || e.pointerId !== start.id) return;
    var d = e.clientY - start.y; start = null;
    if (!moved) return;
    box.style.transition = ''; box.style.transform = ''; if (e.type === 'pointerup' && d > 80) closeSheet();
  }
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
}
function closeSheet(now) {
  var s = sheetState; if (!s) return; sheetState = null;
  s.scrim.classList.remove('open'); if (now) s.scrim.remove(); else setTimeout(function () { s.scrim.remove(); }, 260);
  if (s.onClose) s.onClose();
}
// Saat keyboard muncul, lembar naik ke atas keyboard.
function fitKeyboard() {
  var vv = window.visualViewport; if (!vv || !sheetState) return;
  var hidden = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  sheetState.scrim.style.paddingBottom = hidden + 'px';
  sheetState.box.style.maxHeight = hidden > 100 ? '96%' : '';
}
if (window.visualViewport) { visualViewport.addEventListener('resize', fitKeyboard); visualViewport.addEventListener('scroll', fitKeyboard); }

  /* ---- impor PGN/FEN: lembar dari bawah, papan tetap terlihat ---- */
  var imp = { type: 'PGN', text: '' };
  var START_EXAMPLE = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  function openImport(api) {
    openSheet(function (body) {
      var ta = el('textarea', { id: 'hmPgn', spellcheck: 'false', autocapitalize: 'off' }), err = el('p', { class: 'err', id: 'impErr', role: 'alert' }),
        go = btn('primary wide', T('Start analysis', 'Mulai Analisis'), submit, 'impGo'),
        sel = el('select', { id: 'impType', 'aria-label': 'Format' }, el('option', { value: 'PGN' }, 'PGN'), el('option', { value: 'FEN' }, 'FEN'));
      function sync() {
        ta.rows = imp.type === 'PGN' ? 7 : 2;
        ta.placeholder = T('Example:', 'Contoh:') + '\n' + (imp.type === 'PGN' ? '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6' : START_EXAMPLE);
        go.disabled = !ta.value.trim(); imp.text = ta.value;
      }
      function guess() { if (/^([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+( |$)/.test(ta.value.trim())) { imp.type = sel.value = 'FEN'; } else if (/^\s*(\[|1\.)/.test(ta.value)) { imp.type = sel.value = 'PGN'; } }
      function submit() {
        var message = api.submit(imp.type, ta.value.trim(), function () { imp.text = ''; closeSheet(true); });
        if (message) err.textContent = message;
      }
      sel.value = imp.type; ta.value = imp.text;
      sel.onchange = function () { imp.type = sel.value; err.textContent = ''; sync(); };
      ta.oninput = function () { err.textContent = ''; guess(); sync(); };
      var paste = btn('xchip', T('Paste', 'Tempel'), function () { api.paste(function (v) { if (!v) { ta.focus(); return; } ta.value = v; err.textContent = ''; guess(); sync(); }); }, 'impPaste');
      var clear = btn('xchip', T('Clear', 'Hapus'), function () { ta.value = ''; err.textContent = ''; sync(); ta.focus(); }, 'impClear');
      body.appendChild(sel); body.appendChild(ta); body.appendChild(el('div', { class: 'row' }, paste, el('span', { class: 'grow' }), clear));
      body.appendChild(err); body.appendChild(go); sync();
    });
  }
  window.FenScan = {
    render: function (root, fn, onDone) { redraw = fn; done = onDone; var host = el('div', { class: 'px px-scan' }); root.appendChild(host); renderScan(host); },
    reset: function () { fm.step = 1; fm.err = ''; fm.busy = false; }
  };
  window.ImportSheet = { open: openImport, close: function () { if (!sheetState) return false; closeSheet(); return true; } };
})();
