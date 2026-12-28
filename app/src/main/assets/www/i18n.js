/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 *
 * Bahasa antarmuka: English (bawaan) dan Bahasa Indonesia.
 * Teks sumber di seluruh kode berbahasa Inggris; kamus ID di bawah dipakai saat bahasa = "id".
 *   tr('Text {x}', { x: 1 })  -> terjemahan + isi placeholder
 *   trm(pesan)                -> terjemahkan pesan yang sudah terisi (mis. galat dari chess.js)
 *   I18N.applyDom()           -> terjemahkan markup statis index.html (teks, title, placeholder, aria-label)
 */
(function (root) {
  'use strict';
  var ID = {
 "Continue": "Lanjutkan",
 "Back to the current board": "Kembali ke papan saat ini",
 "Play a bot": "Lawan bot",
 "Six levels, from first steps to full Stockfish": "Enam level, dari pemula sampai Stockfish penuh",
 "Game review": "Tinjau permainan",
 "Paste a PGN and get every move rated": "Tempel PGN, setiap langkah dinilai",
 "Analysis board": "Papan analisis",
 "Move pieces freely with engine lines": "Gerakkan bidak bebas dengan garis mesin",
 "Board editor": "Editor papan",
 "Place pieces and create a FEN": "Letakkan bidak dan buat FEN",
 "History": "Riwayat",
 "{n} saved games": "{n} permainan tersimpan",
 "Language, engine and floating window": "Bahasa, mesin, dan jendela mengambang",
 "Random": "Acak",
 "Hints, arrows and the evaluation bar are hidden while you play a bot.": "Petunjuk, panah, dan bar evaluasi disembunyikan saat melawan bot.",
 "Just learned the rules. Often blunders.": "Baru belajar aturan. Sering blunder.",
 "Beginner. Misses simple tactics.": "Pemula. Melewatkan taktik sederhana.",
 "Casual player. Makes some mistakes.": "Pemain santai. Kadang salah.",
 "Club player (engine set to about 1500).": "Pemain klub (mesin disetel sekitar 1500).",
 "Strong player (engine set to about 2000).": "Pemain kuat (mesin disetel sekitar 2000).",
 "Stockfish at full strength.": "Stockfish dengan kekuatan penuh.",
 "Analyze the current game": "Analisis permainan saat ini",
 "Save the current game": "Simpan permainan saat ini",
 "Game saved": "Permainan disimpan",
 "No saved games yet. Bot games and reviewed games are saved automatically.": "Belum ada permainan tersimpan. Permainan lawan bot dan yang sudah ditinjau tersimpan otomatis.",
 "{n} moves": "{n} langkah",
 "Delete?": "Hapus?",
 "Each side needs exactly one king.": "Tiap pihak harus punya tepat satu raja.",
 "Pawns cannot stand on the first or last rank.": "Pion tidak boleh di baris pertama atau terakhir.",
 "A side cannot have more than 16 pieces.": "Satu pihak tidak boleh lebih dari 16 bidak.",
 "The side that is not moving is in check.": "Pihak yang tidak mendapat giliran sedang diskak.",
 "Start position": "Posisi awal",
 "Clear": "Kosongkan",
 "Analyze": "Analisis",
 "Copy FEN": "Salin FEN",
 "The engine is still loading": "Mesin masih dimuat",
 "This saved game cannot be opened": "Permainan tersimpan ini tidak bisa dibuka",
 "Analyze this game": "Analisis permainan ini",
 "Players": "Pemain",
 "Accuracy": "Akurasi",
 "Language: English": "Bahasa: Indonesia",
 "  ·  built-in": "  ·  bawaan",
 " (opponent)": " (lawan)",
 " (you)": " (Anda)",
 " · done": " · selesai",
 " — check!": " — skak!",
 "\"go perft\" is not supported in the console.": "\"go perft\" tidak didukung di konsol.",
 "Active network: {n}": "Jaringan aktif: {n}",
 "Add move": "Tambah langkah",
 "All UCI options (advanced)": "Semua opsi UCI (lanjutan)",
 "Analysis": "Analisis",
 "Analysis floating above other apps": "Analisis mengambang di atas aplikasi lain",
 "Analysis limit": "Batas analisis",
 "Analyzed {n} moves": "Analisis {n} langkah selesai",
 "Analyzing position {i}/{n} · depth {d}": "Menganalisis posisi {i}/{n} · depth {d}",
 "Analyzing…": "Menganalisis…",
 "Animation speed": "Kecepatan animasi",
 "Arrow mode": "Mode panah",
 "Automatically grades every move · minimum depth 10 (normal analysis depth 12), Brilliant/Great/Blunder verified at depth 18, MultiPV 4": "Otomatis menilai setiap langkah · minimum depth 10 (analisis normal depth 12), Brilliant/Great/Blunder diverifikasi depth 18, MultiPV 4",
 "Autoplay": "Putar otomatis",
 "Best": "Terbaik",
 "Best variations shown at once": "Variasi terbaik yang ditampilkan sekaligus",
 "Black": "Hitam",
 "Black to move": "Giliran hitam",
 "Board coordinates": "Koordinat papan",
 "Book": "Buku",
 "Bottom side of the board = you. Positive score = you are ahead, green arrow = suggestion for you, red arrow = expected opponent reply. Flip the board to play as Black.": "Sisi bawah papan = Anda. Skor positif = Anda unggul, panah hijau = saran untuk Anda, panah merah = perkiraan balasan lawan. Putar papan agar bermain sebagai hitam.",
 "Brilliant": "Brilian",
 "By depth": "Per depth",
 "By time": "Per waktu",
 "Cancel": "Batal",
 "Category": "Kategori",
 "Checkmate": "Skakmat",
 "Chess board": "Papan catur",
 "Command \"quit\" is not allowed: Stockfish cannot be restarted inside this app. Just close the app.": "Perintah \"quit\" tidak diizinkan: Stockfish tidak bisa dijalankan ulang di dalam aplikasi ini. Tutup aplikasi saja.",
 "Command \"{c}\" is not supported in the console (allowed: {l}).": "Perintah \"{c}\" tidak didukung di konsol (boleh: {l}).",
 "Console": "Konsol",
 "Copied": "Disalin",
 "Copy failed": "Gagal menyalin",
 "Copy text": "Salin teks",
 "Could not select the network": "Gagal memilih jaringan",
 "Data type": "Jenis data",
 "Delete": "Hapus",
 "Delete {n}?": "Hapus {n}?",
 "Depth per move": "Depth per langkah",
 "Display": "Tampilan",
 "Draw (50-move rule)": "Remis (aturan 50 langkah)",
 "Draw (insufficient material)": "Remis (materi tidak cukup)",
 "Draw (stalemate)": "Remis (stalemate)",
 "Draw (threefold repetition)": "Remis (pengulangan 3x)",
 "Enable": "Aktifkan",
 "Engine Elo": "Elo mesin",
 "Engine failed to start": "Mesin gagal dimulai",
 "Engine ready": "Mesin siap",
 "Engine stopped": "Mesin berhenti",
 "Engine stopped.": "Mesin berhenti.",
 "Engine stopped. Close and reopen the app.": "Mesin berhenti. Tutup dan buka ulang aplikasi.",
 "Engine stopped. If you just changed the NNUE network, close and reopen the app.": "Mesin berhenti. Jika Anda baru mengganti jaringan NNUE, tutup lalu buka ulang aplikasi.",
 "Engine stopped. Reopen the app.": "Mesin berhenti. Buka ulang aplikasi.",
 "Engine thinking…": "Mesin berpikir…",
 "Engine thinks": "Mesin berpikir",
 "Enter a move (SAN or UCI)": "Masukkan langkah (SAN atau UCI)",
 "Estimated accuracy": "Akurasi estimasi",
 "Premove set": "Premove diatur",
 "Opponent": "Lawan",
 "You": "Anda",
 "Time is up!": "Waktu habis!",
 "Draw agreed": "Seri disepakati",
 "The engine declined the draw": "Mesin menolak seri",
 "Clock": "Jam",
 "Plays a warning sound at 10 seconds": "Berbunyi peringatan di 10 detik terakhir",
 "Off": "Mati",
 "Offer Draw": "Tawarkan Seri",
 "Ask the engine for a draw": "Minta seri kepada mesin",
 "Missing file: {f}. Upload it to the www folder.": "File hilang: {f}. Unggah ke folder www.",
 "Move classification error (analysis continues): {m}": "Kesalahan klasifikasi langkah (analisis tetap jalan): {m}",
 "Hide Tricky": "Sembunyikan Tricky",
 "Move classification": "Klasifikasi langkah",
 "Evaluation bar (bottom side = you). The number is the advantage in pawns: +1.5 = you are ahead by 1.5 pawns, −1.5 = the opponent is ahead by 1.5 pawns, M3 = checkmate in 3 moves.": "Bar evaluasi (sisi bawah = Anda). Angka = keunggulan dalam nilai pion: +1.5 = Anda unggul 1,5 pion, −1.5 = lawan unggul 1,5 pion, M3 = skakmat dalam 3 langkah.",
 "Evaluation graph from White’s point of view": "Grafik evaluasi dari sudut pandang putih",
 "Example: e4, Nf3, e2e4": "Contoh: e4, Nf3, e2e4",
 "Excellent": "Sangat Baik",
 "Export to textbox": "Ekspor ke textbox",
 "FEN loaded": "FEN berhasil dimuat",
 "FEN — board position": "FEN — posisi papan",
 "FEN: each side must have exactly one king": "FEN: harus ada tepat satu raja tiap warna",
 "FEN: illegal position (the opponent’s king is in check)": "FEN: posisi tidak sah (raja lawan sedang diskak)",
 "FEN: invalid character": "FEN: karakter tidak valid",
 "FEN: must have 8 rows": "FEN: harus 8 baris",
 "FEN: row {n} does not contain 8 squares": "FEN: baris {n} tidak berisi 8 kotak",
 "FEN: side to move must be w or b": "FEN: giliran harus w atau b",
 "Fast": "Cepat",
 "Fast, normal or slow.": "Cepat, normal, atau lambat.",
 "Flip board": "Putar papan",
 "Forced": "Terpaksa",
 "Game over — nothing to analyze.": "Permainan selesai — tidak ada yang dianalisis.",
 "Game summary": "Ringkasan permainan",
 "Go to end": "Ke posisi akhir",
 "Go to start": "Ke posisi awal",
 "Good": "Baik",
 "Great": "Bagus",
 "Hash memory": "Memori hash",
 "Hide Book": "Sembunyikan Book",
 "Hide Brilliant": "Sembunyikan Brilliant",
 "Hide Great": "Sembunyikan Great",
 "Illegal or unrecognized move: {t}": "Langkah tidak legal/tidak dikenal: {t}",
 "Import .nnue file…": "Impor berkas .nnue…",
 "Import cancelled": "Impor dibatalkan",
 "Imported: {n}": "Diimpor: {n}",
 "Inaccuracy": "Tidak Akurat",
 "Incomplete FEN": "FEN tidak lengkap",
 "Instant reset to the starting position": "Reset instan ke posisi awal",
 "Invalid FEN: {m}": "FEN tidak valid: {m}",
 "Invalid {k}: {m}": "{k} tidak valid: {m}",
 "Limit strength (Elo)": "Batasi kekuatan (Elo)",
 "Live Analysis is off. Turn it on to analyze the position and grade every move you play.": "Live Analysis nonaktif. Aktifkan untuk menganalisis posisi dan menilai setiap langkah yang Anda mainkan.",
 "Load / Import": "Muat / Import",
 "Loading engine…": "Memuat mesin…",
 "Loading network…": "Memuat jaringan…",
 "Milliseconds per move": "Milidetik per langkah",
 "Miss": "Terlewat",
 "Mistake": "Kesalahan",
 "Move arrows": "Panah langkah",
 "Move navigation": "Navigasi langkah",
 "Moves": "Langkah",
 "Mute": "Matikan suara",
 "My point of view": "Sudut pandang saya",
 "NNUE network (evaluation brain)": "Jaringan NNUE (otak evaluasi)",
 "NNUE network file not found. Import it from the Settings tab.": "Berkas jaringan NNUE tidak ditemukan. Impor lewat tab Mesin.",
 "NNUE network missing": "Jaringan NNUE tidak ada",
 "Network \"{n}\" made the engine stop, so it was deleted. Reverted to the built-in network.": "Jaringan \"{n}\" membuat mesin berhenti, jadi dihapus. Kembali ke jaringan bawaan.",
 "Network not found": "Jaringan tidak ditemukan",
 "New Board": "Papan Baru",
 "New board: back to the starting position": "Papan baru: kembali ke posisi awal",
 "Next move": "Langkah selanjutnya",
 "No limit": "Tanpa batas",
 "No moves recognized": "Tidak ada langkah yang dikenali",
 "No moves yet.": "Belum ada langkah.",
 "No networks yet.": "Belum ada jaringan.",
 "Not enough data for the evaluation graph yet.": "Grafik evaluasi belum memiliki data yang cukup.",
 "Number of lines (MultiPV)": "Jumlah line (MultiPV)",
 "Off = use the Skill Level below": "Mati = kekuatan Skill Level di bawah",
 "Only available in the Android app.": "Hanya tersedia di aplikasi Android.",
 "Only hides the badge, not the evaluation": "Hanya menyembunyikan badge, bukan evaluasi",
 "Only networks compatible with Stockfish 19 can be used. An incompatible network will make the engine stop; the app then goes back to the built-in network when reopened.": "Hanya jaringan yang cocok dengan Stockfish 19 yang bisa dipakai. Jaringan yang tidak cocok akan membuat mesin berhenti; aplikasi lalu kembali ke jaringan bawaan saat dibuka ulang.",
 "Open Floating Window": "Buka Jendela Float",
 "Options appear once the engine is ready.": "Opsi muncul setelah mesin siap.",
 "Options restored": "Opsi dikembalikan",
 "PGN loaded · {n} moves": "PGN berhasil dimuat · {n} langkah",
 "PGN — game history": "PGN — riwayat permainan",
 "Paste PGN or FEN text first": "Tempel teks PGN atau FEN terlebih dahulu",
 "Paste PGN or FEN text here…": "Tempel teks PGN atau FEN di sini…",
 "Pause": "Jeda",
 "Piece move animation": "Animasi gerak bidak",
 "Pieces use the images from the asset pack you provided.": "Bidak menggunakan gambar dari paket aset yang kamu kirim.",
 "Play against the engine": "Main lawan mesin",
 "Play some moves or import a PGN first": "Mainkan langkah atau impor PGN terlebih dahulu",
 "Preview (no engine)": "Pratinjau (tanpa mesin)",
 "Previous move": "Langkah sebelumnya",
 "Promote to:": "Promosi menjadi:",
 "Quick actions": "Aksi cepat",
 "Reset advanced options to default": "Reset opsi lanjutan ke bawaan",
 "Run": "Jalankan",
 "Seconds per position": "Detik per posisi",
 "Send": "Kirim",
 "Set the sound effect loudness (0–100%)": "Atur kekuatan suara efek (0–100%)",
 "Settings": "Pengaturan",
 "Slow": "Lambat",
 "Sound effect volume": "Volume sound effect",
 "Startup data is corrupted": "Data awal rusak",
 "Stockfish Analysis": "Analisis Stockfish",
 "Stops by itself when the limit is reached": "Berhenti sendiri bila batas tercapai",
 "Strength settings only apply when the engine plays. Analysis always uses full strength.": "Pengaturan kekuatan hanya berlaku saat mesin bermain. Analisis selalu memakai kekuatan penuh.",
 "The PGN contains no readable moves.": "PGN tidak berisi langkah yang dapat dibaca.",
 "The Stockfish engine is not ready. Wait until it finishes loading.": "Engine Stockfish belum siap. Tunggu sampai engine selesai dimuat.",
 "The current move history is corrupted": "Riwayat langkah saat ini rusak",
 "The engine failed to start.": "Mesin gagal dimulai.",
 "The engine is busy. Type \"stop\" first.": "Mesin sedang sibuk. Ketik \"stop\" dulu.",
 "The engine is loading.": "Mesin sedang dimuat.",
 "The engine is not available yet.": "Mesin belum tersedia.",
 "The engine is searching. Type \"stop\" first, then try again.": "Mesin sedang mencari. Ketik \"stop\" dulu, lalu ulangi.",
 "The engine replies to each of your moves": "Mesin membalas setiap langkah Anda",
 "The floating window is only available in the Android app": "Jendela float hanya tersedia di aplikasi Android",
 "This phone has {n} cores. Too many will make it hot.": "HP ini punya {n} inti. Terlalu banyak membuat HP panas.",
 "Time (seconds)": "Waktu (detik)",
 "Too large may make the system close the app": "Terlalu besar bisa membuat sistem menutup aplikasi",
 "Top Alternative": "Top Alternatif",
 "Top Continuation": "Top Lanjutan",
 "Top Continuation = the next best move · Top Alternative = the best move in the previous position": "Top Lanjutan = langkah terbaik selanjutnya · Top Alternatif = langkah terbaik di posisi sebelumnya",
 "Tricky": "Rumit",
 "Turn the animation of moves, captures, castling and promotion on or off.": "Aktifkan atau matikan animasi perpindahan, tangkapan, rokade, dan promosi.",
 "Type": "Ketik",
 "UCI command, e.g. d  or  go depth 15": "perintah UCI, mis. d  atau  go depth 15",
 "Undo last move": "Batalkan langkah terakhir",
 "Unmute": "Aktifkan suara",
 "Unrated": "Tidak Dinilai",
 "Unrecognized PGN move at ply {n}: {t}": "Langkah PGN tidak dikenali pada ply {n}: {t}",
 "Use": "Pakai",
 "Provisional result · turn on Live Analysis to verify {n} positions": "Hasil sementara · nyalakan Live Analysis untuk memverifikasi {n} posisi",
 "Verifying key moves (depth {d}) · {n} positions left…": "Memverifikasi langkah penting (depth {d}) · sisa {n} posisi…",
 "Wait for the engine to be ready": "Tunggu mesin siap",
 "Waiting for the engine…": "Menunggu mesin…",
 "White": "Putih",
 "White to move": "Giliran putih",
 "White {w}% · Draw {d}% · Black {b}%": "Putih {w}% · Remis {d}% · Hitam {b}%",
 "You play as": "Anda bermain sebagai",
 "active": "aktif",
 "depth {d}/{s} · {nps} n/s · {nodes} nodes{done}": "depth {d}/{s} · {nps} n/s · {nodes} node{done}",
 "loading…": "memuat…",
 "opened in a browser": "dibuka di browser",
 "to stop the search. Options can only be changed while the engine is idle.": "untuk menghentikan pencarian. Opsi hanya bisa diubah saat mesin diam.",
 "{n} executed": "{n} dijalankan",
 "{n} moves added": "{n} langkah ditambahkan",
 "↻ Re-analyze the whole game": "↻ Analisis ulang seluruh permainan",
 "■ Stop move analysis": "■ Hentikan analisis langkah",
 "▶ Turn on Live Analysis": "▶ Aktifkan Live Analysis",
 "● Live Analysis: On": "● Live Analysis: Aktif",
 "● Live Analysis: On · Turn off": "● Live Analysis: Aktif · Matikan",
 "♟ Analyze the whole game": "♟ Analisis seluruh permainan"
};
  var lang = 'en', patterns = null, registry = null;

  function fill(s, p) {
    if (!p) return s;
    return s.replace(/\{(\w+)\}/g, function (m, k) { return p[k] !== undefined ? p[k] : m; });
  }
  function tr(key, p) {
    var s = key;
    if (lang === 'id' && Object.prototype.hasOwnProperty.call(ID, key)) s = ID[key];
    return fill(s, p);
  }
  function buildPatterns() {
    patterns = [];
    Object.keys(ID).forEach(function (k) {
      if (k.indexOf('{') < 0) return;
      var names = [], src = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, function (m, n) { names.push(n); return '(.+?)'; });
      patterns.push({ re: new RegExp('^' + src + '$'), names: names, out: ID[k] });
    });
  }
  // Pesan yang sudah terisi angka/teks (mis. "FEN: row 3 does not contain 8 squares").
  function trm(msg) {
    msg = String(msg === undefined || msg === null ? '' : msg);
    if (lang !== 'id') return msg;
    if (Object.prototype.hasOwnProperty.call(ID, msg)) return ID[msg];
    if (!patterns) buildPatterns();
    for (var i = 0; i < patterns.length; i++) {
      var m = patterns[i].re.exec(msg);
      if (m) { var p = {}; patterns[i].names.forEach(function (n, j) { p[n] = m[j + 1]; }); return fill(patterns[i].out, p); }
    }
    return msg;
  }

  // ---- markup statis: simpan teks asli (Inggris) sekali, tulis ulang saat bahasa berganti.
  var ATTRS = ['title', 'placeholder', 'aria-label'];
  function collect() {
    registry = [];
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) {
      var par = n.parentNode && n.parentNode.nodeName;
      if (par === 'SCRIPT' || par === 'STYLE') continue;
      var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(n.nodeValue);
      if (!m[2] || !/[A-Za-z]{2}/.test(m[2])) continue;
      registry.push({ node: n, attr: null, lead: m[1], orig: m[2], trail: m[3], cur: n.nodeValue });
    }
    Array.prototype.forEach.call(document.body.querySelectorAll('*'), function (el) {
      ATTRS.forEach(function (a) {
        var v = el.getAttribute(a);
        if (v) registry.push({ node: el, attr: a, lead: '', orig: v, trail: '', cur: v });
      });
    });
  }
  function applyDom() {
    if (!registry) collect();
    registry = registry.filter(function (r) {
      if (r.attr === null) {
        if (!r.node.parentNode || r.node.nodeValue !== r.cur) return false;           // teks dinamis: bukan milik kita lagi
        var t = r.lead + tr(r.orig) + r.trail; r.node.nodeValue = t; r.cur = t; return true;
      }
      if (!r.node.isConnected || r.node.getAttribute(r.attr) !== r.cur) return false;
      var v = tr(r.orig); r.node.setAttribute(r.attr, v); r.cur = v; return true;
    });
  }
  function setLang(l) {
    lang = l === 'id' ? 'id' : 'en';
    if (root.document && root.document.documentElement) root.document.documentElement.lang = lang;
  }

  root.I18N = { tr: tr, trm: trm, setLang: setLang, getLang: function () { return lang; }, applyDom: applyDom, dict: ID };
  root.tr = tr; root.trm = trm;
  if (typeof module !== 'undefined' && module.exports) module.exports = root.I18N;
})(typeof window !== 'undefined' ? window : globalThis);
