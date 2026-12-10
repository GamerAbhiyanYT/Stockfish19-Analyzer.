#!/bin/sh
# Uji native di Linux (tanpa Android): kompilasi Stockfish + jembatan JNI, lalu jalankan HostTest.
# Pakai:  tools/host_test.sh   (butuh cmake, clang++/g++, JDK)
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${OUT:-/tmp/sf_host_build}
JH=${JAVA_HOME:-$(dirname $(dirname $(readlink -f $(which javac))))}
cmake -S "$HERE/../app/src/main/cpp" -B "$OUT" -DCMAKE_BUILD_TYPE=Release -DJNI_INC="$JH/include" >/dev/null
cmake --build "$OUT" -j"$(nproc)" 2>&1 | tail -5
mkdir -p "$OUT/classes"
javac -d "$OUT/classes" "$HERE/../app/src/main/java/com/gamerabhiyan/stockfish/EngineBridge.java" "$HERE/HostTest.java"
# Proses JVM bisa menggantung saat keluar (exit() menunggu thread mesin); di Android tidak terjadi.
timeout -s KILL 60 java -Djava.library.path="$OUT" -cp "$OUT/classes" HostTest || [ $? -eq 137 ]
