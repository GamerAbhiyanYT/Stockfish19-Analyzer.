/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (memuat Stockfish).
 * Floating manual FEN analysis window.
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
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.util.Locale;

public class FloatingAnalysisService extends Service {
    private static final String CHANNEL = "floating_chess_analysis";
    private static final int NOTIFICATION_ID = 19019;\n    private static volatile boolean active;\n    public static boolean isActive() { return active; }
    private final Handler main = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private View panel;
    private LinearLayout body;
    private EditText fenInput;
    private TextView output;
    private TextView status;
    private boolean engineReady;
    private boolean minimized;
    private int x, y;

    @Override public void onCreate() {
        super.onCreate();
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
                .setContentText("Jendela analisis manual sedang aktif")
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
        root.setPadding(dp(10), dp(8), dp(10), dp(10));
        root.setBackground(shape(0xF018202B, 16));
        root.setElevation(dp(12));

        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(5), dp(4), dp(2), dp(8));
        TextView title = text("♟ STOCKFISH FLOAT", 14, Color.WHITE);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        header.addView(title, new LinearLayout.LayoutParams(0, dp(36), 1));
        TextView mini = text("—", 22, Color.WHITE);
        mini.setGravity(Gravity.CENTER);
        header.addView(mini, new LinearLayout.LayoutParams(dp(38), dp(36)));
        TextView close = text("×", 24, 0xFFFF7777);
        close.setGravity(Gravity.CENTER);
        header.addView(close, new LinearLayout.LayoutParams(dp(38), dp(36)));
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
            body.setVisibility(minimized ? View.GONE : View.VISIBLE);
            mini.setText(minimized ? "＋" : "—");
        });
        close.setOnClickListener(v -> stopSelf());

        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(2), 0, dp(2), 0);
        TextView hint = text("Masukkan FEN posisi catur:", 12, 0xFFB9C6D5);
        body.addView(hint);
        fenInput = new EditText(this);
        fenInput.setText("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
        fenInput.setTextColor(Color.WHITE);
        fenInput.setHintTextColor(0xFF8995A3);
        fenInput.setTextSize(11);
        fenInput.setSingleLine(false);
        fenInput.setMinLines(2);
        fenInput.setMaxLines(3);
        fenInput.setPadding(dp(8), dp(6), dp(8), dp(6));
        fenInput.setBackground(shape(0xFF293544, 8));
        body.addView(fenInput, new LinearLayout.LayoutParams(-1, dp(66)));

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        Button analyze = button("ANALISIS");
        Button stop = button("STOP");
        actions.addView(analyze, new LinearLayout.LayoutParams(0, dp(40), 1));
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(0, dp(40), 1);
        sp.leftMargin = dp(8);
        actions.addView(stop, sp);
        body.addView(actions);
        status = text("Menghubungkan Stockfish…", 11, 0xFF93C5FD);
        status.setPadding(0, dp(6), 0, dp(3));
        body.addView(status);
        ScrollView scroll = new ScrollView(this);
        output = text("Masukkan FEN lalu tekan ANALISIS.\nKedalaman: 18", 11, 0xFFE6EDF5);
        output.setTypeface(Typeface.MONOSPACE);
        output.setPadding(dp(8), dp(7), dp(8), dp(7));
        output.setBackground(shape(0xFF111820, 8));
        scroll.addView(output);
        body.addView(scroll, new LinearLayout.LayoutParams(-1, dp(180)));
        root.addView(body);

        analyze.setOnClickListener(v -> analyzePosition());
        stop.setOnClickListener(v -> {
            if (EngineBridge.isStarted()) EngineBridge.send("stop");
            status.setText("Analisis dihentikan.");
        });

        panel = root;
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                dp(340), WindowManager.LayoutParams.WRAP_CONTENT,
                Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.END;
        p.x = dp(8); p.y = dp(90);
        p.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
        wm.addView(panel, p);
    }

    private Button button(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextSize(11);
        b.setTextColor(Color.WHITE);
        b.setAllCaps(false);
        b.setBackground(shape(0xFF2563EB, 8));
        return b;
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
                    @Override public void onClosed() { main.post(() -> status.setText("Mesin Stockfish terputus.")); }
                });
                EngineBridge.send("uci");
                EngineBridge.send("setoption name Threads value 4");
                EngineBridge.send("setoption name Hash value 256");
                EngineBridge.send("setoption name MultiPV value 4");
                EngineBridge.send("isready");
                main.post(() -> {
                    engineReady = true;
                    status.setText("Stockfish siap • MultiPV 4 • Depth 18");
                });
            } catch (Exception e) {
                main.post(() -> status.setText("Gagal memulai mesin: " + e.getMessage()));
            }
        }, "floating-engine-init").start();
    }

    private void analyzePosition() {
        if (!engineReady || !EngineBridge.isStarted()) {
            status.setText("Mesin belum siap. Tunggu sebentar.");
            return;
        }
        String fen = fenInput.getText().toString().trim();
        if (fen.isEmpty()) {
            status.setText("FEN tidak boleh kosong.");
            return;
        }
        EngineBridge.send("stop");
        EngineBridge.send("position fen " + fen);
        EngineBridge.send("go depth 18");
        output.setText("Menganalisis posisi…\n" + fen);
        status.setText("Analisis berjalan • Depth 18");
    }

    private void consumeLine(String line) {
        if (line.startsWith("info ") && line.contains(" depth ")) {
            String depth = tokenAfter(line, " depth ");
            String score = tokenAfter(line, " score ");
            String pv = tokenAfter(line, " pv ");
            if (depth != null) {
                String scoreText = score == null ? "" : " • " + score.replace(" cp ", " cp ").replace(" mate ", " mate ");
                output.setText("Depth " + depth + scoreText + (pv == null ? "" : "\nPV: " + pv));
            }
        } else if (line.startsWith("bestmove ")) {
            status.setText("Analisis selesai.");
            output.append("\n" + line);
        } else if (line.equals("readyok")) {
            status.setText("Stockfish siap • MultiPV 4 • Depth 18");
        }
    }

    private String tokenAfter(String source, String marker) {
        int i = source.indexOf(marker);
        if (i < 0) return null;
        String tail = source.substring(i + marker.length()).trim();
        int end = tail.indexOf(' ');
        return end < 0 ? tail : tail.substring(0, end);
    }

    @Override public void onDestroy() {
        if (EngineBridge.isStarted()) EngineBridge.send("stop");
        EngineBridge.setListener(null);
        if (panel != null && wm != null) {
            try { wm.removeView(panel); } catch (Exception ignored) {}
        }
        stopForeground(true);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
