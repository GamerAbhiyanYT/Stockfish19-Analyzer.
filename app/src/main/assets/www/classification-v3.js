/*
 * Classification V3 — independent EP/WDL bridge for Stockfish 19.
 * Behavioral reference: SailingSF/chesslens-core (Expected Points, native WDL
 * provider, MultiPV candidate evidence and PV-aware review pipeline).
 * Original JavaScript implementation; no Python source is imported or copied.
 */
(function (root) {
  'use strict';
  var K_BASE = 0.00368;
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  // ChessLens-style sigmoid fallback. Input CP is always White POV.
  function expectedPoints(cp) {
    cp = clamp(Number(cp) || 0, -2000, 2000);
    return 1 / (1 + Math.exp(-K_BASE * cp));
  }
  // WDL records in the app cache are normalized to White POV.
  function hasWdl(record) {
    var w = record && record.wdl;
    return Array.isArray(w) && w.length >= 3 && Number.isFinite(w[0]) &&
      Number.isFinite(w[1]) && Number.isFinite(w[2]) && w[0] >= 0 &&
      w[1] >= 0 && w[2] >= 0 && (w[0] + w[1] + w[2]) > 0;
  }
  function wdlExpectedPoints(wdl) {
    if (!Array.isArray(wdl) || wdl.length < 3) return null;
    var total = Number(wdl[0]) + Number(wdl[1]) + Number(wdl[2]);
    if (!Number.isFinite(total) || total <= 0) return null;
    return clamp((Number(wdl[0]) + 0.5 * Number(wdl[1])) / total, 0, 1);
  }
  // sideSign: +1 for White to move, -1 for Black to move.
  // Scores and WDL are normalized to White POV.
  function expectedPointsFor(record, sideSign, preferWdl) {
    if (!record) return null;
    var ep = preferWdl !== false && hasWdl(record) ? wdlExpectedPoints(record.wdl) : null;
    if (ep === null) {
      if (!Number.isFinite(record.white)) return null;
      ep = expectedPoints(record.white);
    }
    return sideSign === -1 ? 1 - ep : ep;
  }
  // Use one evaluation family for both endpoints; never mix WDL and CP sigmoid.
  function measure(before, after, sideSign) {
    // WDL Stockfish = peluang antar-engine (+1.00 sudah ~0.75) sehingga terlalu curam untuk
    // ambang klasifikasi gaya chess.com. WDL hanya untuk tampilan; label memakai kurva CP.
    var useWdl = false;
    var beforeEp = expectedPointsFor(before, sideSign, useWdl);
    var afterEp = expectedPointsFor(after, sideSign, useWdl);
    return { before:beforeEp, after:afterEp,
      loss:beforeEp === null || afterEp === null ? null : Math.max(0, beforeEp - afterEp),
      usedWdl:useWdl };
  }
  root.ClassificationV3 = { VERSION:3, K_BASE:K_BASE, expectedPoints:expectedPoints,
    expectedPointsFor:expectedPointsFor, wdlExpectedPoints:wdlExpectedPoints,
    hasWdl:hasWdl, measure:measure };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ClassificationV3;
})(typeof self !== 'undefined' ? self : this);
