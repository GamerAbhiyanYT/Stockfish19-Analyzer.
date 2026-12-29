# Stockfish 19 Analyzer for Android

A chess analysis app that runs **Stockfish 19** directly on your phone, fully offline. The engine is built from the
official, unmodified source (tag `sf_19`) with the Android NDK.

## Download and install

1. Open the **[latest release](https://github.com/GamerAbhiyanYT/Stockfish19-Analyzer./releases/latest)**.
2. Under **Assets**, download the `.apk` file (over 100 MB, because it includes the NNUE network).
3. Open the file on your phone. If asked, allow installing from unknown sources.

**Requirements:** Android 8.0 or newer with a 64-bit CPU (`arm64-v8a` or `x86_64`). 32-bit phones are not supported.

> **Updating from an older version:** if Android refuses to install the new APK, uninstall the old one first. Builds
> are signed with a debug key that can differ between builds. Uninstalling also removes your settings, so save any
> important PGN first.

## How to use

- **Main screen:** shortcuts to Play bot, Game review, Make FEN, Puzzles and Learn. **Profile** and **Settings** are in the
  bottom bar.
- **Review a game:** tap **Game review**, paste a PGN and tap **Analyze the whole game**. On a slow phone this can take
  several minutes.
- **Make a FEN:** place pieces by hand, or scan a screenshot of a flat digital board (check the result before using it).
- **Language:** the app starts in English. Indonesian can be selected in **Settings**.
- **Engine settings and console:** on the Game review board, tap **Engine settings**. Swipe left for the console.
- **Floating window:** **Game review** → **Engine settings** → **Open Floating Window**. Android will ask for the "display over other apps" permission.

## Features

- Evaluation bar, WDL, engine lines in SAN notation and suggestion arrows.
- Whole-game review with an evaluation graph, estimated accuracy and a move classification table:
  Brilliant, Great, Tricky, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder and Forced.
- A short Coach card and a classification badge on the piece that just moved.
- Opening names (from Lichess data).
- Four bot opponents plus a custom-strength bot, with time controls.
- Puzzles with a local rating, and short lessons from piece movement to openings, gambits and endgames.
- Saved game history, profile statistics and a board editor that builds a FEN.
- A notice when a newer release is available on GitHub.
- Play against the engine, with limited strength (Elo or Skill Level) and an optional clock.
- Engine settings (Lines, Threads, Hash and other UCI options), custom `.nnue` networks and a UCI console.
- PGN/FEN import, export and copy, board flip and sound effects.

> **About move classification:** labels and accuracy are **this app's own estimates**, not official Chess.com results.
> Chess.com does not publish its full formula, so results can differ. They can also vary slightly between runs,
> depending on phone speed, depth and thread count.

## Privacy and permissions

Internet access is used only to check GitHub for a newer release; all analysis runs on your phone. The "display over other apps" and
foreground service permissions are only used for the floating window.

## Report a problem

Open an [issue](https://github.com/GamerAbhiyanYT/Stockfish19-Analyzer./issues) and include your phone model, Android
version, release number (for example `apk-build-128`), the PGN or FEN, steps to reproduce, and a screenshot or the
contents of the **Console** (Game review → Engine settings → swipe left).

Please use this app for study and reviewing your games. Using engine help while playing against other people breaks
fair-play rules.

## Build it yourself

**GitHub Actions (no Android Studio):** fork this repository, open **Actions → Bangun APK → Run workflow**, then
download the `analisis-stockfish-apk` artifact.

**Android Studio:** open the project folder, let Gradle sync (SDK 35, NDK 27.2), then **Build → Build APK(s)**.
For sounds and opening names, first run `node tools/build_sounds.js` and `node tools/build_openings.js`
(the GitHub workflow also downloads the Lichess opening database before the second step).

Gradle downloads the official NNUE network automatically and verifies its checksum. If that fails, download
`https://tests.stockfishchess.org/api/nn/nn-1a298aa575a0.nnue` and put it in `app/src/main/assets/nets/`.

**Technical note:** the ARMv8.2 dot-product optimization is disabled on purpose so the app runs on all arm64 phones.
To enable it, add `'-DSF_ARM_DOTPROD=ON'` to the CMake arguments in `app/build.gradle` (older phones may crash).

## Project layout

| Path | Purpose |
|---|---|
| `app/src/main/cpp/stockfish/` | Official Stockfish 19 source |
| `app/src/main/cpp/stockfish_jni.cpp` | Runs Stockfish on a thread and connects stdin/stdout |
| `app/src/main/java/` | Activity, UCI bridge, NNUE networks, floating window |
| `app/src/main/assets/www/` | HTML/JS interface: chess rules, UCI protocol, classification, UI |
| `tools/` | Build scripts and tests (e.g. `node tools/perft_test.js`, `node tools/engine_test.js`) |

## License and credits

**GPL-3.0-or-later**, because the app includes Stockfish. See [`LICENSE`](LICENSE) and [`NOTICE.md`](NOTICE.md).
If you share the APK, you must also provide the source code.

- [Stockfish](https://stockfishchess.org) by the [Stockfish developers](https://github.com/official-stockfish/Stockfish).
- Opening names: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).

This is a personal project, not affiliated with the Stockfish team, Chess.com or Lichess.
