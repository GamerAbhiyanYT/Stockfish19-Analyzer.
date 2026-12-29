/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (memuat Stockfish). Lihat app/src/main/cpp/stockfish/Copying.txt
 */
package com.gamerabhiyan.stockfish;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;
import android.view.View;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int REQ_IMPORT = 41;
    private static final int REQ_OVERLAY = 42;
    private static final int REQ_FILE = 43;
    private static final String REPO_URL = "https://github.com/GamerAbhiyanYT/Stockfish19-Analyzer.";
    private ValueCallback<Uri[]> fileCallback;
    private static final int BG = 0xFF0F1419;

    private WebView web;
    private NetStore nets;
    private SharedPreferences ui;
    private final Handler main = new Handler(Looper.getMainLooper());

    // keluaran mesin dibatch agar WebView tidak kebanjiran evaluateJavascript
    private final Object lock = new Object();
    private final List<String> outBuf = new ArrayList<>();
    private boolean flushScheduled;
    private boolean destroyed;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        nets = new NetStore(this);
        ui = getSharedPreferences("ui", MODE_PRIVATE);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        web = new WebView(this);
        web.setBackgroundColor(BG);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // targetSdk 35 = edge-to-edge: beri ruang untuk status bar, navigasi, dan keyboard.
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);          // android_asset tetap bisa dibuka
        s.setAllowContentAccess(false);       // berkas yang dipilih pengguna tetap bisa dibaca lewat pemilih berkas
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        web.addJavascriptInterface(new Js(), "Android");
        // <input type="file"> (pindai gambar papan) butuh pemilih berkas dari sisi Android.
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("image/*");
                try {
                    startActivityForResult(i, REQ_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });
        web.loadUrl("file:///android_asset/www/index.html");
    }

    // Tombol kembali: biarkan halaman menutup layar/beranda dulu; keluar hanya bila sudah di beranda.
    @Override
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("window.appBack ? window.appBack() : false", value -> {
            if (!"true".equals(value)) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        callJs("onAppPause()");
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Setelah overlay ditutup, kembalikan aliran output ke WebView utama.
        if (!FloatingAnalysisService.isActive() && EngineBridge.isStarted()) {
            reportEngineProgress("Connecting the native Stockfish output bridge…");
            EngineBridge.setListener(new EngineBridge.Listener() {
                @Override public void onLine(String line) { pumpEngineOutput(line); }
                @Override public void onClosed() { callJs("onEngineClosed()"); }
            });
        }
        callJs("onAppResume()");
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        // Jangan memutus listener/mesin yang sedang dipakai service floating.
        if (!FloatingAnalysisService.isActive()) {
            EngineBridge.setListener(null);
            if (EngineBridge.isStarted()) EngineBridge.send("stop");
        }
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private void callJs(String code) {
        main.post(() -> {
            if (!destroyed && web != null) web.evaluateJavascript("window." + code, null);
        });
    }

    private void callJsFn(String fn, String jsonArg) {
        callJs(fn + "(" + jsonArg + ")");
    }

    private void pumpEngineOutput(String line) {
        synchronized (lock) {
            outBuf.add(line);
            if (flushScheduled) return;
            flushScheduled = true;
        }
        main.postDelayed(this::flushOutput, 40);
    }

    private void flushOutput() {
        String json;
        synchronized (lock) {
            flushScheduled = false;
            if (outBuf.isEmpty()) return;
            json = new JSONArray(outBuf).toString();
            outBuf.clear();
        }
        if (!destroyed && web != null) web.evaluateJavascript("window.onEngineLines(" + json + ")", null);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_OVERLAY) {
            if (Settings.canDrawOverlays(this)) openFloatingAnalysis();
            else Toast.makeText(this, Lang.t(this, "Floating window permission was not granted.", "Izin jendela mengambang belum diberikan."), Toast.LENGTH_SHORT).show();
            return;
        }
        if (req == REQ_FILE) {
            if (fileCallback != null) fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCallback = null;
            return;
        }
        if (req != REQ_IMPORT) return;
        if (res != RESULT_OK || data == null || data.getData() == null) {
            callJsFn("onNetImported", "{\"ok\":false,\"error\":\"" + Lang.t(this, "Import cancelled", "Impor dibatalkan") + "\"}");
            return;
        }
        final Uri uri = data.getData();
        toast(Lang.t(this, "Importing network…", "Mengimpor jaringan…"));
        new Thread(() -> {
            JSONObject r = new JSONObject();
            try {
                String name = nets.importFrom(uri);
                r.put("ok", true).put("name", name);
            } catch (Exception e) {
                try {
                    r.put("ok", false).put("error", String.valueOf(e.getMessage()));
                } catch (Exception ignored) {
                    // tidak mungkin
                }
            }
            callJsFn("onNetImported", r.toString());
        }, "net-import").start();
    }

    // Konversi dp agar ukuran tombol FLOAT konsisten di berbagai kepadatan layar.
    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private void toast(String m) {
        main.post(() -> Toast.makeText(this, m, Toast.LENGTH_SHORT).show());
    }

    /** Antarmuka yang dipanggil JavaScript. Berjalan di thread latar WebView. */
    private final class Js {
        @JavascriptInterface
        public void init() {
            reportEngineProgress("Starting background engine initialization…");
            try {
                new Thread(MainActivity.this::bootEngine, "engine-boot").start();
            } catch (Throwable e) {
                JSONObject failure = new JSONObject();
                put(failure, "Could not create engine startup thread: " + e);
                callJsFn("onNativeReady", failure.toString());
            }
        }

        @JavascriptInterface
        public boolean send(String cmd) {
            return EngineBridge.send(cmd);
        }

        @JavascriptInterface
        public String getPref(String k) {
            return ui.getString(k, "");
        }

        @JavascriptInterface
        public void setPref(String k, String v) {
            ui.edit().putString(k, v).apply();
        }

        @JavascriptInterface
        public int cores() {
            return Math.max(1, Runtime.getRuntime().availableProcessors());
        }

        @JavascriptInterface
        public String nets() {
            try {
                return nets.listJson();
            } catch (Exception e) {
                return "[]";
            }
        }

        /** Pilih jaringan; mengembalikan {"path":...}. Jaringan non-bawaan masuk masa percobaan. */
        @JavascriptInterface
        public String useNet(String name) {
            try {
                if (!nets.exists(name)) return "{}";
                nets.setActive(name);
                if (!name.equals(NetStore.defaultName())) nets.beginTrial(name);
                else nets.endTrial();
                return new JSONObject().put("path", nets.file(name).getAbsolutePath()).toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void netOk() {
            nets.endTrial();
        }

        @JavascriptInterface
        public boolean deleteNet(String name) {
            return nets.delete(name);
        }

        @JavascriptInterface
        public void importNet() {
            main.post(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                startActivityForResult(i, REQ_IMPORT);
            });
        }

        @JavascriptInterface
        public void setKeepAwake(boolean on) {
            main.post(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void copy(String text) {
            main.post(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("catur", text));
                Toast.makeText(MainActivity.this, Lang.t(MainActivity.this, "Copied", "Disalin"), Toast.LENGTH_SHORT).show();
            });
        }

        @JavascriptInterface
        public String paste() {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm == null || !cm.hasPrimaryClip() || cm.getPrimaryClip() == null || cm.getPrimaryClip().getItemCount() == 0)
                return "";
            CharSequence t = cm.getPrimaryClip().getItemAt(0).coerceToText(MainActivity.this);
            return t == null ? "" : t.toString();
        }

        @JavascriptInterface
        public int appBuild() {
            return BuildConfig.VERSION_CODE;
        }

        /** Hanya membuka halaman repo aplikasi ini di peramban. */
        @JavascriptInterface
        public void openUrl(String url) {
            if (url == null || !(url.equals(REPO_URL) || url.startsWith(REPO_URL + "/"))) return;
            main.post(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, Lang.t(MainActivity.this, "No browser found.", "Peramban tidak ditemukan."), Toast.LENGTH_SHORT).show();
                }
            });
        }

        // Dipanggil tombol "Buka Jendela Float" di tab Pengaturan.
        @JavascriptInterface
        public void openFloat() {
            main.post(MainActivity.this::openFloatingAnalysis);
        }

        @JavascriptInterface
        public void share(String text) {
            main.post(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, Lang.t(MainActivity.this, "Share PGN", "Bagikan PGN")));
            });
        }
    }

    private void openFloatingAnalysis() {
        if (!Settings.canDrawOverlays(this)) {
            Intent permission = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getPackageName()));
            startActivityForResult(permission, REQ_OVERLAY);
            return;
        }
        Intent service = new Intent(this, FloatingAnalysisService.class);
        if (android.os.Build.VERSION.SDK_INT >= 26) startForegroundService(service);
        else startService(service);
        // Aplikasi utama masuk latar (onPause menghentikan pencarian) supaya mesin diserahkan bersih ke jendela float.
        moveTaskToBack(true);
    }

    private void reportEngineProgress(String stage) {
        try {
            callJsFn("onNativeProgress", new JSONObject().put("stage", stage).toString());
        } catch (Exception ignored) {
            // Progress is diagnostic only; startup must continue.
        }
    }

    private void bootEngine() {
        JSONObject r = new JSONObject();
        try {
            reportEngineProgress("Checking previous engine/network state…");
            boolean fresh = !EngineBridge.isStarted();
            String crashed = fresh ? nets.resolveCrashedTrial() : null;
            reportEngineProgress("Preparing the Stockfish NNUE network…");
            nets.ensureBundled();
            String active = nets.active();

            EngineBridge.setListener(new EngineBridge.Listener() {
                @Override
                public void onLine(String line) {
                    pumpEngineOutput(line);
                }

                @Override
                public void onClosed() {
                    callJs("onEngineClosed()");
                }
            });
            reportEngineProgress(fresh ? "Starting Stockfish native engine…" : "Reusing the running Stockfish engine…");
            if (fresh && !EngineBridge.start(new File(getFilesDir(), "stockfish").getAbsolutePath())) {
                r.put("ok", false).put("error", Lang.t(this, "Failed to start Stockfish (JNI).", "Gagal menjalankan Stockfish (JNI)."));
            } else {
                reportEngineProgress("Native engine started; waiting for UCI handshake…");
                r.put("ok", true).put("fresh", fresh);
                if (crashed != null) r.put("crashedNet", crashed);
                if (active != null) r.put("net", nets.describe(active));
            }
        } catch (UnsatisfiedLinkError e) {
            put(r, Lang.t(this, "The native library does not match this phone's CPU: ", "Pustaka native tidak cocok dengan CPU HP ini: ") + e.getMessage());
        } catch (Exception e) {
            put(r, Lang.t(this, "Failed to prepare the engine: ", "Gagal menyiapkan mesin: ") + e.getMessage());
        } catch (Throwable e) {
            put(r, Lang.t(this, "Unexpected native startup failure: ", "Kegagalan startup native tak terduga: ") + e);
        }
        callJsFn("onNativeReady", r.toString());
    }

    private static void put(JSONObject r, String err) {
        try {
            r.put("ok", false).put("error", err);
        } catch (Exception ignored) {
            // tidak mungkin
        }
    }
}
