/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (memuat Stockfish). Lihat app/src/main/cpp/stockfish/Copying.txt
 */
package com.gamerabhiyan.stockfish;

import java.nio.charset.StandardCharsets;

/**
 * Jembatan ke Stockfish asli (libstockfish_jni.so).
 * Bicara protokol UCI: kirim satu baris perintah, terima baris keluaran lewat Listener.
 * Mesin berjalan selama proses aplikasi hidup (Stockfish tidak didesain untuk di-restart
 * di dalam proses yang sama).
 */
public final class EngineBridge {

    public interface Listener {
        /** Dipanggil dari thread pembaca (bukan thread UI). */
        void onLine(String line);
        /** Pipe keluaran tertutup, mis. mesin berhenti (exit). */
        void onClosed();
    }

    static {
        System.loadLibrary("stockfish_jni");
    }

    private static native boolean nativeStart(String argv0);
    private static native boolean nativeSend(byte[] line);
    private static native byte[] nativeReadLine();

    private static volatile Listener listener;
    private static Thread reader;
    private static boolean started;

    private EngineBridge() {}

    public static void setListener(Listener l) {
        listener = l;
    }

    /** Mulai mesin sekali per proses. argv0 = jalur "palsu" biner, mis. filesDir/stockfish. */
    public static synchronized boolean start(String argv0) {
        if (started) return true;
        if (!nativeStart(argv0)) return false;
        started = true;
        reader = new Thread(() -> {
            for (;;) {
                byte[] raw = nativeReadLine();
                Listener l = listener;
                if (raw == null) {
                    if (l != null) l.onClosed();
                    return;
                }
                if (l != null) l.onLine(new String(raw, StandardCharsets.UTF_8));
            }
        }, "stockfish-reader");
        reader.setDaemon(true);
        reader.start();
        return true;
    }

    public static boolean isStarted() {
        return started;
    }

    /** Kirim satu perintah UCI, mis. "go depth 20". */
    public static boolean send(String command) {
        if (!started) return false;
        return nativeSend(command.getBytes(StandardCharsets.UTF_8));
    }
}
