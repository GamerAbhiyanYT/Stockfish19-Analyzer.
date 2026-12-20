/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (memuat Stockfish).
 * Floating interactive chessboard analysis window.
 */
package com.gamerabhiyan.stockfish;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;
import java.io.File;

public class FloatingAnalysisService extends Service {
    private static final String CHANNEL = "floating_chess_analysis";
    private static final int NOTIFICATION_ID = 19019;
    private static volatile boolean active;
    public static boolean isActive() { return active; }

    private final Handler main = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private View panel;
    private WebView board;
    private TextView mini;
    private boolean minimized;
    private boolean engineReady;
    private boolean uciStarted;
    private boolean destroyed;

    @Override public void onCreate() {
        super.onCreate();
        active = true;
        createChannel();
        startForeground(NOTIFICATION_ID, notification());
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Izin tampil di atas aplikasi lain belum aktif.", Toast.LENGTH_LONG).show();
            stopSelf();
            return;
        }
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        buildWindow();
        attachEngine();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        return START_NOT_STICKY;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel c = new NotificationChannel(CHANNEL, "Jendela analisis catur",
                    NotificationManager.IMPORTANCE_LOW);
            c.setDescription("Menjaga jendela analisis Stockfish tetap tersedia di atas aplikasi lain.");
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
                .setContentTitle("Stockfish Floating Analysis")
                .setContentText("Papan analisis catur mengambang sedang aktif")
                .setContentIntent(pi).setOngoing(true).build();
    }

    private int dp(float v) { return (int)(v * getResources().getDisplayMetrics().density + 0.5f); }

    private GradientDrawable shape(int color, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radius));
        return d;
    }

    private TextView text(String value, int size, int color) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(size);
        t.setTextColor(color);
        return t;
    }

    private void buildWindow() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(7), dp(5), dp(7), dp(7));
        root.setBackground(shape(0xF018202B, 15));
        root.setElevation(dp(12));

        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(5), dp(1), dp(2), dp(3));
        TextView title = text("♟ STOCKFISH FLOAT", 14, Color.WHITE);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        header.addView(title, new LinearLayout.LayoutParams(0, dp(34), 1));
        mini = text("—", 22, Color.WHITE);
        mini.setGravity(Gravity.CENTER);
        header.addView(mini, new LinearLayout.LayoutParams(dp(38), dp(34)));
        TextView close = text("×", 24, 0xFFFF7777);
        close.setGravity(Gravity.CENTER);
        header.addView(close, new LinearLayout.LayoutParams(dp(38), dp(34)));
        root.addView(header);

        header.setOnTouchListener(new View.OnTouchListener() {
            private int sx, sy, startX, startY;
            @Override public boolean onTouch(View v, MotionEvent e) {
                if (e.getAction() == MotionEvent.ACTION_DOWN) {
                    sx = (int)e.getRawX(); sy = (int)e.getRawY();
                    WindowManager.LayoutParams p = (WindowManager.LayoutParams) panel.getLayoutParams();
                    startX = p.x; startY = p.y; return true;
                }
                if (e.getAction() == MotionEvent.ACTION_MOVE) {
                    WindowManager.LayoutParams p = (WindowManager.LayoutParams) panel.getLayoutParams();
                    p.x = startX + (int)e.getRawX() - sx;
                    p.y = startY + (int)e.getRawY() - sy;
                    wm.updateViewLayout(panel, p); return true;
                }
                return e.getAction() == MotionEvent.ACTION_UP;
            }
        });
        mini.setOnClickListener(v -> {
            minimized = !minimized;
            board.setVisibility(minimized ? View.GONE : View.VISIBLE);
            mini.setText(minimized ? "＋" : "—");
        });
        close.setOnClickListener(v -> stopSelf());

        board = new WebView(this);
        board.setBackgroundColor(0xFF18202B);
        WebSettings settings = board.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        board.addJavascriptInterface(new FloatingBridge(), "Floating");
        board.loadUrl("file:///android_asset/www/floating.html");
        root.addView(board, new LinearLayout.LayoutParams(-1, dp(535)));

        panel = root;
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                dp(350), WindowManager.LayoutParams.WRAP_CONTENT,
                Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.END;
        p.x = dp(8); p.y = dp(72);
        p.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING;
        wm.addView(panel, p);
    }

    private final class FloatingBridge {
        @JavascriptInterface public void analyze(String fen) {
            if (!engineReady || !EngineBridge.isStarted()) {
                sendToBoard("Stockfish belum siap. Tunggu sebentar.");
                return;
            }
            if (fen == null || fen.length() > 200 || fen.contains("\n") || fen.contains("\r")) {
                sendToBoard("Posisi FEN tidak valid.");
                return;
            }
            EngineBridge.send("stop");
            EngineBridge.send("position fen " + fen);
            EngineBridge.send("go depth 18");
        }
        @JavascriptInterface public void stop() {
            if (EngineBridge.isStarted()) EngineBridge.send("stop");
        }
    }

    private void attachEngine() {
        new Thread(() -> {
            try {
                if (!EngineBridge.isStarted()) {
                    NetStore nets = new NetStore(this);
                    nets.ensureBundled();
                    if (!EngineBridge.start(new File(getFilesDir(), "stockfish").getAbsolutePath()))
                        throw new IllegalStateException("Stockfish gagal dimulai");
                }
                EngineBridge.setListener(new EngineBridge.Listener() {
                    @Override public void onLine(String line) { main.post(() -> consumeLine(line)); }
                    @Override public void onClosed() { sendToBoard("Mesin Stockfish terputus."); }
                });
                EngineBridge.send("uci");
            } catch (Exception e) {
                sendToBoard("Gagal memulai mesin: " + e.getMessage());
            }
        }, "floating-engine-init").start();
    }

    private void consumeLine(String line) {
        if (line == null || destroyed) return;
        if (line.equals("uciok") && !uciStarted) {
            uciStarted = true;
            EngineBridge.send("setoption name Threads value 4");
            EngineBridge.send("setoption name Hash value 256");
            EngineBridge.send("setoption name MultiPV value 4");
            EngineBridge.send("isready");
        } else if (line.equals("readyok")) {
            engineReady = true;
        }
        if (board != null) {
            String quoted = JSONObject.quote(line);
            board.evaluateJavascript("window.onEngineLine && window.onEngineLine(" + quoted + ")", null);
        }
    }

    private void sendToBoard(String message) {
        main.post(() -> {
            if (board != null && !destroyed) {
                board.evaluateJavascript("document.getElementById('status').textContent=" +
                        JSONObject.quote(message), null);
            }
        });
    }

    @Override public void onDestroy() {
        destroyed = true;
        active = false;
        if (EngineBridge.isStarted()) EngineBridge.send("stop");
        EngineBridge.setListener(null);
        if (board != null) {
            board.destroy();
            board = null;
        }
        if (panel != null && wm != null) {
            try { wm.removeView(panel); } catch (Exception ignored) {}
        }
        stopForeground(true);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}