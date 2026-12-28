# Classification V5 — cara kerja & integrasi

**Rumus CP → Expected Points (EP)** (sisi yang melangkah, cp dibatasi ±2000):
`EP = 1 / (1 + e^(−0.00368208 × cp))` — `ClassificationV5.cpToEp(cp)`. EP dihitung dari kurva CP (konsisten di seluruh app); WDL hanya dipakai untuk sensitivitas posisi imbang dan sebagai bukti tambahan.
Kehilangan EP (EPL) = EP(langkah terbaik) − EP(langkah dimainkan).

| Label | Aturan ringkas |
|---|---|
| Brilliant | pengorbanan perwira, EPL ≤ 0,02, EP sebelum < 0,95 (belum menang telak), EP sesudah ≥ 0,50, bukan rekaptur/skak |
| Great | langkah terbaik yang unik: selisih ke #2 ≥ 250 cp (atau 135/100 cp setelah kesalahan lawan) |
| Tricky | EPL 0,02–0,10 + lawan hanya punya satu balasan bagus (MultiPV); badge bisa disembunyikan di Settings |
| Best | peringkat #1 Stockfish (EPL 0, tanpa toleransi) |
| Excellent / Good | EPL ≤ 0,02 / ≤ 0,05 |
| Book | ada di database pembukaan (Lichess `openings.js`) dan |eval| ≤ 1,30 |
| Inaccuracy / Mistake | EPL < 0,10 / < 0,20 |
| Miss | gagal menghukum Mistake/Blunder lawan |
| Blunder | EPL ≥ 0,20 dan kerusakan nyata (EPL ≥ 0,35, bidak bisa direbut, atau mat) |

MultiPV: Live Analysis, antrean klasifikasi, dan Review memakai MultiPV 4 (≥ 3 dibutuhkan untuk Great/Tricky).

**Integrasi ke app.js** (sudah terpasang): `gradeFromRecs` mengirim fakta ke `ClassificationV5.classify(x)` → `[label, simbol, kelas, pending]`.
Warna + komentar singkat: `ClassificationV5.describe(kelas, 'id'|'en')` → `{label, symbol, color, comment}`; dipakai `renderLines()` untuk baris `#gradeNote` di bawah papan.
`index.html` memuat `classification-v3.js`, `-v4.js`, `-v5.js` sebelum `app.js`. Workflow `build-apk.yml` tidak perlu diubah (semua berkas ada di `assets/www`).
