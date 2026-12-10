/*
  Copyright (C) 2026 GamerAbhiyan

  Program ini adalah perangkat lunak bebas: Anda dapat mendistribusikan dan/atau
  memodifikasinya di bawah syarat GNU General Public License versi 3 atau
  (sesuai pilihan Anda) versi yang lebih baru. Lihat stockfish/Copying.txt.

  Jembatan JNI: menjalankan main() Stockfish ASLI di sebuah thread, lalu
  menyambungkan stdin/stdout-nya ke sepasang pipe agar Java bisa bicara
  protokol UCI persis seperti menjalankan stockfish.exe di terminal.
*/

#include <jni.h>
#include <pthread.h>
#include <unistd.h>
#include <cerrno>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <string>

// main() Stockfish (stockfish/src/main.cpp) dikompilasi dengan -Dmain=stockfish_main.
int stockfish_main(int argc, char* argv[]);

namespace {

int         g_to_engine   = -1;  // ujung tulis -> stdin Stockfish
int         g_from_engine = -1;  // ujung baca  <- stdout Stockfish
bool        g_started     = false;
std::mutex  g_start_mutex;
std::mutex  g_write_mutex;
std::string g_pending;           // sisa baca yang belum membentuk satu baris
std::string g_argv0;

void* engine_thread(void*) {
    char* argv[] = {const_cast<char*>(g_argv0.c_str()), nullptr};
    stockfish_main(1, argv);  // kembali hanya setelah perintah "quit"
    return nullptr;
}

bool make_pipe_pair(int out_fds[2]) {
    return pipe(out_fds) == 0;
}

}  // namespace

extern "C" {

// Mulai mesin (sekali per proses). Mengembalikan true bila sudah berjalan.
JNIEXPORT jboolean JNICALL
Java_com_gamerabhiyan_stockfish_EngineBridge_nativeStart(JNIEnv* env, jclass, jstring jargv0) {
    std::lock_guard<std::mutex> lock(g_start_mutex);
    if (g_started)
        return JNI_TRUE;

    const char* c = env->GetStringUTFChars(jargv0, nullptr);
    g_argv0       = c ? c : "stockfish";
    if (c)
        env->ReleaseStringUTFChars(jargv0, c);

    int in_fds[2], out_fds[2];  // [0]=baca, [1]=tulis
    if (!make_pipe_pair(in_fds))
        return JNI_FALSE;
    if (!make_pipe_pair(out_fds))
    {
        close(in_fds[0]);
        close(in_fds[1]);
        return JNI_FALSE;
    }

    // Stockfish memakai std::cin / std::cout, yaitu fd 0 dan fd 1 milik proses.
    if (dup2(in_fds[0], STDIN_FILENO) < 0 || dup2(out_fds[1], STDOUT_FILENO) < 0)
        return JNI_FALSE;
    close(in_fds[0]);
    close(out_fds[1]);
    g_to_engine   = in_fds[1];
    g_from_engine = out_fds[0];

    setvbuf(stdout, nullptr, _IOLBF, 0);

    pthread_attr_t attr;
    pthread_attr_init(&attr);
    pthread_attr_setstacksize(&attr, 8 * 1024 * 1024);
    pthread_t t;
    int       rc = pthread_create(&t, &attr, engine_thread, nullptr);
    pthread_attr_destroy(&attr);
    if (rc != 0)
        return JNI_FALSE;
    pthread_detach(t);

    g_started = true;
    return JNI_TRUE;
}

// Kirim satu perintah UCI (tanpa newline; ditambahkan di sini).
JNIEXPORT jboolean JNICALL
Java_com_gamerabhiyan_stockfish_EngineBridge_nativeSend(JNIEnv* env, jclass, jbyteArray jline) {
    if (!g_started)
        return JNI_FALSE;

    jsize len = env->GetArrayLength(jline);
    std::string data(static_cast<size_t>(len), '\0');
    env->GetByteArrayRegion(jline, 0, len, reinterpret_cast<jbyte*>(&data[0]));
    data.push_back('\n');

    std::lock_guard<std::mutex> lock(g_write_mutex);
    size_t off = 0;
    while (off < data.size())
    {
        ssize_t n = write(g_to_engine, data.data() + off, data.size() - off);
        if (n < 0)
        {
            if (errno == EINTR)
                continue;
            return JNI_FALSE;
        }
        off += static_cast<size_t>(n);
    }
    return JNI_TRUE;
}

// Baca satu baris keluaran mesin (memblokir). null = pipe tertutup.
// Dipanggil dari SATU thread pembaca saja.
JNIEXPORT jbyteArray JNICALL
Java_com_gamerabhiyan_stockfish_EngineBridge_nativeReadLine(JNIEnv* env, jclass) {
    if (!g_started)
        return nullptr;

    for (;;)
    {
        size_t nl = g_pending.find('\n');
        if (nl != std::string::npos)
        {
            std::string line = g_pending.substr(0, nl);
            g_pending.erase(0, nl + 1);
            if (!line.empty() && line.back() == '\r')
                line.pop_back();
            jbyteArray out = env->NewByteArray(static_cast<jsize>(line.size()));
            if (!line.empty())
                env->SetByteArrayRegion(out, 0, static_cast<jsize>(line.size()),
                                        reinterpret_cast<const jbyte*>(line.data()));
            return out;
        }

        char    buf[4096];
        ssize_t n = read(g_from_engine, buf, sizeof buf);
        if (n > 0)
            g_pending.append(buf, static_cast<size_t>(n));
        else if (n < 0 && errno == EINTR)
            continue;
        else
            return nullptr;
    }
}

}  // extern "C"
