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
