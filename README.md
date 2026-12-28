# Analisis Stockfish (Stockfish 19 Analyzer) untuk Android

Aplikasi analisis catur yang menjalankan **Stockfish 19** langsung di HP, tanpa internet. Source mesinnya resmi
(tag `sf_19`, tidak diubah) dan dikompilasi dengan Android NDK.

**English:** an offline Android chess analyzer powered by the unmodified Stockfish 19 engine, with game review,
move classification and play-against-engine mode. The app UI is in English by default (Indonesian is available).
[Download the latest APK](https://github.com/GamerAbhiyanYT/Stockfish19-Analyzer./releases/latest).

## Unduh dan pasang

1. Buka **[rilis terbaru](https://github.com/GamerAbhiyanYT/Stockfish19-Analyzer./releases/latest)**.
2. Di bagian **Assets**, unduh berkas `.apk` (ukurannya lebih dari 100 MB karena memuat jaringan NNUE).
3. Buka berkas itu di HP. Bila diminta, izinkan "pasang dari sumber tidak dikenal".

**Syarat:** Android 8.0 atau lebih baru, CPU 64-bit (`arm64-v8a` atau `x86_64`). HP 32-bit tidak didukung.

> **Memperbarui dari versi lama:** bila Android menolak memasang APK baru, hapus dulu versi lama. Tiap build
> ditandatangani dengan kunci debug yang bisa berbeda. Menghapus aplikasi juga menghapus pengaturannya, jadi simpan
> dulu PGN yang penting.

## Cara pakai

- **Ganti bahasa:** tab **Settings**, pilih English atau Bahasa Indonesia.
- **Analisis posisi:** jalankan langkah di papan. Evaluasi, garis mesin, dan panah saran muncul otomatis selama
  Live Analysis menyala.
- **Review permainan:** tab **Moves**, tempel PGN atau FEN lalu muat. Kemudian di tab **Analysis** tekan
  **Analyze the whole game**. Tunggu sampai tabel ringkasan muncul; di HP yang lambat ini bisa beberapa menit.
- **Jendela mengambang:** tab **Settings** → **Open Floating Window**. Android akan meminta izin "tampil di atas aplikasi lain".

## Fitur

- Evaluation bar, WDL, garis mesin dalam notasi SAN, dan panah saran.
- Review seluruh permainan dengan grafik evaluasi, perkiraan akurasi, dan tabel klasifikasi:
  Brilliant, Great, Tricky, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder, serta Forced.
- Kartu penjelasan singkat (Coach) dan ikon klasifikasi pada bidak yang dijalankan.
- Nama opening (data Lichess).
- Bermain melawan mesin, dengan batas kekuatan (Elo atau Skill Level) dan jam opsional.
- Pengaturan mesin (Lines, Threads, Hash, dan opsi UCI lain), ganti jaringan `.nnue`, serta konsol UCI.
- Impor, ekspor, dan salin PGN/FEN; papan bisa diputar; efek suara.

> **Tentang klasifikasi langkah:** label dan akurasi adalah **perkiraan aplikasi ini sendiri**, bukan hasil resmi
> Chess.com. Rumus Chess.com tidak seluruhnya dipublikasikan, jadi hasilnya bisa berbeda. Hasil juga bisa sedikit
> berubah antar-analisis, tergantung kecepatan HP, depth, dan jumlah thread.

## Privasi dan izin

Aplikasi tidak meminta izin internet; analisis berjalan sepenuhnya di HP. Izin "tampil di atas aplikasi lain" dan
layanan latar depan hanya dipakai untuk jendela mengambang.

## Laporkan masalah

Buka [Issues](https://github.com/GamerAbhiyanYT/Stockfish19-Analyzer./issues) dan sertakan: model HP, versi Android,
nomor rilis (misalnya `apk-build-128`), PGN atau FEN, langkah untuk mengulang masalah, serta screenshot atau isi tab
**Console**.

Mohon gunakan aplikasi ini untuk belajar dan meninjau permainan. Memakai bantuan mesin saat bermain melawan orang
lain melanggar aturan fair play.

## Membangun sendiri

**GitHub Actions (tanpa Android Studio):** fork repositori ini, buka **Actions → Bangun APK → Run workflow**, lalu
unduh artifact `analisis-stockfish-apk`.

**Android Studio:** buka folder proyek, biarkan Gradle sync (SDK 35, NDK 27.2), lalu **Build → Build APK(s)**.
Untuk suara dan nama opening, jalankan dulu `node tools/build_sounds.js` dan `node tools/build_openings.js`
(workflow GitHub juga mengunduh database opening Lichess sebelum langkah kedua).

Gradle mengunduh jaringan NNUE resmi secara otomatis dan memeriksa checksum-nya. Bila gagal, unduh
`https://tests.stockfishchess.org/api/nn/nn-1a298aa575a0.nnue` dan taruh di `app/src/main/assets/nets/`.

**Catatan teknis:** optimasi dot-product ARMv8.2 sengaja dimatikan agar berjalan di semua HP arm64. Untuk
mengaktifkannya, tambahkan `'-DSF_ARM_DOTPROD=ON'` pada argumen CMake di `app/build.gradle` (HP lama bisa crash).

## Struktur proyek

| Bagian | Fungsi |
|---|---|
| `app/src/main/cpp/stockfish/` | Source Stockfish 19 resmi |
| `app/src/main/cpp/stockfish_jni.cpp` | Menjalankan Stockfish di thread dan menyambungkan stdin/stdout |
| `app/src/main/java/` | Aktivitas, jembatan UCI, jaringan NNUE, jendela mengambang |
| `app/src/main/assets/www/` | Antarmuka HTML/JS: aturan catur, protokol UCI, klasifikasi, UI |
| `tools/` | Skrip build dan tes (contoh: `node tools/perft_test.js`, `node tools/engine_test.js`) |

## Lisensi dan atribusi

**GPL-3.0-or-later**, karena memuat Stockfish. Lihat [`LICENSE`](LICENSE) dan [`NOTICE.md`](NOTICE.md). Bila Anda
membagikan APK, sediakan juga source code-nya.

- [Stockfish](https://stockfishchess.org) oleh [para pengembang Stockfish](https://github.com/official-stockfish/Stockfish).
- Nama opening: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).

Proyek pribadi, tidak berafiliasi dengan tim Stockfish, Chess.com, atau Lichess.
