package com.gamerabhiyan.stockfish;

import android.content.Context;

/**
 * Bahasa antarmuka untuk teks asli Android (toast, notifikasi, pesan galat).
 * Pilihannya disimpan oleh halaman web (app.js) di SharedPreferences "ui" pada kunci "lang"
 * sebagai JSON: "en" (bawaan) atau "id".
 */
final class Lang {
    private Lang() {}

    static boolean isId(Context c) {
        try {
            String v = c.getApplicationContext().getSharedPreferences("ui", Context.MODE_PRIVATE).getString("lang", "");
            return v != null && v.contains("id");
        } catch (Exception e) {
            return false;
        }
    }

    /** English secara bawaan; Indonesia bila pengguna memilihnya di Pengaturan. */
    static String t(Context c, String en, String id) {
        return isId(c) ? id : en;
    }
}
