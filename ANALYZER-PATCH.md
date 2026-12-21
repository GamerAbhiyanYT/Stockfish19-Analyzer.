# Patch: Chess Analyzer + Stockfish 19

## Tambahan
- Review seluruh permainan dari PGN atau langkah yang dimainkan di papan.
- Evaluasi Stockfish 19 pada setiap posisi sebelum/sesudah ply dengan depth yang dapat dipilih.
- Klasifikasi: Brilliant, Great, Best, Excellent, Good, Inaccuracy, Mistake, Blunder.
- Daftar hasil dapat diketuk untuk melompat ke posisi terkait.
- Import PGN mendukung SAN umum, header FEN, komentar, NAG, dan variasi dalam tanda kurung.

## Catatan klasifikasi
Penilaian dihitung dari perubahan evaluasi engine dengan sudut pandang pemain yang melangkah.
Label Brilliant memakai heuristik langkah terbaik + pengorbanan material yang tampak aman secara evaluasi.
Ini bukan algoritma resmi Chess.com/Lichess; depth, perangkat, dan posisi dapat memengaruhi hasil.

## Validasi
- `node --check app/src/main/assets/www/app.js` — lulus
- `node tools/perft_test.js` — lulus
- `node tools/engine_test.js` — lulus
- Uji parser PGN singkat (Ruy Lopez) — lulus
- UI test Playwright belum dijalankan karena paket `playwright` tidak tersedia di lingkungan build.

## APK
APK belum dapat dikompilasi di lingkungan ini karena Gradle Wrapper harus mengunduh Gradle dari `services.gradle.org`, sedangkan koneksi DNS jaringan build tidak tersedia. Jaringan NNUE Stockfish 19 juga diunduh otomatis oleh Gradle saat build. Untuk menghasilkan APK, buka proyek di Android Studio dengan koneksi internet atau jalankan workflow GitHub Actions `Bangun APK` yang sudah tersedia.


## Perbaikan: Live Analysis mati setelah beberapa langkah + klasifikasi tidak akurat

### Penyebab
- `afterChange()` menjadwalkan Live Analysis, lalu langsung memulai "Quick Review" yang memakai mesin yang sama dan
  menimpa job Live Analysis yang menunggu. Quick Review lalu berantai ke semua ply yang belum dinilai (depth 10),
  sehingga Live Analysis tertinggal / tidak pernah matang dan panah berhenti.
- Evaluasi "sebelum" dan "sesudah" langkah dicari dengan dua pencarian terpisah di depth 10, sehingga kebisingan
  evaluasi langsung masuk ke label (terutama di posisi taktis).

### Perbaikan (`app/src/main/assets/www/app.js`)
- **Satu pemilih pekerjaan mesin** (`scheduleEngine`): Review penuh > giliran mesin > **Live Analysis** > antrean klasifikasi.
  Antrean klasifikasi hanya jalan bila Live Analysis posisi aktif sudah matang (depth >= 12) dan sesudah jeda 1,5 dtk;
  Live Analysis yang belum matang tidak pernah digantikan. Setelah satu pencarian klasifikasi, mesin kembali ke Live Analysis.
- **Cache evaluasi per posisi** (`evalCache`, kunci = 4 kolom pertama FEN): hasil Live Analysis disalin otomatis.
  Evaluasi "sebelum" suatu langkah = evaluasi "sesudah" langkah sebelumnya (posisi yang sama, satu pencarian).
  Pada kasus normal klasifikasi tidak butuh pencarian tambahan sama sekali.
- Pencarian klasifikasi: `depth 16 movetime 3000` (ply terbaru) / 1200 ms (backfill), MultiPV 2. Hasil sebagian
  yang dibatalkan tetap disimpan bila depth >= 12.
- **Verifikasi taktis**: kandidat Brilliant/Great dan Mistake/Blunder/Miss pada 6 ply terakhir dicek ulang di
  depth 20 sebelum label final. Brilliant/Great tidak diberikan sebelum terverifikasi (sementara tampil "Best").
- **Brilliant diperketat**: terbaik/hampir terbaik (rugi <= 1,5%), pengorbanan nyata yang bertahan sampai ply ke-4 PV
  (bukan pertukaran impas), sebelumnya belum menang telak (< 85%), sesudahnya tidak buruk (>= 50%), bukan rekaptur,
  dan alternatif terbaik berikutnya minimal 4% lebih buruk.
- **Great diperketat**: langkah terbaik yang kritis (kalah -> imbang / imbang -> menang dengan selisih >= 12%, atau
  satu-satunya langkah dengan selisih >= 20%), bukan rekaptur, sebelumnya belum menang telak (< 90%).
- **Batas keparahan** saat posisi masih jelas menang (>= 90% paling buruk Good, >= 80% Inaccuracy, >= 65% Mistake).
- Bila langkah yang dimainkan = baris ke-2 mesin, skornya diambil dari pencarian yang sama (tanpa noise tambahan).
- Terminal (skakmat/stalemate) dinilai dari aturan, bukan dari mesin.
- Batas Live Analysis (depth/waktu) tercapai: hasil dan panah tetap tampil, tidak diulang tanpa henti.
- Top Lanjutan/Top Alternatif selalu mengikuti posisi terbaru (Top Alternatif memakai cache posisi sebelumnya).
- Hasil Review penuh ikut mengisi cache.

### Uji baru
- `tools/live_queue_test.js` (Playwright + mesin palsu): 24 ply, langkah cepat, navigasi bolak-balik; memastikan
  baris Live Analysis dan panah tetap ada serta mesin kembali ke `go infinite`. Pada kode lama tes ini GAGAL.
- `tools/grade_test.js`: aturan Brilliant / Great / Blunder / batas keparahan / pengorbanan vs pertukaran impas.
- Belum diuji dengan Stockfish asli di HP (build APK butuh jaringan); mohon uji di perangkat.

### Perbaikan: tombol "Papan Baru" tidak mereset
WebView Android tanpa `WebChromeClient` membuat `window.confirm()` selalu mengembalikan `false` tanpa dialog,
sehingga Papan Baru tidak berbuat apa-apa bila sudah ada langkah (hanya "Batalkan langkah terakhir" yang jalan).
Sekarang Papan Baru mereset instan ke posisi awal tanpa konfirmasi. Hapus jaringan NNUE memakai dialog di dalam
halaman (`askConfirm`). Uji: `node tools/new_board_test.js`.

### Nama pembukaan (ECO) + Book dari database
- `www/openings.js` (dihasilkan `tools/build_openings.js`) berisi nama pembukaan per posisi (kunci = 4 kolom FEN,
  jadi transposisi dikenali) dan seluruh posisi sepanjang jalur teori. Label "📖 ECO · Nama" tampil di bawah status
  papan, plus toast saat pembukaan berganti. Book = posisi sesudah langkah ada di jalur teori (batas 40 ply).
- Sumber: `tools/openings_seed.tsv` (166 pembukaan bawaan, tervalidasi legal) + database Lichess chess-openings (CC0,
  ±3.500 pembukaan) yang diunduh otomatis oleh workflow "Bangun APK" sebelum build. Bila unduhan gagal, daftar
  bawaan tetap dipakai. Pembukaan sendiri (mis. nama gambit tidak resmi) bisa ditambah di baris baru `openings_seed.tsv`
  (format: ECO <tab> nama <tab> PGN), lalu `node tools/build_openings.js`.
- Uji: `node tools/opening_test.js`; tabel ambang klasifikasi: `node tools/grade_test.js`.

## Pembaruan terbaru

- **Satu sumber klasifikasi**: daftar Review, daftar Langkah, dan lencana di papan kini membaca `moveGrades` (cache eval per posisi), jadi selalu sama.
- **Brilliant lebih ketat**: guard `alreadyHanging` (langkah seperti 10.a4 / 11.Ra3 tidak lagi Brilliant palsu). Brilliant/Great hanya final setelah verifikasi dalam (depth 20); sebelumnya tampil "Best" sementara.
- **Review depth default 18**, label pembukaan hanya nama (ECO ada di tooltip).
- **Animasi gerak bidak** (`app.js`, `renderBoard`): bidak bergeser mulus untuk maju/mundur langkah, makan (bidak memudar), rokade, en passant, promosi; kuda sedikit "melompat". Lompatan jauh (Awal/Akhir/Papan baru) tidak dianimasikan; drag-and-drop tidak dianimasikan ulang. Pengaturan di tab Mesin → Tampilan: sakelar animasi + kecepatan (cepat/normal/lambat). Otomatis mati bila Android memakai "hapus animasi".
- Tes baru: `tools/sync_test.js`, `tools/anim_test.js`.

## Akurasi klasifikasi (19 Des)

- Penyebab label keliru di video (mis. 2...f6 "Mistake" padahal Blunder): kesalahan berat dinilai dari pencarian cepat (depth ~10-16, 1,2 dtk) dan hanya 6 ply terakhir yang diverifikasi.
- Sekarang: Mistake/Blunder/Miss dari evaluasi yang belum diverifikasi tampil sementara sebagai **Inaccuracy (pending)**; seluruh langkah Inaccuracy ke atas, Tricky, Brilliant, Great diverifikasi dalam (depth 20, 8 dtk) di seluruh partai, lalu label penuh dipakai.
- Pencarian cepat 2,5 dtk (sebelumnya 1,2); percobaan ulang memakai waktu lebih lama. Review depth >= 18 dianggap terverifikasi.
- Tes baru: `tools/verify_test.js`.

## Penggabungan dengan versi ChatGPT terbaru (19 Des)

- Dasar: ZIP ChatGPT terbaru (animasi overlay, suara, tombol putar, efek skak/mat, Expected Points di `gradeMove`) + semua perbaikan akurasi di atas.
- Perbaikan pada perubahan ChatGPT: (1) `Miss` memakai ambang `loss > 5` padahal loss kini pecahan 0-1 → tidak pernah muncul; kini `> 0.05`. (2) Batas keparahan untuk posisi yang masih jelas menang hilang → dikembalikan dalam satuan EP. (3) Pembanding "setara terbaik" memakai EP.
- `grade_test` disesuaikan ke tabel Expected Points (cp/240).

## Animasi "mulus" + suara lebih keras (19 Des)

Penyebab patah-patah pada versi sebelumnya: overlay `position:fixed` dengan klon bidak, animasi `filter` (drop-shadow/brightness/blur) yang memaksa repaint tiap frame di WebView, bidak tujuan disembunyikan lalu dimunculkan, dan pekerjaan berat (daftar langkah, panah, mesin Stockfish di semua core) berjalan di frame yang sama dengan awal animasi.

- **Satu jalur animasi** (`planAnim`/`runAnimations` di `renderBoard`): bidak asli digeser dengan teknik FLIP, hanya `transform`, easing easeOutQuint, durasi 190-370 ms sesuai jarak. Berlaku untuk ketuk, seret, maju/mundur, autoplay, langkah mesin, rokade, en passant, promosi. Serpihan bidak dimakan hanya transform/opacity dan pecah saat penyerang tiba.
- **Pekerjaan berat ditunda** (`afterChange`): papan digambar dulu; daftar langkah/panah dirender 40 ms sesudahnya; mesin baru mulai setelah animasi selesai. Render dari info mesin dan regrade juga menunggu animasi (`whenBoardIdle`). Pemanggilan beruntun digabung.
- **Efek skak/skakmat** tidak lagi menganimasikan `filter` (CSS tambahan di akhir `style.css`).
- **Suara**: WebAudio (tanpa jeda), penguat sampai 4x (slider 100% = +12 dB) dengan limiter agar tidak pecah; 12 file mp3 dikompres dan dinormalkan lebih keras; disematkan di `sounds.js` (`node tools/build_sounds.js` untuk membuat ulang). Cadangan: elemen audio.
- Tes baru: `tools/smooth_test.js`.
## Jendela float memakai UI aplikasi yang asli (20 Des)

- Sebelumnya `floating.html` adalah halaman terpisah (papan huruf unicode, teks UCI mentah, depth 18 tetap). Sekarang `FloatingAnalysisService` memuat `index.html?float=1`: papan bergambar, bar evaluasi, panah, label klasifikasi, Live Analysis, daftar langkah, Review, tab Mesin/Konsol - sama persis dengan aplikasi. `floating.html` dihapus (boleh dihapus dari repo).
- Service menyediakan jembatan `Android` yang setara dengan `MainActivity` (init, send, pref, nets, copy/paste/share) + `isFloat()`. Permainan jendela float disimpan terpisah (`ui_float`); nilai awal pengaturan (tampilan, suara, mesin) diwarisi dari aplikasi utama.
- Header native bergaya aplikasi (logo hijau, judul, label FLOAT, minimize, tutup); bisa diseret (bug arah seret karena `Gravity.END` diperbaiki), bisa diubah ukuran lewat pegangan pojok kanan bawah, posisi/ukuran diingat.
- `FLAG_HARDWARE_ACCELERATED` ditambahkan: tanpa ini WebView di jendela overlay dirender software (animasi patah-patah).
- Tombol FLOAT memindahkan aplikasi utama ke latar (`moveTaskToBack`) supaya mesin diserahkan bersih; `onAppResume` menerapkan ulang opsi mesin.
- `style.css`: blok `html.float` (papan menyesuaikan ukuran jendela). Tes baru: `tools/float_test.js`.
- `tools/mock_android.js` (versi tanpa perbaikan skakmat) diganti; `openings.js` dibuat ulang dengan `tools/build_openings.js` (versi repo sebelumnya basi, tanpa `OPENING_BOOK_MOVES`); `live_queue_test`/`verify_test` disesuaikan dengan default baru (depth 18, DEEP_OK 12).

## Sudut pandang pengguna + angka bar evaluasi (20 Des)

- Sisi di bawah papan = pengguna (papan dibalik = pengguna hitam). Skor besar dan skor tiap baris Live Analysis ditampilkan dari sudut pandang pengguna (positif = pengguna unggul); status menambahkan "(Anda)"/"(lawan)"; panah hijau = saran untuk pengguna, panah merah = perkiraan balasan lawan. Sakelar "Sudut pandang saya" di Pengaturan > Tampilan. Tes: `tools/pov_test.js`.
- Bar evaluasi menampilkan angka di sisi yang unggul (pion; "M3" = mat dalam 3 langkah), lebar 26px.

## Float ke Pengaturan, angka Evaluation Bar, Papan Baru
- **Tombol FLOAT**: tombol biru melayang (di Java) dihapus karena menutupi header/status mesin. Sekarang tombol besar biru
  "Buka Jendela Float" ada di tab **Pengaturan** (dulu "Mesin") bagian "Aksi cepat". Jembatan baru `Android.openFloat()`
  di `MainActivity.java`. Disembunyikan di dalam jendela float itu sendiri.
- **Papan Baru**: dipindah dari tab Langkah (bersebelahan dengan "Batalkan langkah terakhir") ke "Aksi cepat" di tab
  Pengaturan: tombol merah besar, jarak 18 px dari tombol lain. Tetap instan (satu ketukan, tanpa confirm()).
- **Evaluation Bar**: angka kini bertanda dari sudut pandang Anda (+1.5 = Anda unggul 1,5 pion, −1.5 = lawan unggul,
  M3 = skakmat 3 langkah), ukuran font menyesuaikan panjang teks (10/9/8 px) dan tidak pernah keluar dari bar.
  Gaya penting angka & lebar bar juga ditulis inline di index.html supaya tetap benar walau style.css lama.
  `--bs` dikoreksi (100vw-62px): sebelumnya papan lebih lebar dari ruang yang ada sehingga bar tergencet.
- Tes: `tools/quick_test.js` (baru). `mock_android.js`: timer pencarian lama tidak lagi mematikan pencarian baru
  (penyebab tes sesekali gagal, bukan bug aplikasi).


## Classification V2 — evaluasi MultiPV 1–4

- Live Analysis, antrean klasifikasi, dan Game Review meminta hingga empat kandidat engine (MultiPV 4) ketika Move Classification aktif.
- Cache menyimpan langkah, skor, PV, dan depth tiap kandidat. Format cache lama yang hanya memiliki PV1/PV2 tetap dapat dibaca; Game Review akan menghitung ulang posisi yang belum memiliki empat kandidat.
- Klasifikasi mencari langkah yang dimainkan di seluruh kandidat PV1–PV4. Skor langkah diambil dari kandidat yang sama, bukan membandingkan evaluasi sesudah langkah dengan skor kandidat yang tidak cocok.
- Brilliant tetap mensyaratkan langkah hampir terbaik, pengorbanan nyata/meninggalkan perwira yang valid, posisi tidak sudah menang telak, bukan rekaptur, dan verifikasi depth. PV2–PV4 sekarang dapat menjadi sumber PV pengorbanan bila langkah itu kandidat engine.
- Great tetap mensyaratkan langkah terbaik yang kritis. Label lain (Best, Excellent, Good, Tricky, Inaccuracy, Mistake, Blunder, Miss, Forced, dan Book) memakai alur klasifikasi yang sama.
- Ini implementasi heuristik aplikasi yang terinspirasi kategori Game Review, bukan source code internal atau algoritma resmi Chess.com. MultiPV 4 menambah beban CPU dibanding MultiPV 2.

## Validasi Classification V2

- Pemeriksaan sintaks JavaScript menggunakan parser V8 pada berkas app.js — lulus setelah patch.
- Build Android/GitHub Actions dan uji pada perangkat fisik harus menunggu hasil workflow dan pengujian Redmi/HyperOS.
