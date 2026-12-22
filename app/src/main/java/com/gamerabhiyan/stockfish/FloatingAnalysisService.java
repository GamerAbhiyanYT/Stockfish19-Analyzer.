/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (memuat Stockfish).
 *
 * Jendela analisis mengambang. Isinya adalah antarmuka aplikasi yang SAMA (index.html + app.js + style.css,
 * dalam mode ringkas "?float=1"), jadi papan bergambar, bar evaluasi, panah, label klasifikasi, Live Analysis,
 * daftar langkah, Review, dan pengaturan tampil persis seperti di aplikasi utama. Service ini hanya
 * menyediakan jembatan "Android" yang setara dengan MainActivity dan memindahkan keluaran Stockfish ke WebView.
 */
package com.gamerabhiyan.stockfish;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

public class FloatingAnalysisService extends Service {
    private static final String CHANNEL = "floating_chess_analysis";
    private static final int NOTIFICATION_ID = 19019;
    private static volatile boolean active;
    public static boolean isActive() { return active; }

    // Warna sama dengan style.css aplikasi (--bg, --panel, --line, --text, --muted, --accent, --bad).
    private static final int C_BG = 0xFF0F1419, C_PANEL = 0xFF171D25, C_PANEL2 = 0xFF1F2731, C_LINE = 0xFF2A3441,
            C_TEXT = 0xFFE6EDF3, C_MUTED = 0xFF8B98A5, C_ACCENT = 0xFF4CC38A, C_BAD = 0xFFEF6B6B;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Object lock = new Object();
    private final List<String> outBuf = new ArrayList<>();
    private boolean flushScheduled;

    private WindowManager wm;
    private LinearLayout panel;
    private FrameLayout body;
    private WebView web;
    private WindowManager.LayoutParams lp;
    private NetStore nets;
    private SharedPreferences ui;      // pengaturan aplikasi utama (dibaca sebagai nilai awal)
    private SharedPreferences fp;      // penyimpanan jendela float (permainan & pengaturan sendiri)
    private boolean minimized;
    private int restoreHeight;
    private boolean destroyed;

    @Override public void onCreate() {
        super.onCreate();
        active = true;
        createChannel();
        startForeground(NOTIFICATION_ID, notification());
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, Lang.t(this, "Permission to display over other apps is not enabled.", "Izin tampil di atas aplikasi lain belum aktif."), Toast.LENGTH_LONG).show();
            stopSelf();
            return;
        }
        nets = new NetStore(this);
        ui = getSharedPreferences("ui", MODE_PRIVATE);
        fp = getSharedPreferences("ui_float", MODE_PRIVATE);
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        buildWindow();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        return START_NOT_STICKY;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel c = new NotificationChannel(CHANNEL, Lang.t(this, "Chess analysis window", "Jendela analisis catur"),
                    NotificationManager.IMPORTANCE_LOW);
            c.setDescription(Lang.t(this, "Keeps the Stockfish analysis window available above other apps.", "Menjaga jendela analisis Stockfish tetap tersedia di atas aplikasi lain."));
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(c);
        }
    }

    private Notification notification() {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 1, open,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        return b.setSmallIcon(android.R.drawable.ic_menu_search)
                .setContentTitle(Lang.t(this, "Stockfish Analysis (floating window)", "Analisis Stockfish (jendela float)"))
                .setContentText(Lang.t(this, "The floating chess analysis board is active", "Papan analisis catur mengambang sedang aktif"))
                .setContentIntent(pi).setOngoing(true).build();
    }

    private int dp(float v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    private GradientDrawable shape(int color, int radiusDp, int strokeColor) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radiusDp));
        if (strokeColor != 0) d.setStroke(Math.max(1, dp(1)), strokeColor);
        return d;
    }

    private TextView label(String value, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setSingleLine(true);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return t;
    }

    private TextView iconButton(String glyph, int color) {
        TextView t = label(glyph, 17, color, true);
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private void buildWindow() {
        final DisplayMetrics dm = getResources().getDisplayMetrics();
        final int minW = dp(280), minH = dp(400);
        int w = fp.getInt("win_w", Math.min(dm.widthPixels - dp(16), dp(400)));
        int h = fp.getInt("win_h", Math.min((int) (dm.heightPixels * 0.80f), dp(690)));
        w = Math.max(minW, Math.min(w, dm.widthPixels));
        h = Math.max(minH, Math.min(h, dm.heightPixels));
        int x = fp.getInt("win_x", Math.max(0, (dm.widthPixels - w) / 2));
        int y = fp.getInt("win_y", dp(40));

        panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(shape(C_BG, 14, C_LINE));
        panel.setClipToOutline(true);
        panel.setElevation(dp(12));

        // --- Kepala: sama gaya dengan header aplikasi (logo hijau + judul), bisa diseret ---
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setBackgroundColor(C_PANEL);
        header.setPadding(dp(12), 0, dp(2), 0);
        TextView logo = label("\u265E", 20, C_ACCENT, false);
        header.addView(logo, new LinearLayout.LayoutParams(-2, -2));
        TextView title = label(Lang.t(this, "Stockfish Analysis", "Analisis Stockfish"), 14, C_TEXT, true);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(0, -2, 1f);
        tp.leftMargin = dp(8);
        header.addView(title, tp);
        TextView tag = label("FLOAT", 10, C_ACCENT, true);
        tag.setPadding(dp(7), dp(2), dp(7), dp(2));
        tag.setBackground(shape(C_PANEL2, 10, C_LINE));
        header.addView(tag, new LinearLayout.LayoutParams(-2, -2));
        final TextView mini = iconButton("\u2014", C_TEXT);
        header.addView(mini, new LinearLayout.LayoutParams(dp(42), dp(40)));
        TextView close = iconButton("\u2715", C_BAD);
        header.addView(close, new LinearLayout.LayoutParams(dp(42), dp(40)));
        panel.addView(header, new LinearLayout.LayoutParams(-1, dp(40)));

        final float[] drag = new float[4];
        header.setOnTouchListener((v, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    drag[0] = e.getRawX(); drag[1] = e.getRawY(); drag[2] = lp.x; drag[3] = lp.y;
                    return true;
                case MotionEvent.ACTION_MOVE:
                    lp.x = clamp((int) (drag[2] + e.getRawX() - drag[0]), -lp.width + dp(60), dm.widthPixels - dp(60));
                    lp.y = clamp((int) (drag[3] + e.getRawY() - drag[1]), 0, dm.heightPixels - dp(40));
                    wm.updateViewLayout(panel, lp);
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    saveGeometry();
                    return true;
                default:
                    return false;
            }
        });
        mini.setOnClickListener(v -> {
            minimized = !minimized;
            if (minimized) {
                restoreHeight = lp.height;
                body.setVisibility(View.GONE);
                lp.height = WindowManager.LayoutParams.WRAP_CONTENT;
            } else {
                body.setVisibility(View.VISIBLE);
                lp.height = restoreHeight > 0 ? restoreHeight : h0(dm);
            }
            mini.setText(minimized ? "\uFF0B" : "\u2014");
            try { wm.updateViewLayout(panel, lp); } catch (Exception ignored) { /* jendela sudah dilepas */ }
        });
        close.setOnClickListener(v -> stopSelf());

        // --- Isi: antarmuka aplikasi yang sama ---
        body = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(C_BG);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);          // android_asset tetap bisa dibuka
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        web.addJavascriptInterface(new Js(), "Android");
        body.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Pegangan ubah-ukuran di pojok kanan bawah.
        TextView grip = label("\u25E2", 15, 0xAA8B98A5, false);
        grip.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams gp = new FrameLayout.LayoutParams(dp(30), dp(30), Gravity.BOTTOM | Gravity.END);
        body.addView(grip, gp);
        final float[] rs = new float[4];
        grip.setOnTouchListener((v, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    rs[0] = e.getRawX(); rs[1] = e.getRawY(); rs[2] = lp.width; rs[3] = lp.height;
                    v.getParent().requestDisallowInterceptTouchEvent(true);
                    return true;
                case MotionEvent.ACTION_MOVE:
                    lp.width = clamp((int) (rs[2] + e.getRawX() - rs[0]), minW, Math.min(dm.widthPixels, dp(520)));
                    lp.height = clamp((int) (rs[3] + e.getRawY() - rs[1]), minH, dm.heightPixels);
                    wm.updateViewLayout(panel, lp);
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    saveGeometry();
                    return true;
                default:
                    return false;
            }
        });
        panel.addView(body, new LinearLayout.LayoutParams(-1, 0, 1f));

        lp = new WindowManager.LayoutParams(w, h,
                Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,   // tanpa ini WebView di overlay dirender software -> patah-patah
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        lp.x = x; lp.y = y;
        lp.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING;
        wm.addView(panel, lp);
        web.loadUrl("file:///android_asset/www/index.html?float=1");
    }

    private int h0(DisplayMetrics dm) { return Math.min((int) (dm.heightPixels * 0.80f), dp(690)); }

    private static int clamp(int v, int lo, int hi) { return Math.max(lo, Math.min(hi, v)); }

    private void saveGeometry() {
        if (fp == null || lp == null || minimized) return;
        fp.edit().putInt("win_x", lp.x).putInt("win_y", lp.y)
                .putInt("win_w", lp.width).putInt("win_h", lp.height).apply();
    }

    private void callJs(String code) {
        main.post(() -> {
            if (!destroyed && web != null) web.evaluateJavascript("window." + code, null);
        });
    }

    // Keluaran mesin dibatch (seperti MainActivity) agar WebView tidak kebanjiran evaluateJavascript.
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

    private void toast(String m) {
        main.post(() -> Toast.makeText(this, m, Toast.LENGTH_SHORT).show());
    }

    private void bootEngine() {
        JSONObject r = new JSONObject();
        try {
            boolean fresh = !EngineBridge.isStarted();
            String crashed = fresh ? nets.resolveCrashedTrial() : null;
            nets.ensureBundled();
            String activeNet = nets.active();
            if (!fresh) EngineBridge.send("stop");     // hentikan sisa pencarian aplikasi utama
            EngineBridge.setListener(new EngineBridge.Listener() {
                @Override public void onLine(String line) { pumpEngineOutput(line); }
                @Override public void onClosed() { callJs("onEngineClosed()"); }
            });
            if (fresh && !EngineBridge.start(new File(getFilesDir(), "stockfish").getAbsolutePath())) {
                r.put("ok", false).put("error", Lang.t(this, "Failed to start Stockfish (JNI).", "Gagal menjalankan Stockfish (JNI)."));
            } else {
                r.put("ok", true).put("fresh", fresh);
                if (crashed != null) r.put("crashedNet", crashed);
                if (activeNet != null) r.put("net", nets.describe(activeNet));
            }
        } catch (UnsatisfiedLinkError e) {
            putError(r, Lang.t(this, "The native library does not match this phone's CPU: ", "Pustaka native tidak cocok dengan CPU HP ini: ") + e.getMessage());
        } catch (Exception e) {
            putError(r, Lang.t(this, "Failed to prepare the engine: ", "Gagal menyiapkan mesin: ") + e.getMessage());
        }
        callJs("onNativeReady(" + r.toString() + ")");
    }

    private static void putError(JSONObject r, String err) {
        try {
            r.put("ok", false).put("error", err);
        } catch (Exception ignored) {
            // tidak mungkin
        }
    }

    /** Jembatan "Android" yang dipakai app.js (setara dengan MainActivity.Js). */
    private final class Js {
        @JavascriptInterface public boolean isFloat() { return true; }

        @JavascriptInterface public void init() {
            new Thread(FloatingAnalysisService.this::bootEngine, "float-engine-boot").start();
        }

        @JavascriptInterface public boolean send(String cmd) { return EngineBridge.send(cmd); }

        // Jendela float punya permainan sendiri; bila kunci belum ada, pakai nilai aplikasi utama
        // (jadi tampilan, suara, dan setelan mesin langsung sama).
        @JavascriptInterface public String getPref(String k) {
            if ("lang".equals(k)) return ui.getString(k, "");        // bahasa: satu sumber (aplikasi utama)
            String v = fp.getString(k, null);
            return v != null ? v : ui.getString(k, "");
        }

        @JavascriptInterface public void setPref(String k, String v) { (("lang".equals(k)) ? ui : fp).edit().putString(k, v).apply(); }

        @JavascriptInterface public int cores() { return Math.max(1, Runtime.getRuntime().availableProcessors()); }

        @JavascriptInterface public String nets() {
            try { return nets.listJson(); } catch (Exception e) { return "[]"; }
        }

        @JavascriptInterface public String useNet(String name) {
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

        @JavascriptInterface public void netOk() { nets.endTrial(); }

        @JavascriptInterface public boolean deleteNet(String name) { return nets.delete(name); }

        @JavascriptInterface public void importNet() { toast(Lang.t(FloatingAnalysisService.this, "NNUE network import is done from the main app.", "Impor jaringan NNUE dilakukan dari aplikasi utama.")); }

        @JavascriptInterface public void setKeepAwake(boolean on) { /* jendela float tidak mengatur layar */ }

        @JavascriptInterface public void copy(String text) {
            main.post(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("catur", text));
                Toast.makeText(FloatingAnalysisService.this, Lang.t(FloatingAnalysisService.this, "Copied", "Disalin"), Toast.LENGTH_SHORT).show();
            });
        }

        @JavascriptInterface public String paste() {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm == null || !cm.hasPrimaryClip() || cm.getPrimaryClip() == null || cm.getPrimaryClip().getItemCount() == 0)
                return "";
            CharSequence t = cm.getPrimaryClip().getItemAt(0).coerceToText(FloatingAnalysisService.this);
            return t == null ? "" : t.toString();
        }

        @JavascriptInterface public void share(String text) {
            main.post(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, text);
                Intent chooser = Intent.createChooser(i, Lang.t(FloatingAnalysisService.this, "Share PGN", "Bagikan PGN"));
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(chooser);
            });
        }
    }

    @Override public void onDestroy() {
        destroyed = true;
        active = false;
        saveGeometry();
        if (EngineBridge.isStarted()) EngineBridge.send("stop");
        EngineBridge.setListener(null);
        if (web != null) {
            web.destroy();
            web = null;
        }
        if (panel != null && wm != null) {
            try { wm.removeView(panel); } catch (Exception ignored) { /* sudah dilepas */ }
        }
        stopForeground(true);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
