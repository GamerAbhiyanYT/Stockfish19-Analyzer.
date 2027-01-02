/*
 * Copyright (C) 2026 GamerAbhiyan — GPL-3.0-or-later.
 * Membaca posisi dari screenshot papan digital 2D (bukan foto papan asli). Hasilnya perlu diperiksa di editor.
 */
(function () {
  'use strict';
  var T = 32, tpl = null;
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function lum(d, i) { return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; }
  // Isi lubang di dalam siluet lalu normalkan ke kotak batasnya (T x T).
  function shape(mask, n) {
    var out = new Uint8Array(n * n), q = [], i, x, y;
    for (i = 0; i < n; i++) q.push(i, i + n * (n - 1), i * n, i * n + n - 1);
    while (q.length) {
      i = q.pop(); if (out[i] || mask[i]) continue; out[i] = 1;
      x = i % n; y = (i / n) | 0;
      if (x > 0) q.push(i - 1); if (x < n - 1) q.push(i + 1); if (y > 0) q.push(i - n); if (y < n - 1) q.push(i + n);
    }
    var x0 = n, y0 = n, x1 = -1, y1 = -1;
    for (i = 0; i < n * n; i++) if (!out[i]) { x = i % n; y = (i / n) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    var s = new Uint8Array(T * T), w = x1 - x0 + 1, h = y1 - y0 + 1;
    for (y = 0; y < T; y++) for (x = 0; x < T; x++) s[y * T + x] = out[(y0 + ((y * h / T) | 0)) * n + x0 + ((x * w / T) | 0)] ? 0 : 1;
    return { s: s, w: w / n, h: h / n, out: out };
  }
  // Sisakan hanya gumpalan piksel yang menjangkau bagian tengah petak.
  function keepCentral(m, n) {
    var seen = new Uint8Array(n * n);
    for (var i = 0; i < n * n; i++) {
      if (!m[i] || seen[i]) continue;
      var stack = [i], part = [], central = false; seen[i] = 1;
      while (stack.length) {
        var j = stack.pop(), x = j % n, y = (j / n) | 0; part.push(j);
        if (x >= n / 4 && x < 3 * n / 4 && y >= n / 4 && y < 3 * n / 4) central = true;
        [x > 0 ? j - 1 : -1, x < n - 1 ? j + 1 : -1, y > 0 ? j - n : -1, y < n - 1 ? j + n : -1].forEach(function (k) {
          if (k >= 0 && m[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
        });
      }
      if (!central) part.forEach(function (k) { m[k] = 0; });
    }
  }
  function templates() {
    if (tpl) return Promise.resolve(tpl);
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () {
        var sw = img.width / 6, sh = img.height / 2, out = [];
        for (var k = 0; k < 12; k++) {
          var c = canvas(64, 64), g = c.getContext('2d'); g.drawImage(img, (k % 6) * sw, ((k / 6) | 0) * sh, sw, sh, 4, 4, 56, 56);
          var d = g.getImageData(0, 0, 64, 64).data, m = new Uint8Array(4096);
          for (var i = 0; i < 4096; i++) m[i] = d[i * 4 + 3] > 100 ? 1 : 0;
          out.push({ type: 'PNBRQK'[k % 6], sh: shape(m, 64) });
        }
        res(tpl = out);
      };
      img.onerror = rej; img.src = window.ChessAssets.pieces;
    });
  }
  // Cari persegi papan: skor = seberapa konsisten warna petak berselang-seling (diambil dari tepi tiap petak).
  function detect(cv) {
    var w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data;
    function score(x, y, s) {
      var a = [], b = [], c = s / 8;
      for (var r = 0; r < 8; r++) for (var f = 0; f < 8; f++) {
        var sum = [], k;
        for (k = 0; k < 4; k++) {
          var px = Math.round(x + c * f + c * (k & 1 ? 0.95 : 0.05)), py = Math.round(y + c * r + c * (k & 2 ? 0.95 : 0.05));
          if (px < 0 || py < 0 || px >= w || py >= h) return -1e9;
          sum.push(lum(d, (py * w + px) * 4));
        }
        sum.sort(function (p, q) { return p - q; });
        ((r + f) % 2 ? b : a).push((sum[1] + sum[2]) / 2);
      }
      function stat(v) { var m = v.reduce(function (p, q) { return p + q; }, 0) / v.length; return [m, v.reduce(function (p, q) { return p + Math.min(60, Math.abs(q - m)); }, 0) / v.length]; }
      var A = stat(a), B = stat(b);
      return Math.abs(A[0] - B[0]) - 2 * (A[1] + B[1]);
    }
    var best = { v: -1e9, x: 0, y: 0, s: Math.min(w, h) };
    for (var s = Math.min(w, h); s >= Math.min(w, h) * 0.5; s -= 6)
      for (var y = 0; y <= h - s + 1; y += 4) for (var x = 0; x <= w - s + 1; x += 4) {
        var v = score(x, y, s - 1) + s * 0.01; if (v > best.v) best = { v: v, x: x, y: y, s: s };
      }
    var c = best;
    for (var ds = -6; ds <= 6; ds++) for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
      var nv = score(c.x + dx, c.y + dy, c.s + ds - 1) + (c.s + ds) * 0.01;
      if (nv > best.v) best = { v: nv, x: c.x + dx, y: c.y + dy, s: c.s + ds };
    }
    return best;
  }
  function classify(cv, box, tpls) {
    var out = [], n = 64;
    for (var r = 0; r < 8; r++) for (var f = 0; f < 8; f++) {
      var c = canvas(n, n), g = c.getContext('2d'), cell = box.s / 8;
      g.drawImage(cv, box.x + f * cell, box.y + r * cell, cell, cell, 0, 0, n, n);
      var d = g.getImageData(0, 0, n, n).data, ring = [[], [], []], i, x, y;
      for (i = 5; i < n - 5; i++) [[i, 3], [i, n - 4], [3, i], [n - 4, i]].forEach(function (p) { for (var k = 0; k < 3; k++) ring[k].push(d[(p[1] * n + p[0]) * 4 + k]); });
      var bg = ring.map(function (v) { v.sort(function (a, b) { return a - b; }); return v[v.length >> 1]; });
      var m = new Uint8Array(n * n), count = 0;
      for (y = 3; y < n - 3; y++) for (x = 3; x < n - 3; x++) {
        i = (y * n + x) * 4;
        // Warna mencolok = panah atau penanda, bukan bidak.
        var vivid = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 100;
        if (!vivid && Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60) { m[y * n + x] = 1; count++; }
      }
      // Buang label koordinat: hanya piksel yang cukup banyak di tengah petak yang dihitung sebagai bidak.
      var mid = 0; for (y = 20; y < 44; y++) for (x = 20; x < 44; x++) mid += m[y * n + x];
      if (mid < 60) continue;
      // Buang sisa garis dari petak sebelah: baris/kolom tepi yang hampir seluruhnya terisi.
      for (i = 3; i < n - 3; i++) {
        if (i >= 10 && i < n - 10) continue;
        var row = 0, col = 0;
        for (x = 3; x < n - 3; x++) { row += m[i * n + x]; col += m[x * n + i]; }
        if (row > 0.85 * (n - 6)) for (x = 3; x < n - 3; x++) m[i * n + x] = 0;
        if (col > 0.85 * (n - 6)) for (x = 3; x < n - 3; x++) m[x * n + i] = 0;
      }
      keepCentral(m, n);   // sudut membulat dan huruf koordinat terpisah dari bidak, jadi dibuang
      var sh = shape(m, n); if (!sh) continue;
      // Warna bidak: median kecerahan piksel di dalam siluet saja (petak di sekelilingnya tidak ikut).
      var inside = [];
      for (i = 0; i < n * n; i++) if (!sh.out[i]) inside.push(lum(d, i * 4));
      inside.sort(function (p, q) { return p - q; });
      var white = inside[inside.length >> 1] > 135;
      var ranked = tpls.map(function (t) {
        var inter = 0, uni = 0;
        for (var j = 0; j < T * T; j++) { var a = sh.s[j], b = t.sh.s[j]; if (a && b) inter++; if (a || b) uni++; }
        return { type: t.type, s: inter / uni - 0.35 * (Math.abs(sh.w - t.sh.w) + Math.abs(sh.h - t.sh.h)) };
      }).sort(function (p, q) { return q.s - p.s; });
      var best = ranked[0], next = ranked.filter(function (p) { return p.type !== best.type; })[0], col = white ? 'w' : 'b';
      out.push({ row: r, file: f, code: col + best.type, alt: col + next.type, score: best.s, margin: best.s - next.s, odd: inside.length < 250 });
    }
    return out;
  }
  // Garis petak yang sebenarnya di dalam gambar 512x512 yang sudah diluruskan: potongan yang sedikit terlalu
  // lebar/sempit membuat petak pinggir kemasukan petak sebelah. Tiap sumbu dicari sendiri dari 9 garis berjarak sama.
  function grid(flat) {
    var d = flat.getContext('2d').getImageData(0, 0, 512, 512).data;
    function axis(step, other) {   // step: jarak indeks sepanjang sumbu, other: sepanjang garis
      var P = new Float64Array(512), i, j;
      for (i = 1; i < 511; i++) for (j = 0; j < 512; j += 2) {
        var a = (j * other + (i - 1) * step) * 4, b = (j * other + (i + 1) * step) * 4;
        P[i] += Math.min(40, Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]));
      }
      function score(x0, w) {
        var s = 0;
        for (var k = 1; k <= 7; k++) { var x = Math.round(x0 + k * w); s += Math.max(P[x - 1] || 0, P[x] || 0, P[x + 1] || 0); }
        return s;
      }
      var nominal = score(0, 64), best = { x: 0, w: 64, s: nominal };
      for (var w = 56; w <= 72; w += 0.25) for (var x0 = -32; x0 <= 32; x0++) {
        var s = score(x0, w) - (Math.abs(x0) + 8 * Math.abs(w - 64)) * nominal * 0.0002;   // seri: pilih yang paling dekat potongan pengguna
        if (s > best.s) best = { x: x0, w: w, s: s };
      }
      return best.s > nominal * 1.02 ? best : { x: 0, w: 64 };
    }
    var h = axis(1, 512), v = axis(512, 1);
    return h.w === 64 && !h.x && v.w === 64 && !v.x ? null : { x: h.x, y: v.x, w: h.w * 8, h: v.w * 8 };
  }
  // Dari sisi mana gambar diambil: bila bidak putih rata-rata jelas di atas bidak hitam, Hitam ada di bawah.
  function blackBottom(board) {
    var sum = { w: 0, b: 0 }, n = { w: 0, b: 0 };
    board.forEach(function (p, sq) { if (p) { sum[p[0]] += sq >> 3; n[p[0]]++; } });
    return !!(n.w && n.b) && sum.w / n.w - sum.b / n.b > 1;
  }
  // blackBottom: screenshot diambil dari sisi Hitam.
  function read(src, blackBottom) {
    var k = Math.min(1, 480 / Math.max(src.naturalWidth || src.width, 1));
    var cv = canvas(Math.round((src.naturalWidth || src.width) * k), Math.round((src.naturalHeight || src.height) * k));
    cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
    return templates().then(function (t) {
      var box = detect(cv), board = new Array(64).fill(null);
      classify(cv, box, t).forEach(function (p) {
        var rank = blackBottom ? p.row : 7 - p.row, file = blackBottom ? 7 - p.file : p.file;
        board[rank * 8 + file] = p.code;
      });
      return board;
    });
  }
  // Latar petak yang tidak rata atau berbeda dari petak sewarna lain (pantulan, bayangan, jari) membuat hasilnya meragukan.
  function suspicious(k, board) {
    var d = k.getContext('2d').getImageData(0, 0, 512, 512).data, cells = [], groups = [[], []];
    function diff(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); }
    function median(list) { return [0, 1, 2].map(function (c) { var v = list.map(function (p) { return p[c]; }).sort(function (a, b) { return a - b; }); return v[v.length >> 1]; }); }
    for (var r = 0; r < 8; r++) for (var f = 0; f < 8; f++) {
      var ring = [];
      for (var t = 6; t < 58; t += 2) [[t, 5], [t, 58], [5, t], [58, t]].forEach(function (q) { var i = ((r * 64 + q[1]) * 512 + f * 64 + q[0]) * 4; ring.push([d[i], d[i + 1], d[i + 2]]); });
      var bg = median(ring), off = ring.filter(function (p) { return diff(p, bg) > 45; }).length / ring.length;
      cells.push({ sq: (7 - r) * 8 + f, par: (r + f) % 2, bg: bg, off: off }); groups[(r + f) % 2].push(bg);
    }
    var ref = groups.map(median);
    return cells.filter(function (c) { return c.off > (board[c.sq] ? 0.35 : 0.12) || diff(c.bg, ref[c.par]) > 45; }).map(function (c) { return c.sq; });   // bidak besar wajar menyentuh tepi petak
  }
  // Papan sudah diluruskan: tidak perlu mencari kotaknya. Petak yang meragukan dilaporkan, tidak ditebak diam-diam.
  function readFlat(cvs) {
    return templates().then(function (t) {
      var board = new Array(64).fill(null), unsure = {}, k = document.createElement('canvas'); k.width = k.height = 512; k.getContext('2d').drawImage(cvs, 0, 0, 512, 512);
      var found = classify(k, { x: 0, y: 0, s: 512 }, t), kings = {};
      // Satu warna hanya punya satu raja: kandidat yang lebih lemah diganti tebakan berikutnya dan ditandai ragu.
      found.slice().sort(function (p, q) { return q.score - p.score; }).forEach(function (p) {
        if (p.code[1] !== 'K') return;
        if (kings[p.code]) { p.code = p.alt; p.margin = 0; } else kings[p.code] = 1;
      });
      found.forEach(function (p) { var sq = (7 - p.row) * 8 + p.file; board[sq] = p.code; if (p.score < 0.72 || p.margin < 0.015 || p.odd) unsure[sq] = 1; });
      suspicious(k, board).forEach(function (sq) { unsure[sq] = 1; });
      return { board: board, unsure: unsure };
    });
  }
  window.BoardScan = { read: read, detect: detect, readFlat: readFlat, grid: grid, blackBottom: blackBottom };
})();
