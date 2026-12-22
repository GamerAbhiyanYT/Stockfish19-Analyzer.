# Classification V3 — Engine/Classifier Integration

## Goal

Classification V3 connects Stockfish 19 analysis evidence to one deterministic move-grading path. Live Analysis, the move list, and Game Review continue to consume the same cached position records and `gradeFromRecs` result.

## Engine evidence

- Requests `UCI_ShowWDL=true` alongside MultiPV 4 for live analysis, review, and classification searches. Engines that do not expose this option continue to work.
- Retains each candidate's White-POV centipawn score, normalized White-POV WDL triplet, PV, and depth.
- Persists WDL for the best line and each of the four candidate lines. Legacy cache records without WDL remain readable.
- Regrades a move when new WDL evidence arrives, even if depth and MultiPV count did not change.

## EP model

The new `classification-v3.js` module is a small, standalone calculation layer:

1. When both before/after records contain valid WDL, Expected Points is `win + 0.5 × draw`, normalized to the mover's perspective.
2. If either endpoint lacks WDL, both endpoints use the same sigmoid fallback (`k=0.00368`) to avoid mixing two evaluation scales.
3. Black's Expected Points is the complement of White's Expected Points.
4. The resulting EP loss drives the existing quality bands and the existing Brilliant/Great/Tricky/Miss safeguards.

WDL is Stockfish's engine-oriented outcome estimate, not a player-rating-calibrated human win model. It is therefore used only when both endpoints provide it; otherwise the consistent CP sigmoid fallback is used. This is a model choice, not a claim that Stockfish WDL exactly reproduces Chess.com labels.

## Classification evidence

Each internal move-grade record now retains:
- EP before, EP after, and EP loss;
- rank of the played move in the available MultiPV candidates (1–4, or unknown if outside the window);
- CP gap to the strongest alternative;
- minimum endpoint depth;
- whether native WDL was used.

The existing PV-based sacrifice checks and verification queue remain in place. A move outside the top four still uses the cached post-move position evaluation; this version does not claim to add a dedicated UCI `searchmoves` search for every out-of-window played move.

## Reference and implementation boundary

Behavioral reference: [SailingSF/chesslens-core](https://github.com/SailingSF/chesslens-core), especially its Expected Points/WDL provider, MultiPV candidate pipeline, and PV endpoint analysis concepts.

This Android implementation is written independently in JavaScript. It does not import ChessLens Python modules or copy its source files. The upstream project describes itself as MIT-licensed on its project site; check the upstream repository's current licensing terms before redistributing any upstream code.

## Validation

Run the existing browser-based regression suite, especially:

- `node tools/grade_test.js`
- `node tools/engine_test.js`
- `node tools/live_queue_test.js`
- `node tools/verify_test.js`

The added EP tests cover White/Black WDL perspective, native WDL EP calculation, sigmoid fallback, and the rule against mixing WDL and CP when only one endpoint has WDL.

A successful build proves integration/compilation only. Classification quality still needs comparison against a representative set of labeled games and real-device performance testing.


## Classification V4 — multi-ply tactical evidence

Classification V4 adds a separate tactical evidence layer that replays the played candidate's legal principal variation for up to ten plies. Brilliant no longer relies only on the first two plies to identify a sacrifice: the PV must be legal, show a net material concession that persists after multiple best replies, and satisfy the existing Expected Points, position-safety, recapture, and verification safeguards. Tricky detection can also use a forcing continuation later in the candidate PV, which helps detect poisoned-piece and intermediate-threat ideas that are not visible from the played move alone.

The whole-game scheduler processes every ply in the imported game and uses deeper PV evidence when each move is regraded. When a played move is not present in MultiPV 1–4, the scheduler now queues a dedicated `go searchmoves <played-uci>` search at the classification depth, stores its score/WDL/PV separately, and uses that evidence to grade the actual played move. This avoids treating the cached evaluation of the resulting position as a substitute for evaluating the move itself. The restricted search is still bounded by the configured depth/time budget and is not a guarantee of Chess.com-equivalent labels.

Validation: the browser regression suite checks legal multi-ply PV replay and rejection of a PV whose first move does not match the played move. A green build verifies integration, not Chess.com-equivalent empirical accuracy.
