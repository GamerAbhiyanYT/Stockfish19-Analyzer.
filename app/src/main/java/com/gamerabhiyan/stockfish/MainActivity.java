/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (memuat Stockfish). Lihat app/src/main/cpp/stockfish/Copying.txt
 */
package com.gamerabhiyan.stockfish;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int REQ_IMPORT = 41;
    private static final int REQ_OVERLAY = 42;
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
        TextView floating = new TextView(this);
        floating.setText("FLOAT");
        floating.setTextColor(Color.WHITE);
        floating.setTextSize(12);
        floating.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        floating.setGravity(Gravity.CENTER);
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(0xFF2563EB);
        pill.setCornerRadius(dp(24));
        floating.setBackground(pill);
        floating.setElevation(dp(8));
        FrameLayout.LayoutParams fp = new FrameLayout.LayoutParams(dp(76), dp(42), Gravity.TOP | Gravity.END);
        fp.setMargins(0, dp(12), dp(12), 0);
        root.addView(floating, fp);
        floating.setOnClickListener(v -> openFloatingAnalysis());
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
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        web.addJavascriptInterface(new Js(), "Android");
        web.loadUrl("file:///android_asset/www/index.html");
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
            else Toast.makeText(this, "Izin jendela mengambang belum diberikan.", Toast.LENGTH_SHORT).show();
            return;
        }
        if (req != REQ_IMPORT) return;
        if (res != RESULT_OK || data == null || data.getData() == null) {
            callJsFn("onNetImported", "{\"ok\":false,\"error\":\"Impor dibatalkan\"}");
            return;
        }
        final Uri uri = data.getData();
        toast("Mengimpor jaringan…");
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
            new Thread(MainActivity.this::bootEngine, "engine-boot").start();
        }

        @JavascriptInterface
        public void send(String cmd) {
            EngineBridge.send(cmd);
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
                Toast.makeText(MainActivity.this, "Disalin", Toast.LENGTH_SHORT).show();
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
        public void share(String text) {
            main.post(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, "Bagikan PGN"));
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

    private void bootEngine() {
        JSONObject r = new JSONObject();
        try {
            boolean fresh = !EngineBridge.isStarted();
            String crashed = fresh ? nets.resolveCrashedTrial() : null;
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
            if (fresh && !EngineBridge.start(new File(getFilesDir(), "stockfish").getAbsolutePath())) {
                r.put("ok", false).put("error", "Gagal menjalankan Stockfish (JNI).");
            } else {
                r.put("ok", true).put("fresh", fresh);
                if (crashed != null) r.put("crashedNet", crashed);
                if (active != null) r.put("net", nets.describe(active));
            }
        } catch (UnsatisfiedLinkError e) {
            put(r, "Pustaka native tidak cocok dengan CPU HP ini: " + e.getMessage());
        } catch (Exception e) {
            put(r, "Gagal menyiapkan mesin: " + e.getMessage());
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
