/* Coach Game Review: memilih maksimal 3 momen penting dan menjelaskannya HANYA dari data analisis
 * (label klasifikasi, Expected Points sebelum/sesudah, jarak ke kandidat kedua, langkah terbaik, balasan lawan).
 * Fungsi murni tanpa DOM; dipakai app.js dan diuji tools/coach_test.js. */
(function (root) {
  'use strict';
  var WEIGHT = { brilliant: 100, great: 90, blunder: 70, miss: 65, mistake: 50, tricky: 40, inaccuracy: 25 };
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function weight(m) {
    var ev = m.evidence || {};
    if (WEIGHT[m.cls]) return WEIGHT[m.cls] + (num(ev.epLoss) ? ev.epLoss * 40 : 0);
    if (m.cls !== 'best') return 0;                          // Excellent/Good/Book/Forced bukan momen penting
    if (/#$/.test(m.san)) return 35;                         // skakmat
    if (num(ev.epBefore) && ev.epBefore < 0.05) return 0;    // posisi sudah kalah total: "Best" tidak bermakna
    return num(ev.candidateGapCp) && ev.candidateGapCp >= 80 ? 10 + Math.min(ev.candidateGapCp, 900) / 100 : 0;
  }
  // moments: [{index, san, cls, pending, hidden, evidence, ...}]. Urutan hasil: Great dulu, Brilliant terakhir.
  function pick(moments, max) {
    max = max || 3;
    var pool = moments.filter(function (m) { return !m.pending && !m.hidden && weight(m) > 0; })
      .sort(function (a, b) { return weight(b) - weight(a) || a.index - b.index; });
    var out = [];
    ['brilliant', 'great'].forEach(function (cls) {
      var f = pool.filter(function (m) { return m.cls === cls; })[0];
      if (f) out.push(f);
    });
    // Variasikan jenis momen dulu (mis. jangan tiga Brilliant sementara Blunder penentu tidak muncul).
    pool.forEach(function (m) { if (out.length < max && !out.some(function (o) { return o.cls === m.cls; })) out.push(m); });
    pool.forEach(function (m) { if (out.length < max && out.indexOf(m) < 0) out.push(m); });
    var rank = function (m) { return m.cls === 'great' ? 0 : m.cls === 'brilliant' ? 2 : 1; };
    return out.slice(0, max).sort(function (a, b) { return rank(a) - rank(b) || a.index - b.index; });
  }

  function pct(v) { return Math.round(v * 100) + '%'; }
  // m tambahan: side (nama sisi), bestSan, replySan. lang: 'id' | 'en'.
  function explain(m, lang) {
    var id = lang === 'id', ev = m.evidence || {}, out = [], side = m.side, mate = /#$/.test(m.san);
    var swing = num(ev.epBefore) && num(ev.epAfter);
    var drop = swing ? (id ? 'Peluang ' + side + ' turun dari ' + pct(ev.epBefore) + ' ke ' + pct(ev.epAfter) + '.'
      : side + '’s chances drop from ' + pct(ev.epBefore) + ' to ' + pct(ev.epAfter) + '.') : '';
    var better = m.bestSan ? (id ? 'Lebih kuat ' + m.bestSan + '.' : m.bestSan + ' was stronger.') : '';
    var reply = m.replySan ? (id ? 'Lawan bisa menjawab ' + m.replySan + '.' : 'The opponent can answer ' + m.replySan + '.') : '';
    var gap = ev.candidateGapCp;
    var only = !num(gap) || gap < 80 ? '' : gap >= 2000
      ? (id ? 'Semua pilihan lain jauh lebih buruk.' : 'Every other choice is far worse.')
      : (id ? 'Pilihan terbaik berikutnya lebih buruk sekitar ' + (gap / 100).toFixed(1) + ' pion.'
            : 'The next best choice is about ' + (gap / 100).toFixed(1) + ' pawns worse.');
    var holds = swing ? (id ? 'Peluang ' + side + ' setelahnya ' + pct(ev.epAfter) + '.' : side + '’s chances afterwards: ' + pct(ev.epAfter) + '.') : '';
    switch (m.cls) {
      case 'brilliant':
        out = [id ? side + ' menawarkan materi, dan analisis menunjukkan pengorbanan ini tetap kuat.'
          : side + ' offers material and the analysis shows the sacrifice holds up.', holds]; break;
      case 'great':
        out = [id ? 'Langkah penentu yang harus ditemukan.' : 'A critical move that had to be found.', only, holds]; break;
      case 'blunder':
        out = [drop, better, reply]; break;
      case 'miss':
        out = [id ? 'Ada kesempatan besar yang terlewat.' : 'A big chance went by.', drop, better]; break;
      case 'mistake':
        out = [drop, better, reply]; break;
      case 'inaccuracy':
        out = [drop, better]; break;
      case 'tricky':
        out = [id ? 'Sedikit kurang akurat, tetapi lawan harus membalas dengan tepat.' : 'Slightly inaccurate, but the opponent has to reply precisely.',
          drop, m.replySan ? (id ? 'Jawaban yang dibutuhkan: ' + m.replySan + '.' : 'The reply needed: ' + m.replySan + '.') : '']; break;
      default:
        out = mate ? [id ? 'Skakmat. Langkah ini mengakhiri partai.' : 'Checkmate. This move ends the game.']
          : [id ? 'Pilihan nomor satu Stockfish.' : 'Stockfish’s first choice.', only, holds];
    }
    return out.filter(Boolean).join(' ');
  }

  // sides: [{name, accuracy|null, blunder, mistake, miss}], extra: {pending, count}
  function intro(sides, extra, lang) {
    var id = lang === 'id', out = [];
    var acc = sides.filter(function (s) { return num(s.accuracy); })
      .map(function (s) { return s.name + ' ' + s.accuracy.toFixed(1); });
    if (acc.length) out.push((id ? 'Perkiraan akurasi: ' : 'Estimated accuracy: ') + acc.join(', ') + '.');
    var bad = sides.map(function (s) {
      var p = [];
      if (s.blunder) p.push(s.blunder + ' blunder');
      if (s.mistake) p.push(s.mistake + (id ? ' kesalahan' : s.mistake > 1 ? ' mistakes' : ' mistake'));
      if (s.miss) p.push(s.miss + ' miss');
      return p.length ? s.name + ': ' + p.join(', ') : '';
    }).filter(Boolean);
    if (bad.length) out.push(bad.join(' · ') + '.');
    else if (!extra.pending) out.push(id ? 'Tidak ada blunder, kesalahan, atau miss yang terdeteksi.' : 'No blunders, mistakes or misses were found.');
    out.push(extra.count ? (id ? 'Ketuk momen di bawah untuk melihat posisinya.' : 'Tap a moment below to see the position.')
      : (id ? 'Tidak ada momen yang cukup menonjol untuk disorot.' : 'No moment stands out enough to highlight.'));
    return out.join(' ');
  }

  root.CoachReview = { pick: pick, explain: explain, intro: intro, weight: weight };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CoachReview;
})(typeof self !== 'undefined' ? self : this);
