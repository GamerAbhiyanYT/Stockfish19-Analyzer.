/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (memuat Stockfish). Lihat app/src/main/cpp/stockfish/Copying.txt
 */
package com.gamerabhiyan.stockfish;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;

/**
 * Mengelola berkas jaringan NNUE di filesDir/nets.
 * - Jaringan bawaan (assets/nets, diunduh Gradle saat build) disalin sekali.
 * - Jaringan impor pengguna divalidasi header-nya.
 * - "Percobaan" (trial): Stockfish memanggil exit() bila jaringan tidak cocok, sehingga proses mati.
 *   Sebelum memakai jaringan non-bawaan kami catat penanda; bila saat dibuka lagi penanda masih
 *   ada berarti jaringan itu membuat mesin mati -> dihapus dan kembali ke bawaan.
 */
final class NetStore {
    /** 4 byte pertama berkas .nnue Stockfish 19 (nnue_common.h: Version), little-endian. */
    private static final int MAGIC = 0x6A448AFA;
    private static final long MIN_SIZE = 1L << 20;

    private final Context ctx;
    private final SharedPreferences prefs;
    private final File dir;

    NetStore(Context c) {
        ctx = c.getApplicationContext();
        prefs = ctx.getSharedPreferences("nets", Context.MODE_PRIVATE);
        dir = new File(ctx.getFilesDir(), "nets");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
    }

    static String defaultName() {
        return BuildConfig.NET_NAME;
    }

    File file(String name) {
        return new File(dir, name);
    }

    /** Salin jaringan bawaan dari assets bila belum ada. Aman dipanggil berulang. */
    void ensureBundled() throws IOException {
        File out = file(defaultName());
        if (out.isFile() && out.length() >= MIN_SIZE) return;
        InputStream in;
        try {
            in = ctx.getAssets().open("nets/" + defaultName());
        } catch (IOException e) {
            return; // tidak dibundel; pengguna bisa mengimpor
        }
        copyAtomically(in, out);
    }

    private static void copyAtomically(InputStream in, File out) throws IOException {
        File tmp = new File(out.getPath() + ".part");
        try (InputStream src = in; FileOutputStream dst = new FileOutputStream(tmp)) {
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = src.read(buf)) > 0) dst.write(buf, 0, n);
            dst.getFD().sync();
        } catch (IOException e) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            throw e;
        }
        if (out.exists() && !out.delete()) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            throw new IOException(Lang.t(ctx, "Cannot overwrite ", "Tidak bisa menimpa ") + out.getName());
        }
        if (!tmp.renameTo(out)) throw new IOException(Lang.t(ctx, "Failed to rename ", "Gagal menamai ulang ") + out.getName());
    }

    String active() {
        String a = prefs.getString("active", defaultName());
        if (file(a).isFile()) return a;
        if (file(defaultName()).isFile()) return defaultName();
        String[] all = dir.list((d, n) -> n.endsWith(".nnue"));
        return all != null && all.length > 0 ? all[0] : null;
    }

    void setActive(String name) {
        prefs.edit().putString("active", name).commit();
    }

    void beginTrial(String name) {
        prefs.edit().putString("trial", name).commit();
    }

    void endTrial() {
        prefs.edit().remove("trial").commit();
    }

    /** Dipanggil sekali saat proses baru mulai. Mengembalikan nama jaringan yang gagal, atau null. */
    String resolveCrashedTrial() {
        String bad = prefs.getString("trial", null);
        if (bad == null) return null;
        prefs.edit().remove("trial").commit();
        if (bad.equals(defaultName())) return null; // jaringan bawaan tak pernah dihapus otomatis
        //noinspection ResultOfMethodCallIgnored
        file(bad).delete();
        if (bad.equals(prefs.getString("active", null))) prefs.edit().putString("active", defaultName()).commit();
        return bad;
    }

    JSONObject describe(String name) throws Exception {
        File f = file(name);
        return new JSONObject()
                .put("name", name)
                .put("size", f.length())
                .put("path", f.getAbsolutePath())
                .put("isDefault", name.equals(defaultName()));
    }

    String listJson() throws Exception {
        JSONArray arr = new JSONArray();
        String[] names = dir.list((d, n) -> n.endsWith(".nnue"));
        if (names == null) names = new String[0];
        Arrays.sort(names);
        String act = active();
        for (String n : names) arr.put(describe(n).put("active", n.equals(act)));
        return arr.toString();
    }

    boolean exists(String name) {
        return isSafeName(name) && file(name).isFile();
    }

    boolean delete(String name) {
        if (!isSafeName(name) || name.equals(active()) || name.equals(defaultName())) return false;
        return file(name).delete();
    }

    static boolean isSafeName(String n) {
        return n != null && n.matches("[A-Za-z0-9._-]{1,100}") && !n.startsWith(".") && n.endsWith(".nnue");
    }

    /** Impor dari dokumen yang dipilih pengguna. Mengembalikan nama berkas hasil. */
    String importFrom(Uri uri) throws IOException {
        String name = "imported.nnue";
        try (Cursor c = ctx.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
        } catch (RuntimeException ignored) {
            // pakai nama bawaan
        }
        name = name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (name.startsWith(".")) name = "_" + name;
        if (!name.endsWith(".nnue")) name += ".nnue";
        if (name.length() > 100) name = name.substring(name.length() - 100);
        if (name.equals(defaultName())) throw new IOException(Lang.t(ctx, "That name is used by the built-in network; rename the file.", "Nama itu dipakai jaringan bawaan; ganti nama berkasnya."));

        File tmp = new File(dir, name + ".import");
        try (InputStream in = ctx.getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException(Lang.t(ctx, "Cannot open the file", "Tidak bisa membuka berkas"));
            byte[] head = new byte[4];
            int got = 0;
            while (got < 4) {
                int r = in.read(head, got, 4 - got);
                if (r < 0) break;
                got += r;
            }
            int magic = (head[0] & 0xFF) | (head[1] & 0xFF) << 8 | (head[2] & 0xFF) << 16 | (head[3] & 0xFF) << 24;
            if (got < 4 || magic != MAGIC)
                throw new IOException(Lang.t(ctx, "Not an NNUE network for Stockfish 19 (header mismatch).", "Bukan jaringan NNUE untuk Stockfish 19 (header tidak cocok)."));
            try (OutputStream out = new FileOutputStream(tmp)) {
                out.write(head);
                byte[] buf = new byte[1 << 16];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            }
        } catch (IOException e) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            throw e;
        }
        if (tmp.length() < MIN_SIZE) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            throw new IOException(Lang.t(ctx, "The file is too small to be an NNUE network.", "Berkas terlalu kecil untuk jaringan NNUE."));
        }
        File dst = file(name);
        if (dst.exists() && !dst.delete()) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            throw new IOException(Lang.t(ctx, "Cannot overwrite the old network (is it active?)", "Tidak bisa menimpa jaringan lama (sedang aktif?)"));
        }
        if (!tmp.renameTo(dst)) throw new IOException(Lang.t(ctx, "Failed to save the network", "Gagal menyimpan jaringan"));
        return name;
    }
}
