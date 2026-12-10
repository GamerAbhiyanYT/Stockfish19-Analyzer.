# Analisis Stockfish untuk Android

Aplikasi Android yang menjalankan **Stockfish 19 asli** (source resmi tag `sf_19`, tanpa modifikasi, dikompilasi
dengan NDK) langsung di HP. Anda bisa menganalisis posisi, bermain melawan mesin, dan mengatur sendiri **line
(MultiPV), depth, thread, hash, kekuatan, jaringan NNUE**, bahkan mengirim perintah UCI mentah lewat konsol.

## Cara membangun APK

**A. Tanpa Android Studio (paling mudah): GitHub Actions**
1. Buat repositori GitHub dan unggah seluruh isi folder ini.
2. Buka tab **Actions → Bangun APK → Run workflow**.
3. Setelah selesai (±10–15 menit), unduh artifact `analisis-stockfish-apk`, ekstrak, pasang `app-release.apk` di HP
   (izinkan "pasang dari sumber tidak dikenal").

**B. Android Studio**
1. Buka folder ini (File → Open). Biarkan Gradle sync; Studio akan mengunduh SDK 35 dan NDK 27.2 bila belum ada.
2. Build → Build APK(s), atau tekan Run dengan HP tersambung.

Saat build, Gradle **mengunduh otomatis jaringan NNUE resmi** (±98 MB) dari tests.stockfishchess.org (cadangan:
GitHub official-stockfish/networks) dan memverifikasi checksum SHA-256-nya. Bila unduhan gagal, unduh manual dari
`https://tests.stockfishchess.org/api/nn/nn-1a298aa575a0.nnue` dan taruh di `app/src/main/assets/nets/`.
Ukuran APK ±110 MB.

## Fitur
- **Analisis posisi**: evaluasi, WDL, panah langkah terbaik, hingga 10 line sekaligus dengan PV dalam notasi SAN. Ketuk
  satu line untuk memainkan langkahnya.
- **Review seluruh permainan**: impor PGN atau mainkan langkah di papan, lalu tekan "Analisis seluruh permainan".
  Setiap ply dinilai dengan Stockfish 19 berdasarkan perubahan evaluasi sebelum/sesudah langkah. Label meliputi
  Brilliant, Great, Best, Excellent, Good, Inaccuracy, Mistake, dan Blunder. Ketuk hasil untuk melompat ke posisi itu.
  Label Brilliant memakai heuristik pengorbanan bidak dan tetap merupakan estimasi aplikasi, bukan klasifikasi resmi Chess.com.
- **Main lawan mesin**: pilih warna, batasi kekuatan (Elo 1320–3190) atau Skill Level 0–20, waktu/depth per langkah.
- **Pengaturan mesin**: Lines, batas analisis (tanpa batas / depth / detik), Thread, Hash, dan **semua opsi UCI**
  yang dilaporkan Stockfish dibuat otomatis (Move Overhead, Syzygy, WDL, dll.).
- **Jaringan NNUE**: ganti atau impor berkas `.nnue` lain yang kompatibel dengan Stockfish 19.
- **Konsol UCI**: lihat semua dialog dengan mesin dan ketik perintah sendiri.
- Riwayat langkah, impor/salin/bagikan PGN, salin/tempel FEN, papan putar, tema gelap, layar dijaga menyala saat analisis.

## Struktur
| Bagian | Fungsi |
|---|---|
| `app/src/main/cpp/stockfish/` | Source Stockfish 19 resmi (tidak diubah) |
| `app/src/main/cpp/stockfish_jni.cpp` | Menjalankan `main()` Stockfish di thread, menyambungkan stdin/stdout ke pipe |
| `app/src/main/java/.../EngineBridge.java` | Kirim/terima baris UCI |
| `app/src/main/java/.../NetStore.java` | Kelola berkas NNUE (bawaan, impor, pengaman jika jaringan salah) |
| `app/src/main/assets/www/` | Antarmuka (HTML/JS): `chess.js` aturan, `engine.js` protokol UCI, `app.js` UI |
| `tools/` | Uji otomatis (lihat bawah) |

## Uji otomatis (di komputer, tanpa Android)
- `node tools/perft_test.js` — aturan catur diuji dengan nilai perft baku.
- `node tools/engine_test.js` — state machine UCI (termasuk skenario yang bisa membuat Stockfish deadlock).
- `tools/host_test.sh` — mengompilasi Stockfish + jembatan JNI di Linux dan menjalankan handshake UCI sungguhan.
- `NODE_PATH=$(npm root -g) node tools/ui_test.js` — UI di Chromium dengan mesin palsu.

## Catatan penting
- **Dot-product ARMv8.2** sengaja mati agar jalan di semua HP arm64. Untuk HP baru (±2018+) yang lebih cepat,
  tambahkan `'-DSF_ARM_DOTPROD=ON'` pada `arguments` CMake di `app/build.gradle`. HP lama bisa crash bila diaktifkan.
- Stockfish memanggil `exit()` bila jaringan NNUE tidak cocok; di aplikasi ini proses ikut berhenti. Jaringan impor
  yang bermasalah otomatis dihapus pada pembukaan berikutnya dan aplikasi kembali ke jaringan bawaan.
- Mesin tidak bisa di-restart dalam satu proses; tutup paksa aplikasi bila mesin berhenti.
- Analisis dihentikan saat aplikasi masuk latar belakang (hemat baterai) dan dilanjutkan saat dibuka lagi.
- Lisensi: **GPL-3.0-or-later** (karena memuat Stockfish). Lihat `NOTICE.md`.
