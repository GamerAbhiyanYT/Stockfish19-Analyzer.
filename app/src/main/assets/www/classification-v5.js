/* Classification V5 — satu fungsi untuk tiap label, dipanggil sekali per langkah.
 * Aturan EP mengacu pada SailingSF/chesslens-core (config/classification.py,
 * analysis/special_moves.py), ditulis ulang di JavaScript dengan penyesuaian aplikasi.
 * Masukan x = fakta satu langkah (EP 0..1 dari sisi yang melangkah); tidak menyentuh DOM. */
(function (root) {
  'use strict';
  var T = { excellent: 0.02, good: 0.05, inaccuracy: 0.10, mistake: 0.20 };
  var L = {
    book: ['Book', '▤', 'book'], forced: ['Forced', '↗', 'forced'], brilliant: ['Brilliant', '!!', 'brilliant'],
    great: ['Great', '!', 'great'], tricky: ['Tricky', '!?', 'tricky'], best: ['Best', '★', 'best'],
    excellent: ['Excellent', '✓', 'excellent'], good: ['Good', '✓', 'good'], inaccuracy: ['Inaccuracy', '?!', 'inaccuracy'],
    mistake: ['Mistake', '?', 'mistake'], miss: ['Miss', '×', 'miss'], blunder: ['Blunder', '??', 'blunder']
  };
  var is = {
    book: function (x) { return x.inBook(); },
    forced: function (x) { return x.legalCount === 1; },
    // Mat: membiarkan diri di-mat = Mistake (sudah kalah) / Blunder; melewatkan mat = Miss.
    mate: function (x) {
      if (x.isBest) return null;
      if (x.cpBefore > -29000 && (x.cpAfter <= -29000 || x.allowsMate)) return x.cpBefore < -500 ? 'mistake' : 'blunder';
      return x.cpBefore >= 29000 && x.cpAfter < 29000 ? 'miss' : null;
    },
    brilliant: function (x) {
      return x.loss <= T.excellent && !x.inCheck && !x.recapture && x.epAfter >= 0.50 && x.epBefore < 0.95 &&
        (x.epSecond === null || x.epSecond < 0.975) && x.sacrifice();
    },
    great: function (x) {
      if (!x.isBest || x.gapCp === null || x.givesMate() || x.recapture || (x.inCheck && x.legalCount <= 3) || x.escapes()) return false;
      var notDecided = x.epBefore >= 0.15 && x.epBefore <= 0.82;
      if (x.gapCp >= 250 && (notDecided || (x.cpBefore >= 29000 && x.cpSecond < 29000))) return true;
      if (x.prevLoss >= 0.06 && x.prevLoss < 0.20 && x.gapCp >= 135 && notDecided) return true;
      return x.prevLoss >= 0.20 && x.gapCp >= 100 && x.epBefore <= 0.90;
    },
    miss: function (x) {
      if (x.loss < 0.10) return false;
      if (!(x.cpBefore >= 29000 || x.epBefore >= 0.70 || x.bestWinsMaterial())) return false;
      if (x.prevLoss >= 0.10) return true;
      return x.gapCp !== null && x.isBest === false && x.bestGapCp >= 250 && x.epBefore >= 0.15 && x.bestForcing();
    },
    tricky: function (x) {
      return x.loss > T.excellent && x.loss < T.inaccuracy && x.epAfter >= 0.30 && !x.givesCheck() && !x.recapture && !(x.retreat && x.retreat()) && x.trap();
    },
    // Blunder butuh kerusakan nyata: bidak bisa direbut, atau kehilangan EP yang sangat besar.
    concreteBlunder: function (x) { return x.loss >= 0.35 || x.hanging() >= 1; },  // chesslens 0.40; 0.35 agar 2...f6 (Damiano) tetap Blunder
    materialCollapse: function (x) { return x.loss >= 0.20 && x.materialCollapse(); }
  };
  // Label dasar dari kehilangan Expected Points (tabel chess.com).
  function base(x) {
    var loss = x.loss;
    // Posisi imbang lebih sensitif (draw = permille remis dari WDL).
    if (loss >= 0.05 && x.draw > 500) loss *= 1 + Math.min(1, (x.draw - 500) / 500) * 0.30;
    if (x.isBest) return 'best';
    var k = loss <= T.excellent ? 'excellent' : loss <= T.good ? 'good' : loss < T.inaccuracy ? 'inaccuracy' :
      loss < T.mistake ? 'mistake' : 'blunder';
    if (k === 'blunder' && !is.concreteBlunder(x)) k = 'mistake';
    if ((k === 'mistake' || k === 'inaccuracy') && is.materialCollapse(x)) k = 'blunder';
    // Posisi tetap menang jelas: batasi keparahan.
    var order = ['good', 'inaccuracy', 'mistake', 'blunder'];
    var cap = x.epAfter >= 0.90 ? 0 : x.epAfter >= 0.80 ? 1 : x.epAfter >= 0.65 ? 2 : 3;
    return order.indexOf(k) > cap ? order[cap] : k;
  }
  // Urutan prioritas. Hasil: [label, simbol, kelas, pending]
  function classify(x) {
    function out(k, pending) { return L[k].concat(!!pending); }
    if (is.book(x)) return out('book');
    if (is.forced(x)) return out('forced');
    var mate = is.mate(x);
    if (mate) return out(mate, !x.solid);
    var pending = false;
    if (is.brilliant(x)) { if (x.solid) return out('brilliant'); pending = true; }
    if (is.great(x)) { if (x.solid) return out('great'); pending = true; }
    var k = base(x);
    // Miss hanya menimpa Blunder bila kesalahan lawan sebelumnya sangat besar.
    if (is.miss(x) && (k !== 'blunder' || x.prevLoss >= 0.30)) return out('miss');
    if (is.tricky(x)) return out('tricky');
    return out(k, pending);
  }

  /* ---- Tampilan: warna ikon + komentar singkat Indonesia per label ----
   * describe(kelas) -> { label, symbol, color, comment }. Dipakai app.js untuk catatan di bawah papan. */
  var STYLE = {
    brilliant:  { color: '#26c2a3', en: 'A well-judged piece sacrifice. The position stays strong!', comment: 'Pengorbanan perwira yang tepat. Posisi tetap kuat!' },
    great:      { color: '#749bbf', en: 'Key move: the only one that keeps the advantage.', comment: 'Langkah kunci: hanya ini yang menjaga keunggulan.' },
    tricky:     { color: '#a873e8', en: 'Slightly inaccurate, but the opponent must find one precise reply.', comment: 'Sedikit kurang akurat, tapi lawan harus menemukan satu balasan tepat.' },
    best:       { color: '#96bc4b', en: "Stockfish's number-one choice.", comment: 'Pilihan nomor satu Stockfish.' },
    excellent:  { color: '#96bc4b', en: 'Almost as good as the best move.', comment: 'Hampir setara langkah terbaik.' },
    good:       { color: '#a2b87d', en: 'Solid and keeps the plan.', comment: 'Solid dan menjaga rencana.' },
    book:       { color: '#d5a47d', en: 'Opening theory move.', comment: 'Langkah teori pembukaan.' },
    forced:     { color: '#9aa5b1', en: 'The only legal move.', comment: 'Langkah satu-satunya yang legal.' },
    inaccuracy: { color: '#f7c631', en: 'Slightly weakens the position; still fixable.', comment: 'Sedikit melemahkan posisi; masih bisa diperbaiki.' },
    mistake:    { color: '#ffa459', en: 'A mistake that gives the opponent a clear advantage.', comment: 'Kesalahan yang memberi lawan keunggulan jelas.' },
    miss:       { color: '#ff7769', en: "Missed a chance to punish the opponent's mistake.", comment: 'Kesempatan menghukum kesalahan lawan terlewat.' },
    blunder:    { color: '#fa412d', en: 'A fatal error: ruins the position or allows a forced mate.', comment: 'Kesalahan fatal: merusak posisi atau membuka jalan ke skakmat.' }
  };
  function describe(cls, lang) {
    var st = STYLE[cls], lb = L[cls];
    return st && lb ? { label: lb[0], symbol: lb[1], color: st.color, comment: lang === 'en' ? st.en : st.comment } : null;
  }
  // Rumus CP -> Expected Points (sisi yang melangkah): EP = 1 / (1 + e^(-0.00368208 * cp)), cp dibatasi ±2000.
  function cpToEp(cp) { cp = Math.max(-2000, Math.min(2000, Number(cp) || 0)); return 1 / (1 + Math.exp(-0.00368208 * cp)); }
  root.ClassificationV5 = { VERSION: 5, classify: classify, base: base, detect: is, THRESHOLDS: T, STYLE: STYLE, describe: describe, cpToEp: cpToEp };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ClassificationV5;
})(typeof self !== 'undefined' ? self : this);
