# Copyright (C) 2026 GamerAbhiyan
# Dilisensikan GPL-3.0-or-later, karena proyek ini memuat Stockfish (GPLv3).
#
# Membangun Stockfish 19 ASLI (source tidak diubah, ada di ./stockfish/src)
# menjadi libstockfish_jni.so, plus jembatan JNI kecil (stockfish_jni.cpp).
#
# Flag di sini meniru Makefile resmi Stockfish (ARCH=armv8 / x86-64-sse41-popcnt).

cmake_minimum_required(VERSION 3.22.1)
project(stockfish_jni LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Stockfish tanpa optimasi puluhan kali lebih lambat; paksa Release walau Gradle
# meminta build "debug".
set(CMAKE_BUILD_TYPE Release CACHE STRING "" FORCE)

# Opsi: aktifkan instruksi dot-product ARMv8.2 (lebih cepat di HP ~2018 ke atas,
# tetapi akan crash di CPU lama seperti Cortex-A53). Default MATI demi keamanan.
option(SF_ARM_DOTPROD "ARMv8.2 dotprod (hanya HP baru)" OFF)

set(SF ${CMAKE_CURRENT_SOURCE_DIR}/stockfish/src)

set(SF_SOURCES
  ${SF}/attacks.cpp ${SF}/benchmark.cpp ${SF}/bitboard.cpp ${SF}/evaluate.cpp
  ${SF}/main.cpp ${SF}/misc.cpp ${SF}/movegen.cpp ${SF}/movepick.cpp
  ${SF}/position.cpp ${SF}/search.cpp ${SF}/thread.cpp ${SF}/timeman.cpp
  ${SF}/tt.cpp ${SF}/uci.cpp ${SF}/ucioption.cpp ${SF}/tune.cpp
  ${SF}/syzygy/tbprobe.cpp
  ${SF}/nnue/nnue_accumulator.cpp ${SF}/nnue/nnue_misc.cpp ${SF}/nnue/network.cpp
  ${SF}/nnue/features/half_ka_v2_hm.cpp ${SF}/nnue/features/full_threats.cpp
  ${SF}/nnue/features/pp_3wide.cpp
  ${SF}/engine.cpp ${SF}/score.cpp ${SF}/memory.cpp
)

add_library(stockfish_jni SHARED ${SF_SOURCES} stockfish_jni.cpp)

# main() milik Stockfish dipakai apa adanya, hanya diganti namanya agar bisa
# dipanggil dari thread JNI.
set_source_files_properties(${SF}/main.cpp PROPERTIES COMPILE_DEFINITIONS "main=stockfish_main")

target_include_directories(stockfish_jni PRIVATE ${SF})

# Jaringan NNUE TIDAK di-embed; aplikasi memuatnya lewat opsi UCI "EvalFile".
target_compile_definitions(stockfish_jni PRIVATE NDEBUG IS_64BIT NNUE_EMBEDDING_OFF)
target_compile_options(stockfish_jni PRIVATE
  -O3 -funroll-loops -fno-exceptions -fvisibility=hidden -Wall -Wno-unused-parameter)

set(_arch "${CMAKE_SYSTEM_PROCESSOR}")
if(ANDROID)
  set(_arch "${ANDROID_ABI}")
endif()

if(_arch MATCHES "arm64|aarch64")
  # ARCH=armv8
  target_compile_definitions(stockfish_jni PRIVATE USE_POPCNT USE_NEON=8)
  if(SF_ARM_DOTPROD)
    target_compile_definitions(stockfish_jni PRIVATE USE_NEON_DOTPROD)
    target_compile_options(stockfish_jni PRIVATE -march=armv8.2-a+dotprod)
  endif()
elseif(_arch MATCHES "x86_64|AMD64|amd64")
  # ARCH=x86-64-sse41-popcnt
  target_compile_definitions(stockfish_jni PRIVATE USE_POPCNT USE_SSE41 USE_SSSE3 USE_SSE2)
  target_compile_options(stockfish_jni PRIVATE -msse -msse2 -msse3 -mssse3 -msse4.1 -mpopcnt)
else()
  message(FATAL_ERROR "Arsitektur tidak didukung: ${_arch}")
endif()
# (tanpa USE_PREFETCH/NO_PREFETCH khusus: prefetch=yes di Makefile = tidak ada define tambahan)

target_link_libraries(stockfish_jni PRIVATE -pthread)

if(ANDROID)
  # Syarat Android 15+ (halaman memori 16 KB) dan hemat ukuran.
  target_link_options(stockfish_jni PRIVATE -Wl,-z,max-page-size=16384 -Wl,--gc-sections)
  target_link_libraries(stockfish_jni PRIVATE log)
else()
  # Mode uji di Linux (tools/host_test.sh): butuh jni.h dari JDK.
  if(NOT DEFINED JNI_INC)
    message(FATAL_ERROR "Beri -DJNI_INC=<JAVA_HOME>/include untuk build host")
  endif()
  target_include_directories(stockfish_jni PRIVATE ${JNI_INC} ${JNI_INC}/linux)
endif()
